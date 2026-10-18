# Plan — <title>

Status: Draft · Base: `<commit>` · Owner: <person or "unassigned">
Date: YYYY-MM-DD · Plan file: `docs/plans/YYYY-MM-DD-slug.md`

One paragraph: the outcome, stated as a change in observable behavior or in the
repository's contracts. Say why the work is needed now and what happens if it is
not done. Do not narrate the investigation that produced the plan.

## Scope

**In scope**

- <behavior, file or contract this plan changes>
- <behavior, file or contract this plan changes>

**Out of scope**

- <the adjacent thing a reader will assume is included; say why it is not>
- <a known limitation this plan deliberately leaves in place>

## Dependencies

| Dependency | Needs | Status |
| --- | --- | --- |
| <commit, decision, dataset, credential or plan> | <what must exist before task 1> | Met / Open / Blocked |

If a dependency is open, name the owner and the trigger that closes it. A plan
that depends on an undecided question is a draft, not an approved plan.

## Checkpoint

The go/no-go gate before implementation. Delete none of these; answer them.

- [ ] <question that changes the plan's shape, or measurement that must pass>
- [ ] <decision owner and date, if a person must sign off>
- [ ] <what stops the work: a failed measurement, an unanswered contract question,
      a baseline that cannot be refreshed>

Proceed only when every box is checked. Record the answer and date in the status
log. If the checkpoint fails, update the plan; do not start coding around it.

## Acceptance

Observable criteria, each with a check. Replace the examples.

- [ ] <user-visible or contract behavior> — verified by `<command>` (expected:
      `<result>`).
- [ ] <no-regression condition> — `<suite or test>` stays green.
- [ ] <docs/registration condition> — the new file is listed in `<allowlist /
      service worker / preflight / docs index>`.
- [ ] `git diff --check` and every changed Markdown link resolve.

## Tasks

One row per verifiable slice. A task that cannot be verified alone is not a task.
Put the exact files in the row so parallel owners do not collide.

| # | Task | Files | Verification | Commit |
| --- | --- | --- | --- | --- |
| 1 | <imperative change> | `<path>` | `<command>` | `<message>` |
| 2 | <imperative change> | `<path>` | `<command>` | `<message>` |

Rules:

- Tests travel with the slice that needs them. For a defect, the test fails
  before the fix for the stated reason; say which assertion proves it.
- New runtime files touch every registration point (deploy allowlist, service
  worker, standalone build, tests, preflight, performance list). List them.
- A task that intentionally changes rendered pixels includes the screenshot
  baseline refresh and its localization proof as its own task.

## Verification

```sh
# fast gate
npm run preflight

# the targeted gate for this change
<command>

# full gate when the change touches runtime, data or UI
npm run verify
```

State local versus production verification explicitly in the final report.
Documentation-only plans use link checks and `git diff --check` instead of a
browser run.

## Risks and rollback

| Risk | Guard | Rollback |
| --- | --- | --- |
| <what could break> | <test, probe or review that catches it> | <revert commit / restore file> |

## Status log

| Date | Update |
| --- | --- |
| YYYY-MM-DD | Plan written; checkpoint pending. |
