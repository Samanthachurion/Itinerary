// Example service worker for the Italy Itinerary app: caches the app shell so the saved trip
// opens offline. Only same-origin files are cached; Google Maps, Photon and Nominatim never are.
const CACHE = "itinerary-shell-v1";          // bump on every release that changes these files
const SHELL = ["/", "/index.html", "/style.css", "/config.js", "/i18n.js", "/store.js", "/app.js", "/auth.js"];
// vendor/supabase-js is fetched only when sign-in is set up; sign-in needs a connection anyway.

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return; // leave outside services alone
  if (event.request.mode === "navigate") {
    // Network first for the page so new deploys show up; fall back to the cached shell offline.
    event.respondWith(fetch(event.request).catch(() => caches.match("/index.html")));
    return;
  }
  // Cache first for static files.
  event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)));
});
