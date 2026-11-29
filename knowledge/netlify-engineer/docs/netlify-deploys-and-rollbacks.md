# Managing deploys and rolling back

- Source: https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Trigger a production deploy from **Deploys → Trigger deploy**. Skip a deploy with `[skip ci]` or `[skip netlify]` in the commit message.
- Roll back: open any successful deploy and click **Publish deploy**. It "doesn't trigger a new deploy but
  instead publishes a previous atomic deploy … Rollbacks are instantaneous."
- **Lock to stop auto publishing** pins the current deploy; new pushes still build but don't go live until you unlock.
- After a rollback, fix `main` with a revert commit so the next deploy doesn't bring the problem back.
