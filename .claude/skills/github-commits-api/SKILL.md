---
name: github-commits-api
description: "Reading files and committing several files at once with the GitHub REST API (contents and Git database endpoints) and a fine-grained personal access token, safely: path allowlist, base SHA checks, no force updates."
---
# GitHub REST: reading files and committing

Notes with sources: `knowledge/agent-console-engineer/docs/github-rest-commits.md`.

## Token
- Fine-grained personal access token, resource owner = the user, **Only select repositories** = `Samanthachurion/Itinerary`,
  **Contents: Read and write**, with an expiry. Stored in Netlify as `GITHUB_TOKEN` (secret). Never in code or the browser.
- Headers: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`,
  and a generic `User-Agent` (no personal details).

## Read
- `GET /repos/{owner}/{repo}/contents/{path}?ref=<branch or sha>` → `{ type: "file", sha, encoding: "base64", content }`;
  a folder returns an array. 404 = no such file.

## Commit several files in one commit
1. `GET /git/ref/heads/main` → head commit SHA.
2. For each file, compare its current blob `sha` at that head with the SHA recorded when the diff was made; stop if different.
3. `GET /git/commits/{head}` → `tree.sha`.
4. `POST /git/trees` with `base_tree` and entries `{ path, mode: "100644", type: "blob", content }`; `sha: null` deletes.
   Without `base_tree`, every other file would be deleted.
5. `POST /git/commits` `{ message, tree, parents: [head] }`.
6. `PATCH /git/refs/heads/main` `{ sha, force: false }`. A 422 means the branch moved: report a conflict, never force.

## Rules in this repo
- Paths: relative, no `..`, known text extensions; never `.env`, `.git`, `.github`, `vendor/`, keys. Hosting, sign-in and
  server files need an extra confirmation. Refuse content that looks like a secret.
- Commit messages: imperative subject, what and why, the proposing agent, no email, no model name.
