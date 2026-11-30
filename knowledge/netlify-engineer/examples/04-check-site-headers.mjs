// Checks the real /_headers file (the repo root, the publish directory) two ways.
// 1. Static: parses it the way Netlify does (path lines, indented "Name: value" lines, "#" comments) and checks
//    syntax, that no header name is set twice for the same path, that /agents.html gets exactly one enforced CSP
//    and that it is strict, and the site-wide headers. Permissions-Policy: exactly one per document address
//    (every HTML file in the repo, under its pretty and file addresses), microphone=(self) only on /agents and
//    /agents.html, microphone=() on every other page, and no wildcard rule that sets it.
// 2. Browser: serves the repo through a proxy that adds the headers to static files only (Netlify doesn't apply
//    _headers to Function responses). It runs index.html (Google stubbed), how-it-works.html, resources.html,
//    guide/index.html and agents.html (console stand-ins, signed in as an admin) and expects no CSP violations.
//    It runs twice: as shipped (site-wide policy report-only) and with the site-wide policy enforced, which shows
//    what promoting it would break. A control check confirms the violation listener really catches an inline script.
// No real Google, Photon, Nominatim or Supabase call is made.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import http from "node:http";
import { startStubs, serveConsole } from "../../_tools/console-stubs.mjs";
import { playwright, ok, done, ROOT } from "../../_tools/app.mjs";

const headersText = readFileSync(ROOT + "_headers", "utf8");
const tomlText = readFileSync(ROOT + "netlify.toml", "utf8");

// ---------- 1. static checks ----------
const rules = []; const problems = []; let current = null;
headersText.split("\n").forEach((line, i) => {
  if (!line.trim() || line.trim().startsWith("#")) return;
  if (/^\S/.test(line)) { current = { path: line.trim(), headers: [] }; rules.push(current); return; }
  const m = line.match(/^\s+([A-Za-z0-9-]+):\s+(.+)$/);
  if (!m || !current) problems.push(`line ${i + 1}: ${line}`); else current.headers.push([m[1], m[2]]);
});
const matches = (pattern, p) => new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(p);
// What Netlify would send for a static file at path p: every matching rule, in file order.
const headersFor = (p) => rules.filter((r) => matches(r.path, p)).flatMap((r) => r.headers);
const count = (list, name) => list.filter(([k]) => k.toLowerCase() === name).length;
const value = (list, name) => list.find(([k]) => k.toLowerCase() === name)?.[1] || "";
const reserved = ["content-length", "content-encoding", "date", "location", "set-cookie", "server"];

// Every HTML file in the repo (the publish directory is the repo root, so every one is served). Each gets the
// request addresses a browser can use: index.html -> "/" and "/index.html" (or "/dir/" and "/dir/index.html");
// name.html -> "/name.html" and the pretty "/name". Netlify matches header rules against the address asked for.
const walk = (dir, rel = "") => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.name === ".git" || e.name === "node_modules" ? [] : e.isDirectory() ? walk(join(dir, e.name), rel + e.name + "/") : [rel + e.name]);
const htmlFiles = walk(ROOT.replace(/\/$/, "")).filter((f) => f.endsWith(".html"));
const pagePaths = htmlFiles.flatMap((f) => {
  const base = f.split("/").pop();
  if (base === "index.html") { const dir = "/" + f.slice(0, -"index.html".length); return [dir, dir + "index.html"]; }
  return ["/" + f, "/" + f.slice(0, -".html".length)];
});
const samples = [...new Set([...pagePaths, "/app.js", "/team.json", "/api/agents"])];
const AGENT_PATHS = ["/agents", "/agents.html"];
const PP_PAGE = "camera=(), microphone=(), geolocation=()";
const PP_AGENTS = "camera=(), microphone=(self), geolocation=()";
const ppOf = (list) => list.filter(([k]) => k.toLowerCase() === "permissions-policy").map(([, v]) => v);

ok(problems.length === 0, "every header line is indented under a path " + problems.join("; "));
ok(rules.every((r) => r.path.startsWith("/")), "every path starts with /");
ok(rules.every((r) => r.headers.every(([k]) => !reserved.includes(k.toLowerCase()))), "no reserved header names (Netlify ignores them)");
ok(!/^\[\[headers\]\]/m.test(tomlText), "netlify.toml has no [[headers]] rules that could clash with _headers");
ok(htmlFiles.length >= 5, `found the repo's HTML files (${htmlFiles.join(", ")})`);
for (const p of samples) {
  const list = headersFor(p);
  const names = list.map(([k]) => k.toLowerCase());
  const dupes = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  ok(dupes.length === 0, `no header is set twice for ${p} ${dupes.join(", ")}`);
}
// Permissions-Policy: exactly one per document address. The agent pages allow the microphone (self); all others block it.
for (const p of pagePaths) {
  const pp = ppOf(headersFor(p));
  const want = AGENT_PATHS.includes(p) ? PP_AGENTS : PP_PAGE;
  ok(pp.length === 1 && pp[0] === want, `Permissions-Policy: exactly one, "${want}", on ${p} (got ${JSON.stringify(pp)})`);
}
ok(ppOf(headersFor("/app.js")).length === 0 && ppOf(headersFor("/team.json")).length === 0, "non-document files carry no Permissions-Policy (it only applies to pages)");
ok(!rules.some((r) => r.path.includes("*") && ppOf(r.headers).length), "no wildcard rule sets Permissions-Policy (it would clash with the page rules)");
ok(AGENT_PATHS.every((p) => ppOf(headersFor(p))[0]?.includes("microphone=(self)")), "microphone=(self) on /agents and /agents.html");
ok(samples.filter((p) => !AGENT_PATHS.includes(p)).every((p) => !ppOf(headersFor(p)).some((v) => v.includes("microphone=(self)"))), "microphone=(self) on no other path");
ok(samples.every((p) => !ppOf(headersFor(p)).some((v) => /camera=\((?!\))|geolocation=\((?!\))/.test(v))), "camera and geolocation are blocked everywhere");
const agents = headersFor("/agents.html");
ok(count(agents, "content-security-policy") === 1, "/agents.html gets exactly one enforced Content-Security-Policy");
const ac = Object.fromEntries(value(agents, "content-security-policy").split(";").map((d) => d.trim()).filter(Boolean).map((d) => { const [k, ...v] = d.split(/\s+/); return [k, v.join(" ")]; }));
ok(ac["default-src"] === "'self'" && ac["script-src"] === "'self'", "agents CSP: default-src and script-src are 'self' only (no inline script, no outside script)");
ok(!/unsafe-eval/.test(value(agents, "content-security-policy")), "agents CSP: no unsafe-eval");
ok(ac["frame-ancestors"] === "'none'" && ac["object-src"] === "'none'" && ac["base-uri"] === "'none'", "agents CSP: framing, plugins and base URI blocked");
ok(ac["connect-src"] === "'self' https://*.supabase.co", "agents CSP: connect-src is 'self' (team.json and /api/team-*) plus Supabase, and no other host (speech APIs are browser built-ins)");
ok(!/maps\.googleapis|photon\.komoot|nominatim/.test(value(agents, "content-security-policy")), "agents CSP: no Google, Photon or Nominatim (the page doesn't load them)");
const site = headersFor("/index.html");
const siteRO = value(site, "content-security-policy-report-only");
ok(["maps.googleapis.com", "photon.komoot.io", "nominatim.openstreetmap.org", "*.supabase.co", "frame-ancestors 'none'"].every((s) => siteRO.includes(s)), "site-wide report-only CSP allows Google Maps, Photon, Nominatim, Supabase and blocks framing");
ok(count(site, "content-security-policy") === 0, "site-wide policy is report-only (not enforced) until the live map is checked");
ok(value(site, "x-frame-options") === "DENY", "site-wide X-Frame-Options: DENY (enforced framing protection)");
ok(value(site, "x-content-type-options") === "nosniff", "site-wide X-Content-Type-Options: nosniff");
ok(value(site, "referrer-policy") === "strict-origin-when-cross-origin", "site-wide Referrer-Policy: strict-origin-when-cross-origin");
ok(value(headersFor("/api/agents"), "cache-control") === "no-store", "/api/* is no-store (the functions also send it themselves)");

// ---------- 2. browser checks ----------
const SB = "https://testproj.supabase.co";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const mkUser = (id, email) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-11-29T00:00:00Z" });
const mkSession = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", exp })}.sig`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r-" + u.id, user: u }; };
const ADMIN = mkUser("11111111-1111-1111-1111-111111111111", "ana@example.com");
const S_ADMIN = mkSession(ADMIN);
const configSB = `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(SB)}; window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";`;
const configOff = `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ""; window.SUPABASE_PUBLISHABLE_KEY = "";`;
const GOOGLE_STUB = `
  class X { addListener(){} setMap(){} setCenter(){} setZoom(){} getZoom(){return 5} fitBounds(){} panTo(){} setContent(){} open(){} extend(){} getCenter(){} getPosition(){} }
  window.google = { maps: { Map: X, Marker: X, Polyline: X, InfoWindow: X, LatLngBounds: X, SymbolPath: { CIRCLE: 0 },
    importLibrary: async () => { throw new Error("off") },
    Geocoder: class { geocode(req, cb) { cb([{ types: [], formatted_address: "Piazza di Trevi, 00187 Roma RM, Italy",
      address_components: [{ types: ["locality"], long_name: "Roma" }], geometry: { location: { lat: () => 41.9009, lng: () => 12.4833 } } }], "OK"); } } } };
  initMap();`;

const stubs = await startStubs({ tokens: { [S_ADMIN.access_token]: { ...ADMIN, role: "super_admin" } } });
const consoleSrv = await serveConsole({ env: stubs.env });

// Serves the repo through the console server. Headers from _headers go on static files only, as Netlify does.
// mode "shipped": as in the file. mode "enforced": the site-wide report-only CSP is sent as enforced (only where
// no enforced CSP already applies to the path, so a page never gets two enforced policies).
function startFront(mode) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      let reqBody = ""; for await (const c of req) reqBody += c;
      const up = await fetch(consoleSrv.url + req.url, {
        method: req.method,
        headers: { authorization: req.headers.authorization || "", "content-type": req.headers["content-type"] || "" },
        body: ["GET", "HEAD"].includes(req.method) ? undefined : reqBody,
      });
      const body = Buffer.from(await up.arrayBuffer());
      const p = new URL(req.url, "http://x").pathname;
      res.statusCode = up.status;
      up.headers.forEach((v, k) => { if (!["content-length", "content-encoding", "transfer-encoding"].includes(k)) res.setHeader(k, v); });
      if (!p.startsWith("/api/")) {
        let extra = headersFor(p);
        if (mode === "enforced" && count(extra, "content-security-policy") === 0)
          extra = extra.map(([k, v]) => (k.toLowerCase() === "content-security-policy-report-only" ? ["Content-Security-Policy", v] : [k, v]));
        for (const [k, v] of extra) res.setHeader(k, v);
      }
      res.end(body);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function newPage(browser, { config, mapKey = false, admin = false, base }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(`${e.disposition} ${e.effectiveDirective} ${e.blockedURI}`));
  });
  if (mapKey) await page.addInitScript(`localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY")`);
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: config }));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  if (mapKey) await page.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: GOOGLE_STUB }));
  if (admin) {
    const json = (r, status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(obj) });
    await page.route(SB + "/**", async (r) => {
      const req = r.request(), u = new URL(req.url()), body = req.postDataJSON?.() ?? null;
      if (req.method() === "OPTIONS") return json(r, 200, {});
      if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password")
        return body.password !== "right-password-1" ? json(r, 400, { code: "invalid_credentials", msg: "Invalid login credentials" }) : json(r, 200, S_ADMIN);
      if (u.pathname === "/auth/v1/logout") return r.fulfill({ status: 204, body: "" });
      if (u.pathname === "/rest/v1/profiles") {
        const row = { display_name: null, role: "super_admin" };
        return json(r, 200, (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? row : [row]);
      }
      return json(r, 404, { msg: "not stubbed" });
    });
  }
  return { page, errors, base };
}
const violations = (page) => page.evaluate(() => window.__violations);

const browser = await playwright().chromium.launch();

async function runMode(mode) {
  const { server, url } = await startFront(mode);
  console.log(`--- browser, ${mode}`);

  // The function responses must say no-store themselves (Netlify doesn't apply _headers to them).
  const api = await fetch(url + "/api/agents");
  ok(api.status === 401 && api.headers.get("cache-control") === "no-store", `${mode}: /api/agents answers 401 with no-store when signed out`);

  // index.html with the Google stub: draw the map, add a stop (a hostile name too), no violations.
  {
    const { page, errors } = await newPage(browser, { config: configOff, mapKey: true });
    await page.goto(url + "/");
    await page.waitForFunction(() => document.querySelector("#mapNote").hidden, null, { timeout: 15000 });
    await page.fill("#name", "<img src=x onerror=alert(1)>"); await page.press("#name", "Escape");
    await page.fill("#address", "trevi"); await page.click("#addBtn");
    await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Added"), null, { timeout: 15000 });
    const v = await violations(page);
    ok(v.length === 0, `${mode}: index.html (map, search, add stop) has no CSP violations ${v.join("; ")}`);
    ok(errors.length === 0, `${mode}: index.html has no page errors ${errors.join("; ")}`);
    await page.context().close();
  }

  // The content pages.
  for (const p of ["/how-it-works.html", "/resources.html", "/guide/index.html"]) {
    const { page, errors } = await newPage(browser, { config: configOff });
    await page.goto(url + p, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const v = await violations(page);
    ok(v.length === 0 && errors.length === 0, `${mode}: ${p} loads with no CSP violations or page errors ${[...v, ...errors].join("; ")}`);
    const mic = await page.evaluate(() => (document.permissionsPolicy || document.featurePolicy).allowsFeature("microphone"));
    ok(mic === false, `${mode}: ${p} blocks the microphone in the browser (Permissions-Policy works)`);
    await page.context().close();
  }

  // The Agent Console, signed in as an admin.
  {
    const { page, errors } = await newPage(browser, { config: configSB, admin: true });
    await page.goto(url + "/agents.html");
    await page.waitForSelector("#accountBtn:not([hidden])");
    await page.click("#accountBtn");
    await page.fill("#authEmail", ADMIN.email); await page.fill("#authPassword", "right-password-1");
    await page.click("#authSubmit");
    await page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed in"), null, { timeout: 15000 });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelectorAll("#agentList > *").length > 0, null, { timeout: 15000 });
    const v = await violations(page);
    ok(v.length === 0 && errors.length === 0, `${mode}: agents.html signs in, lists the team, with no CSP violations or page errors ${[...v, ...errors].join("; ")}`);
    // Control: an inline script must be blocked and reported, so the empty list above means something.
    await page.evaluate(() => { const s = document.createElement("script"); s.textContent = "window.__pwned = 1"; document.body.append(s); });
    ok((await page.evaluate(() => window.__pwned)) === undefined, `${mode}: control: an injected inline script is blocked on agents.html`);
    // The violation event is dispatched a moment later, so wait for it (up to 5 s) before reading the list.
    await page.waitForFunction(() => window.__violations.some((x) => x.includes("script-src")), null, { timeout: 5000 }).catch(() => {});
    ok((await violations(page)).some((x) => x.includes("script-src")), `${mode}: control: that block is reported as a CSP violation`);
    // Permissions-Policy in the browser: the microphone is allowed here (microphone=(self)), camera and geolocation are not.
    const pp = await page.evaluate(() => ({ mic: (document.permissionsPolicy || document.featurePolicy).allowsFeature("microphone"), cam: (document.permissionsPolicy || document.featurePolicy).allowsFeature("camera"), geo: (document.permissionsPolicy || document.featurePolicy).allowsFeature("geolocation") }));
    ok(pp.mic === true && pp.cam === false && pp.geo === false, `${mode}: agents.html allows only the microphone (${JSON.stringify(pp)})`);
    // A CSP block makes fetch() throw; a 404 (file not yet published) does not. So this proves the policy lets it through.
    const teamJson = await page.evaluate(async () => { try { await fetch("/team.json"); return "allowed"; } catch (e) { return "blocked: " + e.message; } });
    ok(teamJson === "allowed", `${mode}: agents.html's CSP lets it fetch /team.json from its own origin (${teamJson})`);
    await page.context().close();
  }
  server.close();
}

await runMode("shipped");
await runMode("enforced");
await browser.close();
consoleSrv.server.close(); stubs.server.close();
done();
