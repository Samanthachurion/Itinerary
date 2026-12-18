// Italy Itinerary: share a copy of the trip as a link. No server.
// The whole trip travels after "#" in the link, which browsers never send to the website.
//   #trip=v1.z.<data>   z = deflate-raw compressed, j = plain; data = base64url of UTF-8 JSON
// Everything read from a link is untrusted: decode() checks, trims and caps it before app.js sees it,
// and app.js still shows it only through esc() or textContent.
// Nothing here touches the page or localStorage; app.js calls ShareTrip and then Store.
// Design: docs/design/share-trip-architecture.md

const ShareTrip = (() => {
  const VERSION = 1;
  const PREFIX = "#trip=";
  const MAX_STOPS = 200;
  const MAX_FRAGMENT = 100000;  // characters after "#trip=" we're willing to read
  const MAX_JSON = 512 * 1024;  // bytes after decompression, so a tiny link can't expand into a huge one
  const TOO_LONG = 8000;        // whole links longer than this get the "long link" notice
  const CAP = { name: 200, note: 1000, formatted: 300, city: 100 };
  const BOUNDS = { latMin: 35, latMax: 48, lngMin: 6, lngMax: 19 }; // Italy with a margin
  const SAME_PLACE_M = 100;     // same name within this distance = already in the trip

  // Read the link as soon as this script runs, before app.js or auth.js can change the address.
  let captured = typeof location !== "undefined" && isShareHash(location.hash) ? location.hash : null;

  function isShareHash(hash) { return typeof hash === "string" && hash.startsWith(PREFIX); }

  // ---------- Checking values ----------
  // Control characters, invisible marks and direction overrides (used to disguise text) become spaces.
  const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

  function text(v, max) {
    if (typeof v !== "string") return "";
    const s = v.normalize("NFC").replace(HIDDEN, " ").replace(/\s+/g, " ").trim();
    const chars = Array.from(s);                 // count characters, never split an emoji or accent
    return chars.length > max ? chars.slice(0, max).join("").trim() : s;
  }

  const coord = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : NaN);

  // One stop as it travels: [name, note, formatted, city, lat, lng]. Returns null if it can't be used.
  function cleanRow(r) {
    if (!Array.isArray(r)) return null;
    const name = text(r[0], CAP.name), lat = coord(r[4]), lng = coord(r[5]);
    if (!name) return null;
    if (!(lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax)) return null;
    return [name, text(r[1], CAP.note), text(r[2], CAP.formatted), text(r[3], CAP.city) || "Other", lat, lng];
  }

  // ---------- Bytes and text ----------
  function toB64url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromB64url(s) {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }

  // Hands the bytes over 1 KB at a time, only when the stream asks for more. A whole chunk is inflated at once,
  // so small slices keep a decompression bomb from expanding far past `max` (1 KB inflates to about 1 MB at most).
  function slices(bytes, size = 1024) {
    let at = 0;
    return new ReadableStream({
      pull(c) { if (at >= bytes.length) return c.close(); const end = at + size; c.enqueue(bytes.subarray(at, end)); at = end; },
    }, { highWaterMark: 0 });
  }

  // Runs bytes through a (De)CompressionStream; stops reading once the output passes `max` bytes.
  async function pipe(bytes, stream, max = Infinity) {
    const reader = slices(bytes).pipeThrough(stream).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { reader.cancel().catch(() => {}); throw new Error("too big"); }
      parts.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  const canZip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

  // ---------- Making a link ----------
  // stops: the trip as Store keeps it. Returns { ok, fragment, count, skipped } or { ok: false, error }.
  // error: "empty" (nothing shareable), "tooMany" (over MAX_STOPS), "failed".
  async function encode(stops) {
    try {
      const list = (Array.isArray(stops) ? stops : []).filter((s) => s && typeof s === "object");
      const rows = [...list].sort((a, b) => (+a.added || 0) - (+b.added || 0))   // the order organize() starts from
        .map((s) => cleanRow([s.name, s.note, s.formatted, s.city, s.lat, s.lng])).filter(Boolean);
      if (!rows.length) return { ok: false, error: "empty" };
      if (rows.length > MAX_STOPS) return { ok: false, error: "tooMany" };

      const firstAdded = Math.min(...list.map((s) => +s.added).filter((n) => n > 0));
      const data = { s: rows };
      if (Number.isFinite(firstAdded)) data.a = Math.floor(firstAdded / 864e5); // day the oldest stop was added
      const bytes = new TextEncoder().encode(JSON.stringify(data));

      let body = "j." + toB64url(bytes);
      if (canZip()) {
        try {
          const zipped = "z." + toB64url(await pipe(bytes, new CompressionStream("deflate-raw")));
          if (zipped.length < body.length) body = zipped;
        } catch { /* keep the plain version */ }
      }
      return { ok: true, fragment: `${PREFIX}v${VERSION}.${body}`, count: rows.length, skipped: list.length - rows.length };
    } catch {
      return { ok: false, error: "failed" };
    }
  }

  // The full link to send: this page's address with the fragment in place of any old one. The query is dropped,
  // so nothing else in the sender's address bar (sign-in codes or errors, tracking tags) goes along with the trip.
  function link(fragment, base = location.origin + location.pathname) { return base.split(/[?#]/)[0] + fragment; }

  const isLong = (url) => String(url).length > TOO_LONG;

  // ---------- Opening a link ----------
  // Returns { ok: true, stops, cities, skipped, firstDay } or { ok: false, error, stops: [] }.
  // error: "broken" (cut off or damaged), "newer" (made by a newer app), "empty" (no stops),
  //        "tooMany", "tooLong", "unsupported" (this browser can't decompress).
  async function decode(fragment) {
    const fail = (error) => ({ ok: false, error, stops: [] });
    if (typeof fragment !== "string") return fail("broken");
    const body = fragment.replace(/^#?trip=/, "");
    if (body.length > MAX_FRAGMENT) return fail("tooLong");

    const version = /^v(\d{1,6})\./.exec(body);
    if (version && +version[1] > VERSION) return fail("newer");
    const m = /^v1\.([a-z])\.([A-Za-z0-9_-]+)$/.exec(body);
    if (!m) return fail("broken");
    if (m[1] !== "z" && m[1] !== "j") return fail("newer");   // a way of packing this app doesn't know yet
    if (m[1] === "z" && !canZip()) return fail("unsupported");

    let data;
    try {
      let bytes = fromB64url(m[2]);
      bytes = m[1] === "z" ? await pipe(bytes, new DecompressionStream("deflate-raw"), MAX_JSON) : bytes;
      if (bytes.length > MAX_JSON) return fail("broken");
      data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      return fail("broken");
    }
    if (!data || typeof data !== "object" || !Array.isArray(data.s)) return fail("broken");
    if (!data.s.length) return fail("empty");
    if (data.s.length > MAX_STOPS) return fail("tooMany");

    const rows = data.s.map(cleanRow).filter(Boolean);
    if (!rows.length) return fail("broken");
    const now = Date.now();
    const stops = rows.map(([name, note, formatted, city, lat, lng], i) => ({
      id: newId(now, i), name, note, address: formatted, formatted, city, lat, lng, added: now + i,
    }));
    const firstDay = Number.isInteger(data.a) && data.a > 0 ? data.a : null;
    return { ok: true, stops, cities: [...new Set(stops.map((s) => s.city))], skipped: data.s.length - rows.length, firstDay };
  }

  // Same id shape as app.js; ids never come from the link.
  const newId = (now, i) => now.toString(36) + Math.random().toString(36).slice(2, 6) + i.toString(36);

  // ---------- Adding to a trip ----------
  // Name with case, accents, punctuation and spacing ignored: "Basílica di S. Marco" = "basilica di s marco".
  const nameKey = (n) => String(n ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  function metres(a, b) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function samePlace(a, b) {
    return nameKey(a.name) === nameKey(b.name) && Number.isFinite(+a.lat) && Number.isFinite(+a.lng) &&
      metres({ lat: +a.lat, lng: +a.lng }, b) <= SAME_PLACE_M;
  }

  // "Add to my trip": keeps every existing stop, adds the incoming ones that aren't already there
  // (also skips repeats inside the link). Added stops come after the existing ones, in the link's order.
  // Returns { stops, added, skipped }. "Replace my trip" is just decode()'s stops.
  function merge(existing, incoming) {
    const out = (Array.isArray(existing) ? existing : []).slice();
    const ids = new Set(out.map((s) => s?.id));
    const base = out.reduce((m, s) => Math.max(m, (+s?.added || 0) + 1), Date.now());
    let added = 0, skipped = 0;
    for (const s of Array.isArray(incoming) ? incoming : []) {
      if (out.some((o) => o && samePlace(o, s))) { skipped++; continue; }
      let id = s.id;
      while (ids.has(id)) id = newId(Date.now(), added);
      ids.add(id);
      out.push({ ...s, id, added: base + added });
      added++;
    }
    return { stops: out, added, skipped };
  }

  // ---------- The address bar ----------
  // The shared fragment seen when the page loaded (or the current one, after a hashchange); null if none.
  function pending() { return captured ?? (isShareHash(location.hash) ? location.hash : null); }

  // Removes the trip from the address without a new history entry, so Back and reload don't reopen it.
  function clear() {
    captured = null;
    if (isShareHash(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
  }

  return { VERSION, MAX_STOPS, TOO_LONG, encode, decode, merge, link, isLong, pending, clear, isShareHash };
})();
window.ShareTrip = ShareTrip;
