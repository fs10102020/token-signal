# Plans

Plans are repository artifacts. A plan that exists only on one machine is not
available to the next session, cannot be reviewed with the code, and disappears
when its scratch directory is pruned. Write the plan where the work lives.

## Where a plan goes

| Location | Use for | Examples |
| --- | --- | --- |
| `docs/plans/` | Product, feature and architecture plans that outlive one change; plans that define behavior or a contract | A new view, an import format, a localization model |
| `review/plans/` | Review-driven implementation plans, audits, spikes and their evidence; plans tied to a dated review or release wave | A skill-review wave, a lazy-load spike, a structural extraction |
| `tasks/todo.md` | The short open-items register: what is in flight, what is waiting on a decision, what is next. Not a plan. | Current focus and owner decisions |
| `.hermes/plans/` | Disposable scratch only. Gitignored and pruned; never the only copy of a plan. | Rough drafts before promotion |

Promote a plan out of `.hermes/plans/` **before implementation starts**, not
after it ships. When a plan is superseded, leave it in place and mark its status;
do not delete the history.

## Naming and status

- File name: `YYYY-MM-DD-slug.md` (for example
  `2026-10-18-s3-i18n-lazy-load.md`). Companion patches and data files share the
  stem.
- Open every plan with `Status:`, `Base:` (the commit or revision the plan was
  written against), and `Owner:` when a person owns the decision.
- Statuses: `Draft` → `Approved` → `In progress` → `Done` / `Superseded` /
  `Abandoned`. Add the date on the transition.
- A plan is a working document: update the status log as tasks land. Do not
  rewrite completed sections to make the plan look prescient.

## Required sections

Start from [`template.md`](template.md). The four load-bearing sections are:

1. **Scope** — what is in and, explicitly, what is out. A plan without an
   out-of-scope list invites scope creep and silent contract changes.
2. **Dependencies** — commits, decisions, data, credentials or other plans that
   must exist first, each with a status.
3. **Checkpoint** — the go/no-go gate before implementation. What must be
   answered or measured, who decides, and what stops the work. A checkpoint is
   not a task list item: it is the point where the plan can still be rejected.
4. **Acceptance** — observable, checkable criteria. Name the command and the
   expected result where possible. "Works" is not acceptance.

Then the execution sections: tasks (one verifiable slice each), verification
commands, risks/rollback, and the status log.

## Plan index

| Plan | Status | Base | Record |
| --- | --- | --- | --- |
| [S11 plan system](2026-10-18-s11-plan-system.md) | Implemented in the working tree; patch pending apply | `9d22a7c` | Committed plan dirs, template, i18n tooling and flake playbook |
| [S3 i18n lazy-load](../../review/plans/2026-10-18-s3-i18n-lazy-load.md) | Approved; spike complete, runtime unchanged | `95dd9fd` | Per-locale split plan; the decision is deferred |
| [59-skill review consolidation](../../review/plans/2026-10-16-59-skill-review-consolidation.md) | Final backlog record; waves 1–5 landed | `1326cef` | Canonical P0–P3 backlog and decision record |
| [59-skill review scope](../../review/plans/2026-10-16-59-skill-review-scope.md) | Reference appendix | `1326cef` | Skill inventory and review lens; not an executable plan |
| [Light theme revision](../../review/plans/light-theme-2026-09-28.md) | Shipped history | pre-`1326cef` | Palette decision evidence |

## What was promoted, and what was left local

On 2026-10-18 the untracked review synthesis `FINAL_plan.md` was committed as
[`review/plans/2026-10-16-59-skill-review-consolidation.md`](../../review/plans/2026-10-16-59-skill-review-consolidation.md),
and the untracked `REFERENCE_SKILLS_REVIEW_PLAN.md` as its scope appendix. They
are plan records, so they belong in the repository. The raw second-opinion
inputs (`deepseek*.md`, `GLM_Second_Opinion*.md`) remain local working notes:
they are inputs to the record, not plans, and the consolidation cites their
conclusions.

Older `.hermes/plans/` files from 2026-10-09 through 2026-10-15 are executed
history whose receipts are already committed. They are not retro-migrated; the
active S3 plan was promoted because the i18n documentation points at it. The
P3/S1, S12 and S13 plan files and patches still untracked in the main checkout
belong to their own waves; promote each when that wave lands.

## Tasks register

[`tasks/todo.md`](../../tasks/todo.md) answers "what is open right now" in a few
lines. It links back to the full plan for context and is updated when an item
starts or closes. Do not duplicate a plan's task table there.
