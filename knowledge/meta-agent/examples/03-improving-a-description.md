# Example: improving an agent after a bad delegation

**Evidence:** asked "why is the map blank on my phone?", Claude sent the task to `mobile-pwa`, which spent
its run on layout before finding the Google key was rejected for the new site address.

**Before** (`maps-places-integration` description)
> Integrates map services.

**After**
> Owns every map and place service in the Italy Itinerary app: Google Maps JS, Geocoding, Places (New),
> Photon, Nominatim, and the Google Maps list import. Use for anything about finding places or drawing the map.

**Also changed:** added "Map not showing? Check `gm_authFailure` and the key's allowed websites first" to the
`google-maps-platform` skill, since the knowledge belongs to everyone who loads it.

**Checked:** re-ran three sample requests ("map is blank", "suggestions are in German", "import missed two places");
all three now go to `maps-places-integration`. Smallest change that fixed the evidence; nothing else touched.
