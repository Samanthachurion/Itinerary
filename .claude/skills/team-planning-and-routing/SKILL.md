---
name: team-planning-and-routing
description: "Break a request for the Italy Itinerary app into tasks, route each to the right expert agent, run independent tasks in parallel, and decide when work is ready to ship."
---
# Team planning and routing

## Who owns what
| Area | Owner | Usually also involve |
|---|---|---|
| App structure, data model, saved data | `software-architect` | `security` |
| Google Maps, Geocoding, Places, Photon, Nominatim, list import | `maps-places-integration` | `qa-engineer` |
| Phone use, home-screen install, offline | `mobile-pwa` | `netlify-engineer` |
| API key, escaping, CSP, privacy | `security` | `netlify-engineer` |
| Look: color, type, glass, motion | `ui-designer-apple-liquid-glass` (Sable) | `ux-designer-apple-hig` |
| Flows, layout, wording, empty and error states | `ux-designer-apple-hig` (Wren) | Sable, `travel-planner-italy` |
| How travelers plan Italy trips | `travel-planner-italy` | Wren |
| Tests and release checks | `qa-engineer` | owner of the change |
| Deploys, headers, Netlify settings | `netlify-engineer` | `security` |
| Sign-in, roles, Row Level Security | `supabase-auth-engineer` | `security` |
| Agent Console, Netlify Functions, Claude API, GitHub commits | `agent-console-engineer` | `security`, `qa-engineer` |
| Agent and skill files | `meta-agent` | none |

## Plan a request
1. Restate the goal in one sentence. Check `docs/decisions.md`; a plan must not break a decision.
2. Split into tasks with one owner each. Write for each: goal, files likely touched, what "done" means.
3. Mark dependencies. Design (Wren, then Sable) comes before building UI. Building comes before QA.
4. Run every task with no unmet dependency **at the same time**: send all those Agent calls in one message.
5. When reports come back, read each **Handoffs** section and route those requests as new tasks.
6. Done means: `qa-engineer` passed it, the owner's checks ran, and docs (README, decisions) are updated.

## Brief an expert
Experts start with no memory of this conversation. Every brief includes:
- the user's goal in their words, and the task's slice of it
- relevant facts already found (file names, functions, decisions)
- what to return: the report format in `agent-design-and-evaluation`
- limits: don't commit or push; don't start other agents; ask for handoffs in the report

## Keep it small
Use the fewest experts that cover the task. A one-line CSS fix needs one agent, not five.
