// POST /api/agent-chat: one message to one agent. super_admin only.
// The agent answers with its own instructions, skills and knowledge, on the model in its own file.
// It may read repo files on GitHub and propose changes; a proposal comes back signed so the browser can show
// the diff and send it back unchanged on Approve. Everything fits inside Netlify's 60-second limit for
// synchronous functions: capped max_tokens, a few tool rounds, and a hard deadline.
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail, readJson } from "../lib/http.mjs";
import { systemPrompt } from "../lib/agents.mjs";
import { ClaudeError } from "../lib/claude.mjs";
import { github, GitHubError } from "../lib/github.mjs";
import { runAgent, readTool, READ_TOOLS } from "../lib/run-agent.mjs";
import { buildFiles, checkPath, seal, signingKey } from "../lib/proposal.mjs";

const SOFT_DEADLINE_MS = 34_000;   // don't start another model call after this
const HARD_DEADLINE_MS = 52_000;   // every call must finish by this (Netlify stops at 60 s)
const MAX_ROUNDS = 6, MAX_READ = 60_000, MAX_READ_TOTAL = 160_000;
const MAX_MESSAGES = 30, MAX_MESSAGE_CHARS = 20_000, MAX_HISTORY_CHARS = 80_000;

const CHANGE = {
  type: "object",
  properties: {
    action: { type: "string", enum: ["edit", "write", "delete"], description: "edit: replace `find` with `replace` in an existing file. write: the whole new file in `content`. delete: remove the file." },
    path: { type: "string", description: "Repository-relative path, e.g. app.js or docs/decisions.md" },
    find: { type: "string", description: "edit only: exact text copied from the current file, unique in it. Empty otherwise." },
    replace: { type: "string", description: "edit only: the new text. Empty otherwise." },
    content: { type: "string", description: "write only: the complete file. Empty otherwise." },
  },
  required: ["action", "path", "find", "replace", "content"],
  additionalProperties: false,
};
export const TOOLS = [
  ...READ_TOOLS,
  { name: "propose_changes", description: "Propose file changes for the owner to review as a diff. Nothing is committed until they click Approve. Call once with every change.", strict: true,
    input_schema: { type: "object", properties: {
      summary: { type: "string", description: "One or two plain sentences: what changes and why." },
      commit_message: { type: "string", description: "Commit subject in the imperative, under 60 characters." },
      changes: { type: "array", items: CHANGE, minItems: 1 },
    }, required: ["summary", "commit_message", "changes"], additionalProperties: false } },
];

function cleanHistory(messages) {
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) return null;
  let total = 0;
  const out = [];
  for (const m of messages) {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") return null;
    const text = m.content.trim();
    if (!text || text.length > MAX_MESSAGE_CHARS) return null;
    total += text.length;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + text; else out.push({ role: m.role, content: text });
  }
  if (total > MAX_HISTORY_CHARS || out[0].role !== "user" || out[out.length - 1].role !== "user") return null;
  return out;
}

export default async (req) => {
  const started = Date.now();
  if (req.method !== "POST") return fail(405, "Method not allowed.");
  const s = settings();
  const gate = await requireRole(req, { url: s.supabaseUrl, publishableKey: s.supabaseKey });
  if (!gate.ok) return fail(gate.status, gate.error, { code: gate.code });

  const need = missing(s, ["claude", "github"]);
  if (need.length) return fail(503, "The Agent Console isn't fully set up on Netlify yet.", { code: "not_set_up", missing: need });

  const body = await readJson(req);
  const history = cleanHistory(body?.messages);
  if (!history) return fail(400, "That message couldn't be sent. Start a new chat and try again.", { code: "bad_request" });
  const lang = body?.lang === "es" ? "es" : "en";
  const sys = systemPrompt(String(body?.agent || ""), undefined, { lang });
  if (!sys) return fail(404, "There's no agent with that name.", { code: "no_agent" });
  if (!sys.agent.modelId) return fail(500, `The agent's model "${sys.agent.model}" isn't in the model map.`, { code: "no_model" });

  const gh = github({ token: s.githubToken, base: s.githubBase, repo: s.repo, branch: s.branch });
  const key = signingKey(s);
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const read = { filesRead: [], readTotal: 0 };
  let proposal = null;

  async function runTool(t) {
    const r = await readTool(t, gh, read, { perFile: MAX_READ, total: MAX_READ_TOTAL, checkPath });
    if (r) return r;
    if (t.name === "propose_changes") {
      const files = await buildFiles(t.input?.changes, (path) => gh.readFile(path));
      const subject = String(t.input?.commit_message || "").split("\n")[0].trim().slice(0, 72) || `Changes proposed by ${sys.agent.name}`;
      proposal = seal({
        agent: sys.agent.id, agentName: sys.agent.name, user: gate.user.id,
        repo: s.repo, branch: s.branch, message: subject, summary: String(t.input?.summary || "").slice(0, 2000),
        files: files.map(({ path, action, sensitive, baseSha, before, after }) => ({ path, action, sensitive, baseSha, before, after })),
      }, key);
      return { result: `Proposal ready with ${files.length} file(s). The owner now sees the diff and decides; nothing is committed yet.`, stop: true };
    }
    return { error: "Unknown tool." };
  }

  let out;
  try {
    out = await runAgent({ s, model: sys.agent.modelId, system: sys.text, messages, tools: TOOLS, runTool,
      maxTokens: s.maxTokens, maxRounds: MAX_ROUNDS, softMs: SOFT_DEADLINE_MS, hardMs: HARD_DEADLINE_MS, started });
  } catch (e) {
    if (e instanceof ClaudeError || e instanceof GitHubError) return fail(e.status, e.message, { code: e.code });
    return fail(500, "Something went wrong while the agent was answering. Try again.", { code: "server_error" });
  }

  return json(200, {
    ok: true,
    agent: sys.agent.id,
    reply: out.texts.join("\n\n"),
    proposal,
    notes: out.notes,
    filesRead: read.filesRead,
    usage: out.usage,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  });
};

export const config = { path: "/api/agent-chat" };
