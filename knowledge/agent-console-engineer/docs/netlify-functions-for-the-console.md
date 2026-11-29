# Netlify Functions as the console uses them

- Source: https://docs.netlify.com/build/functions/get-started/
- Source: https://docs.netlify.com/build/functions/configuration/
- Source: https://www.netlify.com/pricing/
- Retrieved: 2026-11-29 via `knowledge/netlify-engineer/docs/` (docs.netlify.com wasn't reachable from the build sandbox),
  plus what netlify-cli 27.20.1 did when the functions were built locally. Check the sources if anything looks out of date.

- Format: `export default async (req, context) => new Response(...)` with `export const config = { path: "/api/..." }`.
  Files in `netlify/functions/`; shared code lives outside it (`netlify/lib/`) so it isn't treated as a function.
- **Synchronous execution limit: 60 seconds** (not configurable). The chat function stops starting model calls after
  34 s and aborts any call at 52 s.
- `netlify.toml` `[functions] included_files` bundles extra files. Built locally with `netlify build --offline`, each zip
  held the bundled function at `netlify/functions/<name>.mjs` and the included `.claude/` and `knowledge/` files at the
  same relative paths, so `netlify/lib/agents.mjs` finds them two folders up from the function file. JSON imported with
  `with { type: "json" }` (the model map) is inlined.
- The local build's manifest marked the functions `invocationMode: "stream"`, so streamed `Response` bodies are possible;
  the console doesn't stream yet (the 60-second limit is the same either way, as far as the notes say).
- Free plan: 300 credits a month for deploys, compute, bandwidth and requests; at the limit "all projects on your account
  will be paused". Every approved change is a production deploy; every chat message is a function call.
- Environment variables are read with `Netlify.env.get()` or `process.env`; mark keys "Contains secret values" and give
  them the Functions scope.
