// How the app turns a Google Geocoder result into a city name, using the real cityFrom() from app.js.
// Results are shaped like the Geocoding docs (address_components with types).
import { grab, ok, done } from "../../_tools/app.mjs";
const cityFrom = new Function(grab("function cityFrom", "async function suggestGoogle") + "; return cityFrom;")();

function cityOf(result) { // same lookup as geocodeGoogle()
  const part = (t) => result.address_components.find((c) => c.types.includes(t))?.long_name;
  return cityFrom(part);
}
const colosseum = { address_components: [
  { long_name: "Roma", types: ["locality", "political"] },
  { long_name: "Città Metropolitana di Roma Capitale", types: ["administrative_area_level_2", "political"] },
  { long_name: "Italy", short_name: "IT", types: ["country", "political"] } ] };
const sedicoArea = { address_components: [
  { long_name: "Sedico", types: ["administrative_area_level_3", "political"] },
  { long_name: "Provincia di Belluno", types: ["administrative_area_level_2", "political"] } ] };
const onlyProvince = { address_components: [{ long_name: "Provincia di Belluno", types: ["administrative_area_level_2"] }] };

ok(cityOf(colosseum) === "Roma", "locality wins: Colosseum → Roma");
ok(cityOf(sedicoArea) === "Sedico", "no locality: falls back to administrative_area_level_3 (comune)");
ok(cityOf(onlyProvince) === "Provincia di Belluno", "then the province");
ok(cityOf({ address_components: [] }) === "Other", "nothing usable → 'Other'");
done();
