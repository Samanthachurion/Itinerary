# Geocoding service (Maps JavaScript API)

- Source: https://developers.google.com/maps/documentation/javascript/geocoding
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Request (`GeocoderRequest`): `address`; `componentRestrictions` ("Used to restrict results to a specific
  area", e.g. `{ country: "IT" }`); `region` (two-character region code); `language`.
- Result: `formatted_address` ("human-readable address"); `address_components[]` with `types` such as
  `locality`, `administrative_area_level_1` … `_7`; `geometry.location` (lat/lng, call `.lat()`/`.lng()`).
- Status codes: `OK`; `ZERO_RESULTS` (no results); `OVER_QUERY_LIMIT` ("over your quota");
  `REQUEST_DENIED` ("The web page is not allowed to use the geocoder"); `INVALID_REQUEST` (query missing);
  `UNKNOWN_ERROR` and `ERROR` (may succeed on retry).
- Use must follow the Geocoding API policies and is billed per request.
- This app: `geocodeGoogle()` restricts to Italy, rejects country-only results, and reads the city from
  `locality` → `postal_town` → `administrative_area_level_3` → `administrative_area_level_2`.
