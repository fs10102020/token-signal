# Open work

Updated 2026-10-22. Full backlog and evidence:
[59-skill review consolidation](../review/plans/2026-10-16-59-skill-review-consolidation.md)
and the independent status audit
[review/audit-2026-10-20/PLAN_STATUS.md](../review/audit-2026-10-20/PLAN_STATUS.md).
Plans: [`docs/plans/`](../docs/plans/README.md). Keep this file short; move
detail into a plan.

## Goal

Ship the remaining plan items and publish. The audit found 36/50 items
implemented, 11 partial, 1 missing (U5), 1 deferred (S3) and S10 in progress.
Waves 8–10 closed S1, S2, S5, S8, S10, S12, S14, the `check-evidence` crash and
U5. What remains is the partial list below, then the release.

## Closed in this arc

- **S8** — locale number display, UTC date policy and `<time>` provenance
  (ADR-0007), saved views drop `lang`.
- **S10** — runbooks (`docs/runbooks/`), rollback tabletop with R1/R3,
  `rolledBackTo` on both receipt paths, offline-dialog build revision.
- **U5** — `--control-line` at 3:1+ for every interactive boundary plus a
  filled/half-filled/hollow grade marker, both asserted in `check-a11y`.
- **S7 (blocker)** — `check-evidence` asserts a pinned link is present in the
  fold instead of being the first link.
- **S9 (partial)** — 23 release tags exist; the seven pre-2026-10-04 receipts
  were tagged by date, and the annotation records that their receipts name no
  head commit.

## Next

- [x] **Push the backup.** `main` is level with `origin/main` as of the
  2026-10-22 release, and 24 release tags are pushed.
- [x] **S9 remainder.** `git gc --prune=now` run after the push.
- [ ] **S7 remainder.** 16 of 328 rows still carry no clickable evidence link;
  the audit's B1/B2/C1–C3/D2/D3 citation nits are unverified.
- [ ] **D2 remainder.** `platforms: [linux]` in the profile skill, and the
  skill's Current State trails the last releases.
- [x] **D5 remainder.** The upstream owner slug is unified on the canonical
  `Fei2411` in every live code path, the docs and the assertions; the retired
  `FeiZhuLulu` spelling survives only in the frozen downloads pack and the
  vendored upstream records, whose bytes are hashed into the release receipt.
  See `review/plans/2026-10-22-d5-EVIDENCE.md`.
- [ ] **S12 remainder.** No definition-of-done reference in `AGENTS.md`; no
  `external_dirs` collision audit.
- [ ] **S14 remainder.** `showPricing` is unreachable but still defined;
  `model.js` `rowFlag` is dead; the `execCommand` copy fallback never reports
  failure; no `@supports` fallback for the nine `color-mix()` uses.
- [ ] **Q1/S1 remainder.** The staged extraction stops at `morphFrames`;
  `bindFloatingStats` (428 lines), `bind()` (263), `detailNotes` (88) and the
  modal templates are still inline in `app.js`.
- [ ] **Q6 remainder.** Browser CSV vs the English-pinned pack diverges by
  locale; documented, not reconciled.

## Waiting on a decision

- [ ] **S3 — per-locale i18n lazy-load.** Deferred by
      [ADR-0008](../docs/decisions/0008-i18n-lazy-load-deferred.md); needs an
      explicit go/no-go. `i18n.js` is ~62% of the first-load budget.
- [ ] **R1 / R3 — rollback proof.** The automatic proof compares against the
      failed candidate's local tree and verifies only the primary alias. Both
      are documented in the tabletop; neither is fixed.
