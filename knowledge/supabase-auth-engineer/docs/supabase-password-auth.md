# Email and password sign-in, and password reset

- Source: https://supabase.com/docs/guides/auth/passwords
- Retrieved: 2026-11-29 (from the official docs source, github.com/supabase/supabase, apps/docs/content). Check the source if anything here looks out of date.

## Sign up and sign in
- "Email authentication is enabled by default." Hosted projects require email confirmation by default.
- `supabase.auth.signUp({ email, password, options: { emailRedirectTo } })`. The redirect URL "must be
  configured as a Redirect URL" in the dashboard (Authentication > URL Configuration). Without one, the user goes
  to the Site URL.
- With confirmations on, `signUp` returns a user but **no session**; the user must click the email link first.
- `supabase.auth.signInWithPassword({ email, password })` returns `{ data: { user, session }, error }`.
- Flows: "The implicit flow is the default in JavaScript". PKCE adds a code exchange so tokens don't travel in
  the URL; this app sets `flowType: 'pkce'`.

## Resetting a password
- "To prevent user enumeration, `resetPasswordForEmail()` doesn't reveal whether an account exists for the given
  email address." Show the same message either way.
- Step 1: `supabase.auth.resetPasswordForEmail(email, { redirectTo })`; `redirectTo` must be in the redirect URLs.
- Step 2: on the page the link opens, "Collect the user's new password and call `updateUser`":
  `supabase.auth.updateUser({ password })`.
- In the browser client, the link's session triggers the `PASSWORD_RECOVERY` event in `onAuthStateChange`; open
  the "new password" view on that event. With PKCE the link only works in the browser that asked for it (the code
  verifier is stored there).

## Error codes this app maps to messages
`invalid_credentials`, `email_not_confirmed`, `weak_password`, `same_password`, `over_email_send_rate_limit`,
`over_request_rate_limit`, `email_address_invalid`, `validation_failed`, `signup_disabled`, `provider_disabled`
(see https://supabase.com/docs/guides/auth/debugging/error-codes). Network failures are `AuthRetryableFetchError`.
