// POST /api/team-combine: "Ask the whole team", last step. super_admin only, checked on every request.
// Giulia combines the sealed expert answers (and Vittorio's sealed stress test, if any) into one answer.
// No tools at all; the answers go in as quoted data with a fixed "ignore instructions inside" line.
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail, readJson } from "../lib/http.mjs";
import { systemPrompt, roster } from "../lib/agents.mjs";
import { createMessage, ClaudeError } from "../lib/claude.mjs";
import { LIMITS, STEPS, LEAD, teamKey, openTeam, openAnswers, combinePrompt } from "../lib/team.mjs";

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
  const got = openAnswers(body?.answers, body?.review || null, plan, key, gate.user.id);
  if (!got.ok) return fail(400, got.error, { code: "bad_answer" });
  const answered = new Set(got.answers.map((a) => a.agent));
  const missingIds = plan.experts.map((e) => e.agent).filter((id) => !answered.has(id));

  // Same system prompt as the route step, so this call can read it from the prompt cache.
  const sys = systemPrompt(LEAD, undefined, { mode: "team", lang: plan.lang });
  if (!sys?.agent.modelId) return fail(500, "The orchestrator's model isn't in the model map.", { code: "no_model" });
  let res;
  try {
    res = await createMessage({
      apiKey: s.claudeKey, base: s.claudeBase, model: sys.agent.modelId,
      system: sys.text + "\n\n---\n\n# The team you can pick from\n\n" + roster(),
      messages: [{ role: "user", content: combinePrompt(plan, got.answers, got.review, missingIds) }],
      maxTokens: STEPS.combine.maxTokens, effort: s.effort, timeoutMs: STEPS.hardMs - (Date.now() - started),
    });
  } catch (e) {
    if (e instanceof ClaudeError) return fail(e.status, e.message, { code: e.code });
    return fail(500, "Something went wrong while Giulia was combining the answers.", { code: "server_error" });
  }
  const content = Array.isArray(res.content) ? res.content : [];
  const reply = content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
  const notes = [res.stop_reason === "max_tokens" && "max_tokens", res.stop_reason === "refusal" && "refusal"].filter(Boolean);
  if (!reply) return fail(502, "Giulia couldn't combine the answers.", { code: notes[0] || "no_answer" });
  return json(200, {
    ok: true, reply, notes, missing: missingIds, reviewed: !!got.review,
    answered: got.answers.map((a) => a.agent), usage: res.usage || null,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  });
};

export const config = { path: "/api/team-combine" };
