# Example: locking down the Google Maps key (steps for the user)

Settings live in Google Cloud, so the security agent hands these steps to the user rather than doing them:

1. Google Cloud Console → **APIs & Services → Credentials** → the key used by the app.
2. **Application restrictions → Websites:** add `https://itineraryit.netlify.app/*`
   (add a deploy-preview or `http://localhost:8000/*` entry only while you need it, then remove it).
3. **API restrictions → Restrict key:** Maps JavaScript API, Geocoding API, Places API (New). Nothing else.
4. **Quotas:** set per-minute and per-day caps for Geocoding and Places so one visitor can't run up a bill.
5. **Billing → Budgets & alerts:** an alert at a small monthly amount.
6. If the key was ever public without restrictions: **rotate** it (the new key keeps the restrictions and
   both work during the switch), update `config.js` or the in-app key box, then delete the old key.

**How to check:** open the site → map loads. Open the key from another site or `curl` with a different Referer → `REQUEST_DENIED` / `RefererNotAllowedMapError`.
