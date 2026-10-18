# Plan — S11 plan system: committed plans, i18n tooling, flake playbook

Status: Implemented in the working tree; patch pending apply
Base: `9d22a7c` (wave5)
Date: 2026-10-18
Plan file: `docs/plans/2026-10-18-s11-plan-system.md`

S11 closes the gap between how this repository actually plans and what a fresh
session can see. Plans currently live in `.hermes/plans/` (gitignored, pruned),
the i18n dictionary tooling lives in session scratch, and the flake playbook
lives only in the agent skill and release receipts. This plan gives each a
committed home: plan directories with a template and index, an executable i18n
tool with `docs/i18n.md`, and a flake/timing section in `AGENTS.md`.

## Scope

**In scope**

- `docs/plans/` with a plan index and a reusable template whose required
  sections are Scope, Dependencies, Checkpoint and Acceptance.
- `review/plans/` receives the untracked review synthesis, its scope appendix,
  and the active S3 lazy-load plan.
- `scripts/i18n-tool.mjs` with DOM-free `check`, payload `stats`, and a strict
  reviewed-JSON `merge`; unit tests in `tests/i18n-tool.test.mjs`.
- `docs/i18n.md` documenting the runtime contract, key/translation workflow,
  locale addition, plurals, RTL, standalone/offline behavior and known gaps.
- A flake, timing-gate and baseline playbook in `AGENTS.md`, promoted from the
  agent skill and release receipts.
- `tasks/todo.md` as the short open-items register.
- Documentation truth fixes needed to make the above coherent: the ADR index
  no longer says plans may live outside version control, ADR-0004 points at
  `docs/i18n.md`, and the README architecture/commands/docs lists name the
  modules and tools that exist.

**Out of scope**

- Implementing S3 lazy loading. The spike is preserved and deferred; this plan
  only commits its plan and measurement path.
- Translating new strings, changing any locale text or re-pinning performance
  budgets. `i18n.js` is untouched.
- Committing raw review inputs (`deepseek*.md`, `GLM_Second_Opinion*.md`) or
  machine-local delegation transcripts. They are inputs to the committed
  synthesis, not plans.
- Retro-migrating every historical `.hermes/plans/` file. Executed plans
  (2026-10-09 through 2026-10-15) already have committed receipts; only active
  or authoritative records are promoted.
- Any runtime, data, deployment or screenshot-baseline change.

## Dependencies

| Dependency | Needs | Status |
| --- | --- | --- |
| `FINAL_plan.md` (untracked) | The 2026-10-16 consolidation text, reproduced verbatim with a provenance note | Met |
| `REFERENCE_SKILLS_REVIEW_PLAN.md` (untracked) | The review scope appendix | Met |
| `.hermes/plans/2026-10-18_s3-i18n-lazy-load.md` | The active S3 plan and its evidence pointers | Met |
| `review/plans/2026-10-18-p3-s1-structural-extraction.md` + patch (untracked) | The P3/S1 plan record and companion diff | Met |
| `tests/i18n.test.mjs` | Existing strict shape tests that the new tool must agree with | Met |
| No new runtime dependency | Tool is Node stdlib only (`fs`, `path`, `zlib`) | Met |

## Checkpoint

- [x] Decide the `FINAL_plan.md` question: commit it under `review/plans/` as
      `2026-10-16-59-skill-review-consolidation.md`, with the raw inputs left
      local. A plan record belongs in the repository; transcripts do not.
- [x] Confirm the i18n tool can be strict without touching `i18n.js`: current
      dictionaries pass, and re-merging their existing values is byte-identical
      for all eleven non-English locales.
- [x] Confirm the flake playbook has a repo-facing home (`AGENTS.md`) rather
      than living only in the profile skill, and keep the skill's operational
      detail out of the repo where it is host-specific.
- [ ] Apply the patch on `main`, run `npm run preflight`, and commit as one
      docs/tooling change. Do not run the browser matrix: no runtime file or
      rendered pixel changes.

Stop if applying the patch conflicts with another wave in `i18n.js`,
`package.json`, `README.md` or `AGENTS.md`; resolve by hand, re-run the tool
tests, and keep the plan records intact.

## Acceptance

- [ ] `npm run i18n:check` exits 0 and prints
      `I18N OK — 12 locales × 676 base keys (+15 ru Few forms)`.
- [ ] `node --test tests/i18n-tool.test.mjs` passes every case, including the
      byte-identical no-op merge for all non-English locales.
- [ ] `node scripts/i18n-tool.mjs merge es <partial>.json` refuses a partial
      dictionary; `--write` is required to modify `i18n.js`.
- [ ] `npm run i18n:stats` prints the first-load table and the i18n share
      without writing files.
- [ ] Every relative Markdown link in the changed docs resolves, and
      `git diff --check` is clean.
- [ ] `npm run preflight` is green after the patch is applied.
- [ ] `git apply --check` of the delivered patch passes on a pristine
      `9d22a7c` worktree.

## Tasks

| # | Task | Files | Verification | Commit |
| --- | --- | --- | --- | --- |
| 1 | Add the plan index, template and this plan | `docs/plans/README.md`, `docs/plans/template.md`, `docs/plans/2026-10-18-s11-plan-system.md` | Link check; section presence | `docs(plans): commit plan system, template and index` |
| 2 | Promote the review record and active S3 plan | `review/plans/2026-10-16-*.md`, `review/plans/2026-10-18-s3-i18n-lazy-load.md` | Provenance headers; links | same commit |
| 3 | Land the i18n tool and tests | `scripts/i18n-tool.mjs`, `tests/i18n-tool.test.mjs`, `package.json` | `node --test tests/i18n-tool.test.mjs`; `npm run i18n:check`; `npm run i18n:stats` | same commit |
| 4 | Document the locale workflow | `docs/i18n.md`, `docs/decisions/0004-runtime-i18n.md`, `docs/decisions/README.md` | Link check; command check | same commit |
| 5 | Promote the flake playbook and plan policy | `AGENTS.md`, `tasks/todo.md` | Read-through; link check | same commit |
| 6 | Update repository map and docs index | `README.md`, `AGENTS.md` | Link check; `git diff --check` | same commit |

One commit is intentional: the plan index, tool, docs and AGENTS playbook are
one contract. Splitting them would land links to files that do not exist yet.

## Verification

```sh
# tool and unit contract
npm run i18n:check
node --test tests/i18n-tool.test.mjs
npm run i18n:stats

# docs-only gates
git diff --check
# relative Markdown links in every changed .md file resolve

# after applying on main
npm run preflight
```

Local only. No runtime, data, UI or deployment change; no `npm run verify`
required. The final report must say "local validation only".

## Risks and rollback

| Risk | Guard | Rollback |
| --- | --- | --- |
| Merge tool corrupts a dictionary | Strict key/placeholder/HTML validation before `--write`; byte-identical no-op test; dry run default | `git checkout -- i18n.js`; no locale text changes in this patch |
| Plan records go stale | Status + status log + `tasks/todo.md`; index marks status | Update the record; do not delete it |
| Duplicate plan copies drift | `docs/plans/README.md` names authoritative locations; `.hermes/plans/` is scratch only | Remove the scratch copy, keep the committed one |
| README/AGENTS claims exceed reality | Every named command exists and was run; every linked path exists in the patch | Revert the doc hunk |

## Status log

| Date | Update |
| --- | --- |
| 2026-10-18 | Plan written; checkpoint decisions recorded; tool and docs implemented in an isolated worktree. |
| 2026-10-18 | Tool tests green (12/12), no-op merge byte-identical for all non-English locales, patch exported; apply + preflight pending. |
