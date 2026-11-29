# Loading the Maps JavaScript API

- Source: https://developers.google.com/maps/documentation/javascript/load-maps-js-api
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Three ways: dynamic library import (inline bootstrap loader + `importLibrary()`), the direct script
  loading tag (what this app uses), or the `@googlemaps/js-api-loader` npm package.
- URL parameters: `key` ("The Maps JavaScript API won't load unless a valid API key is specified"),
  `callback` (global function called when loaded), `loading=async`, `v` (weekly, beta, alpha),
  `region` (changes behaviour for a country), `language`, `libraries`, and `auth_referrer_policy=origin`
  (lets any URL on the same origin use a referrer-restricted key).
- Load libraries at runtime with `await google.maps.importLibrary("places")`. When you need several,
  request them together:
```js
const [{ Place }, { AdvancedMarkerElement }] = await Promise.all([
  google.maps.importLibrary('places'),
  google.maps.importLibrary('marker'),
]);
```
- Warnings: "Avoid calling `await google.maps.importLibrary()` on separate lines in sequence" (it creates a
  network waterfall). "Only include the direct script loading tag once per page load."
- This app: `loadGoogleMaps()` adds `...js?key=...&callback=initMap&loading=async&region=IT&v=weekly` once,
  only when a key exists.
