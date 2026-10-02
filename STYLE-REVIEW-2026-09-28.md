# Token Signal style and edge-case review — 2026-09-28

Status: deployed with the September 28 data and benchmark refresh. The production receipt and verification are in `DEPLOYMENT.md`.

## Changes and evidence

| Finding | Cause and correction | Evidence |
| --- | --- | --- |
| Heading, actions, and presets were about 130px right of the browser center after the earlier results-column alignment | The results column excludes the sidebar. The presets now sit before the dashboard grid, and all three page-level groups use the full-width explorer. Panel headings continue to center within their panels. | At 1920px, heading, toolbar, presets, dashboard frame, and footer all have a 960px horizontal midpoint. The focused regression checks seven widths with filters open and closed; the nine-width matrix also checks 72 UI states. |
| Footer consumed five rows on desktop | Column layout and repeated heading/gap rows. Brand, navigation, appearance, sources, and catalogue downloads now form one compact desktop row. Smaller screens wrap complete groups. | Every link and selector remains visible and reachable at 320–1920px; all share one vertical center at 1440/1920px. |
| Benchmark labels clipped | The archived labels were too long for the sidebar, and phone filters were forced into two narrow columns. Shorter version labels preserve measure and version; responsive fields now use a minimum useful width. | All six current and archived benchmark labels fit at 320, 390, 760, 1100, 1250, and 1920px. Archived provenance remains in details and methodology. |
| Highest-score statistic was blank | The no-score branch rendered an empty string. It now renders an em dash for empty and unscored-only selections. | Both cases reproduced before the fix and pass afterward. |
| Matching unmetered offer reported as no matching subscription | The allowance chart reused its zero-results message when an offer had no finite allowance. The empty chart now identifies unmetered offers. | SWE-2 remains in the ranking while its allowance panel explains the omitted bar. |
| Selected modes were visual only | Allowance modes, quick-view presets, and budget presets only changed CSS classes. They now also expose `aria-pressed`. | Selected/unselected state checked through mode and preset changes. |
| Comparison-limit feedback disappeared behind a dialog | The document toast was below the native dialog's top layer. Messages produced while a dialog is open now appear in a sticky status region inside it. | Trying to add a fourth comparison retains the three selections, keeps the button truthful, and displays the explanation in the visible dialog. |
| Comparison controls had small targets | An 18px checkbox had no surrounding clickable label; remove buttons were also small. Checkbox labels now offer 44×44px targets, and remove buttons are at least 32×32px. | Clicking 8px outside the checkbox toggles it once at desktop and phone widths; removal and focus continue working. |
| Close disappeared in long dialogs | The close control scrolled with the content. Its toolbar now sticks to the top; dialog feedback sits directly below it. | The old Methodology close button was more than 2,200px above the viewport after scrolling on a phone. The regression checks visible, clickable Close and non-overlapping feedback. |
| Theme changes briefly painted controls in the previous palette | Button background and border transitions ran while the whole document switched themes. The switch now suspends those transitions for one frame, then restores normal hover feedback. | A focused browser check toggles light then dark and verifies the controls immediately use the dark panel color without an active transition. |

Additional style corrections: remove the doubled mobile heading/toolbar gap, vertically align the API checkbox with its legend, add hover feedback to budget presets, allowance modes, model links, and comparison removal, and use a download icon plus full accessible names for compact catalogue links. Existing palette, chart proportions, data alignment, typography, and the stationary selection panel remain the baseline.

The previous footer tests required five vertically stacked groups and navigation centered independently of its neighbors. Those assertions were updated for the requested single desktop row. The earlier heading assertions compared against the results column; the follow-up now measures the browser viewport center directly. The page-level controls and dashboard share a center line without distorting the alignment inside individual panels.

## Review coverage

The review used the [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md), the repository guide, browser-rendered geometry, and actual interactions. The follow-up also applied [Interface Design](https://www.ui-skills.com/skills/dammyjay93/interface-design), [Layout](https://www.ui-skills.com/skills/jakubkrehel/better-layout), and [Web Quality Audit](https://www.ui-skills.com/skills/addyosmani/web-quality-audit) from the UI Skills catalog. The layout rule to align shared edges led to a single viewport center for page-level controls; panel content keeps its local alignment. Browser checks cover responsive behavior, controls, assets, and interaction state. No new framework or runtime package was introduced. Baseline failures were saved before the earlier bug fixes under `/var/tmp/token-signal-polish-20260928-before/`, `/var/tmp/token-signal-polish-20260928-edge-before/`, and `/var/tmp/token-signal-polish-targets-before/`.

Checks include all provider filters; empty, unscored, unmetered, and invalid-range results; benchmark versions; share/clipboard fallback; comparison limits and focus restoration; native touch scrolling; chart overlap selection; static Frontier labels; appearance persistence and contrast; failed/malformed/stale refresh recovery; CSV/catalogue downloads; and standalone behavior. Data and economic calculations were not changed.

An initial focus observation looked as though the mobile overlays covered ranking controls during smooth scrolling. The settled regression confirms native focus scrolling places them above both overlays. No additional scroll handler was added. The regression retains coverage for this behavior and for closing details back to the invoking ranking button.

## Validation

Final gates: 35 Node tests; 25 general browser checks including standalone; 18 chart checks including standalone; 9 connection checks; 5 final interaction checks; 10 redesign acceptance checks; and 12 new polish/edge-case checks. JavaScript syntax checks, `git diff --check`, and the standalone rebuild passed. The responsive suite produced 72 labeled renders across 320, 390, 760, 820, 950, 1100, 1250, 1440, and 1920px, both themes, compact/expanded charts, and empty/selected states, plus enlarged-text and overlay renders. No browser page errors or failed first-party assets were reported. The final dialog-only CSS correction was followed by the polish, general, chart, connection, and final-interaction suites; the 72 dashboard/footer renders were unchanged by that correction. The viewport-centering and theme-switch follow-up then passed every browser suite and regenerated the 72-render matrix.

The pinned Vercel 59.26.0 dry run includes 31 files. Its optional update-check worker logged an EPIPE warning, but project retrieval and the dry-run manifest completed successfully; no upload was made. Timing measurements from the September 25 chart redesign were not rerun: chart pointer processing and geometry were not modified. The chart suite still checks idle behavior and the redesign suite checks 20 redraw cycles for retained nodes, listeners, or animation callbacks.

Screenshots: [prior results-column centering](review/style-2026-09-28/before-viewport-centering.png), [viewport-centered desktop (dark)](review/style-2026-09-28/after-desktop-dark.png), [desktop (light)](review/style-2026-09-28/after-desktop-light.png), [compact footer](review/style-2026-09-28/after-footer-dark.png), [phone](review/style-2026-09-28/after-phone.png), [phone filters](review/style-2026-09-28/after-phone-filters.png), and [visible dialog feedback](review/style-2026-09-28/after-dialog-feedback.png). The desktop footer measures 77px tall. Machine-readable evidence: [new regressions](review/style-2026-09-28/regressions.json) and [responsive results](review/style-2026-09-28/responsive.json). The final full matrix is at `/var/tmp/token-signal-centering-redesign-20260928/` and is excluded from the public package.

The local HTTP server started for this review was stopped after verification.

This is local Chromium verification with emulated touch and text enlargement. It is not a Safari/Firefox or physical-device certification, nor a production verification of these new files.

## Reproduce

Run the repository's serial browser suites with its local server, plus:

```sh
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-polish node scripts/check-polish.mjs
```

These changes were published with pinned CLI 59.26.0; `DEPLOYMENT.md` records the parity and production browser checks.
