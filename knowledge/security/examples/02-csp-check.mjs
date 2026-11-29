// Serves the real app with the CSP from 02-_headers and checks: the app works (search, add, stubbed Google
// map) with no CSP violations, and an injected inline script IS blocked.
import { readFileSync } from "node:fs";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const text = readFileSync(new URL("./02-_headers", import.meta.url), "utf8");
const headers = Object.fromEntries(text.split("\n").filter((l) => /^\s+\S+: /.test(l)).map((l) => { const i = l.indexOf(": "); return [l.slice(0, i).trim(), l.slice(i + 2).trim()]; }));
ok(headers["Content-Security-Policy"]?.includes("frame-ancestors 'none'"), "parsed the CSP from the _headers file");
const { server, url } = await serve({ headers });
const browser = await playwright().chromium.launch();
const page = await browser.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  window.__violations = [];
  document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + e.blockedURI));
  localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY");
});
await page.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: `
  class X { addListener(){} setMap(){} setCenter(){} setZoom(){} getZoom(){return 5} fitBounds(){} panTo(){} setContent(){} open(){} extend(){} getCenter(){} getPosition(){} }
  window.google = { maps: { Map: X, Marker: X, Polyline: X, InfoWindow: X, LatLngBounds: X, SymbolPath: { CIRCLE: 0 },
    importLibrary: async () => { throw new Error("off") },
    Geocoder: class { geocode(req, cb) { cb([{ types: [], formatted_address: "Piazza di Trevi, 00187 Roma RM, Italy",
      address_components: [{ types: ["locality"], long_name: "Roma" }], geometry: { location: { lat: () => 41.9009, lng: () => 12.4833 } } }], "OK"); } } } };
  initMap();` }));
await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
await page.goto(url + "/");
await page.waitForFunction(() => document.querySelector("#mapNote").hidden);
await page.fill("#name", "<img src=x onerror=alert(1)>"); await page.press("#name", "Escape");
await page.fill("#address", "trevi"); await page.click("#addBtn");
await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Added"));
ok((await page.textContent(".stopName")) === "<img src=x onerror=alert(1)>", "a hostile stop name shows as text");
ok((await page.$$("img[src='x']")).length === 0, "no <img> was injected");
ok((await page.evaluate(() => window.__violations)).length === 0, "the app runs with no CSP violations");
await page.evaluate(() => { const s = document.createElement("script"); s.textContent = "window.__pwned = 1"; document.body.append(s); });
ok((await page.evaluate(() => window.__pwned)) === undefined, "an injected inline script is blocked by the CSP");
ok(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close(); server.close(); done();
