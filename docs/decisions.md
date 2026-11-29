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

## 2026-11-29: Use a fine-grained personal access token if a GitHub token is ever needed

- **Decision:** If the app or its tools ever need to write to GitHub, use a **fine-grained**
  personal access token. Limit it to the `Samanthachurion/Itinerary` repository with only the
  permissions needed (for commits: *Contents: Read and write*), give it an expiry date, and keep it
  in Netlify's environment variables, never in the code.
- **Today:** Not used. This app has no Agent Console and nothing that writes to GitHub.
  *(Originally decided for the weather app's Agent Console, which commits to GitHub from Netlify
  Functions.)*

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

See `docs/personalization.md` for all of the user's preferences.
