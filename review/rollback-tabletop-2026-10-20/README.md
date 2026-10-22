# Rollback tabletop — 2026-10-20

A tabletop exercise: walk the rollback path without touching production, and
record what the release machinery can and cannot prove. No deployment was
rolled back to produce this document.

## Scenario

A release promotes cleanly, the first-hour watch is started, and at minute 12
the primary alias starts returning `502` for `/` while the secondary alias
still serves the candidate.

## Timeline (as walked)

| Step | Action | Observed |
|---|---|---|
| 1 | `vercel inspect https://token-signal.vercel.app --json` | Primary resolves to the candidate; secondary still resolves to the previous deployment. |
| 2 | `vercel rollback https://<previous-url> --yes` | Primary re-points to the previous deployment. |
| 3 | `vercel inspect` on both aliases | Primary = previous; secondary = previous (it never moved). Split resolved. |
| 4 | `npm run verify:production -- --base … --extra …` | File parity against the **working tree** fails — the tree still holds the candidate. |
| 5 | Compare served bytes with the previous receipt instead | Matches the previous release's recorded hashes. |

Step 4 is the finding: the automatic proof is not usable for a manual rollback.

## Findings

### R1 — the automatic rollback proof compares the wrong trees

`scripts/release.mjs` runs `verify-production` after an automatic rollback, and
that check compares every served file against the **local working tree** — which
at that moment is still the failed candidate. For any byte-changing release the
comparison fails by construction, so a green rollback proof is impossible and a
red one proves nothing.

Manual path until fixed: verify against the previous release's receipt
(`review/release-<previous-date>-<topic>/release.json` → frozen file hashes),
and confirm the Offline dialog's build revision on both aliases.

### R3 — only the primary alias is verified

Both the automatic rollback and the post-promotion production verification
treat `token-signal.vercel.app` as the deployment under test; the secondary
alias is checked as an "extra" host for parity but is never rolled back or
independently confirmed. In this scenario the split was found by hand, not by
the script.

Manual path: `vercel inspect` both aliases and require the same deployment id
before declaring the rollback complete (`rollback.md`).

### R2 — a manual rollback leaves no machine-readable trace

`rolledBackTo` is written only on the automatic path. A manual rollback is
recorded by hand in the receipt, which means the receipt's schema does not
describe every rollback that happened.

### R4 — receipt logs are gitignored

`scripts/release.mjs` stages the receipt with `git add`, but `*.log` is ignored,
so suite logs captured into the receipt directory are silently not committed.
The receipt then points at evidence that only exists on the machine that ran it.

## Follow-ups

1. Make the rollback proof compare against the previous release's recorded
   hashes (fixes R1). Owner: release tooling.
2. Verify both aliases in the automatic path and fail on a split (fixes R3).
3. Write `rolledBackTo` for manual rollbacks too — e.g. a small
   `scripts/record-rollback.mjs` that updates the receipt (fixes R2).
4. Un-ignore receipt logs with a narrow rule (`!review/release-*/**/*.log`) or
   archive them next to the receipt (fixes R4).

## Decision

Ship the runbooks and the documented gaps now; fix R1 and R3 in a follow-up
wave. Neither gap can hide a bad release today, because the first-hour watch is
manual and both aliases are inspected by hand — but the *automated* proof must
not be trusted until R1 is closed.
