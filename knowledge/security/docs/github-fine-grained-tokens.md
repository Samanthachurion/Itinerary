# GitHub fine-grained personal access tokens

- Source: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- Retrieved: 2026-11-29. Check the source if anything here looks out of date.

Recorded because of the project decision (see `docs/decisions.md`); not used by the app today.
- Fine-grained tokens are limited to one resource owner, can be limited to specific repositories, and get
  specific permissions. A classic token "can access every repository that you can access."
- Create: Settings → Developer settings → Fine-grained tokens → Generate new token. Set a name and an
  **Expiration**; pick the **Resource owner**; under **Repository access** choose **Only select repositories**
  ("You should choose the minimal repository access that meets your needs"); under **Permissions** give only
  what's needed (to commit files: Contents → Read and write).
- "Treat your access tokens like passwords." Store as a secret (e.g. a Netlify environment variable marked secret), never in code.
- Limitations include contributing to repos where you're an outside collaborator and accessing several organizations at once.
