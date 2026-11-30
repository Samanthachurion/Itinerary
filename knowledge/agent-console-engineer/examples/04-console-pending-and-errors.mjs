// The browser side of the fix round, in Chromium against the real functions and the stand-ins (no network):
// - a pending reply belongs to one agent: Send, Cancel and "is thinking" show only in that agent's chat;
// - Cancel drops the question and any late answer from the history and gives the typed text back;
// - every failed send says why (Netlify 504 page, text/plain 500, empty 200, Supabase down) and what to do next;
// - Supabase down on the server isn't shown as signed out; a broken % in the address doesn't stop the page.
// The full browser suite is knowledge/qa-engineer/examples/05-agent-console.mjs and 06-console-independent-qa.mjs.
// Updated 2026-11-30 for the team console: rows are .agentRow (not .agentCard .chatBtn), the old gate is now the
// "Get your team ready" checklist (#setupChecklist), and with no agent in the address the page opens the team.
import { serveConsole, startStubs } from "../../_tools/console-stubs.mjs";
import { playwright, ok, done } from "../../_tools/app.mjs";

const SB = "https://testproj.supabase.co";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const ADMIN = { id: "11111111-1111-1111-1111-111111111111", email: "ana@example.com", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-11-29T00:00:00Z" };
const exp = Math.floor(Date.now() / 1000) + 3600;
const SESSION = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ADMIN.id, email: ADMIN.email, role: "authenticated", exp })}.sig`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r1", user: ADMIN };

const stubs = await startStubs({ tokens: { [SESSION.access_token]: { ...ADMIN, role: "super_admin" } }, slowMs: 1500 });
const { server, url } = await serveConsole({ env: stubs.env });
const browser = await playwright().chromium.launch();

async function adminPage(hash = "") {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = "${SB}"; window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";` }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url());
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/auth/v1/token") return json(200, SESSION);
    if (u.pathname === "/rest/v1/profiles") { const row = { display_name: null, role: "super_admin" }; return json(200, (req.headers().accept || "").includes("vnd.pgrst.object") ? row : [row]); }
    return json(404, {});
  });
  await page.goto(url + "/agents.html" + hash);
  await page.waitForSelector("#accountBtn:not([hidden])");
  await page.click("#accountBtn");
  await page.fill("#authEmail", ADMIN.email); await page.fill("#authPassword", "right-password-1");
  await page.click("#authSubmit");
  await page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed in"));
  await page.keyboard.press("Escape");
  return { context, page, errors };
}
const openAgent = (page, id) => page.click(`.agentRow[data-agent='${id}']`);
const ready = (page) => page.waitForFunction(() => document.querySelector("#setupChecklist").hidden && document.querySelector(".agentRow"), null, { timeout: 15000 });
const bubbles = (page, sel) => page.$$eval("#log " + sel, (b) => b.map((x) => x.textContent));
async function askAndWait(page, text) {
  const n = (await bubbles(page, ".bubble.agent, .bubble.err")).length;
  await page.fill("#msgInput", text); await page.click("#sendBtn");
  await page.waitForFunction((k) => document.querySelectorAll("#log .bubble.agent, #log .bubble.err").length > k, n, { timeout: 15000 });
  return (await bubbles(page, ".bubble.agent, .bubble.err")).at(-1).trim();
}

// ---- 1. A pending reply locks only its own chat; Cancel gives the text back ----
{
  const { context, page, errors } = await adminPage();
  await ready(page);
  await openAgent(page, "qa-engineer");
  await page.fill("#msgInput", "please hang"); await page.click("#sendBtn");
  await page.waitForFunction(() => document.querySelector("#chatStatus").textContent.includes("Tess"));
  ok(await page.isDisabled("#sendBtn") && await page.isVisible("#cancelBtn"), "pending: Send off and Cancel shown in Tess's chat");
  ok(/Tess/.test(await page.getAttribute("#cancelBtn", "aria-label")), "Cancel's accessible name says whose answer it stops");

  await openAgent(page, "orchestrator");
  ok(await page.isEnabled("#sendBtn") && await page.isHidden("#cancelBtn") && (await page.textContent("#chatStatus")) === "", "another agent's chat: Send on, no Cancel, no 'Tess is thinking'");
  ok((await askAndWait(page, "hello giulia")).includes("hello giulia"), "another agent answers while Tess is still pending");

  await openAgent(page, "qa-engineer");
  ok(await page.isVisible("#cancelBtn") && /Tess is thinking/.test(await page.textContent("#chatStatus")), "back in Tess's chat: still pending, status shown");
  await page.click("#cancelBtn");
  await page.waitForFunction(() => document.querySelector("#cancelBtn").hidden);
  ok((await page.inputValue("#msgInput")) === "please hang", "Cancel: the typed text is back in the box");
  ok((await bubbles(page, ".bubble")).length === 0 && /Cancelled/.test(await page.textContent("#chatStatus")), "Cancel: the question is gone from the chat and the status says Cancelled");
  ok(await page.isEnabled("#sendBtn"), "Cancel: Send is on again");

  // After a cancel the history sent next has only the new question.
  await askAndWait(page, "next question");
  const sent = stubs.log.claude.at(-1).body.messages;
  ok(sent.length === 1 && sent[0].content === "next question", "the cancelled question never reaches the next request's history");

  // A slow reply that arrives after Cancel is ignored.
  await page.fill("#msgInput", "slow please"); await page.click("#sendBtn");
  await page.waitForSelector("#cancelBtn:not([hidden])"); await page.click("#cancelBtn");
  await page.waitForTimeout(2200);
  ok(!(await bubbles(page, ".bubble.agent")).some((t) => t.includes("slow answer")), "a late answer after Cancel is not shown");

  // New chat while pending: the old request is dropped, nothing shows up later.
  await page.fill("#msgInput", "slow again"); await page.click("#sendBtn");
  await page.waitForSelector("#cancelBtn:not([hidden])");
  await page.click("#newChatBtn");
  ok(await page.isHidden("#cancelBtn") && await page.isEnabled("#sendBtn"), "New chat while pending: Send on, Cancel gone");
  await page.waitForTimeout(2200);
  ok((await bubbles(page, ".bubble")).length === 0, "New chat while pending: the late answer doesn't appear in the new chat");

  // Drafts stay with their agent.
  await page.fill("#msgInput", "draft for tess");
  await openAgent(page, "orchestrator"); ok((await page.inputValue("#msgInput")) === "", "switching agents: the other chat's box is empty");
  await openAgent(page, "qa-engineer"); ok((await page.inputValue("#msgInput")) === "draft for tess", "switching back: the draft is still there");
  await page.fill("#msgInput", "");

  // ---- 2. Every failed send has a reason and a next step ----
  const shapes = [
    ["Netlify 504 HTML page", { status: 504, contentType: "text/html", body: "<html>Task timed out</html>" }, /took too long.*smaller/],
    ["500 text/plain", { status: 500, contentType: "text/plain", body: "boom" }, /server had a problem.*Try again/],
    ["empty 200", { status: 200, contentType: "application/json", body: "{}" }, /came back empty.*Try again/],
    ["404 with no JSON", { status: 404, contentType: "text/html", body: "nope" }, /error 404/],
  ];
  for (const [label, resp, expect] of shapes) {
    await page.route("**/api/agent-chat", (r) => r.fulfill(resp));
    const t = await askAndWait(page, "x");
    ok(t.startsWith("Your message wasn't sent.") && expect.test(t), `${label}: "${t}"`);
    ok(!t.includes("<html>") && !t.includes("boom"), `${label}: the raw body isn't shown`);
    await page.unroute("**/api/agent-chat"); await page.fill("#msgInput", "");
  }

  // A commit call with no clear answer: the page says it may have landed and to check GitHub first.
  await askAndWait(page, "update the readme");
  await page.waitForSelector(".proposal .approve");
  await page.route("**/api/agent-commit", (r) => r.fulfill({ status: 504, contentType: "text/html", body: "<html>timeout</html>" }));
  await page.click(".proposal .approve");
  await page.waitForFunction(() => document.querySelector(".proposal .result.err"));
  ok(/may or may not have gone through.*GitHub/.test(await page.textContent(".proposal .result")) && await page.isEnabled(".proposal .approve"), "commit 504: 'may or may not have gone through, check GitHub', Approve available again");
  await page.unroute("**/api/agent-commit");
  await page.fill("#msgInput", "");

  // ---- 3. Supabase down on the server: a reason, not "signed out" ----
  stubs.faults.supabase = 500;
  const t = await askAndWait(page, "hello");
  ok(/Can't reach sign-in right now/.test(t) && await page.isHidden("#setupChecklist") && (await page.inputValue("#msgInput")) === "hello", "Supabase down while chatting: plain reason, still in the console, text kept");
  await page.fill("#msgInput", "");
  await page.reload();
  const step3 = "#setupSteps .step[data-step='3']";
  await page.waitForFunction((s) => /Can't reach sign-in/.test(document.querySelector(s)?.textContent || ""), step3, { timeout: 15000 });
  ok(await page.locator(step3 + " button").count() === 1 && await page.isVisible("#setupChecklist"), "Supabase down on load: step 3 says 'Can't reach sign-in' with Check again (not 'sign in')");
  stubs.faults.supabase = null;
  await page.click(step3 + " button");
  await ready(page);
  ok(true, "Supabase back: Try again opens the console");
  ok(errors.length === 0, "no page errors " + errors.join("; "));
  await context.close();
}

// ---- 4. A broken % escape in the address ----
{
  const { context, page, errors } = await adminPage("#%E0%A4%A");
  const loaded = await ready(page).then(() => true, () => false);
  ok(loaded && (await page.textContent("#chatTitle")) === "Ask the whole team" && errors.length === 0, "agents.html#%E0%A4%A: the console loads and falls back to the team " + errors.join("; "));
  await context.close();
}

await browser.close();
server.closeAllConnections?.(); server.close(); stubs.server.closeAllConnections?.(); stubs.server.close();
done();
process.exit(process.exitCode || 0);
