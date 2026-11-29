// With a (fake) Google key: a stand-in google.maps records what the app draws. Checks numbered markers in
// trip order, one route line per city with 2+ stops, and that removing a stop removes its marker.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
const P = { colosseo: ["Roma", 41.8902, 12.4922], trevi: ["Roma", 41.9009, 12.4833], duomo: ["Firenze", 43.7731, 11.256] };
const fakeGoogle = `
window.__drawn = { markers: [], lines: [] };
class Bounds { extend(){} getCenter(){ return {}; } }
window.google = { maps: {
  Map: class { constructor(el, o){ this.z = o.zoom; } setCenter(){} setZoom(z){ this.z = z; } getZoom(){ return this.z; } fitBounds(){} panTo(){} },
  Marker: class { constructor(o){ this.o = o; this.on = true; __drawn.markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { constructor(o){ this.on = true; __drawn.lines.push(this); } setMap(m){ if (!m) this.on = false; } },
  InfoWindow: class { setContent(){} open(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => { throw new Error("Places off in this test"); },
  Geocoder: class { geocode(req, cb) { const P = ${JSON.stringify(P)}; const k = Object.keys(P).find((x) => req.address.toLowerCase().includes(x));
    if (!k) return cb([], "ZERO_RESULTS"); const [c, la, lo] = P[k];
    cb([{ types: ["point_of_interest"], formatted_address: k + ", " + c, address_components: [{ types: ["locality"], long_name: c }], geometry: { location: { lat: () => la, lng: () => lo } } }], "OK"); } },
} };
setTimeout(() => initMap(), 0);`;
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const page = await browser.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY"));
await page.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: fakeGoogle }));
await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
await page.route("**nominatim**", (r) => r.abort());   // must not be needed when Google works
await page.goto(url + "/");
await page.waitForFunction(() => window.__drawn && document.querySelector("#mapNote").hidden);
ok(true, "map loads with the key and the note hides");
for (const [n, a] of [["Colosseum", "colosseo"], ["Duomo", "duomo"], ["Trevi", "trevi"]]) {
  await page.fill("#name", n); await page.press("#name", "Escape"); await page.fill("#address", a); await page.click("#addBtn");
  await page.waitForFunction((x) => document.querySelector("#msg").textContent.includes(`Added "${x}"`), n);
}
const drawn = await page.evaluate(() => ({ m: __drawn.markers.filter((x) => x.on).map((x) => x.o.label.text + ":" + x.o.title), l: __drawn.lines.filter((x) => x.on).length }));
ok(drawn.m.join() === "1:Colosseum,2:Trevi,3:Duomo", "numbered markers in trip order: " + drawn.m.join());
ok(drawn.l === 1, "one route line (Roma has 2 stops, Firenze 1)");
await page.click(".del[data-del]");
ok((await page.evaluate(() => __drawn.markers.filter((x) => x.on).length)) === 2, "removing a stop removes its marker");
ok(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close(); server.close(); done();
