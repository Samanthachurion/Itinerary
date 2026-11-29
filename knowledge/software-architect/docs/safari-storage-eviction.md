# Safari (WebKit) storage limits and eviction

- Source: https://webkit.org/blog/14403/updates-to-storage-policy/
- Source: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Quota: "For a browser app, the origin quota is up to 60% of the total disk space."
- Eviction "can happen under a few conditions: when exceeding the overall quota, when the system is
  under storage pressure, or when the site has not been interacted with by the user for some time".
  WebKit deletes an origin's data as a whole, least-recently-used first.
- 7-day cap (Intelligent Tracking Prevention, Safari 13.1 / iOS 13.4 and later): ITP deletes "all of a
  website's script-writable storage after seven days of Safari use without user interaction on the site."
  (source: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)
- Home Screen web apps have "the same origin quota and overall quota as when it is opened in a browser app".
- `navigator.storage.persist()` asks for persistent storage; "WebKit currently grants a request based on
  heuristics like whether the website is opened as a Home Screen Web App." `navigator.storage.estimate()`
  gives usage and quota.

**For this app:** saved stops can disappear in Safari after a week without a visit. Offer an export/backup,
encourage installing to the Home Screen, and call `navigator.storage.persist()` where it helps.
