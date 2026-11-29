# Content Security Policy

- Source: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Header vs meta: "Using a header is the preferred way and supports the full CSP feature set." A `<meta
  http-equiv>` CSP can't do framing protection or reporting: `frame-ancestors` in a meta tag "is ignored".
- Test first with `Content-Security-Policy-Report-Only`: violations are logged, nothing is blocked.
- `default-src` is the fallback for fetch directives that aren't set. Key directives: `script-src`,
  `style-src`, `img-src`, `connect-src` (fetch/XHR), `frame-ancestors`, `base-uri`, `form-action`, `object-src`.
- `'unsafe-inline'` "Allows the usage of inline scripts or styles" and weakens XSS protection. For scripts,
  avoid it; for styles it is a smaller risk and is needed by this app (inline `style=""`) and by Google Maps.
- On Netlify, send CSP from `_headers` (see the Netlify engineer's notes).
