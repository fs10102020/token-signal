# Platform limitations — 2026-10-03

- **GitHub Actions is disabled for this account.** The `verify` workflow exists
  and is active, but GitHub rejects dispatches with
  `HTTP 422: Actions has been disabled for this user`, and pushing commits
  creates no runs. The local pipeline (`npm run preflight`,
  `npm run verify`, `npm run verify:production`, `npm run release --execute`)
  is the release path. The workflow can be re-enabled later without source
  changes.
- **Branch protection is unavailable** for this private repository without a
  paid plan (`HTTP 403: Upgrade to GitHub Pro…`). `main` is protected by
  process only: preflight and the full local verification run before any
  release.

Machine-readable evidence: `actions-trial.json`.
