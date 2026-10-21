# Open work

Updated 2026-10-20. Full backlog and evidence:
[59-skill review consolidation](../review/plans/2026-10-16-59-skill-review-consolidation.md).
Plans: [`docs/plans/`](../docs/plans/README.md). Keep this file short; move detail
into a plan.

## Goal

Ship the remaining plan items and publish: finish S8 and S10, keep unit +
preflight green, refresh screenshot baselines for the intentional pixel changes,
run the full serial `verify`, then release with receipts.

## In flight

- [ ] **S8 — dates, time zones and locale number display (ADR-0007).** Helpers
      are in (`displayNumber`, `axisTickLabel` in `i18n.js`; `dateOnly`,
      `timeHTML` in `model.js`; saved views drop `lang`). Remaining: wire
      `app.js` (axis ticks, comparison rate label, provenance `<time>`) and add
      the model/i18n/views tests.

## Next

- [ ] **S10 — runbooks and rollback proof.** `docs/runbooks/` first-hour watch,
      Vercel 5xx alerting and rollback drill; rollback tabletop recording the two
      known gaps (R1 local-tree comparison, R3 single-alias verification);
      `rolledBackTo` in the receipt schema; offline-dialog build revision with
      the `offline.build` key in all twelve locales.
- [ ] **Merge gate.** Full unit suite + `npm run preflight`, standalone rebuild,
      `generate-downloads --check`.
- [ ] **Screenshot baselines.** Localize the intended pixel diffs and refresh
      `review/screenshots/` deliberately, never as unrelated churn.
- [ ] **Verify and release.** Serial `npm run verify`, then
      `release -- --execute --no-suites` plus the paced targeted remote set.

## Waiting on a decision

- [ ] **S3 — per-locale i18n lazy-load.** Spike complete; the split is deferred
      by [ADR-0008](../docs/decisions/0008-i18n-lazy-load-deferred.md). Needs an
      explicit go/no-go before implementation; the plan is committed at
      [review/plans/2026-10-18-s3-i18n-lazy-load.md](../review/plans/2026-10-18-s3-i18n-lazy-load.md).
- [ ] **Rollback risk R1/R3.** The automatic rollback proof compares against the
      failed candidate's local tree and checks only the primary alias; both are
      documented in the tabletop and need a follow-up fix.
