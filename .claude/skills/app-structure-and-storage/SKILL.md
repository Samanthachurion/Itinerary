---
name: app-structure-and-storage
description: "Design the Italy Itinerary app's data model and browser storage, and change it safely without losing users' saved stops."
---
# App structure and browser storage

## Data model
A stop (array in `localStorage["italy-itinerary-stops"]`):
```
{ id, name, note, address, formatted, city, lat, lng, added }
```
- `city` drives grouping. `added` (ms) keeps the original order before nearest-next ordering.
- `organize()` groups by city, orders cities by nearest-next from the first, then orders stops
  inside each city. Display numbers are assigned after ordering.
- Google key: `localStorage["italy-itinerary-gmaps-key"]` (or `config.js`).

## Changing the model
- Never rename or drop a stored field without a migration that reads the old shape.
- Read old data first, convert, then write the new key. Keep the old key until the new one is
  written successfully. (A reverted "My trips" feature stored trips under
  `italy-itinerary-trips`; that data may still exist in some browsers.)
- Treat everything read from storage as untrusted: check types, skip bad entries.
- Safari can clear storage for sites not added to the home screen after about 7 days without a
  visit. Don't promise stops are kept forever; offer export or install if that matters.

## Principles
- One source of truth (`stops`), then `save()` and `render()` after every change.
- Keep the app usable with no key, no network for searches, and no saved data.
