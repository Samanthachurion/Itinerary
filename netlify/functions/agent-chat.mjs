// POST /api/agent-chat: one message to one agent. super_admin only.
// The agent answers with its own instructions, skills and knowledge, on the model in its own file.
// It may read repo files on GitHub and propose changes; a proposal comes back signed so the browser can show
// the diff and send it back unchanged on Approve. Everything fits inside Netlify's 60-second limit for
// synchronous functions: capped max_tokens, a few tool rounds, and a hard deadline.
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail, readJson } from "../lib/http.mjs";
import { systemPrompt } from "../lib/agents.mjs";
import { createMessage, ClaudeError } from "../lib/claude.mjs";
import { github, GitHubError } from "../lib/github.mjs";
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
  { name: "list_files", description: "List files and folders in a repository folder on the main branch. Use an empty path for the top level.", strict: true,
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } },
  { name: "read_file", description: "Read one text file from the repository's main branch.", strict: true,
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } },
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

// Reading is allowed for most repo files, but never .env, .git or files that look like secrets.
function readable(p) {
  const c = checkPath(p);
  if (c.ok) return true;
  return typeof p === "string" && !/(^|\/)\.(env|git)(\/|$|\.)|\.\.|^\/|secret|credential|\.(pem|key)$/i.test(p) && /^[A-Za-z0-9._\/-]{1,200}$/.test(p);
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
  const sys = systemPrompt(String(body?.agent || ""));
  if (!sys) return fail(404, "There's no agent with that name.", { code: "no_agent" });
  if (!sys.agent.modelId) return fail(500, `The agent's model "${sys.agent.model}" isn't in the model map.`, { code: "no_model" });

  const gh = github({ token: s.githubToken, base: s.githubBase, repo: s.repo, branch: s.branch });
  const key = signingKey(s);
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const texts = [], notes = [], filesRead = [];
  let readTotal = 0, proposal = null, usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0 };

  async function runTool(t) {
    const p = String(t.input?.path ?? "").replace(/^\.?\/+/, "");
    if (t.name === "list_files") {
      if (p && !readable(p)) return { error: "That folder can't be listed." };
      const list = await gh.listFiles(p);
      return list ? { result: list.map((e) => `${e.type === "dir" ? "dir " : "file"} ${e.path}`).join("\n") || "(empty)" } : { error: "No such folder." };
    }
    if (t.name === "read_file") {
      if (!readable(p)) return { error: "That file can't be read from the console." };
      if (readTotal > MAX_READ_TOTAL) return { error: "Reading limit for this message reached. Propose with what you have, or ask the owner to send another message." };
      const f = await gh.readFile(p);
      if (!f) return { error: "No such file on the main branch." };
      filesRead.push(p);
      const text = f.text.length > MAX_READ ? f.text.slice(0, MAX_READ) + "\n[… file cut at 60 KB]" : f.text;
      readTotal += text.length;
      return { result: text };
    }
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

  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const elapsed = Date.now() - started;
      if (round > 0 && elapsed > SOFT_DEADLINE_MS) { notes.push("time"); break; }
      const res = await createMessage({
        apiKey: s.claudeKey, base: s.claudeBase, model: sys.agent.modelId, system: sys.text, messages,
        tools: TOOLS, maxTokens: s.maxTokens, effort: s.effort, timeoutMs: HARD_DEADLINE_MS - elapsed,
      });
      for (const k of Object.keys(usage)) usage[k] += res.usage?.[k] || 0;
      const content = Array.isArray(res.content) ? res.content : [];
      const said = content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
      if (said) texts.push(said);
      if (res.stop_reason === "refusal") { notes.push("refusal"); break; }
      if (res.stop_reason === "max_tokens") { notes.push("max_tokens"); break; }
      const uses = content.filter((b) => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !uses.length) break;
      messages.push({ role: "assistant", content });
      const results = [];
      let stop = false;
      for (const t of uses) {
        try {
          const r = await runTool(t);
          results.push({ type: "tool_result", tool_use_id: t.id, content: r.error || r.result, ...(r.error ? { is_error: true } : {}) });
          stop ||= !!r.stop;
        } catch (e) {
          const msg = e instanceof GitHubError && e.code !== "not_file" && e.code !== "too_large" ? e : null;
          if (msg) throw msg;
          results.push({ type: "tool_result", tool_use_id: t.id, content: String(e.message || e), is_error: true });
        }
      }
      if (stop) break;
      messages.push({ role: "user", content: results });
    }
  } catch (e) {
    if (e instanceof ClaudeError || e instanceof GitHubError) return fail(e.status, e.message, { code: e.code });
    return fail(500, "Something went wrong while the agent was answering. Try again.", { code: "server_error" });
  }

  return json(200, {
    ok: true,
    agent: sys.agent.id,
    reply: texts.join("\n\n"),
    proposal,
    notes,
    filesRead,
    usage,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  });
};

export const config = { path: "/api/agent-chat" };
