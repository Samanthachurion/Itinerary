# Example: reviewing a feature from a traveler's view

**Feature proposed:** order all stops across Italy into one nearest-next route.

**Review:**
- Travelers move city by city by train, not along one straight-line route. Ordering *inside* a city is useful;
  across cities it should follow the trip's city order (e.g. Rome → Florence → Venice).
- Some sights have fixed times (Colosseum slot, Uffizi booking). A pure distance order can put them at the
  wrong time of day. The app should let people pin a stop to a day or time.
- Recommendation: keep per-city ordering; add "days" inside a city; show train time between cities as a link
  to Trenitalia/Italo search, not as driving directions.

**Handoffs:** `ux-designer-apple-hig`: design "days" within a city. `maps-places-integration`: link out to
train search between cities.
