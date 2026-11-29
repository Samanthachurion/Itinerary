// The three functions end to end against stand-ins (no network): guard, chat with tool use, commit on Approve,
// and every refusal on the way. The browser side is tested in knowledge/qa-engineer/examples/05-agent-console.mjs.
import { ok, done } from "../../_tools/app.mjs";
import { startStubs, serveConsole } from "../../_tools/console-stubs.mjs";

const stubs = await startStubs({ files: { "README.md": "# Italy Itinerary\n\nA trip planner.\n" }, slowMs: 300 });
const { server, url } = await serveConsole({ env: stubs.env });
const call = async (p, tok, body) => {
  const r = await fetch(url + p, { method: body ? "POST" : "GET", headers: tok ? { authorization: "Bearer " + tok } : {}, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json(), headers: r.headers };
};
const ADMIN = "test-admin-token", USER = "test-user-token";

ok((await call("/api/agents")).status === 401, "no token: 401");
ok((await call("/api/agents", "not-a-real-token")).status === 401, "unknown token: 401");
ok((await call("/api/agents", USER)).status === 403, "role user (even with super_admin in user_metadata): 403");
const list = await call("/api/agents", ADMIN);
ok(list.status === 200 && list.data.agents.length >= 13 && list.headers.get("cache-control") === "no-store", "super_admin: the team, not cached");
ok(stubs.log.supabase.every((c) => c.apikey === "sb_publishable_test"), "only the publishable key is sent to Supabase");

const chat = await call("/api/agent-chat", ADMIN, { agent: "travel-planner-italy", messages: [{ role: "user", content: "update the readme" }] });
ok(chat.status === 200 && chat.data.proposal && chat.data.filesRead.includes("README.md"), "chat: the agent reads a file and proposes a change");
const reqs = stubs.log.claude.slice(-2).map((c) => c.body);
ok(reqs.every((b) => b.model === "claude-sonnet-5-5" && b.max_tokens === 4000 && b.output_config.effort === "low" && !("temperature" in b)), "chat: Chiara's model, capped tokens, low effort, no temperature");
ok(reqs[1].messages.at(-1).content[0].type === "tool_result" && reqs[1].messages.at(-2).content.some((b) => b.type === "tool_use"), "chat: the tool result goes back with the assistant's tool call");
ok(!JSON.stringify(stubs.log.claude).includes("ghtest_token"), "the GitHub token never reaches the Claude API");
ok(stubs.repo.commits.length === 0, "chat alone never commits");

ok((await call("/api/agent-chat", ADMIN, { agent: "../secrets", messages: [{ role: "user", content: "hi" }] })).status === 404, "chat: unknown agent: 404");
ok((await call("/api/agent-chat", ADMIN, { agent: "qa-engineer", messages: [{ role: "assistant", content: "hi" }] })).status === 400, "chat: history must start and end with the user");

const p = chat.data.proposal;
ok((await call("/api/agent-commit", USER, { proposal: p })).status === 403, "commit: role user: 403 (checked again at commit time)");
const fake = { ...p, payload: p.payload.slice(0, -4) + "AAAA" };
ok((await call("/api/agent-commit", ADMIN, { proposal: fake })).status === 400, "commit: a changed payload is refused");
const okCommit = await call("/api/agent-commit", ADMIN, { proposal: p });
ok(okCommit.status === 200 && stubs.repo.files.get("README.md").includes("Agent Console") && stubs.repo.commits.length === 1, "commit: Approve commits the reviewed change");
ok(/Proposed in the Agent Console by Chiara \(travel-planner-italy\)/.test(stubs.repo.commits[0].message), "commit: the message names the agent");
ok(stubs.log.github.some((l) => l.startsWith("PATCH /repos/test-owner/test-repo/git/refs/heads/main")), "commit: the branch is moved with a normal (not forced) update");
ok((await call("/api/agent-commit", ADMIN, { proposal: p })).data.code === "stale", "commit: the same proposal can't be committed twice");

const sens = await call("/api/agent-chat", ADMIN, { agent: "netlify-engineer", messages: [{ role: "user", content: "add security headers" }] });
ok((await call("/api/agent-commit", ADMIN, { proposal: sens.data.proposal })).data.code === "confirm_sensitive", "commit: _headers needs the extra confirmation");
ok((await call("/api/agent-commit", ADMIN, { proposal: sens.data.proposal, confirmSensitive: true })).status === 200, "commit: with the confirmation it goes through");

const envTry = await call("/api/agent-chat", ADMIN, { agent: "security", messages: [{ role: "user", content: "write an env file" }] });
ok(envTry.status === 200 && !envTry.data.proposal && /never changed/.test(envTry.data.reply), "chat: a proposal for .env is refused and the agent is told why");

for (const k of ["ANTHROPIC_API_KEY", "GITHUB_TOKEN"]) {
  const keep = process.env[k]; delete process.env[k];
  const r = await call("/api/agent-chat", ADMIN, { agent: "qa-engineer", messages: [{ role: "user", content: "hi" }] });
  ok(r.status === 503 && r.data.missing.includes(k) && !JSON.stringify(r.data).includes("sk-test"), `missing ${k}: 503 naming the variable, never a value`);
  process.env[k] = keep;
}
// Supabase can't answer: still denied (fails closed), but as 503 auth_unavailable, not as "signed out".
const unavailable = async (label) => {
  for (const p of ["/api/agents", "/api/agent-chat", "/api/agent-commit"]) {
    const r = await call(p, ADMIN, p === "/api/agents" ? undefined : { agent: "qa-engineer", messages: [{ role: "user", content: "hi" }] });
    if (!(r.status === 503 && r.data.code === "auth_unavailable" && !r.data.agents && !r.data.reply)) return ok(false, `${label}: ${p} answered ${r.status} ${r.data.code}`);
  }
  ok(true, `${label}: 503 auth_unavailable on all three functions (denied, not "signed out")`);
};
const keepSb = process.env.SUPABASE_URL;
process.env.SUPABASE_URL = "http://127.0.0.1:9"; await unavailable("Supabase unreachable");
process.env.SUPABASE_URL = stubs.base + "/nowhere"; await unavailable("wrong SUPABASE_URL (404)");
process.env.SUPABASE_URL = keepSb;
for (const f of [500, 429, "garbled"]) { stubs.faults.supabase = f; await unavailable(`Supabase answers ${f}`); }
stubs.faults.supabase = null;
const stillOut = await call("/api/agents", "not-a-real-token");
ok(stillOut.status === 401 && stillOut.data.code === "expired", "a token Supabase refuses is still 401 expired");
ok((await call("/api/agents", ADMIN)).status === 200, "Supabase back: the admin gets in again");

// The stand-in's "slow" keyword really waits (it used to answer {} at once).
const t0 = Date.now();
const slow = await call("/api/agent-chat", ADMIN, { agent: "qa-engineer", messages: [{ role: "user", content: "a slow one" }] });
ok(slow.status === 200 && /slow answer/.test(slow.data.reply) && Date.now() - t0 >= 250, `stand-in "slow" waits, then answers (${Date.now() - t0} ms)`);

server.close(); stubs.server.close(); done();
