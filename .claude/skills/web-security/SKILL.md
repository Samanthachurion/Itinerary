---
name: web-security
description: "Keep the Italy Itinerary app and its users safe: API key protection, escaping, Content Security Policy and privacy of calls to outside services."
---
# Web security

## Threats that matter here
1. **Google key misuse.** The browser key is public. Protect it with HTTP-referrer and API
   restrictions, quotas and a budget alert (see `google-maps-platform`). Never commit an
   unrestricted key or any server secret.
2. **Script injection (XSS).** Place names, addresses, notes, pasted lists and search results all
   come from users or outside services. Use `esc()` for every `innerHTML` value (including
   InfoWindow content and attributes), or `textContent`. Review every new `innerHTML`.
3. **Outside services.** Typed text goes to Google, Photon and Nominatim. Send only what's needed,
   use HTTPS, and say so in the README.
4. **Stored data.** `localStorage` is readable by any script on the page: never store secrets
   besides the user's own restricted Maps key.

## Content Security Policy (via `_headers` on Netlify)
Start from:
```
default-src 'self';
script-src 'self' https://maps.googleapis.com;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
img-src 'self' data: https://*.googleapis.com https://*.gstatic.com https://*.google.com;
connect-src 'self' https://*.googleapis.com https://photon.komoot.io https://nominatim.openstreetmap.org https://*.supabase.co;
font-src 'self' https://fonts.gstatic.com;
frame-ancestors 'none';
```
Inline `style=""` attributes and Google Maps need `'unsafe-inline'` styles. Test the map, search,
import and InfoWindows after any CSP change; check the browser console for blocked requests.

## Also set
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` limiting camera/mic (geolocation only if a feature needs it).
