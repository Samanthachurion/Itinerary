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

## Layout used here (checked 2026-11-30, `examples/04-check-site-headers.mjs`)
- Netlify applies every rule whose path matches the requested address. The docs say repeated names give
  multiple values; this repo never relies on what Netlify does with two rules setting the same name. Each
  name is set by at most one rule per address, and the checker proves it.
- Permissions-Policy is kept out of `/*`. Each HTML page has its own rule (pretty and `.html` addresses, and
  `/guide/` plus `/guide/index.html`). `/agents` and `/agents.html` get `microphone=(self)`; the rest get `microphone=()`.
  A new HTML file needs its own rule, or the checker fails.
- Header rules match the address asked for (`/how-it-works` is not matched by a `/how-it-works.html` rule),
  so pretty addresses are listed separately. Trailing-slash variants other than `/guide/` aren't listed.
  Netlify's behaviour for them was not checked (docs.netlify.com was not reachable on 2026-11-30).
- Source for the rules: https://docs.netlify.com/manage/routing/headers/ (not re-fetched 2026-11-30: host blocked).
