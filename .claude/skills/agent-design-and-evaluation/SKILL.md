---
name: agent-design-and-evaluation
description: "Write, test and improve the Claude Code subagents in .claude/agents/ and skills in .claude/skills/ for this project, following the official file formats."
---
# Agent design and evaluation

## Files
- Agent: `.claude/agents/<name>.md`. YAML frontmatter, then the system prompt in Markdown.
  Required: `name` (lowercase, hyphens, no `:`), `description` (when to delegate; keep it short).
  Used here: `tools` (comma list), `skills` (YAML list, preloaded in full at start, max 32), `color`.
  Field names are exact and case-sensitive; unknown fields are ignored silently.
- Skill: `.claude/skills/<name>/SKILL.md`. Frontmatter `name`, `description` (key use first;
  `description` + `when_to_use` are cut at 1,536 characters), then instructions.
  Don't set `disable-model-invocation: true` on a skill an agent preloads: that blocks preloading.
- Don't reuse built-in skill names (`code-review`, `simplify`, `verify`, `run`, `init`, `security-review`).
- Docs: https://code.claude.com/docs/en/sub-agents and https://code.claude.com/docs/en/skills

## Knowledge folders
- Every agent has `knowledge/<agent-name>/docs/` (notes from official docs, each with source link and
  retrieval date) and `examples/` (2-3 small worked examples). Agents read them first ("Before you answer").
- New agent → new knowledge folder. Changed docs upstream → update the note, its date, and dependent examples.
- Runnable examples (`.mjs`) must pass: `bash knowledge/run-examples.sh`.

## Team rules built into the files
- Only `orchestrator` has the `Agent` tool. Experts can't start each other, so every handoff
  goes back through the orchestrator.
- Each expert's `skills:` list must match its row in `docs/expert-roster.md`. Change both together.

## Report format every expert returns
```
## Done        what changed and why, in a few lines
## Files       paths changed
## Checks      what was run and the result
## Handoffs    `agent-name`: what they need to do, and why (or "None")
## Questions   for the user or orchestrator (or "None")
```

## Improve an agent
1. Collect evidence: reports that missed the brief, wrong owner picked, repeated mistakes.
2. Change the smallest thing: description (wrong delegation), prompt (wrong behaviour),
   skill (missing knowledge), tools (missing or too much access).
3. Test on 2-3 realistic briefs before and after; keep the change only if it helps.
4. Keep prompts concise: skill text stays in context for the whole run.
