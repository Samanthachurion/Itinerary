// Renders the glass style over a busy background in Chromium and checks: blur is applied, dark mode swaps
// colors, and "more contrast" falls back to a solid surface. Saves screenshots for review.
import { readFileSync } from "node:fs";
import { playwright, ok, done } from "../../_tools/app.mjs";
const css = readFileSync(new URL("./01-glass.css", import.meta.url), "utf8");
const html = `<!doctype html><style>${css}
 body{margin:0;height:300px;background:repeating-linear-gradient(45deg,#009246 0 20px,#fff 20px 40px,#ce2b37 40px 60px);font:17px system-ui}
 .glass{position:absolute;top:60px;left:40px;padding:16px 20px;width:260px}</style>
 <div class="glass"><strong>Add a stop</strong><br>Trevi Fountain · Roma</div>`;
const browser = await playwright().chromium.launch();
async function look(opts) {
  const page = await browser.newPage(opts); await page.setContent(html);
  const s = await page.$eval(".glass", (el) => { const c = getComputedStyle(el); return { bf: c.backdropFilter, bg: c.backgroundColor, color: c.color }; });
  await page.screenshot({ path: `/tmp/glass-${opts.colorScheme || "light"}${opts.contrast ? "-contrast" : ""}.png` });
  await page.close(); return s;
}
const light = await look({ colorScheme: "light" });
ok(light.bf.includes("blur(20px)"), "light: backdrop blur applied (" + light.bf + ")");
ok(/rgba\(255, 255, 255, 0\.62\)/.test(light.bg), "light: translucent white surface");
const dark = await look({ colorScheme: "dark" });
ok(/rgba\(32, 34, 38, 0\.58\)/.test(dark.bg) && dark.color === "rgb(236, 234, 230)", "dark: dark glass with light text");
const strong = await look({ colorScheme: "light", contrast: "more" });
ok(strong.bf === "none" && strong.bg === "rgb(255, 255, 255)", "more contrast: solid surface, no blur");
await browser.close(); done();
