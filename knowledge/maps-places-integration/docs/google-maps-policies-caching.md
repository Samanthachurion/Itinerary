# Google Maps policies: storing content and attribution

- Source: https://developers.google.com/maps/documentation/javascript/policies
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- "Cache or store Google Maps Content only as expressly permitted under the Google Maps Platform Service
  Specific Terms."
- "The place ID, used to uniquely identify a place, is exempt from the caching restrictions. You can
  therefore store place ID values indefinitely."
- "You can temporarily cache latitude (`latitude`) and longitude (`longitude`) values for up to 30
  consecutive calendar days, after which you must delete the cached coordinates, when using services that
  grant this exception".
- Attribution: "You don't need to add extra attribution if the Content is shown on a Google Map where the
  attribution is already visible." Otherwise use the Google Maps logo, or the text "Google Maps" where space is limited.

**Open question for this app:** stops found with Google keep `lat`, `lng` and `formatted` in `localStorage`
with no time limit. Options: store the place ID and refresh details, or re-geocode coordinates older than
30 days. Raise with `software-architect` and `security` before building on stored Google data.
