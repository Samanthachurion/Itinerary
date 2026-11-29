// Reads settings for the Agent Console functions. Secrets come only from Netlify environment
// variables (Netlify.env in production, process.env locally); never from the code or the browser.
// Every variable is described in README.md ("Agent Console: environment variables").

export function env(name) {
  try {
    const v = globalThis.Netlify?.env?.get?.(name);
    if (v !== undefined && v !== null && v !== "") return String(v);
  } catch { /* not running on Netlify */ }
  const v = globalThis.process?.env?.[name];
  return v === undefined || v === null ? "" : String(v);
}

// A base address may be changed only to another https address, or to this computer for local tests
// with stand-ins. Anything else falls back to the real service.
export function baseUrl(name, fallback) {
  const v = env(name).trim().replace(/\/+$/, "");
  if (!v) return fallback;
  if (/^https:\/\/[^/\s]+/.test(v) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(v)) return v;
  return fallback;
}

export function settings() {
  const repo = env("GITHUB_REPO").trim() || "Samanthachurion/Itinerary";
  return {
    supabaseUrl: baseUrl("SUPABASE_URL", ""), // https only (or this computer, for tests); otherwise treated as not set up
    supabaseKey: env("SUPABASE_PUBLISHABLE_KEY").trim(),
    claudeKey: env("ANTHROPIC_API_KEY").trim(),
    claudeBase: baseUrl("ANTHROPIC_API_BASE", "https://api.anthropic.com"),
    githubToken: env("GITHUB_TOKEN").trim(),
    githubBase: baseUrl("GITHUB_API_BASE", "https://api.github.com"),
    repo: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) ? repo : "",
    branch: env("GITHUB_BRANCH").trim() || "main",
    maxTokens: clampInt(env("CONSOLE_MAX_TOKENS"), 4000, 512, 16000),
    effort: ["low", "medium", "high"].includes(env("CONSOLE_EFFORT")) ? env("CONSOLE_EFFORT") : "low",
    signingSecret: env("PROPOSAL_SIGNING_SECRET").trim(),
  };
}

// Names (never values) of the settings a function still needs.
export function missing(s, needs) {
  const names = { supabase: ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"], claude: ["ANTHROPIC_API_KEY"], github: ["GITHUB_TOKEN"] };
  const have = { SUPABASE_URL: s.supabaseUrl, SUPABASE_PUBLISHABLE_KEY: s.supabaseKey, ANTHROPIC_API_KEY: s.claudeKey, GITHUB_TOKEN: s.githubToken };
  const out = needs.flatMap((n) => names[n]).filter((k) => !have[k]);
  if (needs.includes("github") && !s.repo) out.push("GITHUB_REPO");
  return out;
}

function clampInt(v, dflt, min, max) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
}
