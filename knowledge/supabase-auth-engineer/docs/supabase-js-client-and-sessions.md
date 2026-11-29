# supabase-js in the browser: client, sessions, verifying users

- Sources: https://supabase.com/docs/reference/javascript/initializing ,
  https://supabase.com/docs/guides/auth/sessions , and the JSDoc in @supabase/auth-js 2.119.2
  (GoTrueClient.d.ts: getSession, getUser, getClaims, onAuthStateChange).
- Retrieved: 2026-11-29 (from the official docs source, github.com/supabase/supabase, apps/docs/content). Check the source if anything here looks out of date.

- `createClient(url, publishableKey, { auth: { flowType, detectSessionInUrl, persistSession, autoRefreshToken } })`.
  In the browser, `persistSession` stores the session in localStorage (key `sb-<ref>-auth-token`).
- The UMD build (`dist/umd/supabase.js`) sets a global `supabase` with `createClient`. It uses no `eval`.
- Sessions: access token = short-lived JWT (5 min to 1 h); refresh token "never expire[s] but can only be used once".
  `autoRefreshToken` (default true) refreshes for you.
- Events: `INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`, `USER_UPDATED`, `PASSWORD_RECOVERY`.
  Don't await other Supabase calls inside the `onAuthStateChange` callback; defer with `setTimeout`.
- `signOut()` defaults to scope `global` (all devices); `{ scope: 'local' }` signs out only this browser.
- **Trust on the server:** `getSession()` "is considered low-level"; with insecure storage (cookies, request
  headers) the user "**must not be trusted**. Always verify the JWT using `getClaims()` or ... `getUser()`".
  `getUser(jwt)` asks the Auth server (`GET /auth/v1/user` with `apikey` + `Authorization: Bearer <jwt>`), so it
  also catches signed-out/revoked sessions. `getClaims(jwt)` verifies locally with asymmetric signing keys.
- Never authorize from `user_metadata`: "it can be modified by authenticated end users". Read the role from
  `public.profiles` (protected by RLS) or `app_metadata`.
