// Proposed changes from an agent: which files may be touched, applying edits, and signing the
// reviewed proposal so the browser can't swap its content between the diff and Approve.
// Reviewed rules (docs/security.md, "Agent Console"):
// - only files inside the repo, with known text extensions, never .env, .git, CI workflows, vendor/ or keys;
// - netlify.toml, _headers, _redirects, functions, config.js, auth.js and supabase/ need an extra confirmation;
// - content that looks like a secret is refused;
// - the signed payload carries the base blob SHA of every file; Approve fails if a file changed since.
import { createHmac, createHash, timingSafeEqual, randomUUID } from "node:crypto";

export const MAX_FILES = 10, MAX_FILE_BYTES = 200_000, TTL_MS = 30 * 60 * 1000;

const ALLOWED_EXT = /\.(html|css|js|mjs|md|json|sql|toml|txt|svg|webmanifest)$/;
const ALLOWED_NAMES = new Set(["_headers", "_redirects"]);
// Also sensitive: the scripts and page of the console itself (a change could hide later diffs or read the session;
// store.js, voice.js and pages.css load on agents.html too; CSS could hide a warning), team.json (it goes into every team-mode system prompt),
// the service worker (controls every page), and dependency files Netlify installs at deploy (install scripts run
// before the functions are bundled, so they can change server code).
const SENSITIVE = [/^netlify\.toml$/, /^_headers$/, /^_redirects$/, /^netlify\//, /^config\.js$/, /^auth\.js$/, /^supabase\//, /^\.claude\//,
  /^(console|i18n|sw|store|voice)\.js$/, /^agents\.html$/, /^pages\.css$/, /^team\.json$/, /(^|\/)(package(-lock)?|deno|bun)\.jsonc?$|(^|\/)(requirements|runtime)\.txt$/];

export function checkPath(p) {
  const bad = (reason) => ({ ok: false, reason });
  if (typeof p !== "string" || !p || p.length > 200) return bad("Missing or too long a file path.");
  if (p.startsWith("/") || p.includes("\\") || p.includes("\0") || /^[a-z]:/i.test(p)) return bad("Paths must be relative to the repository.");
  const parts = p.split("/");
  if (parts.some((s) => s === "" || s === "." || s === "..")) return bad("Paths can't contain empty, . or .. parts.");
  if (!/^[A-Za-z0-9._\/-]+$/.test(p)) return bad("Paths may use only letters, digits, . _ - and /.");
  if (parts.some((s) => /^\.env/i.test(s))) return bad(".env files are never changed from the console.");
  if (parts[0] === ".git" || parts[0] === ".github") return bad(".git and .github (including workflows) are off limits.");
  if (parts[0] === "vendor") return bad("vendor/ holds pinned third-party code; update it by hand.");
  if (parts[0] === "node_modules" || parts[0] === ".netlify") return bad("Generated folders can't be changed.");
  if (parts.some((s) => s.startsWith(".") && s !== ".claude")) return bad("Hidden files can't be changed (except .claude/).");
  // In .claude/ only Markdown (agents and skills). settings*.json and hook scripts run commands on the owner's computer.
  if (parts[0] === ".claude" && !/\.md$/.test(p)) return bad("In .claude/ only Markdown files (agents and skills) can be changed.");
  if (/\.(pem|key|p12|pfx|crt)$|secret|credential|password/i.test(p)) return bad("Files that look like keys or secrets can't be changed.");
  const name = parts[parts.length - 1];
  if (!ALLOWED_EXT.test(name) && !ALLOWED_NAMES.has(name)) return bad("Only text files (html, css, js, mjs, md, json, sql, toml, txt, svg) can be changed.");
  return { ok: true, sensitive: SENSITIVE.some((r) => r.test(p)) };
}

const SECRET_PATTERNS = [
  [/sk-ant-[A-Za-z0-9_-]{16,}/, "a Claude API key"],
  [/github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,}/, "a GitHub token"],
  [/sb_secret_[A-Za-z0-9_-]{10,}/, "a Supabase secret key"],
  [/AIza[0-9A-Za-z_-]{35}/, "a Google API key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "a signed token (JWT)"],
];
export function findSecret(text) {
  for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) return what;
  return null;
}

// Bidirectional-text controls ("Trojan Source", CVE-2021-42574) make code look different in the diff from what runs.
const BIDI = /[\u202A-\u202E\u2066-\u2069]/;
export const hasBidi = (text) => typeof text === "string" && BIDI.test(text);

// Applies one change to the file's current text (null if the file doesn't exist).
export function applyChange(before, c) {
  if (c.action === "delete") {
    if (before === null) throw new Error(`${c.path} doesn't exist, so it can't be deleted.`);
    return null;
  }
  if (c.action === "write") return String(c.content ?? "");
  if (c.action === "edit") {
    if (before === null) throw new Error(`${c.path} doesn't exist. Use "write" to create it.`);
    const find = String(c.find ?? "");
    if (!find) throw new Error(`The edit to ${c.path} has an empty "find".`);
    const first = before.indexOf(find);
    if (first < 0) throw new Error(`The "find" text wasn't found in ${c.path}. Read the file and copy it exactly.`);
    if (before.indexOf(find, first + 1) >= 0) throw new Error(`The "find" text appears more than once in ${c.path}. Include more lines so it is unique.`);
    return before.slice(0, first) + String(c.replace ?? "") + before.slice(first + find.length);
  }
  throw new Error(`Unknown action "${c.action}" for ${c.path}.`);
}

// Turns an agent's changes into reviewed file states. readFile(path) -> { text, sha } or null.
export async function buildFiles(changes, readFile) {
  if (!Array.isArray(changes) || changes.length === 0) throw new Error("The proposal has no changes.");
  const byPath = new Map();
  for (const c of changes) {
    const chk = checkPath(c?.path);
    if (!chk.ok) throw new Error(`${c?.path || "(no path)"}: ${chk.reason}`);
    if (!byPath.has(c.path)) {
      if (byPath.size >= MAX_FILES) throw new Error(`A proposal can change at most ${MAX_FILES} files.`);
      const cur = await readFile(c.path);
      byPath.set(c.path, { path: c.path, sensitive: chk.sensitive, baseSha: cur?.sha ?? null, before: cur?.text ?? null, after: cur?.text ?? null });
    }
    const f = byPath.get(c.path);
    f.after = applyChange(f.after, c);
  }
  const files = [];
  for (const f of byPath.values()) {
    if (f.after === f.before) continue;
    if (f.after !== null && Buffer.byteLength(f.after) > MAX_FILE_BYTES) throw new Error(`${f.path} would be larger than ${MAX_FILE_BYTES / 1000} KB.`);
    const secret = f.after !== null && findSecret(f.after);
    if (secret && !(f.before && findSecret(f.before) === secret)) throw new Error(`${f.path} would contain what looks like ${secret}. Secrets never go in the repository.`);
    if (hasBidi(f.after) && !hasBidi(f.before)) throw new Error(`${f.path} would contain hidden text-direction characters, which can make the diff misleading.`);
    files.push({ ...f, action: f.after === null ? "delete" : f.before === null ? "create" : "update" });
  }
  if (!files.length) throw new Error("The changes don't alter any file.");
  return files;
}

// Signing: HMAC-SHA256 over the exact payload text. The key is PROPOSAL_SIGNING_SECRET, or one derived
// from the GitHub token (so rotating the token also voids old proposals).
export function signingKey(s) {
  const base = s.signingSecret || s.githubToken;
  if (!base) return null;
  return createHmac("sha256", base).update("itinerary-agent-console/proposal/v1").digest();
}

export function seal(data, key, now = Date.now()) {
  // The fixed fields go last, so nothing in `data` can set its own version, id or expiry.
  const payload = Buffer.from(JSON.stringify({ ...data, v: 1, id: randomUUID(), created: now, exp: now + TTL_MS })).toString("base64url");
  return { payload, sig: createHmac("sha256", key).update(payload).digest("base64url") };
}

export function open(sealed, key, now = Date.now()) {
  const { payload, sig } = sealed || {};
  if (typeof payload !== "string" || typeof sig !== "string" || payload.length > 3_000_000) return { ok: false, error: "The proposal is missing or damaged." };
  const want = createHmac("sha256", key).update(payload).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, error: "This proposal was changed after it was made, so it can't be committed." };
  let data;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return { ok: false, error: "The proposal is damaged." }; }
  if (data.v !== 1 || !Array.isArray(data.files)) return { ok: false, error: "The proposal is damaged." };
  if (!(data.exp > now)) return { ok: false, error: "This proposal is more than 30 minutes old. Ask the agent again." };
  return { ok: true, data };
}

// Git's blob ID for a text, to compare with GitHub's file SHA.
export const blobSha = (text) => {
  const b = Buffer.from(text, "utf8");
  return createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");
};
