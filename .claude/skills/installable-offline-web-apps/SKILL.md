---
name: installable-offline-web-apps
description: "Make the Italy Itinerary app installable to the home screen and usable offline (manifest, service worker), within Google's rules."
---
# Installable and offline web apps

## Install
- Add `manifest.webmanifest`: `name`, `short_name`, `start_url: "/"`, `display: "standalone"`,
  `theme_color`, `background_color`, icons 192 and 512 px plus a maskable icon.
- iOS: also `<link rel="apple-touch-icon">` and `apple-mobile-web-app-*` meta tags. Users install
  via Share → Add to Home Screen. Installed web apps keep storage better on iOS.

## Offline
- Service worker (`sw.js`, registered from `app.js`): cache the app shell (`/`, `index.html`,
  `style.css`, `app.js`, `config.js`, icons) with a versioned cache name; network-first for HTML so
  deploys show up, cache-first for static files; delete old caches on activate.
- Offline, the trip list must still show (it's in `localStorage`). The Google map, searches and
  import need a connection: show a clear "You're offline" state instead of errors.
- Do **not** cache Google Maps tiles, scripts or Places responses in the service worker; Google's
  terms don't allow it. Photon and Nominatim responses shouldn't be cached either.

## Deploy
- Serve `sw.js` with `Cache-Control: no-cache` (Netlify `_headers`) so updates reach users.
- Bump the cache version on every release that changes shell files.
