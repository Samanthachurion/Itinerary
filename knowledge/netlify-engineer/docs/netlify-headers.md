# Custom headers (_headers)

- Source: https://docs.netlify.com/manage/routing/headers/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Put `_headers` in the **publish directory** (repo root here). Path lines, then indented `Header: value` lines; `#` comments.
```
/*
  X-Frame-Options: DENY
```
- Paths support `*` wildcards and `:placeholders`. Header names are case-insensitive.
- Repeat a header name for multiple values. Alternative: `[[headers]]` with `for` and `[headers.values]` in `netlify.toml`.
- Headers apply only to files Netlify serves itself, not to proxied URLs or function/edge-function responses.
- Not deploy-context aware. Some names are reserved/ignored: `Content-Length`, `Content-Encoding`, `Date`, `Location`, `Set-Cookie`, `Server`, …
