// Shows the safe pattern for saved stops: try/catch around storage, validate what comes back,
// and keep working (in memory) when storage is unavailable or full. Mirrors app.js load()/save().
import { ok, done } from "../../_tools/app.mjs";

class FakeStorage { // behaves like localStorage, with switches to simulate failures
  constructor() { this.m = new Map(); this.full = false; this.blocked = false; }
  getItem(k) { if (this.blocked) throw new DOMException("denied", "SecurityError"); return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.blocked) throw new DOMException("denied", "SecurityError"); if (this.full) throw new DOMException("full", "QuotaExceededError"); this.m.set(k, String(v)); }
}
const KEY = "italy-itinerary-stops";
const isStop = (s) => s && typeof s.name === "string" && Number.isFinite(s.lat) && Number.isFinite(s.lng) && typeof s.city === "string";

function load(storage) {
  try {
    const data = JSON.parse(storage.getItem(KEY));
    return Array.isArray(data) ? data.filter(isStop) : [];   // drop anything malformed
  } catch { return []; }
}
function save(storage, stops) {
  try { storage.setItem(KEY, JSON.stringify(stops)); return true; } catch { return false; } // caller can warn the user
}

const s = new FakeStorage();
const trevi = { id: "a", name: "Trevi Fountain", city: "Roma", lat: 41.9009, lng: 12.4833, added: 1 };
ok(save(s, [trevi]) && load(s).length === 1, "saves and loads a stop");
s.m.set(KEY, "{not json"); ok(load(s).length === 0, "corrupt JSON loads as an empty trip instead of crashing");
s.m.set(KEY, JSON.stringify([trevi, { name: "<b>bad</b>" }, null])); ok(load(s).length === 1, "malformed entries are skipped");
s.full = true; ok(save(s, [trevi]) === false, "a full storage is reported, not thrown");
s.blocked = true; ok(load(s).length === 0 && save(s, []) === false, "blocked storage (private mode) still lets the app run");
done();
