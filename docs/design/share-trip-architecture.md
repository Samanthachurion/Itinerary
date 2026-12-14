# Share trip: link format and import rules

Owner: Vittorio (software-architect). Status: core built (`share.js`), tested; no UI yet.
UX and wording: Wren, `docs/design/share-trip.md`. Safety review: Bruno. UI wiring: Nico. Visuals: Sable.

Decision it follows: `docs/decisions.md` 2026-11-29, "Travel buddies get a link to a copy of the trip".
One trip, no server, static site on the Netlify Free plan. Whoever opens the link gets their own copy.

## Short plan

- **Data:** no change to the stored stop `{ id, name, note, address, formatted, city, lat, lng, added }` and
  no new `localStorage` key. So no migration.
- **New file:** `share.js`, a plain script exposing `window.ShareTrip`. It is pure: it never touches the page or
  `localStorage`. app.js calls it, then `Store.saveStops()` and `render()` as for any other change.
- **Functions touched later (Nico):** app.js start-up (open a pending link) and a Share button handler. Nothing in
  `organize()`, `render()` or `Store` changes.
- **Without Google, a network or saved data:** everything works. The link holds names, addresses, cities and
  coordinates, so opening it needs no geocoding and no Google call. Only the map needs a connection, as today.
- **Risks:** links cut off by chat apps (handled all or nothing, below); hostile links (everything is checked and
  shown as text); Google's 30-day coordinate rule (below, an open question we don't make worse).

## 1. Link format

```
https://itineraryit.netlify.app/#trip=v1.z.<data>
                                       │  │  └ base64url (no padding) of the bytes
                                       │  └ packing: z = deflate-raw compressed UTF-8 JSON, j = plain UTF-8 JSON
                                       └ format version
```

- **In the fragment (after `#`).** Browsers never send the fragment to the server, so Netlify never sees or logs the
  trip, and it's left out of the `Referer` header. A chat app's link preview fetches the page without it.
  The trip still sits in the chat, in the browser history of whoever opens it, and in anything that reads the full
  address in the page (our own scripts, and Google's Maps script if it reads `location`). Clearing it right after
  import keeps that window short.
- **Version in the prefix (`v1.`), not inside the data,** so a newer link can be recognised without unpacking it.
- **Payload (JSON):**
  ```json
  { "s": [["Colosseo", "Entradas a las 9:00", "Piazza del Colosseo, 1, 00184 Roma RM, Italia", "Roma", 41.89021, 12.49223], ...],
    "a": 20394 }
  ```
  - `s`: the stops, as `[name, note, formatted, city, lat, lng]`, **in the sender's `added` order**. That is the
    order `organize()` starts from, so the receiver sees the same cities in the same order with the same numbering.
    Arrays (not objects) keep the plain version short.
  - Coordinates are rounded to 5 decimals (about 1 m).
  - `address` (what the sender typed) is **not** sent; the receiver gets `address = formatted`. `id` and `added`
    are not sent; the receiver makes fresh ones. So the link holds only what the trip list shows.
  - `a` (optional): the day (days since 1970, UTC) the sender's oldest stop was added. It's one number per trip, and
    exists only so a future 30-day coordinate refresh can treat shared coordinates as at least that old (section 7).
    The app doesn't store it yet.
- **Base64url of UTF-8** keeps Spanish, Italian accents and emoji exact. The alphabet `A-Z a-z 0-9 - _` needs no
  escaping in a URL, so chat apps don't mangle it.
- **Compression:** `encode()` uses `CompressionStream("deflate-raw")` when the browser has it, and keeps whichever of
  the compressed or plain versions is shorter. Without it, it makes a plain `j` link. `decode()` reads both. A `z` link
  opened in a browser without `DecompressionStream` returns `unsupported` (never a crash).
  - Support facts, **from memory, not verified** (MDN and the compatibility data couldn't be reached from the build
    sandbox): `CompressionStream`/`DecompressionStream` with `"deflate-raw"` are in Chrome and Edge 103+,
    Firefox 113+ and Safari 16.4+ (iOS 16.4+, 2023). The design doesn't depend on this being right: it feature-detects
    and falls back. Verified here: Node 22 and headless Chromium make and read each other's links.

### Future fields (dates, train or car)

- Additive and optional fields go in the same JSON object under new short keys, **without** a version bump: v1 readers
  ignore keys they don't know. Suggested for build-plan step 2: `"d": { "<city>": ["2027-05-10", "2027-05-13"] }`
  (dates per city) and for step 3 `"h": [...]` (hop modes). Each needs its own checks in `decode()` (format, ranges,
  caps) and is dropped if wrong, never trusted.
- Bump to `v2` only when a v1 reader would *misread* the link (for example, if the stop array changes meaning).
  A v1 app opening a v2 link says "This link needs a newer app" (Wren's error table).

## 2. Size budget, measured

Measured by `knowledge/software-architect/examples/03-share-link.mjs` with a trip shaped like the user's list:
59 places in Roma, Firenze, Pisa, Verona, Venezia, the Belluno area and Cinque Terre, Google-style addresses, a
Spanish note on about half of them, realistic (non-repeating) coordinates. Full link including
`https://itineraryit.netlify.app/`:

| Trip | Link length |
|---|---|
| 59 stops, notes on about half (the usual case) | **3,034 characters** (compressed) |
| Same trip, plain (a browser without compression) | 9,113 characters |
| 59 stops, every stop with a 120-character note | 5,206 characters (compressed) |
| Time to build the 59-stop link | about 8 ms (Node; a phone is slower but still well under a tap) |

Where links go:

| Channel | What we know | Fits the 59-stop link? |
|---|---|---|
| Browsers | Fragments aren't sent to the server, so Netlify's URL limits don't apply. Browsers accept addresses far longer than this (Chrome's limit is 2 MB; from memory, not re-checked). | Yes |
| WhatsApp | Sends the link as message text. A message can hold tens of thousands of characters (commonly cited as 65,536; not verified). | Yes, expected |
| iMessage (blue bubble) | No documented limit we could check. Long links send as text. | Yes, expected |
| SMS / RCS (green bubble, Android SMS) | Long texts are split or turned into MMS; some carriers and phones cut them. | Not reliable beyond a few hundred characters; email or a notes app is the fallback Wren's notice already names |
| Email | Plain-text mail can wrap long lines; most current clients (Gmail, Apple Mail, Outlook) keep a long link clickable. | Expected yes; QA to confirm with one real send |

**Threshold for Wren's "long link" notice: 8,000 characters for the whole link (`ShareTrip.TOO_LONG`,
`ShareTrip.isLong(url)`).** The usual 59-stop trip (3–5 k) never sees it; it appears for unusually long trips or
very long notes, or in a browser that can't compress. The number is a judgment, not a documented limit:
QA should send the 59-stop link once by WhatsApp, iMessage and email (Wren's test 10) and we'll adjust it if a real
app cuts it short.

Hard limits: at most **200 stops** in a link, and a link body over 100,000 characters isn't read.

## 3. Building the link (Wren's question 1)

`encode()` is async (compression is a stream). Build the link **when the share sheet opens**, as Wren's spec says:
`await ShareTrip.encode(stops)` once, put the result in the **Trip link** field, then enable the buttons. The tap
on **Share...** or **Copy link** then calls `navigator.share()` / `navigator.clipboard.writeText()` with a string
that's already there, with no `await` before it, so it's still inside the user's tap. The sheet is modal, so the
trip can't change while it's open.

## 4. Opening a link: checks

Everything in a link is untrusted. It may be hand-made by an attacker. `decode()` (in order):

1. Not a string, or the body is over 100,000 characters: `broken` / `tooLong`.
2. Version: `vN.` with N > 1 gives `newer` (checked before anything else, so a v2 link is never called damaged).
   An unknown packing letter in v1 also gives `newer`. Anything else not matching `v1.[zj].<base64url>` gives `broken`.
3. Unpack. Bad base64, failed decompression (cut-off links fail here), or output over 512 KB (a small link that
   expands hugely) gives `broken`. The UTF-8 is decoded with `fatal: true`; invalid bytes also give `broken`.
4. `JSON.parse`. The result must be an object with an array `s`; otherwise `broken`. 0 stops gives `empty`;
   over 200 gives `tooMany`.
5. Each stop, independently:
   - `name`, `note`, `formatted`, `city`: must be strings (otherwise empty). Unicode NFC; control characters,
     zero-width marks and direction overrides (used to disguise text) become spaces; runs of spaces collapse;
     trimmed; capped at **name 200, note 1000, address 300, city 100** characters, counted by character so an
     emoji or accent is never split.
   - The stop is **skipped** if the name ends up empty, or `lat`/`lng` aren't real numbers inside
     **lat 35–48, lng 6–19** (Italy with a margin: Lampedusa, Vetta d'Italia, Courmayeur and Otranto are inside;
     Paris and 0,0 are not). An empty city becomes `"Other"`, as in app.js.
   - If no stop is usable: `broken`.
6. Each stop gets a fresh `id` (same shape as app.js) and `added = now + index`. **Ids never come from the link.**
   That matters because app.js puts `s.id` into `data-id` attributes unescaped.

`encode()` runs the sender's stops through the same checks and caps, so the link holds exactly what the receiver
will get. A sender stop that the receiver would reject (for example, broken coordinates) is left out, and `skipped`
says how many.

Still the app's job: **show every value only with `esc()` or `textContent`**, as today. `share.js` returns plain
strings; `<img onerror=…>` in a name stays text.

### Error codes and Wren's messages (her question 4)

| `error` | Meaning | Wren's sheet |
|---|---|---|
| `broken` | cut off, damaged, not ours, or no usable stop | Couldn't open this trip |
| `tooLong` | over 100,000 characters | Couldn't open this trip |
| `tooMany` | over 200 stops (our app never makes one) | Couldn't open this trip |
| `empty` | read fine, no stops | Nothing to open |
| `newer` | higher version or unknown packing | This link needs a newer app (Reload / Cancel) |
| `unsupported` | compressed link, browser can't decompress | Needs a line from Wren; suggested: "This browser can't open shared trips. Update it or open the link in another browser." |

`ok: true` with `skipped > 0` means some stops were left out (outside Italy or unreadable). Suggested line for Wren:
"Opened {n} of {m} stops. Some couldn't be read." It's rare: only hand-made or very old links.

## 5. Cut-off links: all or nothing (her question 3)

**Recommendation: all or nothing. Don't build partial recovery.** A cut-off link always fails as `broken`
(tested at 341 cut points, compressed and plain), and the visitor gets Wren's "looks cut off" message. Why:

- Compressed data cut short can't be trusted to the end, and a JSON array cut in half doesn't parse. Recovering part
  of it would mean a hand-written, lenient parser: more code and more attack surface for a rare case.
- A silently shorter trip is worse than a clear "ask for it again": the visitor wouldn't know which stops are missing.
- At about 3,000 characters the usual link is far below what WhatsApp, iMessage and email carry.

So `openPartial` ("Opened 20 of 34 stops. The link was cut off.") isn't needed for cut-off links. The `skipped` case
above can reuse the same idea with different words.

## 6. Adding vs replacing; duplicates (her question 5)

- **Replace my trip:** `stops = result.stops`; then `save()` and `render()`.
- **Add to my trip:** `const { stops: next, added, skipped } = ShareTrip.merge(stops, result.stops)`. Existing
  stops are kept untouched, even malformed ones. New stops go after them in the link's order (`added` continues after
  the newest existing stop), so they fall into their cities through `organize()` as any added stop does.
  `added` and `skipped` are the counts for Wren's messages.
- **Duplicate rule: same name and within 100 m.** "Same name" ignores case, accents, punctuation and spacing
  ("Panthéon" = "pantheon", "Fontana di TREVI" = "Fontana di Trevi"). A duplicate is skipped if it matches an existing stop
  or one already added from the same link. Opening the same link twice adds nothing.
  - Why not "name plus rounded coordinates": rounding puts two points 1 m apart into different cells at a grid edge,
    and Google and OpenStreetMap often place the same sight 20–60 m apart. A distance is simpler to explain and has no
    edge effect. 100 m keeps two genuinely different places with the same name apart (the Duomo in Milano and in
    Firenze, or two cafés of one chain).
  - The cost is 200 × 200 distance checks at most, which is nothing.
  - Not deduped: the same place under two different names ("Colosseo" and "Colosseum"). Comparing names across
    languages is guesswork, and a repeat stop is easy to delete.

## 7. The address bar (her question 6)

- `share.js` reads `location.hash` **the moment it runs**, and must be loaded **before** `app.js` and `auth.js`.
  `ShareTrip.pending()` returns that fragment (or the current one, after a `hashchange`), or `null`.
- `ShareTrip.clear()` removes it with `history.replaceState(history.state, "", pathname + search)`: no new history
  entry, so Back and reload don't reopen it. It only acts on a `#trip=` fragment, so the Supabase sign-in redirect
  (which uses the query string, and `#error=` on failures) is unaffected.
- When to clear follows Wren: after Case A, Add, Replace, Cancel or an error. Not before the visitor chooses.
  For **Reload** on `newer`, don't clear.
- Opening a link while the page is already open (pasting it into the address bar) fires `hashchange`, not a load.
  app.js should listen for it and run the same import.

## 8. City names (her question 7)

Yes. Every stop carries its city, and `decode()` returns `cities` (distinct, in the trip's order). For "Roma, Firenze,
Venezia and 2 more", use `cities.slice(0, 3)` and `cities.length - 3`. These are untrusted strings too: show them with
`textContent`.

## 9. Google Maps terms: an open question we don't make worse

Google's terms allow caching latitude/longitude for up to 30 days, and place IDs forever
(`knowledge/maps-places-integration/docs/google-maps-policies-caching.md`). Today the app already keeps
Google-found coordinates and addresses with no time limit. That is an open issue, not solved here.

Sharing copies those same values to a friend's browser. This design:

- **Shares addresses and coordinates anyway.** Without coordinates, every open would re-geocode up to 200 places,
  costing the receiver's Google quota (or hitting Nominatim's 1-request-per-second rule). Without a key it could fail
  outright, and offline opening wouldn't work.
- **Doesn't make the open issue worse:** the link carries `a`, the day the sender's oldest stop was added. When the
  30-day fix is built (store place IDs and refresh, or re-geocode stops older than 30 days), shared stops should be
  dated from `a`, not from the day they were opened. Otherwise sharing would quietly reset the clock.
- Doesn't share place IDs (the app doesn't store them yet). If the fix adds them, they can join the link as an
  optional field.

Bruno should confirm this position; the 30-day fix stays on the open list.

## 10. Privacy

- Shared: name, note, address, city, coordinates and order. Not shared: the Google key, sign-in details, language,
  the typed `address`, ids, or exact add times (only the day of the oldest stop).
- Notes are the personal part (booking codes, hotels). Wren's sheet says so before the link leaves the phone.
- The link can't be revoked: whoever has it has that copy of the trip. There's no server, so nothing to delete.

## 11. API (`share.js`, `window.ShareTrip`)

| Call | Returns |
|---|---|
| `await encode(stops)` | `{ ok: true, fragment: "#trip=v1.z.…", count, skipped }` or `{ ok: false, error: "empty" \| "tooMany" \| "failed" }` |
| `link(fragment)` | the full link: this page's address with `fragment` in place of any `#…` |
| `isLong(url)`, `TOO_LONG` | `true` over 8,000 characters (show Wren's long-link notice) |
| `await decode(fragment)` | `{ ok: true, stops, cities, skipped, firstDay }` or `{ ok: false, error, stops: [] }` (section 4) |
| `merge(existing, incoming)` | `{ stops, added, skipped }` |
| `pending()` | the `#trip=…` fragment seen at load (or now), or `null` |
| `clear()` | removes it from the address bar |
| `MAX_STOPS`, `VERSION`, `isShareHash(hash)` | constants and a check for `hashchange` |

`decode()` and `encode()` never throw; `merge()` copes with missing or malformed lists.

## 12. To record in `docs/decisions.md`

> ## 2026-12-14: The share link format
>
> - **Decision:** "Share trip" makes a link `https://itineraryit.netlify.app/#trip=v1.<z|j>.<base64url>` carrying
>   each stop's name, note, address, city and coordinates in trip order (compressed with the browser's
>   `CompressionStream("deflate-raw")` when available, plain otherwise). The trip is in the fragment, so it's never
>   sent to Netlify. Opening it checks everything (at most 200 stops, strings trimmed and capped, coordinates inside
>   Italy) and is all or nothing for damaged links. **Add to my trip** skips stops with the same name within 100 m;
>   **Replace** swaps the trip. The address bar is cleaned with `history.replaceState`. New optional fields
>   (dates, hops) are added without a version bump; `v2` only if v1 would misread a link. Design:
>   `docs/design/share-trip-architecture.md`; code: `share.js`.
> - **Why:** No server and the Free plan. A 59-stop trip makes a link of about 3,000 characters, which chat apps and
>   email carry.
> - **Open:** coordinates from Google are shared like the stored ones (30-day caching question); the link carries
>   the oldest stop's day so a later fix can respect it. The 8,000-character notice threshold is a judgment, to be
>   checked with a real WhatsApp, iMessage and email send.
