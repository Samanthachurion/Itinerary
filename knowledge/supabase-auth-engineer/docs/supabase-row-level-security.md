# Row Level Security

- Source: https://supabase.com/docs/guides/database/postgres/row-level-security
- Retrieved: 2026-11-29 (from the official docs source, github.com/supabase/supabase, apps/docs/content). Check the source if anything here looks out of date.

- "Enable RLS on every table in an exposed schema." Then "Once RLS is enabled, no data is accessible through the
  API when using a publishable key, until you create policies."
- **Grants first, then policies.** "Adding policies doesn't take those grants back." On existing projects a new
  `public` table starts with every privilege for `anon`, `authenticated`, `service_role`. Do
  `revoke all on table ... from anon, authenticated;` then grant back only what's needed. A missing grant gives
  error `42501` before any policy runs.
- Column-level grants (Postgres) limit which columns an update may touch: `grant update (display_name) on ...`.
  Revoke the table-level update first, or the column grant changes nothing.
- Policy shape: `create policy ... for select to authenticated using ( (select auth.uid()) = id );`
  Update needs `using` (which rows) and `with check` (what the row may become). Wrap `auth.uid()` in
  `(select ...)` for performance; index policy columns.
- `auth.uid()` is null for `anon`, so `auth.uid() = id` never matches signed-out requests.
- Don't use `user_metadata` in policies ("can be modified by authenticated end users").
- Security definer functions: "Set `search_path = ''`" and schema-qualify names. "A `security definer` function in an
  exposed schema is callable over the Data API" - revoke execute or keep it in a private schema.
- Views bypass RLS by default.
- Test allow and deny for select/insert/update/delete as `anon` and `authenticated` (the docs use
  `supabase test db`; this repo uses `examples/02-profiles-rls.mjs` with a local Postgres).
