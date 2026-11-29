---
name: vanilla-web-development
description: "Build and change the Italy Itinerary app's plain HTML, CSS and JavaScript (no framework, no build step)."
---
# Plain HTML, CSS and JavaScript

## The codebase
- `index.html`: layout. Cards: add-a-stop form, Google Maps list import, the trip, Google Maps key.
- `app.js`: all logic, one file, plain functions. Main parts: saving, finding an address
  (`geocode`, `geocodeGoogle`, `geocodeOSM`), organizing (`km`, `nearestOrder`, `organize`),
  drawing (`render`, `drawMap`), place suggestions, list import (`parseGoogleList`), event handlers.
- `style.css`: tokens on `:root` with a dark-mode override; mobile layout under 820px.
- `config.js`: optional `window.GOOGLE_MAPS_API_KEY`.

## Rules
- No frameworks, bundlers or npm packages in the shipped app. It must run from any static host.
- Modern browser JS is fine (async/await, optional chaining, `??=`); target current Safari, Chrome, Firefox.
- Put text into the page only through `esc()` when using `innerHTML`, or use `textContent`.
- Use the `$()` helper for `getElementById`. Keep names and comment style as they are.
- Wrap `localStorage` access in try/catch (private mode and full storage throw).
- Keep functions short; comment only what isn't obvious.

## Run it
`python3 -m http.server 8000` in the repo root, then open http://localhost:8000.
Without a Google key the map is hidden and searches use Photon and Nominatim.
