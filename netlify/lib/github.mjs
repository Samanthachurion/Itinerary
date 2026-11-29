// GitHub REST calls for the Agent Console, with a fine-grained personal access token limited to this repo
// (Contents: Read and write). Reads use the contents API; a commit uses the Git database API
// (ref -> commit -> tree -> new commit -> move the branch, never forced) so several files land in one commit.
// Docs: https://docs.github.com/rest/repos/contents and https://docs.github.com/rest/git (see knowledge/agent-console-engineer/).

export class GitHubError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

export function github({ token, base = "https://api.github.com", repo, branch = "main", fetch = globalThis.fetch, timeoutMs = 15000 }) {
  const api = async (method, p, body) => {
    const res = await fetch(`${base}/repos/${repo}${p}`, {
      method,
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
        "user-agent": "itinerary-agent-console",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!res) throw new GitHubError("Couldn't reach GitHub.", 502, "unreachable");
    if (res.status === 404 && method === "GET") return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new GitHubError("GitHub refused the token. Check GITHUB_TOKEN (it may have expired).", 502, "bad_token");
      if (res.status === 403) throw new GitHubError("The GitHub token can't do this. It needs Contents: Read and write on this repository.", 502, "forbidden");
      if (res.status === 409 || res.status === 422) throw new GitHubError("The branch moved while committing. Ask the agent again.", 409, "conflict");
      throw new GitHubError(`GitHub answered ${res.status}.`, 502, "github_error");
    }
    return data;
  };
  const enc = (p) => p.split("/").map(encodeURIComponent).join("/");

  async function headSha() {
    const ref = await api("GET", `/git/ref/heads/${enc(branch)}`);
    if (!ref?.object?.sha) throw new GitHubError(`Branch ${branch} wasn't found.`, 502, "no_branch");
    return ref.object.sha;
  }

  // -> { text, sha } or null if there's no such file. Folders and big or binary files are refused.
  async function readFile(p, ref = branch) {
    const d = await api("GET", `/contents/${enc(p)}?ref=${encodeURIComponent(ref)}`);
    if (!d) return null;
    if (Array.isArray(d) || d.type !== "file") throw new GitHubError(`${p} is a folder, not a file.`, 400, "not_file");
    if (d.encoding !== "base64" || typeof d.content !== "string") throw new GitHubError(`${p} is too large to read here.`, 400, "too_large");
    return { text: Buffer.from(d.content, "base64").toString("utf8"), sha: d.sha };
  }

  async function listFiles(dir = "", ref = branch) {
    const d = await api("GET", `/contents/${dir ? enc(dir) : ""}?ref=${encodeURIComponent(ref)}`);
    if (!d) return null;
    if (!Array.isArray(d)) return [{ path: d.path, type: d.type, size: d.size }];
    return d.map((e) => ({ path: e.path, type: e.type === "dir" ? "dir" : "file", size: e.size }));
  }

  // files: [{ path, baseSha|null, after|null }]. Fails with 409 if any file changed since it was reviewed.
  async function commit(files, message) {
    const head = await headSha();
    for (const f of files) {
      const cur = await readFile(f.path, head);
      if ((cur?.sha ?? null) !== (f.baseSha ?? null))
        throw new GitHubError(`${f.path} changed on GitHub after this proposal was made. Ask the agent again.`, 409, "stale");
    }
    const parent = await api("GET", `/git/commits/${head}`);
    const tree = await api("POST", "/git/trees", {
      base_tree: parent.tree.sha,
      tree: files.map((f) => f.after === null
        ? { path: f.path, mode: "100644", type: "blob", sha: null }
        : { path: f.path, mode: "100644", type: "blob", content: f.after }),
    });
    const made = await api("POST", "/git/commits", { message, tree: tree.sha, parents: [head] });
    await api("PATCH", `/git/refs/heads/${enc(branch)}`, { sha: made.sha, force: false });
    return { sha: made.sha, url: made.html_url || `https://github.com/${repo}/commit/${made.sha}` };
  }

  return { headSha, readFile, listFiles, commit };
}
