# Set up sign-in (Supabase Auth and Google)

The app works without any of this: until `config.js` has your Supabase settings, there is no **Sign in**
button and nothing changes. Do these steps when you're ready. Allow about 30 minutes.

You need: a Supabase account (https://supabase.com), a Google Cloud account (https://console.cloud.google.com),
and access to edit `config.js` in this repo.

## 1. Create the Supabase project

1. In Supabase, click **New project**. Pick a name (for example *italy-itinerary*), a strong database password
   (keep it in your password manager) and a region close to you (for example *Central EU (Frankfurt)*).
2. Wait until the project is ready.
3. Open **Project Settings > API Keys**. Copy:
   - the **Project URL** (looks like `https://abcdefghijkl.supabase.co`; also on **Project Settings > Data API**),
   - the **Publishable key** (starts with `sb_publishable_`). If you only see legacy keys, use the **anon** key.
4. Do **not** copy the **secret** key or the legacy **service_role** key. The app never needs it, and anyone
   who sees it controls your whole database. If one is ever exposed, rotate it on this page.

## 2. Create the profiles table

1. Open **SQL Editor > New query**.
2. Paste the whole of `supabase/migrations/20261129120000_profiles.sql` from this repo.
3. Click **Run**. It should say *Success. No rows returned*.
4. Check: **Table Editor** shows `profiles`, and it has the **RLS enabled** label.

## 3. Email sign-in settings

1. Open **Authentication > Sign In / Providers**. **Email** is on by default. Keep **Confirm email** on.
2. Set **Minimum password length** to **8** (the app asks for at least 8).
3. Optional but recommended for real use: **Authentication > Emails > SMTP Settings** with your own email
   provider. Supabase's built-in email sender is limited to a few emails an hour and is meant for testing.

## 4. Site address and redirect URLs

Open **Authentication > URL Configuration**.

1. **Site URL:** `https://itineraryit.netlify.app`
2. **Redirect URLs**, add each:
   - `https://itineraryit.netlify.app/`
   - `http://localhost:8000/` (for testing on your computer with `python3 -m http.server 8000`)
   - Optional, for Netlify deploy previews: `https://**--itineraryit.netlify.app/**`
3. Click **Save**.

## 5. Google Cloud: the sign-in client

In https://console.cloud.google.com, select a project (the one with your Google Maps key is fine, or create one).

1. Open **Google Auth Platform** (https://console.cloud.google.com/auth/overview). If asked, click **Get started**:
   app name *Italy Itinerary*, your support email, audience **External**, your contact email, then **Create**.
2. **Audience:** while the app is in *Testing*, add yourself and your travel buddies under **Test users**, or click
   **Publish app** to let anyone with a Google account sign in.
3. **Data Access:** click **Add or remove scopes** and make sure `openid`, `.../auth/userinfo.email` and
   `.../auth/userinfo.profile` are selected. Save. Don't add other scopes.
4. **Branding (optional):** app name, logo, home page `https://itineraryit.netlify.app`. This replaces the
   Supabase address on Google's consent screen after Google verifies it (can take a few business days).
5. **Clients > Create client**, Application type **Web application**, name *Italy Itinerary web*.
   - **Authorized JavaScript origins:** `https://itineraryit.netlify.app` and `http://localhost:8000`
   - **Authorized redirect URIs:** your Supabase callback URL, `https://<your-project-ref>.supabase.co/auth/v1/callback`.
     Copy it exactly from Supabase **Authentication > Sign In / Providers > Google** (it's shown there).
   - Click **Create**. Copy the **Client ID** and **Client secret**.
6. Remove `http://localhost:8000` from the origins once you've finished testing on your computer.

## 6. Turn on Google in Supabase

1. Supabase: **Authentication > Sign In / Providers > Google**. Turn it on.
2. Paste the **Client ID** and **Client secret** from step 5. Click **Save**.
   (This Google client secret stays in Supabase. It never goes in this repo.)

## 7. Put the URL and publishable key in the app

1. Edit `config.js`:
   ```js
   window.SUPABASE_URL = "https://<your-project-ref>.supabase.co";
   window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_...";
   ```
2. Commit and push to `main` (or ask the team to). Netlify redeploys. These two values are meant to be public.

## 8. Try it

1. Open https://itineraryit.netlify.app. A **Sign in** button appears at the top right.
2. **Create an account** with your email, open the confirmation email, click the link. You're back in the app.
3. Sign out, then **Continue with Google**.
4. **Forgot password?**: open the email link in the same browser, then choose a new password.

## 9. Make yourself super_admin

Only you can do this, by hand. Nobody can do it from the app.

1. Sign in to the app once (so your profile exists).
2. Supabase **SQL Editor > New query**, run, with your own email:
   ```sql
   update public.profiles set role = 'super_admin' where email = 'you@example.com';
   select email, role from public.profiles;
   ```
3. Reload the app and open **Account**: it shows an **Admin** label. (The label is display only; admin features
   are protected by the database and server checks, see `docs/decisions.md`.)

To remove it: `update public.profiles set role = 'user' where email = '...';`

## If something goes wrong

| What you see | Fix |
|---|---|
| No **Sign in** button | `config.js` is empty, the URL doesn't start with `https://`, or it holds a secret key (the browser console says so). |
| Google says `redirect_uri_mismatch` | The Supabase callback URL in Google Cloud (step 5) isn't exactly right. |
| Back from Google with "Google sign-in didn't finish" | Google provider off or wrong secret (step 6), or you're not a test user (step 5.2). |
| Email link: "That link didn't work" | It expired, was used already, or was opened in another browser. Ask for a new one in the same browser. |
| Email link opens `localhost:3000` | Site URL not set (step 4). |
| "Database error saving new user" when signing up | The SQL in step 2 was changed or only partly run. Run the whole file again. |
| Few or no emails arrive | Built-in email limit; set up SMTP (step 3.3). |
