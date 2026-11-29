# Skill files: format and frontmatter

- Source: https://code.claude.com/docs/en/skills
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

- Each skill is a folder with `SKILL.md`: "YAML frontmatter between `---` markers that tells Claude when
  to use the skill, and markdown content with the instructions Claude follows when the skill runs."
- Project skills: `.claude/skills/<name>/SKILL.md`; the folder name (or `name`) becomes `/name`.
- "All fields are optional. Only `description` is recommended." Put the key use case first: "the combined
  `description` and `when_to_use` text is truncated at 1,536 characters in the skill listing".
- Field names are lowercase with hyphens; unknown fields are ignored silently.
- `disable-model-invocation: true`: only the user can run it, and it "also prevents the skill from being
  preloaded into subagents". `user-invocable: false` hides it from the `/` menu.
- Other fields: `allowed-tools`, `disallowed-tools`, `context: fork` + `agent`, `paths`, `model`, `effort`, `arguments`.
- Keep bodies concise: "Once a skill loads, its content stays in context across turns, so every line is a
  recurring token cost."
- Reference content (conventions, domain knowledge) vs task content (step-by-step actions): this team's
  skills are reference content that agents preload.
