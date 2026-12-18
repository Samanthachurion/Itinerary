// Italy Itinerary
// You add a place + address. Each stop is located on the map, grouped by city,
// and put in a "nearest next stop" order so the trip flows from place to place.

// Saved data lives in store.js (Store); the words shown live in i18n.js (t).

const COLORS = ["#009246", "#ce2b37", "#1f6feb", "#b8860b", "#8a3ffc", "#0f8b8d", "#d9480f", "#c2255c"];

let stops = Store.loadStops();
let map, info, overlays = [], markerById = {};

const $ = (id) => document.getElementById(id);

// ---------- Saving ----------
function save() { return Store.saveStops(stops); }

// The key in config.js wins; otherwise the one typed into the app
function getKey() {
  return (window.GOOGLE_MAPS_API_KEY || "").trim() || Store.loadGoogleKey();
}

// ---------- Finding an address ----------
async function geocode(address) {
  if (window.google?.maps?.Geocoder) {
    try { return await geocodeGoogle(address); } catch (e) { /* fall back below */ }
  }
  return geocodeOSM(address);
}

function geocodeGoogle(address) {
  return new Promise((resolve, reject) => {
    new google.maps.Geocoder().geocode(
      { address, componentRestrictions: { country: "IT" }, region: "it" },
      (results, status) => {
        const r = results && results[0];
        if (status !== "OK" || !r || r.types.includes("country")) return reject(new Error(status));
        const part = (t) => r.address_components.find((c) => c.types.includes(t))?.long_name;
        resolve({
          formatted: r.formatted_address,
          city: part("locality") || part("postal_town") || part("administrative_area_level_3") || part("administrative_area_level_2") || "Other",
          lat: r.geometry.location.lat(),
          lng: r.geometry.location.lng(),
        });
      }
    );
  });
}

// Free OpenStreetMap lookup, used when there's no Google key (or Geocoding API is off)
async function geocodeOSM(address) {
  const url = "https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=it&q=" + encodeURIComponent(address);
  const res = await fetch(url, { headers: { "Accept-Language": "it,en" } });
  const [r] = await res.json();
  if (!r) throw new Error("not found");
  const a = r.address || {};
  return {
    formatted: r.display_name,
    city: a.city || a.town || a.village || a.municipality || a.county || "Other",
    lat: +r.lat,
    lng: +r.lon,
  };
}

// ---------- Organizing ----------
function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Start from the first item, then keep going to the closest one not visited yet
function nearestOrder(items) {
  if (items.length < 3) return items.slice();
  const left = items.slice(1), out = [items[0]];
  while (left.length) {
    const last = out[out.length - 1];
    let best = 0;
    left.forEach((p, i) => { if (km(last, p) < km(last, left[best])) best = i; });
    out.push(left.splice(best, 1)[0]);
  }
  return out;
}

// Group stops by city, order the cities, then order the stops inside each city
function organize() {
  const byCity = Object.create(null); // a city named "constructor" or "__proto__" (e.g. from a shared link) is just a name
  [...stops].sort((a, b) => a.added - b.added).forEach((s) => (byCity[s.city] ||= []).push(s));

  const groups = Object.entries(byCity).map(([city, list]) => ({
    city,
    stops: list,
    lat: list.reduce((t, s) => t + s.lat, 0) / list.length,
    lng: list.reduce((t, s) => t + s.lng, 0) / list.length,
  }));

  return nearestOrder(groups).map((g, i) => ({
    ...g,
    color: COLORS[i % COLORS.length],
    stops: nearestOrder(g.stops),
  }));
}

function directionsLink(list) {
  const ll = (s) => `${s.lat},${s.lng}`;
  if (list.length === 1) return `https://www.google.com/maps/search/?api=1&query=${ll(list[0])}`;
  const mid = list.slice(1, -1).map(ll).join("|");
  return `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${ll(list[0])}&destination=${ll(list[list.length - 1])}` +
    (mid ? `&waypoints=${encodeURIComponent(mid)}` : "");
}

// ---------- Drawing the list ----------
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtKm = (d) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);

function render() {
  const groups = organize();
  const box = $("groups");

  $("summary").textContent = stops.length ? t("tripSummary", { stops: stops.length, cities: groups.length }) : "";
  $("shareBtn").hidden = !stops.length;

  if (!stops.length) {
    box.innerHTML = `<p class="empty">${esc(t("emptyTrip"))}</p>`;
  } else {
    let n = 0;
    box.innerHTML = groups.map((g) => `
      <div class="group">
        <div class="groupHead">
          <div class="cityName"><span class="dot" style="background:${g.color}"></span>${esc(g.city)}</div>
          <a class="go" href="${directionsLink(g.stops)}" target="_blank" rel="noopener">${esc(t("openInGoogleMaps"))}</a>
        </div>
        <ol class="stops">
          ${g.stops.map((s, i) => {
            n++;
            const hop = i > 0 ? `<li class="hop">↓ ${fmtKm(km(g.stops[i - 1], s))}</li>` : "";
            return `${hop}
            <li class="stop" data-id="${esc(s.id)}">
              <span class="num" style="background:${g.color}">${n}</span>
              <div class="stopBody">
                <div class="stopName">${esc(s.name)}</div>
                <div class="stopAddr">${esc(s.formatted)}</div>
                ${s.note ? `<div class="stopNote">${esc(s.note)}</div>` : ""}
              </div>
              <button class="del" data-del="${esc(s.id)}" title="${esc(t("removeStop"))}" aria-label="${esc(t("removeStopNamed", { name: s.name }))}">×</button>
            </li>`;
          }).join("")}
        </ol>
      </div>`).join("");
  }

  drawMap(groups);
}

// ---------- Drawing the map ----------
function drawMap(groups) {
  if (!map) return;
  overlays.forEach((o) => o.setMap(null));
  overlays = [];
  markerById = {};
  if (!stops.length) { map.setCenter({ lat: 42.5, lng: 12.5 }); map.setZoom(5.5); return; }

  const bounds = new google.maps.LatLngBounds();
  let n = 0;
  groups.forEach((g) => {
    const path = [];
    g.stops.forEach((s) => {
      n++;
      const pos = { lat: s.lat, lng: s.lng };
      path.push(pos);
      bounds.extend(pos);
      const m = new google.maps.Marker({
        map, position: pos, title: s.name,
        label: { text: String(n), color: "#fff", fontWeight: "700", fontSize: "12px" },
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: g.color, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
      });
      m.addListener("click", () => openInfo(s, m));
      overlays.push(m);
      markerById[s.id] = m;
    });
    if (path.length > 1) {
      overlays.push(new google.maps.Polyline({ map, path, strokeColor: g.color, strokeOpacity: 0.8, strokeWeight: 3 }));
    }
  });

  if (stops.length === 1) { map.setCenter(bounds.getCenter()); map.setZoom(15); }
  else map.fitBounds(bounds, 50);
}

function openInfo(s, marker) {
  info.setContent(`<div style="color:#1f2328;max-width:220px"><strong>${esc(s.name)}</strong><br><small>${esc(s.formatted)}</small>${s.note ? `<br><em>${esc(s.note)}</em>` : ""}</div>`);
  info.open({ map, anchor: marker });
}

// Called by the Google Maps script once it loads
window.initMap = function () {
  map = new google.maps.Map($("map"), {
    center: { lat: 42.5, lng: 12.5 }, zoom: 5.5,
    mapTypeControl: false, streetViewControl: false, fullscreenControl: true,
  });
  info = new google.maps.InfoWindow();
  $("mapNote").hidden = true;
  render();
};

// Google calls this if the key is wrong or not allowed on this website
window.gm_authFailure = function () {
  $("mapNote").hidden = false;
  $("mapNote").textContent = t("mapKeyRejected");
  $("keyBox").open = true;
};

function loadGoogleMaps() {
  const key = getKey();
  if (!key) { $("keyBox").open = true; return; }
  $("keyInput").value = key;
  const s = document.createElement("script");
  s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=initMap&loading=async&region=IT&v=weekly`;
  s.async = true;
  s.onerror = () => { $("mapNote").textContent = t("mapLoadFailed"); };
  document.head.appendChild(s);
}

// ---------- Suggestions while typing the place name ----------
// Uses Google Places when it's turned on for the key, otherwise the free Photon (OpenStreetMap) search.
let picked = null;            // the place chosen from the list, with its address and location
let options = [], active = -1, typingTimer, searchNo = 0, sessionToken = null, googlePlacesOK = true;

function cityFrom(part) {
  return part("locality") || part("postal_town") || part("administrative_area_level_3") || part("administrative_area_level_2") || "Other";
}

async function suggestGoogle(text) {
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await google.maps.importLibrary("places");
  sessionToken ||= new AutocompleteSessionToken();
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: text, includedRegionCodes: ["it"], language: "en", sessionToken,
  });
  return suggestions.filter((s) => s.placePrediction).slice(0, 5).map(({ placePrediction: p }) => ({
    title: p.mainText?.text || p.text.text,
    subtitle: p.secondaryText?.text || "",
    resolve: async () => {
      const place = p.toPlace();
      await place.fetchFields({ fields: ["formattedAddress", "location", "addressComponents"] });
      sessionToken = null;
      const part = (t) => place.addressComponents?.find((c) => c.types.includes(t))?.longText;
      return { formatted: place.formattedAddress, city: cityFrom(part), lat: place.location.lat(), lng: place.location.lng() };
    },
  }));
}

async function suggestPhoton(text) {
  // Box around Italy, then keep only Italian results
  const res = await fetch("https://photon.komoot.io/api/?limit=10&bbox=6.6,35.4,18.6,47.1&q=" + encodeURIComponent(text));
  const data = await res.json();
  return data.features.filter((f) => f.properties.countrycode === "IT").slice(0, 5).map((f) => {
    const p = f.properties;
    const street = [p.street, p.housenumber].filter(Boolean).join(" ");
    const city = p.city || (["city", "town", "village"].includes(p.type) ? p.name : "") || p.county || p.state || "Other";
    const title = p.name || street || city;
    const formatted = [...new Set([title, street, [p.postcode, city].filter(Boolean).join(" ")].filter(Boolean))].join(", ");
    return {
      title,
      subtitle: [street, city].filter(Boolean).join(", "),
      resolve: async () => ({ formatted, city, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }),
    };
  });
}

async function findSuggestions(text) {
  if (googlePlacesOK && window.google?.maps?.importLibrary) {
    try { return await suggestGoogle(text); }
    catch { googlePlacesOK = false; } // Places API not enabled for this key; use the free search instead
  }
  return suggestPhoton(text);
}

function showSuggestions(list) {
  options = list;
  active = -1;
  const box = $("suggest");
  box.innerHTML = list.map((s, i) =>
    `<li role="option" data-i="${i}"><strong>${esc(s.title)}</strong>${s.subtitle ? `<span>${esc(s.subtitle)}</span>` : ""}</li>`).join("");
  box.hidden = !list.length;
  $("name").setAttribute("aria-expanded", String(!!list.length));
}

function hideSuggestions() {
  searchNo++; // ignore any search still on its way
  showSuggestions([]);
}

function highlight(i) {
  active = (i + options.length) % options.length;
  [...$("suggest").children].forEach((li, n) => li.classList.toggle("active", n === active));
  $("suggest").children[active]?.scrollIntoView({ block: "nearest" });
}

async function choose(i) {
  const s = options[i];
  if (!s) return;
  hideSuggestions();
  $("name").value = s.title;
  $("address").value = s.subtitle || s.title;
  message(t("gettingAddress"));
  try {
    picked = await s.resolve();
    $("address").value = picked.formatted;
    message(t("addressFilledIn"), "ok");
    if (map) { map.panTo({ lat: picked.lat, lng: picked.lng }); map.setZoom(Math.max(map.getZoom(), 14)); }
    $("note").focus();
  } catch {
    picked = null;
    message(t("addressNotFetched"), "err");
  }
}

$("name").addEventListener("input", () => {
  clearTimeout(typingTimer);
  const text = $("name").value.trim();
  if (text.length < 3) return hideSuggestions();
  typingTimer = setTimeout(async () => {
    const mine = ++searchNo;
    try {
      const list = await findSuggestions(text);
      if (mine === searchNo) showSuggestions(list);
    } catch { /* no suggestions; the user can still type the address */ }
  }, 300);
});

$("name").addEventListener("keydown", (e) => {
  if ($("suggest").hidden) return;
  if (e.key === "ArrowDown") { e.preventDefault(); highlight(active + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); highlight(active - 1); }
  else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(active); }
  else if (e.key === "Escape") hideSuggestions();
});

// mousedown (not click) so the list doesn't close before the tap registers
$("suggest").addEventListener("mousedown", (e) => {
  const li = e.target.closest("li");
  if (li) { e.preventDefault(); choose(+li.dataset.i); }
});
$("name").addEventListener("blur", () => setTimeout(hideSuggestions, 150));
$("address").addEventListener("input", () => { picked = null; });

// ---------- Buttons and forms ----------
function message(text, kind = "") {
  $("msg").textContent = text;
  $("msg").className = "msg " + kind;
}

$("add").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("name").value.trim();
  const address = $("address").value.trim();
  const note = $("note").value.trim();
  if (!name || !address) return;

  $("addBtn").disabled = true;
  message(t("findingAddress"));
  try {
    const place = picked && address === picked.formatted ? picked : await geocode(address);
    stops.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, note, address, added: Date.now(), ...place });
    save();
    render();
    $("add").reset();
    picked = null;
    $("name").focus();
    message(t("stopAdded", { name, city: place.city }), "ok");
    const m = markerById[stops[stops.length - 1].id];
    if (m) openInfo(stops[stops.length - 1], m);
  } catch {
    message(t("addressNotFound"), "err");
  } finally {
    $("addBtn").disabled = false;
  }
});

$("groups").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    stops = stops.filter((s) => s.id !== del.dataset.del);
    save();
    render();
    return;
  }
  const li = e.target.closest(".stop");
  if (li && map) {
    const s = stops.find((x) => x.id === li.dataset.id);
    const m = markerById[li.dataset.id];
    if (s && m) { map.panTo(m.getPosition()); map.setZoom(Math.max(map.getZoom(), 15)); openInfo(s, m); }
  }
});

// ---------- Importing a Google Maps list ----------
// Reads the text you get by copying a saved list in Google Maps. Each place looks like:
//   Trevi Fountain          <- name
//   4.7(532,245)            <- rating (not always there)
//   Fountain                <- type of place
//   Note                    <- Google's empty note box, or your own note
// Places without a rating (towns, addresses) list their address instead.
const RATING = /^\d(?:[.,]\d)?\s*\(\d[\d.,]*\)$/;
const PRICE = /^[€$£]|^·/;

function parseGoogleList(text) {
  const groups = text.replace(/\r/g, "").split(/\n[ \t]*\n/)
    .map((g) => g.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((g) => g.length && !(g.length === 1 && /^(note|add a place|saved|share)$/i.test(g[0])));
  const seen = new Set(), places = [];
  for (const [name, ...rest] of groups) {
    const r = rest.findIndex((l) => RATING.test(l));
    let address = "", note = "";
    if (r >= 0) {
      // After the rating comes the type of place (or a price), then your note if you wrote one
      const after = rest.slice(r + 1);
      if (after.length && !PRICE.test(after[0])) after.shift();
      note = after.filter((l) => !PRICE.test(l) && !/^note$/i.test(l)).join(" ");
    } else {
      address = rest.filter((l) => !/^note$/i.test(l)).join(", ");
    }
    const key = (name + "|" + address).toLowerCase();
    if (!seen.has(key)) { seen.add(key); places.push({ name, address, note }); }
  }
  return places;
}

async function searchGooglePlace(query) {
  const { Place } = await google.maps.importLibrary("places");
  const { places } = await Place.searchByText({
    textQuery: query, region: "it", maxResultCount: 1,
    fields: ["displayName", "formattedAddress", "location", "addressComponents"],
  });
  const p = places && places[0];
  if (!p || !p.addressComponents?.some((c) => c.types.includes("country") && c.shortText === "IT")) return null;
  const part = (t) => p.addressComponents.find((c) => c.types.includes(t))?.longText;
  return { formatted: p.formattedAddress, city: cityFrom(part), lat: p.location.lat(), lng: p.location.lng() };
}

// Find one place from the list: Google Places if the key allows it, otherwise the free search
async function findListPlace({ name, address }) {
  const query = [name, address].filter(Boolean).join(", ");
  const inItaly = /\b(italy|italia)\b/i.test(query) ? query : query + ", Italy";
  if (googlePlacesOK && window.google?.maps?.importLibrary) {
    try { const p = await searchGooglePlace(inItaly); if (p) return p; }
    catch { googlePlacesOK = false; } // Places API not on for this key
  }
  for (const q of [query, name]) {
    try { const [s] = await suggestPhoton(q); if (s) return await s.resolve(); } catch {}
  }
  return geocode(inItaly); // last try; throws if nothing is found
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

$("importBtn").addEventListener("click", async () => {
  const list = parseGoogleList($("importText").value);
  const say = (t, kind = "") => { $("importMsg").textContent = t; $("importMsg").className = "msg " + kind; };
  $("importMissing").hidden = true;
  if (!list.length) return say(t("importEmpty"), "err");

  const have = new Set(stops.map((s) => s.name.trim().toLowerCase()));
  const todo = list.filter((p) => !have.has(p.name.toLowerCase()));
  const already = list.length - todo.length;
  const missing = [];
  let added = 0;

  $("importBtn").disabled = true;
  for (const [i, p] of todo.entries()) {
    say(t("importProgress", { n: i + 1, total: todo.length }));
    try {
      const place = await findListPlace(p);
      stops.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: p.name, note: p.note,
        address: [p.name, p.address].filter(Boolean).join(", "), added: Date.now(), ...place });
      added++;
      save();
      render();
    } catch {
      missing.push(p.name);
    }
    await wait(350); // be gentle with the free search services
  }
  $("importBtn").disabled = false;

  const parts = [t("importAdded", { n: added })];
  if (already) parts.push(t("importAlready", { n: already }));
  if (missing.length) parts.push(t("importMissing", { n: missing.length }));
  say(parts.join(" "), missing.length ? "err" : "ok");
  $("importMissing").innerHTML = missing.map((n) => `<li>${esc(n)}</li>`).join("");
  $("importMissing").hidden = !missing.length;
  if (added) $("importText").value = "";
});

$("clear").addEventListener("click", () => {
  if (!stops.length || !confirm(t("confirmClearAll"))) return;
  stops = [];
  save();
  render();
});

$("keyForm").addEventListener("submit", (e) => {
  e.preventDefault();
  Store.saveGoogleKey($("keyInput").value.trim());
  location.reload();
});

// ---------- Sharing the trip as a link ----------
// share.js makes and reads the link (it never touches the page); this part is the sheets around it.
// Everything from a link is untrusted: it only goes into the page with textContent.
const sayTrip = (text, kind = "") => { $("tripStatus").textContent = text; $("tripStatus").className = "msg " + kind; };
const canSystemShare = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
let shareUrl = "", shareNo = 0, copiedTimer;

function shareSay(text, kind = "") { $("shareStatus").textContent = text; $("shareStatus").className = "msg " + kind; }

async function openShareSheet() {
  if (!stops.length) return;
  const mine = ++shareNo, dlg = $("shareDialog");
  shareUrl = "";
  clearTimeout(copiedTimer);
  $("shareSummary").textContent = $("summary").textContent;
  $("shareLink").value = "";
  $("shareNotice").hidden = true;
  $("shareLinkBox").hidden = false;
  $("shareActions").hidden = false;
  $("shareCopyBtn").textContent = t("shareCopy");
  $("shareSendBtn").disabled = $("shareCopyBtn").disabled = true;
  shareSay("");
  dlg.showModal();

  const r = await ShareTrip.encode(stops);        // built now, so the tap that shares is a direct gesture
  if (mine !== shareNo || !dlg.open) return;
  if (!r.ok) {
    $("shareNotice").textContent = t("shareFailed");
    $("shareNotice").hidden = false;
    $("shareLinkBox").hidden = $("shareActions").hidden = true;
    $("shareDone").focus();
    return;
  }
  shareUrl = ShareTrip.link(r.fragment);
  $("shareLink").value = shareUrl;
  if (ShareTrip.isLong(shareUrl)) { $("shareNotice").textContent = t("shareTooLong"); $("shareNotice").hidden = false; }
  const phone = canSystemShare();
  $("shareSendBtn").hidden = !phone;
  $("shareCopyBtn").classList.toggle("secondary", phone);
  $("shareSendBtn").disabled = $("shareCopyBtn").disabled = false;
  (phone ? $("shareSendBtn") : $("shareCopyBtn")).focus();
}

function selectShareLink() {
  const f = $("shareLink");
  f.focus();
  f.select();
  f.setSelectionRange(0, f.value.length); // iOS needs the explicit range
}

// No await before these calls: they must run inside the tap.
function copyShareLink() {
  let done;
  try { done = navigator.clipboard.writeText(shareUrl); } catch { done = Promise.reject(); }
  done.then(() => {
    shareSay(t("shareCopied"), "ok");
    $("shareCopyBtn").textContent = t("shareCopiedBtn");
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { $("shareCopyBtn").textContent = t("shareCopy"); }, 2000);
  }, () => { shareSay(t("shareCopyFailed"), "err"); selectShareLink(); });
}

$("shareBtn").addEventListener("click", openShareSheet);
$("shareCopyBtn").addEventListener("click", () => { if (shareUrl) copyShareLink(); });
$("shareSendBtn").addEventListener("click", () => {
  if (!shareUrl) return;
  navigator.share({ title: t("shareSystemTitle"), text: t("shareMessage"), url: shareUrl })
    .catch((e) => { if (e?.name !== "AbortError") copyShareLink(); }); // cancelling the system sheet does nothing
});
$("shareLink").addEventListener("focus", () => $("shareLink").select());
$("shareLink").addEventListener("click", selectShareLink);
$("shareDialog").addEventListener("close", () => { shareNo++; clearTimeout(copiedTimer); $("shareBtn").focus(); });

// ---------- Opening a shared trip ----------
// openState is set while the sheet is up; actions null it first so the close handler knows the choice was made.
let openState = null;
const OPEN_VIEWS = { choose: "openChoose", confirm: "openConfirm", error: "openError" };

function openView(view, title, describedBy, focusId) {
  Object.entries(OPEN_VIEWS).forEach(([k, id]) => { $(id).hidden = k !== view; });
  $("openTitle").textContent = title;
  $("openDialog").setAttribute("aria-labelledby", view === "confirm" ? "openConfirmTitle" : "openTitle"); // the h3 names the confirm step
  $("openDialog").setAttribute("aria-describedby", describedBy);
  if ($("openDialog").open === false) $("openDialog").showModal();
  $(focusId).focus();
}

function focusFirstControl() { document.querySelector(".topNav a, #accountBtn:not([hidden])")?.focus(); }

function closeOpenSheet() {
  openState = null;
  if ($("openDialog").open) $("openDialog").close();
}

async function openShared(fragment) {
  if (!fragment) return;
  const res = await ShareTrip.decode(fragment);
  if (!res.ok) return showOpenError(res.error);
  if (!stops.length) {                       // empty trip: nothing to lose, so no question
    if (openState) closeOpenSheet();
    stops = res.stops;
    ShareTrip.clear();
    return finishOpen(t("openLoaded", { summary: tripWords(res) }), res);
  }
  // A second link while the sheet is up reuses the open sheet: closing and reopening would let the
  // late "close" event wipe the new openState and leave the buttons dead.
  openState = { res };
  const names = res.cities.slice(0, 3).join(", ");
  $("openSummary").textContent = tripWords(res) + ": " + t("openCities", { names, n: Math.max(0, res.cities.length - 3) }) + ".";
  $("openYours").textContent = t("openYours", { n: stops.length });
  openView("choose", t("openTitle"), "openSummary", "openAddBtn");
}

const tripWords = (res) => t("tripSummary", { stops: res.stops.length, cities: res.cities.length });

// Save, redraw and say what happened. A failed save keeps the trip in memory only, and says so.
function finishOpen(message, res) {
  const saved = save();
  render();
  const skipped = res.skipped ? " " + t("openSkipped", { n: res.stops.length, m: res.stops.length + res.skipped }) : "";
  sayTrip(message + skipped + (saved ? "" : " " + t("openNotSaved")), saved ? "ok" : "err");
}

function showOpenError(code) {
  const key = { broken: "Broken", tooLong: "Broken", tooMany: "Broken", empty: "Empty", newer: "Newer", unsupported: "Unsupported" }[code] || "Broken";
  const newer = key === "Newer";
  if (!newer) ShareTrip.clear();             // a newer-app link stays in the address so Reload can open it
  if (openState) closeOpenSheet();
  openState = { error: true };
  $("openErrorBody").textContent = t("openErr" + key);
  $("openErrOk").hidden = newer;
  $("openErrReload").hidden = $("openErrCancel").hidden = !newer;
  openView("error", t("openErr" + key + "Title"), "openErrorBody", newer ? "openErrReload" : "openErrOk");
}

// Run after a choice: close the sheet, clean the address, then move focus to the trip heading.
function chooseOpen(apply) {
  const { res } = openState;
  closeOpenSheet();
  ShareTrip.clear();
  apply(res);
  $("tripTitle").focus();
}

$("openAddBtn").addEventListener("click", () => chooseOpen((res) => {
  const m = ShareTrip.merge(stops, res.stops);
  stops = m.stops;
  const msg = m.added
    ? t("openAdded", { n: m.added }) + (m.skipped ? " " + t("openAlready", { n: m.skipped }) : "")
    : t("openNothingNew", { n: m.skipped });
  finishOpen(msg, res);
}));
$("openReplaceBtn").addEventListener("click", () => {
  const n = stops.length, m = openState.res.stops.length;
  $("openConfirmBody").textContent = t("replaceBody", { n, m });
  openView("confirm", t("replaceTitle"), "openConfirmBody", "openConfirmCancel");
});
$("openConfirmCancel").addEventListener("click", () => {
  openView("choose", t("openTitle"), "openSummary", "openAddBtn");
});
$("openConfirmReplace").addEventListener("click", () => chooseOpen((res) => {
  stops = res.stops;
  finishOpen(t("openReplaced", { summary: tripWords(res) }), res);
}));
$("openCancelBtn").addEventListener("click", () => $("openDialog").close());
$("openErrOk").addEventListener("click", () => $("openDialog").close());
$("openErrCancel").addEventListener("click", () => $("openDialog").close());
$("openErrReload").addEventListener("click", () => { openState = null; location.reload(); });

// Esc, Cancel and OK all end here: nothing changes, the address is cleaned, focus goes to the top of the page.
$("openDialog").addEventListener("close", () => {
  if (!openState) return;                    // a choice already handled it
  openState = null;
  ShareTrip.clear();
  focusFirstControl();
});

// A link pasted into the address bar while the page is open changes only the hash.
window.addEventListener("hashchange", () => {
  if (ShareTrip.isShareHash(location.hash)) openShared(location.hash);
});

render();
loadGoogleMaps();
openShared(ShareTrip.pending());
