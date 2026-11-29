---
name: parsing-pasted-text
description: "Parse text users paste into the Italy Itinerary app, such as a copied Google Maps saved list, safely and robustly."
---
# Parsing pasted text

## Google Maps list format (as copied from a saved list)
Places are separated by blank lines. A place looks like:
```
Trevi Fountain        name
4.7(532,245)          rating (optional)
Fountain              type, or a price line like "€30–40" or "· Italian"
Note                  Google's empty note box, OR the user's own note text
```
Places without a rating (towns, addresses) list address lines instead:
`Sedico / Province of Belluno / Italy`. Lines "Add a place", "Note", "Saved", "Share" are UI text.

## `parseGoogleList()` rules
- Split groups on blank lines; trim lines; drop empty groups and UI-only groups.
- With a rating: skip the type line (unless it's a price), keep remaining non-price lines as the note.
- Without a rating: the remaining lines are the address.
- Remove duplicates by name + address.
- Test against the real 59-place list: 59 places out, the note "Lleva una carta a san antonio" kept.

## Safety
- Pasted text is untrusted: never put it into `innerHTML` without `esc()`; never `eval` it.
- Cap work: very large pastes should be limited or confirmed before hundreds of paid lookups.
- Copy formats change: when parsing fails, show what was understood instead of failing silently.
