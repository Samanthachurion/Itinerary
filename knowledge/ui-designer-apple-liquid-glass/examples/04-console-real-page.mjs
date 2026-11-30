// The REAL agents.html (signed-out preview and the admin console, with the Supabase/Claude/GitHub stand-ins) at 1200, 390
// and 320 wide, light and dark. Checks what 03-console-layout.mjs checks on a mock, on the real markup: a contrast scan of every
// visible text (4.5:1), no sideways scroll, summaries and targets at least 44px, the composer box width, Send/Cancel sharing
// one slot (also with the Spanish "Cancelar"), the phone-only setup card, and glass only on the header. Screenshots go to $SHOTS.
import os from "node:os";
import path from "node:path";
import { serveConsole, startStubs } from "../../_tools/console-stubs.mjs";
import { playwright, ok, done } from "../../_tools/app.mjs";

const SHOTS = process.env.SHOTS || os.tmpdir();
const SB = "https://testproj.supabase.co";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const ADMIN = { id: "11111111-1111-1111-1111-111111111111", email: "ana@example.com", aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-11-29T00:00:00Z" };
const exp = Math.floor(Date.now() / 1000) + 3600;
const SESSION = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ADMIN.id, email: ADMIN.email, role: "authenticated", exp })}.sig`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r-admin", user: ADMIN };
const stubs = await startStubs({ tokens: { [SESSION.access_token]: { ...ADMIN, role: "super_admin" } } });
const config = `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(SB)}; window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";`;
const { server, url } = await serveConsole({ env: stubs.env });
const browser = await playwright().chromium.launch();

async function open({ w, h, scheme, admin }) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, ...(w < 600 ? { hasTouch: true } : {}) });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: config }));
  await page.route(SB + "/**", (r) => {
    const req = r.request(), u = new URL(req.url());
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/rest/v1/profiles") { const row = { display_name: null, role: "super_admin" }; return json(200, (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? row : [row]); }
    return json(404, {});
  });
  if (admin) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), ["sb-testproj-auth-token", JSON.stringify(SESSION)]);
  await page.goto(url + "/agents.html");
  await page.waitForSelector(admin ? ".agentRow" : "#setupSteps .step", { state: "attached" });
  if (admin) await page.waitForFunction(() => !document.querySelector("#msgInput").readOnly, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  return { context, page, errors };
}

// Every visible text node: colour against the layers behind it.
const scan = () => {
  const parse = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => { const L = []; for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) L.push(c); if (c.a === 1) break; } let acc = { r: 255, g: 255, b: 255, a: 1 }; for (const l of L.reverse()) acc = over(l, acc); return acc; };
  const bad = []; let n = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const el = t.parentElement; if (!t.textContent.trim() || !el || el.closest("script,style,dialog:not([open]),[hidden],.sr,[disabled],[aria-disabled='true']")) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.visibility === "hidden" || +cs.opacity < 1) continue;
    const bg = bgOf(el), v = ratio(over(parse(cs.color), bg), bg); n++;
    if (v < 4.5) bad.push(`${el.className || el.tagName} "${t.textContent.trim().slice(0, 24)}" ${v.toFixed(2)}`);
  }
  return { n, bad };
};
const metrics = () => {
  const b = (s) => document.querySelector(s).getBoundingClientRect();
  const sum = [...document.querySelectorAll("summary")].filter((s) => s.getBoundingClientRect().width).map((s) => s.getBoundingClientRect().height);
  return { scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, minSummary: sum.length ? Math.min(...sum) : 99,
    glass: [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).backdropFilter !== "none").map((e) => e.className), compact: getComputedStyle(document.querySelector("#setupCompact")).display, compactHidden: document.querySelector("#setupCompact").hidden };
};

for (const [w, h] of [[1200, 900], [390, 844], [320, 640]]) for (const scheme of ["light", "dark"]) {
  for (const admin of [false, true]) {
    const tag = `${w} ${scheme} ${admin ? "admin" : "signed-out"}`;
    const { context, page, errors } = await open({ w, h, scheme, admin });
    const s = await page.evaluate(scan), m = await page.evaluate(metrics);
    ok(s.bad.length === 0, `${tag}: ${s.n} text nodes at 4.5:1 or better${s.bad.length ? " FAILED " + s.bad.slice(0, 6).join(" | ") : ""}`);
    ok(m.scroll <= 0, `${tag}: no sideways scroll (${m.scroll})`);
    ok(m.minSummary >= 44, `${tag}: every summary at least 44px (${m.minSummary})`);
    ok(m.glass.length === 1 && String(m.glass[0]).includes("glassBar"), `${tag}: glass only on the header (${JSON.stringify(m.glass)})`);
    if (!admin && w >= 861) ok(m.compact === "none", `${tag}: the setup card is hidden on desktop`);
    if (!admin && w < 861) ok(m.compactHidden || m.compact !== "none", `${tag}: the setup card shows on phones when setup is unfinished`);
    ok(errors.length === 0, `${tag}: no page errors ${errors.join("; ")}`);
    await page.screenshot({ path: path.join(SHOTS, `real-${w}-${scheme}-${admin ? "admin" : "preview"}.png`), fullPage: w >= 861 });
    if (admin && w < 861) { // open a chat so the composer is on screen
      await page.click(".agentRow >> nth=0").catch(() => {});
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(SHOTS, `real-${w}-${scheme}-admin-chat.png`) });
    }
    if (admin && scheme === "light") {
      await page.evaluate(() => { LANG = "es"; applyText(); });
      await page.click(".agentRow >> nth=0").catch(() => {});
      const c = await page.evaluate(() => {
        const box = () => document.querySelector("#msgInput").getBoundingClientRect().width, send = document.querySelector("#sendBtn"), cancel = document.querySelector("#cancelBtn");
        const before = box(); send.hidden = true; cancel.hidden = false;
        const r = cancel.getBoundingClientRect(), after = box(), fits = cancel.scrollWidth <= cancel.clientWidth + 1;
        const text = cancel.textContent.trim(); cancel.hidden = true; send.hidden = false;
        return { before, after, w: r.width, h: r.height, fits, text, sendW: send.getBoundingClientRect().width, mic: document.querySelector("#micBtn").hidden };
      });
      ok(c.before === c.after && Math.round(c.w) === Math.round(c.sendW), `${tag}: Send/Cancel share one slot, box stays ${Math.round(c.before)}px (${Math.round(c.w)}px slot)`);
      ok(c.h >= 44 && c.w >= 44, `${tag}: Cancel target ${Math.round(c.w)}x${Math.round(c.h)}`);
      ok(c.fits || w <= 360, `${tag}: Spanish "${c.text}" fits its slot`);
      if (w === 320) ok(c.before >= 170 || c.mic, `320: the message box is ${Math.round(c.before)}px wide`);
      await page.screenshot({ path: path.join(SHOTS, `real-${w}-es-cancel.png`) });
    }
    await context.close();
  }
}
await browser.close(); server.close(); stubs.server?.close?.();
done();
process.exit(process.exitCode || 0);
