// POST /api/agent-commit: commit a reviewed proposal to GitHub when the owner clicks Approve. super_admin only.
// On every call: the sign-in token and role are checked again; the proposal's signature, age and owner are checked;
// every path and file is checked again; sensitive files need an explicit confirmation; and the commit fails if any
// file changed on GitHub since the diff was made. A new commit on the branch makes Netlify redeploy.
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail, readJson } from "../lib/http.mjs";
import { github, GitHubError } from "../lib/github.mjs";
import { checkPath, findSecret, hasBidi, open, signingKey, MAX_FILES, MAX_FILE_BYTES } from "../lib/proposal.mjs";

export default async (req) => {
  if (req.method !== "POST") return fail(405, "Method not allowed.");
  const s = settings();
  const gate = await requireRole(req, { url: s.supabaseUrl, publishableKey: s.supabaseKey });
  if (!gate.ok) return fail(gate.status, gate.error, { code: gate.code });
  const need = missing(s, ["github"]);
  if (need.length) return fail(503, "The Agent Console isn't fully set up on Netlify yet.", { code: "not_set_up", missing: need });

  const body = await readJson(req, 3_200_000);
  const opened = open(body?.proposal, signingKey(s));
  if (!opened.ok) return fail(400, opened.error, { code: "bad_proposal" });
  const p = opened.data;
  if (p.user !== gate.user.id) return fail(403, "Only the person who asked for this proposal can approve it.", { code: "not_yours" });
  if (p.repo !== s.repo || p.branch !== s.branch) return fail(400, "This proposal was made for a different repository or branch.", { code: "wrong_repo" });
  if (!p.files.length || p.files.length > MAX_FILES) return fail(400, "The proposal has no files or too many.", { code: "bad_proposal" });

  for (const f of p.files) {
    const chk = checkPath(f.path);
    if (!chk.ok) return fail(400, `${f.path}: ${chk.reason}`, { code: "bad_path" });
    if (f.after !== null && (typeof f.after !== "string" || Buffer.byteLength(f.after) > MAX_FILE_BYTES)) return fail(400, `${f.path} is too large.`, { code: "too_large" });
    const secret = f.after && findSecret(f.after);
    if (secret && !(f.before && findSecret(f.before) === secret)) return fail(400, `${f.path} contains what looks like ${secret}.`, { code: "secret" });
    if (hasBidi(f.after) && !hasBidi(f.before)) return fail(400, `${f.path} contains hidden text-direction characters.`, { code: "bidi" });
  }
  if (p.files.some((f) => checkPath(f.path).sensitive) && body?.confirmSensitive !== true)
    return fail(400, "This proposal changes sensitive files. Tick the confirmation box first.", { code: "confirm_sensitive" });

  const message = [
    p.message,
    "",
    p.summary,
    "",
    // No email in the message: the history may be public. The commit's author is the token's owner.
    `Proposed in the Agent Console by ${p.agentName} (${p.agent}); approved there by a super_admin.`,
    `Agent-Console-Proposal: ${p.id}`,
  ].join("\n").replace(/\n{3,}/g, "\n\n").trim();

  try {
    const gh = github({ token: s.githubToken, base: s.githubBase, repo: s.repo, branch: s.branch });
    const done = await gh.commit(p.files.map((f) => ({ path: f.path, baseSha: f.baseSha, after: f.after })), message);
    return json(200, { ok: true, commit: done.sha, url: done.url, files: p.files.map((f) => f.path) });
  } catch (e) {
    if (e instanceof GitHubError) return fail(e.status, e.message, { code: e.code });
    return fail(500, "Something went wrong while committing. Nothing was changed.", { code: "server_error" });
  }
};

export const config = { path: "/api/agent-commit" };
