# Share trip: UX design

Owner: Wren. Status: proposal, no code yet. Visual layer: Sable. Link format and import rules: Vittorio
(`docs/design/share-trip-architecture.md`). This spec doesn't depend on how the link is encoded.

Decision it follows: `docs/decisions.md` 2026-11-29, "Travel buddies get a link to a copy of the trip". One
trip, no server, no live sync. Whoever opens the link gets their own copy.

## The traveler's job

- Sender: "Get my trip to my buddy, in WhatsApp, in two taps."
- Receiver: "Open what my friend sent and have it on my phone, without losing my own stops."

Scope guard: one trip, the trip as the app works today. No "My trips", no names, no accounts, no sync.

## 1. Where the button lives, and when it hides

Location: the **2. Your trip** card, in the heading row next to **Clear all**.

```
2. Your trip            [Share trip]  Clear all
34 stops in 5 cities
```

- **Share trip** is a secondary (bezeled) button; **Clear all** stays a quiet link. Share is the more
  common action, so it sits first. Never make it primary: the primary action on the page is still
  **Add to itinerary**.
- Line icon (share / arrow out of a box, SF Symbols weight) plus the words. The icon is decoration
  (`aria-hidden`); the label carries the meaning.
- At 320 px the heading wraps: the title on the first line, the two actions on the second, left-aligned.
  Each target is at least 44 x 44.
- Attributes: `aria-haspopup="dialog"`.

| Trip state | Share trip |
|---|---|
| No stops | Hidden. The empty state ("No stops yet. Add your first place above.") already says what to do, and a button with nothing to share is noise. **Clear all** follows the same rule today. |
| 1 or more stops | Shown and enabled. |
| Map not loaded, no Google key, offline | Shown and enabled. The link is built from saved data only. |

No disabled state, so no need to explain a greyed-out button.

## 2. Sharing flow

One extra step on purpose: the privacy line must be read before a link leaves the phone.

1. Traveler taps **Share trip**.
2. A sheet opens (`<dialog>`, same pattern as the sign-in sheet): title **Share your trip**.
3. The sheet shows, top to bottom:
   - Summary: "34 stops in 5 cities" (same words as the trip summary).
   - One line of explanation: "Your travel buddies get their own copy. Your changes and theirs stay separate."
   - Privacy line, always visible, not in a tooltip: **"Anyone with the link can see these stops and notes."**
   - Primary action (see below).
   - A read-only field **Trip link** holding the link, always shown, so there is a way out when buttons fail.
   - **Done** (closes the sheet).
4. The link is built when the sheet opens, not when the button is tapped, so the tap that shares is a
   direct user gesture (browsers refuse `navigator.share` and clipboard writes otherwise).

### Primary action by device

| Situation | Primary button | Secondary |
|---|---|---|
| `navigator.share` exists and the main pointer is coarse (phones, tablets) | **Share...** opens the system share sheet with the title, message and link | **Copy link** |
| Anything else (desktop) | **Copy link** | none |
| `navigator.share` exists but is rejected for a reason other than the user cancelling | Fall back to Copy link; if that fails too, the field flow below | |

System share payload:

- title: "My Italy trip"
- text: "Here's my Italy trip — open it to get your own copy."
- url: the link

If the traveler cancels the system sheet (`AbortError`), do nothing and say nothing.

### Copy link

- Success: the status line in the sheet says **Link copied** (`role="status"`). The button label changes
  to **Copied** for 2 seconds, but the status line stays until the sheet closes, so a screen reader hears it
  and a slow reader sees it.
- Failure, or no clipboard access: select the whole link in the field, move focus to it, and say
  "Couldn't copy automatically. The link is selected; copy it now." The field is a read-only
  `<input type="text">` (16 px so iOS doesn't zoom; select all on focus and on tap). This is the last fallback and
  needs no JavaScript API.

### What is shared

Shared: for each stop, the name, address, note, city, coordinates and the order. Everything that is in
the trip list today. When dates per city arrive (build plan step 2), those are shared too; this sheet's wording
doesn't change.

Not shared: the Google Maps key, sign-in details, the language choice, and anything about the sender.

The sheet doesn't list these fields. Travelers think "my stops and notes", and the privacy line says so.
Notes are the personal part (hotel names, booking codes), which is why the line names them.

### Link too long

If the link is longer than what common apps handle (Vittorio sets the number), show in the sheet, above the
buttons, a notice with the link still usable:

"This trip makes a long link. Some apps may cut it off. If your buddy can't open it, send it by email or in a note."

No blocking, no options to pick. Not shown for normal trips.

If a link can't be built at all: "Couldn't make a link for this trip. Try again." and no buttons except **Done**.

## 3. Opening a shared link

Trigger: the page loads with a shared trip in its address. Before any prompt the app reads and checks it
(see section 4 for failures). The visitor's own trip is never changed until they choose.

### Case A: the visitor's trip is empty (the usual first open)

No question to answer. Load it and tell them:

Status line above the trip list (`role="status"`): **"Loaded a shared trip: 34 stops in 5 cities. It's your own copy."**

Then clean the address bar. Focus doesn't move; the list is already on screen. The map fits to the new
stops as for any import.

### Case B: the visitor already has stops

A modal sheet (`<dialog>`, `showModal`):

```
A shared trip
34 stops in 5 cities: Roma, Firenze, Venezia and 2 more.
You have 12 stops on this device.
This is your own copy. Changes you make won't change your friend's trip.

[ Add to my trip ]      Keeps your stops and skips ones you already have.
[ Replace my trip ]     Removes your current stops.
[ Cancel ]
```

- **Add to my trip** is the primary (filled) button and has initial focus. It loses nothing.
- **Replace my trip** is a secondary button in the destructive colour (colour plus the words; not colour
  alone). It doesn't replace on the first tap. It turns the sheet into a confirmation step:

  Title **Replace your trip?** Message "Your 12 stops will be removed and replaced with the 34 from the shared trip. This can't be undone."
  Buttons **Cancel** and **Replace** (Replace on the trailing side, per the HIG alerts note). Initial focus on **Cancel**.
- **Cancel** closes the sheet and leaves the trip as it was. **Esc** and swipe-away do the same.
- The two hint lines are real text under each button, linked with `aria-describedby`.

### After the choice

| Choice | Result message (status line above the list) |
|---|---|
| Add to my trip, some new | "Added 20 stops from the shared trip. 14 were already in your trip." |
| Add to my trip, none new | "Nothing new to add. All 34 stops were already in your trip." |
| Add to my trip, none already | "Added 34 stops from the shared trip." |
| Replace | "Your trip is now the shared trip: 34 stops in 5 cities." |
| Cancel | No message. |

Added stops go into their cities as any added stop does, so the existing grouping and ordering apply.
What counts as a duplicate is Vittorio's rule; the wording only needs the count.

After **Add to my trip** or **Replace**, focus goes to the **2. Your trip** heading (made focusable with
`tabindex="-1"`), so a screen reader hears the result and then the trip in order. After **Cancel**, focus goes to the page's first control.

### Cleaning the address bar

- After Case A, after **Add** or **Replace**, and after **Cancel**, remove the trip data from the address with
  `history.replaceState` (no new history entry, so Back doesn't go to the data link). A reload then does
  nothing.
- Don't clean before the visitor chooses. A reload while the sheet is open asks again; no data is lost.
- On an error (section 4), also clean it. The link is in the chat if they want to try again.

## 4. Errors

All are shown in a small modal sheet with one button, titled for the situation, with no codes or blame. The
visitor's own trip is untouched in every case.

| Situation | Title | Message | Buttons |
|---|---|---|---|
| Broken or cut-off link (can't be read) | Couldn't open this trip | The link looks cut off or damaged. Ask your friend to send it again. Copying the link instead of forwarding a preview often helps. | **OK** |
| Link read, but it holds no stops | Nothing to open | This shared trip has no stops. | **OK** |
| Link made by a newer version of the app | This link needs a newer app | This trip was made with a newer version of the app. Reload this page to update, then open the link again. | **Reload**, **Cancel** |
| Sender side: link very long | (notice in the share sheet, see section 2) | | |
| Link can't be built | (message in the share sheet) | | |

Notes:

- **Reload** keeps the trip data in the address so the second open works without asking the friend again. It
  depends on the page really updating (Nico, see Handoffs).
- Partly readable links: if Vittorio's format can recover some stops, we say so ("Opened 20 of 34 stops. The link was cut off.")
  and treat it as a normal import. If it can't, use the broken-link row. Open question for him.
- Offline: opening works without a connection, because the stops and coordinates are in the link. Only the
  map needs a connection, and that message exists already.

## 5. Phone layout, accessibility, HIG wording

### Phone layout (390 and 320 wide)

- Both sheets: full width minus 16 px side margins, rising from the bottom on phones (Sable decides the
  visual treatment, within the existing `.sheet` style). Respect the bottom safe area. Content scrolls inside the sheet if
  needed; at 320 wide and landscape the buttons must stay reachable.
- Buttons stack vertically at full width, 44 px or taller, 8 px apart, primary first. Never side by side
  at 320.
- Link field: full width, 16 px text, one line that scrolls inside the field, tap selects all.
- The city list in the opening sheet wraps (`overflow-wrap: anywhere`); show at most 3 cities then "and N more".
- No horizontal scroll at 320. Text works at 200% zoom: the sheet scrolls rather than clipping.
- The map isn't behind any of this flow's required steps; everything in the flow is text.

### Accessibility

- Both sheets are native `<dialog>` with `showModal()`: focus is trapped inside while open and Esc closes
  (which means Cancel/Done). `aria-labelledby` the title, `aria-describedby` the summary and privacy
  line, so VoiceOver reads what the sheet is about, then the privacy line.
- Focus on open: Share sheet, the primary button (**Share...** or **Copy link**). Opening sheet: **Add to my trip**.
  Replace confirmation: **Cancel**. Error sheets: **OK**.
- Focus on close: back to **Share trip** after the share sheet. After opening a link, see section 3.
- **Link copied**, "Loaded a shared trip..." and the result lines use `role="status"` (polite). The status
  line inside the share sheet is present (empty) when the sheet opens so the change is announced.
- Buttons are real `<button>`s. The destructive one is distinguished by wording and position as well as colour.
- Everything is keyboard-reachable in a natural order: summary, privacy, primary, secondary, link field, Done.
- The link field has a visible label (**Trip link**), not just a placeholder.
- Everything about the trip stays in the list; nothing here depends on the map.
- Respect `prefers-reduced-motion`: the sheet fades instead of sliding.

### HIG wording rules applied

- Buttons are verbs: Share trip, Copy link, Add to my trip, Replace my trip, Reload. Cancel is always "Cancel".
- The title says the situation ("Replace your trip?"); the button says the result ("Replace").
- Sentence case, no exclamation marks, no jargon: "link", never "URL", "hash", "payload", "import code".
- Say what happened and what to do next. No blame: "The link looks cut off", not "You sent a bad link".
- A destructive, can't-undo action gets a confirmation. Add and Copy don't.

## 6. Strings

`{n}`, `{m}`, `{stops}`, `{cities}`, `{names}` are values passed to `t(key, values)`. Plurals are functions in
`i18n.js`, as `tripSummary` is today. Spanish uses the informal "tú". Spanish is ready for the language switch
(build plan step 1).

### Share button and sheet

| Key | English | Spanish |
|---|---|---|
| `shareBtn` | Share trip | Compartir viaje |
| `shareTitle` | Share your trip | Comparte tu viaje |
| `shareSummary` | (reuse `tripSummary`) 34 stops in 5 cities | (reuse) 34 paradas en 5 ciudades |
| `shareExplain` | Your travel buddies get their own copy. Your changes and theirs stay separate. | Tus compañeros de viaje reciben su propia copia. Tus cambios y los suyos no se mezclan. |
| `sharePrivacy` | Anyone with the link can see these stops and notes. | Cualquiera con el enlace puede ver estas paradas y notas. |
| `shareSend` | Share... | Compartir... |
| `shareCopy` | Copy link | Copiar enlace |
| `shareCopiedBtn` | Copied | Copiado |
| `shareCopied` | Link copied | Enlace copiado |
| `shareLinkLabel` | Trip link | Enlace del viaje |
| `shareDone` | Done | Listo |
| `shareSystemTitle` | My Italy trip | Mi viaje por Italia |
| `shareMessage` | Here's my Italy trip — open it to get your own copy. | Este es mi viaje por Italia: ábrelo para tener tu propia copia. |
| `shareCopyFailed` | Couldn't copy automatically. The link is selected; copy it now. | No se pudo copiar automáticamente. El enlace está seleccionado; cópialo ahora. |
| `shareTooLong` | This trip makes a long link. Some apps may cut it off. If your buddy can't open it, send it by email or in a note. | Este viaje genera un enlace largo. Algunas apps pueden cortarlo. Si tu compañero no puede abrirlo, envíalo por correo o en una nota. |
| `shareFailed` | Couldn't make a link for this trip. Try again. | No se pudo crear el enlace de este viaje. Inténtalo de nuevo. |

### Opening a link

| Key | English | Spanish |
|---|---|---|
| `openTitle` | A shared trip | Un viaje compartido |
| `openCities` | `{names}` and `{n}` more (shown when more than 3 cities): "Roma, Firenze, Venezia and 2 more" | "Roma, Firenze, Venezia y 2 más" |
| `openYours` | You have {n} stops on this device. (1: "You have 1 stop on this device.") | Tienes {n} paradas en este dispositivo. (1: "Tienes 1 parada en este dispositivo.") |
| `openOwnCopy` | This is your own copy. Changes you make won't change your friend's trip. | Esta es tu propia copia. Los cambios que hagas no cambiarán el viaje de tu amigo. |
| `openAdd` | Add to my trip | Añadir a mi viaje |
| `openAddHint` | Keeps your stops and skips ones you already have. | Conserva tus paradas y omite las que ya tienes. |
| `openReplace` | Replace my trip | Reemplazar mi viaje |
| `openReplaceHint` | Removes your current stops. | Elimina tus paradas actuales. |
| `openCancel` | Cancel | Cancelar |
| `replaceTitle` | Replace your trip? | ¿Reemplazar tu viaje? |
| `replaceBody` | Your {n} stops will be removed and replaced with the {m} from the shared trip. This can't be undone. | Tus {n} paradas se eliminarán y se reemplazarán por las {m} del viaje compartido. No se puede deshacer. |
| `replaceConfirm` | Replace | Reemplazar |
| `openLoaded` | Loaded a shared trip: {summary}. It's your own copy. | Se cargó un viaje compartido: {summary}. Es tu propia copia. |
| `openAdded` | Added {n} stops from the shared trip. (1: "Added 1 stop from the shared trip.") | Se añadieron {n} paradas del viaje compartido. (1: "Se añadió 1 parada del viaje compartido.") |
| `openAlready` | {n} were already in your trip. (1: "1 was already in your trip.") | {n} ya estaban en tu viaje. (1: "1 ya estaba en tu viaje.") |
| `openNothingNew` | Nothing new to add. All {n} stops were already in your trip. | No hay nada nuevo que añadir. Las {n} paradas ya estaban en tu viaje. |
| `openReplaced` | Your trip is now the shared trip: {summary}. | Tu viaje ahora es el viaje compartido: {summary}. |

### Errors

| Key | English | Spanish |
|---|---|---|
| `openErrBrokenTitle` | Couldn't open this trip | No se pudo abrir este viaje |
| `openErrBroken` | The link looks cut off or damaged. Ask your friend to send it again. Copying the link instead of forwarding a preview often helps. | El enlace parece cortado o dañado. Pide a tu amigo que lo envíe de nuevo. A menudo ayuda copiar el enlace en vez de reenviar una vista previa. |
| `openErrEmptyTitle` | Nothing to open | No hay nada que abrir |
| `openErrEmpty` | This shared trip has no stops. | Este viaje compartido no tiene paradas. |
| `openErrNewerTitle` | This link needs a newer app | Este enlace necesita una versión más reciente |
| `openErrNewer` | This trip was made with a newer version of the app. Reload this page to update, then open the link again. | Este viaje se creó con una versión más reciente de la app. Recarga la página para actualizar y abre el enlace de nuevo. |
| `openErrReload` | Reload | Recargar |
| `openErrOk` | OK | OK |
| `openPartial` | Opened {n} of {m} stops. The link was cut off. (only if partial recovery is possible) | Se abrieron {n} de {m} paradas. El enlace estaba cortado. |

Note: the app's existing `confirmClearAll` still uses the browser's `confirm()`. The Replace step here is
inside the sheet instead; moving Clear all to the same pattern is a possible later cleanup, not part of
this change.

## Test list for Tess

1. Share trip hidden on an empty trip; shown after adding one stop; hidden again after Clear all.
2. Phone (coarse pointer, share available): Share... opens the system sheet; cancelling is silent; Copy link works.
3. Desktop: Copy link shows "Link copied" and VoiceOver announces it. Block the clipboard: the field is selected and the failure message shows.
4. Open a link with an empty trip: loads at once, message shown, address bar cleaned, reload does nothing.
5. Open with 12 stops: Add (counts right, duplicates skipped), Replace (confirm step, Cancel keeps the trip), Cancel.
6. Reload while the opening sheet is open: it asks again.
7. Truncated link, empty trip link, newer-version link: right message, own trip untouched, address cleaned.
8. 320 and 390 wide, light and dark, 200% zoom: no horizontal scroll, all buttons reachable, safe area respected.
9. Keyboard only and VoiceOver: focus lands and returns as specified; Esc closes.
10. The 59-place test trip: link length, notice shown or not, round trip in WhatsApp or Messages.
