// Verifies the contrast claims written in 02-color-tokens.css with the WCAG formula,
// so tokens can't drift below AA (4.5:1 for normal text) unnoticed.
import { readFileSync } from "node:fs";
import { ok, done } from "../../_tools/app.mjs";
const css = readFileSync(new URL("./02-color-tokens.css", import.meta.url), "utf8");
const [lightBlock, darkBlock] = css.split("@media (prefers-color-scheme: dark)");
const tokens = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const L = tokens(lightBlock), D = { ...L, ...tokens(darkBlock) };
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [name, t] of [["light", L], ["dark", D]]) {
  for (const fg of ["text", "muted", "accent", "danger"]) {
    const r = ratio(t[fg], t.card);
    ok(r >= 4.5, `${name}: --${fg} on --card is ${r.toFixed(2)}:1 (needs 4.5)`);
  }
}
// The shipped tokens in style.css: filled buttons (white text) and green/red text on every surface.
const live = readFileSync(new URL("../../../style.css", import.meta.url), "utf8");
const [lLive, dLive] = live.split("@media (prefers-color-scheme: dark)");
const LL = tokens(lLive), DD = { ...LL, ...tokens(dLive) };
for (const [name, t] of [["light", LL], ["dark", DD]]) {
  const r0 = ratio("#ffffff", t["green-btn"]);
  ok(r0 >= 4.5, `style.css ${name}: white on --green-btn is ${r0.toFixed(2)}:1 (needs 4.5)`);
  for (const fg of ["green-text", "red-text"]) for (const bg of ["card", "bg", "soft"]) {
    const r = ratio(t[fg], t[bg]);
    ok(r >= 4.5, `style.css ${name}: --${fg} on --${bg} is ${r.toFixed(2)}:1 (needs 4.5)`);
  }
}
done();
