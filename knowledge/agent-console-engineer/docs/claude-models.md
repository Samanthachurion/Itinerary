# Claude models and their API IDs

- Source: https://platform.claude.com/docs/en/models/overview
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

The Agent Console maps each agent's `model:` field (`.claude/agents/*.md`) to a Claude API model ID in
`netlify/lib/agent-models.json`. The IDs below are copied from the "Latest models" table.

| Agent field | Model | Claude API ID | Notes from the page |
|---|---|---|---|
| `opus` | Claude Opus 5.5 | `claude-opus-5-5` | "For long-running agentic coding and knowledge work"; default effort `medium`; $4 / $20 per MTok |
| `sonnet` | Claude Sonnet 5.5 | `claude-sonnet-5-5` | "The best combination of speed and intelligence"; latency "Fast"; default effort `high`; $2 / $10 per MTok |
| `haiku` | Claude Haiku 5.5 | `claude-haiku-5-5` | "For high-volume, latency-sensitive tasks"; latency "Fastest"; default effort `medium` |

- "Every Claude model ID is a pinned snapshot, including the dateless IDs used from the 4.6 generation on."
  The alias row repeats the same IDs.
- All current models: 1M-token context window, 128K max output (synchronous Messages API), tool use, adaptive thinking.
- Retirement for these three: not sooner than September/October 2027. When the page lists newer models, update
  `agent-models.json` (or set `MODEL_OPUS` / `MODEL_SONNET` / `MODEL_HAIKU` in Netlify) and this note together.
