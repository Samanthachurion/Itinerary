---
name: performance-and-cost
description: "Keep the Italy Itinerary app fast to load and cheap to run: script loading, rendering, and paid Google lookups."
---
# Performance and cost

## Speed
- Load Google's script async with `loading=async`, only when a key exists. The list must render
  before the map arrives.
- `render()` rebuilds the list and redraws markers; fine for about 100 stops. Beyond that, avoid
  redrawing unchanged parts.
- No large libraries or images. Keep the whole shell (HTML, CSS, JS) small; target under 100 KB.
- Debounce typing for suggestions (300 ms) and drop stale responses (`searchNo`).

## Cost (Google bills per request)
- Suggestions: use session tokens so a typed search + pick counts as one session.
- A picked suggestion is reused when adding (no second geocode). Keep that.
- List import: one Text Search per place. Skip places already in the trip (done), and warn before
  very large imports.
- Never geocode on render or reload; stored coordinates are reused.
- Watch the Google Cloud billing page and quotas after changes that add calls.
