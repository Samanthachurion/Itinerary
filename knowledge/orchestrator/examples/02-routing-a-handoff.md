# Example: routing a handoff between experts

**QA report (excerpt)**
```
## Done        FAIL. Import of the 59-place list adds 57 stops, but "Gesù e Maria, Rome" lands in a city group "Rome"
               while other Rome stops are in "Roma".
## Handoffs    `maps-places-integration`: normalise city names so Rome/Roma group together.
```

**What the orchestrator does**
1. Reads the handoff. Experts can't start each other, so the orchestrator briefs the next expert.
2. Brief to `maps-places-integration`:
   > QA found stops splitting into "Rome" and "Roma" after importing the user's list (example: "Gesù e Maria,
   > Rome"). Make grouping use one name per city without changing how stops are stored, or with a safe migration
   > if storage must change. Check `knowledge/maps-places-integration/docs/` (Photon `lang`, Google `language`).
   > Report changed files and which paid calls, if any, change.
3. If the expert's report says storage changes → also brief `software-architect` to review the migration.
4. Send the fix back to `qa-engineer` with the original failing case.
5. QA passes → commit to `main` with a clear message.

**Why this is good:** the brief carries QA's evidence and the exact case, so the expert doesn't need the
conversation; the loop ends with QA re-running the failing case.
