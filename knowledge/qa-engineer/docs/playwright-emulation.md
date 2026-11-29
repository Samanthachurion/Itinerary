# Playwright: devices, dark mode, offline

- Source: https://playwright.dev/docs/emulation
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

```js
const { chromium, devices } = require('playwright');
const context = await browser.newContext({ ...devices['iPhone 13'] });          // phone
await browser.newContext({ viewport: { width: 1280, height: 1024 } });          // size
await browser.newContext({ colorScheme: 'dark', reducedMotion: 'reduce', forcedColors: 'active', contrast: 'more' });
await page.emulateMedia({ colorScheme: 'dark' });
await browser.newContext({ locale: 'it-IT', timezoneId: 'Europe/Rome' });
await context.setOffline(true);                                                  // offline
await browser.newContext({ geolocation: { latitude: 41.89, longitude: 12.49 }, permissions: ['geolocation'] });
```
(Offline is also a test option: `use: { offline: true }`.)
