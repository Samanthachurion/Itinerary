# Place Autocomplete Data API and session tokens

- Source: https://developers.google.com/maps/documentation/javascript/place-autocomplete-data
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- `AutocompleteSuggestion.fetchAutocompleteSuggestions(request)`. Request fields: `input` (the typed text),
  `includedRegionCodes` (e.g. `["it"]`), `language`, `region`, `sessionToken`, `locationBias`,
  `locationRestriction`, `origin`, `includedPrimaryTypes` (up to five).
- Response suggestions have `placePrediction` with `mainText` and `secondaryText` (which "might not be present").
- Sessions: "Session tokens group the query and selection phases of a user autocomplete search into a
  discrete session for billing purposes." Create with `new AutocompleteSessionToken()`.
- "A session is concluded when `fetchFields()` is called": call `placePrediction.toPlace()`, then
  `place.fetchFields({ fields: [...] })`.
- Billing: "If the user selects a place, the search query is available at no charge, and only the Place
  data request is charged. If the user does not make a selection within a few minutes of the beginning of
  the session, only the search query is charged." Reusing a token invalidates the session and bills
  requests individually: start a new token after each `fetchFields()` (the app sets `sessionToken = null`).
