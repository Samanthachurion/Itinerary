# Playwright Page API used in our tests

- Source: https://playwright.dev/docs/api/class-page
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- `page.addInitScript(fn | { path })`: "evaluated after the document was created but before any of its scripts
  were run". Use it to seed `localStorage` (e.g. a test Google key).
- `page.on('pageerror')`: "Emitted when an uncaught exception happens within the page." Fail the test on any.
- `page.on('console')` for console messages (e.g. CSP violations).
- `page.screenshot({ path, fullPage })`.
- `page.waitForFunction(fn, arg)`: resolves when `fn` returns truthy; use for "message says Added…".
