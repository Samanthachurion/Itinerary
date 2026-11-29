---
name: google-maps-platform
description: "Work with Google Maps Platform in the Italy Itinerary app: Maps JavaScript API, Geocoding, Places API (New), API key setup, quotas and cost."
---
# Google Maps Platform

## How the app uses it
- Script: `maps.googleapis.com/maps/api/js?key=...&callback=initMap&loading=async&region=IT&v=weekly`,
  added by `loadGoogleMaps()` only when a key exists. `gm_authFailure` shows a key error.
- Map: `google.maps.Map`, numbered `Marker`s (circle symbol, city color), a `Polyline` per city, `InfoWindow`.
- Geocoding: `new google.maps.Geocoder().geocode({ address, componentRestrictions: { country: "IT" }, region: "it" })`.
- Places (New): `google.maps.importLibrary("places")` for `AutocompleteSuggestion.fetchAutocompleteSuggestions`
  (with `AutocompleteSessionToken`, `includedRegionCodes: ["it"]`) and `Place.searchByText` (list import).
  If Places fails once, `googlePlacesOK = false` and the app falls back to Photon.
- City: `locality`, then `postal_town`, `administrative_area_level_3`, `administrative_area_level_2`.

## Key setup (Google Cloud Console)
- Enable: Maps JavaScript API, Geocoding API, Places API (New).
- Application restriction: HTTP referrers `https://itineraryit.netlify.app/*` (add deploy-preview
  or local URLs only while needed).
- API restriction: only the three APIs above. Set quotas and a budget alert.
- A browser key is always visible to users; restrictions are what protect it.

## Cost
- Billing is per request. Autocomplete with session tokens is cheaper; ending a session with a
  details fetch is expected. Each list import runs one Text Search per place (59 for a 59-place list).
- Load the script once; don't geocode on every render.

## Terms (see knowledge/maps-places-integration/docs/google-maps-policies-caching.md)
- Place IDs may be stored indefinitely. Latitude/longitude may be cached for up to 30 consecutive days.
- No extra attribution is needed when content is shown on a Google map.
- Open issue: the app keeps Google-found coordinates and addresses in the browser with no time limit.
  Fix options: store the place ID and refresh, or re-geocode stops older than 30 days.
