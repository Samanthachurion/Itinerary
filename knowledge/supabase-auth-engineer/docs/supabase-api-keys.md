# API keys: publishable only in the browser

- Source: https://supabase.com/docs/guides/getting-started/api-keys
- Retrieved: 2026-11-29 (from the official docs source, github.com/supabase/supabase, apps/docs/content). Check the source if anything here looks out of date.

| Where the code runs | Key | Because |
|---|---|---|
| Anything you ship: browser, app, script | **Publishable** (`sb_publishable_...`, legacy `anon` JWT) | "Anyone can read it, so it only reaches what Row Level Security allows" |
| Anything you control: server, Edge Function | Secret (`sb_secret_...`, legacy `service_role` JWT) | "It bypasses Row Level Security, so it must never leave your control" |

- Publishable key + signed-in user = Postgres role `authenticated`; signed out = `anon`; secret = `service_role`
  (`BYPASSRLS`).
- "If a tool, tutorial, or AI assistant tells you to copy a long key that begins with `eyJ`, it was written for
  the legacy keys."
- **This project's rule (docs/decisions.md):** only the project URL and the publishable key, in `config.js` and
  (later) Netlify environment variables. The secret key is never used, not even in Netlify Functions.
  `auth.js` refuses `sb_secret_` keys and legacy JWTs whose role is `service_role`. A leaked secret key must be
  rotated in Project Settings > API Keys.
