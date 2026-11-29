# Netlify Blobs

- Source: https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Key/value storage for functions: `import { getStore } from "@netlify/blobs"`; `getStore("name")`.
- `set(key, value)`, `setJSON(key, obj)`, `get(key, { type: "json" })`; options like `onlyIfNew`, `metadata`.
- Site-wide stores (`getStore`) survive deploys; deploy-scoped stores (`getDeployStore`) follow a deploy.
- Eventual consistency by default (updates spread within 60 s); `{ consistency: "strong" }` when needed.
- Limits: store name ≤ 64 bytes, key ≤ 600 bytes, object ≤ 5 GB, metadata ≤ 2 KB.
- Would be the place for server-saved trips if the app ever syncs between devices (needs Functions; check Free-plan credits).
