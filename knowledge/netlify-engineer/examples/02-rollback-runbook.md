# Example: rolling back a bad deploy

**Situation:** after a push to `main`, the live map is blank on itineraryit.netlify.app.

1. **Confirm:** open the site, check the console. `RefererNotAllowedMapError` means a key/address problem
   (no rollback needed; fix the key's allowed websites). A JavaScript error after the deploy means roll back.
2. **Roll back (instant):** Netlify → site → **Deploys** → the last good deploy → **Publish deploy**. This
   republishes an earlier atomic deploy; nothing is rebuilt.
3. **Stop the next push from undoing it:** optionally **Lock to stop auto publishing** while the fix is prepared.
4. **Fix forward on `main`:** `git revert <bad-commit>` (never force-push), push, let QA re-run the smoke test.
5. **Unlock** auto publishing, check the new deploy is live and healthy, then write a one-line note of what happened.

**Free-plan note:** each production deploy uses credits from the 300 monthly; avoid deploy loops and use
`[skip netlify]` in commit messages that only touch docs, if credits run low.
