-- Stand-in for the parts of Supabase that the profiles migration needs, so it can be tested in a
-- plain local Postgres: the anon/authenticated/service_role roles, auth.users and auth.uid().
-- Supabase's real auth.uid() reads the "sub" claim of the request's JWT; here it reads a setting.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase's default: new tables in public start with every privilege granted to the app roles.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
