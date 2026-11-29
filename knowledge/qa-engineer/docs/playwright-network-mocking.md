# Playwright: mocking network requests

- Source: https://playwright.dev/docs/network
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- `page.route(pattern, handler)` / `context.route(...)`. Globs match the whole URL: `*` (no `/`), `**` (any), `{a,b}`.
- Fulfill without network: `route.fulfill({ status: 200, contentType, body })` or `route.fulfill({ json })`.
- Block: `route.abort()`. Pass through (optionally changed): `route.continue({ headers })`.
- Change a real response: `const response = await route.fetch(); await route.fulfill({ response, body, headers })`.
- Watch traffic: `page.on('request', …)`, `page.on('response', …)`.
- In this project every outside service is stubbed: `**photon.komoot.io**`, `**nominatim**`, `**maps.googleapis.com**`.
