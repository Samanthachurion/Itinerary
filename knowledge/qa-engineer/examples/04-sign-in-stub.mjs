// Sign-in tests with a stand-in Supabase. Runs the real app, the real auth.js and the real vendored
// supabase-js, but every request to https://testproj.supabase.co is answered here (no network).
// Covers: hidden when not set up, secret key refused, email sign-up / sign-in / wrong password,
// profile shown as text (hostile name), sign-out, forgot password + reset link, Continue with Google
// (PKCE round trip), a Google error coming back, the site CSP, and the phone layout.
import { readFileSync } from "node:fs";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const SB = "https://testproj.supabase.co";
const csp = readFileSync(new URL("../../security/examples/02-_headers", import.meta.url), "utf8")
  .split("\n").find((l) => l.trim().startsWith("Content-Security-Policy:")).split(": ").slice(1).join(": ").trim();
const { server, url } = await serve({ headers: { "Content-Security-Policy": csp } });
const browser = await playwright().chromium.launch();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = (id, email, provider = "email") => ({ id, email, aud: "authenticated", role: "authenticated",
  app_metadata: { provider }, user_metadata: {}, identities: [{ id, provider }], created_at: "2026-11-29T00:00:00Z" });
const session = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp })}.sig`,
    token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "refresh-1", user: u }; };
const ANA = user("11111111-1111-1111-1111-111111111111", "ana@example.com");
const GOO = user("33333333-3333-3333-3333-333333333333", "gio@example.com", "google");

async function newPage({ key = "sb_publishable_test", configured = true } = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const log = { calls: [], errors: [], console: [], unknown: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => log.console.push(m.type() + ": " + m.text()));
  await page.addInitScript(() => { window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + e.blockedURI)); });
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(configured ? SB : "")}; window.SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(configured ? key : "")};` }));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url()), body = req.postDataJSON?.() ?? null;
    log.calls.push(`${req.method()} ${u.pathname}${u.search}`);
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "x-supabase-api-version": "2024-01-01", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password")
      return body.password === "right-password-1" ? json(200, session(ANA)) : json(400, { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" });
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "pkce") {
      if (!body.code_verifier) return json(400, { code: "bad_code_verifier", msg: "no verifier" });
      if (body.auth_code === "GOOGLE-CODE") return json(200, session(GOO));
      if (body.auth_code === "RECOVERY-CODE") return json(200, session(ANA));
      return json(400, { code: "flow_state_not_found", msg: "invalid flow state" });
    }
    if (u.pathname === "/auth/v1/signup") return json(200, user("22222222-2222-2222-2222-222222222222", body.email));
    if (u.pathname === "/auth/v1/recover") return json(200, {});
    if (u.pathname === "/auth/v1/user" && req.method() === "PUT") return json(200, ANA);
    if (u.pathname === "/auth/v1/logout") return r.fulfill({ status: 204, body: "" });
    if (u.pathname === "/auth/v1/authorize") // Google consent "succeeds" and Supabase sends the browser back with a code
      return r.fulfill({ status: 302, headers: { location: `${u.searchParams.get("redirect_to")}?code=GOOGLE-CODE` } });
    if (u.pathname === "/rest/v1/profiles") {
      const row = u.searchParams.get("id") === `eq.${ANA.id}` ? { display_name: "<img src=x onerror=window.__pwned=1>", role: "super_admin" } : { display_name: null, role: "user" };
      return json(200, (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? row : [row]);
    }
    log.unknown.push(`${req.method()} ${u.pathname}`);
    return json(404, { msg: "not stubbed" });
  });
  return { context, page, log };
}
const msg = (page) => page.textContent("#authMsg");
const waitMsg = (page, text) => page.waitForFunction((t) => document.querySelector("#authMsg").textContent.includes(t), text, { timeout: 10000 });

// 1. Not set up: nothing changes, nothing is loaded.
{
  const { context, page, log } = await newPage({ configured: false });
  await page.goto(url + "/");
  await page.waitForTimeout(300);
  ok(await page.isHidden("#accountBtn"), "not set up: no Sign in button");
  ok(!(await page.evaluate(() => [...document.scripts].some((s) => s.src.includes("supabase")))), "not set up: supabase-js is not loaded");
  ok(log.calls.length === 0 && log.errors.length === 0, "not set up: no Supabase calls, no page errors");
  await context.close();
}

// 2. A secret key is refused.
{
  const { context, page, log } = await newPage({ key: "sb_secret_DO_NOT_USE" });
  await page.goto(url + "/"); await page.waitForTimeout(300);
  ok(await page.isHidden("#accountBtn") && log.calls.length === 0, "secret key: sign-in stays off and nothing is sent");
  ok(log.console.some((l) => l.startsWith("error") && /SECRET key/.test(l)), "secret key: console says to remove and rotate it");
  await context.close();
  const legacy = `x.${b64({ role: "service_role" })}.y`;
  const p2 = await newPage({ key: legacy }); await p2.page.goto(url + "/"); await p2.page.waitForTimeout(300);
  ok(await p2.page.isHidden("#accountBtn"), "legacy service_role key: refused too");
  await p2.context.close();
}

// 3. Email and password, profile, sign-out, forgot password and the reset link.
{
  const { context, page, log } = await newPage();
  await page.goto(url + "/");
  await page.waitForSelector("#accountBtn:not([hidden])");
  ok((await page.textContent("#accountBtn")) === "Sign in", "set up: header shows Sign in");
  await page.click("#accountBtn");
  ok(await page.isVisible("#authDialog") && (await page.textContent("#authTitle")) === "Sign in", "Sign in sheet opens");
  ok(await page.evaluate(() => document.activeElement.id) === "authEmail", "focus starts in the email field");

  await page.click("[data-go=signUp]");
  ok((await page.textContent("#authTitle")) === "Create an account", "Create an account view");
  await page.fill("#authEmail", "new@example.com"); await page.fill("#authPassword", "short");
  await page.click("#authSubmit");
  ok((await msg(page)).includes("at least 8"), "short password: asks for 8 characters, nothing sent");
  ok(!log.calls.some((c) => c.includes("/signup")), "short password: no sign-up request");
  await page.fill("#authPassword", "long-enough-1"); await page.click("#authSubmit");
  await waitMsg(page, "Check your email (new@example.com)");
  ok(log.calls.some((c) => c.startsWith("POST /auth/v1/signup") && c.includes("redirect_to=")), "sign-up sent with a redirect back to the app");

  await page.fill("#authEmail", "ana@example.com"); await page.fill("#authPassword", "wrong-password");
  await page.click("#authSubmit");
  await waitMsg(page, "don't match");
  ok(true, "wrong password: plain message");
  await page.fill("#authPassword", "right-password-1"); await page.click("#authSubmit");
  await waitMsg(page, "You're signed in.");
  ok((await page.textContent("#authWho")) === "ana@example.com", "signed in: shows the email");
  await page.waitForFunction(() => !document.querySelector("#authBadge").hidden);
  ok((await page.textContent("#authName")) === "<img src=x onerror=window.__pwned=1>", "hostile display name shows as text");
  ok((await page.$$("#authDialog img")).length === 0 && !(await page.evaluate(() => window.__pwned)), "no markup injected from the profile");
  ok((await page.textContent("#accountBtn")) === "Account", "header button now says Account");
  ok(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("sb-testproj-auth-token"))), "session is kept in this browser");

  await page.reload(); await page.waitForFunction(() => document.querySelector("#accountBtn").textContent === "Account");
  ok(true, "still signed in after a reload");
  await page.click("#accountBtn");
  await page.waitForFunction(() => !document.querySelector("#authBadge").hidden);
  ok((await page.textContent("#authWho")) === "ana@example.com" && (await page.textContent("#authName")).startsWith("<img"), "reopening Account after a reload shows email, name and Admin label");
  await page.click("#signOutBtn");
  await waitMsg(page, "signed out");
  ok((await page.textContent("#accountBtn")) === "Sign in" && log.calls.some((c) => c.startsWith("POST /auth/v1/logout")), "sign out clears the session");

  await page.click("[data-go=forgot]");
  ok((await page.textContent("#authTitle")) === "Reset your password" && await page.isHidden("#authPassword"), "forgot password view has only the email field");
  await page.fill("#authEmail", "nobody@example.com"); await page.click("#authSubmit");
  await waitMsg(page, "If an account uses that email");
  ok(log.calls.some((c) => c.startsWith("POST /auth/v1/recover")), "reset email requested");
  // Open the emailed link in the same browser: Supabase sends it back with a code.
  await page.goto(url + "/?code=RECOVERY-CODE");
  await page.waitForFunction(() => document.querySelector("#authDialog").open && document.querySelector("#authTitle").textContent === "Choose a new password", null, { timeout: 10000 });
  ok(!page.url().includes("code="), "reset link: the code is removed from the address bar");
  await page.fill("#authPassword", "brand-new-pass-2"); await page.click("#authSubmit");
  await waitMsg(page, "Password changed");
  ok(log.calls.some((c) => c.startsWith("PUT /auth/v1/user")), "new password saved with updateUser");
  ok((await page.evaluate(() => window.__violations)).length === 0, "no CSP violations " + (await page.evaluate(() => window.__violations)).join(", "));
  ok(log.errors.length === 0 && log.unknown.length === 0, "no page errors or unexpected requests " + [...log.errors, ...log.unknown].join("; "));
  await context.close();
}

// 4. Continue with Google (PKCE) and a Google error coming back.
{
  const { context, page, log } = await newPage();
  await page.goto(url + "/");
  await page.waitForSelector("#accountBtn:not([hidden])");
  await page.click("#accountBtn");
  await Promise.all([page.waitForURL(/code=GOOGLE-CODE/), page.click("#googleBtn")]);
  const auth = log.calls.find((c) => c.includes("/auth/v1/authorize"));
  ok(/provider=google/.test(auth) && /code_challenge=/.test(auth) && /redirect_to=/.test(auth), "Google: goes to Supabase authorize with provider=google and PKCE");
  await page.waitForFunction(() => document.querySelector("#accountBtn").textContent === "Account", null, { timeout: 10000 });
  ok(log.calls.some((c) => c.includes("grant_type=pkce")), "Google: code exchanged for a session");
  await page.waitForFunction(() => !location.search.includes("code="));
  ok(true, "Google: the code is removed from the address bar");
  await page.click("#accountBtn");
  ok((await page.textContent("#authWho")) === "gio@example.com" && await page.isHidden("#authBadge"), "Google user signed in, no Admin label for role user");
  await context.close();

  const p2 = await newPage();
  await p2.page.goto(url + "/?error=access_denied&error_description=The+user+denied");
  await p2.page.waitForFunction(() => document.querySelector("#authDialog").open);
  ok((await p2.page.textContent("#authMsg")).includes("Google sign-in didn't finish"), "Google error: plain message");
  ok(!p2.page.url().includes("error"), "Google error: address bar tidied");
  await p2.context.close();
}

// 5. Phone layout: the sheet fits and the trip form still works signed out.
{
  const { context, page } = await newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + "/");
  await page.waitForSelector("#accountBtn:not([hidden])");
  const b = await page.locator("#accountBtn").boundingBox();
  ok(b.height >= 44 && b.x + b.width <= 390, "phone: Sign in button is a 44pt target inside the screen");
  await page.click("#accountBtn");
  const s = await page.locator("#authDialog").boundingBox();
  ok(s.x >= 0 && s.x + s.width <= 390, "phone: sheet fits the screen width");
  await page.waitForTimeout(400); // let the open animation finish
  await page.screenshot({ path: "/tmp/qa-sign-in-phone.png" });
  await page.mouse.click(s.x + 6, s.y + s.height - 6); // blank padding inside the sheet
  ok(await page.evaluate(() => document.querySelector("#authDialog").open), "tapping blank space inside the sheet keeps it open");
  await page.mouse.click(195, 830); // backdrop below the sheet
  ok(!(await page.evaluate(() => document.querySelector("#authDialog").open)), "tapping outside the sheet closes it");
  await page.click("#accountBtn");
  await page.keyboard.press("Escape");
  ok(!(await page.evaluate(() => document.querySelector("#authDialog").open)), "Escape closes the sheet");
  await context.close();
}

await browser.close(); server.close(); done();
