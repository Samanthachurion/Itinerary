# Example: install support on iPhone and Android

**Add to `<head>`:**
```html
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#009246">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

**Install hint, shown only where it helps:**
- Android/Chromium: listen for `beforeinstallprompt`, keep the event, show an **Install app** button, call
  `prompt()` on click (see `docs/webdev-custom-install-prompt.md`).
- iPhone/iPad: no install prompt exists. If not already standalone
  (`matchMedia('(display-mode: standalone)').matches || navigator.standalone`), show a one-time tip:
  "To keep your trip on this iPhone, tap Share, then **Add to Home Screen**."
- Never show either hint when already installed, and let people dismiss it for good.

**Why it matters here:** Safari can delete a site's saved data after 7 days of Safari use without a visit
(see the architect's storage notes). Installing to the Home Screen helps keep the trip and lets the app ask for persistent storage.
