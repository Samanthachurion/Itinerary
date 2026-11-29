# Expert roster: Italy Itinerary

The team of expert agents needed to design, build, test and deploy the Italy Itinerary app
(itineraryit.netlify.app). The site owner can also chat with each of them on the **Agents** page (the Agent Console).

**The app today:** plain HTML, CSS and JavaScript with no build step, deployed on Netlify from `main`.
You add places in Italy and the app finds them on a Google map, groups them by city and orders each
city's stops so each next stop is the closest one left. It suggests places as you type and can import
a pasted Google Maps list. Stops are saved in the browser. It uses the Google Maps JavaScript API,
Geocoding API and Places API (New), with the free Photon and Nominatim (OpenStreetMap) searches as
fallbacks.

## The team

Models and personalities: see `docs/agent-brains.md`.

| # | Agent | Name | Job |
|---|-------|---------|-----|
| 1 | `orchestrator` | **Giulia** | Runs the team: turns requests into tasks, sends each to the right expert, merges their work and decides when it is ready to ship. |
| 2 | `meta-agent` | **Ada** | Builds and improves the other agents: writes their instructions, gives them the right tools, and tunes them based on how their work turns out. |
| 3 | `software-architect` | **Vittorio** | Owns the app's structure and data model (stops, cities, saved data in the browser) and keeps it simple, fast and free of a build step. |
| 4 | `maps-places-integration` | **Marco** | Owns every place and map service: Google Maps, Geocoding and Places (New), the free Photon and Nominatim fallbacks, and the Google Maps list import. |
| 5 | `mobile-pwa` | **Nico** | Makes the app work well on a phone in Italy: installable to the home screen, usable on a weak signal, and showing the saved trip offline. |
| 6 | `security` | **Bruno** | Protects users and the Google key: restricts the key, keeps pasted text and notes from running as code, and limits what is sent to outside services. |
| 7 | `ui-designer-apple-liquid-glass` | **Sable** | Gives the app an Apple-style Liquid Glass look: materials, color, type, icons and motion, in light and dark mode. |
| 8 | `ux-designer-apple-hig` | **Wren** | Designs how the app works, following Apple's Human Interface Guidelines: adding and importing places, the trip list and map, empty states, errors and wording. |
| 9 | `qa-engineer` | **Tess** | Tests every change in real browsers, with stand-ins for the map and place services, and blocks a release that breaks adding stops, grouping, ordering or the map. |
| 10 | `netlify-engineer` | **Dario** | Runs deploys: Git-based deploys from `main`, deploy previews, headers, rollbacks, and the site address that the Google key allows. |
| 11 | `travel-planner-italy` | **Chiara** | Brings the traveler's view: plans realistic days in each city, travel between cities, opening hours and sights to book ahead, and checks that the app's features match how people really plan a trip to Italy. |
| 12 | `supabase-auth-engineer` | **Livia** | Owns optional sign-in with Supabase Auth (email and password, password reset, Continue with Google), the profiles table and roles, Row Level Security, and the token-and-role check every server function must run. |
| 13 | `agent-console-engineer` | **Enzo** | Owns the Agent Console: the admin-only Agents page, the Netlify Functions that chat with each agent through the Claude API, proposed changes shown as diffs, and commits to GitHub when the owner clicks Approve. |

### Changes from the template roster

- **Open-Meteo API expert → `maps-places-integration`.** This app doesn't use weather data. Its
  outside services are Google Maps Platform and the free place searches.
- **Agent-console engineer: added 2026-11-29** when the user asked for an Agent Console (Agents page, chat through
  Netlify Functions and the Claude API, commits to GitHub on Approve). On Opus; `security` reviews its changes.
- **One extra role: `travel-planner-italy`.** An itinerary app needs someone who knows how trips
  are planned, not only how apps are built. The travel planner decides what a good day in Rome looks
  like, how long to stay in each city, which sights need tickets booked ahead, and how to get from
  Florence to Venice. The other roles turn that into features. The other topics are already covered:
  accessibility by Wren and QA, and the Google Maps list import by `maps-places-integration`.
- **Added 2026-11-29: `supabase-auth-engineer`.** The user asked for sign-in with Supabase Auth and a
  `super_admin` role. Auth mistakes are silent and costly, so it gets its own owner (on Opus), with `security`
  reviewing every change.

## Skills, and which agents share them

| Skill | What it covers | Agents |
|-------|----------------|--------|
| Team planning and task routing | Breaking requests into tasks, picking the owner, sequencing work, judging when it's done | `orchestrator`, `meta-agent` |
| Agent design and evaluation | Writing agent instructions, choosing tools, testing agents on sample tasks and improving them | `meta-agent`, `orchestrator` |
| Plain HTML, CSS and JavaScript (no build) | Modern browser JavaScript, the DOM, CSS layout, no frameworks or bundlers | `software-architect`, `maps-places-integration`, `mobile-pwa`, `security`, `ui-designer-apple-liquid-glass`, `qa-engineer`, `supabase-auth-engineer`, `agent-console-engineer` |
| App structure and browser storage | The data model for stops, saving in `localStorage`, moving old saved data forward safely | `software-architect`, `mobile-pwa`, `security`, `supabase-auth-engineer` |
| Google Maps Platform | Maps JavaScript API, Geocoding, Places API (New), markers and route lines, quotas, billing, API key setup | `maps-places-integration`, `software-architect`, `security`, `netlify-engineer` |
| Free place searches | Photon and Nominatim: Italy-only results, usage rules, rate limits, fallbacks when Google isn't available | `maps-places-integration`, `qa-engineer` |
| Map maths and stop ordering | Distance between points, nearest-next-stop ordering, grouping stops by city | `software-architect`, `maps-places-integration`, `qa-engineer` |
| Italian places and addresses | City names (Roma and Rome), provinces and towns, how Italian addresses are written | `maps-places-integration`, `travel-planner-italy`, `ux-designer-apple-hig`, `qa-engineer` |
| Italy trip planning | How many days per city, the order of cities, day trips (Pisa, Cinque Terre, the Dolomites), a realistic number of stops per day | `travel-planner-italy`, `ux-designer-apple-hig`, `orchestrator` |
| Getting around Italy | High-speed and regional trains (Trenitalia, Italo), metro and walking in cities, driving and limited-traffic zones (ZTL), airports | `travel-planner-italy`, `maps-places-integration` |
| Sights, hours and bookings | Opening hours and closing days, timed tickets to book ahead (Vatican Museums, Colosseum, Uffizi, the Accademia's David, Borghese Gallery), church dress codes | `travel-planner-italy`, `maps-places-integration`, `qa-engineer` |
| Reading pasted text safely | Parsing a copied Google Maps list (names, ratings, notes, addresses) without trusting its contents | `maps-places-integration`, `security`, `qa-engineer` |
| Web security | Escaping text before showing it, Content Security Policy, restricting the Google key to the site, privacy of what goes to outside services | `security`, `software-architect`, `netlify-engineer`, `qa-engineer`, `supabase-auth-engineer`, `agent-console-engineer` |
| Installable and offline web apps | Web app manifest, service worker, offline trip view, staying within Google's rules on storing map data | `mobile-pwa`, `maps-places-integration`, `security`, `netlify-engineer` |
| Mobile layout and touch | Small screens, safe areas, touch targets, keyboard and suggestion list on phones | `mobile-pwa`, `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig`, `qa-engineer` |
| Apple Human Interface Guidelines | Navigation, lists, forms, empty and error states, clear in-app wording | `ux-designer-apple-hig`, `ui-designer-apple-liquid-glass`, `mobile-pwa` |
| Liquid Glass visual design | Glass materials, color, type, icons, motion, light and dark mode, contrast on glass | `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig` |
| Accessibility | WCAG 2.2, screen readers (VoiceOver), keyboard use, color contrast, reduced motion | `ux-designer-apple-hig`, `ui-designer-apple-liquid-glass`, `qa-engineer`, `mobile-pwa` |
| Browser testing | Playwright tests with stand-ins for Google and the free searches, phone and desktop sizes, screenshots | `qa-engineer`, `maps-places-integration`, `netlify-engineer`, `supabase-auth-engineer`, `agent-console-engineer` |
| Performance and cost | Fast first load, loading Google's script without blocking, limiting paid place lookups, especially during imports | `software-architect`, `maps-places-integration`, `mobile-pwa` |
| Netlify hosting | Git deploys from `main`, deploy previews, `_headers` and redirects, rollbacks, custom domain, Netlify Functions settings | `netlify-engineer`, `security`, `mobile-pwa`, `agent-console-engineer` |
| Git and releases | Small clear commits, undoing changes with new commits instead of rewriting history, pushing to `main` | `orchestrator`, `netlify-engineer`, `software-architect` |
| Code review | Checking changes for bugs, security problems and needless complexity before they ship | `software-architect`, `security`, `qa-engineer`, `meta-agent`, `supabase-auth-engineer`, `agent-console-engineer` |
| Clear writing | README, in-app help and messages in plain language | `ux-designer-apple-hig`, `orchestrator`, `meta-agent` |
| Supabase Auth and sessions | Email and password sign-in, password reset, Continue with Google, supabase-js sessions, publishable vs secret keys, verifying tokens on a server | `supabase-auth-engineer`, `security`, `software-architect`, `qa-engineer`, `agent-console-engineer` |
| Supabase Row Level Security | Grants and policies, the profiles table and sign-up trigger, locking the role column, testing policies | `supabase-auth-engineer`, `security` |
| Claude Messages API | Model IDs, headers and API version, tool use and strict tools, effort, max_tokens, stop reasons, prompt caching, fitting in 60 seconds | `agent-console-engineer` |
| GitHub commits API | Reading files and committing several files at once with a fine-grained token: contents and Git database endpoints, base SHA checks, no force updates | `agent-console-engineer` |

## Where the team lives

Each agent above is a Claude Code project subagent in `.claude/agents/<agent>.md`, and each skill
is a project skill in `.claude/skills/<skill>/SKILL.md`. Each agent's `skills:` list matches its
rows in the table above. Skill folder names:

| Skill | Folder |
|-------|--------|
| Team planning and task routing | `team-planning-and-routing` |
| Agent design and evaluation | `agent-design-and-evaluation` |
| Plain HTML, CSS and JavaScript (no build) | `vanilla-web-development` |
| App structure and browser storage | `app-structure-and-storage` |
| Google Maps Platform | `google-maps-platform` |
| Free place searches | `free-place-searches` |
| Map maths and stop ordering | `map-maths-and-stop-ordering` |
| Italian places and addresses | `italian-places-and-addresses` |
| Italy trip planning | `italy-trip-planning` |
| Getting around Italy | `getting-around-italy` |
| Sights, hours and bookings | `sights-hours-and-bookings` |
| Reading pasted text safely | `parsing-pasted-text` |
| Web security | `web-security` |
| Installable and offline web apps | `installable-offline-web-apps` |
| Mobile layout and touch | `mobile-layout-and-touch` |
| Apple Human Interface Guidelines | `apple-human-interface-guidelines` |
| Liquid Glass visual design | `liquid-glass-visual-design` |
| Accessibility | `accessibility` |
| Browser testing | `browser-testing` |
| Performance and cost | `performance-and-cost` |
| Netlify hosting | `netlify-hosting` |
| Git and releases | `git-and-releases` |
| Code review | `reviewing-changes` (named so it doesn't clash with Claude Code's built-in `/code-review`) |
| Clear writing | `clear-writing` |
| Supabase Auth and sessions | `supabase-auth-and-sessions` |
| Supabase Row Level Security | `supabase-row-level-security` |
| Claude Messages API | `claude-api-messages` |
| GitHub commits API | `github-commits-api` |
