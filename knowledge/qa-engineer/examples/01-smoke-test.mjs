// Release smoke test (no Google key): add stops by typing addresses, check grouping by city,
// nearest-next order, summary, remove, reload. Photon and Nominatim are stubbed.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const places = { colosseo: ["Roma", 41.8902, 12.4922], trevi: ["Roma", 41.9009, 12.4833], pantheon: ["Roma", 41.8986, 12.4769], duomo: ["Firenze", 43.7731, 11.256] };
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const page = await browser.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
await page.route("**nominatim**", (r) => { const q = decodeURIComponent(r.request().url()).toLowerCase(); const k = Object.keys(places).find((x) => q.includes(x));
  const [c, lat, lon] = places[k]; r.fulfill({ json: [{ display_name: `${k}, ${c}`, lat, lon, address: { city: c } }] }); });
await page.goto(url + "/");
async function add(name, address) {
  await page.fill("#name", name); await page.press("#name", "Escape"); await page.fill("#address", address); await page.click("#addBtn");
  await page.waitForFunction((n) => document.querySelector("#msg").textContent.includes(`Added "${n}"`), name);
}
for (const [n, a] of [["Colosseum", "colosseo"], ["Duomo", "duomo"], ["Trevi", "trevi"], ["Pantheon", "pantheon"]]) await add(n, a);
const groups = await page.$$eval("#groups .group", (gs) => gs.map((g) => g.querySelector(".cityName").textContent + ": " + [...g.querySelectorAll(".stopName")].map((s) => s.textContent).join(", ")));
ok(groups.join(" | ") === "Roma: Colosseum, Trevi, Pantheon | Firenze: Duomo", "grouped by city, nearest-next inside Roma: " + groups.join(" | "));
ok((await page.textContent("#summary")) === "4 stops in 2 cities", "summary line");
ok(await page.isVisible("#mapNote"), "no key: the map note explains how to add one");
await page.click(".del[data-del]"); ok((await page.textContent("#summary")) === "3 stops in 2 cities", "remove a stop");
await page.reload(); ok((await page.textContent("#summary")) === "3 stops in 2 cities", "stops survive a reload");
ok(errors.length === 0, "no page errors " + errors.join("; "));
await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: "/tmp/qa-smoke-phone.png", fullPage: true });
await browser.close(); server.close(); done();
