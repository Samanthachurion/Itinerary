---
name: netlify-hosting
description: "Deploy and run the Italy Itinerary app on Netlify (Free plan): Git deploys from main, previews, headers, rollbacks."
---
# Netlify hosting

## Current setup
- Site: https://itineraryit.netlify.app, connected to GitHub `Samanthachurion/Itinerary`.
- Build command: empty. Publish directory: repo root. Production branch: `main`.
- Plan: **Free** (see `docs/decisions.md`): 300 credits a month for deploys, compute, bandwidth and
  requests. When the limit is hit, every project on the account pauses until next month. Stay static.

## Files Netlify reads
- `_headers` for security headers and caching (e.g. `sw.js` with `Cache-Control: no-cache`).
- `_redirects` or `netlify.toml` only if needed. Keep config minimal.
- Make sure only site files are published. Docs and `.claude/` are harmless text, but anything
  secret must never be in the repo.

## Releases
- Pushing to `main` deploys to production. Branch pushes can get deploy previews if enabled.
- After a deploy: open the site, check the console, check the map loads with the key, and run a
  quick smoke test (add a stop, reload).
- Rollback: Netlify → Deploys → pick the last good deploy → "Publish deploy". Then fix forward
  with a revert commit on `main`.
- When the site address changes (custom domain, new previews), add it to the Google key's allowed
  referrers.
