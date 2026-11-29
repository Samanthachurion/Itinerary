// List import end to end (no key): paste a copied Google Maps list, check places are added with notes,
// not-found places are listed, and importing again adds no duplicates.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const LIST = `Trevi Fountain\n4.7(532,245)\nFountain\n\n\nNote\n\n\nUffizi Galleries\n4.7(96,134)\nArt museum\nBook the 8:15 slot\n\n\nDavid\n4.8(22,909)\nSculpture\n\n\nNote\n`;
const known = { "trevi fountain": ["Roma", 41.9009, 12.4833], "uffizi galleries": ["Firenze", 43.7678, 11.2553] };
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const page = await browser.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.route("**photon.komoot.io/**", (r) => { const q = new URL(r.request().url()).searchParams.get("q").toLowerCase();
  const k = Object.keys(known).find((x) => q.startsWith(x)); if (!k) return r.fulfill({ json: { features: [] } });
  const [c, lat, lon] = known[k]; r.fulfill({ json: { features: [{ properties: { countrycode: "IT", name: k, city: c, type: "house" }, geometry: { coordinates: [lon, lat] } }] } }); });
await page.route("**nominatim**", (r) => r.fulfill({ json: [] }));
await page.goto(url + "/");
await page.click("#importBox summary");
const run = async () => { await page.fill("#importText", LIST); await page.click("#importBtn");
  await page.waitForFunction(() => /^Added/.test(document.querySelector("#importMsg").textContent) && !document.querySelector("#importBtn").disabled, null, { timeout: 30000 }); };
await run();
ok((await page.textContent("#summary")) === "2 stops in 2 cities", "2 of 3 places added");
ok((await page.$$eval("#importMissing li", (l) => l.map((x) => x.textContent))).join() === "David", "the place it couldn't find is listed");
ok(await page.$$eval(".stopNote", (l) => l.some((x) => x.textContent === "Book the 8:15 slot")), "the user's note comes along");
await run();
ok((await page.textContent("#importMsg")).includes("2 were already in your trip") && (await page.textContent("#summary")) === "2 stops in 2 cities", "re-import adds no duplicates");
ok(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close(); server.close(); done();
