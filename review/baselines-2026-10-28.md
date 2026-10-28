# Baseline refresh — 2026-10-28 (pricing adoption + AA v5.0)

Two baseline families moved with this wave: the six screenshot captures and the
perf `sizes`/rationale record. The motion baseline did not move.

## Screenshots (`review/screenshots/`)

Captured on the host Chromium through a probe server (`TEST_URL`), never into the
repo `qa/` tree. Attribution is the two-step comparison the release runbook
requires, and every number below is decoded-pixel difference (not file hashes).

1. **Browser delta — old baseline vs the previous commit on the same browser.**
   `HEAD` (`8728a16`) was checked out in a throwaway worktree with a symlinked
   `node_modules`, served on `:3001`, and captured with `--update-baseline`.

   | capture | changed px | share | bbox |
   |---|---:|---:|---|
   | ranking-dark-1440 | 166 | 0.012% | 396,858–419,1000 |
   | the other five | 0 | 0.000% | – |

   The 166 pixels are anti-aliasing noise inside one icon/rules column (inspected
   at 4× zoom: identical content, no text or colour change). A 0.012% remainder
   that appears only on a re-capture of the same commit is run-to-run rasterizer
   noise, not a browser bump.

2. **Code + data delta — previous commit capture vs this tree on the same browser.**

   | capture | changed px | share | bbox |
   |---|---:|---:|---|
   | ranking-dark-1440 | 5,263 | 0.365% | 305,138–1205,1000 |
   | ranking-light-1440 | 5,175 | 0.359% | 57,16–1368,986 |
   | ranking-dark-390 | 3,732 | 1.134% | 29,221–314,817 |
   | views-dark-1440 | 7,706 | 0.535% | 562,128–1213,506 |
   | compare-dark-1440 | 788 | 0.055% | 296,2–1213,991 |
   | detail-dark-1440 | 405 | 0.028% | 1183,470–1213,498 |

   The diffs are distributed across rows and markers, as a data adoption
   produces: 22 allowances re-sorted rows, nine new rows entered the ranking, and
   the chart's markers moved to their new cost/score positions. A red-pixel
   overlay over the chart area shows the changes landing on marker blobs only —
   axis labels, tick labels and table text are untouched — so this is the
   intended data delta, not a layout regression.

3. **Stability.** Two unmodified compare-mode runs after the refresh reported
   `changed: 0, strong: 0` for all six scenarios.

## Performance (`review/performance-baseline.json`)

The suite's own green run measured `code 118,507 / data 221,239 / locale 17,825 /
worst visit 136,332` gzip bytes. Budgets and medians were **not** re-pinned: the
measured medians (LCP 736 ms, CLS 0.0237, chart 57 ms, ranking 13 ms, DOM 1,590)
sit at or inside the previous pin, so re-recording them on a loaded host would
only weaken the drift detector. What was updated:

- `sizes` to the measured values (data grew 5.6% with the new snapshot and the
  v5.0 score map; code grew 0.35%, inside the 2% drift band).
- The four rationale strings that quote a measurement, in **both**
  `scripts/check-performance.mjs` and the baseline copy, so the record and the
  prose agree.

`npm run verify` in this wave had already passed `check-performance` against the
old pin (code drift 0.35% < 2%, file set unchanged), which is why this is a
documentation re-pin rather than a gate change.
