# Securing a Google Maps browser key

- Source: https://developers.google.com/maps/api-security-best-practices
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Website (HTTP referrer) restriction: give the whole referrer with scheme, e.g. `https://itineraryit.netlify.app/*`.
  Wildcards like `https://*.example.com` authorize subdomains. "Be careful when authorizing full-path
  referrers … most web browsers will for privacy reasons strip the path from cross-origin requests."
- API restriction: allow only what the app uses: Maps JavaScript API, Geocoding API, Places API (New).
- "Use separate API keys for each app." Set per-minute / per-user quotas so one user can't use up the project.
- Monitor usage reports to "Spot unexpected usage".
- Rotating: the new key keeps the old key's restrictions and both work for a while, so you can switch safely.
