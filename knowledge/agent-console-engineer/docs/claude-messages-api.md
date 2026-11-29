# Claude Messages API: what the Agent Console relies on

- Source: https://platform.claude.com/docs/en/api/messages
- Source: https://platform.claude.com/docs/en/api/versioning
- Source: https://platform.claude.com/docs/en/agents-and-tools/tool-use/implement-tool-use
- Source: https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use
- Source: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- Source: https://platform.claude.com/docs/en/build-with-claude/effort
- Source: https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- Source: https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking
- Retrieved: 2026-11-29. Check the sources if anything here looks out of date.

## Request basics
- `POST https://api.anthropic.com/v1/messages` with `x-api-key`, `content-type: application/json` and
  `anthropic-version`. "When making API requests, you must send an `anthropic-version` request header. For example,
  `anthropic-version: 2026-10-21`." The console sends `2026-10-21` (latest in the version history).
- In 2026-10-21: "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of
  them returns a 400 error on every model."

## Effort and max_tokens
- `output_config: { effort }`, levels `low`, `medium`, `high`, `xhigh`, `max` (not all on every model). `low`: "Most
  efficient. Significant token savings with some capability reduction." Opus 5.5 and Haiku 5.5 default to `medium`.
- "`max_tokens` … is a hard limit on total output (thinking plus response text)."
- Adaptive thinking: thinking blocks may appear; "When you have thinking blocks, pass them back unmodified,
  particularly during tool use."

## Tools
- A tool: `name`, `description`, `input_schema`; add `"strict": true` so "the `input` field in the `tool_use` block
  strictly follows your `input_schema`, and the `name` is always valid".
- Schema limits (shared by JSON outputs and strict tools): objects need `additionalProperties: false`; not supported:
  `oneOf` (use `anyOf`), `minLength`/`maxLength`, `minimum`/`maximum`, array constraints beyond `minItems` 0 or 1,
  recursive schemas. "If you use an unsupported feature, you'll receive a 400 error with details."
- `tool_choice` `auto` (default) lets Claude write text before a tool call; `any`/`tool` force a call and suppress
  the text. The console uses `auto` so agents explain their proposal.
- Loop: `stop_reason: "tool_use"` → append the assistant content, then a user turn of `tool_result` blocks with the
  matching `tool_use_id` (and `is_error: true` for failures).

## Stop reasons
- `end_turn`, `tool_use`, `max_tokens` (cut off), `refusal` ("also include a `stop_details` object identifying the policy
  category"). The console shows a plain note for `max_tokens` and `refusal`.

## Prompt caching
- `cache_control: { type: "ephemeral" }` on a block (or top level for automatic caching). Minimum cacheable prompt:
  512 tokens for Opus 5.5, Sonnet 5.5 and Haiku 5.5. Cache reads cost 5% (Opus 5.5, Sonnet 5.5) of base input.
  "Changing [effort] between requests can invalidate cache breakpoints."
