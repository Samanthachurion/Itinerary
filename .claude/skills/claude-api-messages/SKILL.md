---
name: claude-api-messages
description: "Calling the Claude Messages API from a Netlify Function without an SDK: model IDs, headers and API version, system prompts, tool use and strict tools, effort, max_tokens, stop reasons, prompt caching, and fitting in 60 seconds."
---
# Claude Messages API (for the Agent Console)

Notes with sources: `knowledge/agent-console-engineer/docs/`. Check them before changing a call.

## The request
- `POST https://api.anthropic.com/v1/messages`, headers `x-api-key`, `anthropic-version` (the console sends
  `2026-10-21`), `content-type: application/json`. The key comes from `ANTHROPIC_API_KEY` on the server only.
- Body: `model`, `max_tokens`, `system` (array of text blocks; the console marks it `cache_control: {type: "ephemeral"}`),
  `messages`, `tools`, `output_config: { effort }`. On API version 2026-10-21, `temperature`, `top_p` and `top_k`
  are removed and return 400: don't send them.
- Model IDs: only from `netlify/lib/agent-models.json` (opus/sonnet/haiku), checked against the models page.

## Tool use
- Tools have `name`, `description`, `input_schema`; `strict: true` guarantees the input matches the schema.
- Strict schemas: every object `additionalProperties: false`; no `minLength`/`maxLength`/`minimum`; `minItems` only 0 or 1;
  `anyOf` not `oneOf`. Make every property required and use empty strings for "not used".
- Loop: when `stop_reason` is `tool_use`, append the assistant `content` unchanged (thinking blocks included), then a
  user message of `tool_result` blocks (`tool_use_id`, `content`, `is_error`).

## Stop reasons
`end_turn`, `tool_use`, `max_tokens` (cut short: say so), `refusal` (say the agent declined). Never show raw errors.

## 60 seconds
- Netlify stops synchronous functions at 60 s. Cap `max_tokens` (thinking counts toward it), default effort `low`,
  a soft deadline before starting another call, and an abort timeout on every call.

## Never
- Never send the GitHub token, Supabase tokens or other secrets to the Claude API. Never put a model name in a
  commit message.
