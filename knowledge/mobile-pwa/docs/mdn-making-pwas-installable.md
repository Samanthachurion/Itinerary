# Making PWAs installable

- Source: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- "For a web app to be a PWA it must be installable, and for it to be installable it must include a manifest."
  Link it in `<head>`: `<link rel="manifest" href="manifest.json" />` (every page).
- Chromium browsers require: `name` or `short_name`; `icons` with a 192px and a 512px icon; `start_url`;
  `display` and/or `display_override`; `prefer_related_applications` false or absent.
- Secure context: served over `https`, or from `localhost` / `127.0.0.1`.
- Service worker: "While not a requirement for a PWA to be installable, many PWAs use service workers to provide an offline experience."
- Where install works: Chromium desktop; Safari on macOS Sonoma (Safari 17)+ "Add to Dock"; Firefox desktop
  doesn't install from a manifest. Android: Chrome and Samsung Internet install as WebAPKs, others add shortcuts.
  iOS: up to 16.3 only Safari; "On iOS 16.4 and later, PWAs can be installed from the Share menu in Safari,
  Chrome, Edge, Firefox, and Orion."
