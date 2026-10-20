# Plan — P3/S1 staged extraction (structural, no behavior change)

Status: **slice 1 rebased onto wave5 and re-proven; remaining slices planned, not started.**
Base: `9d22a7c` (wave5, Q6 committed). The slice was originally cut at `95dd9fd`;
wave5 changed only the `providers.js` import line (`importProviders` → `parseProviders`)
and the standalone builder counts, both preserved by the rebase.
Worktree: `/home/frontstreet/.hermes/cache/scratch/p3-s1-rebase`.
No commit was made. The companion patch is `review/plans/2026-10-18-p3-s1-morph-frames.patch`
(main repo) or `p3-s1.patch` at this worktree's root; both are the rebased patch and
`git apply --check` passes against a pristine `9d22a7c`.

## Why this shape

S1 is four unrelated monoliths, so it is staged by *mechanical* risk, not by
feature. Every slice must be provable without reading pixels: move code that is
already pure, pin its output against the pre-extraction implementation, then
keep the DOM-bound remainder in place until its slice. A slice that cannot be
differentially tested does not get a "cleanup while here" pass.

Global invariants:

- `app-core.js` stays DOM-free. No `document`, `window`, `localStorage`, RAF or
  `getComputedStyle` in extracted code; pass those in or keep the caller in
  `app.js`.
- Every extraction has a frozen pre-extraction reference in the test (or a
  golden digest generated before the move) covering boundary and branch cases.
- No user-visible string, markup, class, ARIA attribute, event ordering or
  animation duration may change. HTML slices use a pre/post golden digest.
- `scripts/build-standalone.py` `EXPORTS_EXPECTED` is part of every app-core
  slice; the standalone test is a hard gate because it strips the exports.
- One slice per commit when the parent commits. A failed gate reverts the
  slice; never weaken a check.

## Slice 1 — `morphFrames` (DONE)

Moved the dock/undock clip-keyframe solver out of `bindFloatingStats` into
`app-core.js` as `morphFrames(side,fullW,pad,destW,r,x0,x1,viewW,dir,tabGutter)`.
The easing IIFE and `smooth()` moved with it; the dock tab gutter is now an
explicit argument (caller passes the existing `TAB_GUTTER=6`).

Evidence (rebased base `9d22a7c`):

- `tests/app-core.test.mjs`: 12-case differential against the verbatim inline
  implementation at `95dd9fd` (block byte-identical at `9d22a7c`), SHA-256 digest
  of the 252-frame corpus, exact gutter/pad pins, and a structural guard against
  the inline copy growing back.
- Unit: 227/227 pass (full `npm test`); `tests/app-core.test.mjs` 14/14.
  Coverage: 99.80% lines / 89.41% branches (`app-core.js` 100% lines).
- `npm run preflight`: PREFLIGHT OK (syntax, unit coverage, data/integrity,
  whitespace, deploy allowlist).
- Standalone build test passes (export count 12 → 13; Q6's `model.js` 55 and
  `providers.js` import 1 unchanged).
- `scripts/check-float-card.mjs`: 31/31 checks pass, including dock, undock,
  reload restore, reduced motion, tuck seeding, keyboard and mobile parity.

## Slice 2 — floating-card geometry/velocity helpers (S)

Extract from `bindFloatingStats` into `app-core.js`, leaving DOM writes behind:

| helper | current source | contract |
| --- | --- | --- |
| `rubberBand(distance, dimension)` | inline `rubber` | resistance outside bounds |
| `clampToBounds(pos, bounds)` | inline `clamp` | min/max both axes |
| `dockSideForPose({x,w,startX}, viewW, overlap=24)` | `dockSideFor` | `'left' \| 'right' \| null`; both-side tie-break by card centre |
| `morphDurationFor(x0,x1,morphMs=320)` | inside `setDocked` | `max(180, min(MORPH_MS, round(MORPH_MS*abs(x1-x0)/576)))` |
| `flingVelocityFor(samples, now, maxSpeed=6000)` | `fling` | last ≤100 ms; `<2` samples or stale → 0; speed clamp |
| `tuckGeometryFor(...)` | live branch in `applyPointer` | clip inset sides + opacity/blur progress; no DOM writes |

Tests: differential vs frozen inline copies; boundaries at 24 px overlap,
4 px move threshold, 100 ms velocity window, 576 px duration span, left/right
tie, zero-size card. Update export count. Browser gate: `check-float-card`
(31 checks) must stay green with identical warning/failure text.

Do not extract `dockPos` yet: it reads `viewport()`, `limits()` and `card.y`,
so it belongs to the controller slice.

## Slice 3 — card storage codec (S)

Extract the localStorage snapshot into pure `app-core.js` functions:

- `decodeStatsCard(raw)` — parse, finite `x`/`y`, optional `docked` only
  `'left'|'right'`, restore only finite `{x,y}`, otherwise `null`.
- `encodeStatsCard({x,y,docked,restore})` — rounds exactly as `save()` does.

Tests: malformed JSON, `null`, missing/NaN/Infinity coordinates, unknown dock
side, restore partials, round-trip equality with the current `JSON.stringify`
shape. Keep the `try/catch` in `app.js`; storage access stays out of app-core.
Gate: `check-float-card` reload scenarios.

## Slice 4 — `stats-card.js` controller (M–L)

Move the remainder of `bindFloatingStats` (targeting, morph orchestration,
pointer handlers, media/resize/visibility observers, activation/deactivation)
into `stats-card.js` behind one exported initializer, e.g.
`initFloatingStatsCard({document,window,storage,matchMedia,requestAnimationFrame,now})`.
`app.js` keeps `bindFloatingStats()` as a one-line wrapper, so `bind()` is
unchanged.

Rules:

- No framework, no state library; the object literal stays the state holder.
- `finishMorph`, `setDocked`, `applyPointer`, `onDown/onMove/onUp` keep their
  order and side effects. This is a code move plus dependency injection, not a
  rewrite.
- CSS and `index.html` are untouched.
- Gate: full browser `check-float-card` (all 31 checks), `check-motion-performance`,
  mobile/portrait scenarios, and no new module on the original failed path.
  This is the riskiest structural slice; do it only after slices 2–3 have
  reduced the untestable core.

## Slice 5 — `detailNotes` rule table (M)

Move the 27-branch `detailNotes(p)` into `app-core.js` as
`detailNotesFor(p, ctx)`. Dependency injection: `ctx = {t, audit, workloadBasis,
isFutureActive, scenarioLocal, usdLabel}`. Keep the rule order exactly as
written; it is observable (e.g. `metered` and `offer.notes` return early and
suppress later vendor notes).

Tests:

- Replay all `data/points.json` rows through `normalize(data, meta)` and compare
  `detailNotesFor` against a frozen copy of the old function for `en`, `de` and
  `ar` (order + strings).
- Explicit cases for each early-return branch: metered, offer notes, unmetered
  promo, futureByName/future, OpenAI model splits, GLM audit, scenario
  offpeak/peak.
- No markup change: `showDetail` still maps notes to `<p>` exactly as now.

Do not move `showDetail` yet; this slice only replaces its one call.

## Slice 6 — detail modal template builders (L)

Split `showDetail`'s 3,683-character template literal into pure string builders
in `app-core.js` (or a DOM-free `templates.js`), each taking an injected view
context `{t, esc, icon, money, precise, tokens, ...}`:

1. `detailBadgesHTML(p, ctx)`
2. `detailStatsHTML(p, ctx)`
3. `detailBenchmarkHTML(p, ctx)`
4. `detailNotesHTML(p, notes, ctx)`
5. `detailEvidenceHTML(cid, ctx)`
6. `detailAlsoAtHTML(same, ctx)`
7. `detailActionsHTML(p, cid, ctx)`

Acceptance is a golden digest of the complete `modal(...)` HTML for all 328
rows across representative states (subscription/metered/unmetered, alias match,
estimated, frontier, chosen/watch) plus one RTL locale. The digest must be
generated from `95dd9fd` before the split. Preserve the order of
`esc`/`t`/`icon` calls: escaping inside attributes, `aria-label`, `href`, and
`data-*` is part of the contract. Gate: `check-a11y`, `check-compact`,
`check-redesign`, and the detail-modal path in `check-browser`.

## Slice 7 — `bind()` registration groups (M)

Pure in-file split of the 265-line, 45-handler chain into named registration
functions with no new module:

- `bindFiltersAndSort()` — filter form, sort select, header click/keydown.
- `bindChartControls()` — colors, labels, expand, chart tabs.
- `bindPagerAndBars()` — prev/next, bars more/less/collapse.
- `bindModalForms()` — budget, provider, save-view, import/export change.
- `bindModalChrome()` — close, backdrop, cancel, tab trap.
- `bindGlobalActions()` — share/refresh/export/reset, document click
  delegation, keyboard shortcuts, popstate.

Registration order must stay identical; delegated `document` click listeners
are order-sensitive. No handler body edits. Gate: `check-redesign`,
`check-views`, `check-ranking`, `check-a11y`, `check-float-card`, plus a manual
keyboard pass. This is last because it has the largest browser-only surface and
the least unit-test leverage.

## Suggested order and checkpoints

| order | slice | risk | gate |
| --- | --- | --- | --- |
| 1 | `morphFrames` | S | DONE — unit + float-card 31/31 |
| 2 | geometry/velocity | S | unit + float-card 31/31 |
| 3 | storage codec | S | unit + float-card reload |
| 4 | `stats-card.js` controller | M–L | float-card + motion |
| 5 | `detailNotes` rules | M | 328-row golden × 3 locales |
| 6 | detail modal builders | L | HTML digest + a11y/compact |
| 7 | `bind()` groups | M | full browser sweep |

Checkpoint after each slice: `node --test tests/*.test.mjs`,
`npm run test:coverage`, standalone build test, the relevant browser suite,
and `git diff --check`. Stop and re-plan if a slice needs a behavior change to
pass — that is no longer a structural extraction.

## Non-goals

- No change to `i18n.js`/`model.js` (other slices own those).
- No visual redesign, copy edits, event semantics, or duration retuning.
- No new runtime dependency, framework, or build step.
- No "while here" dedup of unrelated helpers in the same commit.
