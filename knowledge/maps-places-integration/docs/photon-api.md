# Photon geocoder API

- Source: https://raw.githubusercontent.com/komoot/photon/master/docs/api-v1.md
- Source: https://github.com/komoot/photon
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Endpoint: `/api` (public instance `https://photon.komoot.io/api/`).
- Parameters (examples from the docs, host shortened):
  - `q`: `/api?q=berlin`
  - `limit`: `/api?q=berlin&limit=2`
  - `lang`: `/api?q=berlin&lang=it`
  - `bbox` as minLon,minLat,maxLon,maxLat: `/api?q=berlin&bbox=9.5,51.5,11.5,53.5`
  - location bias: `/api?q=berlin&lon=10&lat=52&zoom=12&location_bias_scale=0.1`
  - filter by OSM tag: `osm_tag=tourism:museum`, `osm_tag=!key:value`, `osm_tag=key`, `osm_tag=:value`
  - `layer`: `/api?q=berlin&layer=city&layer=locality`; `dedupe=0` turns off de-duplication
  - country filter shown in examples: `/api?q=berlin&countrycode=DE`
- Response: GeoJSON features with `properties` `name`, `street`, `housenumber`, `postcode`, `city`,
  `county`, `state`, `country`, `countrycode`, `type`, `osm_key`, `osm_value`; coordinates are `[lon, lat]`.
- Public instance terms (https://github.com/komoot/photon): "You are welcome to use the API for your
  project as long as the number of requests stay in a reasonable limit. Extensive usage will be throttled
  or completely banned. We do not give guarantees for availability and reserve the right to implement
  changes without notice."
- This app uses `limit=10&bbox=6.6,35.4,18.6,47.1` and keeps `countrycode === "IT"`. Adding
  `countrycode=IT` and `lang=en` to the URL are options worth testing.
