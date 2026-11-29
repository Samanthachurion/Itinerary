// One call to the Claude Messages API (POST /v1/messages), with no SDK and no npm packages.
// Docs: https://platform.claude.com/docs/en/api/messages (notes in knowledge/agent-console-engineer/docs/).
// The system prompt is marked for prompt caching, so follow-up messages to the same agent cost less.

export const API_VERSION = "2026-10-21";

export class ClaudeError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

export async function createMessage({ apiKey, base = "https://api.anthropic.com", model, system, messages, tools, maxTokens, effort, timeoutMs, fetch = globalThis.fetch }) {
  const body = {
    model,
    max_tokens: maxTokens,
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
    ...(tools?.length ? { tools } : {}),
    ...(effort ? { output_config: { effort } } : {}),
  };
  let res;
  try {
    res = await fetch(`${base}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": API_VERSION },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(1000, timeoutMs)),
    });
  } catch (e) {
    if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new ClaudeError("The agent took too long to answer. Ask a smaller question.", 504, "timeout");
    throw new ClaudeError("Couldn't reach the Claude API.", 502, "unreachable");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const map = {
      401: ["The Claude API key was refused. Check ANTHROPIC_API_KEY.", "bad_key"],
      403: ["The Claude API key isn't allowed to do this.", "forbidden"],
      404: [`The model for this agent wasn't found. Check the model map.`, "no_model"],
      429: ["Too many requests to the Claude API. Wait a minute and try again.", "rate_limited"],
      529: ["The Claude API is busy. Try again in a minute.", "overloaded"],
    };
    const [msg, code] = map[res.status] || [`The Claude API answered ${res.status}.`, "api_error"];
    throw new ClaudeError(msg, res.status === 429 ? 429 : 502, code);
  }
  return data;
}
