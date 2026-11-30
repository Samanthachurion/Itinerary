// POST /api/team-route: "Ask the whole team", step 1. super_admin only, checked on every request.
// Giulia (the orchestrator) picks 1-4 experts and whether Vittorio stress-tests their answers, or the owner picks
// (then no Claude call is made). Returns a sealed plan that the later steps accept; the question lives inside it.
// Giulia must answer through one strict tool. These models refuse a forced tool_choice, so it is "auto" with only
// pick_experts offered, and no tool call means "no_pick" (the page then lets the owner pick by hand).
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail, readJson } from "../lib/http.mjs";
import { systemPrompt, roster } from "../lib/agents.mjs";
import { createMessage, ClaudeError } from "../lib/claude.mjs";
import { LIMITS, STEPS, LEAD, TESTER, teamKey, sealTeam, cleanPick, cleanQuestion, cleanLang, pickTool, routePrompt, experts } from "../lib/team.mjs";

export default async (req) => {
  const started = Date.now();
  if (req.method !== "POST") return fail(405, "Method not allowed.");
  const s = settings();
  const gate = await requireRole(req, { url: s.supabaseUrl, publishableKey: s.supabaseKey });
  if (!gate.ok) return fail(gate.status, gate.error, { code: gate.code });
  const need = missing(s, ["claude", "github"]);
  if (need.length) return fail(503, "The Agent Console isn't fully set up on Netlify yet.", { code: "not_set_up", missing: need });

  const body = await readJson(req, LIMITS.body);
  const question = cleanQuestion(body?.question);
  if (!question) return fail(400, `Ask a question of up to ${LIMITS.question} characters.`, { code: "bad_request" });
  const context = typeof body?.context === "string" ? body.context.trim().slice(0, LIMITS.context) : "";
  const lang = cleanLang(body?.lang);
  const plan = { kind: "team-plan", user: gate.user.id, question, context, lang, reason: "", stressReason: "", picked: "lead" };
  let usage = null;

  if (body?.pick) {
    // The owner chose the experts: no Claude call.
    const p = cleanPick(body.pick.experts, body.pick.stressTest === true);
    if (!p.ok) return fail(400, "Pick 1 to 4 experts from the team.", { code: "bad_pick" });
    Object.assign(plan, { experts: p.experts, stressTest: p.stressTest, picked: "owner" });
  } else {
    const sys = systemPrompt(LEAD, undefined, { mode: "team", lang });
    if (!sys?.agent.modelId) return fail(500, "The orchestrator's model isn't in the model map.", { code: "no_model" });
    let res;
    try {
      res = await createMessage({
        apiKey: s.claudeKey, base: s.claudeBase, model: sys.agent.modelId,
        system: sys.text + "\n\n---\n\n# The team you can pick from\n\n" + roster(),
        messages: [{ role: "user", content: routePrompt(plan) }],
        tools: [pickTool()], toolChoice: { type: "auto" },
        maxTokens: STEPS.route.maxTokens, effort: s.effort, timeoutMs: STEPS.hardMs - (Date.now() - started),
      });
    } catch (e) {
      if (e instanceof ClaudeError) return fail(e.status, e.message, { code: e.code });
      return fail(500, "Something went wrong while Giulia was choosing experts.", { code: "server_error" });
    }
    usage = res.usage || null;
    const call = (Array.isArray(res.content) ? res.content : []).find((b) => b.type === "tool_use" && b.name === "pick_experts");
    const p = call ? cleanPick(call.input?.experts, call.input?.stress_test === true) : { ok: false };
    if (!p.ok) return fail(502, "Giulia couldn't choose experts for this question.", { code: res.stop_reason === "refusal" ? "refusal" : "no_pick" });
    Object.assign(plan, {
      experts: p.experts, stressTest: p.stressTest,
      reason: String(call.input?.reason || "").trim().slice(0, LIMITS.reason),
      stressReason: String(call.input?.stress_reason || "").trim().slice(0, LIMITS.reason),
    });
  }

  const key = teamKey(s);
  const sealed = sealTeam(plan, key);
  const names = new Map(experts().map((a) => [a.id, a.name]));
  return json(200, {
    ok: true,
    plan: sealed,
    experts: plan.experts.map((e) => ({ agent: e.agent, name: names.get(e.agent), focus: e.focus })),
    stressTest: plan.stressTest,
    tester: { agent: TESTER, name: names.get(TESTER) || TESTER },
    reason: plan.reason, stressReason: plan.stressReason, picked: plan.picked,
    usage, seconds: Math.round((Date.now() - started) / 100) / 10,
  });
};

export const config = { path: "/api/team-route" };
