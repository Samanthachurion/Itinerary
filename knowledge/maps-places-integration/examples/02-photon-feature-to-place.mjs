// Runs the real suggestPhoton() from app.js against a recorded-style Photon response (no network):
// checks the request URL (bbox around Italy) and how features become suggestions and stops.
import { grab, ok, done } from "../../_tools/app.mjs";
const src = grab("async function suggestPhoton", "async function findSuggestions");
let requested = "";
const fakeFetch = async (url) => { requested = url; return { json: async () => ({ features: [
  { geometry: { coordinates: [12.4833, 41.9009] }, properties: { countrycode: "IT", name: "Fontana di Trevi", street: "Piazza di Trevi", city: "Roma", postcode: "00187", type: "house", osm_key: "tourism", osm_value: "attraction" } },
  { geometry: { coordinates: [2.29, 48.85] }, properties: { countrycode: "FR", name: "Fontaine", city: "Paris", type: "house" } },
  { geometry: { coordinates: [12.21, 46.14] }, properties: { countrycode: "IT", name: "Belluno", type: "city", state: "Veneto" } },
] }) }; };
const suggestPhoton = new Function("fetch", src + "; return suggestPhoton;")(fakeFetch);

const list = await suggestPhoton("trevi");
ok(requested.startsWith("https://photon.komoot.io/api/?") && requested.includes("bbox=6.6,35.4,18.6,47.1") && requested.endsWith("q=trevi"), "queries Photon with the Italy bounding box");
ok(list.length === 2, "drops the result outside Italy (countrycode FR)");
const trevi = await list[0].resolve();
ok(trevi.city === "Roma" && trevi.lat === 41.9009 && trevi.lng === 12.4833, "GeoJSON [lon, lat] becomes { lat, lng } correctly");
ok(trevi.formatted === "Fontana di Trevi, Piazza di Trevi, 00187 Roma", "builds a readable address");
ok((await list[1].resolve()).city === "Belluno", "a town result uses its own name as the city");
done();
