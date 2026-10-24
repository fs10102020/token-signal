# Open work

Updated 2026-10-24. Full backlog and evidence:
[59-skill review consolidation](../review/plans/2026-10-16-59-skill-review-consolidation.md),
the independent status audit
[review/audit-2026-10-22/PLAN_AUDIT.md](../review/audit-2026-10-22/PLAN_AUDIT.md)
and the adversarial re-derivation in
[review/rea-2026-10-23/reports/](../review/rea-2026-10-23/reports/).
Plans: [`docs/plans/`](../docs/plans/README.md). Keep this file short; move
detail into a plan.

## Goal

`FINAL_plan.md` is fully implemented — 50/50 items, re-derived against the code
and the production capture on 2026-10-24. No plan item is open.

## Closed in the 2026-10-24 audit wave

- **D2** — the profile skill carries `platforms: [linux]`, a current-state entry
  through the last releases and the prune/baseline lessons; the broken repo copy
  is gone, and `references/data-adoption.md` states the closed owner decision
  instead of calling it open.
- **S12** — `AGENTS.md` carries `## Definition of done`; `external_dirs` stays
  disabled, which is correct per the item's own condition.
- **S14** — dead `rowFlag` removed, `execCommand` failure reports
  `toast.copyFailed`, every `color-mix()` use carries an `@supports` fallback
  (asserted by `tests/css-fallbacks.test.mjs`), `showPricing` is reachable, and
  `viewport-fit=cover` is paired with the `env(safe-area-inset-bottom)` uses.
- **Q6** — the CSV scope is a documented contract (`docs/features.md`,
  ADR-0007), not an open reconciliation.
- **U1 remainder** — every fee-band chip carries `aria-describedby="bar-note"`,
  so the band note (including the unbanded >$300 tail) is its accessible
  description; `check-fee-bands` asserts the wiring.
- **Promo re-check** — the 2026-10-31 devin promo line is in README *Pending
  work*; `npm run data:diff` is the follow-up after that date.
- **S9 remainder** — `scripts/release.mjs` refuses a tree whose tracked files
  differ from HEAD unless `--allow-dirty` is passed; untracked plan/evidence
  files only warn. The frozen `candidate.json` records which case applied.
- **Audit findings** — CSP gained `manifest-src 'self'` (the production capture
  showed the manifest blocked under `default-src 'none'`); the performance
  baseline is re-pinned to the 11-file graph and the gate now fails on file-set
  or >2% size drift; the deploy required-list is single-sourced in
  `scripts/lib/deploy-files.mjs`; `check-a11y` no longer skips a zero-width
  control boundary; `csvFor` takes an `asOf`; a JSON-quoted legacy `ts-lang`
  resolves.

## Waiting on a decision

Nothing. R1/R3 stay documented limitations of the rollback proof
(`docs/runbooks/rollback.md`), not deferred plan work: closing them changes the
rollback procedure, not a `FINAL_plan.md` item.
