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

- [ ] **Push the backup.** `main` is 10 commits ahead of `origin/main` and the
  `release-2026-10-22-partials` tag is local: the `gh auth git-credential`
  helper cannot prompt for the keyring in a non-interactive shell. Re-auth with
  `gh auth login` in a terminal, then `git push origin main --tags`.
- [x] **S9 remainder.** `git gc --prune=now` run after the push.
- [x] **S7.** All 328 rows carry an evidence link (935 → 951); the sixteen
  link-less rows cite the commit-pinned upstream record.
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
- [x] **S1.** `app-pip.js` (PiP binder) and `app-detail.js` (note builder) are
  out; `app.js` is 1,754 lines. `bind()` remains the event-wiring hub.
- [ ] **Q6 remainder.** Browser CSV vs the English-pinned pack diverges by
  locale; documented, not reconciled.

## Waiting on a decision

- [x] **S3 — per-locale i18n lazy-load.** Shipped: English inline, eleven
      chunks on demand, first-load 284,676 → 116,633 gzip.
      [ADR-0010](../docs/decisions/0010-i18n-lazy-load.md) supersedes ADR-0008.
- [ ] **R1 / R3 — rollback proof.** The automatic proof compares against the
      failed candidate's local tree and verifies only the primary alias. Both
      are documented in the tabletop; neither is fixed.
