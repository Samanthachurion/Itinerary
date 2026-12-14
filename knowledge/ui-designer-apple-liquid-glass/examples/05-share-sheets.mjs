// Share trip styling (docs/design/share-trip.md) on a static mock that uses the real style.css: the Share trip button in the
// heading row, the share sheet, the open sheet (with the Replace confirm step). Checks, light and dark at 390 and 320 wide (and 1200):
// text contrast 4.5:1, targets at least 44px, no sideways scroll, buttons stacked full width on phones, sheet inside the viewport,
// no animation under reduced motion. Screenshots go to $SHOTS (default: the system temp folder).
import os from "node:os";
import path from "node:path";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const SHOTS = process.env.SHOTS || os.tmpdir();
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="/style.css"></head><body><main class="layout"><div class="card"><div class="row"><h2>2. Your trip</h2>
<button id="shareBtn" class="secondary" type="button" aria-haspopup="dialog">Share trip</button><button id="clear" class="link" type="button">Clear all</button></div>
<p id="summary" class="muted">34 stops in 5 cities</p></div></main>
<dialog id="shareDialog" class="sheet" aria-labelledby="st"><div class="sheetHead"><h2 id="st">Share your trip</h2><form method="dialog"><button class="link closeBtn" aria-label="Close">Close</button></form></div>
<p>34 stops in 5 cities</p><p class="muted">Your travel buddies get their own copy. Your changes and theirs stay separate.</p>
<p id="sharePrivacy">Anyone with the link can see these stops and notes.</p>
<p class="shareNotice">This trip makes a long link. Some apps may cut it off. If your buddy can't open it, send it by email or in a note.</p>
<div class="shareActions"><button type="button" class="wide">Share...</button><button type="button" class="wide secondary">Copy link</button></div>
<label>Trip link<input id="shareLink" type="text" readonly value="https://itineraryit.netlify.app/#t=eyJ2IjoxLCJzdG9wcyI6W3sibiI6IlRyZXZpIEZvdW50YWluIn1dfQeyJ2IjoxLCJzdG9wcyI6W3sibiI6IlRyZXZp"></label>
<p id="shareStatus" role="status">Link copied</p><button type="button" class="wide secondary">Done</button></dialog>
<dialog id="openDialog" class="sheet" aria-labelledby="ot"><div class="sheetHead"><h2 id="ot">A shared trip</h2></div>
<div id="openMain"><p id="openSummary">34 stops in 5 cities: Roma, Firenze, Venezia and 2 more.</p><p class="muted">You have 12 stops on this device.</p>
<p class="muted">This is your own copy. Changes you make won't change your friend's trip.</p>
<div class="shareActions"><div><button type="button" class="wide">Add to my trip</button><span class="hint">Keeps your stops and skips ones you already have.</span></div>
<div><button type="button" class="wide secondary dangerBtn" id="rep">Replace my trip</button><span class="hint">Removes your current stops.</span></div>
<button type="button" class="wide secondary">Cancel</button></div></div>
<div class="confirmStep" hidden><h3>Replace your trip?</h3><p>Your 12 stops will be removed and replaced with the 34 from the shared trip. This can't be undone.</p>
<div class="shareActions"><button type="button" class="wide secondary">Cancel</button><button type="button" class="wide secondary dangerBtn">Replace</button></div></div></dialog></body></html>`;

const { server, url } = await serve({ overrides: {} });
const browser = await playwright().chromium.launch();
// Serve the mock at /mock.html through a route.
const scan = () => {
  const parse = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => { const L = []; for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) L.push(c); if (c.a === 1) break; } let acc = { r: 255, g: 255, b: 255, a: 1 }; for (const l of L.reverse()) acc = over(l, acc); return acc; };
  const bad = []; let n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) {
    const el = t.parentElement; if (!t.textContent.trim() || el.closest("script,style,dialog:not([open]),[hidden]")) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const bg = bgOf(el), v = ratio(over(parse(getComputedStyle(el).color), bg), bg); n++;
    if (v < 4.5) bad.push(`${el.className || el.tagName} "${t.textContent.trim().slice(0, 20)}" ${v.toFixed(2)}`);
  }
  return { n, bad };
};
const targets = (root) => [...document.querySelectorAll(root + " button, " + root + " input")].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { id: e.textContent.trim() || e.id, w: r.width, h: r.height }; });

for (const scheme of ["light", "dark"]) for (const w of [1200, 390, 320]) {
  const tag = `${w} ${scheme}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 1200 ? 800 : 700 }, colorScheme: scheme });
  const page = await ctx.newPage();
  await page.route("**/mock.html", (r) => r.fulfill({ contentType: "text/html", body: PAGE }));
  await page.goto(url + "/mock.html");
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, `share-${n}-${w}-${scheme}.png`) });
  // heading row
  const row = await page.evaluate(() => [...document.querySelectorAll("#shareBtn, #clear")].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, r: r.right }; }));
  ok(row.every((b) => b.h >= 44 && b.w >= 44 && b.r <= w), `${tag}: Share trip and Clear all are 44px and inside the screen`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: heading row has no sideways scroll`);
  const c0 = await page.evaluate(scan); ok(!c0.bad.length, `${tag}: row contrast ${c0.bad.join("; ")}`);
  await shot("row");
  for (const id of ["shareDialog", "openDialog", "confirm"]) {
    await page.evaluate((id) => { document.querySelectorAll("dialog").forEach((d) => d.close());
      if (id === "confirm") { document.querySelector("#openMain").hidden = true; document.querySelector(".confirmStep").hidden = false; document.querySelector("#openDialog").showModal(); }
      else { document.querySelector("#openMain").hidden = false; document.querySelector(".confirmStep").hidden = true; document.getElementById(id).showModal(); } }, id);
    await page.waitForTimeout(350);
    const sel = id === "confirm" ? "#openDialog" : "#" + id;
    const m = await page.evaluate((sel) => { const d = document.querySelector(sel).getBoundingClientRect(); return { top: d.top, bottom: d.bottom, left: d.left, right: d.right, sw: document.documentElement.scrollWidth, dsw: document.querySelector(sel).scrollWidth, dcw: document.querySelector(sel).clientWidth, anim: getComputedStyle(document.querySelector(sel)).animationName }; }, sel);
    ok(m.left >= 0 && m.right <= w && m.top >= 0 && m.bottom <= (w === 1200 ? 800 : 700), `${tag} ${id}: sheet inside the viewport`);
    ok(m.sw <= w && m.dsw <= m.dcw, `${tag} ${id}: no sideways scroll`);
    const t = await page.evaluate(targets, sel); ok(t.every((x) => x.h >= 44 || x.id === "Close"), `${tag} ${id}: targets 44px ${t.filter((x) => x.h < 44).map((x) => x.id + ":" + x.h)}`);
    if (w < 600) { const acts = await page.evaluate((s) => [...document.querySelectorAll(s + " .shareActions:not([hidden]) > button, " + s + " .shareActions:not([hidden]) > div > button")].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(), p = document.querySelector(s).getBoundingClientRect(); return [r.left, r.width, p.width]; }), sel);
      ok(acts.length && acts.every((a) => a[1] > a[2] - 40), `${tag} ${id}: action buttons full width`); }
    const c = await page.evaluate(scan); ok(!c.bad.length, `${tag} ${id}: contrast (${c.n} texts) ${c.bad.join("; ")}`);
    await shot(id);
  }
  await ctx.close();
}
// Reduced motion: nothing animates.
const rctx = await browser.newContext({ viewport: { width: 390, height: 700 }, reducedMotion: "reduce" });
const rp = await rctx.newPage(); await rp.route("**/mock.html", (r) => r.fulfill({ contentType: "text/html", body: PAGE })); await rp.goto(url + "/mock.html");
await rp.evaluate(() => document.getElementById("shareDialog").showModal());
ok(await rp.evaluate(() => getComputedStyle(document.getElementById("shareDialog")).animationName === "none"), "reduced motion: share sheet has no animation");
await browser.close(); server.close(); done();
