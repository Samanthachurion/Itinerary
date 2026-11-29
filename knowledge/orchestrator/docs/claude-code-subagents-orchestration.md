# Running subagents: parallel work, chaining and limits

- Source: https://code.claude.com/docs/en/sub-agents
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

## Parallel work
- "For independent investigations, spawn multiple subagents to work simultaneously." Each subagent
  "explores its area independently, then Claude synthesizes the findings."
- "Running many subagents that each return detailed results can consume significant context, and
  each subagent spends tokens of its own while it runs." Ask experts for short reports.

## Chaining
- "For multi-step workflows, ask Claude to use subagents in sequence. Each subagent completes its task
  and returns results to Claude, which then passes relevant context to the next subagent."
- This is how handoffs work on this team: expert → orchestrator → next expert.

## Who can start whom
- A subagent can start other subagents only if `Agent` is in its `tools`. "If you omit `Agent` from the
  `tools` list entirely, the agent can't spawn any subagents with the Agent tool." On this team only the
  orchestrator has it.
- Nesting: "By default, a subagent can spawn subagents of its own, up to three layers below the main
  conversation." Set `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` to change it.
- The `Agent(type1, type2)` allowlist syntax only applies when the agent runs as the main thread with
  `claude --agent orchestrator`; inside a subagent the list in parentheses is ignored.

## Limits
- "By default, when 20 subagents are running in a session, spawning another with the Agent tool fails
  with `Concurrent subagent limit reached`." Eleven experts at once stays well under it.
- Subagents start fresh: "A subagent that isn't a fork starts fresh and may need time to gather context."
  Put the context they need in the brief.

## When not to delegate
Use the main conversation when "the task needs frequent back-and-forth", "multiple phases share
significant context", or "you're making a quick, targeted change".
