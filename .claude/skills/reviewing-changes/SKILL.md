---
name: reviewing-changes
description: "Review changes to the Italy Itinerary app for bugs, security problems and needless complexity before they ship."
---
# Reviewing changes

Read the diff (`git diff`) and the code around it. Check, in order:
1. **Correctness:** does it do what the brief asked? Edge cases: no key, no network, empty list,
   one stop, two cities with the same name in two languages, very long text, duplicate names.
2. **Data safety:** existing saved stops still load; no field renamed without migration.
3. **Security:** every new `innerHTML` uses `esc()`; no secrets; new outside hosts are in the CSP.
4. **Cost and limits:** new Google calls? Nominatim at most 1 request per second?
5. **Simplicity:** no new dependency or build step; reuses existing helpers (`$`, `esc`, `geocode`,
   `suggestPhoton`, `render`); no dead code.
6. **UX and accessibility:** messages in plain words; labels and focus intact.

Report each finding as: file:line, what's wrong, a concrete case that breaks, suggested fix.
Say "No issues found" when that's true; don't invent problems.
