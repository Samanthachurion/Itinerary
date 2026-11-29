---
name: git-and-releases
description: "Commit and release changes to the Italy Itinerary repo: small clear commits straight to main, reverts instead of history rewrites."
---
# Git and releases

- Approved changes go **straight to `main`** (decision in `docs/decisions.md`). No pull request needed.
- Only the orchestrator commits and pushes, after `qa-engineer` passes the change. Experts leave changes uncommitted.
- One logical change per commit. Subject in the imperative, under about 60 characters
  ("Import a Google Maps list by pasting it"); body says what and why in plain words.
- Before pushing: `git fetch origin main` and check `main` is an ancestor of `HEAD`
  (`git merge-base --is-ancestor origin/main HEAD`). If not, rebase local unpushed work or merge; never force-push.
- Undo a shipped change with `git revert <sha>`; never `reset --hard` + force-push `main`.
- Don't commit secrets, local test output, or files outside the app and docs.
- Update `README.md` when a user-facing feature changes, and `docs/decisions.md` for new decisions.
