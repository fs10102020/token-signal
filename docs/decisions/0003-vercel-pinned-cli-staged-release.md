# ADR-0003: Deploy with the pinned Vercel CLI through a staged release

## Status

Accepted

## Date

2026-10-03 (staged-release tooling); backfilled 2026-10-17

## Context

The public site is static output hosted on Vercel under the linked project
`fspersonal/token-signal`, with two production aliases. GitHub Actions is
account-blocked on this host, so CI cannot be the release path. The Vercel CLI
is the upload mechanism the project owns, but an unpinned CLI is not
reproducible: CLI 60 returned `Not authorized` where the pinned 59.26.0 worked.

A successful upload is also not release correctness. The project needs proof
that the immutable deployment serves the tested bytes, that excluded files stay
excluded, and that the aliases were promoted only after that proof.

## Decision

Deploy with the repository-local Vercel CLI pinned at 59.26.0
(`node_modules/.bin/vercel`; also the `vercel` devDependency). Do not use a
system install or `npx vercel@latest`, including for authentication commands.

The release path is `npm run release -- --execute`:

1. Freeze the working tree and record its hashes.
2. Run `preflight` and the full local verification.
3. Compare the frozen file set with the Vercel dry-run manifest.
4. Upload a candidate with `vercel deploy --prod --skip-domain --yes`.
5. Verify the immutable candidate (file SHA-256 parity, exclusion probes,
   headers, compression; optional remote suites).
6. Promote the candidate, then repeat the proof against both aliases.
7. Write `review/release-<date>-<topic>/` evidence and, on failure, record the
   rollback target.

Without `--execute` the same command is a dry run; `verify:production` never
uploads. `--no-suites` skips remote suites, and `--targeted` runs the curated
remote set instead of the full matrix. Receipts must record the suites that
actually ran; release notes must not claim paths that did not run. The current
release is summarized in `DEPLOYMENT.md` and linked to its receipt.

Operational requirements:

- Keep `outputDirectory: "."`, `engines.node` inside Vercel's supported range
  (never `>=26`), and the `.vercelignore` allowlist explicit. `!/assets` and
  `!/data` must not have trailing slashes; `qa/`, `review/`, `scripts/`,
  `tests/`, internal docs and snapshots stay out of the public package.
- The uploaded commit author must be the Vercel project member.
- Vercel's automatic mitigation challenges this client after roughly 2,000
  requests per 10 minutes per alias. Agents must not pause mitigation
  (owner-only, interactive). When the full matrix is unaffordable, ship with
  `--no-suites` and run the paced targeted set (at least 5 seconds apart),
  keeping `check-views` because it alone exercises the confidence-column and
  density paths.
- Roll back with `vercel rollback <deployment-id> --yes`. A receipt, HTTP 200
  or a Vercel `Ready` state alone is not proof.

## Alternatives Considered

### GitHub Actions as the release path

Unavailable. The workflow file exists, but the account is blocked; the local
pipeline is the release path.

### A direct `vercel deploy --prod` upload

Allowed only as a documented manual fallback, followed by
`npm run verify:production` and the production suites. It lacks the staged
candidate proof and the automatic rollback record, so the receipt must say so.

### A system-wide or latest Vercel CLI

Rejected. It is not reproducible, and the latest version failed
authentication where 59.26.0 is configured and authenticated.

### A progressive or canary promotion

Not used. Promotion is atomic to 100%; rollback is the mitigation.

## Consequences

- Every release is pinned, reproducible and backed by byte-parity receipts;
  the deployable package is the frozen working tree, not a rebuilt artifact.
- A release is slower than a bare upload: the local suite adds roughly ten to
  eleven minutes, and remote verification must respect the request budget.
- The `.vercelignore` allowlist is fail-open for omissions: a new runtime file
  that is not listed silently never deploys. Adding files is a multi-list
  change (allowlist, service worker, standalone build, preflight, tests).
- Git history is not the deployment artifact. The CLI uploads the frozen tree;
  repository remote policy is documented separately in `AGENTS.md`.
