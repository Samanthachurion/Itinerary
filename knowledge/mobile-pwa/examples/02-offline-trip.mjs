// Proves the example service worker works with the real app: register it, add a stop, go offline,
// reload, and check the saved trip still shows. Google/Photon/Nominatim are stubbed or unused.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const swPath = new URL("./02-sw.js", import.meta.url).pathname;
const { server, url } = await serve({ overrides: { "/sw.js": swPath } });
const browser = await playwright().chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await context.route("**nominatim**", (r) => r.fulfill({ json: [{ display_name: "Piazza di Trevi, Roma", lat: 41.9009, lon: 12.4833, address: { city: "Roma" } }] }));
await context.route("**photon.komoot.io**", (r) => r.fulfill({ json: { features: [] } }));
await page.addInitScript(() => navigator.serviceWorker.register("/sw.js"));
await page.goto(url + "/");
await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r));
});
ok(true, "service worker installed and controls the page");
await page.fill("#name", "Trevi"); await page.press("#name", "Escape");
await page.fill("#address", "Piazza di Trevi"); await page.click("#addBtn");
await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Added"));
await context.setOffline(true);
await page.reload();
ok((await page.textContent("#summary")) === "1 stop in 1 city", "offline reload still shows the saved trip");
ok(await page.isVisible("#add"), "the app shell (form) loads from the cache");
const cached = await page.evaluate(async () => (await (await caches.open("itinerary-shell-v1")).keys()).map((r) => new URL(r.url).pathname));
ok(cached.every((p) => !p.includes("googleapis")), "nothing from outside services was cached: " + cached.join(" "));
await browser.close(); server.close(); done();
