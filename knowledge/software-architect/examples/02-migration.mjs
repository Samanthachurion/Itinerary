// A safe migration: read the old shape, convert, write the new key, and only then remove the old key.
// Example case: stops saved by the reverted "My trips" feature under "italy-itinerary-trips"
// are merged back into "italy-itinerary-stops" without duplicates or data loss.
import { ok, done } from "../../_tools/app.mjs";

function migrate(storage) {
  const OLD = "italy-itinerary-trips", NEW = "italy-itinerary-stops";
  let trips;
  try { trips = JSON.parse(storage.getItem(OLD)); } catch { return "old data unreadable; left untouched"; }
  if (!Array.isArray(trips)) return "nothing to migrate";
  let stops = [];
  try { stops = JSON.parse(storage.getItem(NEW)) || []; } catch { return "current data unreadable; not touching anything"; }
  const seen = new Set(stops.map((s) => `${s.name}|${s.lat}|${s.lng}`));
  for (const t of trips) for (const s of t.stops || []) {
    const key = `${s.name}|${s.lat}|${s.lng}`;
    if (!seen.has(key)) { seen.add(key); stops.push(s); }
  }
  try { storage.setItem(NEW, JSON.stringify(stops)); } catch { return "could not write; old data kept"; }
  storage.removeItem(OLD);               // only after the new data is safely written
  return `migrated, ${stops.length} stops`;
}

const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const colosseo = { name: "Colosseum", city: "Roma", lat: 41.8902, lng: 12.4922 };
const rialto = { name: "Ponte di Rialto", city: "Venezia", lat: 45.438, lng: 12.3359 };
store.set("italy-itinerary-stops", JSON.stringify([colosseo]));
store.set("italy-itinerary-trips", JSON.stringify([{ name: "Summer", stops: [colosseo, rialto] }]));
ok(migrate(storage) === "migrated, 2 stops", "merges trip stops without duplicating the Colosseum");
ok(!store.has("italy-itinerary-trips"), "old key removed after a successful write");
ok(migrate(storage) === "nothing to migrate", "running again is harmless");
store.set("italy-itinerary-trips", "{broken"); ok(migrate(storage).includes("left untouched") && store.has("italy-itinerary-trips"), "unreadable old data is never deleted");
done();
