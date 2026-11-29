# Playwright: service workers

- Source: https://playwright.dev/docs/service-workers
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Option `serviceWorkers: 'allow'` (default) or `'block'`.
- Wait for one: `const sw = context.waitForEvent('serviceworker'); await page.goto(...); await sw;`
  The event fires before the worker controls the page; wait for `controllerchange` or check
  `(await navigator.serviceWorker.getRegistration()).active?.state === 'activated'`.
- Requests made by the service worker are seen on the BrowserContext and routable with `context.route()`;
  page requests answered by the worker have `response.fromServiceWorker() === true` and aren't routable by `page.route`.
