// Agent Console, end to end in Chromium. Runs the real pages, auth.js, supabase-js and the real Netlify Functions
// (in this process), with stand-ins for Supabase, the Claude API and the GitHub API (knowledge/_tools/console-stubs.mjs).
// No network. Covers: not set up, signed out, non-admin (server 403), the team list, chat on each agent's own
// model, hostile agent text, a proposal shown as a diff, Approve -> commit in the mocked GitHub, a tampered proposal,
// a stale proposal, sensitive files needing a tick, .env refused, the phone layout, and the header links.
// Minimal update 2026-11-30 (Enzo, agent-console-engineer, for the team console; Tess to review): the gate is now the
// public team list plus the "Get your team ready" checklist (#setupChecklist, steps by data-step), rows are .agentRow,
// knowledge moved to "About" (#about), and a signed-in plain user makes no /api call (the browser knows the role; the
// server's 403 is still checked in section 3). Same checks otherwise.
import { serveConsole, startStubs } from "../../_tools/console-stubs.mjs";
import { readdirSync } from "node:fs";
import { playwright, ok, done, ROOT } from "../../_tools/app.mjs";

const SB = "https://testproj.supabase.co";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const mkUser = (id, email) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-11-29T00:00:00Z" });
const mkSession = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", exp })}.sig`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r-" + u.id, user: u }; };
const ADMIN = mkUser("11111111-1111-1111-1111-111111111111", "ana@example.com");
const USER = mkUser("44444444-4444-4444-4444-444444444444", "lu@example.com");
const S_ADMIN = mkSession(ADMIN), S_USER = mkSession(USER);
const ROLE = { [ADMIN.id]: "super_admin", [USER.id]: "user" };

const stubs = await startStubs({
  files: { "README.md": "# Italy Itinerary\n\nA trip planner.\n", "app.js": "// app\n" },
  tokens: { [S_ADMIN.access_token]: { ...ADMIN, role: "super_admin" }, [S_USER.access_token]: { ...USER, role: "user", user_metadata: { role: "super_admin" } } },
});
const config = (on) => `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(on ? SB : "")}; window.SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(on ? "sb_publishable_test" : "")};`;
const { server, url } = await serveConsole({ env: stubs.env });
const browser = await playwright().chromium.launch();

async function newPage({ configured = true, viewport } = {}) {
  const context = await browser.newContext(viewport ? { viewport, isMobile: true, hasTouch: true } : {});
  const page = await context.newPage();
  const log = { errors: [], api: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("response", (r) => { if (r.url().includes("/api/")) log.api.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`); });
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: config(configured) }));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url()), body = req.postDataJSON?.() ?? null;
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password")
      return body.password !== "right-password-1" ? json(400, { code: "invalid_credentials", msg: "Invalid login credentials" })
        : json(200, body.email === ADMIN.email ? S_ADMIN : S_USER);
    if (u.pathname === "/auth/v1/logout") return r.fulfill({ status: 204, body: "" });
    if (u.pathname === "/rest/v1/profiles") {
      const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
      const row = { display_name: null, role: ROLE[id] || "user" };
      return json(200, (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? row : [row]);
    }
    return json(404, { msg: "not stubbed" });
  });
  return { context, page, log };
}
async function signIn(page, email) {
  await page.waitForSelector("#accountBtn:not([hidden])");
  await page.click("#accountBtn");
  await page.fill("#authEmail", email); await page.fill("#authPassword", "right-password-1");
  await page.click("#authSubmit");
  await page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed in"));
  await page.keyboard.press("Escape");
}
const lastReply = (page) => page.$$eval("#log .bubble.agent", (b) => b.length ? b[b.length - 1].firstChild.textContent : "");
async function ask(page, text) {
  const before = await page.$$eval("#log .bubble.agent, #log .bubble.err", (b) => b.length);
  await page.fill("#msgInput", text); await page.click("#sendBtn");
  await page.waitForFunction((n) => document.querySelectorAll("#log .bubble.agent, #log .bubble.err").length > n, before, { timeout: 15000 });
}

// 1. Not set up.
{
  const { context, page, log } = await newPage({ configured: false });
  await page.goto(url + "/agents.html");
  await page.waitForSelector("#setupSteps .step[data-step='1'].todo");
  ok(await page.isVisible("#setupSteps a[href='guide/#step-3']") && await page.locator(".agentRow").count() > 0, "not set up: the team shows, step 1 is next and links to the setup guide");
  ok(log.api.length === 0 && log.errors.length === 0, "not set up: no /api calls, no page errors");
  await context.close();
}

// 2. Signed out, then a non-admin: the server refuses with 403 even though user_metadata claims super_admin.
{
  const { context, page, log } = await newPage();
  await page.goto(url + "/agents.html");
  await page.waitForSelector("#setupSteps .step[data-step='2'].todo #gateSignIn");
  ok(await page.isVisible("#gateSignIn") && log.api.length === 0, "signed out: asks to sign in, nothing requested from the server");
  await page.click("#gateSignIn");
  ok(await page.isVisible("#authDialog"), "signed out: Sign in opens the sign-in sheet");
  await page.keyboard.press("Escape");
  await signIn(page, USER.email);
  await page.waitForFunction(() => /isn't an owner/.test(document.querySelector("#setupSteps .step[data-step='3']").textContent));
  ok(log.api.length === 0, "role 'user': no /api call from the page (the server's 403 is checked below)");
  ok(await page.isVisible("#setupChecklist") && await page.evaluate(() => document.querySelector("#msgInput").readOnly), "role 'user': checklist shown, the message box stays locked");
  await context.close();
}

// 3. Direct calls to the functions without the page.
{
  const hit = (p, tok, body) => fetch(url + p, { method: body ? "POST" : "GET", headers: tok ? { authorization: "Bearer " + tok } : {}, body: body && JSON.stringify(body) }).then((r) => r.status);
  ok(await hit("/api/agents") === 401 && await hit("/api/agent-chat", null, {}) === 401 && await hit("/api/agent-commit", null, {}) === 401, "functions: no token -> 401 on all three");
  ok(await hit("/api/agent-chat", S_USER.access_token, { agent: "qa-engineer", messages: [{ role: "user", content: "hi" }] }) === 403, "functions: non-admin chat -> 403");
  ok(await hit("/api/agent-commit", S_USER.access_token, { proposal: { payload: "x", sig: "y" } }) === 403, "functions: non-admin commit -> 403");
}

// 4. Admin on desktop: team, chat, proposals.
const { context, page, log } = await newPage();
await page.goto(url + "/");
ok(await page.isHidden(".topNav a[href='agents.html']"), "trip page signed out: no Agents link; How it works and Resources are there");
ok(await page.isVisible(".topNav a[href='how-it-works.html']") && await page.isVisible(".topNav a[href='resources.html']"), "trip page: header links to How it works and Resources");
await signIn(page, ADMIN.email);
await page.waitForSelector(".topNav a[href='agents.html']:not([hidden])");
ok(true, "trip page as super_admin: Agents link appears");
await page.click(".topNav a[href='agents.html']");
await page.waitForFunction(() => document.querySelector("#setupChecklist").hidden && document.querySelector(".agentRow"));
const cards = await page.$$eval(".agentRow", (cs) => cs.map((c) => ({ id: c.dataset.agent, name: c.querySelector(".agentName").textContent, model: c.querySelector(".chip").textContent,
  personality: c.querySelector(".agentPersona")?.textContent || "" })));
await page.click(".agentRow[data-agent='netlify-engineer']");
cards.find((c) => c.id === "netlify-engineer").knowledge = await page.textContent("#about .meta");
const teamSize = readdirSync(ROOT + ".claude/agents").filter((f) => f.endsWith(".md")).length;
ok(cards.length === teamSize && cards[0].id === "orchestrator", `team: all ${cards.length} agents in .claude/agents listed, Giulia first`);
const g = cards.find((c) => c.id === "orchestrator"), d = cards.find((c) => c.id === "netlify-engineer");
ok(g?.name === "Giulia" && g.model === "opus" && g.personality.startsWith("Calm, decisive conductor"), "team: Giulia, opus, with her personality");
ok(d?.name === "Dario" && d.model === "haiku" && /Knowledge: \d+ notes?, \d+ examples?/.test(d.knowledge), "team: Dario, haiku, with his knowledge count");
ok(cards.every((c) => c.name && c.model && c.personality), "team: every card has a name, model and personality");

await page.click(".agentRow[data-agent='orchestrator']");
await ask(page, "What do you do?");
ok((await lastReply(page)).startsWith("Ciao! I'm Giulia (orchestrator)"), "chat: Giulia answers");
let req = stubs.log.claude.at(-1);
ok(req.body.model === "claude-opus-5-5" && req.headers["anthropic-version"] && req.body.max_tokens <= 16000, "chat: Giulia runs on the opus model ID with capped max_tokens");
ok(req.body.system[0].text.includes("Your name is **Giulia**") && req.body.system[0].text.includes("knowledge/orchestrator/docs/claude-code-subagents-orchestration.md"), "chat: her own instructions and knowledge folder are in the system prompt");
ok(!JSON.stringify(req.headers).includes("ghtest_token") && req.headers["x-api-key"] === "sk-test-claude", "chat: the Claude key is sent only to the Claude API");

await page.click(".agentRow[data-agent='netlify-engineer']");
await ask(page, "hello");
ok(stubs.log.claude.at(-1).body.model === "claude-haiku-5-5" && (await lastReply(page)).includes("Dario"), "chat: Dario answers on the haiku model ID");

await ask(page, "say something hostile");
ok(await page.evaluate(() => !window.__pwned && document.querySelectorAll("#log img, #log b").length === 0), "chat: agent text shows as text, no markup runs");
ok((await lastReply(page)).includes("<img src=x"), "chat: the hostile text is visible as plain text");

// A proposal: read -> diff -> Approve -> commit in the mocked GitHub.
await page.click(".agentRow[data-agent='ux-designer-apple-hig']");
await ask(page, "Please update the readme");
await page.waitForSelector(".proposal");
ok((await page.textContent(".proposal .path")) === "README.md", "proposal: shows the file");
const adds = await page.$$eval(".proposal .diff .add", (l) => l.map((x) => x.textContent));
const dels = await page.$$eval(".proposal .diff .del", (l) => l.map((x) => x.textContent));
ok(adds.includes("Planned with help from the Agent Console.") && dels.length === 0, "proposal: the diff shows the added line");
ok(stubs.repo.files.get("README.md") === "# Italy Itinerary\n\nA trip planner.\n", "proposal: nothing committed before Approve");
ok((await page.textContent("#log")).includes("Read: README.md"), "proposal: says which files the agent read");

// Tampering: change the proposal on its way to the server.
await page.route("**/api/agent-commit", async (r) => {
  const body = r.request().postDataJSON();
  const p = JSON.parse(Buffer.from(body.proposal.payload, "base64url").toString());
  p.files[0].after = "pwned\n";
  body.proposal.payload = Buffer.from(JSON.stringify(p)).toString("base64url");
  await r.continue({ postData: JSON.stringify(body) });
});
await page.click(".proposal .approve");
await page.waitForFunction(() => /Not committed/.test(document.querySelector(".proposal .result").textContent));
ok((await page.textContent(".proposal .result")).includes("changed after it was made") && stubs.repo.commits.length === 0, "tampered proposal: refused, nothing committed");
await page.unroute("**/api/agent-commit");

await page.click(".proposal .approve");
await page.waitForFunction(() => /Committed to main/.test(document.querySelector(".proposal .result").textContent));
ok(stubs.repo.files.get("README.md").includes("Planned with help from the Agent Console."), "Approve: the change is committed to the mocked GitHub");
const commit = stubs.repo.commits.at(-1);
ok(commit.message.startsWith("Mention the Agent Console in the README") && commit.message.includes("Wren (ux-designer-apple-hig)") && !commit.message.includes("@"), "Approve: clear commit message naming the agent, no email in it");
ok((await page.getAttribute(".proposal .result a", "href")) === `https://github.com/test-owner/test-repo/commit/${commit.sha}`, "Approve: links to the commit");
ok(await page.isHidden(".proposal .approve"), "Approve: the buttons go away after committing");

// Stale: someone else changes the file between the diff and Approve.
await ask(page, "another readme change please");
await page.waitForFunction(() => document.querySelectorAll(".proposal").length === 2);
stubs.pushOutside("README.md", "# Changed elsewhere\n\nA trip planner.\n");
const commitsBefore = stubs.repo.commits.length;
await page.click(".proposal:last-of-type .approve");
await page.waitForFunction(() => /Not committed/.test([...document.querySelectorAll(".proposal")].at(-1).querySelector(".result").textContent));
ok((await page.$$eval(".proposal", (p) => p.at(-1).querySelector(".result").textContent)).includes("changed on GitHub") && stubs.repo.commits.length === commitsBefore, "stale proposal: refused, nothing committed");

// Sensitive files need a tick.
await page.click("#newChatBtn");
await ask(page, "add security headers");
await page.waitForSelector(".proposal .tag.sensitive");
ok(await page.isDisabled(".proposal .approve"), "sensitive file (_headers): Approve is off until the box is ticked");
await page.check(".proposal .warnBox input");
await page.click(".proposal .approve");
await page.waitForFunction(() => /Committed to main/.test(document.querySelector(".proposal .result").textContent));
ok(stubs.repo.files.get("_headers")?.includes("nosniff"), "sensitive file: committed after the tick");

// .env is never allowed.
await ask(page, "write an env file with keys");
ok((await lastReply(page)).includes(".env files are never changed") && !stubs.repo.files.has(".env"), ".env: refused by the server; the agent explains");
ok(log.errors.length === 0, "desktop: no page errors " + log.errors.join("; "));
await page.screenshot({ path: "/tmp/qa-console-desktop.png", fullPage: true });
await context.close();

// 5. Phone layout.
{
  const { context, page, log } = await newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(url + "/agents.html");
  await signIn(page, ADMIN.email);
  await page.waitForFunction(() => document.querySelector("#setupChecklist").hidden && document.querySelector(".agentRow"));
  ok(await page.isHidden("#chat") && await page.isVisible("#agentList"), "phone: the team list first, chat hidden");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(wide <= 390, `phone: no sideways scrolling (${wide}px)`);
  const small = await page.$$eval(".agentRow, #teamAsk, .topNav a, #accountBtn", (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).length);
  ok(small === 0, "phone: buttons and links are at least 44 px tall");
  await page.screenshot({ path: "/tmp/qa-console-phone-team.png" });
  await page.tap(".agentRow[data-agent='qa-engineer']");
  ok(await page.isVisible("#chat") && await page.isHidden("#agentList") && (await page.textContent("#chatTitle")) === "Tess", "phone: tapping Chat opens Tess full width");
  await ask(page, "update the readme for phones");
  await page.waitForSelector(".proposal");
  const pw = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(pw <= 390, `phone: the diff scrolls inside its box, not the page (${pw}px)`);
  const btnH = await page.$eval(".proposal .approve", (b) => b.getBoundingClientRect().height);
  ok(btnH >= 44, "phone: Approve is a full-size touch target");
  await page.screenshot({ path: "/tmp/qa-console-phone-chat.png" });
  await page.tap("#backBtn");
  ok(await page.isVisible("#agentList") && await page.isHidden("#chat"), "phone: Back returns to the team");
  ok(log.errors.length === 0, "phone: no page errors");
  await context.close();
}

// 6. How it works, Resources and the Setup guide.
{
  const { context, page, log } = await newPage();
  for (const p of ["/how-it-works.html", "/resources.html", "/guide/"]) {
    const res = await page.goto(url + p);
    const styled = await page.evaluate(() => getComputedStyle(document.querySelector(".prose")).maxWidth);
    ok(res.status() === 200 && styled === "760px", `${p}: loads with its styles`);
  }
  await page.goto(url + "/resources.html");
  const hrefs = await page.$$eval(".prose a", (as) => as.map((a) => a.getAttribute("href")));
  for (const must of ["https://github.com/Samanthachurion/Itinerary", "https://mcp-api.netlify.app/", "guide/", "https://platform.claude.com/docs/en/models/overview", "https://docs.netlify.com/build/functions/get-started/", "https://supabase.com/docs/guides/database/postgres/row-level-security"])
    ok(hrefs.includes(must), "resources: links " + must);
  await page.goto(url + "/guide/");
  ok((await page.textContent(".prose")).includes("ANTHROPIC_API_KEY") && (await page.textContent(".prose")).includes("GITHUB_TOKEN"), "guide: lists the environment variables");
  await page.setViewportSize({ width: 390, height: 844 });
  ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, "guide on a phone: no sideways scrolling");
  await page.screenshot({ path: "/tmp/qa-guide-phone.png", fullPage: true });
  ok(log.errors.length === 0, "pages: no page errors");
  await context.close();
}

await browser.close(); server.close(); stubs.server.close(); done();
