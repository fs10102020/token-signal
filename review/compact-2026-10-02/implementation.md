# Compact UI - October 2, 2026

Status at initial checkpoint: implemented and verified locally, not yet published. Previous work is preserved. The compact pass and subsequent preset-bar follow-up were later published as `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`; see [the release report](../release-2026-10-02-compact/release-report.md). No commit was created. This report retains its original local verification evidence.

This records the initial density pass. The subsequent [preset-placement follow-up](../topbar-presets-2026-10-02/implementation.md) moves quick views into the same top bar and contains the latest local source/standalone evidence.

## Changes

| Area | Implemented behavior |
| --- | --- |
| Explorer | A 20px left-aligned title and equal-width actions share one row where space permits. The content frame and presets retain viewport centering with filters visible or hidden. |
| Panel headers | Left-aligned titles and right-aligned controls, matching Value ranking. Chart controls and allowance modes moved into their headers. Headers wrap safely when their contents no longer fit. |
| Chart controls | Expansion uses the existing inline icon system, with distinct expand/compact icons, a tooltip, dynamic accessible name and preserved pressed state. Colors and Labels remain labeled native selects. |
| Allowances | A segmented two-mode control sits beside the title. Rows have a natural 12px gap; the panel no longer stretches to the chart height. Five-at-a-time expansion, collapse and focus behavior remain intact. |
| Density | Explorer padding is 16px; header-to-presets and presets-to-content gaps are 12px. Layout/panel gaps are 16px. Panel headers use 8px vertical padding. Ranking cells use 10px vertical padding; mobile rows use 12px. The desktop footer uses 8px vertical padding. |
| Selection panel | Reserved height reduced from 120px to 96px on desktop and 176px to 152px on phones, with reduced padding and unchanged stationary selection behavior. |
| Floating overview | Grip doubles from 56px to 112px. A full-width 44px control strip follows the card's corners. The border encloses the card; keyboard focus outlines the entire card rather than just the handle. Accent color follows all five palettes in both themes. Statistics remain click-through. |
| Footer | Removed the two crossed-out Explorer/Value landscape links. Retained Methodology, appearance, sources, coverage and all catalogue downloads. Section anchors still work; obsolete active-link synchronization was removed. |

Pricing, benchmark mappings, model calculations, chart geometry logic and all bundled artwork are unchanged. Only `app.js`, `index.html` and `styles.css` differ among public files from the previous verified release. The other 27 public-file hashes match its final manifest.

## Verification

- 41 Node tests, syntax checks and `git diff --check` pass.
- 114 browser checks across nine serial suites pass: general 27, chart 18, connections nine, final interactions nine, floating card ten, redesign 12, polish 15, data-refresh nine and compact five.
- 72 responsive renders cover nine widths, both themes, compact/expanded charts and selected/empty states.
- 72 ranking width/text/sort combinations and 28 allowance states retain values and nonoverlapping controls.
- The compact regression covers 36 width/theme/text cases, including 320px and doubled rendered header fonts. Whole-card focus color passes all ten accent/theme combinations.
- Representative phone, tablet, desktop and focused-card images were inspected. Full-page captures can place fixed overlays in the capture's viewport position; the dedicated card image includes its outer focus ring.
- General/chart suites verify the rebuilt standalone, including controls, chart selection, errors, announcements and mobile allowance values.
- Contrast, text spacing, RTL, reduced motion, touch, keyboard focus, sticky dialogs, failed refresh rollback and pointer-capture interruption retain coverage.
- Twenty resize/expand/select/clear cycles retain identical node, document and listener counts and zero pending frames. No recurring idle animation is introduced.

The pre-change compact regression recorded failures for stacked desktop headers, stretched allowance rows, handle-only focus/short grip and redundant footer links. The final regression passes all five checks. Its first enlarged-text run also exposed a cramped ranking title and Refresh label; these were corrected without reducing target sizes.

An initial cleanup run measured six additional browser-retained nodes, while connected page nodes and listeners stayed unchanged. A separate unguarded/guarded icon-write probe showed a one-time first-cycle increase that remained flat through cycles 10 and 20; guarding the icon attribute did not change it. The suite now warms one cycle before the baseline, retains its original maximum growth allowance, and additionally requires exact connected-node equality. Final counts are 2,333 retained nodes, 1,263 connected nodes, 69 listeners and seven documents before and after.

## Evidence

Raw accepted results and images: `/var/tmp/token-signal-compact-qa/`.

- `compact/results.json`, `compact/floating-focused.png`, `compact/1440-dark.png`, `compact/320-dark.png`.
- `redesign/results.json`, `redesign/cleanup.json`, the 72 labeled renders and ranking/allowance geometry files.
- `browser/results.json`, `float-card/results.json`, `polish/results.json` and their screenshots.
- `debug/icon-nodes.json` records the bounded first-cycle diagnostic, not accepted application QA.
- `file-audit.json` identifies the three changed public files, 27 unchanged public files and rebuilt standalone hashes.
- `/var/tmp/token-signal-compact-before/results.json` contains the pre-change regression failures; the responsive case initially encountered a harness error because controls had not yet moved into the headers. That error is not presented as application-defect proof.

`verification.json` records the accepted suite exit codes and coverage. No browser workload ran concurrently with another.

## Limits

Chromium only. Touch, text enlargement and reduced-motion settings are emulated; native browser zoom, spoken screen-reader output, other browser engines, physical devices and field Core Web Vitals are not verified. The 24-run chart timing diagnostic was not repeated: chart logic and data are unchanged, and this pass makes no new field-performance claim. These local results do not establish production correctness. Publish only after authorization, then verify the deployed files and runtime separately.
