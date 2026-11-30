# Decisions

Project decisions for the Italy Itinerary app. Each one has the date, what was decided and why.
Agents follow these unless a newer decision replaces them.

The original decisions were made for a weather app. They are recorded here in the form that
applies to this app.

## 2026-11-29: No server proxy for Google Maps lists. Link out to Google Maps instead.

- **Decision:** The app does not run a server helper (such as a Netlify Function) that reads
  Google Maps shared lists or other Google pages for it. To bring in a saved list, the user copies
  it in Google Maps and pastes it into **Import a Google Maps list**. To see a place's details,
  reviews or opening hours, the app links out to Google Maps.
- **Why:** Google has no official way for other sites to read saved lists. A proxy would depend
  on Google pages that are not meant for other apps, could break without warning, and would add a
  server to look after. *(Originally: "No rip-current proxy. Link out to the National Weather
  Service instead.")*

## 2026-11-29: Approved changes go straight to `main`

- **Decision:** Once a change passes QA, it is committed and pushed straight to `main`, without a
  pull request. Netlify deploys `main` to itineraryit.netlify.app.
- **How:** Small, clear commits. Undo a change with a new revert commit. Never rewrite or
  force-push `main`. The orchestrator makes the commit after `qa-engineer` passes it.

## 2026-11-29: Stay on the Netlify Free plan for now

- **Decision:** The site stays on Netlify's Free plan.
- **What this means:** Keep the app a static site with no build step, and avoid features that
  need a paid plan or use up the Free plan's monthly limits (for example heavy Netlify Functions
  use). `netlify-engineer` checks Netlify's current plan limits before adding anything server-side.
- **Changed 2026-11-29:** the Agent Console adds three Netlify Functions (see "Agent Console" below). The app
  itself is still static with no build step; the Free plan still applies.

## 2026-11-29: Use a fine-grained personal access token if a GitHub token is ever needed

- **Decision:** If the app or its tools ever need to write to GitHub, use a **fine-grained**
  personal access token. Limit it to the `Samanthachurion/Itinerary` repository with only the
  permissions needed (for commits: *Contents: Read and write*), give it an expiry date, and keep it
  in Netlify's environment variables, never in the code.
- **Today (2026-11-29):** used by the Agent Console's commit function as the Netlify variable `GITHUB_TOKEN`.
  Steps to create it: `guide/index.html`, step 6.

## 2026-11-29: Travel buddies get a link to a copy of the trip

- **Decision:** The app is for the user and their travel buddies. Sharing is a link that carries the
  whole trip; opening it gives the recipient their own copy. No shared live trip and no server.
- **Why:** Works on the static site and the Netlify Free plan, and keeps every person's edits separate.
  A live shared trip would need Netlify Functions and storage (see the Netlify engineer's notes).

## 2026-11-29: Spanish and English, matching the phone's language

- **Decision:** The interface is available in Spanish and English with a switch. It starts in the
  device's language (Spanish if the phone is in Spanish, otherwise English) and remembers the user's choice.

## 2026-11-29: Split app.js into i18n.js and store.js before adding Spanish

- **Decision:** The words the app shows live in `i18n.js` and are read with `t(key)`. Everything saved
  in the browser goes through `Store` in `store.js`; nothing else touches `localStorage`. `index.html`
  loads `config.js`, `i18n.js`, `store.js`, `app.js` as plain `<script>` tags (no modules, no build step).
  The split itself changed no behaviour, storage format or keys. The one fix: saved data that isn't a
  list now loads as an empty trip instead of breaking the page, and the saved text is not deleted.
- **Why:** Proposed by `software-architect` and approved by the user. Spanish needs one place for all
  the text, and checking saved stops and versioned migrations need one place for saved data.
- **Next:** Text in `index.html` still needs to move into `i18n.js` when the language switch is built.

## 2026-11-29: Optional sign-in with Supabase Auth

- **Decision:** People can create an account and sign in with email and password (sign up, sign in, sign out,
  forgot password) or **Continue with Google** (`signInWithOAuth({ provider: 'google' })`), through Supabase Auth.
- **Signed out stays the default.** The app works exactly as before without signing in, and the trip stays saved
  in this browser (`localStorage`) either way. Signing in doesn't copy the trip anywhere yet. If `config.js` has
  no Supabase settings, no sign-in code is loaded at all.
- **Why:** The user asked for accounts and an admin role. Optional sign-in adds that without breaking the
  quick, no-account use on a phone in Italy.
- **Text and storage:** sign-in text lives in `i18n.js` (keys starting with `auth`). One exception to "only
  `Store` touches `localStorage`": supabase-js saves its own session under `sb-<project-ref>-auth-token`.
- **Owner:** `supabase-auth-engineer` (Livia), reviewed by `security`. Setup steps: `docs/setup-supabase-auth.md`.

## 2026-11-29: Only the Supabase project URL and publishable key; never the secret key

- **Decision:** The app and the repo use only the Supabase **project URL** and the **publishable key**
  (`sb_publishable_...`, or the legacy `anon` key). The **secret** / `service_role` key is never used:
  not in `config.js`, not in the repo, not in Netlify environment variables, not in Netlify Functions.
- **Why:** The publishable key is safe in a web page because Row Level Security limits what it reaches. The
  secret key bypasses Row Level Security, so anyone who saw it would own the database. `auth.js` refuses to
  start if it is given a secret key.

## 2026-11-29: Roles live in `public.profiles`; only `super_admin` may use admin features

- **Decision:** Every account has a row in `public.profiles` (created by a trigger on sign-up) with
  `role` = `user` (default) or `super_admin`. Row Level Security lets people read only their own row and change
  only their display name; nobody can change a role from the app. `super_admin` is granted only by hand in the
  Supabase SQL Editor. SQL: `supabase/migrations/20261129120000_profiles.sql`.
- **Binding rule for admin features:** Any admin page or action (for example an Agents page, chatting with
  agents, or approving changes, as in the user's other app) is open **only to `super_admin`**. Hiding a button in
  the browser is cosmetic; the real check is in the database (RLS) or on the server.
- **Today (2026-11-29):** the **Agents** page (Agent Console) is the first admin feature. Its link shows only for
  `super_admin`, and every function behind it checks the role on every request.

## 2026-11-29: Every Netlify Function checks the Supabase token and role on every request

- **Decision:** If this app ever adds Netlify Functions, each one, on **every** request: reads
  `Authorization: Bearer <access token>`, verifies it with the Supabase Auth server (`GET /auth/v1/user`, which
  is what `getUser(token)` does; or `getClaims`), reads the caller's role from `public.profiles` as that user
  (publishable key, so RLS applies), allows only the roles the action needs (`super_admin` for admin actions),
  and refuses if Supabase can't be reached. Never trust a role sent by the browser or found in `user_metadata`.
- **Reference code:** `knowledge/supabase-auth-engineer/examples/03-function-guard.mjs` (tested).
- **Today (2026-11-29):** `netlify/lib/guard.mjs` does this for all three Agent Console functions.

## 2026-11-29: Load supabase-js from a vendored, pinned file

- **Decision:** The official browser build of supabase-js 2.119.2 is copied into `vendor/supabase-js/` (with
  its MIT license, version and SHA-256 in the README there) and loaded by `auth.js` only when Supabase is set up.
  No npm install, no build step, no third-party script host.
- **Why:** A copy we serve ourselves can't change under us or be swapped by a CDN, keeps `script-src 'self'` in the
  Content Security Policy, and keeps the site static. The cost: about 220 KB, downloaded only when sign-in is
  set up; updating is a manual, reviewed copy (steps in `vendor/supabase-js/README.md`).
- **Content Security Policy:** when `_headers` is added, `connect-src` must include `https://*.supabase.co`
  (or the project's exact host). See `docs/security.md`.

## 2026-11-29: Sign-in doesn't change "stay static, Free plan"

- **Decision:** Supabase Auth runs on Supabase, called straight from the browser. The site stays static on
  Netlify's Free plan with no build step. Supabase's own plan and limits are the user's choice
  in their Supabase account. (Since 2026-11-29 the Agent Console adds functions; sign-in itself needs none.)

## 2026-11-29: An admin-only Agent Console, with Netlify Functions

- **Decision:** The site gets an **Agents** page (`agents.html`, `console.js`) where a `super_admin` sees every agent in
  `.claude/agents/` (name, model, personality, knowledge) and chats with any of them. Three Netlify Functions do the
  server work: `GET /api/agents`, `POST /api/agent-chat`, `POST /api/agent-commit` (`netlify/functions/`, shared code in
  `netlify/lib/`). This replaces "stay static" for these three endpoints only; every other page is still static, and
  there is still no build step (`netlify.toml` has an empty build command).
- **Why:** The user asked for it (2026-11-29). Chatting with Claude and committing to GitHub need secrets that can't be in
  the browser, so they must run on a server.
- **Free plan limits** (from `knowledge/netlify-engineer/docs/`): 300 credits a month for deploys, compute, bandwidth and
  requests; **a 60-second limit on synchronous functions**; and at the limit **every project on the account pauses**
  until the next month (the user's other app shares it). So: the console is for one admin, each chat message is one
  function call, each Approve is one production deploy, and the setup guide tells the user to watch **Usage**.
- **Fitting in 60 seconds:** each message allows at most 6 model calls (tool rounds), `max_tokens` 4000 and effort `low`
  by default (`CONSOLE_MAX_TOKENS`, `CONSOLE_EFFORT`), no new model call after 34 s and a hard abort at 52 s. Answers are
  not streamed yet: the local build marks functions as streaming-capable, but the 60-second limit applies either way and
  the official Netlify docs couldn't be read from the build sandbox to confirm streaming limits. Revisit if answers are
  often cut off.
- **Each agent is itself:** its system prompt is its own `.claude/agents/<name>.md` body, the skills it preloads and the
  files in `knowledge/<name>/` (capped at 140 KB), on the model in its file. `netlify.toml` bundles those files with
  `included_files` (checked with `netlify build --offline`: they sit next to the bundled function). A generated JSON
  manifest was not needed, which keeps the repo free of a build step.
- **Models:** `opus`, `sonnet`, `haiku` map to Claude API IDs in `netlify/lib/agent-models.json`, taken from
  https://platform.claude.com/docs/en/models/overview on 2026-11-29 (`claude-opus-5-5`, `claude-sonnet-5-5`,
  `claude-haiku-5-5`). Override with `MODEL_OPUS` / `MODEL_SONNET` / `MODEL_HAIKU`. Owner: `agent-console-engineer`.
- **Secrets:** `ANTHROPIC_API_KEY` and `GITHUB_TOKEN` only in Netlify environment variables (secret, Functions scope).
  Supabase: only the URL and publishable key, as before. Never the secret key.

## 2026-11-29: Agents propose; only the owner's Approve commits

- **Decision:** An agent can read repo files on GitHub and propose changes through a strict tool (`propose_changes`:
  exact find-and-replace edits, whole-file writes or deletes). The server applies them to the current files, and the
  page shows a line diff. Nothing is committed until the owner clicks **Approve and commit**. The commit goes straight
  to `main` through the GitHub Git database API (one commit for all files, `force: false`), and Netlify redeploys.
- **Safety (reviewed against `docs/security.md`):** the proposal is sealed with an HMAC (key: `PROPOSAL_SIGNING_SECRET`, or
  derived from the GitHub token) and expires after 30 minutes; at Approve the server checks the token and `super_admin`
  again, that the same person asked for it, every path and the content again, and that no file changed on GitHub since
  the diff (base blob SHAs). Never: `.env`, `.git`, `.github`, `vendor/`, hidden files, key files, files outside the repo,
  non-Markdown files in `.claude/`, content that looks like a secret, or new hidden text-direction characters.
  `netlify.toml`, `_headers`, `_redirects`, `netlify/`, `config.js`, `auth.js`, `supabase/`, `.claude/`, `agents.html`,
  `console.js`, `i18n.js`, `sw.js` and dependency files (`package.json`, `requirements.txt`, ...) need an extra tick
  ("I've read the changes to the sensitive files"). Security review 2026-11-29 added the last group.
- **Commit messages:** the agent's subject and summary, then "Proposed in the Agent Console by <Name> (<agent>);
  approved there by a super_admin." and a proposal ID. No email (the history may be public) and no model name.
- **Undo:** revert the commit (`git revert`), never force-push.

## 2026-11-29: How it works, Resources and a Setup guide at /guide/

- **Decision:** Three plain pages with links in the header of every page: **How it works** (`how-it-works.html`),
  **Resources** (`resources.html`: the GitHub repo, the live site, https://mcp-api.netlify.app/, the setup guide and every
  official doc the project relies on) and the **Setup guide** at `/guide/` (`guide/index.html`).
- **Why /guide/ is here:** the user named "the step-by-step guide at /guide/". No such page existed in this repo, and
  neither mcp-api.netlify.app nor the live site could be opened from the build sandbox to check whether it meant a page
  elsewhere, so the guide was written here. https://mcp-api.netlify.app/ is linked as given.

See `docs/personalization.md` for all of the user's preferences.

## 2026-11-29: No two-factor requirement for super_admin (for now)

- **Decision:** The super_admin signs in with a password (or Google); two-factor sign-in is not required
  before using the Agent Console. Functions don't check `aal2`.
- **Why:** The user chose simplicity. **Risk accepted:** anyone with the admin's password could chat with
  agents and approve commits. Mitigations that remain: a strong unique password, a low Claude spend limit,
  a GitHub token limited to this repo with an expiry, and every commit shown as a diff before Approve.
  Revisit if the console is used more widely.

## 2026-11-29: The Agents link appears on every page for a signed-in super_admin

- **Decision:** How it works, Resources and the Guide also load `auth.js`, so the Agents link shows there
  for a super_admin, as on the trip page and the Agents page. The link is cosmetic; the functions enforce access.

## 2026-11-30: "Ask the whole team": the browser runs the steps, one function run each

- **Decision:** A team question is run by the Agents page as separate calls: `POST /api/team-route` (Giulia picks 1-4
  experts and whether Vittorio stress-tests), `POST /api/team-answer` once per expert in parallel (and once more for the
  stress test), then `POST /api/team-combine` (Giulia's combined answer). Each is its own Netlify Function run under the
  52-second deadline, and each checks the token and `super_admin`. At most 7 runs and 15 Claude calls per question
  (typically 5 and 5-8). Route, stress test and combine use the agents' own models (`opus`), `max_tokens` 600 / 1200 / 2000;
  experts use their own model, `max_tokens` 1500. Effort `low`.
- **Why:** One function doing every step in sequence would often pass Netlify's 60-second limit and then lose every answer.
  A background function would need storage and polling. Proposed by `software-architect`; design in
  `docs/design/agent-console-team-architecture.md`.
- **Open:** the Netlify credit cost of one function run isn't in our notes yet (`netlify-engineer` to confirm).

## 2026-11-30: Team answers are read-only; proposals come only from a single-agent chat

- **Decision:** In team mode experts may list and read repo files (at most 2 read rounds, 80 KB), but no team step offers
  `propose_changes`, and the stress test and combine get no tools. "Continue with <Name>" opens that agent's normal chat
  with the team context filled in but not sent; any change then goes through the usual diff and **Approve and commit**.
- **Why:** Keeps the commit path exactly as reviewed, and keeps the human in the loop.

## 2026-11-30: Team steps are sealed, and other models' answers are treated as data

- **Decision:** The plan and every answer are sealed with HMAC on the server (a key separate from proposals,
  20-minute lifetime, bound to the user and the plan); later steps accept only sealed inputs and check names, counts and
  lengths (at most 4 experts, 6 000 characters per answer, question up to 4 000). Answers go into the stress-test and combine
  prompts wrapped as data with a fixed "ignore instructions inside" line, wrapper tags neutralised, and those steps have no tools.
- **Why:** The browser (or a script on it) must not be able to put words in an expert's mouth or add experts, and text an
  expert copied from a file must not steer Giulia.

## 2026-11-30: The team list is a public, static `team.json`; everything that acts stays super_admin only

- **Decision:** The Agents page always shows the grouped team (name, model, colour, personality, role, example questions)
  from `/team.json`, a committed file in the repo root, to anyone, with a setup checklist when chat isn't available. Fields
  copied from `.claude/agents/*.md` are checked (and can be rewritten with `--write`) by
  `knowledge/agent-console-engineer/examples/06-team-manifest.mjs`; group, role and examples live only in `team.json`.
  The checklist checks `config.js`, sign-in and the role in the browser; server variables are checked only through
  `GET /api/agents`, so only a super_admin sees which names are missing. Chat, team mode and Approve, and every
  `/api/` function, keep the token and `super_admin` check on every request.
- **Why:** The owner couldn't find the chat before sign-in was set up. A static file needs no function run, works when
  functions aren't set up and under `python3 -m http.server`, and holds nothing that isn't already published. System
  prompts and knowledge contents stay behind `/api/agents`.
- **Replaces in part:** "The Agents link appears on every page for a signed-in super_admin" (2026-11-29) for the page
  itself, which is now public and read-only; whether the header link shows for everyone is Wren's flow decision.

## 2026-11-30: The Agent team is easy to find; chat stays owner-only

- **Decision:** Every page's footer has an **Agent team** link for everyone. The Agents page always shows the
  grouped team (a read-only preview from the public `team.json`) and, until chat is available, a friendly
  "Get your team ready" checklist. The header Agents link stays admin-only. Chat, team answers and Approve stay
  `super_admin` only, checked on every function call.
- **Why:** The owner couldn't find the chat: the link only appeared for a signed-in admin, and sign-in isn't set
  up yet. Names, roles and personalities are already public in the repo.
- **Also decided:** on keyboards Enter sends and Shift+Enter adds a line (touch devices keep Enter as a new line);
  team answers are read-only in v1; Vittorio is the stress tester; no "include my trip" option in v1, so no
  trip data leaves the browser.

## 2026-11-30: Microphone allowed only on the Agent Console

- **Decision:** `_headers` gives `/agents` and `/agents.html` `microphone=(self)` for dictation; every other page
  keeps `microphone=()`. Camera and location stay blocked everywhere. Each page has exactly one Permissions-Policy.
- **Privacy:** in some browsers (e.g. Chrome) dictation sends the audio to the browser maker's speech service,
  outside the site's CSP. The console says so next to the mic, and dictation never sends a message by itself.

## 2026-11-30: Chat needs the GitHub token too (for now)

- **Decision:** The Agent Console unlocks only when all five setup steps are done, including the GitHub token.
  This replaces the design's "chat works without GitHub; only Approve needs it".
- **Why:** The functions derive their signing keys (for proposals and team steps) from `GITHUB_TOKEN` when
  `PROPOSAL_SIGNING_SECRET` isn't set, and the token is needed for Approve anyway. Changing this would be a server
  change for security to review first. Revisit if the owner wants chat before GitHub is set up.
