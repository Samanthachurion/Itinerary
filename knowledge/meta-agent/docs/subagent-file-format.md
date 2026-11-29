# Subagent files: format and frontmatter

- Source: https://code.claude.com/docs/en/sub-agents
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Project subagents live in `.claude/agents/` and are checked into version control. Files are Markdown
  with YAML frontmatter; "the body becomes the system prompt". Claude Code watches the folder and picks
  up edits "within a few seconds", no restart needed.
- "Only `name` and `description` are required." Field names are camelCase and exact: "Claude Code
  ignores a field it doesn't recognize without reporting an error."
- `name`: up to 256 characters, can't contain `:` or start with `-`.
- `description`: "When Claude should delegate to this subagent." Keep it short: combined descriptions
  over 15,000 tokens trigger a startup warning. Phrases like "use proactively" encourage delegation.
- `tools`: comma-separated string or YAML list; inherits all tools if omitted. Omit `Agent` to stop the
  subagent from starting others.
- `skills`: "Skills to preload into the subagent's context at startup. The full skill content is injected,
  not only the description." Up to the first 32 names. Skills with `disable-model-invocation: true` can't be preloaded.
- Other fields: `model`, `permissionMode`, `maxTurns`, `memory`, `effort`, `isolation: worktree`,
  `color` (red, blue, green, yellow, purple, orange, pink, cyan), `background`, `hooks`, `mcpServers`.
- Files are skipped if: no `name`; the opening `---` isn't the first line; bad `name`; `name` without
  `description`; YAML that doesn't parse. Check with `claude plugin validate .claude/agents`.
