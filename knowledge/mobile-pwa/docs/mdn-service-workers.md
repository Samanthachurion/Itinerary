# Using service workers

- Source: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Need HTTPS; `localhost` counts as secure for development.
- Register: `navigator.serviceWorker.register("/sw.js", { scope: "/" })` inside `if ("serviceWorker" in navigator)`.
- Lifecycle: `install` (prepare offline: cache files) → a new version *waits* while the old one controls open
  pages → `activate` (clean up old caches).
- Cache on install:
```js
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("v1").then((cache) => cache.addAll(["/", "/index.html", "/style.css", "/app.js"])));
});
```
- Answer requests: `self.addEventListener("fetch", (e) => e.respondWith(caches.match(e.request)))` (real apps
  fall back to the network).
- Update: put new files in a new cache name (`"v2"`), and delete old caches in `activate` with `caches.keys()` + `caches.delete()`.
