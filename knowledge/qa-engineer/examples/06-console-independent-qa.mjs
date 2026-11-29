// Independent QA of the Agent Console and the new pages (agents.html, how-it-works.html, resources.html, guide/).
// Real pages, auth.js, supabase-js and the real Netlify Functions (in this process); Supabase, Claude and GitHub are
// stand-ins (knowledge/_tools/console-stubs.mjs). No real network. Screenshots go to $QA_SHOTS (default: the temp folder).
// Adds to 05-agent-console.mjs: every one of the agents on its own prompt/model, Discard, double-click Approve, expired
// and tampered proposals, hostile and very long text, failures of Claude / GitHub / Supabase / timeouts, keyboard and
// screen-reader basics, the phone at 390 and 320 px, dark mode (contrast), links on every page.
// A line that starts with "KNOWN BUG" documents a defect found by this run: it is reported, not counted as a pass.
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
});
const GOOD_ENV = { ...stubs.env };
const setEnv = (o) => Object.assign(process.env, o);
const resetEnv = () => { setEnv(GOOD_ENV); };
const DEAD = "http://127.0.0.1:9"; // nothing listens here
const config = (on) => `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(on ? SB : "")}; window.SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(on ? "sb_publishable_test" : "")};`;
const { server, url } = await serveConsole({ env: stubs.env });
const browser = await playwright().chromium.launch();

async function newPage({ configured = true, viewport, colorScheme, signedIn } = {}) {
  const context = await browser.newContext({ ...(viewport ? { viewport, isMobile: true, hasTouch: true } : {}), ...(colorScheme ? { colorScheme } : {}) });
  const page = await context.newPage();
  const log = { errors: [], console: [], api: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.console.push(m.text()); });
  page.on("response", (r) => { if (r.url().includes("/api/")) log.api.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`); });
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
  await p.page.waitForSelector(".agentCard");
  return p;
}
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

// ================= 2. Gates: not set up, signed out, plain user, admin, server problems =================
{
  const { context, page, log } = await newPage({ configured: false });
  await page.goto(url + "/agents.html");
  await page.waitForFunction(() => document.querySelector("#gateTitle").textContent.includes("isn't set up"));
  ok(await page.isHidden("#consoleBody") && log.api.length === 0, "gate not set up: no body, no API call");
  ok(await page.evaluate(() => document.querySelector("#gate").getAttribute("aria-live") === "polite"), "gate: announced politely to screen readers");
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
  await page.waitForFunction(() => document.querySelector("#gateTitle").textContent.includes("Sign in to use"));
  ok(await page.isVisible("#gateSignIn") && await page.isHidden("#consoleBody"), "gate signed out: Sign in button, no team");
  await page.focus("#gateSignIn"); await page.keyboard.press("Enter");
  ok(await page.isVisible("#authDialog"), "gate signed out: Enter on the Sign in button opens the sheet");
  await page.keyboard.press("Escape");
  await signIn(page, USER.email);
  await page.waitForFunction(() => document.querySelector("#gateTitle").textContent.includes("Only an admin"));
  ok((await page.textContent("#gateText")).includes(USER.email) && await page.isHidden("#consoleBody"), "gate plain user: names the account, shows no team or chat");
  ok(await page.evaluate(() => !document.querySelector(".agentCard") && !document.querySelector("#log .bubble")), "gate plain user: nothing from the console in the DOM");
  ok(await page.isHidden(".topNav a[data-admin-only]"), "gate plain user: the Agents link stays hidden (user_metadata says super_admin, profile says user)");
  // Sign out hides the console again.
  await context.close();
}
{
  // Admin signs out while on the console.
  const { context, page } = await adminConsole();
  await page.click("#accountBtn"); await page.click("#signOutBtn");
  await page.waitForFunction(() => document.querySelector("#gateTitle").textContent.includes("Sign in to use"));
  ok(await page.isHidden("#consoleBody"), "admin signs out on the console: back to the signed-out gate");
  await context.close();
}
{
  // The server isn't fully set up: the console opens, says which names are missing, chat answers plainly.
  setEnv({ ANTHROPIC_API_KEY: "" });
  const { context, page } = await adminConsole();
  const banner = await page.textContent("#setupBanner");
  ok(await page.isVisible("#setupBanner") && banner.includes("ANTHROPIC_API_KEY") && !banner.includes("sk-test"), "server missing a key: banner names it (never a value)");
  ok(await page.getAttribute("#setupBanner", "role") === "status", "banner has role=status");
  await ask(page, "hello");
  ok((await lastBubble(page)).includes("isn't fully set up"), "server missing a key: the chat says so plainly");
  await context.close(); resetEnv();
}
{
  // Supabase key on the server is a secret key: refused.
  setEnv({ SUPABASE_PUBLISHABLE_KEY: "sb_secret_abcdefghijklmnop" });
  const { context, page } = await newPage();
  await page.goto(url + "/agents.html");
  await signIn(page, ADMIN.email);
  await page.waitForFunction(() => !document.querySelector("#gateTitle").textContent.includes("Loading"));
  ok(await page.isHidden("#consoleBody"), "server has a Supabase secret key: console stays closed (fails closed)");
  console.log("INFO gate says: " + (await page.textContent("#gateTitle")) + " / " + (await page.textContent("#gateText")));
  await context.close(); resetEnv();
}
{
  // Supabase unreachable from the function (token check can't be made).
  const { context, page } = await adminConsole();
  setEnv({ SUPABASE_URL: DEAD });
  await ask(page, "hello");
  const txt = await lastBubble(page);
  ok(!(await lastBubble(page)).includes("ciao"), "Supabase down on the server: the message is refused (fails closed)");
  const gateTitle = await page.textContent("#gateTitle");
  console.log("INFO Supabase down while chatting -> bubble: " + JSON.stringify(txt) + " ; gate: " + JSON.stringify(gateTitle) + " visible=" + await page.isVisible("#gate"));
  if (/Sign in to use/.test(gateTitle) && await page.isVisible("#gate")) bug("Supabase unreachable on the server is shown as 'Sign in to use the console' although the person is signed in (guard.mjs answers 401 'expired' for any failed token check).");
  await page.reload();
  await page.waitForFunction(() => !document.querySelector("#gateTitle").textContent.includes("Loading"), null, { timeout: 15000 });
  console.log("INFO Supabase down on load -> gate: " + JSON.stringify(await page.textContent("#gateTitle")));
  await context.close(); resetEnv();
}
{
  // A malformed address hash must not break the page.
  const { context, page, log } = await newPage();
  await page.goto(url + "/agents.html#%E0%A4%A");
  await signIn(page, ADMIN.email);
  const okLoad = await page.waitForSelector(".agentCard", { timeout: 5000 }).then(() => true, () => false);
  if (!okLoad) bug("agents.html#%E0%A4%A (a malformed % in the address) leaves the console stuck: decodeURIComponent throws in load() (console.js). Errors: " + log.errors.join(" | "));
  else ok(true, "malformed hash: console still loads");
  await context.close();
}
{
  const { context, page } = await newPage();
  await page.goto(url + "/agents.html#qa-engineer");
  await signIn(page, ADMIN.email);
  await page.waitForSelector(".agentCard");
  ok((await page.textContent("#chatTitle")) === "Tess", "deep link #qa-engineer opens Tess");
  await context.close();
  const b = await newPage();
  await b.page.goto(url + "/agents.html#nobody");
  await signIn(b.page, ADMIN.email); await b.page.waitForSelector(".agentCard");
  ok((await b.page.textContent("#chatTitle")) === "Giulia" && b.log.errors.length === 0, "unknown #hash falls back to Giulia without errors");
  await b.context.close();
}

// ================= 3. Team and chats on each agent's own prompt, model and knowledge =================
{
  const { context, page, log } = await adminConsole();
  const cards = await page.$$eval(".agentCard", (cs) => cs.map((c) => ({ id: c.dataset.agent, name: c.querySelector(".agentName").textContent, model: c.querySelector(".chip").textContent,
    personality: c.querySelector(".personality")?.textContent || "", job: c.querySelector(".job").textContent, know: c.querySelector("summary").textContent, links: c.querySelectorAll("details a").length, label: c.getAttribute("aria-labelledby") })));
  ok(cards.length === 13 && TEAM.length === 13, `team: 13 agents listed (${cards.length}) for 13 files (${TEAM.length})`);
  for (const t of TEAM) {
    const c = cards.find((x) => x.id === t.id);
    ok(c && c.name === t.name && c.model === t.model && c.personality.length > 10 && c.job.length > 20, `team: ${t.id}: name ${t.name}, model ${t.model}, personality and job shown`);
    ok(c && c.know.includes(`${kfiles(t.id) ? "" : ""}Skills: ${t.skills.length}`) || c?.know.includes(`${t.skills.length} skill`), `team: ${t.id}: knowledge line "${c?.know}" (skills ${t.skills.length}, knowledge files ${kfiles(t.id)})`);
  }
  ok(cards[0].id === "orchestrator", "team: Giulia is first");
  ok(await page.$$eval(".agentCard", (cs) => cs.every((c) => document.getElementById(c.getAttribute("aria-labelledby")))), "team: every card is labelled by its name");

  // Knowledge links
  const srcs = await page.$$eval(".agentCard details a", (as) => as.map((a) => ({ h: a.href, t: a.target, r: a.rel })));
  ok(srcs.length > 0 && srcs.every((a) => /^https:\/\//.test(a.h) && a.t === "_blank" && /noopener/.test(a.r)), `team: ${srcs.length} knowledge source links are https and noopener`);

  // Chat with every agent: own model, own prompt, own knowledge, own history.
  let leftOut = [];
  for (const t of TEAM) {
    await page.click(`.agentCard[data-agent='${t.id}'] .chatBtn`);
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
  await page.click(".agentCard[data-agent='qa-engineer'] .chatBtn");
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
  await page.click(".agentCard[data-agent='qa-engineer'] .chatBtn");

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
    await p.page.tap(".agentCard[data-agent='qa-engineer'] .chatBtn");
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
  await page.click(".agentCard[data-agent='qa-engineer'] .chatBtn");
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
    ["Netlify 504 (HTML page, function timed out)", { status: 504, contentType: "text/html", body: "<html>Task timed out</html>" }],
    ["429 rate limited", { status: 429, json: { ok: false, error: "Too many requests to the Claude API. Wait a minute and try again.", code: "rate_limited" } }],
    ["500 with no JSON", { status: 500, contentType: "text/plain", body: "boom" }],
    ["empty 200", { status: 200, contentType: "application/json", body: "{}" }],
  ];
  for (const [label, resp] of shapes) {
    await page.route("**/api/agent-chat", (r) => r.fulfill(resp));
    await ask(page, "x " + label);
    const t = (await page.locator("#log .bubble.err").last().textContent()).trim();
    console.log(`INFO ${label} -> "${t}"`);
    ok(t.startsWith("Your message wasn't sent."), `${label}: an error bubble appears`);
    if (t === "Your message wasn't sent.") bug(`${label}: the error bubble says only "Your message wasn't sent." with no reason or next step (console.js send(): data.error empty and status !== 0).`);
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
  await page.waitForFunction(() => document.querySelector("#gateTitle").textContent.includes("Couldn't") || document.querySelector("#gateActions button"), null, { timeout: 15000 });
  const tryBtn = page.locator("#gateActions button");
  ok(await tryBtn.count() === 1, "team list can't load: a Try again button is shown: " + (await page.textContent("#gateTitle")));
  await page.unroute("**/api/agents");
  await tryBtn.click();
  await page.waitForSelector(".agentCard");
  ok(true, "Try again loads the team");

  // A reply that never comes (Claude hangs): the page says so and Send stays off; there is no cancel.
  // (The stand-in's "slow" keyword answers {} at once, so a real hung server is used here.)
  const hungClaude = http.createServer(() => {}); await new Promise((r) => hungClaude.listen(0, "127.0.0.1", r));
  setEnv({ ANTHROPIC_API_BASE: `http://127.0.0.1:${hungClaude.address().port}` });
  await page.fill("#msgInput", "anything");
  await page.click("#sendBtn");
  await page.waitForTimeout(3000);
  ok((await page.textContent("#chatStatus")).length > 0, "slow reply: status line says the agent is working: " + JSON.stringify(await page.textContent("#chatStatus")));
  ok(await page.isDisabled("#sendBtn"), "slow reply: Send is off meanwhile (no second request)");
  await page.click(".agentCard[data-agent='orchestrator'] .chatBtn");
  await page.fill("#msgInput", "other agent");
  const otherOff = await page.isDisabled("#sendBtn");
  console.log("INFO while one agent is slow, Send is " + (otherOff ? "off" : "on") + " in another agent's chat. Status there: " + JSON.stringify(await page.textContent("#chatStatus")));
  if (otherOff) bug("While one agent's reply is pending (up to 52 s) Send is disabled in every other agent's chat, the status line there names the other agent (\"Tess is thinking\") while you are in a different chat, and there is no Cancel; a hung request blocks the whole console until it ends.");
  hungClaude.closeAllConnections?.(); hungClaude.close(); resetEnv();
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
  await page.click(".agentCard[data-agent='qa-engineer'] .chatBtn");
  const name = await page.evaluate(() => { const el = document.getElementById("msgInput"); return { aria: el.getAttribute("aria-label"), labelled: el.labels?.length, text: el.labels?.[0]?.textContent };});
  ok(/Tess/.test(name.aria || "") && name.labelled === 1, `message box has an accessible name naming the agent: ${JSON.stringify(name.aria)}`);
  const roles = await page.evaluate(() => ({ log: document.getElementById("log").getAttribute("role"), logLive: document.getElementById("log").getAttribute("aria-live"), status: document.getElementById("chatStatus").getAttribute("role"),
    main: !!document.querySelector("main[aria-labelledby]"), nav: document.querySelector("nav").getAttribute("aria-label"), h1: document.querySelectorAll("h1").length }));
  console.log("INFO roles " + JSON.stringify(roles));
  ok(roles.log === "log" && roles.status === "status" && roles.main && roles.nav === "Pages", "log=role log, status=role status, main and nav are labelled");
  if (roles.h1 !== 1) bug(`agents.html has ${roles.h1} h1 elements (the site title in the header and "Agents"); screen-reader heading navigation sees two top-level headings.`);
  // Ctrl+Enter sends, Enter adds a new line.
  await page.fill("#msgInput", "line one"); await page.press("#msgInput", "Enter");
  ok(await count(page, "#log .bubble.user") === 0, "Enter in the box does not send");
  await page.keyboard.type("line two"); await page.keyboard.press("Control+Enter");
  await page.waitForFunction(() => document.querySelectorAll("#log .bubble.agent").length === 1);
  ok(stubs.log.claude.at(-1).body.messages[0].content === "line one\nline two", "Ctrl+Enter sends a two-line message");
  // Status is announced while waiting, then emptied.
  ok((await page.textContent("#chatStatus")) === "", "status line is emptied after the answer");
  // Focus is visible on controls.
  const focusStyles = await page.evaluate(() => { const out = {}; for (const sel of ["#sendBtn", "#newChatBtn", ".chatBtn", "summary", "#msgInput", ".topNav a"]) { const el = document.querySelector(sel); el.focus({ focusVisible: true }); const cs = getComputedStyle(el); out[sel] = `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} | shadow ${cs.boxShadow !== "none"}`; } return out; });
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
  const sum = await page.$eval(".agentCard summary", (s) => Math.round(s.getBoundingClientRect().height));
  if (sum < 44) bug(`${tag}: the "Knowledge: N notes ..." summary on each agent card is only ${sum} px tall (pages.css .agentCard details summary min-height: 32px); it should be about 44 px.`);
  await shot(page, `phone-${vp.width}-team`);
  await page.tap(".agentCard[data-agent='qa-engineer'] .chatBtn");
  ok(await page.isVisible("#chat") && await page.isHidden("#agentList"), `${tag}: Chat opens full width, list hidden`);
  ok(await page.evaluate(() => { const r = document.getElementById("chat").getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }), `${tag}: chat panel fits the width`);
  ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("msgInput")).fontSize) >= 16), `${tag}: message box text is 16 px or more (iOS won't zoom)`);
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
  await page.tap(".agentCard[data-agent='orchestrator'] .chatBtn");
  await page.tap("#backBtn");
  ok(await page.isVisible("#agentList") && await page.evaluate(() => document.activeElement.classList.contains("chatBtn")), `${tag}: app Back returns to the team and focuses its Chat button`);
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
    const sels = [".consoleHead p", ".agentName", ".agentId", ".agentCard .personality", ".agentCard .job", ".agentCard details summary", ".chip", ".chatBtn", "#sendBtn", "#newChatBtn", "#backBtn", ".bubble.user", ".bubble.agent", ".bubble.err", ".meta", ".status", ".empty", ".proposal .summary", ".proposal .commitMsg", ".file .counts", ".tag", ".tag.sensitive", ".diff .add", ".diff .del", ".diff .gap", ".diff .same", ".warnBox", ".proposal .result", ".proposal .result.ok", ".proposal .result.err", ".proposal .discard", ".proposal .approve", ".banner", ".gate p", ".topNav a", ".topNav a[aria-current]", ".top h1", "#accountBtn", "#msgInput"];
    for (const s of sels) for (const el of [...document.querySelectorAll(s)].slice(0, 1)) {
      if (!el.offsetParent && el.tagName !== "BODY") continue;
      const fg = parse(getComputedStyle(el).color); if (!fg) continue; const bg = bgOf(el); const f = blend(fg, bg);
      const [L1, L2] = [lum(f), lum(bg)].sort((a, b) => b - a); out.push({ s, ratio: Math.round(((L1 + 0.05) / (L2 + 0.05)) * 100) / 100, size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight });
    }
    return out;
  });
  await page.click(".agentCard[data-agent='qa-engineer'] .chatBtn");
  await ask(page, "add security headers"); await page.waitForSelector(".proposal .warnBox");
  await ask(page, "write an env file with keys");
  await page.click(".proposal .warnBox input"); await page.click(".proposal .approve"); await page.locator(".proposal .result.ok").waitFor();
  await ask(page, "hello");
  await shot(page, "desktop-dark-chat", { fullPage: true });
  const dark = await contrast();
  const lowDark = dark.filter((d) => d.ratio < 4.5);
  console.log("INFO dark contrast: " + dark.map((d) => `${d.s}=${d.ratio}`).join(" "));
  if (lowDark.length) bug("dark mode contrast under 4.5:1: " + lowDark.map((d) => `${d.s} ${d.ratio} (${d.size})`).join("; "));
  ok(dark.length > 20, "dark mode: measured " + dark.length + " text styles");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "dark-390-chat", { fullPage: true });
  await page.evaluate(() => document.body.classList.remove("chatting"));
  await context.close();

  const light = await adminConsole({ colorScheme: "light" });
  await light.page.click(".agentCard[data-agent='qa-engineer'] .chatBtn");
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
    for (const s of [".consoleHead p", ".agentCard .personality", ".chip", ".chatBtn", "#sendBtn", ".bubble.user", ".bubble.agent", ".meta", ".tag.sensitive", ".warnBox", ".diff .gap", ".agentId", ".proposal .commitMsg", ".file .counts", ".proposal .approve"]) {
      const el = document.querySelector(s); if (!el || !el.offsetParent) continue;
      const fg = parse(getComputedStyle(el).color), bg = bgOf(el), f = blend(fg, bg); const [a, b] = [lum(f), lum(bg)].sort((x, y) => y - x);
      out.push({ s, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, size: getComputedStyle(el).fontSize });
    }
    return out;
  });
  console.log("INFO light contrast: " + lightRes.map((d) => `${d.s}=${d.ratio}`).join(" "));
  const lowLight = lightRes.filter((d) => d.ratio < 4.5);
  if (lowLight.length) bug("light mode contrast under 4.5:1: " + lowLight.map((d) => `${d.s} ${d.ratio} (${d.size})`).join("; "));
  await shot(light.page, "desktop-light-chat", { fullPage: true });
  await light.context.close();

  // Reduced transparency/contrast don't break the pages; the other pages in dark mode.
  const d2 = await newPage({ colorScheme: "dark" });
  for (const p of ["/how-it-works.html", "/resources.html", "/guide/"]) { await d2.page.goto(url + p); await shot(d2.page, "dark-" + (p.replace(/\W+/g, "") || "x"), { fullPage: true });
    const ratio = await d2.page.evaluate(() => { const bg = getComputedStyle(document.body).backgroundColor, fg = getComputedStyle(document.querySelector(".prose p")).color, link = getComputedStyle(document.querySelector(".prose a")).color; return { bg, fg, link }; });
    console.log(`INFO dark ${p}: ${JSON.stringify(ratio)}`); }
  await d2.context.close();
}

await browser.close();
server.closeAllConnections?.(); server.close(); stubs.server.closeAllConnections?.(); stubs.server.close();
done();
console.log("Screenshots: " + SHOTS);
process.exit(process.exitCode || 0);
