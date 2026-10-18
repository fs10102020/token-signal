# Open work

Updated 2026-10-18. Full backlog and evidence:
[59-skill review consolidation](../review/plans/2026-10-16-59-skill-review-consolidation.md).
Plans: [`docs/plans/`](../docs/plans/README.md). Keep this file short; move detail
into a plan.

## In flight

- [ ] **S11 — plan system.** Working-tree patch: committed plan directories and
      index, `docs/plans/template.md`, `docs/i18n.md` + `scripts/i18n-tool.mjs`,
      and the flake playbook in `AGENTS.md`. Apply the patch, run
      `npm run preflight`, then commit.

## Waiting on a decision

- [ ] **Inter.** Ship a self-hosted subset or drop the family. No decision is
      recorded; the current stack falls back to system fonts.
- [ ] **S3 — per-locale i18n lazy-load.** Spike complete; the split is
      deferred. Needs an explicit go/no-go before implementation; the plan is
      committed at
      [review/plans/2026-10-18-s3-i18n-lazy-load.md](../review/plans/2026-10-18-s3-i18n-lazy-load.md).
- [ ] **S12 — delegation/skill hygiene.** Refresh the opencode skill rows, fix
      the stale scope appendix references, and resolve the repo skill copy
      shadowing problem. Needs an owner for the skill update.

## Next

- [ ] **P3/S1, S12, S13 and other wave outputs.** Their plan files and patches
      are untracked in the main checkout; commit each with its owning wave.
- [ ] **S14 — small cleanups.** Dead CSS/i18n keys, symbol dedups and copy
      polish; split into scoped commits, not one sweep.
- [ ] Re-check `README.md` Pending work after any i18n, font or formatting pass.
