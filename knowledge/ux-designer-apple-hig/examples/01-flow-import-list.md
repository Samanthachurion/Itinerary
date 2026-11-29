# Example: the "Import a Google Maps list" flow

**Who and when:** a traveler who already saved places in Google Maps wants them in the app, likely on a laptop.

1. **Find it:** a collapsed section, **Import a Google Maps list**, under the add-a-stop form. Collapsed by
   default, because most visits are adding single stops.
2. **Instructions** (2 numbered steps, verbs first): "Open your list in Google Maps and scroll to the bottom
   so every place loads." "Select the whole list, copy it, and paste it below."
3. **Paste box** with label and placeholder; primary button **Import places** (verb + object).
4. **Progress** in place, not an alert: "Finding places… 12 of 59". The button is disabled while it runs.
5. **Result** where the action happened: "Added 57 places. 2 were already in your trip. Couldn't find 2;
   add them with the form above:" followed by the names. The paste box empties on success.
6. **Re-import** is safe: places already in the trip are skipped and said so.

**Edge cases designed:** empty paste ("Paste your list first."), nothing recognised, offline ("You're offline.
Connect to find places."), very long lists (confirm before more than 100 lookups).

**Why this follows the HIG:** feedback close to the action, verbs on buttons, no blame, no alert for
information, an empty state that says what to do.
