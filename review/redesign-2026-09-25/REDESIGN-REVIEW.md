# Token Signal redesign review — 2026-09-25

**Status: published and verified on 2026-09-26.** The current production receipt in `DEPLOYMENT.md` identifies the deployed file set and runtime checks. This review covers the centered layout, document footer, and fixed chart selection panel. Pricing, benchmark catalogues, source economics, and reviewed offer terms were not refreshed.

## Result

The old chart followed the pointer with nearby cards and connector lines. The chart now keeps every data point in place: hover highlights one eligible point, click/tap selects one, and a persistent panel below the plot contains details and actions. Overlapping positions report their full option count and open the existing chooser. The panel remains usable when the pointer leaves the plot. The chart still supports one keyboard tab entry, directional navigation, Home/End, Space, Enter, Escape, selection invalidation after filtering, visible API references, and static optional Frontier labels. Legacy `labels=nearby` and `labels=all` links use None without discarding other URL parameters or the hash.

The old top navigation is in a single footer that stays in document flow. Its centered rows contain the brand, navigation, appearance controls, source links, and catalogue downloads, in that order. The explorer, quick views, filter labels, panel titles, and control groups center within their own containers. Data rows, numeric values, checkbox text, and dialog explanations retain readable alignment. At phone widths, ranking cards reflow to fewer columns when text is enlarged; sort labels remain complete. Footer controls remain visible above the measured mobile summary and comparison tray when focused.

## Screenshots

The [before/after comparison](review/redesign-2026-09-25/before-after.png) shows the previous top bar and moving chart cards beside the local fixed-panel layout. The separate previous-release [full screenshot](review/redesign-2026-09-25/before-chart.png) is preserved. Representative final renders are [desktop](review/redesign-2026-09-25/after-desktop.png), [phone](review/redesign-2026-09-25/after-phone.png), [320px phone](review/redesign-2026-09-25/after-narrow-phone.png), [expanded tablet](review/redesign-2026-09-25/after-tablet-expanded.png), [1920px](review/redesign-2026-09-25/after-wide.png), [mobile footer with overlays](review/redesign-2026-09-25/after-mobile-overlays.png), and [320px at 200% text](review/redesign-2026-09-25/after-text-200.png). The full 72-render matrix remains under `/var/tmp/token-signal-audit-20260925/visual/` on this machine. These review files are outside the `.vercelignore` public-file allowlist.

## Performance

The baseline is the immutable 2026-09-24 deployment `dpl_Eqs2aZYuK8JD82LDovRaPr2BkooM`, downloaded and served locally before this audit's edits. It has the previous moving-card chart. Its data and benchmark files match the local bundle byte for byte. This is a **recovered release baseline**, because the exact pre-redesign working tree was already modified in the preceding task turn. The comparison is therefore between two real builds with the same data, not an attribution of the user's reported lag to any one code path.

The same local Chromium, 1440×1000 viewport, and 300-position sweep through the densest plot region ran for 10 seconds in every scenario. Compact and expanded charts, Value and Split colors, and normal and 4× CPU speed were each run three times. The table reports median script duration and reduction. Callback p95, mutation counts, frame intervals, and long tasks are in the raw evidence.

| Chart | Colors | CPU | Script before → after | Saved | Pointer callback p95 | Chart DOM mutations before → after |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Compact | Value | 1× | 210 → 85 ms | 59.4% | 0.3 ms | 26,255 → 175 |
| Compact | Value | 4× | 552 → 139 ms | 74.7% | 0.8 ms | 23,364 → 175 |
| Compact | Split | 1× | 207 → 86 ms | 58.4% | 0.3 ms | 25,936 → 175 |
| Compact | Split | 4× | 488 → 146 ms | 70.1% | 0.8 ms | 18,725 → 175 |
| Expanded | Value | 1× | 226 → 86 ms | 62.1% | 0.2 ms | 16,361 → 77 |
| Expanded | Value | 4× | 455 → 154 ms | 66.2% | 0.8 ms | 11,673 → 77 |
| Expanded | Split | 1× | 235 → 95 ms | 59.5% | 0.3 ms | 16,414 → 77 |
| Expanded | Split | 4× | 592 → 171 ms | 71.2% | 0.8 ms | 15,992 → 77 |

The median 95th-percentile frame interval was 16.7–33.4ms in the old build and 16.7–16.8ms in the local build. Across the 24 final runs, pointer callback p95 never exceeded 0.3ms normally or 0.9ms at 4× CPU. One expanded Value run at 4× recorded a task reported as **50ms exactly** by Chromium’s Long Tasks observer; no task was reported above 50ms. The observer did not identify whether that boundary task came from chart handling or browser work. It remains the timing limitation to watch on other devices. Every run had zero pending chart animation callbacks after the pointer stopped.

All eight scripting reductions exceed the 50% target. Pointer callbacks stayed below the 4ms normal and 12ms throttled limits, no task was reported above 50ms, and no recurring animation remained after input. The 20-cycle cleanup probe found 62 event listeners before and after; live DOM nodes were 2,108 before and 2,112 after, with no growth consistent with retained chart redraws. See [cleanup.json](review/redesign-2026-09-25/cleanup.json), the raw [baseline](review/redesign-2026-09-25/performance-before.json), and the raw [final](review/redesign-2026-09-25/performance-after.json) measurements.

## Verification

The final local pass has 35 Node tests; 25 general browser checks including standalone; 18 chart checks including standalone and native touch scrolling; 9 connection checks; 5 final interaction checks; and 10 redesign checks. The redesign check saved 72 labeled renders across 320, 390, 760, 820, 950, 1100, 1250, 1440, and 1920px, both themes, compact/expanded charts, and selected/empty panels. It also checked centered groups within 2 CSS pixels, source and download access, legacy links, same-hit DOM stability, 14 CSS-pixel overlap groups including visible API references, selection and dialog focus, 20 redraw cycles, footer focus with both mobile overlays, 200% HTML text at 320/390/1440px, and reduced motion. No browser page errors or failed first-party assets were observed.

JavaScript syntax checks, `git diff --check`, and the standalone rebuild passed. The pinned Vercel 59.26.0 dry run includes 31 allowlisted deployment files. A before-audit file snapshot confirms unchanged SHA-256 values for `model.js`, `data/points.json`, `data/meta.json`, and both AA catalogues. This local audit does not prove Safari rendering or physical touch-device behavior. Production response parity and deployed Chromium browser behavior were subsequently verified; see `DEPLOYMENT.md`.

## Future manual upload

These commands work in Fish and Bash from this checkout. CLI 59.26.0 is pinned because a prior CLI 60.0.0 production upload returned `Not authorized` while 59.26.0 succeeded. The dry run only inspects the package.

```sh
cd /home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source
npx --yes vercel@59.26.0 deploy --dry --format=json | python3 -c 'import json,sys; m=json.load(sys.stdin); print("Included files:", m["fileCount"]); assert m["fileCount"] == 31'
npx --yes vercel@59.26.0 deploy --prod
```

After a future upload, use the production verification procedure in `DEPLOYMENT.md` before calling that revision live.
