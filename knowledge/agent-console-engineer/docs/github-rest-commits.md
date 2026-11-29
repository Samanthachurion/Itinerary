# GitHub REST: reading files and committing several files

- Source: https://docs.github.com/rest/repos/contents
- Source: https://docs.github.com/rest/git/trees#create-a-tree
- Source: https://docs.github.com/rest/git/commits#create-a-commit
- Source: https://docs.github.com/rest/git/refs#update-a-reference
- Source (the same text, machine-readable): https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.yaml
- Retrieved: 2026-11-29 from the OpenAPI description (docs.github.com itself wasn't reachable from the build sandbox).
  Check the sources if anything here looks out of date.

## Read a file
- `GET /repos/{owner}/{repo}/contents/{path}?ref=…` returns a file object with `sha` (the blob SHA), `encoding: "base64"`
  and `content`, or an array for a folder. 404 if there's no such path.
- Blob SHA = SHA-1 of `"blob <byte length>\0" + content`, so a file's SHA can be checked without downloading it again.

## Commit (Git database API)
- `GET /repos/{owner}/{repo}/git/ref/heads/main` → `object.sha` (head commit).
- `GET /repos/{owner}/{repo}/git/commits/{sha}` → `tree.sha`.
- `POST /repos/{owner}/{repo}/git/trees`: "If you use this endpoint to add, delete, or modify the file contents in a tree,
  you will need to commit the tree and then update a branch to point to the commit." Entries `{ path, mode, type, sha | content }`;
  mode `100644` for a file. "If the value is `null` then the file will be deleted." "Returns an error if you try to delete a
  file that does not exist." `base_tree`: "If not provided, GitHub will create a new Git tree object from only the entries
  defined in the `tree` parameter" (every other file would be deleted in the new commit).
- `POST /repos/{owner}/{repo}/git/commits` `{ message, tree, parents }`.
- `PATCH /repos/{owner}/{repo}/git/refs/{ref}` `{ sha, force }`: `force` "Indicates whether to force the update or to make
  sure the update is a fast-forward update." The console always sends `force: false`; a 422 means the branch moved.

## Token
- Fine-grained token rules: `knowledge/security/docs/github-fine-grained-tokens.md`. Contents: Read and write covers the
  contents and Git database endpoints above for the selected repository.
- Headers: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`.
