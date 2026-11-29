---
name: map-maths-and-stop-ordering
description: "Calculate distances, order stops nearest-next and group stops by city in the Italy Itinerary app."
---
# Map maths and stop ordering

## In the app
- `km(a, b)`: haversine distance, Earth radius 6371 km. Shown as metres under 1 km (`fmtKm`).
- `nearestOrder(items)`: start from the first item (earliest added), repeatedly take the closest
  remaining one. Lists under 3 items are kept as they are.
- `organize()`: group by `city` string, order cities by their average point, then order stops within each city.
- Directions link per city: `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=..&destination=..&waypoints=a|b`
  (Google accepts a limited number of waypoints; very long cities may need splitting).

## Know the limits
- Nearest-next is a greedy guess, not the shortest route; straight-line distance ignores rivers,
  hills and the Venice canals.
- City strings must match exactly to group ("Roma" vs "Rome" makes two groups). Normalise
  names from different services before grouping if that happens.
- Coordinates: lat about 35-47, lng about 6-19 for Italy. Reject NaN.

## Test cases
- Pantheon added after Trevi still sorts after Trevi when coming from the Colosseum.
- Two cities produce two groups with separate numbering colors and polylines.
