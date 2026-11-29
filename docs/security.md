# Security

How the Italy Itinerary app protects its users and keys. Owner: `security` (Bruno). Decisions behind these rules
are in `docs/decisions.md`; Bruno's reference notes are in `knowledge/security/`.

## Keys

| Key | Where it may live | Protection |
|---|---|---|
| Google Maps key | `config.js` or the user's browser | Restricted in Google Cloud to the site's address and to the three APIs; quota and budget alert |
| Supabase project URL | `config.js` | Public by design |
| Supabase **publishable** key | `config.js` | Public by design; Row Level Security limits what it can reach |
| Supabase **secret** / `service_role` key | **Nowhere.** Not in the repo, not in Netlify, not in functions | `auth.js` refuses one; rotate in Supabase if ever exposed |
| Google OAuth client secret | Only in Supabase (Google provider settings) | Never in this repo |

Check before every commit: `git grep -nE "sb_secret_[A-Za-z0-9]{10,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ"` finds nothing.

## Sign-in (Supabase Auth)

- **Authorization is in the database and on servers, never in the browser.** Hiding a button or showing an
  **Admin** label is cosmetic.
- **Roles:** `public.profiles.role` is `user` or `super_admin`. Users can read only their own row and change only
  `display_name` (column grant). A trigger also rejects role changes from the app roles, in case a grant is
  widened by mistake. `super_admin` is granted only in the Supabase SQL Editor. Tested by
  `knowledge/supabase-auth-engineer/examples/02-profiles-rls.mjs` against a real local Postgres.
- **Never trust `user_metadata`** (the user can edit it) for any permission.
- **Admin features** (none exist today) are only for `super_admin`.
- **Netlify Functions** (none exist today): every function verifies the bearer token with Supabase Auth and reads
  the role from `profiles` on every request, then fails closed. Reference: `knowledge/supabase-auth-engineer/examples/03-function-guard.mjs`.
- **Sessions** are stored by supabase-js in `localStorage`. Any script running on the page could read them, so
  script injection now also means account takeover. That makes `esc()` / `textContent` and the CSP below more
  important. `auth.js` uses only `textContent`.
- **PKCE flow:** sign-in codes, not tokens, come back in the address bar, and supabase-js removes them.
- **No account enumeration:** **Forgot password?** shows the same message whether or not the account exists, and
  sign-up shows "Check your email" either way.
- Third-party code: supabase-js is a vendored, pinned copy with its SHA-256 in `vendor/supabase-js/README.md`.

## Content Security Policy (recommended `_headers`)

The live site doesn't send a CSP yet. The tested policy is `knowledge/security/examples/02-_headers`; the
sign-in tests (`knowledge/qa-engineer/examples/04-sign-in-stub.mjs`) run under it with no violations. With
sign-in, `connect-src` includes `https://*.supabase.co` (narrow it to your project's host once known).
`script-src` stays `'self' https://maps.googleapis.com` because supabase-js is served from this site.
Adding `_headers` to the live site is a separate change for `netlify-engineer` and `security`, tested with the
real Google Maps key first in `Content-Security-Policy-Report-Only` mode.

## Escaping

Every value put into the page with `innerHTML` goes through `esc()`; prefer `textContent`. Place names, notes,
pasted lists, search results and profile names are all untrusted.
