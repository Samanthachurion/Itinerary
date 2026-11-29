---
name: browser-testing
description: "Test the Italy Itinerary app in real browsers with Playwright, using stand-ins for Google Maps and the free place searches."
---
# Browser testing

## Setup
- Serve the repo: `python3 -m http.server 8765`, then drive Chromium with Playwright
  (`require('playwright')`). Keep test files under `tests/` (not shipped).
- Never call real Google, Photon or Nominatim in tests. Stub them with `page.route`:
  - `**photon.komoot.io**` → `{ features: [{ properties: { countrycode: 'IT', name, city, type }, geometry: { coordinates: [lng, lat] } }] }`
  - `**nominatim**` → `[{ display_name, lat, lon, address: { city } }]` or `[]`
  - `**maps.googleapis.com**` → a small script defining `window.google.maps` (Map, Marker, Polyline,
    InfoWindow, LatLngBounds, SymbolPath, Geocoder, importLibrary) that records what is drawn, then calls `initMap()`.
  - To test with a key: `addInitScript` setting `localStorage['italy-itinerary-gmaps-key']`.

## Must-pass checks for every release
- Add a stop by typing an address; add one by picking a suggestion (no second lookup).
- Stops group by city; nearest-next order inside a city; summary "N stops in M cities".
- Remove a stop; reload keeps stops.
- No key: map note shown. With key (stub): numbered markers in trip order, one line per city with 2+ stops.
- List import with the real 59-place text: 59 parsed, note kept, duplicates skipped on re-import,
  not-found places listed.
- No page errors (`page.on('pageerror')`). Screenshots at 1200px and 390px.

Report results as PASS/FAIL lines. A stub is not the real service: say what was not tested live.
