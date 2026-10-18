# ADR-0001: Restyle the measure switch in place; keep view measures out of Filters

## Status

Accepted

## Date

2026-10-15 (decided and implemented); backfilled 2026-10-17

## Context

The ranking/allowance review of 2026-10-15 considered two ways to clean up the
Token allowance measure switch (Per $1 / Allowance): move it into the Filters
drawer, or restyle it where it sits.

The switch's `bars` state is a view measure, not a filter. It changes how the
allowance bars are drawn, not which rows are selected; it produces no
active-filter chip and is grouped with `chartColors`, `labels` and `expanded`
in the saved-view preset. Every other view measure in the explorer already
lives in-panel beside what it affects (`index.html` Colors/Labels controls and
the ranking sort/view menu), while filters live in `#filters`.

Relocation also has a measurable cost: `#filters` sits behind the Filters
toggle at 1100px and below, so phones and tablets would need an extra tap and
a scroll into the middle of the filter form, and the measure can disappear
when the desktop sidebar is collapsed.

The control itself was visually out of family: `.chart-tabs` was a bordered
container holding a bordered active button, while fee bands are unboxed
segment chips with a tinted selected state.

## Decision

Restyle the measure switch in place, keeping its state and DOM location
unchanged. The container is unboxed; the two buttons use the fee-chip segment
language (`--radius-xs`, tinted selected state) with short labels at every
width (`Per $1` / `Allowance`). The old `.short`/`.long` viewport label swap is
removed.

The change landed as commit `ce62fa1` (2026-10-15) and shipped in the
`ranking-options-measure` release on 2026-10-16
(`dpl_2iZ4EZRZM5dqGsZRi3XNvZv1BoGU`). `scripts/check-polish.mjs` now asserts
that the container has no top border and that both short labels render at
1440px, so a regression fails the suite rather than passing on markup alone.

## Alternatives Considered

### Relocate the switch into the Filters drawer

Wiring would work, but it was rejected for this change. A future relocation is
still viable if it carries four fixes:

- Register `bars` in the `RESET_SECTIONS` allowlist (or drop the section-reset
  button), because an unregistered section silently no-ops.
- Migrate all five structural suites and the clicker suites that address
  `.chart-tabs`; stale selectors fail as `TypeError` on null rather than as a
  readable assertion.
- Delete the tab CSS as a set while leaving the adjacent header rules alone.
- Accept the extra tap, the mid-form scroll at every width up to 1100px, and
  the possibility that the measure is hidden when the sidebar is collapsed.

### Leave the boxed control and the viewport label swap

Rejected. It kept a nested "box inside a box" active state and a short/long
copy swap that no longer matched the fee-chip language. The English source
changed from `Tokens / $1` to `Per $1`, with translated equivalents in every
locale; the release receipt records the restyle and the pixel region it
changed.

## Consequences

- The measure stays next to the bars it changes, with no extra tap at any
  width, and the explorer has one fewer control dialect.
- The visible label change is now part of the translated surface; all twelve
  dictionaries carry the equivalent `allowance.tab.tokens` /
  `allowance.tab.allowance` entries.
- `.chart-tabs` remains a structural selector for several suites. A future
  relocation must move those tests with the control and must not weaken their
  geometry assertions.
- The 2026-10-16 toolbar decision follows the same principle: restyle the
  existing toolbar in place for the fee-chip visual language, keep the
  documented 40px/44px control floors (look, not size), and give it its own
  wave. That restyle is not implemented at this revision.
