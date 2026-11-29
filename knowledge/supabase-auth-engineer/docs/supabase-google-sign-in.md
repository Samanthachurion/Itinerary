# Continue with Google (signInWithOAuth)

- Source: https://supabase.com/docs/guides/auth/social-login/auth-google
- Also: https://supabase.com/docs/guides/auth/redirect-urls
- Retrieved: 2026-11-29 (from the official docs source, github.com/supabase/supabase, apps/docs/content). Check the source if anything here looks out of date.

## Code (web)
```js
supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } })
```
"The user will be taken to Google's consent screen, and finally redirected to your app". With PKCE, supabase-js
exchanges the `?code=` itself when `detectSessionInUrl` is true and then removes it from the address bar.

## Google Cloud setup (Google Auth Platform console)
1. Audience, Data Access (Scopes) and Branding at https://console.cloud.google.com/auth/overview.
   Scopes: `openid` (add manually), `.../auth/userinfo.email`, `.../auth/userinfo.profile` (default).
2. Clients > Create client > **Web application**.
3. **Authorized JavaScript origins**: the app's URL (`https://itineraryit.netlify.app`), plus
   `http://localhost:<port>` while developing ("remove this when your application goes into production").
4. **Authorized redirect URIs**: the Supabase callback URL shown on the dashboard's Google provider page
   (`https://<project-ref>.supabase.co/auth/v1/callback`).
5. Copy the Client ID and Client Secret into Supabase: Authentication > Sign In / Providers > Google.
   The client secret lives only in Supabase, never in this repo.
- Without a custom domain, users see `<project-id>.supabase.co` on the consent screen; branding verification
  "may take a few business days".

## Redirect URLs (Supabase > Authentication > URL Configuration)
- Site URL = production URL. "This setting is critical for email confirmations and password resets."
- `redirectTo` "should match the Redirect URLs list". Wildcards: `*` (no separators), `**` (anything).
  For Netlify previews: `https://**--<site>.netlify.app/**`. Prefer exact URLs in production.
