---
name: supabase-auth-and-sessions
description: "Supabase Auth in the Italy Itinerary app: email and password sign-up, sign-in, sign-out and password reset, Continue with Google (signInWithOAuth), supabase-js sessions, publishable vs secret keys, and verifying a user's token on a server."
---
# Supabase Auth and sessions

## Rules that never bend
- Browser and repo: only the **project URL** and the **publishable key** (`sb_publishable_...`, or the legacy
  `anon` JWT). Never the secret / `service_role` key, anywhere, including Netlify Functions.
- The app works signed out exactly as before. Sign-in is optional; the trip stays in `localStorage`.
- Authorization is never decided in the browser. A hidden button or an **Admin** label is cosmetic; RLS and
  server checks are the real lock.
- Never authorize from `user_metadata` / `raw_user_meta_data` (the user can edit it). Roles come from
  `public.profiles.role`.
- Every Netlify Function, on every request: verify the bearer token with the Auth server
  (`GET <url>/auth/v1/user`, like `getUser(jwt)`, or `getClaims`), then read the role, allow only what the role
  permits (admin actions: `super_admin`), and fail closed if Supabase can't be reached.

## How this app does it (`auth.js`)
- Loads the vendored, pinned `vendor/supabase-js/supabase-<version>.js` only when `config.js` is filled in.
- `createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true } })`.
- `signUp` (with `emailRedirectTo`), `signInWithPassword`, `signInWithOAuth({ provider: 'google', options: { redirectTo } })`,
  `resetPasswordForEmail` (same message whether or not the account exists), `PASSWORD_RECOVERY` → `updateUser({ password })`,
  `signOut({ scope: 'local' })`.
- Defer other Supabase calls out of `onAuthStateChange` with `setTimeout`.
- Map error `code`s to plain messages; all words live in `i18n.js` (keys `auth...`, read with `t()`), and go into the page with `textContent`.
- Redirect URLs (`here()` = origin + path) must be in Supabase > Authentication > URL Configuration.

## Test
- `knowledge/qa-engineer/examples/04-sign-in-stub.mjs`: real supabase-js, Supabase answered by stand-ins.
- `knowledge/supabase-auth-engineer/examples/03-function-guard.mjs`: token + role guard for functions.
- Setup outside the repo: `docs/setup-supabase-auth.md`.
