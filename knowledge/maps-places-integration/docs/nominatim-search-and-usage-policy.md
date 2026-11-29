# Nominatim: search endpoint and usage policy

- Source: https://operations.osmfoundation.org/policies/nominatim/
- Source: https://nominatim.org/release-docs/latest/api/Search/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

## Usage policy (public nominatim.openstreetmap.org)
- "an absolute maximum of 1 request per second".
- Identify the app with a valid HTTP Referer or User-Agent ("stock User-Agents as set by http libraries will not do").
- Results must be cached on your side; "Clients sending repeatedly the same query may be classified as faulty and blocked."
- Clearly display OpenStreetMap attribution.
- Bulk geocoding is discouraged; "Periodic requests from apps are considered bulk geocoding".
- **Autocomplete is forbidden:** "Auto-complete search … is not yet supported by Nominatim and you must not
  implement such a service on the client side using the API." (This app uses Photon for suggestions. Keep it that way.)

## `/search` (https://nominatim.org/release-docs/latest/api/Search/)
- Free-form `q=` or structured (`amenity`, `street`, `city`, `county`, `state`, `country`, `postalcode`); not both.
- `format`: `xml`, `json`, `jsonv2` (default), `geojson`, `geocodejson`. `addressdetails=1` adds the address breakdown.
- `countrycodes=it` hard-filters by country. `limit` default 10, max 40. `accept-language`. `viewbox` + `bounded=1`.
- Address fields include `city`, `town`, `village`, `municipality`, `county`, `state`, `postcode`, `country_code`.

**For this app:** list import can fall through to Nominatim for many places in a row. It waits 350 ms
between places today; at least 1000 ms is needed when Nominatim is used.
