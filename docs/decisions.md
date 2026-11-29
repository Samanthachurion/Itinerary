# Decisions

Project decisions for the Italy Itinerary app. Each one has the date, what was decided and why.
Agents follow these unless a newer decision replaces them.

The original decisions were made for a weather app. They are recorded here in the form that
applies to this app.

## 2026-11-29: No server proxy for Google Maps lists. Link out to Google Maps instead.

- **Decision:** The app does not run a server helper (such as a Netlify Function) that reads
  Google Maps shared lists or other Google pages for it. To bring in a saved list, the user copies
  it in Google Maps and pastes it into **Import a Google Maps list**. To see a place's details,
  reviews or opening hours, the app links out to Google Maps.
- **Why:** Google has no official way for other sites to read saved lists. A proxy would depend
  on Google pages that are not meant for other apps, could break without warning, and would add a
  server to look after. *(Originally: "No rip-current proxy. Link out to the National Weather
  Service instead.")*

## 2026-11-29: Approved changes go straight to `main`

- **Decision:** Once a change passes QA, it is committed and pushed straight to `main`, without a
  pull request. Netlify deploys `main` to itineraryit.netlify.app.
- **How:** Small, clear commits. Undo a change with a new revert commit. Never rewrite or
  force-push `main`. The orchestrator makes the commit after `qa-engineer` passes it.

## 2026-11-29: Stay on the Netlify Free plan for now

- **Decision:** The site stays on Netlify's Free plan.
- **What this means:** Keep the app a static site with no build step, and avoid features that
  need a paid plan or use up the Free plan's monthly limits (for example heavy Netlify Functions
  use). `netlify-engineer` checks Netlify's current plan limits before adding anything server-side.

## 2026-11-29: Use a fine-grained personal access token if a GitHub token is ever needed

- **Decision:** If the app or its tools ever need to write to GitHub, use a **fine-grained**
  personal access token. Limit it to the `Samanthachurion/Itinerary` repository with only the
  permissions needed (for commits: *Contents: Read and write*), give it an expiry date, and keep it
  in Netlify's environment variables, never in the code.
- **Today:** Not used. This app has no Agent Console and nothing that writes to GitHub.
  *(Originally decided for the weather app's Agent Console, which commits to GitHub from Netlify
  Functions.)*

## 2026-11-29: Travel buddies get a link to a copy of the trip

- **Decision:** The app is for the user and their travel buddies. Sharing is a link that carries the
  whole trip; opening it gives the recipient their own copy. No shared live trip and no server.
- **Why:** Works on the static site and the Netlify Free plan, and keeps every person's edits separate.
  A live shared trip would need Netlify Functions and storage (see the Netlify engineer's notes).

## 2026-11-29: Spanish and English, matching the phone's language

- **Decision:** The interface is available in Spanish and English with a switch. It starts in the
  device's language (Spanish if the phone is in Spanish, otherwise English) and remembers the user's choice.

## 2026-11-29: Split app.js into i18n.js and store.js before adding Spanish

- **Decision:** The words the app shows live in `i18n.js` and are read with `t(key)`. Everything saved
  in the browser goes through `Store` in `store.js`; nothing else touches `localStorage`. `index.html`
  loads `config.js`, `i18n.js`, `store.js`, `app.js` as plain `<script>` tags (no modules, no build step).
  The split itself changed no behaviour, storage format or keys. The one fix: saved data that isn't a
  list now loads as an empty trip instead of breaking the page, and the saved text is not deleted.
- **Why:** Proposed by `software-architect` and approved by the user. Spanish needs one place for all
  the text, and checking saved stops and versioned migrations need one place for saved data.
- **Next:** Text in `index.html` still needs to move into `i18n.js` when the language switch is built.

## 2026-11-29: Optional sign-in with Supabase Auth

- **Decision:** People can create an account and sign in with email and password (sign up, sign in, sign out,
  forgot password) or **Continue with Google** (`signInWithOAuth({ provider: 'google' })`), through Supabase Auth.
- **Signed out stays the default.** The app works exactly as before without signing in, and the trip stays saved
  in this browser (`localStorage`) either way. Signing in doesn't copy the trip anywhere yet. If `config.js` has
  no Supabase settings, no sign-in code is loaded at all.
- **Why:** The user asked for accounts and an admin role. Optional sign-in adds that without breaking the
  quick, no-account use on a phone in Italy.
- **Text and storage:** sign-in text lives in `i18n.js` (keys starting with `auth`). One exception to "only
  `Store` touches `localStorage`": supabase-js saves its own session under `sb-<project-ref>-auth-token`.
- **Owner:** `supabase-auth-engineer` (Livia), reviewed by `security`. Setup steps: `docs/setup-supabase-auth.md`.

## 2026-11-29: Only the Supabase project URL and publishable key; never the secret key

- **Decision:** The app and the repo use only the Supabase **project URL** and the **publishable key**
  (`sb_publishable_...`, or the legacy `anon` key). The **secret** / `service_role` key is never used:
  not in `config.js`, not in the repo, not in Netlify environment variables, not in Netlify Functions.
- **Why:** The publishable key is safe in a web page because Row Level Security limits what it reaches. The
  secret key bypasses Row Level Security, so anyone who saw it would own the database. `auth.js` refuses to
  start if it is given a secret key.

## 2026-11-29: Roles live in `public.profiles`; only `super_admin` may use admin features

- **Decision:** Every account has a row in `public.profiles` (created by a trigger on sign-up) with
  `role` = `user` (default) or `super_admin`. Row Level Security lets people read only their own row and change
  only their display name; nobody can change a role from the app. `super_admin` is granted only by hand in the
  Supabase SQL Editor. SQL: `supabase/migrations/20261129120000_profiles.sql`.
- **Binding rule for admin features:** Any admin page or action (for example an Agents page, chatting with
  agents, or approving changes, as in the user's other app) is open **only to `super_admin`**. Hiding a button in
  the browser is cosmetic; the real check is in the database (RLS) or on the server.
- **Today:** this app has no admin pages. The **Admin** label on a `super_admin` account is display only.

## 2026-11-29: Every Netlify Function checks the Supabase token and role on every request

- **Decision:** If this app ever adds Netlify Functions, each one, on **every** request: reads
  `Authorization: Bearer <access token>`, verifies it with the Supabase Auth server (`GET /auth/v1/user`, which
  is what `getUser(token)` does; or `getClaims`), reads the caller's role from `public.profiles` as that user
  (publishable key, so RLS applies), allows only the roles the action needs (`super_admin` for admin actions),
  and refuses if Supabase can't be reached. Never trust a role sent by the browser or found in `user_metadata`.
- **Reference code:** `knowledge/supabase-auth-engineer/examples/03-function-guard.mjs` (tested).
- **Today:** the app has no Netlify Functions.

## 2026-11-29: Load supabase-js from a vendored, pinned file

- **Decision:** The official browser build of supabase-js 2.119.2 is copied into `vendor/supabase-js/` (with
  its MIT license, version and SHA-256 in the README there) and loaded by `auth.js` only when Supabase is set up.
  No npm install, no build step, no third-party script host.
- **Why:** A copy we serve ourselves can't change under us or be swapped by a CDN, keeps `script-src 'self'` in the
  Content Security Policy, and keeps the site static. The cost: about 220 KB, downloaded only when sign-in is
  set up; updating is a manual, reviewed copy (steps in `vendor/supabase-js/README.md`).
- **Content Security Policy:** when `_headers` is added, `connect-src` must include `https://*.supabase.co`
  (or the project's exact host). See `docs/security.md`.

## 2026-11-29: Sign-in doesn't change "stay static, Free plan"

- **Decision:** Supabase Auth runs on Supabase, called straight from the browser. The site stays static on
  Netlify's Free plan with no functions and no build step. Supabase's own plan and limits are the user's choice
  in their Supabase account.

See `docs/personalization.md` for all of the user's preferences.
