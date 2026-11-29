# Agent knowledge

Each agent in `.claude/agents/` has a folder here, `knowledge/<agent-name>/`, that it reads before answering:

- `docs/`: reference notes taken from official documentation. Every note starts with its source link and
  the date it was retrieved.
- `examples/`: two or three small worked examples that show what good looks like.

Examples ending in `.mjs` run against the real app code. Run them all from the repo root:

```bash
bash knowledge/run-examples.sh
```

They need Node 18+ and Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).
Shared helpers live in `knowledge/_tools/`. No example calls a real outside service: Google, Photon and
Nominatim are always replaced with stand-ins.

When official docs change, update the note, its retrieval date, and any example that depends on it.
