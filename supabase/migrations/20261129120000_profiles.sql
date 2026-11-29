-- Profiles for Italy Itinerary accounts (Supabase Auth).
-- Run once in the Supabase dashboard: SQL Editor > New query > paste this file > Run.
-- See docs/setup-supabase-auth.md. Safe to read: it contains no keys.
--
-- What it does
--   * public.profiles: one row per user in auth.users, removed when the user is deleted.
--   * role is 'user' by default. 'super_admin' is given only by hand in the SQL Editor
--     (see the end of this file). Nobody can change a role from the app.
--   * Row Level Security: a signed-in user can read and update only their own row,
--     and can change only display_name. No inserts or deletes from the app.
--   * A trigger creates the profile when someone signs up (email or Google).
-- Sources: https://supabase.com/docs/guides/auth/managing-user-data
--          https://supabase.com/docs/guides/database/postgres/row-level-security

create table if not exists public.profiles (
  id uuid not null primary key references auth.users (id) on delete cascade,
  email text,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  role text not null default 'user' check (role in ('user', 'super_admin')),
  created_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per Italy Itinerary account. role is changed only by an admin in the SQL Editor.';

-- 1. Row Level Security on, then grants: revoke everything from the app roles,
--    and give back only what the app needs. Policies alone don't remove grants.
alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
-- Column-level grant: signed-in users may update display_name and nothing else.
-- An update that touches role, id, email or created_at fails with "permission denied".
grant update (display_name) on table public.profiles to authenticated;

-- 2. Policies. auth.uid() is null for signed-out requests, so they match no rows.
drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
on public.profiles for select
to authenticated
using ( (select auth.uid()) = id );

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using ( (select auth.uid()) = id )
with check ( (select auth.uid()) = id );
-- No insert or delete policies: the trigger below creates rows, and deleting the
-- user in Authentication > Users removes the row (on delete cascade).

-- 3. Second lock on role: even if a grant is widened by mistake later, the app roles
--    can never change role. Only the SQL Editor (postgres) or a server with the secret key can.
create or replace function public.profiles_keep_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and current_user in ('anon', 'authenticated') then
    raise exception 'role can only be changed by an administrator'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_keep_role on public.profiles;
create trigger profiles_keep_role
  before update on public.profiles
  for each row execute function public.profiles_keep_role();

-- 4. Create the profile when a user signs up. security definer so it can insert past RLS;
--    search_path is empty, so every name is schema-qualified.
--    The role is never taken from sign-up data: raw_user_meta_data is set by the user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- These functions are only for the triggers; nobody needs to call them over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.profiles_keep_role() from public, anon, authenticated;

-- 5. Profiles for accounts that existed before this file was run.
insert into public.profiles (id, email)
select u.id, u.email from auth.users u
on conflict (id) do nothing;

-- Make yourself super_admin (run separately, by hand, with your own email):
--   update public.profiles set role = 'super_admin' where email = 'you@example.com';
-- Check it:
--   select email, role from public.profiles;
