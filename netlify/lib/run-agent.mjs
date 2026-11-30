// The tool loop shared by /api/agent-chat (read + propose) and /api/team-answer (read only).
// One Claude call per round; tool results go back with the assistant's content unchanged (thinking blocks
// included). Time: no new round after `softMs`; every call aborts by `hardMs` (Netlify stops at 60 s).
// finalNoTools: when reading has to stop (round limit or soft deadline) and the model still has tool calls open,
// their results are sent with tool_choice "none", so the agent always ends with text.
import { createMessage, ClaudeError } from "./claude.mjs";
import { GitHubError } from "./github.mjs";

export async function runAgent({ s, model, system, messages, tools, runTool, maxTokens, maxRounds, softMs, hardMs, started = Date.now(), finalNoTools = false }) {
  const texts = [], notes = [];
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0 };
  let last = false; // the next call is the final, no-tools one
  for (let round = 0; round < maxRounds; round++) {
    const elapsed = Date.now() - started;
    if (round > 0 && elapsed > softMs && !last) {
      if (!finalNoTools) { notes.push("time"); break; }
      last = true;
    }
    if (finalNoTools && round === maxRounds - 1) last = true;
    if (hardMs - elapsed < 3000) { notes.push("time"); break; } // not enough time left for a useful answer
    const res = await createMessage({
      apiKey: s.claudeKey, base: s.claudeBase, model, system, messages,
      tools, toolChoice: last ? { type: "none" } : undefined, maxTokens, effort: s.effort, timeoutMs: hardMs - elapsed,
    });
    for (const k of Object.keys(usage)) usage[k] += res.usage?.[k] || 0;
    const content = Array.isArray(res.content) ? res.content : [];
    const said = content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    if (said) texts.push(said);
    if (res.stop_reason === "refusal") { notes.push("refusal"); break; }
    if (res.stop_reason === "max_tokens") { notes.push("max_tokens"); break; }
    const uses = content.filter((b) => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !uses.length || last) break;
    messages.push({ role: "assistant", content });
    const results = [];
    let stop = false;
    for (const t of uses) {
      try {
        const r = await runTool(t);
        results.push({ type: "tool_result", tool_use_id: t.id, content: r.error || r.result, ...(r.error ? { is_error: true } : {}) });
        stop ||= !!r.stop;
      } catch (e) {
        const fatal = e instanceof GitHubError && e.code !== "not_file" && e.code !== "too_large";
        if (fatal) throw e;
        results.push({ type: "tool_result", tool_use_id: t.id, content: String(e.message || e), is_error: true });
      }
    }
    if (stop) break;
    messages.push({ role: "user", content: results });
    if (finalNoTools && round === maxRounds - 2) last = true;
  }
  return { texts, notes, usage };
}

export { ClaudeError, GitHubError };

// ---- Reading the repository (both chat and team answers) ----
export const READ_TOOLS = [
  { name: "list_files", description: "List files and folders in a repository folder on the main branch. Use an empty path for the top level.", strict: true,
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } },
  { name: "read_file", description: "Read one text file from the repository's main branch.", strict: true,
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } },
];

// Reading is allowed for most repo files, but never .env, .git or files that look like secrets.
export function readable(p, checkPath) {
  const c = checkPath(p);
  if (c.ok) return true;
  return typeof p === "string" && !/(^|\/)\.(env|git)(\/|$|\.)|\.\.|^\/|secret|credential|\.(pem|key)$/i.test(p) && /^[A-Za-z0-9._\/-]{1,200}$/.test(p);
}

// Runs list_files / read_file. state: { filesRead: [], readTotal: 0 }; limits: { perFile, total }.
export async function readTool(t, gh, state, { perFile, total, checkPath }) {
  const p = String(t.input?.path ?? "").replace(/^\.?\/+/, "");
  if (t.name === "list_files") {
    if (p && !readable(p, checkPath)) return { error: "That folder can't be listed." };
    const list = await gh.listFiles(p);
    return list ? { result: list.map((e) => `${e.type === "dir" ? "dir " : "file"} ${e.path}`).join("\n") || "(empty)" } : { error: "No such folder." };
  }
  if (t.name === "read_file") {
    if (!readable(p, checkPath)) return { error: "That file can't be read from the console." };
    // The total is a hard cap: the last file is cut to what's left, so reading never goes past `total`.
    const room = Math.min(perFile, total - state.readTotal);
    if (room <= 0) return { error: "Reading limit for this message reached. Answer with what you have." };
    const f = await gh.readFile(p);
    if (!f) return { error: "No such file on the main branch." };
    state.filesRead.push(p);
    const text = f.text.length > room ? f.text.slice(0, room) + `\n[… file cut at ${Math.round(room / 1000)} KB]` : f.text;
    state.readTotal += text.length;
    return { result: text };
  }
  return null;
}
