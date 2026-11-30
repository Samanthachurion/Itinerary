# Agent Console: the team view (design spec)

Owner of the design: Wren (`ux-designer-apple-hig`). Status: proposed, 2026-11-30. No code written yet.
Asked for by the site owner (the `super_admin`), who shared a screenshot of another app's console and said:
"Do something similar in the app for me." Later they added: "I didn't find the chat part in the app, so make it
easy, clear and friendly for me."

What the traveler (here, the owner) is trying to do: **find the team, see who is who, and ask them something**,
without needing to know how sign-in or Netlify work.

Sources read: `CLAUDE.md`, `docs/personalization.md`, `docs/agent-brains.md`, `docs/decisions.md`, `agents.html`,
`console.js`, `pages.css`, `i18n.js`, and the notes in `knowledge/ux-designer-apple-hig/` (HIG: lists, text fields,
writing, alerts, accessibility). The knowledge folder has nothing on speech or on checklists, so those parts are
design judgement; Web Speech details are flagged "verify" for Nico (see section 4).

---

## 0. Finding the team, and getting it ready (do this first)

### 0.1 Why the owner couldn't find it

1. The **Agents** link in the header shows only for a signed-in `super_admin`.
2. Sign-in isn't set up yet, so nobody can be signed in, so the link never shows (and the **Sign in** button is
   hidden too).
3. Typing `agents.html` shows only a bare gate: a title and one sentence.

A page that hides itself until everything works can't help the person who is trying to make it work.

### 0.2 A way in that is always there

| Where | Who sees it | Decision |
|---|---|---|
| Footer of **every page** (trip, How it works, Resources, Setup guide, Agents): **Agent team** | Everyone | New. The owner can always find it. |
| Header **Agents** link | Signed-in `super_admin` only | Unchanged (decision of 2026-11-29). |
| A line in **How it works**: "Meet the team that builds this app" linking to the Agents page | Everyone | New. Friendly, and it explains the team. |

What travel buddies see: the footer link opens the **read-only team preview** (section 0.3). It shows names, roles
and one-line personalities, which are already public in the repo. They can't chat, and the page says so in the
first line. It is harmless and a bit of fun ("who built this?"). Chat stays owner-only: every function still
checks the token and role on every request (decision 2026-11-29). Hiding is cosmetic; the preview shows nothing
secret (no prompts, no knowledge files, no model IDs).

Not recommended: showing the header **Agents** link to everyone. The header is for the trip; the footer is
the right place for a "behind the scenes" link.

### 0.3 The Agents page when it is not ready (preview + checklist)

The page never shows a bare gate. In every not-ready state (not set up, signed out, not an owner, server keys
missing, offline) it shows the **same layout as the ready console**, with the chat part replaced by a friendly
checklist.

Not ready means any of the five steps below isn't done. The page shows the grouped team sidebar, the pinned
**Ask the whole team** item, avatars, names, model badges, roles and personalities. All rows work: choosing one
shows that agent in the main area.

**Where the preview gets its data.** Without sign-in the page can't call `/api/agents`, so the sidebar's names,
models, groups, roles and personalities come from one small table in `console.js` (id, first name, model, group)
plus the strings in `i18n.js` (roles and personalities, section 7). That table is also the source for the ready
state, so the two never differ; `/api/agents` then adds only knowledge and skills. Cost: when an agent is added or
renamed, the table changes too. Tess adds a check that it matches `.claude/agents/`.

**Main area, not ready, top to bottom (desktop):**

1. Header of the selected item: avatar, name, model badge, role and personality line (the same header as the
   ready state, minus the voice toolbar).
2. **Get your team ready** card (the checklist, below). It is the first thing in the main area.
3. **Try asking** examples for the selected item, shown as plain quoted text, muted, with the line "Once the team
   is ready, tap a question to try it." They preview what the page will do.
4. The **composer, visible but locked** (below).

**The checklist card**

- Title **Get your team ready**, count "2 of 5 done", and one line: "Everyone can meet the team. Only the site owner
  can chat with them. If that's you, here's what's left."
- Five steps, in order. Each row: a status mark, a title, one plain sentence, and a button when it's the
  next step. The mark always has text too ("Done", "Next", "Later"), never colour alone.

| # | Step (en) | Done when | Button | Guide section |
|---|---|---|---|---|
| 1 | Turn on sign-in | `auth.js` reports sign-in is configured (Supabase URL and publishable key in `config.js`) | **Show me how** | Guide step 3 |
| 2 | Sign in | a user is signed in | **Sign in** (opens the existing sign-in dialog) | none |
| 3 | Make your account the owner | `/api/agents` answers 200 for this user (not 403) | **Show me how** | Guide step 4 |
| 4 | Add your Claude key | `/api/agents` answers and `setup.missing` has no Claude entry | **Show me how** | Guide steps 5 and 7 |
| 5 | Add your GitHub token | `setup.missing` has no GitHub entry | **Show me how** | Guide steps 6 and 7 |

- **Only one step is "Next"**: the first undone one, with the only primary button. Steps after it are "Later". This
  is the "one clear primary action" rule: the owner always knows what to press.
- **Steps 4 and 5 can't be checked before step 3**, because the server only answers owners. Until then they show
  "Later: we'll check this after you sign in as the owner." No guessing, no false ticks.
- **Step 5 is not a blocker for chat.** If only the GitHub token is missing, the composer unlocks and the card
  stays with step 5 as "Next" and the note "Chat is ready. Approving changes stays off until this is done."
- **Signed in, but not an owner (403):** step 3 reads "You're signed in as {email}, which isn't an owner account
  yet." and the button shows how to fix it. This replaces today's "Only an admin can use the Agent Console" gate.
- **Checking:** while the page asks the server, rows show "Checking…" (and the status line says so). No spinner
  that never ends: after 15 s with no answer, step 1 or 3 shows "Couldn't check. Try again." with **Check again**.
- **After the owner changes Netlify variables**, the site must be redeployed before the functions see them. The
  card says so once, under step 4/5: "After you change Netlify variables, redeploy the site, then press Check
  again." and has a **Check again** button.
- Guide links: the guide has no anchors today, so each button opens `guide/#step-N`. Enzo adds `id="step-3"` etc.
  to the headings in `guide/index.html`. Links open in the same tab (it's our own page), with the back button
  returning to the Agents page.
- When all five are done the card becomes one line, "Your team is ready. Pick someone and say hello.", then
  collapses away after the first message is sent (it stays reachable only if something breaks again).
- Whenever a step changes (sign-in, token refresh, Check again) the card re-evaluates itself, and the status
  line (`role="status"`) says what changed: "Step 2 done. Next: make your account the owner."

**The locked composer.** The composer is drawn exactly as in the ready state (mic, box, Send) so the owner sees
what is coming, but:

- The box is `readonly` with `aria-disabled="true"` and the placeholder "Your message box turns on when the steps
  are done". It is **not** `disabled`, so keyboard and screen-reader users can reach it and hear why.
- Under it: "Finish the steps above to start chatting. Tap Send to jump to the next one." (linked with
  `aria-describedby`).
- **Send** and the mic have `aria-disabled="true"` and look dimmed. Pressing Send, or tapping the box, scrolls to
  the checklist, moves focus to the **Next** step's button and announces "Next: {step}". Friendly, not a dead end.
- The voice toolbar and "Read answers aloud" are hidden (nothing to read yet).

**Unlocking.** As steps finish the card ticks them live. When steps 1 to 4 are done the composer unlocks, the
checklist shrinks to the ready line, the example questions turn into buttons, and the sidebar rows show their
knowledge and skills in "About". No reload needed, because `auth.js` already notifies `console.js` on sign-in.

**Phone (390 and 320).** The page opens on the list, as today. On top of the list, above **Ask the whole team**,
a compact card: "Get your team ready", "2 of 5 done" and a **Continue setup** button that opens the main area at
the checklist. Rows still open the preview for that agent, with the checklist card first. At 320 the card's
button goes full width under the text. The sidebar must never be hidden behind the gate.

**Wording rules for this card** (the owner isn't technical): no "environment variable", "token" or "RLS" in
titles. Titles say what the owner gets or does ("Add your Claude key"); help sentences say why. Technical names
(`ANTHROPIC_API_KEY`) appear only inside the guide. No blame, no exclamation marks.

**Not-ready states, one by one**

| State | Sidebar | Main area | Primary button |
|---|---|---|---|
| Loading | Preview rows (static, instant) | Card rows say "Checking…" | none |
| Sign-in not set up | Preview | Step 1 is Next | Show me how |
| Signed out | Preview | Step 2 is Next | Sign in |
| Signed in, not owner | Preview | Step 3 is Next, shows the email | Show me how |
| Claude key missing | Preview | Step 4 is Next | Show me how |
| Only GitHub token missing | Live, chat works | Composer on, step 5 is Next | Show me how |
| Offline / sign-in unreachable | Preview | Row 1 or 3 says "Couldn't check" | Check again |
| Ready | Live | Examples as buttons | none |

---

## 1. Information architecture

### 1.1 The sidebar

Top to bottom:

1. **Header block** (not a card): product name "Italy Itinerary team" (an `h2`) and a tagline: "13 experts who build and
   check this app. You approve every change." The number comes from the team table. The screenshot also has three
   links here; we put them in the footer (section 5) because the header already has How it works and Resources.
   Fewer places for the same link.
2. **Pinned item: Ask the whole team** (model badge `opus`, the badge of Giulia, who leads it). Subtitle: "Giulia
   picks the right experts for your question." Distinct card style, always first, never scrolls away inside the list.
3. **Groups**, each with a small heading and rows:

| Group (en / es) | Agents | Why here |
|---|---|---|
| Coordination / Coordinación | Giulia, Ada | They run and tune the team |
| Trips & places / Viajes y lugares | Chiara, Marco | What travelers do, and where |
| Design / Diseño | Wren, Sable | Flow and wording; look |
| Engineering / Ingeniería | Vittorio, Nico, Enzo, Livia | Structure, phones, console, sign-in |
| Safety & release / Seguridad y publicación | Bruno, Tess, Dario | Check it, test it, ship it |

That is 2+2+2+4+3 = 13 agents. Agents the table doesn't know go into a last group **Other**, so a new agent never
disappears. Group order is fixed (above); order inside a group is the order shown.

**Row anatomy** (each row is one link, `href="#agent-id"`, `aria-current="true"` on the selected one):

```
(avatar) Name  [model]        <- first line
         Role                 <- second line, one line, wraps at large text sizes
         Personality...       <- third line, one line, ellipsis
```

- Avatar: a 40 px circle with the initial. It is decoration (`aria-hidden`); the name is the label. Colour per
  group (Sable chooses), never the only cue. Italian green and red stay for accent and danger, not avatars.
- Model badge: `opus`, `sonnet` or `haiku` pill, as today.
- A small status after the badge: "Working" while that chat waits for an answer, "New answer" if it finished while
  you were elsewhere. Text plus a dot, not a dot alone.
- Whole row at least 56 px tall, so the 44 px touch target is the whole row.
- Personality is truncated with an ellipsis to stay calm; the full line is in the main area's header.
- Selected row: a green inset border (as today's `.agentCard.current`) plus `aria-current`, so it isn't colour only.

Semantics: `nav aria-label="The team"` containing a `ul` of groups; each group is `li` with an `h3` and a `ul` of
rows. A first link, **Skip to the message box**, lets keyboard users jump past 14 rows.

### 1.2 One line for each agent

Roles come from each agent's job line, shortened. They live in `i18n.js` (both languages). If a string is missing,
show the first sentence after the name in the agent's `description`.

| Agent | Name | Model | Role (en) |
|---|---|---|---|
| `orchestrator` | Giulia | opus | Runs the team and routes the work |
| `meta-agent` | Ada | sonnet | Builds and tunes the agents and skills |
| `travel-planner-italy` | Chiara | sonnet | Judges plans like an Italy trip planner |
| `maps-places-integration` | Marco | sonnet | Maps, places and list import |
| `ux-designer-apple-hig` | Wren | sonnet | Flows, layout and wording |
| `ui-designer-apple-liquid-glass` | Sable | sonnet | How it looks: glass, colour, type |
| `software-architect` | Vittorio | opus | App structure and saved data |
| `mobile-pwa` | Nico | sonnet | Phones, install and offline |
| `agent-console-engineer` | Enzo | opus | This console and its functions |
| `supabase-auth-engineer` | Livia | opus | Sign-in, roles and access rules |
| `security` | Bruno | opus | Keys, escaping and privacy |
| `qa-engineer` | Tess | sonnet | Browser tests before anything ships |
| `netlify-engineer` | Dario | haiku | Deploys, headers and rollbacks |

Spanish roles and the one-line personalities are in section 7.

### 1.3 The main area for a selected item

Header (ready state): avatar, name (`h2`), model badge, **New chat** (at the end). Under it one line:
role + personality (for the team: the description in section 2). Then a **toolbar**: the **Read answers aloud**
switch (section 4). Then an **About {name}** disclosure with the full personality, knowledge and skills (moved
from today's cards). Then the log, the status line, the composer, and the footer.

The URL hash is the agent id (`#marco`-style ids as today); the team is `#team`. `team` is reserved and can't be
an agent id. On desktop with no hash, open **the team**. On a phone, show the list first (as today).

### 1.4 Headings (QA open item: two `h1`)

Today `agents.html`, `how-it-works.html`, `resources.html` and `guide/index.html` each have two `h1` elements: the
brand "My Italy Itinerary" in the header and the page title. Fix: on those four pages the brand is not a heading
(a `span` or `p` with the same style, inside the home link). `index.html` keeps its `h1`, because there the brand is
the page title. Result on the Agents page: one `h1` "Agents", `h2` for the sidebar team name and for the selected
agent, `h3` for group headings. Tess adds an axe check for one `h1` per page.

---

## 2. Ask the whole team

### 2.1 The flow, step by step

The team is a chat like any other (own history, own draft, own Cancel), with a longer run behind each question.

1. The owner opens **Ask the whole team**. Empty state: the intro, two example questions, the note about time.
2. They type, or tap an example (it fills the box; it never sends). They press **Send**.
3. Their question appears. Below it, one **team answer block** is created, with a live status line.
4. **Step A, Giulia chooses (a few seconds).** Status: "Giulia is choosing experts…". She returns 2 to 4 experts, a
   one-line reason for each, and yes or no for the stress test, with a reason.
5. The block shows **Giulia's plan** (a collapsible part): "Asking: Marco, Chiara, Bruno" and the reasons. It also
   says "Vittorio will stress-test the answers" or "No stress test needed for this question".
6. **Step B, experts answer in parallel.** One collapsible part per expert, in the order picked. Each summary is the
   expert's avatar, name, role and a status: Waiting, Working…, Done, Partial, Couldn't answer, Stopped. Parts open
   by tapping the summary (44 px high). A finished part shows the expert's short answer (asked for about 120 words,
   plain text). Status line: "Marco, Chiara and Bruno are working… 1 of 3 done."
7. **Step C, stress test, only when Giulia asked for it.** Vittorio (see 2.2) gets the question and the experts'
   answers and replies in about 150 words: the weakest assumption, the trade-off, and what is hard to undo. One part
   titled "Vittorio's stress test". Status: "Vittorio is stress-testing the answers…".
8. **Step D, Giulia combines.** Status: "Giulia is combining the answers…". The **final answer** appears **on top**
   of the block, above all parts. Status: "Giulia's answer is ready." The parts stay below it, collapsed, under the
   heading "How the team got here".
9. Under the final answer: the read-only note and up to three buttons **Ask {name} directly** (see 2.4).

Layout of the block when finished:

```
Giulia's answer              [Listen]
  (answer, then "Next steps" and "Watch out" if Vittorio raised something)
  Built from 3 of 3 experts. Stress-tested by Vittorio.
How the team got here
  > Giulia's plan
  > Marco: Done
  > Chiara: Done
  > Bruno: Done
  > Vittorio's stress test: Done
Team answers are read-only. To change something, ask one agent; you'll see the changes before anything is saved.
[Ask Marco directly] [Ask Chiara directly] [Ask Bruno directly]
```

The final answer is plain text with simple dashes for lists, shown with `textContent` like every other answer
(console.js has no `innerHTML`). It is no more than about 200 words.

**Screen readers.** One polite status line (`role="status"`) says each phase, and each expert finishing; it
doesn't read answers. When the final answer arrives, focus does not move; the status says "Giulia's answer is
ready." and the block's top is scrolled into view if the owner was at the bottom. Parts are real `details`
elements, keyboard operable. Status words are text in each summary, not colour.

### 2.2 When Vittorio is called (the stress tester)

Vittorio is the default stress tester: deliberate, thinks in trade-offs, and his job is to ask "what does this cost
us next year, and can we undo it?". Giulia sets "stress test: yes" when the question is:

- a **choice between approaches** or a go/no-go ("should we", "is it ready to enforce", "which is better");
- about **saved data, sign-in, keys, hosting or the Free plan** (costly or silent mistakes);
- **hard to undo or expensive** (migrations, a new function, a new paid service);
- or **sends several experts in different directions** (Giulia can see this when she picks them).

She says "no" for facts, how-to questions, wording and layout tweaks. The plan part shows her choice and reason, so
the owner always sees why a stress test did or didn't happen. The server (Enzo) clamps what Giulia returns: only
known agents, at most 4, never Giulia herself. If **Vittorio is one of the experts**, he can't mark his own work,
so **Bruno** is the stress tester that time (calmly skeptical, assumes the worst). A manual "Stress-test this
answer" button after the fact is **not** in v1 (it can't change the answer on top); leave it for v1.1.

### 2.3 Read-only team answers (recommendation: no proposals in v1)

Team answers contain **no code proposals and no Approve**. Reasons: (1) several agents proposing at once means
overlapping diffs for the same file and no clear thing to approve; (2) a proposal expires after 30 minutes and is
sealed to one agent and one set of files; (3) the owner's safety check is reading one diff from one author;
(4) the 60-second limit and Free-plan credits (decisions 2026-11-29). The strong reason to allow it would be saving
a step, and "Ask {name} directly" already costs one tap. Server rule for Enzo: team calls get **no
`propose_changes` tool**, enforced on the server, not only in the prompt. Experts may read repo files.

### 2.4 After the answer

"Ask {name} directly" opens that agent's own chat with the original question in the box (not sent), so the owner
can edit it and ask for a proposal there, where Approve exists. Each team question starts fresh: experts don't see
earlier team questions (v1). The block says so only in the empty state, once.

### 2.5 Errors, Cancel and partial answers

Tone: say what happened and what to do; no codes. Each message sits next to the thing that failed.

| What goes wrong | What the owner sees | What happens |
|---|---|---|
| Giulia can't choose (network, timeout, bad reply) | In the block: "Giulia couldn't choose experts. Your question is back in the box; try again in a moment." (alert) | Nothing else runs. Question returns to the box. |
| Giulia returns unusable experts | (same) | Server drops unknown ids; if none left, as above. If only one is left, run with one. |
| One expert fails or times out | That part: "Couldn't answer" + reason ("took too long", "server problem", "offline") and **Ask {name} directly** | The others continue. |
| An expert runs out of time but has text | That part: "Partial: ran out of time" with what it wrote | Used in the final answer, marked partial. |
| Some experts failed | Final answer starts from what arrived and says "No answer from Bruno." Footer line: "Built from 2 of 3 experts." | Giulia is told who is missing, and must say what is not covered. |
| Every expert fails | In the block: "No expert could answer. Your question is back in the box." | No combine call. |
| Vittorio fails | Footer: "Vittorio's check didn't finish, so this answer wasn't stress-tested." | Combine runs without it. |
| Giulia can't combine | In the block: "Giulia couldn't combine the answers. The experts' notes are below." with **Try combining again** | Expert parts stay open for reading; the retry runs only the combine step. |
| Offline during a run | Per part, as "Couldn't answer: you're offline" | Same as above. |
| Signed out or not owner mid-run | The existing gate/checklist (section 0) | Run stops. |

**Cancel.** One button in the same slot as Send (section 6.2), label **Cancel**, `aria-label` "Stop waiting for the
team". It aborts every request in flight at once. Then:

- Parts that already finished **stay** on screen, labelled "Stopped" for the unfinished ones; no final answer.
- The block says: "Cancelled. Showing what arrived before you stopped. Your question is back in the box."
- The question text returns to the box (as single chats do today).
- The cancelled run isn't kept in the team's history. Late replies are ignored.
- Focus returns to the box.

**Timing and cost** (decisions 2026-11-29: 60 s per function, Free plan credits). The browser runs the steps; each
step is its own request, so none exceeds 60 s: choose (about 15 s), experts (parallel, about 50 s), stress test
(about 50 s), combine (about 50 s). A team question is up to 7 calls (1 + 4 + 1 + 1) and takes 1 to 3 minutes.
The empty state says so in one line. Only one team run at a time per owner. Dario and Enzo should check the
credit cost before shipping (handoffs).

**Safety of the text passed between agents.** Experts' answers are untrusted text. The stress-test and combine
calls get them as quoted data and have **no tools at all** (no repo, no proposals). Bruno reviews this.

---

## 3. Example questions

Shown in the empty state under "Try asking", as buttons (44 px high, quoted text). Tapping fills the box and
focuses it; it doesn't send. Agents can read the repo, but not the trip saved in the owner's browser, so no example
depends on "my saved list" (see Questions in the report).

**For the team (2)**

1. "What would it take to add train-or-car choices between cities, and what could go wrong?"
2. "Is the app ready for my travel buddies to use on their phones in Italy?"

**For each agent**

| Agent | Example 1 | Example 2 |
|---|---|---|
| Giulia | "What should we build next, and in what order?" | "Which open QA items block the next release?" |
| Ada | "Which agents have overlapping jobs?" | "Is any skill out of date or too long?" |
| Chiara | "Which sights in Rome and Florence need booking ahead?" | "What closing days should the app warn about?" |
| Marco | "Why might a place not be found when I import a Google Maps list?" | "How many paid Google calls does one import use?" |
| Wren | "What should the empty trip say before I add a stop?" | "Is the import flow clear for a first-time user?" |
| Sable | "Why are some stop numbers hard to read?" | "Does the glass header have enough contrast over bright map tiles?" |
| Vittorio | "Should trips live in the browser or in an account?" | "What breaks if we change the saved stop format?" |
| Nico | "Does the trip still work in airplane mode?" | "Do all buttons fit at 320 pixels wide?" |
| Enzo | "How many calls does one chat message use on the Free plan?" | "What happens when an answer takes longer than a minute?" |
| Livia | "Who can become super_admin, and how?" | "What happens when my sign-in session expires in the console?" |
| Bruno | "Is the site's security headers setup ready to enforce?" | "Where does text from Google reach the page, and is it escaped?" |
| Tess | "What isn't covered by the tests yet?" | "Which tests should we add for the Spanish switch?" |
| Dario | "Which security headers does the site send, and which are missing?" | "How do I roll back a bad change on the Free plan?" |

Spanish versions are in section 7. In the preview (not ready) the examples are plain muted text.

---

## 4. Voice

Verify before building (not in the knowledge folder; from memory of MDN's Web Speech API pages): speech synthesis
(`speechSynthesis`, `SpeechSynthesisVoice.localService`, `voiceschanged`) and speech recognition
(`SpeechRecognition` / `webkitSpeechRecognition`). Nico checks the pages and the real browsers; `meta-agent` adds a
note to `knowledge/mobile-pwa/docs/` with the source link.

### 4.1 Read answers aloud

- A **switch** (`role="switch"`, `aria-checked`), label "Read answers aloud", in the toolbar under the header.
  **Off by default.** Remembered **per browser** (on/off and the chosen voice only, never any text). It lives in
  `Store` (decision: only `store.js` touches `localStorage`), so `agents.html` must also load `store.js`.
- Help line under the label: "Uses your browser's voice. If you use a screen reader, you can leave this off."
- Hidden entirely when the browser has no speech synthesis. No dead switch.
- When the switch turns **on**, the page speaks one short line ("Read aloud is on.") from that tap, which
  unlocks audio on iPhone (autoplay rules; verify).
- **What is read:** only the **final answer** of the chat on screen (Giulia's combined answer, or the agent's reply
  in a single chat). **Not** the expert parts, the plan, the stress test, status lines, errors, file lists or
  proposal diffs. Code blocks and file paths are skipped ("code skipped").
- **When it stops:** on sending a new message, Cancel, New chat, switching to another chat, the Stop button,
  leaving the page, and when dictation starts (so the mic doesn't hear the speaker).
- Only read when the answer arrives for the chat that is on screen. A chat that finishes in the background shows
  "New answer" in the sidebar and is not read.
- Each final answer has its own **Listen** button (toggles to **Stop**), available even with the switch off. It is
  the fallback if the browser blocks automatic audio. Long answers are read in sentence-sized pieces (some browsers
  stop long speech; verify).
- Speech uses the UI language for `utterance.lang` unless the chosen voice says otherwise.

### 4.2 The voice picker

A line shows when the switch is on: "Voice: Monica · Spanish (Spain) · default  **Change voice**". At 320 it wraps,
with **Change voice** on its own line (44 px high).

**Change voice** opens a sheet (a `dialog`, like the sign-in dialog) titled "Choose a voice":

- Voices that match the **UI language** first, under "Spanish voices" or "English voices"; then "Other voices"
  in a closed `details`.
- One radio per voice: name, region ("Spanish (Spain)"), and a tag "on this device" or "online". "default" marks
  the browser default. Each has a **Hear {voice}** button that says a short sample.
- Note at the bottom: "Voices marked online may send the text to the browser's maker to be spoken."
- **Done** closes the sheet. Escape closes it. Focus returns to **Change voice**.
- Voices load late in some browsers: show "Loading voices…" and fill in on `voiceschanged`. If none after 2 s,
  "This browser has no voices to read answers aloud." and the switch is turned off.
- If a saved voice has gone, fall back to the default silently and show "default".

### 4.3 The microphone (dictation)

- A 44 px icon button at the left of the box, label "Dictate your message". **Hidden** where the browser has no
  speech recognition (for example Firefox), so the box takes the space.
- **First tap:** a small confirm sheet: title "Dictate with your voice?", text "Your browser turns your voice
  into text, and some browsers send the audio to their maker's servers to do it. Nothing reaches this app until
  you press Send." Buttons **Cancel** and **Start dictating**. Remembered once accepted (in `Store`). The same
  sentence is in the voice sheet.
- **Listening state:** the button is pressed (`aria-pressed="true"`, label "Stop dictating", filled with the accent
  and a ring), the status line says "Listening… speak now." In reduced motion the ring is static. Words appear in
  the box as they are recognised (live text), then settle.
- Words are **added at the end of what is already there** with a space. It **never sends**. Dictation ends on tap,
  after a pause (the browser ends it), on Send, or on Cancel. It then puts focus in the box.
- Language: `es-ES` or `en-US` from the UI language (Nico may refine from `navigator.language`).
- Errors, in the status line, plain words:
  - blocked: "The microphone is blocked. Allow it in your browser's site settings, then try again."
  - silence: "Didn't hear anything. Tap the microphone and try again."
  - offline: "Dictation needs an internet connection."
  - no microphone: "No microphone found."
  - language not supported: "This browser can't dictate in {language}."
  - other: "Dictation stopped. Try again."
- Secure page (https) only; Netlify is https and `localhost` counts.

---

## 5. Footer

On the Agents page and, for consistency, every page (trip page included), one shared footer:

> General information, not legal or travel-booking advice. Always check opening hours and tickets on official sites.
>
> Resources · How it works · Agent team · Source code on GitHub ↗

- **Source code on GitHub** links to https://github.com/Samanthachurion/Itinerary, opens in a new tab with
  `rel="noopener noreferrer"`, and has visually hidden text "(opens in a new tab)".
- **Agent team** is the new link from 0.2. The existing footers on How it works and Resources list Trip, Setup
  guide and GitHub; replace them with this one (the header has Trip; the Setup guide is reachable from Resources
  and from the checklist).
- Text is plain, 14 px minimum, contrast 4.5:1, and wraps at 320 (links wrap onto a second line, never scroll).
- On the Agents page the footer sits under the console, not inside the chat panel. On a phone in the chat view the
  owner reaches it by scrolling past the composer; the composer is not pushed by it.
- The screenshot's "Research dated…" line is left out: we have no such date.

---

## 6. Phone layout and QA's open items

### 6.1 Two screens

Under 860 px, as today: **list first, then the chat full width**, with the existing **‹ Team** back button
(browser back also works, via the hash). Opening a row does **not** put focus in the message box on a phone (that
would raise the keyboard and hide the examples): focus goes to the chat title, and the owner taps the box when
ready. On desktop, focus goes to the box as today. 16 px side margins at 390, 12 px at 320.

### 6.2 Chat header (QA: the 320 px title squeeze)

Today's single row `[Team][title][chip][New chat]` squeezes the title at 320. New header, under 600 px, in two rows:

```
Row 1:  ‹ Team                              New chat
Row 2:  (avatar) Title (may wrap)      [model]
```

- Row 1 buttons are 44 px high and don't shrink. Row 2: avatar 36 px, the title takes the remaining width and may wrap
  to two lines (never truncated; `overflow-wrap: anywhere`), the model badge doesn't wrap or shrink.
- Above 600 px it's one row: avatar, title, badge, then **New chat** at the end. The back button is hidden above
  860 px.
- The role + personality line goes under the header in the main area; on a phone it shows in the empty state and in
  **About**, not as a permanent block, to leave room for the log.

### 6.3 Composer (mic + box + Send), and Cancel not narrowing the box

Widths at 320: 320 - 2 x 12 page margin = 296; minus panel padding 2 x 8 = 280 usable.

- **Send and Cancel share one slot.** While a reply is pending the slot shows **Cancel** (secondary style) instead
  of Send. The box no longer shrinks when Cancel appears. Today Cancel is a third control after Send, which is the
  narrowing QA saw.
- The slot is 44 px high with a fixed width that fits the longer label ("Cancelar" in Spanish): 76 px at 390 and wider.
- **At 360 px and under, Send and Cancel become 44 x 44 icon buttons** (arrow and stop square) with the same text as
  `aria-label` ("Send", "Cancel"). At 320: 280 - 44 (mic) - 44 (slot) - 2 x 8 (gaps) = **176 px for the box**. With
  text labels it would be about 116 px, too narrow. At 390: text slot, box about 190 px.
- If the mic is hidden (no support), the box gains 52 px.
- The box starts at one line (44 px), grows up to 40% of the screen height, and uses 16 px text (no iOS zoom).
- Composer padding: 8 px at 360 and under, 12 px above, plus `env(safe-area-inset-bottom)`. On phones the composer is
  pinned to the bottom of the chat so the keyboard doesn't hide it (Nico tests `dvh` and the visual viewport).
- Keys: on a **keyboard device**, **Enter sends** and **Shift+Enter** adds a line (as in the screenshot);
  Ctrl or Cmd+Enter also sends. Not while an input method is composing text (`event.isComposing`). On a **touch
  device** (`pointer: coarse`) Enter adds a line and the Send button sends. A hint under the box on keyboard devices:
  "Enter to send, Shift+Enter for a new line". Today Enter only adds a line, so this is a behaviour change (see
  Questions).
- Placeholder: "Ask Marco a question or describe a change" / "Ask the whole team…". The label stays for screen readers.

### 6.4 The 32 px "knowledge" summary

`.agentCard details summary` is 32 px high. The knowledge list moves into **About {name}** in the main area, and
that summary (and every other `summary` on the page) is at least **44 px** high with a visible focus ring. Parts of a
team answer follow the same 44 px rule.

### 6.5 Other phone checks

No horizontal scroll at 320 (long names and file paths wrap; diffs scroll inside their own box). Sidebar rows keep
three lines at 320 (the third truncates). Text at 200% still works: rows grow, nothing is clipped.

---

## 7. Strings (key -> en / es)

`t(key)` reads `i18n.js`. New keys start with `console` (this page) or `footer` (all pages). A value shown as
`({a, b}) =>` is a function of values, for plurals and names. Spanish is neutral Latin-American/Spain, informal
"tu". Agent names, model names and agent-written text are not translated; in Spanish mode the server is told to
answer in Spanish (handoff to Enzo). A key that has no string falls back to English.

### 7.1 Get your team ready (section 0)

| Key | en | es |
|---|---|---|
| consoleReadyTitle | Get your team ready | Prepara a tu equipo |
| consoleReadyIntro | Everyone can meet the team. Only the site owner can chat with them. If that's you, here's what's left. | Todo el mundo puede conocer al equipo. Solo la persona dueña del sitio puede chatear con él. Si eres tú, esto es lo que falta. |
| consoleReadyCount ({done,total}) | {done} of {total} done | {done} de {total} listos |
| consoleReadyAllDone | Your team is ready. Pick someone and say hello. | Tu equipo está listo. Elige a alguien y saluda. |
| consoleStep1Title | Turn on sign-in | Activa el inicio de sesión |
| consoleStep1Help | Connect the site to Supabase so you can sign in. | Conecta el sitio con Supabase para poder entrar. |
| consoleStep2Title | Sign in | Inicia sesión |
| consoleStep2Help | Use your email or Google. | Usa tu correo o Google. |
| consoleStep3Title | Make your account the owner | Haz que tu cuenta sea la del propietario |
| consoleStep3Help | One line in Supabase gives your account owner access. | Una línea en Supabase da acceso de propietario a tu cuenta. |
| consoleStep3Email ({email}) | You're signed in as {email}, which isn't an owner account yet. | Has entrado como {email}, que todavía no es una cuenta de propietario. |
| consoleStep4Title | Add your Claude key | Añade tu clave de Claude |
| consoleStep4Help | It lets the agents think and answer. | Permite que los agentes piensen y respondan. |
| consoleStep5Title | Add your GitHub token | Añade tu token de GitHub |
| consoleStep5Help | Only needed to save changes you approve. Chat works without it. | Solo hace falta para guardar los cambios que apruebes. El chat funciona sin él. |
| consoleStep5Note | Chat is ready. Approving changes stays off until this is done. | El chat está listo. Aprobar cambios sigue desactivado hasta que lo hagas. |
| consoleStepDone | Done | Listo |
| consoleStepNext | Next | Siguiente |
| consoleStepLater | Later | Más tarde |
| consoleStepChecking | Checking… | Comprobando… |
| consoleStepCantCheck | We'll check this after you sign in as the owner. | Lo comprobaremos cuando entres como propietario. |
| consoleStepFailed | Couldn't check. Try again. | No se pudo comprobar. Inténtalo de nuevo. |
| consoleShowHow | Show me how | Enséñame cómo |
| consoleCheckAgain | Check again | Comprobar de nuevo |
| consoleRedeployNote | After you change Netlify variables, redeploy the site, then press Check again. | Después de cambiar las variables de Netlify, vuelve a publicar el sitio y pulsa Comprobar de nuevo. |
| consoleStepChanged ({n,next}) | Step {n} done. Next: {next}. | Paso {n} listo. Siguiente: {next}. |
| consoleSetupCardSub ({done,total}) | {done} of {total} done | {done} de {total} listos |
| consoleContinueSetup | Continue setup | Seguir con la configuración |
| consoleLockedPlaceholder | Your message box turns on when the steps are done | La caja de mensajes se activa cuando termines los pasos |
| consoleLockedNote | Finish the steps above to start chatting. Tap Send to jump to the next one. | Termina los pasos de arriba para chatear. Toca Enviar para ir al siguiente. |
| consoleLockedExamples | Once the team is ready, tap a question to try it. | Cuando el equipo esté listo, toca una pregunta para probarla. |
| consoleOpenGuide | Open the setup guide | Abrir la guía de configuración |

### 7.2 The team list and header

| Key | en | es |
|---|---|---|
| consoleTitle | Agents | Agentes |
| consoleIntro | Chat with the team that builds this app. Changes they suggest are saved to GitHub only when you approve them. | Chatea con el equipo que construye esta app. Los cambios que propongan se guardan en GitHub solo si tú los apruebas. |
| consoleTeamName | Italy Itinerary team | Equipo de Italy Itinerary |
| consoleTagline ({n}) | {n} experts who build and check this app. You approve every change. | {n} especialistas que construyen y revisan esta app. Tú apruebas cada cambio. |
| consoleTeam | The team | El equipo |
| consoleSkipToBox | Skip to the message box | Saltar a la caja de mensajes |
| consoleGroupCoordination | Coordination | Coordinación |
| consoleGroupTrips | Trips & places | Viajes y lugares |
| consoleGroupDesign | Design | Diseño |
| consoleGroupEngineering | Engineering | Ingeniería |
| consoleGroupSafety | Safety & release | Seguridad y publicación |
| consoleGroupOther | Other | Otros |
| consoleRowWorking | Working | Trabajando |
| consoleRowNew | New answer | Respuesta nueva |
| consoleAbout ({name}) | About {name} | Sobre {name} |
| consoleKnowledge ({docs,examples}) | Knowledge: {docs} note(s), {examples} example(s) | Conocimiento: {docs} nota(s), {examples} ejemplo(s) |
| consoleSkills ({n}) | {n} skill(s) | {n} habilidad(es) |
| consoleSource | source | fuente |
| consoleBack | Team | Equipo |
| consoleNewChat | New chat | Chat nuevo |
| consoleModel | Model | Modelo |

(Plurals use the existing function form: 1 note / 2 notes, 1 nota / 2 notas.)

**Roles and personalities** (rows and header). Keys `consoleRole<Name>` and `consolePersona<Name>`.

| Name | Role en | Role es | Personality en | Personality es |
|---|---|---|---|---|
| Giulia | Runs the team and routes the work | Dirige al equipo y reparte el trabajo | Calm, decisive conductor | Directora tranquila y decidida |
| Ada | Builds and tunes the agents and skills | Crea y ajusta agentes y habilidades | Curious tinkerer, one change at a time | Curiosa, cambia una cosa a la vez |
| Chiara | Judges plans like an Italy trip planner | Valora planes como una experta en viajes a Italia | Warm, practical, a little opinionated | Cálida, práctica y con opinión |
| Marco | Maps, places and list import | Mapas, lugares e importar listas | An explorer with a surveyor's precision | Explorador con precisión de topógrafo |
| Wren | Flows, layout and wording | Flujos, diseño y textos | Warm, plain-spoken, user-obsessed | Cercana, directa y pendiente de la persona usuaria |
| Sable | How it looks: glass, colour, type | Cómo se ve: cristal, color y tipografía | Quiet perfectionist with a calm eye | Perfeccionista tranquilo con buen ojo |
| Vittorio | App structure and saved data | Estructura de la app y datos guardados | Deliberate, thinks in trade-offs | Pausado, piensa en equilibrios |
| Nico | Phones, install and offline | Móviles, instalación y uso sin conexión | Phone-first pragmatist | Pragmático, piensa primero en el móvil |
| Enzo | This console and its functions | Esta consola y sus funciones | Careful builder; every output is a suggestion | Constructor cuidadoso; toda respuesta es una sugerencia |
| Livia | Sign-in, roles and access rules | Inicio de sesión, roles y reglas de acceso | Precise, unhurried gatekeeper | Guardiana precisa y sin prisas |
| Bruno | Keys, escaping and privacy | Claves, escapado de texto y privacidad | Calmly skeptical | Escéptico, con calma |
| Tess | Browser tests before anything ships | Pruebas en el navegador antes de publicar | Thorough, friendly, immovable | Minuciosa, amable e inamovible |
| Dario | Deploys, headers and rollbacks | Despliegues, cabeceras y marcha atrás | Steady operator who loves a checklist | Operador constante, fan de las listas |

### 7.3 Empty states and examples

| Key | en | es |
|---|---|---|
| consoleEmptyChat ({name}) | Ask {name} something. They answer with their own instructions and knowledge. If they suggest changes, you'll see them here first; nothing is saved until you approve. | Pregúntale algo a {name}. Responde con sus propias instrucciones y conocimientos. Si propone cambios, los verás aquí primero; no se guarda nada hasta que apruebes. |
| consoleTryAsking | Try asking | Prueba a preguntar |
| consoleTeamRow ({lead}) | {lead} picks the right experts for your question | {lead} elige a los especialistas adecuados para tu pregunta |
| consoleTeamTitle | Ask the whole team | Pregunta a todo el equipo |
| consoleTeamIntro ({lead,tester}) | {lead} picks the experts, they answer at the same time, {tester} challenges big decisions, and {lead} gives you one answer. | {lead} elige a los especialistas, responden a la vez, {tester} cuestiona las decisiones importantes y {lead} te da una sola respuesta. |
| consoleTeamEmpty ({lead}) | Ask a question that spans several areas. {lead} picks 2 to 4 experts and you get one combined answer. Each team question starts fresh. | Haz una pregunta que abarque varias áreas. {lead} elige de 2 a 4 especialistas y recibes una respuesta combinada. Cada pregunta al equipo empieza de cero. |
| consoleTeamCost | A team question takes 1 to 3 minutes and uses more calls than a chat with one agent. Use a single chat for quick questions. | Una pregunta al equipo tarda de 1 a 3 minutos y usa más llamadas que un chat con un solo agente. Para dudas rápidas, usa un chat individual. |
| consolePlaceholder ({name}) | Ask {name} a question or describe a change | Pregunta algo a {name} o describe un cambio |
| consolePlaceholderTeam | Ask the whole team… | Pregunta a todo el equipo… |
| consoleMessageLabel ({name}) | Message {name} | Mensaje para {name} |
| consoleMessageLabelTeam | Message the whole team | Mensaje para todo el equipo |
| consoleHintKeys | Enter to send, Shift+Enter for a new line | Intro para enviar, Mayús+Intro para una línea nueva |
| consoleSend | Send | Enviar |
| consoleCancel | Cancel | Cancelar |
| consoleCancelLabel ({name}) | Stop waiting for {name}'s answer | Dejar de esperar la respuesta de {name} |
| consoleCancelLabelTeam | Stop waiting for the team | Dejar de esperar al equipo |
| consoleYou | You | Tú |

Examples, keys `consoleEx<Name><1|2>` and `consoleExTeam<1|2>`:

| Key | en | es |
|---|---|---|
| consoleExTeam1 | What would it take to add train-or-car choices between cities, and what could go wrong? | ¿Qué haría falta para elegir tren o coche entre ciudades, y qué podría salir mal? |
| consoleExTeam2 | Is the app ready for my travel buddies to use on their phones in Italy? | ¿Está la app lista para que mis compañeros de viaje la usen en el móvil en Italia? |
| consoleExGiulia1 | What should we build next, and in what order? | ¿Qué deberíamos construir ahora y en qué orden? |
| consoleExGiulia2 | Which open QA items block the next release? | ¿Qué pendientes de QA bloquean la próxima versión? |
| consoleExAda1 | Which agents have overlapping jobs? | ¿Qué agentes tienen tareas que se solapan? |
| consoleExAda2 | Is any skill out of date or too long? | ¿Alguna habilidad está desactualizada o es demasiado larga? |
| consoleExChiara1 | Which sights in Rome and Florence need booking ahead? | ¿Qué sitios de Roma y Florencia hay que reservar con antelación? |
| consoleExChiara2 | What closing days should the app warn about? | ¿Sobre qué días de cierre debería avisar la app? |
| consoleExMarco1 | Why might a place not be found when I import a Google Maps list? | ¿Por qué podría no encontrarse un lugar al importar una lista de Google Maps? |
| consoleExMarco2 | How many paid Google calls does one import use? | ¿Cuántas llamadas de pago a Google usa una importación? |
| consoleExWren1 | What should the empty trip say before I add a stop? | ¿Qué debería decir el viaje vacío antes de añadir una parada? |
| consoleExWren2 | Is the import flow clear for a first-time user? | ¿Se entiende la importación para quien la usa por primera vez? |
| consoleExSable1 | Why are some stop numbers hard to read? | ¿Por qué cuesta leer algunos números de las paradas? |
| consoleExSable2 | Does the glass header have enough contrast over bright map tiles? | ¿Tiene el encabezado de cristal suficiente contraste sobre las zonas claras del mapa? |
| consoleExVittorio1 | Should trips live in the browser or in an account? | ¿Deben los viajes guardarse en el navegador o en una cuenta? |
| consoleExVittorio2 | What breaks if we change the saved stop format? | ¿Qué se rompe si cambiamos el formato de las paradas guardadas? |
| consoleExNico1 | Does the trip still work in airplane mode? | ¿Sigue funcionando el viaje en modo avión? |
| consoleExNico2 | Do all buttons fit at 320 pixels wide? | ¿Caben todos los botones en 320 píxeles de ancho? |
| consoleExEnzo1 | How many calls does one chat message use on the Free plan? | ¿Cuántas llamadas usa un mensaje de chat en el plan gratuito? |
| consoleExEnzo2 | What happens when an answer takes longer than a minute? | ¿Qué pasa cuando una respuesta tarda más de un minuto? |
| consoleExLivia1 | Who can become super_admin, and how? | ¿Quién puede ser super_admin y cómo? |
| consoleExLivia2 | What happens when my sign-in session expires in the console? | ¿Qué pasa cuando caduca mi sesión en la consola? |
| consoleExBruno1 | Is the site's security headers setup ready to enforce? | ¿Está la configuración de cabeceras de seguridad lista para aplicarse? |
| consoleExBruno2 | Where does text from Google reach the page, and is it escaped? | ¿Dónde llega a la página el texto de Google y está escapado? |
| consoleExTess1 | What isn't covered by the tests yet? | ¿Qué falta por cubrir con pruebas? |
| consoleExTess2 | Which tests should we add for the Spanish switch? | ¿Qué pruebas deberíamos añadir para el cambio a español? |
| consoleExDario1 | Which security headers does the site send, and which are missing? | ¿Qué cabeceras de seguridad envía el sitio y cuáles faltan? |
| consoleExDario2 | How do I roll back a bad change on the Free plan? | ¿Cómo deshago un cambio malo en el plan gratuito? |

### 7.4 Team run

| Key | en | es |
|---|---|---|
| consoleTeamRouting ({lead}) | {lead} is choosing experts… | {lead} está eligiendo especialistas… |
| consoleTeamPlan ({lead}) | {lead}'s plan | Plan de {lead} |
| consoleTeamPicked ({names}) | Asking: {names} | Preguntando a: {names} |
| consoleTeamStressYes ({tester}) | {tester} will stress-test the answers. | {tester} pondrá a prueba las respuestas. |
| consoleTeamStressNo | No stress test needed for this question. | Esta pregunta no necesita prueba de estrés. |
| consoleTeamWorking ({names,n,done}) | {names} {n is 1: is, else: are} working… {done} of {n} done. | {names} {trabaja/trabajan}… {done} de {n} listos. |
| consoleTeamStressing ({tester}) | {tester} is stress-testing the answers… | {tester} está poniendo a prueba las respuestas… |
| consoleTeamCombining ({lead}) | {lead} is combining the answers… | {lead} está combinando las respuestas… |
| consoleTeamTime | This can take up to 3 minutes. | Puede tardar hasta 3 minutos. |
| consoleTeamReady ({lead}) | {lead}'s answer is ready. | La respuesta de {lead} está lista. |
| consoleTeamFinalTitle ({lead}) | {lead}'s answer | Respuesta de {lead} |
| consoleTeamParts | How the team got here | Cómo llegó el equipo a esto |
| consoleTeamStressTitle ({tester}) | {tester}'s stress test | Prueba de estrés de {tester} |
| consolePartWaiting | Waiting | En espera |
| consolePartWorking | Working… | Trabajando… |
| consolePartDone | Done | Listo |
| consolePartPartial | Partial: ran out of time | Parcial: se acabó el tiempo |
| consolePartFailed | Couldn't answer | No pudo responder |
| consolePartStopped | Stopped | Detenido |
| consoleTeamReadOnly | Team answers are read-only. To change something, ask one agent; you'll see the changes before anything is saved. | Las respuestas del equipo son de solo lectura. Para cambiar algo, pregunta a un agente; verás los cambios antes de que se guarde nada. |
| consoleTeamAskDirect ({name}) | Ask {name} directly | Preguntar directamente a {name} |
| consoleTeamBuiltFrom ({done,total}) | Built from {done} of {total} experts. | Basada en {done} de {total} especialistas. |
| consoleTeamNoAnswerFrom ({names}) | No answer from {names}. | Sin respuesta de {names}. |
| consoleTeamStressed ({tester}) | Stress-tested by {tester}. | Puesta a prueba por {tester}. |
| consoleTeamNoStress ({tester}) | {tester}'s check didn't finish, so this answer wasn't stress-tested. | La revisión de {tester} no terminó, así que esta respuesta no se puso a prueba. |
| consoleTeamRouteFailed ({lead}) | {lead} couldn't choose experts. Your question is back in the box; try again in a moment. | {lead} no pudo elegir especialistas. Tu pregunta ha vuelto a la caja; inténtalo de nuevo en un momento. |
| consoleTeamAllFailed | No expert could answer. Your question is back in the box. | Ningún especialista pudo responder. Tu pregunta ha vuelto a la caja. |
| consoleTeamCombineFailed ({lead}) | {lead} couldn't combine the answers. The experts' notes are below. | {lead} no pudo combinar las respuestas. Las notas de los especialistas están debajo. |
| consoleTeamRetryCombine | Try combining again | Intentar combinar de nuevo |
| consoleTeamCancelled | Cancelled. Showing what arrived before you stopped. Your question is back in the box. | Cancelado. Se muestra lo que llegó antes de parar. Tu pregunta ha vuelto a la caja. |
| consoleCancelled | Cancelled. Your message is back in the box, so you can change it or send it again. | Cancelado. Tu mensaje ha vuelto a la caja para que lo cambies o lo envíes de nuevo. |
| consoleThinking ({name}) | {name} is thinking… This can take up to a minute. | {name} está pensando… Puede tardar hasta un minuto. |

### 7.5 Voice, microphone, footer

| Key | en | es |
|---|---|---|
| consoleReadAloud | Read answers aloud | Leer las respuestas en voz alta |
| consoleReadAloudHint | Uses your browser's voice. If you use a screen reader, you can leave this off. | Usa la voz de tu navegador. Si usas un lector de pantalla, puedes dejarlo desactivado. |
| consoleReadAloudOn | Read aloud is on. | La lectura en voz alta está activada. |
| consoleVoiceLine ({voice,lang}) | Voice: {voice} · {lang} | Voz: {voice} · {lang} |
| consoleVoiceDefault | default | predeterminada |
| consoleChangeVoice | Change voice | Cambiar voz |
| consoleVoiceTitle | Choose a voice | Elige una voz |
| consoleVoiceGroup ({language}) | {language} voices | Voces en {language} |
| consoleVoiceOther | Other voices | Otras voces |
| consoleVoiceOnline | online | en línea |
| consoleVoiceDevice | on this device | en este dispositivo |
| consoleVoiceHear ({voice}) | Hear {voice} | Escuchar {voice} |
| consoleVoiceSample | Hello, this is how I'll read the answers. | Hola, así leeré las respuestas. |
| consoleVoiceLoading | Loading voices… | Cargando voces… |
| consoleVoiceNone | This browser has no voices to read answers aloud. | Este navegador no tiene voces para leer las respuestas en voz alta. |
| consoleVoicePrivacy | Voices marked online may send the text to the browser's maker to be spoken. | Las voces marcadas como en línea pueden enviar el texto al fabricante del navegador para leerlo. |
| consoleVoiceDone | Done | Hecho |
| consoleListen | Listen | Escuchar |
| consoleListenStop | Stop | Parar |
| consoleListenLabel ({name}) | Listen to {name}'s answer | Escuchar la respuesta de {name} |
| consoleSpeakFailed | Couldn't read the answer aloud. Try Listen again, or choose another voice. | No se pudo leer la respuesta en voz alta. Prueba Escuchar de nuevo o elige otra voz. |
| consoleMic | Dictate your message | Dictar tu mensaje |
| consoleMicStop | Stop dictating | Dejar de dictar |
| consoleListening | Listening… speak now. | Escuchando… habla ahora. |
| consoleMicPrivacyTitle | Dictate with your voice? | ¿Dictar con tu voz? |
| consoleMicPrivacy | Your browser turns your voice into text, and some browsers send the audio to their maker's servers to do it. Nothing reaches this app until you press Send. | Tu navegador convierte tu voz en texto, y algunos envían el audio a los servidores de su fabricante para hacerlo. A esta app no llega nada hasta que pulses Enviar. |
| consoleMicStart | Start dictating | Empezar a dictar |
| consoleMicBlocked | The microphone is blocked. Allow it in your browser's site settings, then try again. | El micrófono está bloqueado. Permítelo en los ajustes del sitio de tu navegador e inténtalo de nuevo. |
| consoleMicNoSpeech | Didn't hear anything. Tap the microphone and try again. | No he oído nada. Toca el micrófono e inténtalo de nuevo. |
| consoleMicNetwork | Dictation needs an internet connection. | Dictar necesita conexión a internet. |
| consoleMicNone | No microphone found. | No se encontró ningún micrófono. |
| consoleMicLang ({language}) | This browser can't dictate in {language}. | Este navegador no puede dictar en {language}. |
| consoleMicGeneric | Dictation stopped. Try again. | El dictado se detuvo. Inténtalo de nuevo. |
| footerDisclaimer | General information, not legal or travel-booking advice. Always check opening hours and tickets on official sites. | Información general, no asesoramiento legal ni de reservas de viaje. Comprueba siempre los horarios y las entradas en los sitios oficiales. |
| navResources (existing) | Resources | Recursos |
| navHowItWorks (existing) | How it works | Cómo funciona |
| footerAgents | Agent team | Equipo de agentes |
| footerSource | Source code on GitHub | Código fuente en GitHub |
| footerNewTab | (opens in a new tab) | (se abre en una pestaña nueva) |
| howMeetTeam | Meet the team that builds this app | Conoce al equipo que construye esta app |

### 7.6 Existing console keys that still need Spanish (no wording change)

| Key | en | es |
|---|---|---|
| consoleLoading | Loading the team… | Cargando el equipo… |
| consoleNotSetUpTitle | Sign-in isn't set up yet | El inicio de sesión aún no está configurado |
| consoleNotSetUp | The Agent Console needs sign-in with an admin account. The setup guide shows how to turn it on. | La consola de agentes necesita iniciar sesión con una cuenta de administrador. La guía de configuración explica cómo activarlo. |
| consoleSignedOutTitle | Sign in to use the Agent Console | Inicia sesión para usar la consola de agentes |
| consoleSignedOut | Only an admin can chat with the agents. | Solo un administrador puede chatear con los agentes. |
| consoleSignIn | Sign in | Iniciar sesión |
| consoleNotAdminTitle | Only an admin can use the Agent Console | Solo un administrador puede usar la consola de agentes |
| consoleNotAdmin ({email}) | You're signed in as {email}. Ask the site owner to give your account admin access. | Has entrado como {email}. Pide a la persona dueña del sitio que dé acceso de administrador a tu cuenta. |
| consoleOfflineTitle | Couldn't reach the Agent Console | No se pudo acceder a la consola de agentes |
| consoleOffline | Check your internet connection, then try again. | Revisa tu conexión a internet y vuelve a intentarlo. |
| consoleTryAgain | Try again | Volver a intentar |
| consoleServerSetup ({names}) | Chat is off until these are set in Netlify's environment variables: {names}. The setup guide shows how. | El chat está desactivado hasta que se configuren en las variables de entorno de Netlify: {names}. La guía de configuración explica cómo. |
| consoleReadFiles ({files}) | Read: {files} | Leído: {files} |
| consoleNoteTime | Ran out of time for this message. Ask again, more specifically, to continue. | Se acabó el tiempo para este mensaje. Vuelve a preguntar, con más detalle, para continuar. |
| consoleNoteLength | The answer was cut short. Ask for a shorter answer or a smaller change. | La respuesta se cortó. Pide una respuesta más corta o un cambio más pequeño. |
| consoleNoteRefusal | The agent declined to answer that. | El agente no quiso responder a eso. |
| consoleSendFailed | Your message wasn't sent. | No se envió tu mensaje. |
| consoleTooSlow | The answer took too long (the server stops after a minute). Try again, or ask for something smaller. | La respuesta tardó demasiado (el servidor se detiene al cabo de un minuto). Inténtalo de nuevo o pide algo más pequeño. |
| consoleServerError | The server had a problem. Try again in a moment. | El servidor tuvo un problema. Inténtalo de nuevo en un momento. |
| consoleBadReply | The answer came back empty. Try again in a moment. | La respuesta llegó vacía. Inténtalo de nuevo en un momento. |
| consoleHttpError ({status}) | Something went wrong (error {status}). Try again; if it keeps happening, start a new chat. | Algo salió mal (error {status}). Inténtalo de nuevo; si sigue pasando, empieza un chat nuevo. |
| consoleAuthUnavailable | Can't reach sign-in right now. Try again in a moment. | No se puede acceder al inicio de sesión ahora. Inténtalo de nuevo en un momento. |
| consoleCommitUnknown | The server didn't answer clearly, so the commit may or may not have gone through. Check the commit list on GitHub before you approve again. | El servidor no respondió con claridad, así que el commit puede haberse hecho o no. Revisa la lista de commits en GitHub antes de volver a aprobar. |
| consoleProposalTitle | Proposed changes | Cambios propuestos |
| consoleCommitMessage | Commit message | Mensaje del commit |
| consoleFileNew / Changed / Deleted | New / Changed / Deleted | Nuevo / Modificado / Eliminado |
| consoleSensitiveWarning | These files control hosting, sign-in or server code. Read every line before you approve. | Estos archivos controlan el alojamiento, el inicio de sesión o el código del servidor. Lee cada línea antes de aprobar. |
| consoleSensitiveFile | Sensitive file | Archivo sensible |
| consoleConfirmSensitive | I've read the changes to the sensitive files | He leído los cambios en los archivos sensibles |
| consoleApprove | Approve and commit | Aprobar y hacer commit |
| consoleDiscard | Discard | Descartar |
| consoleDiscarded | Discarded. Nothing was committed. | Descartado. No se hizo ningún commit. |
| consoleCommitting | Committing to GitHub… | Haciendo commit en GitHub… |
| consoleCommitted | Committed to main. Netlify will redeploy the site in a minute or two. | Commit hecho en main. Netlify volverá a publicar el sitio en uno o dos minutos. |
| consoleViewCommit | View the commit on GitHub | Ver el commit en GitHub |
| consoleCommitFailed | Not committed. | No se hizo el commit. |
| consoleExpires | You can approve this for 30 minutes. | Puedes aprobar esto durante 30 minutos. |
| consoleDiffTooBig | This file is too large to compare line by line; the whole new version is shown. | Este archivo es demasiado grande para compararlo línea a línea; se muestra la versión nueva completa. |
| consoleUnchangedLines ({n}) | {n} unchanged line(s) | {n} línea(s) sin cambios |

Removed: `consoleChatWith` (rows are the buttons). Kept but now used only in the ready state: `consoleGate*` texts
move into the checklist (section 0); the old gate section is no longer shown.

---

## 8. Build order and checks

1. **Section 0 first** (preview, checklist, footer link, `#team`). It is useful on its own and doesn't need the
   Claude key.
2. Sidebar groups and rows, header, About, examples.
3. Composer (Send/Cancel slot, Enter key, 44 px summaries), `h1` fix, footer.
4. Team run (functions for route, expert, stress, combine).
5. Voice (read aloud, picker), then dictation.

Checks Tess runs, at 320, 390 and 1280, light and dark, English and Spanish, keyboard only and VoiceOver:
one `h1` per page; no horizontal scroll at 320; box at least 170 px wide at 320 with mic and Send; no layout
change when Cancel appears; every `summary` at least 44 px; the preview is visible signed out; the checklist
ticks as sign-in, owner role and server keys change (stand-ins); the locked Send jumps to the next step; and for
the team run each failure row in 2.5 (route fails, one expert fails, one times out, all fail, Vittorio fails,
combine fails, Cancel mid-run); read-aloud off by default and remembered; mic hidden when unsupported; the team
table matches `.claude/agents/`.
