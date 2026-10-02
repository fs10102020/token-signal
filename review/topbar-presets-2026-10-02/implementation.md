# Presets in the Top Bar

Implemented and accepted locally on October 2, 2026. Subsequently published as `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`; see [the release report](../release-2026-10-02-compact/release-report.md) for production verification. No commit was created. The results below remain the original local checkpoint.

All six quick-view presets now live inside `.section-heading`, between the title and Filters/Share/Refresh actions. Desktop uses one 44px row, with the presets centered on the browser's content frame. Below the content-fit breakpoint, the preset group wraps inside the same header. Labels, active/pressed states, 44px targets, keyboard activation and filtering behavior are unchanged. No framework or dependency was added.

Only `index.html` and `styles.css` changed among public files since the initial compact pass. The other 28 public-file hashes, including application/chart/model code, all data files and all assets, match its evidence. The standalone was rebuilt after the change and tested from the saved file.

## Verification

- 41 Node tests, JavaScript syntax and whitespace checks pass.
- All nine existing local suites were rerun serially: general 27, chart 18, connections nine, final interactions nine, floating card ten, redesign 12, polish 15, data-refresh nine and compact five.
- Three new top-bar checks pass, giving **117 browser checks across ten suites**.
- The focused regression fails before the move because the header contains no quick-view group, and passes after it.
- A single 44px desktop row is verified at 1440px, the screenshot's 1524px width and 1920px, with filters visible and hidden. Presets remain centered and separate from the title/actions.
- Twenty additional width/text cases verify all nine buttons at ten widths with normal/doubled text, without clipping, intersecting groups or page overflow. The compact suite's 36 width/theme/text cases now also include preset buttons.
- Keyboard Enter activates each preset, preserves focus and updates the pressed state. Introductory offers retain their empty result; Current offers restores 252 results.
- The 72-render matrix, 72 ranking width/text/sort cases, 28 allowance states, text-spacing/RTL stress, dialog/focus and floating-card interaction checks pass.
- Representative desktop and phone header images were inspected. The card is reset with Home before a header-only capture so a freely positioned fixed overlay does not obscure the screenshot.

Evidence: `/var/tmp/token-signal-topbar-qa/`, including `presets/results.json`, `presets/header-1524.png`, `presets/header-320.png`, per-suite results/screenshots, and `file-audit.json`. `verification.json` records accepted exits, checks and final hashes. The QA server was task-owned and is stopped after verification.

Coverage is Chromium-based. Native zoom, spoken screen-reader output, physical devices, other browser engines and field performance remain unverified. These results establish local correctness, not a production release. The previous compact report and production receipts remain historical evidence for their respective snapshots.
