# Netlify Functions: format and limits

- Source: https://docs.netlify.com/build/functions/configuration/
- Source: https://docs.netlify.com/build/functions/get-started/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

Used by the Agent Console since 2026-11-29 (`netlify/functions/`, see `docs/decisions.md`). The rest of the site stays static.
- Folder `netlify/functions/`. Handler: `export default async (req, context) => new Response("…")`, with
  `export const config = { path: "/hello" }` (https://docs.netlify.com/build/functions/get-started/).
- Defaults: memory 1024 MB (configurable); **synchronous execution limit 60 seconds** (not configurable);
  **background execution limit 15 minutes**; background request/response payload 256 KB.
- Edge Functions have separate limits (code size 20 MB compressed): https://docs.netlify.com/build/edge-functions/limits/
