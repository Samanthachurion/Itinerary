---
name: supabase-row-level-security
description: "Supabase Postgres Row Level Security for the Italy Itinerary app: grants then policies, the profiles table and its sign-up trigger, protecting the role column, security definer functions, and testing policies in a local Postgres."
---
# Supabase Row Level Security

## Every table in `public`
1. `alter table ... enable row level security;`
2. `revoke all on table ... from anon, authenticated;` (policies don't remove default grants), then grant back
   only what the app needs. Use column grants (`grant update (col) ...`) to fence columns.
3. One policy per operation, `to authenticated`, using `(select auth.uid()) = <owner column>`; updates need both
   `using` and `with check`. No policy = no access.
4. Test allow and deny for `anon` and `authenticated` on select/insert/update/delete.

## The profiles table (`supabase/migrations/*_profiles.sql`)
- `id` → `auth.users(id) on delete cascade`; `role text not null default 'user' check (role in ('user','super_admin'))`.
- Created only by the `on_auth_user_created` trigger (`security definer set search_path = ''`, schema-qualified
  names, execute revoked from app roles). Never from the client.
- Users read their own row and may update only `display_name`. `role` is locked twice: no column grant, and the
  `profiles_keep_role` trigger rejects role changes by `anon`/`authenticated`.
- `super_admin` is granted only by hand in the SQL Editor:
  `update public.profiles set role = 'super_admin' where email = '...';`
- Future admin-only tables: policies that check the caller's role through a `security definer` helper in a
  non-exposed schema, never through `user_metadata`.

## Test
`node knowledge/supabase-auth-engineer/examples/02-profiles-rls.mjs` runs the real migration in a throwaway
local Postgres with a stand-in `auth` schema and checks every rule. Add a case for every new policy.
