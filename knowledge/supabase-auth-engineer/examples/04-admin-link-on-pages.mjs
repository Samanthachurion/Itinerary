// The Agents link ([data-admin-only]) on the pages without the sign-in sheet: How it works, Resources and
// the Guide (in a subfolder). Real auth.js and real vendored supabase-js; Supabase is a stand-in (no network).
// The link is a display hint only; the Netlify Functions check the token and role on every request.
// Checks per page: shown for a signed-in super_admin, hidden for a plain user, signed out, not set up and
// when the library can't load; supabase-js is loaded from /vendor/ (also from guide/), no sign-in UI
// appears, a ?code= in the address bar is not exchanged there, no page errors, no CSP violations.
import { readFileSync } from "node:fs";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const SB = "https://testproj.supabase.co";
const csp = readFileSync(new URL("../../security/examples/02-_headers", import.meta.url), "utf8")
  .split("\n").find((l) => l.trim().startsWith("Content-Security-Policy:")).split(": ").slice(1).join(": ").trim();
const { server, url } = await serve({ headers: { "Content-Security-Policy": csp } });
const browser = await playwright().chromium.launch();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = (id, email) => ({ id, email, aud: "authenticated", role: "authenticated",
  app_metadata: { provider: "email" }, user_metadata: { role: "super_admin" }, // user_metadata must never count
  identities: [{ id, provider: "email" }], created_at: "2026-11-29T00:00:00Z" });
const session = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp })}.sig`,
    token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "refresh-1", user: u }; };
const ADMIN = user("11111111-1111-1111-1111-111111111111", "admin@example.com");
const PLAIN = user("22222222-2222-2222-2222-222222222222", "plain@example.com");
const ROLES = { [ADMIN.id]: "super_admin", [PLAIN.id]: "user" };

const PAGES = [["How it works", "/how-it-works.html"], ["Resources", "/resources.html"], ["Guide", "/guide/"]];

async function newPage({ configured = true, as = null, libFails = false } = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const log = { calls: [], errors: [], files: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("request", (r) => { if (r.url().startsWith(url)) log.files.push(new URL(r.url()).pathname); });
  await page.addInitScript((stored) => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + e.blockedURI));
    if (stored) localStorage.setItem("sb-testproj-auth-token", stored);
  }, as ? JSON.stringify(session(as)) : null);
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(configured ? SB : "")}; window.SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(configured ? "sb_publishable_test" : "")};` }));
  if (libFails) await page.route("**/vendor/supabase-js/**", (r) => r.fulfill({ status: 404, body: "" }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url());
    log.calls.push(`${req.method()} ${u.pathname}${u.search}`);
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/rest/v1/profiles") {
      const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
      const row = { display_name: null, role: ROLES[id] || "user" };
      return json(200, (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? row : [row]);
    }
    if (u.pathname === "/auth/v1/user") return json(200, as);
    return json(404, { msg: "not stubbed" });
  });
  return { context, page, log };
}
const linkHidden = (page) => page.evaluate(() => [...document.querySelectorAll("[data-admin-only]")].every((el) => el.hidden));
const linkShown = (page) => page.evaluate(() => { const l = document.querySelectorAll("[data-admin-only]"); return l.length > 0 && [...l].every((el) => !el.hidden); });
const settle = (page) => page.waitForFunction(() => !window.ItineraryAuth?.configured || window.ItineraryAuth.ready, null, { timeout: 10000 })
  .then(() => page.waitForTimeout(300)); // let the profile read land

for (const [name, path] of PAGES) {
  // Signed-in super_admin: link shown, supabase-js from /vendor/, no sign-in UI on the page.
  {
    const { context, page, log } = await newPage({ as: ADMIN });
    await page.goto(url + path);
    await page.waitForFunction(() => window.ItineraryAuth?.role === "super_admin", null, { timeout: 10000 });
    ok(await linkShown(page), `${name}: Agents link shown for a signed-in super_admin`);
    ok(log.files.includes("/vendor/supabase-js/supabase-2.119.2.js") && !log.files.some((f) => /\/guide\/(vendor|auth|config)/.test(f)),
      `${name}: config.js, auth.js and supabase-js load from the site root paths`);
    ok(!(await page.$("#accountBtn")) && !(await page.$("dialog")), `${name}: no sign-in button or sheet appears`);
    const href = await page.getAttribute("[data-admin-only]", "href");
    ok(new URL(href, page.url()).pathname === "/agents.html", `${name}: the link points to /agents.html`);
    ok((await page.evaluate(() => window.__violations)).length === 0, `${name}: no CSP violations ` + (await page.evaluate(() => window.__violations)).join(", "));
    ok(log.errors.length === 0, `${name}: no page errors ` + log.errors.join("; "));
    await context.close();
  }
  // Plain user: role "user" in profiles; user_metadata saying super_admin is ignored.
  {
    const { context, page, log } = await newPage({ as: PLAIN });
    await page.goto(url + path); await settle(page);
    ok(await page.evaluate(() => window.ItineraryAuth.user?.email) === "plain@example.com" && await linkHidden(page),
      `${name}: Agents link hidden for a plain user (user_metadata.role is ignored)`);
    ok(log.calls.some((c) => c.startsWith("GET /rest/v1/profiles")) && log.errors.length === 0, `${name}: role read from profiles, no page errors`);
    await context.close();
  }
  // Signed out: hidden, no profile read.
  {
    const { context, page, log } = await newPage();
    await page.goto(url + path); await settle(page);
    ok(await linkHidden(page) && !log.calls.some((c) => c.includes("/rest/v1/")) && log.errors.length === 0,
      `${name}: signed out: link hidden, no profile read, no page errors`);
    await context.close();
  }
  // Not set up: hidden, supabase-js never loaded, nothing sent.
  {
    const { context, page, log } = await newPage({ configured: false, as: ADMIN });
    await page.goto(url + path); await page.waitForTimeout(300);
    ok(await linkHidden(page) && !log.files.some((f) => f.includes("supabase-js")) && log.calls.length === 0 && log.errors.length === 0,
      `${name}: not set up: link hidden, supabase-js not loaded, no Supabase calls, no page errors`);
    await context.close();
  }
  // Library can't load: stays hidden and the page works (fail closed).
  {
    const { context, page, log } = await newPage({ as: ADMIN, libFails: true });
    await page.goto(url + path); await settle(page);
    ok(await linkHidden(page) && log.errors.length === 0, `${name}: library fails to load: link hidden, no page errors`);
    await context.close();
  }
}

// A sign-in code in the address bar of a page without the sheet is left alone (only the trip page and
// agents.html take codes back from Supabase).
{
  const { context, page, log } = await newPage();
  await page.goto(url + "/resources.html?code=SOME-CODE"); await settle(page);
  ok(!log.calls.some((c) => c.includes("/auth/v1/token")) && log.errors.length === 0, "Resources: ?code= is not exchanged on a page without the sheet");
  await context.close();
}

await browser.close(); server.close(); done();
