---
name: free-place-searches
description: "Use the free Photon and Nominatim (OpenStreetMap) searches the Italy Itinerary app falls back to when Google isn't available, within their usage rules."
---
# Free place searches

## Photon (komoot)
- `https://photon.komoot.io/api/?limit=10&bbox=6.6,35.4,18.6,47.1&q=...` in `suggestPhoton()`.
- Results are GeoJSON features; keep only `properties.countrycode === "IT"`.
- City: `city`, else `name` when `type` is city/town/village, else `county`, `state`, "Other".
- Used for suggestions without Google, and as the first fallback in list import.
- Public instance, fair use, no guarantee. Debounce typing (300 ms in the app); don't hammer it.

## Nominatim (OpenStreetMap)
- `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=it&q=...` in `geocodeOSM()`.
- Usage policy: at most 1 request per second, identify the app (browser Referer is sent), cache results, no bulk use.
- **Never use Nominatim for search-as-you-type**: its policy forbids client-side autocomplete. Suggestions use Photon.
  List import waits 350 ms between places; if many places fall through to Nominatim, wait 1 s.
- City: `address.city`, `town`, `village`, `municipality`, `county`.

## Both
- Show OpenStreetMap attribution where their results appear without a Google map.
- They know Italian names best (Colosseo, Firenze); English names like "Mouth of Truth" may miss.
- Treat every response as untrusted text: escape before showing.
