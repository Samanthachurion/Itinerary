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
    // Agent Console voice (voice.js). Only choices are saved, never any text.
    voiceOn: "italy-itinerary-voice-on",     // "1" when read-aloud is on; off by default
    voiceName: "italy-itinerary-voice-name", // name of the chosen speech voice ("" = browser default)
    micOk: "italy-itinerary-mic-ok",         // "1" once the dictation privacy sheet was accepted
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

  function loadFlag(key) {
    try { return localStorage.getItem(key) === "1"; } catch { return false; }
  }

  function saveFlag(key, on) {
    try { localStorage.setItem(key, on ? "1" : "0"); return true; } catch { return false; }
  }

  const loadVoiceOn = () => loadFlag(KEYS.voiceOn);
  const saveVoiceOn = (on) => saveFlag(KEYS.voiceOn, on);
  const loadMicOk = () => loadFlag(KEYS.micOk);
  const saveMicOk = (ok) => saveFlag(KEYS.micOk, ok);

  function loadVoiceName() {
    try { return localStorage.getItem(KEYS.voiceName) || ""; } catch { return ""; }
  }

  function saveVoiceName(name) {
    try { localStorage.setItem(KEYS.voiceName, String(name || "")); return true; } catch { return false; }
  }

  return { KEYS, loadStops, saveStops, loadGoogleKey, saveGoogleKey,
    loadVoiceOn, saveVoiceOn, loadVoiceName, saveVoiceName, loadMicOk, saveMicOk };
})();
