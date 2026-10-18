# S5 — npm audit gate + Vercel CLI 64.x upgrade review

Status: **gate implemented; CLI upgrade reviewed, not applied. No commit.**

Base: `9d22a7c` (main). Companion patch:
`review/plans/2026-10-18-s5-audit-gate.patch` (apply with `git apply`; it
contains the gate, docs and the `--json` compatibility change, not this note).
Working tree evidence: `review/s5-audit-gate/evidence.json`.

## 1. What the gate does

`npm run audit` (`scripts/audit-gate.mjs` + `scripts/lib/audit.mjs`):

- runs `npm audit --omit=dev --json` and fails on **any** production advisory;
- runs the full `npm audit --json` and requires every `(GHSA id, package)`
  advisory to match `security/audit-baseline.json` exactly;
- fails on a new dev advisory, a severity escalation, or a baseline entry that
  is no longer reported (stale exception);
- reads the baseline path from the repository and exits `2` for a missing or
  malformed baseline or an npm/registry failure, so a broken audit cannot pass.

CI runs `npm run audit` after `npm ci`. It deliberately is **not** in
`preflight`: preflight must work offline, and a registry outage must not block a
verified static upload. GitHub Actions is currently account-blocked, so until
that changes the gate is enforced by running `npm run audit` locally (and by
review); the workflow step is ready for when CI returns.

Baseline: 35 vulnerable packages / **42 advisory records** — 1 critical,
19 high, 17 moderate, 5 low. The difference between 35 and 42 is npm's summary
counting vulnerable packages while the baseline records each GHSA once. All are
dev-only transitives of `vercel@59.26.0`; the production audit is empty
(`prod` is the workspace root only, no runtime dependencies).

The single critical is `GHSA-23hp-3jrh-7fpw` (`tar@7.5.11`, reachable through
`@vercel/container` and other CLI packages). `security/audit-baseline.json`
records why it is accepted and tells the next reviewer to re-evaluate it when
the CLI pin changes. The gate accepts it, but prints a warning while a critical
remains in the baseline.

`npm run audit:update` regenerates the baseline and preserves existing reasons.
It is a reviewed dependency change, not a way to turn a red build green.

## 2. Vercel CLI 64.x review

Candidate: `vercel@64.5.0` (published 2026-10-17; latest 64.x at review time).
Nothing was upgraded in the repository; package.json still pins `59.26.0`.

### Audit effect

| Tree | Vulnerable packages | Advisory records | Critical | High | Moderate | Low |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| current `59.26.0` | 35 | 42 | 1 | 19 | 17 | 5 |
| `64.5.0` | 33 | 38 | **1** | 16 | 17 | 4 |
| `64.5.0` + `overrides.tar=7.5.22` | 32 | 32 | **0** | 14 | 14 | 4 |
| `59.26.0` + `overrides.tar=7.5.22` | 34 | 33 | **0** | 14 | 14 | 5 |

The upgrade removes four advisories and adds none, but **does not clear the
critical**: 64.5.0's `@vercel/container@19.1.3` still pins `tar@7.5.11`.
`@vercel/fun@1.3.6` moved to `tar@7.5.22`, which is why the package count drops.
The `tar` override is the smallest change that clears the critical. It also
works on the current 59.26.0 pin, so the critical can be removed without a
major CLI jump. It is not applied here: it changes the dependency tree behind
the pinned CLI and needs a deploy smoke test before it is trusted.

Do **not** follow npm's suggested `vercel@54.17.3` fix — that is a downgrade
below the version ADR-0003 pins and the version that was failing authentication
before the pin.

### Compatibility notes (59.26.0 → 64.5.0)

Official notes: <https://vercel.com/docs/cli/release-notes>. Breaking changes
between the two pins that could matter here:

| Version | Change | Impact on this repo |
| --- | --- | --- |
| 60.0.0 | `vercel usage --json` schema changed; `usage` defaults to the current cycle | Not used. No action. |
| 61.0.0 | Node.js 20+ required (`engines`: 60.1.3 is `>=18`, 61.0.0 is `>=20`) | `.nvmrc` is 26.10.0 and `engines.node` is `>=20`. Satisfied. |
| 62.4.0 | Usage errors (unknown option, missing value) exit `2` instead of `1`; bare command groups print help and exit `0` | `release.mjs` treats any non-zero `spawnSync` status as failure; it does not branch on `1` vs `2`. Verified: 59.26.0 exited `1` and 64.5.0 exited `2` for the same unknown option. No action. |
| 63.0.0 | Native CLI distribution changed; Linux native binaries are glibc-only with musl optional packages | Repo installs `vercel` directly (no legacy wrapper). 64.5.0 runs on this glibc host; no action. |
| 64.x | Release notes list minor/patch changes only; no deploy-command breaking change advertised | Command surface verified below. |

Empirical checks against 64.5.0 on this host (Node 26.11.1, npm 12.2.1):

- **Dry-run manifest parity** — `vercel deploy --dry --json` produced the same
  48 files, 7,728,086 bytes, and byte-identical `files` array (path, size,
  mode, sha) as 59.26.0; SHA-256 of the serialized array is
  `fe2892bf…41f84d`. This is the check `release.mjs` uses to prove the upload
  set before deploying.
- **Inspect parity** — `vercel inspect https://token-signal.vercel.app --json`
  returned identical JSON (same keys and values) under both versions and
  resolved the `fspersonal` project.
- **Auth** — `vercel whoami` succeeds with 64.5.0 against the existing
  credential store; the linked `.vercel/project.json` carries org/project IDs,
  and CI exports `VERCEL_ORG_ID`/`VERCEL_PROJECT_ID`.
- **Command flags** — `promote <url> --yes` and `rollback <url> --yes` still
  exist with the same meaning in 64.5.0 help.
- **`--format=json`** — still accepted by 64.5.0 but no longer documented
  (`--json` is the documented spelling). Output from `--json` and
  `--format=json` is byte-identical on both 59.26.0 and 64.5.0 for the dry run
  and `inspect`. The companion patch moves `release.mjs` to `--json`, which
  works on both versions, so the release script is not relying on a hidden
  alias.
- **Not verified** — the `deploy --prod --skip-domain` JSON wrapper
  (`{status, deployment:{id,url}, …}`) because proving it requires a real
  deployment. The first 64.x release should be a staged `--skip-domain`
  canary, verified with `verify-production.mjs --candidate`, before promotion.

### Recommendation

1. Land the audit gate now. It makes the current exception explicit and fails
   on every new advisory without blocking on the known Vercel chain.
2. Treat the `tar` override as its own reviewed change: either
   `59.26.0 + overrides.tar=7.5.22` (smallest, clears critical) or
   `64.5.0 + overrides.tar=7.5.22`. Regenerate the baseline with
   `npm run audit:update`, run preflight, the full browser suite, a release dry
   run, and a `--skip-domain` canary before promotion. If the CLI pin moves,
   keep it exact (`npm install --save-dev --save-exact vercel@64.5.0`), matching
   the existing pin convention in `package.json`.
3. Do not bump the CLI solely to satisfy audit: `64.5.0` alone still reports
   the critical. A bump also changes the pinned CLI covered by ADR-0003, and
   the standing publish authorization explicitly excludes changing the pinned
   CLI — owner sign-off is required.
4. Keep the baseline under review. It contains a critical advisory; the next
   CLI pin or dependency change should shrink it, never silently carry it
   forward.

## 3. Files in the companion patch

- `scripts/audit-gate.mjs`, `scripts/lib/audit.mjs` — gate and pure comparison.
- `tests/audit-gate.test.mjs` — new-advisory, severity, stale-entry and schema
  coverage; the checked-in baseline is validated too.
- `security/audit-baseline.json`, `security/README.md` — reviewed exceptions
  and policy.
- `package.json` — `audit`, `audit:update` scripts.
- `.github/workflows/ci.yml` — gate after `npm ci`.
- `README.md`, `AGENTS.md` — gate documentation.
- `scripts/release.mjs` — `--format=json` → `--json` (verified on 59.26.0 and
  64.5.0; output identical).

No production dependency changed. No runtime file changed. `package-lock.json`
is untouched.
