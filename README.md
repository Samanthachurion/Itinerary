# Italy Itinerary

A simple trip planner for Italy using Google Maps.

1. Start typing a **place name** and pick a suggestion: the **address** fills in for you.
   (You can also type the address yourself.)
2. The app finds it on the map, **groups stops by city**, and puts each city's stops in an
   easy order (each next stop is the closest one left).
3. Click **Open in Google Maps** next to a city to get walking directions for that day.

Stops are saved in your browser.

## Import a Google Maps list

1. Open your saved list in Google Maps and scroll to the bottom so every place loads.
2. Select the whole list, copy it, and paste it into **Import a Google Maps list** in the app.
3. Click **Import places**. Each place is found and added as a stop, with any notes you wrote in Google Maps.

Places already in your trip are skipped, so you can import again after your list changes.
Places the app can't find are listed so you can add them by hand. With a Google Maps key that
has the **Places API (New)** turned on, places are found with Google; otherwise a free search is used.

## Google Maps key

In the [Google Cloud Console](https://console.cloud.google.com/google/maps-apis), create an API key
and turn on **Maps JavaScript API**, **Geocoding API** and **Places API (New)**
(Places gives the suggestions while you type a place name). Then either:

- paste it into `config.js`, or
- paste it into the "Google Maps key" box in the app.

Restrict the key to your Netlify website address (HTTP referrers) so others can't use it.
Without a key, addresses are still found (using OpenStreetMap) and listed, but the map is hidden.

## Sign in (optional)

The app works without an account, and your trip is always saved in your browser. Once sign-in is set up, a
**Sign in** button appears at the top right:

- **Create an account** with your email and a password (at least 8 characters), then click the link in the
  confirmation email.
- **Sign in** with email and password, or **Continue with Google**.
- **Forgot password?** sends a link to choose a new password. Open it in the same browser.
- **Account** shows who is signed in, with **Sign out**.

Signing in doesn't copy your trip anywhere yet; it stays on this device.

To set it up (Supabase project, the `profiles` table, Google sign-in, and making yourself `super_admin`), follow
[docs/setup-supabase-auth.md](docs/setup-supabase-auth.md). Use only the Supabase **project URL** and
**publishable key** in `config.js`, never the secret key. Security rules: [docs/security.md](docs/security.md).

## Pages

- **Trip** (`index.html`): the planner.
- **How it works** (`how-it-works.html`): what the app does, where your trip is saved, and how the team and the Agent
  Console work.
- **Resources** (`resources.html`): every link the project relies on (this repo, the live site,
  https://mcp-api.netlify.app/, the setup guide, and the official docs for each service).
- **Setup guide** (`guide/`): step by step, from deploying to switching on the Agent Console.
- **Agents** (`agents.html`): the agent team and the Agent Console. Anyone can open it from the **Agent team** link in
  every page's footer and see the team; only a `super_admin` can chat. The header link appears once you're signed in as one.

## Agent Console (admins only)

**Finding it:** click **Agent team** in the footer of any page. Everyone sees the team, grouped like Coordination,
Trips & places, Design, Engineering and Safety & release (from the public `team.json`). Until chat is ready, the page
shows a **Get your team ready** checklist: sign-in set up, signed in, you're the admin, Claude key added, GitHub token
added. Each step links to the guide and ticks itself when done; then the message box unlocks.

**Ask the whole team:** the pinned card at the top. Giulia (the orchestrator) picks 2–4 experts, they answer in
parallel, Vittorio stress-tests big decisions, and Giulia combines it all into one answer (you can also pick the experts
yourself). Team answers can't change files: use **Ask {name} directly** to continue with one agent, who can then
propose a change for you to approve. A team question uses about 5 (at most 7) function runs and several Claude calls,
so it costs more than a single chat; each step stays under Netlify's 60-second limit.

**Voice:** **Read answers aloud** (off by default) reads the final answer with a voice you choose in **Change voice**.
The microphone button lets you dictate your question; it never sends by itself. In some browsers (e.g. Chrome) dictation
sends your voice to the browser maker's speech service. The mic is hidden where the browser can't dictate.

**On keyboards** Enter sends and Shift+Enter adds a line; on phones Enter adds a line.

The **Agents** page lists every agent in `.claude/agents/` with its name, model, personality and knowledge. Pick one
and chat: each agent answers with its own instructions, the skills it preloads, its own `knowledge/<agent>/` folder and
the model named in its file, through a Netlify Function. An agent can read the repo's files on GitHub and propose
changes. You see them as a diff, and nothing is saved until you click **Approve and commit**. Then the change is
committed to `main` on GitHub and Netlify redeploys the site.

- Only accounts with the `super_admin` role can use it; the server checks the sign-in and the role on every request.
- `.env`, `.git`, `.github`, `vendor/`, key files and non-Markdown files in `.claude/` can never be changed from the
  console. Hosting, sign-in and server files (`netlify.toml`, `_headers`, `netlify/`, `config.js`, `auth.js`, `supabase/`,
  `.claude/`), the console's own files (`agents.html`, `console.js`, `i18n.js`, `store.js`, `voice.js`, `pages.css`, `team.json`), `sw.js` and dependency files
  (`package.json`, `requirements.txt`) need an extra tick.
- If a file changed on GitHub after the diff was made, Approve stops and asks you to ask the agent again.
- To undo an approved change, revert its commit. Never force-push `main`.
- Rules and reasons: [docs/decisions.md](docs/decisions.md) and [docs/security.md](docs/security.md).

## Deploy on Netlify

The app is plain HTML/CSS/JS with no build step. `netlify.toml` holds the settings: the repo root is published as it is,
and the Agent Console's three functions are in `netlify/functions/` (with `.claude/` and `knowledge/` bundled for them).

1. In Netlify: **Add new project** > **Import an existing project** > pick this GitHub repo. Leave the build settings
   empty; `netlify.toml` sets them. Click **Deploy**. Every commit to `main` redeploys.
2. Optional: add a Google Maps key (above).
3. For the Agent Console:
   1. Set up sign-in and make yourself `super_admin`: [docs/setup-supabase-auth.md](docs/setup-supabase-auth.md).
   2. Create a Claude API key in the Claude Console (https://platform.claude.com/) and set a monthly spend limit.
   3. Create a GitHub **fine-grained** personal access token: only the `Samanthachurion/Itinerary` repository,
      **Contents: Read and write**, with an expiry date.
   4. In Netlify, **Project configuration** > **Environment variables**, add the variables below with the **Functions**
      scope, marking the key and token **Contains secret values**.
   5. **Deploys** > **Trigger deploy**, then open **Agents** on the site.

The full walk-through, with every click, is the [setup guide](guide/index.html).

### Environment variables (Netlify, Functions scope)

| Name | Needed | What it is |
|---|---|---|
| `ANTHROPIC_API_KEY` | For chat | Claude API key. Secret. |
| `GITHUB_TOKEN` | For chat and Approve | Fine-grained token: this repo only, Contents read/write, with an expiry. Secret. |
| `SUPABASE_URL` | Yes | The Supabase project URL (same as in `config.js`). |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | The publishable key (same as in `config.js`). Never the secret key; the functions refuse one. |
| `GITHUB_REPO` | No | Default `Samanthachurion/Itinerary`. |
| `GITHUB_BRANCH` | No | Default `main`. |
| `PROPOSAL_SIGNING_SECRET` | No | Long random text that seals proposals. Default: derived from `GITHUB_TOKEN`. |
| `CONSOLE_MAX_TOKENS` | No | Cap on each answer, default `4000` (512-16000). Keeps a message inside Netlify's 60-second limit. |
| `CONSOLE_EFFORT` | No | `low` (default), `medium` or `high`. Higher is slower. |
| `MODEL_OPUS`, `MODEL_SONNET`, `MODEL_HAIKU` | No | Override the Claude model ID for that tier. Defaults are in `netlify/lib/agent-models.json`. |

The Netlify Free plan has 300 credits a month for deploys, bandwidth, requests and function time, and a 60-second limit
per function call. If the limit is reached, every project on the account pauses until next month. Each chat message is
one function call and each Approve is one production deploy, so check **Usage** in Netlify now and then. Claude API use
is billed by Anthropic, separately.

## Run it on your computer

The trip planner:

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

The Agent Console, with stand-ins for Supabase, Claude and GitHub (no keys, nothing leaves your computer):

```bash
node knowledge/_tools/console-stubs.mjs 8787     # prints the variables to use
# in a second terminal, with those variables set:
SUPABASE_URL=http://127.0.0.1:8787/supabase SUPABASE_PUBLISHABLE_KEY=sb_publishable_test \
ANTHROPIC_API_KEY=sk-test-claude ANTHROPIC_API_BASE=http://127.0.0.1:8787/claude \
GITHUB_TOKEN=ghtest_token GITHUB_API_BASE=http://127.0.0.1:8787/github GITHUB_REPO=test-owner/test-repo \
npx netlify-cli dev --offline --port 8888
curl -H "Authorization: Bearer test-admin-token" http://localhost:8888/api/agents
```

`ANTHROPIC_API_BASE` and `GITHUB_API_BASE` only accept `https://` addresses or this computer, and are for testing only.

## Tests

```bash
bash knowledge/run-examples.sh
```

Runs every example and browser test (Node 18+ and Playwright with Chromium). The Agent Console tests are
`knowledge/agent-console-engineer/examples/*.mjs` and `knowledge/qa-engineer/examples/05-agent-console.mjs`
(desktop and phone, the full Approve flow against a mocked GitHub). No test calls a real outside service.
