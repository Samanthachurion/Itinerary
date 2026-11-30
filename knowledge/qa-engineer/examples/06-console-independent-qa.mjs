// Independent QA of the Agent Console and the new pages (agents.html, how-it-works.html, resources.html, guide/).
// Real pages, auth.js, supabase-js and the real Netlify Functions (in this process); Supabase, Claude and GitHub are
// stand-ins (knowledge/_tools/console-stubs.mjs). No real network. Screenshots go to $QA_SHOTS (default: the temp folder).
// Adds to 05-agent-console.mjs: every one of the agents on its own prompt/model, Discard, double-click Approve, expired
// and tampered proposals, hostile and very long text, failures of Claude / GitHub / Supabase / timeouts, keyboard and
// screen-reader basics, the phone at 390 and 320 px, dark mode (contrast), links on every page.
// A line that starts with "KNOWN BUG" documents a defect that is still open: it is reported, not counted as a pass.
// Fixed defects (error reasons, Supabase down, per-agent pending and Cancel, Agents link on every page, "slow" and
// "hang" keywords, bad % in the address, AA contrast) are now real checks. Still open: two h1 on agents.html and the
// 32 px Knowledge summary.
// Minimal update 2026-11-30 (Enzo, agent-console-engineer, for the team console; Tess to review): the gate is now the
// public team list plus the "Get your team ready" checklist (#setupChecklist, steps by data-step, step 2's button is
// #gateSignIn); rows are .agentRow; personality/job/knowledge moved to "About" (#about); a plain user's browser makes
// no /api call (the server's 403 is still checked); no agent in the address opens the team; agent ids in hrefs are
// routes, not anchors; and on keyboards Enter now sends (Shift+Enter adds a line), per the 2026-11-30 decision.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdirSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { serveConsole, startStubs } from "../../_tools/console-stubs.mjs";
import { playwright, ok, done, ROOT } from "../../_tools/app.mjs";
import { seal, signingKey, blobSha } from "../../../netlify/lib/proposal.mjs";
import { createMessage } from "../../../netlify/lib/claude.mjs";
import { github } from "../../../netlify/lib/github.mjs";

const SHOTS = process.env.QA_SHOTS || path.join(os.tmpdir(), "qa-06");
mkdirSync(SHOTS, { recursive: true });
const shot = (page, name, o = {}) => page.screenshot({ path: path.join(SHOTS, name + ".png"), ...o });
const bug = (label) => console.log("KNOWN BUG " + label);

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
  files: { "README.md": "# Italy Itinerary\n\nA trip planner.\n", "app.js": "// app\n", "docs/notes.md": "one\ntwo\nthree\n" },
  tokens: { [S_ADMIN.access_token]: { ...ADMIN, role: "super_admin" }, [S_USER.access_token]: { ...USER, role: "user", user_metadata: { role: "super_admin" } } },
  slowMs: 1500, // the whole word "slow" in a message answers after this long; "hang" never answers
});
const GOOD_ENV = { ...stubs.env };
const setEnv = (o) => Object.assign(process.env, o);
const resetEnv = () => { setEnv(GOOD_ENV); };
const DEAD = "http://127.0.0.1:9"; // nothing listens here
const config = (on) => `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(on ? SB : "")}; window.SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(on ? "sb_publishable_test" : "")};`;
const { server, url } = await serveConsole({ env: stubs.env });
const browser = await playwright().chromium.launch();

async function newPage({ configured = true, viewport, colorScheme, session } = {}) {
  const context = await browser.newContext({ ...(viewport ? { viewport, isMobile: true, hasTouch: true } : {}), ...(colorScheme ? { colorScheme } : {}) });
  const page = await context.newPage();
  const log = { errors: [], console: [], api: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.console.push(m.text()); });
  page.on("response", (r) => { if (r.url().includes("/api/")) log.api.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`); });
  if (session) await page.addInitScript((s) => localStorage.setItem("sb-testproj-auth-token", s), JSON.stringify(session));
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: config(configured) }));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url()), body = req.postDataJSON?.() ?? null;
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password")
      return body.password !== "right-password-1" ? json(400, { code: "invalid_credentials", msg: "Invalid login credentials" }) : json(200, body.email === ADMIN.email ? S_ADMIN : S_USER);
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
async function adminConsole(opts = {}) {
  const p = await newPage(opts);
  await p.page.goto(url + "/agents.html");
  await signIn(p.page, ADMIN.email);
  await ready(p.page);
  // The page opens "Ask the whole team" first now; these single-agent tests start in Giulia's chat as before.
  if (!opts.viewport) await p.page.click(".agentRow[data-agent='orchestrator']");
  return p;
}
const ready = (page) => page.waitForFunction(() => document.querySelector("#setupChecklist").hidden && document.querySelector(".agentRow"), null, { timeout: 15000 });
const count = (page, sel) => page.$$eval(sel, (e) => e.length);
const lastReply = (page) => page.$$eval("#log .bubble.agent", (b) => b.length ? b[b.length - 1].firstChild.textContent : "");
const lastBubble = (page) => page.$$eval("#log .bubble.agent, #log .bubble.err", (b) => b.length ? b[b.length - 1].textContent : "");
async function ask(page, text, { wait = true } = {}) {
  const before = await count(page, "#log .bubble.agent, #log .bubble.err");
  await page.fill("#msgInput", text); await page.click("#sendBtn");
  if (wait) await page.waitForFunction((n) => document.querySelectorAll("#log .bubble.agent, #log .bubble.err").length > n, before, { timeout: 15000 });
}
const wideness = (page) => page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));

// An independent reading of the agent files (not the app's code).
const agentFiles = readdirSync(ROOT + ".claude/agents").filter((f) => f.endsWith(".md")).sort();
const MODELS = JSON.parse(readFileSync(ROOT + "netlify/lib/agent-models.json", "utf8")).models;
const front = (f) => { const t = readFileSync(ROOT + ".claude/agents/" + f, "utf8"); const g = (k) => (t.match(new RegExp("^" + k + ":\\s*(.*)$", "m"))?.[1] || "").replace(/^"|"$/g, "");
  const body = t.split("\n---\n").slice(1).join("\n---\n"); return { id: g("name"), model: g("model"), skills: [...(t.split("\n---\n")[0].match(/skills:\n((?:\s+- .*\n?)*)/)?.[1] || "").matchAll(/- (.+)/g)].map((m) => m[1].trim()),
    name: body.match(/Your name is \*\*([^*]+)\*\*/)?.[1] }; };
const TEAM = agentFiles.map(front);
const kfiles = (id) => ["docs", "examples"].flatMap((s) => existsSync(`${ROOT}knowledge/${id}/${s}`) ? readdirSync(`${ROOT}knowledge/${id}/${s}`, { recursive: true }) : []).length;

// A sealed proposal the page can display and the real /api/agent-commit can verify (same signing key as the functions).
function fakeProposal({ files, summary = "Test proposal.", message = "Test commit", user = ADMIN.id, now = Date.now() }) {
  const key = signingKey({ signingSecret: process.env.PROPOSAL_SIGNING_SECRET || "", githubToken: process.env.GITHUB_TOKEN });
  const data = { agent: "qa-engineer", agentName: "Tess", user, repo: "test-owner/test-repo", branch: "main", message, summary, files };
  return seal(data, key, now);
}
const repoFile = (p) => { const t = stubs.repo.files.get(p); return t === undefined ? { baseSha: null, before: null } : { baseSha: blobSha(t), before: t }; };
async function mockChatWith(page, sealedProposal, reply = "Here you go.") {
  await page.route("**/api/agent-chat", (r) => r.fulfill({ json: { ok: true, agent: "qa-engineer", reply, proposal: sealedProposal, notes: [], filesRead: [], usage: {}, seconds: 0.1 } }));
}

// ================= 1. Links and pages =================
const PAGES = ["/", "/how-it-works.html", "/resources.html", "/guide/", "/agents.html"];
{
  const { context, page, log } = await newPage();
  const seen = new Set();
  for (const p of PAGES) {
    const res = await page.goto(url + p);
    ok(res.status() === 200, `${p}: loads (200)`);
    ok(await page.evaluate(() => document.title.length > 3 && !!document.querySelector("h1") && document.documentElement.lang === "en"), `${p}: has a title, an h1 and lang`);
    ok(await page.evaluate(() => !!document.querySelector("meta[name=viewport]")), `${p}: viewport meta`);
    const links = await page.$$eval("a[href]", (as) => as.map((a) => ({ href: a.getAttribute("href"), abs: a.href, target: a.target, rel: a.rel, text: a.textContent.trim() })));
    for (const l of links) {
      if (/^https?:/.test(l.href)) {
        ok(/^https:\/\/[^\s]+$/.test(l.href) && !/[<>"'\s]/.test(l.href), `${p}: external link is https and well-formed: ${l.href}`);
        if (l.target === "_blank") ok(/noopener/.test(l.rel), `${p}: target=_blank has rel=noopener: ${l.href}`);
      } else if (l.href.startsWith("#") && p === "/agents.html" && (l.href === "#team" || TEAM.some((x) => "#" + x.id === l.href))) {
        ok(true, `${p}: ${l.href} is a chat route (team or agent id), not an anchor`);
      } else if (l.href.startsWith("#")) {
        ok(await page.evaluate((id) => !!document.getElementById(id), l.href.slice(1)), `${p}: in-page anchor ${l.href} exists`);
      } else if (!seen.has(l.abs)) {
        seen.add(l.abs);
        const r = await fetch(l.abs);
        ok(r.status === 200, `${p}: internal link ${l.href} -> ${new URL(l.abs).pathname} is 200`);
      }
      ok(l.text.length > 0 || (await page.$eval(`a[href="${l.href}"]`, (a) => !!a.getAttribute("aria-label"))), `${p}: link ${l.href} has text`);
    }
  }
  // Duplicate hrefs on resources
  await page.goto(url + "/resources.html");
  const hrefs = await page.$$eval(".prose a", (as) => as.map((a) => a.getAttribute("href")));
  const ext = hrefs.filter((h) => /^https:/.test(h));
  console.log(`INFO resources.html has ${ext.length} external links, ${new Set(ext).size} distinct`);
  // Header: clicking every visible link on every page lands on the right page and marks it current.
  for (const p of PAGES.filter((x) => x !== "/agents.html")) {
    for (const target of ["how-it-works.html", "resources.html"]) {
      await page.goto(url + p);
      const a = page.locator(`.topNav a[href$='${target}']`);
      await a.click();
      await page.waitForURL("**/" + target);
      ok(await page.getAttribute(`.topNav a[href$='${target}']`, "aria-current") === "page", `header on ${p} -> ${target}: opens, marked as current page`);
    }
    await page.goto(url + p);
    const home = p === "/" ? null : page.locator(".topNav a", { hasText: "Trip" });
    if (home) { await home.click(); await page.waitForURL(url + "/"); ok(true, `header on ${p} -> Trip`); }
    if (p !== "/") { await page.goto(url + p); await page.locator(".top .home").click(); await page.waitForURL(url + "/"); ok(true, `${p}: logo link goes home`); }
    ok(await page.isHidden(".topNav a[data-admin-only]"), `${p}: signed out: the Agents link is hidden`);
  }
  await page.goto(url + "/");
  ok(await page.$$eval(".topNav a", (a) => a.map((x) => x.getAttribute("href")).includes("how-it-works.html")), "trip page header lists How it works");
  ok(log.errors.length === 0, "link tour: no page errors " + log.errors.join("; "));
  await context.close();
}

// The Agents link on every page for a signed-in super_admin (and not for a plain user), from the saved session.
for (const p of ["/", "/how-it-works.html", "/resources.html", "/guide/"]) {
  for (const [who, sess, shown] of [["super_admin", S_ADMIN, true], ["plain user", S_USER, false]]) {
    const { context, page, log } = await newPage({ session: sess });
    await page.goto(url + p);
    await page.waitForFunction(() => !window.ItineraryAuth?.configured || window.ItineraryAuth.ready, null, { timeout: 10000 });
    await page.waitForTimeout(400);
    const vis = await page.$$eval(".topNav a[data-admin-only]", (as) => as.map((a) => !a.hidden && a.offsetParent !== null));
    ok(vis.length === 1 && vis[0] === shown, `${p}: signed in as ${who}: the Agents link is ${shown ? "shown" : "hidden"}`);
    if (shown) {
      const href = await page.getAttribute(".topNav a[data-admin-only]", "href");
      await page.click(".topNav a[data-admin-only]");
      await page.waitForURL("**/agents.html");
      ok(href.endsWith("agents.html"), `${p}: the Agents link opens agents.html (${href})`);
    }
    ok(log.errors.length === 0, `${p}: signed in as ${who}: no page errors ${log.errors.join("; ")}`);
    await context.close();
  }
}

// ================= 2. Gates: not set up, signed out, plain user, admin, server problems =================
{
  const { context, page, log } = await newPage({ configured: false });
  await page.goto(url + "/agents.html");
  await page.waitForSelector("#setupSteps .step[data-step='1'].todo");
  ok(await page.evaluate(() => document.querySelector("#msgInput").readOnly) && log.api.length === 0, "not set up: team shown, box locked, no API call");
  ok(await page.evaluate(() => document.querySelector("#chatStatus").getAttribute("role") === "status"), "checklist changes are announced through the status line");
  await context.close();
}
{
  // Trip page with sign-in off and on, signed out: works exactly as before.
  for (const configured of [false, true]) {
    const { context, page, log } = await newPage({ configured });
    await page.goto(url + "/");
    await page.fill("#address", "Piazza del Colosseo"); // typing doesn't break
    ok(await page.isVisible("#addBtn") && log.errors.length === 0, `trip page (sign-in ${configured ? "on" : "off"}, signed out): loads, no page errors`);
    ok(await page.isHidden(".topNav a[data-admin-only]") && log.api.length === 0, `trip page (sign-in ${configured ? "on" : "off"}): no Agents link, no /api calls`);
    await context.close();
  }
}
{
  const { context, page, log } = await newPage();
  await page.goto(url + "/agents.html");
  await page.waitForSelector("#setupSteps .step[data-step='2'].todo #gateSignIn");
  ok(await page.isVisible("#gateSignIn") && await page.evaluate(() => document.querySelector("#msgInput").readOnly), "signed out: Sign in is the next step, box locked");
  await page.focus("#gateSignIn"); await page.keyboard.press("Enter");
  ok(await page.isVisible("#authDialog"), "gate signed out: Enter on the Sign in button opens the sheet");
  await page.keyboard.press("Escape");
  await signIn(page, USER.email);
  await page.waitForFunction(() => /isn't an owner/.test(document.querySelector("#setupSteps .step[data-step='3']").textContent));
  ok((await page.textContent("#setupSteps .step[data-step='3']")).includes(USER.email) && await page.evaluate(() => document.querySelector("#msgInput").readOnly), "plain user: step 3 names the account, box locked");
  ok(await page.evaluate(() => !document.querySelector("#about li") && !document.querySelector("#log .bubble")) && log.api.length === 0, "plain user: no knowledge list, no chat, no /api call");
  ok(await page.isHidden(".topNav a[data-admin-only]"), "gate plain user: the Agents link stays hidden (user_metadata says super_admin, profile says user)");
  // Sign out hides the console again.
  await context.close();
}
{
  // Admin signs out while on the console.
  const { context, page } = await adminConsole();
  await page.click("#accountBtn"); await page.click("#signOutBtn");
  await page.waitForSelector("#setupSteps .step[data-step='2'].todo");
  ok(await page.isVisible("#setupChecklist") && await page.evaluate(() => document.querySelector("#msgInput").readOnly), "admin signs out on the console: back to 'Sign in' as the next step, box locked");
  await context.close();
}
{
  // The server isn't fully set up: the page says which names are missing; "Add your Claude key" is the next step and
  // the box stays locked (the server would refuse the chat with 503 not_set_up anyway: 05-agent-console checks that).
  setEnv({ ANTHROPIC_API_KEY: "" });
  const { context, page } = await newPage();
  await page.goto(url + "/agents.html");
  await signIn(page, ADMIN.email);
  await page.waitForSelector("#setupSteps .step[data-step='4'].todo");
  const banner = await page.textContent("#setupBanner");
  ok(await page.isVisible("#setupBanner") && banner.includes("ANTHROPIC_API_KEY") && !banner.includes("sk-test"), "server missing a key: banner names it (never a value)");
  ok(await page.getAttribute("#setupBanner", "role") === "status", "banner has role=status");
  ok(await page.evaluate(() => document.querySelector("#msgInput").readOnly) && await page.isVisible("#setupSteps .step[data-step='4'] a[href='guide/#step-5']"), "server missing a key: step 4 is next with the guide link, box locked");
  await context.close(); resetEnv();
}
{
  // Supabase key on the server is a secret key: refused.
  setEnv({ SUPABASE_PUBLISHABLE_KEY: "sb_secret_abcdefghijklmnop" });
  const { context, page } = await newPage();
  await page.goto(url + "/agents.html");
  await signIn(page, ADMIN.email);
  await page.waitForFunction(() => document.querySelector("#setupSteps .step.todo") && !/Checking/.test(document.querySelector("#setupSteps").textContent));
  ok(await page.evaluate(() => document.querySelector("#msgInput").readOnly) && await page.isVisible("#setupChecklist"), "server has a Supabase secret key: chat stays locked (fails closed)");
  console.log("INFO checklist says: " + (await page.textContent("#setupSteps .step.todo")));
  await context.close(); resetEnv();
}
{
  // Supabase unreachable from the function (token check can't be made): 503 auth_unavailable and a plain reason,
  // not the signed-out screen. The console stays open and the typed text comes back.
  const { context, page, log } = await adminConsole();
  await page.click(".agentRow[data-agent='orchestrator']"); // the page opens the team chat first now
  setEnv({ SUPABASE_URL: DEAD });
  await ask(page, "hello");
  const txt = await lastBubble(page);
  ok(!txt.includes("Ciao"), "Supabase down on the server: the message is refused (fails closed)");
  ok(/Can't reach sign-in right now\. Try again in a moment/.test(txt), "Supabase down while chatting: the bubble says " + JSON.stringify(txt));
  ok(log.api.includes("POST /api/agent-chat 503"), "Supabase down: the function answers 503, not 401 (" + log.api.at(-1) + ")");
  ok(await page.isHidden("#setupChecklist") && (await page.inputValue("#msgInput")) === "hello", "Supabase down while chatting: still in the console (not 'Sign in to use'), the text is back in the box");
  await page.fill("#msgInput", "");
  await page.reload();
  const step3 = "#setupSteps .step[data-step='3']";
  await page.waitForFunction((s) => /Can't reach sign-in/.test(document.querySelector(s)?.textContent || ""), step3, { timeout: 15000 });
  ok(await page.locator(step3 + " button").count() === 1 && !(await page.locator("#setupSteps .step[data-step='2'].todo").count()), "Supabase down on load: 'Can't reach sign-in' with one Check again button");
  resetEnv();
  await page.click(step3 + " button");
  await ready(page);
  await page.click(".agentRow[data-agent='orchestrator']");
  ok(true, "Supabase back: Try again opens the console");
  // The same through the stand-in's switch: 500, 429, a garbled 200 are all 'unavailable'; a refused token is still 401.
  for (const fault of [500, 429, "garbled"]) {
    stubs.faults.supabase = fault;
    await ask(page, "hello " + fault);
    ok(/Can't reach sign-in/.test(await lastBubble(page)) && await page.isHidden("#setupChecklist"), `Supabase answers ${fault}: 'Can't reach sign-in', not the signed-out screen`);
    await page.fill("#msgInput", "");
  }
  stubs.faults.supabase = null;
  await ask(page, "back again");
  ok((await lastReply(page)).includes("back again"), "Supabase back (stand-in): the chat works again");
  await context.close(); resetEnv();
}
{
  // A malformed address hash must not break the page.
  const { context, page, log } = await newPage();
  await page.goto(url + "/agents.html#%E0%A4%A");
  await signIn(page, ADMIN.email);
  const okLoad = await ready(page).then(() => true, () => false);
  ok(okLoad && (await page.textContent("#chatTitle")) === "Ask the whole team" && log.errors.length === 0, "agents.html#%E0%A4%A (a malformed % in the address): the console loads and falls back to the team. Errors: " + log.errors.join(" | "));
  await context.close();
}
{
  const { context, page } = await newPage();
  await page.goto(url + "/agents.html#qa-engineer");
  await signIn(page, ADMIN.email);
  await ready(page);
  ok((await page.textContent("#chatTitle")) === "Tess", "deep link #qa-engineer opens Tess");
  await context.close();
  const b = await newPage();
  await b.page.goto(url + "/agents.html#nobody");
  await signIn(b.page, ADMIN.email); await ready(b.page);
  ok((await b.page.textContent("#chatTitle")) === "Ask the whole team" && b.log.errors.length === 0, "unknown #hash falls back to the team without errors");
  await b.context.close();
}

// ================= 3. Team and chats on each agent's own prompt, model and knowledge =================
{
  const { context, page, log } = await adminConsole();
  const cards = await page.$$eval(".agentRow", (cs) => cs.map((c) => ({ id: c.dataset.agent, name: c.querySelector(".agentName").textContent, model: c.querySelector(".chip").textContent,
    personality: c.querySelector(".agentPersona")?.textContent || "", label: c.textContent })));
  const srcs = [];
  for (const c of cards) { // personality, job and knowledge now live in "About {name}" for the open agent
    await page.click(`.agentRow[data-agent='${c.id}']`);
    Object.assign(c, await page.evaluate(() => ({ job: document.querySelector("#about .job")?.textContent || "", know: document.querySelector("#about .meta")?.textContent || "" })));
    srcs.push(...await page.$$eval("#about a", (as) => as.map((a) => ({ h: a.href, t: a.target, r: a.rel }))));
  }
  ok(cards.length === 13 && TEAM.length === 13, `team: 13 agents listed (${cards.length}) for 13 files (${TEAM.length})`);
  for (const t of TEAM) {
    const c = cards.find((x) => x.id === t.id);
    ok(c && c.name === t.name && c.model === t.model && c.personality.length > 10 && c.job.length > 20, `team: ${t.id}: name ${t.name}, model ${t.model}, personality and job shown`);
    ok(c && c.know.includes(`${kfiles(t.id) ? "" : ""}Skills: ${t.skills.length}`) || c?.know.includes(`${t.skills.length} skill`), `team: ${t.id}: knowledge line "${c?.know}" (skills ${t.skills.length}, knowledge files ${kfiles(t.id)})`);
  }
  ok(cards[0].id === "orchestrator", "team: Giulia is first");
  ok(cards.every((c) => c.label.includes(c.name)), "team: every row's text starts with its name");

  // Knowledge links
  ok(srcs.length > 0 && srcs.every((a) => /^https:\/\//.test(a.h) && a.t === "_blank" && /noopener/.test(a.r)), `team: ${srcs.length} knowledge source links are https and noopener`);

  // Chat with every agent: own model, own prompt, own knowledge, own history.
  let leftOut = [];
  for (const t of TEAM) {
    await page.click(`.agentRow[data-agent='${t.id}']`);
    ok((await page.textContent("#chatTitle")) === t.name && (await page.textContent("#chatModel")) === t.model, `chat ${t.id}: header shows ${t.name} and ${t.model}`);
    await ask(page, `hello ${t.id}`);
    const req = stubs.log.claude.at(-1);
    const sys = req.body.system[0].text;
    ok(req.body.model === MODELS[t.model], `chat ${t.id}: request model ${req.body.model} === map[${t.model}] ${MODELS[t.model]}`);
    ok(sys.includes(`You are ${t.name} (\`${t.id}\`)`) && sys.includes(`(from .claude/agents/${t.id}.md)`) && sys.includes(`(knowledge/${t.id}/)`), `chat ${t.id}: system prompt is this agent's own`);
    const others = TEAM.filter((o) => o.id !== t.id);
    ok(!others.some((o) => sys.includes(`## knowledge/${o.id}/`) || sys.includes(`(knowledge/${o.id}/)`) || sys.includes(`(from .claude/agents/${o.id}.md)`)), `chat ${t.id}: no other agent's instructions or knowledge in it`);
    const ownDocs = ["docs", "examples"].flatMap((s) => existsSync(`${ROOT}knowledge/${t.id}/${s}`) ? readdirSync(`${ROOT}knowledge/${t.id}/${s}`, { recursive: true }).filter((n) => /\.(md|mjs|js|sql|txt|json)$/.test(n) && !existsSync(`${ROOT}knowledge/${t.id}/${s}/${n}/`)).map((n) => `knowledge/${t.id}/${s}/${n}`) : []);
    const missingK = ownDocs.filter((p) => !sys.includes(`## ${p}\n`));
    const cut = ownDocs.filter((p) => sys.includes(`## ${p}\n[left out`));
    ok(missingK.length === 0, `chat ${t.id}: all ${ownDocs.length} of its knowledge files named in the prompt${missingK.length ? " MISSING " + missingK : ""}`);
    if (cut.length) leftOut.push(`${t.id}: ${cut.length}`);
    ok(t.skills.every((s) => sys.includes(`# Skill: ${s}\n`)), `chat ${t.id}: its ${t.skills.length} skills are in the prompt`);
    ok(req.body.messages.length === 1 && req.body.messages[0].content === `hello ${t.id}`, `chat ${t.id}: only its own message is sent`);
    ok(req.body.max_tokens <= 16000 && req.body.system[0].cache_control?.type === "ephemeral", `chat ${t.id}: max_tokens capped, prompt cached`);
  }
  console.log("INFO knowledge files left out of a prompt because of the 140 KB limit: " + (leftOut.join("; ") || "none"));
  // Second message to one agent carries its history only.
  await page.click(".agentRow[data-agent='qa-engineer']");
  await ask(page, "and again");
  const req2 = stubs.log.claude.at(-1);
  ok(req2.body.messages.map((m) => m.role).join() === "user,assistant,user" && !JSON.stringify(req2.body.messages).includes("hello orchestrator"), "chat: follow-up carries only that agent's own history");
  // New chat clears it.
  await page.click("#newChatBtn");
  ok(await count(page, "#log .bubble") === 0 && await page.evaluate(() => document.activeElement.id) === "msgInput", "chat: New chat clears the log and focuses the box");
  await ask(page, "fresh");
  ok(stubs.log.claude.at(-1).body.messages.length === 1, "chat: after New chat the history is empty");
  ok(log.errors.length === 0, "team + chats: no page errors");
  await shot(page, "desktop-chat", { fullPage: true });
  await context.close();
}

// ================= 4. Proposals: Discard, Approve, double click, stale, expired, secrets, deletes =================
{
  const { context, page, log } = await adminConsole();
  await page.click(".agentRow[data-agent='qa-engineer']");

  // Discard commits nothing.
  const n0 = stubs.repo.commits.length, gh0 = stubs.log.github.length;
  await ask(page, "update the readme");
  await page.waitForSelector(".proposal");
  await page.click(".proposal .discard");
  ok((await page.textContent(".proposal .result")).includes("Nothing was committed") && stubs.repo.commits.length === n0, "Discard: says nothing was committed, no commit");
  ok(!stubs.log.github.slice(gh0).some((l) => l.startsWith("POST") || l.startsWith("PATCH")), "Discard: no write call reached GitHub");
  ok(await page.isHidden(".proposal .approve") && await page.isHidden(".proposal .discard"), "Discard: the buttons go away (a discarded proposal can't be approved)");

  // Double-click Approve: one commit.
  await ask(page, "update the readme again");
  await page.waitForFunction(() => document.querySelectorAll(".proposal").length === 2);
  const before = stubs.repo.commits.length, postsBefore = stubs.log.github.filter((l) => l.startsWith("PATCH")).length;
  await page.locator(".proposal").nth(1).locator(".approve").dblclick();
  await page.waitForFunction(() => /Committed to main/.test(document.querySelectorAll(".proposal")[1].querySelector(".result").textContent));
  await page.waitForTimeout(500);
  ok(stubs.repo.commits.length === before + 1 && stubs.log.github.filter((l) => l.startsWith("PATCH")).length === postsBefore + 1, "double-click Approve: exactly one commit");
  // Keyboard double-activation too.
  await ask(page, "update the readme once more");
  await page.waitForFunction(() => document.querySelectorAll(".proposal").length === 3);
  const b2 = stubs.repo.commits.length;
  await page.locator(".proposal").nth(2).locator(".approve").focus();
  await page.keyboard.press("Enter"); await page.keyboard.press("Enter"); await page.keyboard.press("Space");
  await page.waitForFunction(() => /Committed to main|Not committed/.test(document.querySelectorAll(".proposal")[2].querySelector(".result").textContent));
  await page.waitForTimeout(500);
  ok(stubs.repo.commits.length === b2 + 1, "Enter/Space repeated on Approve: still one commit");
  // The same sealed proposal replayed after it was committed is refused (stale base SHA).
  const replay = await page.evaluate(async (tok) => {
    // Re-ask for a proposal, commit it by hand twice.
    const r = await fetch("/api/agent-chat", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ agent: "qa-engineer", messages: [{ role: "user", content: "update the readme" }] }) });
    const j = await r.json();
    const c = (confirmSensitive) => fetch("/api/agent-commit", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ proposal: j.proposal }) }).then(async (x) => [x.status, (await x.json()).code]);
    return [await c(), await c()];
  }, S_ADMIN.access_token);
  ok(replay[0][0] === 200 && replay[1][0] === 409 && replay[1][1] === "stale", `replaying one proposal twice: first ${replay[0]} then ${replay[1]} (409 stale)`);

  // A proposal from another user, an old one and a wrong repo are refused by the real server.
  const post = (tok, proposal, extra = {}) => fetch(url + "/api/agent-commit", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ proposal, ...extra }) }).then(async (r) => [r.status, (await r.json()).code]);
  const rf = repoFile("docs/notes.md");
  const file = { path: "docs/notes.md", action: "update", sensitive: false, ...rf, after: "one\ntwo\nthree\nfour\n" };
  const cBefore = stubs.repo.commits.length;
  const exp = await post(S_ADMIN.access_token, fakeProposal({ files: [file], now: Date.now() - 31 * 60 * 1000 }));
  ok(exp[0] === 400 && exp[1] === "bad_proposal", `expired proposal (31 min) refused: ${exp}`);
  const notMine = await post(S_ADMIN.access_token, fakeProposal({ files: [file], user: "99999999-9999-9999-9999-999999999999" }));
  ok(notMine[0] === 403 && notMine[1] === "not_yours", `someone else's proposal refused: ${notMine}`);
  const secretFile = { ...file, after: "key: sk-ant-abcdefghijklmnopqrstuvwxyz\n" };
  const sec = await post(S_ADMIN.access_token, fakeProposal({ files: [secretFile] }));
  ok(sec[0] === 400 && sec[1] === "secret", `secret in a file refused: ${sec}`);
  for (const bad of ["../x.md", ".env", ".env.local", "vendor/a.js", ".github/workflows/x.md", "/etc/passwd.md", "a//b.md", "node_modules/x.js", "keys/server.pem", "docs/Secret-notes.md", "x.exe"]) {
    const r = await post(S_ADMIN.access_token, fakeProposal({ files: [{ ...file, path: bad }] }));
    ok(r[0] === 400 && r[1] === "bad_path", `path ${JSON.stringify(bad)} refused: ${r}`);
  }
  const sens = await post(S_ADMIN.access_token, fakeProposal({ files: [{ path: "netlify.toml", action: "create", sensitive: false, baseSha: null, before: null, after: "# x\n" }] }));
  ok(sens[0] === 400 && sens[1] === "confirm_sensitive", `a client can't mark a sensitive file non-sensitive: ${sens}`);
  const sens2 = await post(S_ADMIN.access_token, fakeProposal({ files: [{ path: ".claude/agents/x.md", action: "create", sensitive: false, baseSha: null, before: null, after: "# x\n" }] }), { confirmSensitive: "yes" });
  ok(sens2[0] === 400 && sens2[1] === "confirm_sensitive", `confirmSensitive must be exactly true (string "yes" refused): ${sens2}`);
  ok(stubs.repo.commits.length === cBefore, "all refused proposals: nothing was committed");

  // Create + delete + multi-file in one commit, and how the diff shows them.
  await mockChatWith(page, fakeProposal({ files: [
    { path: "docs/new-page.md", action: "create", sensitive: false, baseSha: null, before: null, after: "# New\nline two\n" },
    { path: "docs/notes.md", action: "delete", sensitive: false, ...repoFile("docs/notes.md"), after: null },
    { path: "app.js", action: "update", sensitive: false, ...repoFile("app.js"), after: "// app\n// second line\n" },
  ], summary: "Three files.", message: "Three file change" }));
  await ask(page, "multi");
  await page.waitForFunction(() => document.querySelectorAll(".proposal").length >= 4);
  const last = page.locator(".proposal").last();
  const tags = await last.locator("summary .tag").allTextContents();
  ok(tags.includes("New") && tags.includes("Deleted") && tags.includes("Changed"), "diff: New, Deleted and Changed tags shown: " + tags);
  ok(await last.locator(".file").nth(0).locator(".diff .add").count() === 3 && await last.locator(".file").nth(1).locator(".diff .del").count() >= 3, "diff: a new file is all additions, a deleted file is all deletions");
  const bc = stubs.repo.commits.length;
  await last.locator(".approve").click();
  await last.locator(".result.ok").waitFor();
  ok(stubs.repo.commits.length === bc + 1 && stubs.repo.files.has("docs/new-page.md") && !stubs.repo.files.has("docs/notes.md"), "Approve: three files land in one commit (create, delete, update)");
  await page.unroute("**/api/agent-chat");

  // Retry after a failed commit: Approve comes back and works.
  const rf2 = repoFile("app.js");
  await mockChatWith(page, fakeProposal({ files: [{ path: "app.js", action: "update", sensitive: false, ...rf2, after: rf2.before + "// retry\n" }], message: "Retry change" }));
  await ask(page, "retry");
  const retry = page.locator(".proposal").last();
  setEnv({ GITHUB_API_BASE: DEAD });
  await retry.locator(".approve").click();
  await retry.locator(".result.err").waitFor();
  ok((await retry.locator(".result").textContent()).includes("Couldn't reach GitHub") && await retry.locator(".approve").isEnabled(), "GitHub unreachable on Approve: plain message, Approve available again");
  ok(await retry.locator(".result").getAttribute("role") === "status", "commit result is a role=status region");
  resetEnv();
  const bc2 = stubs.repo.commits.length;
  await retry.locator(".approve").click(); await retry.locator(".result.ok").waitFor();
  ok(stubs.repo.commits.length === bc2 + 1, "Approve again after GitHub is back: committed once");
  await page.unroute("**/api/agent-chat");

  // GitHub token refused / forbidden at commit.
  for (const [status, expect] of [[401, "refused the token"], [403, "Contents: Read and write"]]) {
    const rf3 = repoFile("app.js");
    await mockChatWith(page, fakeProposal({ files: [{ path: "app.js", action: "update", sensitive: false, ...rf3, after: rf3.before + "// x" + status + "\n" }] }));
    await ask(page, "gh " + status);
    const card = page.locator(".proposal").last();
    setEnv({ GITHUB_TOKEN: "wrong" });
    await page.route("**/api/agent-commit", (r) => r.fulfill({ status: status === 401 ? 502 : 502, json: { ok: false, error: status === 401 ? "GitHub refused the token. Check GITHUB_TOKEN (it may have expired)." : "The GitHub token can't do this. It needs Contents: Read and write on this repository.", code: "x" } }));
    await card.locator(".approve").click(); await card.locator(".result.err").waitFor();
    ok((await card.locator(".result").textContent()).includes(expect), `GitHub ${status} on Approve: message shows "${expect}"`);
    await page.unroute("**/api/agent-commit"); await page.unroute("**/api/agent-chat"); resetEnv();
  }
  ok(log.errors.length === 0, "proposals: no page errors " + log.errors.join("; "));
  await context.close();
}

// ================= 5. Hostile and very long text =================
{
  const { context, page, log } = await adminConsole();
  const HOSTILE = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>"><svg onload=window.__pwned=3>';
  const LONG = "A".repeat(6000) + "/" + "B".repeat(3000);
  const fileText = "x".repeat(2000) + HOSTILE;
  const rf = repoFile("README.md");
  await mockChatWith(page, fakeProposal({
    files: [{ path: "docs/" + "very-long-folder-name-".repeat(5) + "file.md", action: "create", sensitive: false, baseSha: null, before: null, after: `${HOSTILE}\n${LONG}\nnormal line\n` },
      { path: "README.md", action: "update", sensitive: false, ...rf, after: rf.before.replace("A trip planner.", HOSTILE) }],
    summary: HOSTILE + " " + LONG, message: HOSTILE + " subject",
  }), HOSTILE + "\n" + LONG);
  await ask(page, "hostile");
  await page.waitForSelector(".proposal");
  ok(await page.evaluate(() => !window.__pwned && document.querySelectorAll("#log img, #log script, #log svg").length === 0), "hostile text in reply, summary, commit message and diff lines: shown as text, nothing runs");
  const shown = await page.textContent(".proposal .summary");
  ok(shown.includes("<img src=x onerror="), "hostile summary is visible as plain text");
  const w = await wideness(page);
  ok(w.doc <= w.inner, `very long unbroken text on desktop: no sideways page scroll (${w.doc}/${w.inner})`);
  await shot(page, "desktop-hostile-long", { fullPage: true });
  await context.close();

  // Same on phones.
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const p = await adminConsole({ viewport: vp });
    await p.page.tap(".agentRow[data-agent='qa-engineer']");
    await mockChatWith(p.page, fakeProposal({ files: [{ path: "docs/" + "very-long-folder-name-".repeat(5) + "file.md", action: "create", sensitive: true, baseSha: null, before: null, after: `${HOSTILE}\n${LONG}\nnormal line\n` }], summary: LONG, message: LONG }), LONG);
    await ask(p.page, "long");
    await p.page.waitForSelector(".proposal");
    const ww = await wideness(p.page);
    ok(ww.doc <= vp.width, `phone ${vp.width}: very long text, no sideways page scroll (${ww.doc})`);
    const overflow = await p.page.evaluate((vw) => [...document.querySelectorAll("#log *, .chatHead *, .composer *")].filter((e) => e.getBoundingClientRect().right > vw + 1 && !e.closest(".diff")).map((e) => e.className || e.tagName).slice(0, 5), vp.width);
    ok(overflow.length === 0, `phone ${vp.width}: nothing in the chat sticks out of the screen ${overflow}`);
    await shot(p.page, `phone-${vp.width}-long-proposal`, { fullPage: true });
    await p.context.close();
  }
}

// ================= 6. Failures: Claude, GitHub, Supabase, timeouts =================
{
  const { context, page, log } = await adminConsole();
  await page.click(".agentRow[data-agent='qa-engineer']");
  const cases = [
    ["Claude key refused", () => setEnv({ ANTHROPIC_API_KEY: "sk-wrong" }), "Claude API key was refused"],
    ["Claude unreachable", () => setEnv({ ANTHROPIC_API_BASE: DEAD }), "Couldn't reach the Claude API"],
    ["GitHub unreachable while the agent reads a file", () => setEnv({ GITHUB_API_BASE: DEAD }), "Couldn't reach GitHub", "update the readme"],
    ["GitHub token refused while the agent reads a file", () => setEnv({ GITHUB_TOKEN: "bad" }), "refused the token", "update the readme"],
  ];
  for (const [label, arm, expect, msg = "hello"] of cases) {
    arm();
    await ask(page, msg);
    const bubble = page.locator("#log .bubble.err").last();
    const txt = await bubble.textContent();
    ok(txt.includes(expect), `${label}: plain message "${txt.slice(0, 90)}"`);
    ok(await bubble.getAttribute("role") === "alert" && await page.isEnabled("#sendBtn") && (await page.inputValue("#msgInput")) === msg, `${label}: role=alert, Send enabled again, the typed text is back in the box`);
    ok(!(await page.textContent("#log")).includes("sk-") && !txt.includes("ghtest"), `${label}: no key in the page`);
    resetEnv();
    await page.fill("#msgInput", "");
  }
  // After failures the history doesn't keep the failed messages.
  await ask(page, "works again");
  ok((await lastReply(page)).includes("works again"), "after the failures the chat works again");
  const last = stubs.log.claude.at(-1).body.messages;
  ok(last.length === 1 || last.every((m, i) => i === 0 || m.role !== last[i - 1].role), "failed messages are not left in the history sent next (roles alternate)");

  // HTTP shapes the browser can meet on Netlify.
  const shapes = [
    ["Netlify 504 (HTML page, function timed out)", { status: 504, contentType: "text/html", body: "<html>Task timed out</html>" }, /took too long.*smaller/],
    ["429 rate limited", { status: 429, json: { ok: false, error: "Too many requests to the Claude API. Wait a minute and try again.", code: "rate_limited" } }, /Wait a minute and try again/],
    ["500 with no JSON", { status: 500, contentType: "text/plain", body: "boom" }, /server had a problem.*Try again/],
    ["empty 200", { status: 200, contentType: "application/json", body: "{}" }, /came back empty.*Try again/],
    ["404 with no JSON", { status: 404, contentType: "text/html", body: "nope" }, /error 404.*Try again/],
    ["a JSON array", { status: 200, contentType: "application/json", body: "[1,2]" }, /came back empty/],
  ];
  for (const [label, resp, expect] of shapes) {
    await page.route("**/api/agent-chat", (r) => r.fulfill(resp));
    await ask(page, "x " + label);
    const t = (await page.locator("#log .bubble.err").last().textContent()).trim();
    console.log(`INFO ${label} -> "${t}"`);
    ok(t.startsWith("Your message wasn't sent.") && expect.test(t), `${label}: the bubble gives a reason and a next step`);
    ok(!/<html>|boom|nope/.test(t), `${label}: the raw body isn't shown`);
    await page.unroute("**/api/agent-chat");
    await page.fill("#msgInput", "");
  }
  await page.route("**/api/agent-chat", (r) => r.abort("internetdisconnected"));
  await ask(page, "offline");
  ok((await page.locator("#log .bubble.err").last().textContent()).includes("internet connection"), "network drop: error bubble tells to check the connection");
  console.log(`INFO network drop -> "${(await page.locator("#log .bubble.err").last().textContent()).trim()}"`);
  await page.unroute("**/api/agent-chat"); await page.fill("#msgInput", "");

  // /api/agents failing on load -> try again.
  await page.route("**/api/agents", (r) => r.abort());
  await page.reload();
  await page.waitForSelector("#setupSteps .step[data-step='3'] button", { timeout: 15000 });
  const tryBtn = page.locator("#setupSteps .step.todo button");
  ok(await tryBtn.count() === 1, "server check can't load: a Check again button is shown: " + (await page.textContent("#setupSteps .step.todo")));
  await page.unroute("**/api/agents");
  await tryBtn.click();
  await ready(page);
  ok(true, "Try again loads the team");

  // A reply that never comes (the stand-in's whole word "hang"): the pending request belongs to that agent's chat only,
  // there is a Cancel, and Cancel gives the text back and drops any late answer ("slow" answers after slowMs).
  const openAgent = (id) => page.click(`.agentRow[data-agent='${id}']`);
  await openAgent("qa-engineer");
  await page.fill("#msgInput", "please hang"); await page.click("#sendBtn");
  await page.waitForFunction(() => document.querySelector("#chatStatus").textContent.includes("Tess"));
  ok(/Tess is thinking/.test(await page.textContent("#chatStatus")), "pending: status line says the agent is working: " + JSON.stringify(await page.textContent("#chatStatus")));
  ok(await page.isDisabled("#sendBtn") && await page.isVisible("#cancelBtn"), "pending: Send is off (no second request) and Cancel is shown");
  ok(/Tess/.test(await page.getAttribute("#cancelBtn", "aria-label")), "pending: Cancel's accessible name says whose answer it stops");
  await openAgent("orchestrator");
  await page.fill("#msgInput", "other agent");
  ok(await page.isEnabled("#sendBtn") && await page.isHidden("#cancelBtn") && (await page.textContent("#chatStatus")) === "", "another agent's chat: Send on, no Cancel, no 'Tess is thinking'");
  await page.click("#sendBtn");
  await page.waitForFunction(() => [...document.querySelectorAll("#log .bubble.agent")].some((b) => b.textContent.includes("other agent")), null, { timeout: 8000 });
  ok(true, "another agent answers while Tess is still pending");
  await openAgent("qa-engineer");
  ok(await page.isVisible("#cancelBtn") && /Tess is thinking/.test(await page.textContent("#chatStatus")), "back in Tess's chat: still pending, Cancel shown");
  await page.click("#cancelBtn");
  await page.waitForFunction(() => document.querySelector("#cancelBtn").hidden);
  ok((await page.inputValue("#msgInput")) === "please hang", "Cancel: the typed text is back in the box");
  ok((await page.$$eval("#log .bubble", (b) => b.length)) === 0 && /Cancelled/.test(await page.textContent("#chatStatus")) && await page.isEnabled("#sendBtn"), "Cancel: the question is gone from the chat, status says Cancelled, Send is on again");
  await ask(page, "next question");
  const sentMsgs = stubs.log.claude.at(-1).body.messages;
  ok(sentMsgs.length === 1 && sentMsgs[0].content === "next question", "the cancelled question never reaches the next request's history");
  await page.fill("#msgInput", "slow please"); await page.click("#sendBtn");
  await page.waitForSelector("#cancelBtn:not([hidden])"); await page.click("#cancelBtn");
  await page.waitForTimeout(2200);
  ok(!(await page.$$eval("#log .bubble.agent", (b) => b.map((x) => x.textContent))).some((t) => t.includes("slow answer")), "a late answer after Cancel is not shown");
  await page.fill("#msgInput", "slow again"); await page.click("#sendBtn");
  await page.waitForSelector("#cancelBtn:not([hidden])");
  await page.click("#newChatBtn");
  ok(await page.isHidden("#cancelBtn") && await page.isEnabled("#sendBtn"), "New chat while pending: Send on, Cancel gone");
  await page.waitForTimeout(2200);
  ok((await page.$$eval("#log .bubble", (b) => b.length)) === 0, "New chat while pending: the late answer doesn't appear in the new chat");
  await page.fill("#msgInput", "slow but not cancelled"); await page.click("#sendBtn");
  await page.waitForFunction(() => [...document.querySelectorAll("#log .bubble.agent")].some((b) => b.textContent.includes("slow answer")), null, { timeout: 8000 });
  ok(true, "the word 'slow' answers late (stand-in), and only as a whole word: 'slowly' and 'slowdown' answer at once");
  await ask(page, "slowly now"); ok((await lastReply(page)).includes("slowly now"), "'slowly' is not the keyword");
  await page.fill("#msgInput", "");
  await context.close();

  // Function-level timeouts, against hung stand-ins (short limits).
  const hung = http.createServer(() => {}); await new Promise((r) => hung.listen(0, "127.0.0.1", r));
  const hb = `http://127.0.0.1:${hung.address().port}`;
  const t0 = Date.now();
  const ce = await createMessage({ apiKey: "k", base: hb, model: "m", system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 10, timeoutMs: 1000 }).catch((e) => e);
  ok(ce.code === "timeout" && ce.status === 504 && Date.now() - t0 < 3000, `Claude hangs: createMessage gives up at its deadline with a plain 504 (${ce.code}, ${Date.now() - t0} ms)`);
  const ge = await github({ token: "t", base: hb, repo: "a/b", timeoutMs: 800 }).readFile("README.md").catch((e) => e);
  ok(ge.code === "unreachable" && ge.status === 502, `GitHub hangs: readFile gives up with 502 (${ge.code})`);
  hung.closeAllConnections?.(); hung.close();
}

// ================= 7. Keyboard and screen reader =================
{
  const { context, page } = await adminConsole();
  await page.click(".agentRow[data-agent='qa-engineer']");
  const name = await page.evaluate(() => { const el = document.getElementById("msgInput"); return { aria: el.getAttribute("aria-label"), labelled: el.labels?.length, text: el.labels?.[0]?.textContent };});
  ok(/Tess/.test(name.aria || "") && name.labelled === 1, `message box has an accessible name naming the agent: ${JSON.stringify(name.aria)}`);
  const roles = await page.evaluate(() => ({ log: document.getElementById("log").getAttribute("role"), logLive: document.getElementById("log").getAttribute("aria-live"), status: document.getElementById("chatStatus").getAttribute("role"),
    main: !!document.querySelector("main[aria-labelledby]"), nav: document.querySelector("nav").getAttribute("aria-label"), h1: document.querySelectorAll("h1").length }));
  console.log("INFO roles " + JSON.stringify(roles));
  ok(roles.log === "log" && roles.status === "status" && roles.main && roles.nav === "Pages", "log=role log, status=role status, main and nav are labelled");
  if (roles.h1 !== 1) bug(`agents.html has ${roles.h1} h1 elements (the site title in the header and "Agents"); screen-reader heading navigation sees two top-level headings.`);
  // Keyboard: Shift+Enter adds a new line, Ctrl+Enter (and Enter) sends.
  await page.fill("#msgInput", "line one"); await page.press("#msgInput", "Shift+Enter");
  ok(await count(page, "#log .bubble.user") === 0, "Shift+Enter in the box does not send");
  await page.keyboard.type("line two"); await page.keyboard.press("Control+Enter");
  await page.waitForFunction(() => document.querySelectorAll("#log .bubble.agent").length === 1);
  ok(stubs.log.claude.at(-1).body.messages[0].content === "line one\nline two", "Ctrl+Enter sends a two-line message");
  // Status is announced while waiting, then emptied.
  ok((await page.textContent("#chatStatus")) === "", "status line is emptied after the answer");
  // Focus is visible on controls.
  const focusStyles = await page.evaluate(() => { const out = {}; for (const sel of ["#sendBtn", "#newChatBtn", ".agentRow", "summary", "#msgInput", ".topNav a"]) { const el = document.querySelector(sel); el.focus({ focusVisible: true }); const cs = getComputedStyle(el); out[sel] = `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} | shadow ${cs.boxShadow !== "none"}`; } return out; });
  console.log("INFO focus styles " + JSON.stringify(focusStyles));
  await page.keyboard.press("Tab");
  // Proposal controls: tab order and labels.
  await ask(page, "add security headers");
  await page.waitForSelector(".proposal .warnBox");
  ok(await page.locator(".proposal .warnBox input").evaluate((i) => i.labels.length === 1 && i.labels[0].textContent.includes("I've read")), "sensitive tick box has a visible label");
  ok(await page.isDisabled(".proposal .approve"), "sensitive file: Approve disabled until ticked");
  await page.locator(".proposal .warnBox input").focus(); await page.keyboard.press("Space");
  ok(await page.isEnabled(".proposal .approve"), "tick box works with the Space key");
  await page.keyboard.press("Space"); ok(await page.isDisabled(".proposal .approve"), "unticking turns Approve off again");
  ok(await page.locator(".proposal .diff").first().evaluate((d) => d.tabIndex === 0 && d.getAttribute("role") === "region" && !!d.getAttribute("aria-label")), "diff box is focusable, a labelled region (keyboard scroll)");
  ok(await page.locator(".proposal").evaluate((s) => !!s.getAttribute("aria-label")), "proposal is a labelled section");
  // The disabled Approve: does the page say why?
  const disabledHint = await page.locator(".proposal .approve").evaluate((b) => ({ describedby: b.getAttribute("aria-describedby"), title: b.title }));
  console.log("INFO disabled Approve hint: " + JSON.stringify(disabledHint));
  // Tab order sanity: from the log to the composer there's no trap.
  await page.locator(".proposal .discard").focus();
  await page.keyboard.press("Tab");
  ok(await page.evaluate(() => document.activeElement.closest(".proposal") === null), "Tab leaves the proposal without a trap");
  // Back button focus on phone-size layout covered below.
  await context.close();
}

// ================= 8. Phone (390 x 844 and 320 x 568), touch targets, back button =================
for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
  const { context, page, log } = await adminConsole({ viewport: vp });
  const tag = `phone ${vp.width}`;
  const w = await wideness(page);
  ok(w.doc <= vp.width, `${tag}: team list has no sideways scroll (${w.doc})`);
  ok(await page.isHidden("#chat") && await page.isVisible("#agentList"), `${tag}: list first, chat hidden`);
  const targets = async (scope) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} summary, ${s} input, ${s} textarea, ${s} .btnLink, ${s} .topNav a, ${s} .home`)]
    .filter((e) => e.offsetParent !== null && !e.classList.contains("sr"))
    .map((e) => { const r = e.getBoundingClientRect(); return { el: (e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className ? "." + String(e.className).split(" ")[0] : "")) + ` "${(e.textContent || e.getAttribute("aria-label") || e.type || "").trim().slice(0, 18)}"`, w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((t) => t.h < 44 || t.w < 44), scope);
  let small = await targets("body");
  console.log(`INFO ${tag}: team list targets under 44 px: ${JSON.stringify(small)}`);
  // The knowledge summary is a touch target too.
  const sum = await page.$eval("#about summary", (s) => Math.round(s.getBoundingClientRect().height));
  if (sum > 0 && sum < 44) bug(`${tag}: the "About {name}" summary is only ${sum} px tall; it should be about 44 px.`);
  await shot(page, `phone-${vp.width}-team`);
  await page.tap(".agentRow[data-agent='qa-engineer']");
  ok(await page.isVisible("#chat") && await page.isHidden("#agentList"), `${tag}: Chat opens full width, list hidden`);
  ok(await page.evaluate(() => { const r = document.getElementById("chat").getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }), `${tag}: chat panel fits the width`);
  ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("msgInput")).fontSize) >= 16), `${tag}: message box text is 16 px or more (iOS won't zoom)`);
  // Pending reply: Cancel sits next to Send, is a 44 px target, fits the width, and works by touch.
  await page.fill("#msgInput", "please hang"); await page.tap("#sendBtn");
  await page.waitForSelector("#cancelBtn:not([hidden])");
  const cb = await page.$eval("#cancelBtn", (c) => { const r = c.getBoundingClientRect(), s = document.getElementById("sendBtn").getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), left: Math.round(r.left), sendH: Math.round(s.height) }; });
  ok(cb.w >= 44 && cb.h >= 44 && cb.left >= 0 && cb.right <= vp.width, `${tag}: Cancel is a 44 px target inside the screen (${JSON.stringify(cb)})`);
  ok((await wideness(page)).doc <= vp.width, `${tag}: with Cancel shown, no sideways scroll`);
  const widths = await page.evaluate(() => ({ title: Math.round(document.getElementById("chatTitle").getBoundingClientRect().width), input: Math.round(document.getElementById("msgInput").getBoundingClientRect().width) }));
  console.log(`INFO ${tag}: chat title ${widths.title} px wide, message box ${widths.input} px wide while Cancel is shown`);
  if (widths.title < 50) bug(`${tag}: the chat title ("Tess") is squeezed to ${widths.title} px by the Team button, model chip and New chat in .chatHead (pages.css) and wraps one letter per line.`);
  if (widths.input < 120) bug(`${tag}: while Cancel is shown the message box shrinks to ${widths.input} px (Send and Cancel sit beside it in .composer); stack the buttons or drop the label under 360 px.`);
  await shot(page, `phone-${vp.width}-chat-pending-cancel`);
  await page.tap("#cancelBtn");
  await page.waitForFunction(() => document.querySelector("#cancelBtn").hidden);
  ok((await page.inputValue("#msgInput")) === "please hang" && await page.isEnabled("#sendBtn"), `${tag}: tapping Cancel gives the text back and turns Send on`);
  await page.fill("#msgInput", "");
  await ask(page, "update the readme for phones");
  await page.waitForSelector(".proposal");
  small = await targets("#chat");
  console.log(`INFO ${tag}: chat targets under 44 px: ${JSON.stringify(small)}`);
  ok(small.filter((s) => !/summary/.test(s.el)).length === 0, `${tag}: chat buttons and inputs are 44 px or more`);
  const fileSummary = await page.$eval(".proposal .file > summary", (s) => Math.round(s.getBoundingClientRect().height));
  ok(fileSummary >= 44, `${tag}: file row in the diff is a 44 px target (${fileSummary})`);
  const textW = await page.$eval(".proposal .diff", (d) => ({ client: d.clientWidth, scroll: d.scrollWidth, font: getComputedStyle(d).fontSize }));
  ok(parseFloat(textW.font) >= 12, `${tag}: diff text is ${textW.font}`);
  console.log(`INFO ${tag}: diff box ${JSON.stringify(textW)}`);
  const w2 = await wideness(page);
  ok(w2.doc <= vp.width, `${tag}: with a diff, no sideways scroll (${w2.doc})`);
  // The composer stays reachable without scrolling the whole page far.
  const comp = await page.$eval("#composer", (c) => { const r = c.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight }; });
  console.log(`INFO ${tag}: composer at ${JSON.stringify(comp)} after a proposal (page scrolled ${await page.evaluate(() => Math.round(scrollY))})`);
  await shot(page, `phone-${vp.width}-chat-proposal`, { fullPage: true });
  // Back button (browser) returns to the team; app Back button too and focus lands on the Chat button.
  await page.goBack();
  ok(await page.isVisible("#agentList") && await page.isHidden("#chat"), `${tag}: the browser Back button returns to the team`);
  await page.tap(".agentRow[data-agent='orchestrator']");
  await page.tap("#backBtn");
  ok(await page.isVisible("#agentList") && await page.evaluate(() => document.activeElement.classList.contains("agentRow")), `${tag}: app Back returns to the team and focuses its Chat button`);
  ok(log.errors.length === 0, `${tag}: no page errors`);
  await context.close();
}
{
  // The other pages and the trip page header at 320.
  const { context, page } = await newPage({ viewport: { width: 320, height: 568 } });
  for (const p of PAGES.filter((x) => x !== "/agents.html")) {
    await page.goto(url + p);
    const w = await wideness(page);
    ok(w.doc <= 320, `phone 320: ${p} has no sideways scroll (${w.doc})`);
    const smallNav = await page.$$eval(".topNav a", (as) => as.filter((a) => a.offsetParent && a.getBoundingClientRect().height < 44).map((a) => a.textContent.trim() + " " + Math.round(a.getBoundingClientRect().height)));
    if (smallNav.length) bug(`phone 320: ${p}: header links under 44 px tall: ${smallNav}`); else ok(true, `phone 320: ${p} header links are 44 px or more`);
    await shot(page, `phone-320-${p.replace(/\W+/g, "") || "trip"}`, { fullPage: p !== "/" });
  }
  await context.close();
}

// ================= 9. Dark mode: contrast and looks =================
{
  const { context, page } = await adminConsole({ colorScheme: "dark" });
  const contrast = () => page.evaluate(() => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r, g, b, a }; };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
    const bgOf = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) chain.push(c); if (c && c.a === 1) break; }
      let base = { r: 255, g: 255, b: 255, a: 1 }; const root = getComputedStyle(document.documentElement).backgroundColor; if (parse(root)?.a === 1) base = parse(root);
      for (const c of chain.reverse()) base = blend(c, base); return base; };
    const out = [];
    const sels = [".consoleHead p", ".agentName", ".agentId", ".agentPersona", "#about .job", "#about summary", ".chip", ".agentRow", "#sendBtn", "#newChatBtn", "#backBtn", ".bubble.user", ".bubble.agent", ".bubble.err", ".meta", ".status", ".empty", ".proposal .summary", ".proposal .commitMsg", ".file .counts", ".tag", ".tag.sensitive", ".diff .add", ".diff .del", ".diff .gap", ".diff .same", ".warnBox", ".proposal .result", ".proposal .result.ok", ".proposal .result.err", ".proposal .discard", ".proposal .approve", ".banner", ".stepHelp", ".topNav a", ".topNav a[aria-current]", ".top .brand", "#accountBtn", "#msgInput"];
    for (const s of sels) for (const el of [...document.querySelectorAll(s)].slice(0, 1)) {
      if (!el.offsetParent && el.tagName !== "BODY") continue;
      const fg = parse(getComputedStyle(el).color); if (!fg) continue; const bg = bgOf(el); const f = blend(fg, bg);
      const [L1, L2] = [lum(f), lum(bg)].sort((a, b) => b - a); out.push({ s, ratio: Math.round(((L1 + 0.05) / (L2 + 0.05)) * 100) / 100, size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight });
    }
    return out;
  });
  await page.click(".agentRow[data-agent='qa-engineer']");
  await ask(page, "add security headers"); await page.waitForSelector(".proposal .warnBox");
  await ask(page, "write an env file with keys");
  await page.click(".proposal .warnBox input"); await page.click(".proposal .approve"); await page.locator(".proposal .result.ok").waitFor();
  await ask(page, "hello");
  await shot(page, "desktop-dark-chat", { fullPage: true });
  const dark = await contrast();
  const lowDark = dark.filter((d) => d.ratio < 4.5);
  console.log("INFO dark contrast: " + dark.map((d) => `${d.s}=${d.ratio}`).join(" "));
  ok(lowDark.length === 0, "dark mode: every measured text style is 4.5:1 or better" + (lowDark.length ? " (low: " + lowDark.map((d) => `${d.s} ${d.ratio} (${d.size})`).join("; ") + ")" : ""));
  ok(dark.length > 20, "dark mode: measured " + dark.length + " text styles");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "dark-390-chat", { fullPage: true });
  await page.evaluate(() => document.body.classList.remove("chatting"));
  await context.close();

  const light = await adminConsole({ colorScheme: "light" });
  await light.page.click(".agentRow[data-agent='qa-engineer']");
  await mockChatWith(light.page, fakeProposal({ files: [{ path: "netlify.toml", action: "create", sensitive: true, baseSha: null, before: null, after: "# x\n" }] }));
  await ask(light.page, "sensitive"); await light.page.waitForSelector(".proposal .warnBox");
  await light.page.unroute("**/api/agent-chat");
  await ask(light.page, "hello");
  // Reuse the same measuring function in light mode.
  const lightRes = await light.page.evaluate(() => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r, g, b, a }; };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
    const bgOf = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) chain.push(c); if (c && c.a === 1) break; } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const c of chain.reverse()) base = blend(c, base); return base; };
    const out = [];
    for (const s of [".consoleHead p", ".agentPersona", ".chip", ".agentRow", "#sendBtn", ".bubble.user", ".bubble.agent", ".meta", ".tag.sensitive", ".warnBox", ".diff .gap", ".agentId", ".proposal .commitMsg", ".file .counts", ".proposal .approve"]) {
      const el = document.querySelector(s); if (!el || !el.offsetParent) continue;
      const fg = parse(getComputedStyle(el).color), bg = bgOf(el), f = blend(fg, bg); const [a, b] = [lum(f), lum(bg)].sort((x, y) => y - x);
      out.push({ s, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, size: getComputedStyle(el).fontSize });
    }
    return out;
  });
  console.log("INFO light contrast: " + lightRes.map((d) => `${d.s}=${d.ratio}`).join(" "));
  const lowLight = lightRes.filter((d) => d.ratio < 4.5);
  ok(lowLight.length === 0, "light mode: every measured text style is 4.5:1 or better" + (lowLight.length ? " (low: " + lowLight.map((d) => `${d.s} ${d.ratio} (${d.size})`).join("; ") + ")" : ""));
  await shot(light.page, "desktop-light-chat", { fullPage: true });
  await light.context.close();

  // Reduced transparency/contrast don't break the pages; the other pages in dark mode.
  const d2 = await newPage({ colorScheme: "dark" });
  for (const p of ["/how-it-works.html", "/resources.html", "/guide/"]) { await d2.page.goto(url + p); await shot(d2.page, "dark-" + (p.replace(/\W+/g, "") || "x"), { fullPage: true });
    const ratio = await d2.page.evaluate(() => { const bg = getComputedStyle(document.body).backgroundColor, fg = getComputedStyle(document.querySelector(".prose p")).color, link = getComputedStyle(document.querySelector(".prose a")).color; return { bg, fg, link }; });
    console.log(`INFO dark ${p}: ${JSON.stringify(ratio)}`); }
  await d2.context.close();
}

// ================= 10. Contrast at 390 px in light and dark: the trip page (real stops) and agents.html =================
// The same WCAG measure as above (text colour over the real background, alpha blended). Covers the AA tokens
// (--green-btn, --green-text, --red-text), and white text on each city colour in the stop-number circles.
const measure = (page, sels) => page.evaluate((sels) => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r, g, b, a }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const bgOf = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) chain.push(c); if (c && c.a === 1) break; }
    let base = parse(getComputedStyle(document.documentElement).backgroundColor); if (!base || base.a < 1) base = { r: 255, g: 255, b: 255, a: 1 }; for (const c of chain.reverse()) base = blend(c, base); return base; };
  const out = [];
  for (const s of sels) for (const [i, el] of [...document.querySelectorAll(s)].entries()) {
    if (!el.offsetParent) continue;
    const fg = parse(getComputedStyle(el).color), bg = bgOf(el), f = blend(fg, bg); const [a, b] = [lum(f), lum(bg)].sort((x, y) => y - x);
    out.push({ s: s + (i ? `[${i}]` : ""), ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, bg: getComputedStyle(el).backgroundColor });
  }
  return out;
}, sels);
{
  const places = { colosseo: ["Roma", 41.8902, 12.4922], trevi: ["Roma", 41.9009, 12.4833], duomo: ["Firenze", 43.7731, 11.256], rialto: ["Venezia", 45.438, 12.3358],
    pisa: ["Pisa", 43.723, 10.3966], torino: ["Torino", 45.0703, 7.6869], napoli: ["Napoli", 40.8518, 14.2681], bologna: ["Bologna", 44.4949, 11.3426], milano: ["Milano", 45.4642, 9.19], bari: ["Bari", 41.1171, 16.8719] };
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme });
    const page = await context.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: config(false) }));
    await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
    await page.route("**nominatim**", (r) => { const q = decodeURIComponent(r.request().url()).toLowerCase(); const k = Object.keys(places).find((x) => q.includes(x));
      r.fulfill({ json: k ? [{ display_name: `${k}, ${places[k][0]}`, lat: places[k][1], lon: places[k][2], address: { city: places[k][0] } }] : [] }); });
    await page.goto(url + "/");
    const add = async (name, address) => { await page.fill("#name", name); await page.press("#name", "Escape"); await page.fill("#address", address); await page.click("#addBtn");
      await page.waitForFunction((n) => document.querySelector("#msg").textContent.includes(`Added "${n}"`), name); };
    for (const k of Object.keys(places)) await add("Stop " + k, k);
    ok((await page.$$eval("#groups .group", (g) => g.length)) === 9, `${scheme} 390: 10 real stops added, 9 city groups`);
    // The error message, then the ok message, each measured while shown.
    await page.fill("#name", "Nowhere"); await page.fill("#address", "zzzz nothing"); await page.click("#addBtn");
    await page.waitForFunction(() => document.querySelector("#msg.err")?.textContent.length > 0);
    const err = await measure(page, ["#msg.err"]);
    await add("Another", "bari");
    const okMsg = await measure(page, ["#msg.ok"]);
    const trip = await measure(page, ["#addBtn", "button.link", ".go", ".cityName", ".stopName", ".stopAddr", ".hop", ".del", ".topNav a", ".topNav a[aria-current]", "#accountBtn", "label", "h2"]);
    const all = [...err, ...okMsg, ...trip];
    console.log(`INFO ${scheme} 390 trip page: ` + all.map((d) => `${d.s}=${d.ratio}`).join(" "));
    ok(err.length === 1 && okMsg.length === 1, `${scheme} 390: .msg.err and .msg.ok were both on screen and measured`);
    const low = all.filter((d) => d.ratio < 4.5 && d.s !== ".del");
    ok(low.length === 0, `${scheme} 390 trip page: buttons, .go links, .msg.ok, .msg.err and text are 4.5:1 or better` + (low.length ? " (low: " + low.map((d) => `${d.s} ${d.ratio}`).join("; ") + ")" : ""));
    ok((await measure(page, [".go"])).length >= 1, `${scheme} 390: a .go link was measured`);
    // White text on each city colour.
    const nums = await measure(page, [".num"]);
    const lowNum = nums.filter((d) => d.ratio < 4.5);
    console.log(`INFO ${scheme} 390 stop-number circles (white on city colour): ` + nums.map((d) => `${d.bg.replace(/rgb\((\d+), (\d+), (\d+)\)/, (_, r, g, b) => "#" + [r, g, b].map((v) => (+v).toString(16).padStart(2, "0")).join(""))}=${d.ratio}`).join(" "));
    if (lowNum.length) bug(`${scheme} 390: white text on ${lowNum.length} of ${nums.length} stop-number circles is under 4.5:1 (.num, style.css; colours are COLORS in app.js): ${[...new Set(lowNum.map((d) => d.bg + " " + d.ratio))].join("; ")}`);
    else ok(true, `${scheme} 390: white on every city colour is 4.5:1 or better`);
    await shot(page, `contrast-trip-${scheme}-390`, { fullPage: true });
    ok(errors.length === 0, `${scheme} 390 trip page: no page errors ${errors.join("; ")}`);
    await context.close();
  }
  // agents.html: team list and an open chat with a proposal, light and dark, at 390.
  for (const scheme of ["light", "dark"]) {
    const { context, page, log } = await adminConsole({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
    const team = await measure(page, [".consoleHead p", ".agentName", ".agentId", ".agentPersona", ".agentRole", "#about summary", ".chip", ".agentRow", ".topNav a", ".topNav a[aria-current]", "#accountBtn", ".top .brand"]);
    await shot(page, `contrast-agents-team-${scheme}-390`, { fullPage: true });
    await page.tap(".agentRow[data-agent='qa-engineer']");
    await page.fill("#msgInput", "please hang"); await page.tap("#sendBtn");
    await page.waitForSelector("#cancelBtn:not([hidden])");
    const pending = await measure(page, ["#cancelBtn", "#sendBtn", ".bubble.user", "#chatStatus", "#newChatBtn", "#backBtn"]);
    await shot(page, `contrast-agents-pending-${scheme}-390`);
    await page.tap("#cancelBtn");
    await page.waitForFunction(() => document.querySelector("#cancelBtn").hidden);
    await page.fill("#msgInput", ""); // Cancel put the text back
    // A sealed proposal (not the stand-in's keywords, whose results depend on what earlier tests committed).
    const rf = repoFile("docs/notes.md");
    await mockChatWith(page, fakeProposal({ files: [{ path: "docs/notes.md", action: "update", sensitive: false, ...rf, after: rf.before + "four\n" }, { path: "netlify.toml", action: "create", sensitive: true, baseSha: null, before: null, after: "# x\n" }] }));
    await ask(page, "show a proposal");
    await page.waitForSelector(".proposal"); await page.unroute("**/api/agent-chat");
    await page.route("**/api/agent-chat", (r) => r.fulfill({ status: 500, contentType: "text/plain", body: "boom" }));
    await ask(page, "force an error");
    await page.unroute("**/api/agent-chat");
    const chat = await measure(page, [".bubble.agent", ".bubble.err", ".meta", ".proposal .summary", ".proposal .commitMsg", ".proposal .approve", ".proposal .discard", ".file .counts", ".tag", ".diff .add", ".diff .del", "#msgInput"]);
    await shot(page, `contrast-agents-chat-${scheme}-390`, { fullPage: true });
    const all = [...team, ...pending, ...chat];
    console.log(`INFO ${scheme} 390 agents.html: ` + all.map((d) => `${d.s}=${d.ratio}`).join(" "));
    const low = all.filter((d) => d.ratio < 4.5);
    ok(all.length > 25 && low.length === 0, `${scheme} 390 agents.html (team, pending with Cancel, proposal, error bubble): ${all.length} styles, all 4.5:1 or better` + (low.length ? " (low: " + low.map((d) => `${d.s} ${d.ratio}`).join("; ") + ")" : ""));
    ok(log.errors.length === 0, `${scheme} 390 agents.html: no page errors ${log.errors.join("; ")}`);
    await context.close();
  }
}

// ================= 11. All five pages at 390 and 320, light and dark: no sideways scroll, screenshots =================
for (const width of [390, 320]) for (const scheme of ["light", "dark"]) {
  const vp = { width, height: width === 390 ? 844 : 568 };
  const { context, page, log } = await newPage({ viewport: vp, colorScheme: scheme, session: S_ADMIN });
  for (const p of PAGES) {
    await page.goto(url + p);
    if (p === "/agents.html") {
      await ready(page);
      await page.tap(".agentRow[data-agent='qa-engineer']");
      await page.fill("#msgInput", "please hang"); await page.tap("#sendBtn");
      await page.waitForSelector("#cancelBtn:not([hidden])");
      const r = await page.$eval("#cancelBtn", (c) => { const b = c.getBoundingClientRect(); return { left: b.left, right: b.right, h: b.height }; });
      ok(r.left >= 0 && r.right <= width && r.h >= 44, `${scheme} ${width}: Cancel inside the screen and 44 px tall (${Math.round(r.right)} right, ${Math.round(r.h)} high)`);
    } else await page.waitForFunction(() => !window.ItineraryAuth?.configured || window.ItineraryAuth.ready, null, { timeout: 10000 });
    const w = await wideness(page);
    ok(w.doc <= width, `${scheme} ${width}: ${p} has no sideways scroll (${w.doc})`);
    const link = await page.$$eval(".topNav a[data-admin-only]", (a) => a.map((x) => !x.hidden && x.getBoundingClientRect().height >= 44 && x.getBoundingClientRect().right <= innerWidth));
    if (p !== "/agents.html") ok(link.length === 1 && link[0], `${scheme} ${width}: ${p} shows the Agents link (admin), 44 px tall, inside the screen`);
    await shot(page, `all-${scheme}-${width}-${p.replace(/\W+/g, "") || "trip"}`, { fullPage: true });
  }
  ok(log.errors.length === 0, `${scheme} ${width}: no page errors on any page ${log.errors.join("; ")}`);
  await context.close();
}

await browser.close();
server.closeAllConnections?.(); server.close(); stubs.server.closeAllConnections?.(); stubs.server.close();
done();
console.log("Screenshots: " + SHOTS);
process.exit(process.exitCode || 0);
