# Personalization

What the user told us about how they'll use the Italy Itinerary app (2026-11-29). Agents design and build
from this. Change it only when the user changes their mind.

| Topic | Answer | What it means for the app |
|---|---|---|
| Who uses it | The user and their travel buddies | Built for one trip shared among a few friends; every visitor still starts with an empty trip |
| Sharing | **Share a link to a copy** | A "Share trip" link carries the whole trip; whoever opens it gets their own copy to view or change. No server (stays static, Free plan) |
| Language | **Spanish and English, with a switch** | Every button, message and help text in both languages |
| Default language | **Match the phone** | Spanish if the device language is Spanish, otherwise English; the user's choice is remembered |
| Getting around | **A mix** | Walking directions inside cities; for each hop between cities, choose train or car (train → link to train search; car → driving directions plus a ZTL warning) |
| Trip plan | **Days with real dates** | Set dates per city; stops split into dated days; warnings for closing days (e.g. Uffizi on Mondays, Vatican Museums on most Sundays) |
| Dates and city order | Not decided yet | Nothing pre-filled; dates and city order are set in the app later |

The user's own Google Maps list (59 places: Rome, Florence, Pisa, Verona, Venice, Belluno area, Cinque Terre)
is the test trip for every feature.

## Build plan (proposed)

1. **Spanish/English switch** (Wren writes both languages, Nico and Marco wire it, Tess tests both).
2. **Dates per city and dated days**, with closed-day warnings (Chiara supplies the rules, Vittorio the data model, Wren the flow).
3. **Train or car between cities** (Chiara, Marco, Wren).
4. **Share a link to a copy** (Vittorio and Bruno: link format and safety; Wren: wording).

5. **Optional sign-in** (built 2026-11-29 and tested with a stand-in Supabase; owner from now on: Livia).
   Email and password, password reset and Continue with Google; profiles with a `user` / `super_admin` role.
   Next: the user sets up Supabase and Google Cloud (`docs/setup-supabase-auth.md`). New sign-in text is in
   `i18n.js` (keys starting with `auth`), ready for the Spanish/English switch (step 1).
6. **Agent Console and help pages** (built 2026-11-29, tested with stand-ins; owner from now on: Enzo, the
   `agent-console-engineer`). The admin-only **Agents** page lists the team and chats with any agent through Netlify
   Functions; proposed changes show as a diff and are committed only on **Approve and commit**. **How it works**,
   **Resources** and the **Setup guide** (`/guide/`) are linked in the header. Next: the user sets the Netlify variables
   (`guide/index.html`, steps 5-7). The console text is in `i18n.js` (keys starting with `console` and `nav`).
7. **Later, if wanted:** keep a signed-in person's trip in their account (needs a `trips` table with RLS;
   Vittorio, Livia, Bruno). Not started: the trip stays on the device today.

Each step ships separately, after QA, so any one can be undone on its own.
