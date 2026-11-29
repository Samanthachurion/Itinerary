# Text Search (New): Place.searchByText

- Source: https://developers.google.com/maps/documentation/javascript/place-search
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Finds places from a string such as "pizza in New York" or "123 Main Street".
- Request: `textQuery`; `fields` (required, camelCase list); `includedType`; `locationBias` or
  `locationRestriction`; `useStrictTypeFiltering`; `isOpenNow`; `language`; `maxResultCount`; `minRating`; `region`.
- Response: `{ places }`, a list of `Place` objects.
- **Billing follows the fields:** "The request is billed once, at the highest SKU among the requested fields."
  - Essentials (IDs only): `id`.
  - Pro: `addressComponents`, `displayName`, `formattedAddress`, `location`, `types`, `viewport`, …
  - Enterprise: `regularOpeningHours`, `rating`, `userRatingCount`, `websiteURI`, `priceLevel`, phone numbers.
  - Enterprise + Atmosphere: `reviews`, `editorialSummary`, serves*/has* fields, …
- This app's list import asks for `displayName, formattedAddress, location, addressComponents` → Pro SKU,
  once per imported place. Adding `regularOpeningHours` would raise every call to Enterprise.
