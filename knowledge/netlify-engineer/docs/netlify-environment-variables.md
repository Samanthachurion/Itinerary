# Environment variables

- Source: https://docs.netlify.com/build/environment-variables/overview/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Set in the Netlify UI, CLI, API or `netlify.toml` ("We recommend using the Netlify UI, CLI, or API, where
  possible, to avoid storing sensitive values in your repository").
- Scopes: Builds, Functions, Runtime, Post processing. Values can differ per deploy context (Production,
  Deploy Previews, Branch deploys, Preview server, Local development).
- Functions read them with `Netlify.env.get("NAME")` or `process.env.NAME`. Mark secrets as "Contains secret values".
- **Not available to static browser files** unless injected at build time. This app has no build step, so the
  Google key can't come from a Netlify variable; it comes from `config.js` or the in-app key box.
