// A hostile "Share trip" link, opened in the real page (index.html + share.js + app.js) in headless Chromium.
// Proves: HTML in names, notes, addresses and cities stays text; ids come from this browser, never the link;
// a city called "constructor" or "__proto__" doesn't break the page (organize() once crashed on it, on every load);
// "__proto__" keys in the JSON pollute nothing; direction-override characters are removed;
// and a decompression bomb is refused as a broken link.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const page = await browser.newPage();
await Promise.all(["**googleapis**", "**photon.komoot.io**", "**nominatim**"].map((p) => page.route(p, (r) => r.abort())));
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("dialog", (d) => { errors.push("dialog: " + d.message()); d.dismiss(); });

const b64 = (s) => Buffer.from(s).toString("base64url");
const rows = [
  ["<img src=x onerror=alert(1)>‮gnp.exe", "<script>alert(2)</script>", "\"><svg onload=alert(3)>", "constructor", 41.9, 12.5],
  ["Second", "", "", "__proto__", 41.8, 12.4],
  ["Third", "", "", "toString", 43.77, 11.25],
];
const json = `{"s":${JSON.stringify(rows)},"a":1,"__proto__":{"polluted":1},"id":"x\\" onmouseover=alert(4)"}`;
await page.goto(url + "/");
await page.evaluate(() => localStorage.clear());
await page.goto(url + "/#trip=v1.j." + b64(json));
await page.waitForFunction(() => location.hash === "");

const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("italy-itinerary-stops") || "[]"));
ok(saved.length === 3, "the three stops open into an empty trip");
ok(saved.every((s) => /^[a-z0-9]+$/.test(s.id)), "ids are made here (letters and digits only)");
ok(!saved[0].name.includes("‮"), "the direction override is removed from the name");
ok(await page.evaluate(() => document.querySelectorAll("#groups img, #groups script, #groups svg").length === 0), "no HTML from the link became elements");
ok((await page.textContent("#groups")).includes("<script>alert(2)</script>"), "the note is shown as text");
ok(await page.evaluate(() => ({}).polluted === undefined && Object.prototype.polluted === undefined), "nothing is added to Object.prototype");
ok((await page.$$("#groups .group")).length === 3, "cities named constructor, __proto__ and toString each get a group");

errors.length = 0;
await page.reload();
await page.waitForSelector("#groups .group");
ok(errors.length === 0, "the saved trip still loads after a reload", errors.join("; "));

// About 70 MB of zeros packs into a link under the 100,000-character limit; it must stop at 512 KB.
const bomb = await page.evaluate(async () => {
  const zeros = new Uint8Array(70 * 1024 * 1024);
  const packed = new Uint8Array(await new Response(new Blob([zeros]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let bin = "";
  for (let i = 0; i < packed.length; i += 0x8000) bin += String.fromCharCode.apply(null, packed.subarray(i, i + 0x8000));
  const fragment = "#trip=v1.z." + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { length: fragment.length, error: (await ShareTrip.decode(fragment)).error };
});
ok(bomb.length < 100000 && bomb.error === "broken", "a decompression bomb is refused as a broken link", JSON.stringify(bomb));
ok(errors.length === 0, "no page errors or alerts", errors.join("; "));

await browser.close();
server.close();
done();
