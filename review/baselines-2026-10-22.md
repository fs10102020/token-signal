# Screenshot baseline refresh — 2026-10-22

Baselines were re-pinned deliberately, in two separated steps, so the browser
delta could be told apart from the intended UI changes.

## Why

`check-screenshots` failed 5 of 6 baselines on the release tree. Two independent
causes:

1. **Browser rasterizer delta.** The host Chromium moved 154 → 155 on
   2026-10-21. The baselines were pinned under 153/154, so even the previously
   released tree no longer matched its own baseline.
2. **Intended UI changes** from waves 4–9: the toolbar restyle (U3), the fee-chip
   treatment (U1), the evidence fold gaining a vendor link (S7), the control
   boundary retune and the non-color grade marker (U5).

## Method

1. Copied the old baselines to scratch.
2. Captured the **old tree** (`bf8a6e5`, the commit before this wave) with the
   current Chromium and re-pinned in a throwaway worktree.
3. Captured the **new tree** with the same browser and re-pinned the real
   baselines.
4. Diffed old-vs-new captures in both directions with the suite's own decoder
   (channel delta > 8 counts as a strong change).

## Results

### A. Old code on the new Chromium vs the old baselines — browser delta only

| Scenario | Strong px | Share | Bounding box |
|---|---|---|---|
| compare-dark-1440 | 506 | 0.04% | 1104,4 → 1204,20 |
| detail-dark-1440 | 16,073 | 1.12% | 331,16 → 1352,488 |
| ranking-dark-1440 | 65,737 | 4.57% | 79,16 → 1367,999 |
| ranking-dark-390 | 13,763 | 4.18% | 15,46 → 359,89 |
| ranking-light-1440 | 65,318 | 4.54% | 79,16 → 1367,999 |
| views-dark-1440 | 26,258 | 1.82% | 956,23 → 1353,496 |

### B. New code vs old code, same browser — this wave's changes only

| Scenario | Strong px | Share | Bounding box |
|---|---|---|---|
| compare-dark-1440 | 172 | 0.01% | 1072,85 → 1111,124 |
| detail-dark-1440 | 973 | 0.07% | 433,85 → 1134,997 |
| ranking-dark-1440 | 19,838 | 1.38% | 68,16 → 1367,999 |
| ranking-dark-390 | 2,270 | 0.69% | 58,46 → 359,194 |
| ranking-light-1440 | 20,055 | 1.39% | 68,16 → 1367,999 |
| views-dark-1440 | 4,162 | 0.29% | 314,320 → 1142,999 |

The wave's own changes are the small deltas: the toolbar (compare/detail top
strip), the control boundaries on inputs, selects, buttons, chips and fee bands
(distributed, hence the full-width boxes), and the grade dots in the ranking
rows. The 4.5% ranking churn is the browser, not the code — the same old tree
produces it.

## Stability

Three consecutive unmodified runs after the refresh all report
`matches baseline ({"changed":0,"strong":0})` for every scenario. Captures are
byte-identical to the new baselines in five of six files; `ranking-dark-1440`
varies by 14 pixels in a 4×101 column at the caret position between two of the
runs (a focused input's blinking caret), which the suite's tolerance absorbs and
which the third run did not reproduce.

## Conclusion

The refresh is confined to the intended surfaces plus a known browser-version
delta. No unrelated pixel churn was folded in.
