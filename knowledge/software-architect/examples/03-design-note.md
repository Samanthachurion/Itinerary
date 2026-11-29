# Example: a short design note before building

**Feature:** flag stops that need tickets booked ahead.

- **Data:** no new stored field. Keep a small list in `app.js`, `BOOK_AHEAD = [{ match: /colosse|colosseum/i, url, checked: "2026-11-29" }, …]`,
  and compute the flag at render time. Stored stops stay unchanged, so no migration.
- **Why not Google Places:** `regularOpeningHours` would raise every Text Search to the Enterprise SKU
  (see maps-places notes) and doesn't say "book ahead" anyway.
- **Functions touched:** `render()` (show the flag), a new `bookAheadFor(stop)`.
- **Without Google / offline:** works, since the list is local.
- **Risks:** the list goes out of date. Each entry has a `checked` date, and the travel planner re-checks it each season.
- **Security:** booking URLs are constants, not user data. Still build links with `esc()` in attributes.
