# Italy Itinerary

A trip planner for Italy at https://itineraryit.netlify.app. You add places, and the app finds them
on a Google map, groups them by city and orders each city's stops so each next stop is the closest
one left. It also suggests places as you type and imports a pasted Google Maps list.

- Plain HTML, CSS and JavaScript (`index.html`, `style.css`, `config.js`, `i18n.js`, `store.js`,
  `app.js`). No framework, no build step, no npm packages in the app. `i18n.js` holds the words the
  app shows (`t(key)`), `store.js` everything saved in the browser (`Store`); `index.html` loads them
  in that order as plain `<script>` tags.
- Google Maps JavaScript API, Geocoding and Places (New) when a key is set; the free Photon and
  Nominatim searches otherwise.
- Stops are saved in the browser (`localStorage`).
- Optional sign-in with Supabase Auth (`auth.js`, `vendor/supabase-js/`, `supabase/migrations/`). Use only the
  Supabase project URL and publishable key, never the secret key. The app works signed out.
- Run locally: `python3 -m http.server 8000` in the repo root, then open http://localhost:8000.

## Decisions and preferences

Read `docs/personalization.md` (who uses the app and how) before designing anything. Follow `docs/decisions.md`. In short: no server proxy for Google Maps lists (import by paste, link
out to Google Maps); approved changes go straight to `main`; stay on Netlify's Free plan; use a
fine-grained personal access token if a GitHub token is ever needed.

## The expert team

The project has a team of expert subagents in `.claude/agents/`, each loaded with its skills from
`.claude/skills/` through its `skills:` field. Roles, jobs and the skills table are in
`docs/expert-roster.md`; names, models and personalities in `docs/agent-brains.md`.

| Agent | Name · model | Job |
|-------|------|-----|
| `orchestrator` | Giulia · opus | Runs the team: plans, runs experts, routes handoffs, commits to `main` after QA |
| `meta-agent` | Ada · sonnet | Builds and improves the agents and skills |
| `software-architect` | Vittorio · opus | App structure, data model, saved data |
| `maps-places-integration` | Marco · sonnet | Google Maps, Places, Photon, Nominatim, list import |
| `mobile-pwa` | Nico · sonnet | Phones, home-screen install, offline |
| `security` | Bruno · opus | Key safety, escaping, headers, privacy |
| `ui-designer-apple-liquid-glass` | Sable · sonnet | Liquid Glass visual design |
| `ux-designer-apple-hig` | Wren · sonnet | Flows, layout, wording (Apple HIG) |
| `travel-planner-italy` | Chiara · sonnet | How travelers plan Italy trips |
| `qa-engineer` | Tess · sonnet | Browser tests; nothing ships without a pass |
| `netlify-engineer` | Dario · haiku | Deploys, headers, rollbacks, live-site checks |
| `supabase-auth-engineer` | Livia · opus | Optional sign-in (Supabase Auth), profiles, roles, Row Level Security, token checks |
| `agent-console-engineer` | Enzo · opus | The Agent Console: Agents page, Netlify Functions, Claude API chat, commits on Approve |

### How the team works

- **The orchestrator runs the team.** For a multi-step request, use the `orchestrator` agent, or start
  a session as it with `claude --agent orchestrator`. It splits the work and briefs each expert.
- **The orchestrator runs experts in parallel.** It starts every task that doesn't depend on another
  at the same time, one Agent call per expert in a single message, and waits only where one task
  needs another's result (design before building, building before QA).
- **Agents hand work to each other through the orchestrator.** Experts don't have the Agent tool, so
  they can't start each other. Each expert ends its report with a **Handoffs** section saying who
  needs to do what next; the orchestrator reads it and briefs that expert with the context it needs.
- **Each agent has its own knowledge** in `knowledge/<agent-name>/`: `docs/` holds notes from the official
  documentation (each with its source link) and `examples/` holds worked examples. Every agent reads its folder
  before answering and prefers it over memory. Run the runnable examples with `bash knowledge/run-examples.sh`.
- Experts don't commit. After `qa-engineer` passes a change, the orchestrator commits and pushes to `main`.
- To add or change an agent or skill, use `meta-agent`, and keep `docs/expert-roster.md` in step.

## Working rules

- Escape every value put into the page with `innerHTML` using `esc()`.
- Never commit secrets or an unrestricted Google key.
- Never use the Supabase secret / `service_role` key. Roles come from `public.profiles`; only `super_admin` may
  use admin features, and every Netlify Function checks the token and role on every request.
- Small, clear commits. Undo with revert commits; never force-push `main`.
- Update `README.md` when a user-facing feature changes, and `docs/decisions.md` when a decision is made.
