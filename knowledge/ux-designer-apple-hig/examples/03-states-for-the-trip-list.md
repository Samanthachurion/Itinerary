# Example: every state of the trip list

| State | What people see | Notes |
|---|---|---|
| Empty | "No stops yet. Add your first place above." | Says what to do next |
| Loading map | List shows immediately; map area says "Loading map…" | Content first; map is extra |
| No Google key | List works; map area: "Add a Google Maps key (below the list) to see your stops on the map." | Explains, offers a path |
| Key rejected | "Google Maps didn't accept the key. Check that this website is allowed for the key." | Close to the map; actionable |
| Offline | Banner: "You're offline. Your trip is saved; searching needs a connection." | Saved data still visible |
| One city | Group header "Roma · 3 stops", directions link | Same layout as many cities |
| Many cities | Groups in travel order with stop numbers continuing across cities | Numbers + names, not just colors |
| Removing a stop | Row disappears, toast "Removed Pantheon. Undo" for 5 s | No alert for a common, undoable action |
| Clear all | Alert "Remove all stops?" with Cancel / Remove All | Uncommon and can't be undone, so confirm |

Each state has text for VoiceOver (status messages use `role="status"`) and works at 200% text size.
