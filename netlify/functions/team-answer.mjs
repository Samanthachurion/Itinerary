// POST /api/team-answer: "Ask the whole team", step 2 (one run per expert, in parallel) and step 3 (the stress test).
// super_admin only, checked on every request. Read-only: experts may list and read repo files (at most 2 read rounds,
// 80 KB, no new round after 20 s, then a last call with tool_choice "none" so they end with text). No propose_changes
// tool is ever offered here, and the stress test gets no tools at all. Returns a sealed answer for the combine step.
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail, readJson } from "../lib/http.mjs";
import { systemPrompt } from "../lib/agents.mjs";
import { ClaudeError } from "../lib/claude.mjs";
import { github, GitHubError } from "../lib/github.mjs";
import { checkPath } from "../lib/proposal.mjs";
import { runAgent, readTool, READ_TOOLS } from "../lib/run-agent.mjs";
import { LIMITS, STEPS, TESTER, teamKey, sealTeam, openTeam, openAnswers, answerPrompt, reviewPrompt, clipAnswer } from "../lib/team.mjs";

export default async (req) => {
  const started = Date.now();
  if (req.method !== "POST") return fail(405, "Method not allowed.");
  const s = settings();
  const gate = await requireRole(req, { url: s.supabaseUrl, publishableKey: s.supabaseKey });
  if (!gate.ok) return fail(gate.status, gate.error, { code: gate.code });
  const need = missing(s, ["claude", "github"]);
  if (need.length) return fail(503, "The Agent Console isn't fully set up on Netlify yet.", { code: "not_set_up", missing: need });

  const body = await readJson(req, LIMITS.body);
  const key = teamKey(s);
  const opened = openTeam(body?.plan, key, { kind: "team-plan", user: gate.user.id });
  if (!opened.ok) return fail(opened.code === "not_yours" ? 403 : 400, opened.error, { code: opened.code || "bad_plan" });
  const plan = opened.data;
  const agent = String(body?.agent || "");
  const isReview = agent === TESTER && Array.isArray(body?.answers);

  let prompt, tools = [], runTool = null, rounds = 1;
  const read = { filesRead: [], readTotal: 0 };
  if (isReview) {
    if (!plan.stressTest) return fail(400, "This team question has no stress test.", { code: "bad_request" });
    const got = openAnswers(body.answers, null, plan, key, gate.user.id);
    if (!got.ok) return fail(400, got.error, { code: "bad_answer" });
    prompt = reviewPrompt(plan, got.answers);
  } else {
    if (!plan.experts.some((e) => e.agent === agent)) return fail(400, "That agent isn't part of this team question.", { code: "not_in_plan" });
    prompt = answerPrompt(plan, agent);
    const gh = github({ token: s.githubToken, base: s.githubBase, repo: s.repo, branch: s.branch });
    tools = READ_TOOLS; rounds = STEPS.answer.maxRounds;
    runTool = async (t) => (await readTool(t, gh, read, { perFile: STEPS.answer.readPerFile, total: STEPS.answer.readTotal, checkPath })) || { error: "Unknown tool." };
  }
  const sys = systemPrompt(agent, undefined, { mode: "team", lang: plan.lang });
  if (!sys) return fail(404, "There's no agent with that name.", { code: "no_agent" });
  if (!sys.agent.modelId) return fail(500, `The agent's model "${sys.agent.model}" isn't in the model map.`, { code: "no_model" });

  let out;
  try {
    out = await runAgent({ s, model: sys.agent.modelId, system: sys.text, messages: [{ role: "user", content: prompt }],
      tools, runTool, maxTokens: isReview ? STEPS.review.maxTokens : STEPS.answer.maxTokens, maxRounds: rounds,
      softMs: STEPS.answer.softMs, hardMs: STEPS.hardMs, started, finalNoTools: !isReview });
  } catch (e) {
    if (e instanceof ClaudeError || e instanceof GitHubError) return fail(e.status, e.message, { code: e.code });
    return fail(500, "Something went wrong while the agent was answering.", { code: "server_error" });
  }
  const text = clipAnswer(out.texts.join("\n\n"));
  if (!text) return fail(502, out.notes.includes("refusal") ? "The agent declined to answer that." : "The agent didn't answer in time.", { code: out.notes.includes("refusal") ? "refusal" : "no_answer", notes: out.notes });

  const role = isReview ? "review" : "expert";
  const answer = sealTeam({ kind: "team-answer", plan: plan.id, user: gate.user.id, agent, role, text, notes: out.notes, filesRead: read.filesRead }, key);
  return json(200, {
    ok: true, answer, agent, name: sys.agent.name, role, reply: text, notes: out.notes, filesRead: read.filesRead,
    usage: out.usage, seconds: Math.round((Date.now() - started) / 100) / 10,
  });
};

export const config = { path: "/api/team-answer" };
