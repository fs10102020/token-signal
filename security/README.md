# Dependency audit policy

The shipped site is static and has no production dependencies. The only
dependencies are development tools (`playwright`, `axe-core`, `vercel`), and
the Vercel CLI is pinned to an exact version by ADR-0003.

`npm run audit` enforces two rules:

1. `npm audit --omit=dev` must report zero advisories. A new production
   dependency that carries an advisory fails the gate.
2. Every advisory in the full tree must have an exact
   `(GHSA id, package)` entry in `security/audit-baseline.json`. New
   advisories, increased severities and baseline entries that no longer appear
   all fail. The baseline is therefore a reviewed exception list, not a mute
   button.

CI runs the gate after `npm ci`; `preflight` does not, because preflight must
stay usable without the npm registry. The gate is not part of the release
script — a registry outage must not block a verified static upload.

## Updating the baseline

Only after reviewing the advisory:

```sh
npm run audit:update
git diff -- security/audit-baseline.json package-lock.json
```

Reasons for entries that persist are preserved; new entries get the default
dev-only reason. Review each new advisory, then update `notes` if the risk or
upgrade plan changed. Do not run `audit:update` just to make a red gate green.

## Current exception (reviewed 2026-10-18)

The pinned `vercel@59.26.0` tree reports 35 vulnerable packages / 42
advisories: 1 critical, 19 high, 17 moderate, 5 low. All are dev-only
transitives of the CLI. The critical is `tar` in the CLI tree (`7.5.11` under
`@vercel/container` and the deduped `@mapbox/node-pre-gyp` path, plus `7.5.7`
under `@vercel/fun`), reached when the CLI extracts an archive. The reviewed
upgrade candidate, `vercel@64.5.0`, still pins `tar@7.5.11` in
`@vercel/container` and reports 33 vulnerable packages / 38 advisory records,
still with 1 critical, so the upgrade alone does not clear the exception.
See `review/s5-audit-gate/REVIEW.md`.

**Re-review trigger:** review this exception again by **2026-11-18**, or earlier
if `vercel@64.x` clears `tar` (check with `npm audit --omit=dev` against the
candidate CLI in a scratch tree), or if Vercel publishes a CLI release that
drops `@vercel/container`/`@vercel/fun`. Never run `audit:update` to make the
gate green without a reviewed reason; the baseline records the reason per
advisory.
