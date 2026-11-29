# User profiles table with a sign-up trigger

- Source: https://supabase.com/docs/guides/auth/managing-user-data
- Retrieved: 2026-11-29 (from the official docs source, github.com/supabase/supabase, apps/docs/content). Check the source if anything here looks out of date.

- "For security, the Auth schema is not exposed in the auto-generated API." Make `public.profiles` with
  `id uuid ... references auth.users on delete cascade`, primary key `id`, and RLS on.
- "Only use primary keys as foreign key references" for Supabase-managed tables like `auth.users`.
- Trigger: `create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = ''`
  inserting `new.id` (and metadata) into `public.profiles`; `create trigger on_auth_user_created after insert on
  auth.users for each row execute procedure public.handle_new_user();`
- "If the trigger fails, it could block signups." Missing schema prefixes with an empty search_path cause
  `Database error saving new user`.
- "Don't insert the profile from the client after sign-up." No insert policy, so it fails anyway.
- `raw_user_meta_data` comes from the user (sign-up `options.data`, Google's `full_name`/`name`): fine for a
  display name, **never** for a role.
- This repo: `supabase/migrations/20261129120000_profiles.sql` (role `user` | `super_admin`, default `user`).
