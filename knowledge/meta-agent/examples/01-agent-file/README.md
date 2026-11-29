# Example: a well-formed agent file

`accessibility-auditor.md` (a sample, not part of the team) shows:
- only the fields we use (`name`, `description`, `tools`, `skills`, `color`), all valid per the subagent docs;
- a one-sentence description that says what it does and *when* to use it;
- no `Agent` tool, so handoffs go through the orchestrator;
- skills that exist in `.claude/skills/`;
- the "Before you answer" section every team agent has.

Checked by `02-validate-files.mjs` (frontmatter, required fields, skills exist) and by Claude Code's
validator. The validator only reads a folder named `agents`, so copy the file into one first:
`mkdir -p /tmp/check/agents && cp accessibility-auditor.md /tmp/check/agents/ && claude plugin validate /tmp/check/agents`.
