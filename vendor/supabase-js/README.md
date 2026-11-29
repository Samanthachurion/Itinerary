# supabase-js (vendored)

The official browser build of [supabase-js](https://github.com/supabase/supabase-js), copied here so the
app needs no build step, no npm install and no third-party script host.

| | |
|---|---|
| Package | `@supabase/supabase-js` |
| Version | 2.119.2 (pinned) |
| File | `supabase-2.119.2.js`, from the npm package's `dist/umd/supabase.js` |
| SHA-256 | `8816af04d9915dbba1882d6f84f0b402dc40268063a63d9c66d24f52f371c263` |
| License | MIT (`LICENSE`) |
| Fetched | 2026-11-29 from https://registry.npmjs.org/@supabase/supabase-js/2.119.2 |

`auth.js` loads it only when `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are set in `config.js`.

## Updating
1. Download the new version: `npm pack @supabase/supabase-js@<version>` (in a scratch folder, not the repo).
2. Copy `package/dist/umd/supabase.js` here as `supabase-<version>.js`, delete the old file, and change the
   file name in `auth.js` (`SUPABASE_JS`).
3. Update the version, SHA-256 (`sha256sum`) and date above.
4. Run `bash knowledge/run-examples.sh`; the sign-in tests use this file.
