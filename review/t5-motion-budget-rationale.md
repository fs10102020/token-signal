# T5 — motion budget redesign: median + ceiling

Date: 2026-10-17 · Scope: `scripts/check-motion-performance.mjs`, `scripts/lib/motion-budgets.mjs`, `review/motion-baseline.json` · Gate change only; no application code changed.

## Problem

The motion suite records three samples per mode and asserted the throttled main-thread budget (`taskMs <= 200`) against **every sample**. On a green tree a single contended sample therefore turned the suite red. The same gate also carried three inconsistencies:

| Item | Before | Reality |
| --- | --- | --- |
| `profile.morphBudgetMs` | 300 declared | never read by any assertion |
| Morph duration assertion | `<= 360` literal | shipped maximum is 320 (`MORPH_MS`, `app.js:1707`) |
| `maxLongTaskMs` | recorded (619-630 ms at 4x) | never asserted |

## Evidence

`review/motion-baseline.json` (recorded 2026-10-14) has:

- throttled `taskMs` 184.5 / 174.5 / 204 ms, median 184.5;
- normal `taskMs` 134.2-153.6 ms;
- `maxLongTaskMs` 151-182 ms normal and 619-630 ms throttled;
- settle wall 378-403 ms; p95 frame 16.7-16.8 ms; every morph duration 320 ms.

Six later throttled runs are recorded in `review/release-2026-10-16-ranking-options-measure/baseline-refresh/evidence.txt` §6 and give 18 samples: 159.3-211.3 ms, median 183.3 ms, worst run median 197 ms, 3/18 samples above 200 ms. Under the old per-sample rule, 3 of those 6 runs would have failed on one marginal sample (207.6, 211.3, 203.6 ms); the plan measured roughly 25% of full runs tripping the same way. The 200 ms line is not a bad threshold — applying it to every sample is.

A pooled p90 is not used here: p90 of those 18 samples is 207.6 ms, so any per-sample percentile below the tail would still red on host noise.

## Decision

Timing metrics use two layers: a **median** across the three samples (robust regression signal) and an absolute **per-sample ceiling** (pathological stall signal). Deterministic animation durations use one exact limit.

| Budget | Value | Rationale |
| --- | --- | --- |
| `settleBudgetMs` | 600 per sample | Recorded 378-403 ms; unchanged. 49% headroom over the worst sample, and still under a second. |
| `frameBudgetMs` | 50 per sample | 60 Hz is 16.7 ms; recorded p95 is 16.7-16.8 ms. 50 ms allows three dropped frames. Unchanged. |
| `morphBudgetMs` | 320 per animation | `MORPH_MS` is 320 and the span-scaled duration bottoms out at 180 ms. 320 is the shipped maximum; the old 300 declaration and 360 assertion are both replaced. |
| `taskMedianBudgetMs` | 200 (throttled, median of 3) | Keeps the original declared threshold. Pooled median is 183.3 ms and the worst run median is 197 ms, so a run now needs two of three samples over 200 ms to fail. |
| `taskCeilingBudgetMs` | 300 (throttled, every sample) | 42% above the worst observed sample (211.3 ms). One 4x throttling spike is tolerated; a 300 ms+ main-thread stall still fails immediately. |
| `longTaskMedianBudgetMs` | 250 normal / 750 throttled | Recorded medians are 153 / 628 ms. The metric is load-dominated and noisy, so the limits sit 63% / 19% above them: loose enough not to become a new flake, tight enough to catch a broad regression. |
| `longTaskCeilingBudgetMs` | 300 normal / 800 throttled | Recorded maxima are 151-182 / 619-630 ms; limits sit 65% / 27% above the worst recorded sample. The 600 ms 4x task is expected initial-render work and is now asserted rather than merely recorded. |

`maxLongTaskMs` is asserted per mode because the observer is installed before navigation: it spans load through the dock. The ceiling is therefore a session-level main-thread bound, not an interaction-only measurement. That is the metric the baseline already recorded; the redesign makes it enforceable instead of changing what is measured.

The justified values live in `scripts/lib/motion-budgets.mjs` (`MOTION_BUDGETS`, `MOTION_BUDGET_JUSTIFICATION`) and are copied into `review/motion-baseline.json` on every init/update run, so the gate carries its own rationale.

## What changed in strictness

- Morph duration is **tighter** (360 → 320) and now matches the only value the application can produce.
- `maxLongTaskMs` is asserted for the first time (was record-only).
- A single throttled sample in 201-299 ms is now tolerated — deliberately. That sample was the false-red source. Two of three over 200 ms still fail the median; any single sample over 300 ms still fails the ceiling.
- Settle and p95 frame remain per-sample; they were stable across all recorded runs and are not the flake source.
- Structural morph assertions (transform, clip-path, blur+fade, no width/height) are unchanged.

## Baseline provenance

The 2026-10-14 samples and medians in `review/motion-baseline.json` are **unchanged**; only the budget block was re-pinned, marked by `budgetsUpdatedAt`. The browser suite was not re-run: it is load-sensitive and this change does not alter measurement, only the thresholds applied to it. A unit test reads the committed baseline and proves every recorded sample satisfies the budgets it declares.

## Verification

- `node --test tests/motion-budgets.test.mjs` — 14/14 pass, including the exact T5 case (one 211.3 ms sample passes), a two-of-three median regression, a 301 ms ceiling breach, a broad long-task median regression, and the committed-baseline contract.
- `npm test` — 140/140 unit tests pass.
- `node --check` on the suite, policy module and test; `git diff --check` clean.
- Full browser verification not run (host contention; gate-only change, no application code touched).
