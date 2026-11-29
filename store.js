// Italy Itinerary: everything the app saves in this browser (localStorage).
// app.js never touches localStorage directly; it calls Store.
// The format and keys are unchanged from earlier versions, so trips saved before keep working.
// Planned later: checking each saved stop and versioned migrations (software-architect).

const Store = (() => {
  const KEYS = Object.freeze({
    stops: "italy-itinerary-stops",          // array of { id, name, note, address, formatted, city, lat, lng, added }
    googleKey: "italy-itinerary-gmaps-key",  // the Google Maps key typed into the app
    // Left behind by a reverted "My trips" feature and may still exist in some browsers.
    // Never written or deleted here, so a future migration can still read it.
    oldTrips: "italy-itinerary-trips",
  });

  // The saved stops. Unreadable or wrong-shaped data gives an empty trip instead of a crash;
  // the saved text itself is left alone (only the next save replaces it, as before).
  function loadStops() {
    try {
      const data = JSON.parse(localStorage.getItem(KEYS.stops));
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }

  // Returns false if the browser refused (storage full or blocked); the trip stays in memory.
  function saveStops(stops) {
    try { localStorage.setItem(KEYS.stops, JSON.stringify(stops)); return true; } catch { return false; }
  }

  function loadGoogleKey() {
    try { return (localStorage.getItem(KEYS.googleKey) || "").trim(); } catch { return ""; }
  }

  function saveGoogleKey(key) {
    try { localStorage.setItem(KEYS.googleKey, key); return true; } catch { return false; }
  }

  return { KEYS, loadStops, saveStops, loadGoogleKey, saveGoogleKey };
})();
