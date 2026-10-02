# Compact UI and Preset-Bar Release

Published and verified on October 2, 2026. No release-blocking failures remain in the completed checks. The preserved working tree was uploaded without creating a commit.

## Receipt

- Project: `fspersonal/token-signal`, ID `prj_PGuM1RSmKcpT5OqtkrcqeHQCAcvt`; account and local link verified before upload.
- Deployment: `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`, target `production`, state `READY`.
- Created: 01:20:47 EDT / 05:20:47 UTC.
- Immutable URL: https://token-signal-ik58ishu5-fspersonal.vercel.app
- Aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/A5tneJZNoyc1CKAJhbBzKXqd5TBE
- CLI: pinned `vercel@59.26.0`; local Node 26.10.0. Upload and post-upload inspection exited zero and confirmed both aliases.

## Published Scope

The compact pass places titles and controls in their header rows, tightens section/panel/ranking/footer spacing, gives allowance rows natural 12px gaps, and replaces chart expansion text with a named stateful icon. The floating card has a 112px grip, full-width 44px control strip, continuous accent border and full-card keyboard focus. Redundant footer jump links are removed while their anchors remain supported.

The follow-up moves all six quick-view presets into the explorer top bar between title and actions. Normal desktop layouts use one 44px row centered on the viewport; narrower and enlarged-text layouts wrap within the same bar. Pressed states, filtering, focus, sharing and refresh remain intact.

The dry-run manifest contains 33 files totaling 4,573,573 bytes: 30 public files plus three configuration/packaging files. Only `app.js`, `index.html` and `styles.css` differ from the preceding verified production release. The remaining 27 public hashes, all five data files and all 19 assets are unchanged. Credentials, internal documentation, scripts, tests and review files are excluded.

Pricing remains pinned to `35b06e01ea25dd0ee0d34cf43e4654042c286f84`: 318 entries, including 299 subscription combinations and 19 API references. AA Intelligence v4.3.2 remains the default with 689 catalogue variants and 64/74 served families matched. This release makes no new data or benchmark adoption.

## Verification

The uploaded public files and standalone match every hash in [the accepted local QA snapshot](../topbar-presets-2026-10-02/verification.json): 41 Node tests and 117 browser checks across ten suites. Before upload, all 41 Node tests, application JavaScript syntax and whitespace checks passed again. The rebuilt standalone remains a separate local artifact, not the deployment source.

All ten suites ran serially against https://token-signal.vercel.app and passed **115 production browser checks**: general 26 including live Refresh, chart 17, connections nine, final interactions nine, floating card ten, redesign 12, polish 15, data-refresh nine, compact five and top-bar presets three. The production count omits three local-only standalone checks and adds one live-Refresh check. Live Refresh returned the expected October 1 318-entry snapshot with 64/74 family coverage. No page errors or failed first-party assets were reported.

The immutable URL and both production aliases pass all 90 public-file SHA-256 comparisons, three root hashes, 54 exclusion probes and nine security-header checks. The complete HTTP proof was repeated after browser QA and passed again. Every wrapper also verified unchanged deployment source before and after its command.

Coverage includes 72 responsive renders, 72 ranking width/text/sort cases, 28 allowance states, 36 compact width/theme/text cases, ten accent/theme floating-focus treatments, and 20 preset width/text cases. The top bar uses one 44px row at 1440/1524/1920px with filters shown or hidden. Keyboard activation retains focus and pressed states. Card drag/momentum/edges/interruption, reduced motion, dialogs, overlay clearance, text spacing and RTL pass. The cleanup gate has identical initial/final counts: 2,334 retained nodes, 1,263 connected nodes, 69 listeners and seven documents, with zero pending frames after activity.

Representative production desktop, tablet, phone, header-only and focused-card images were inspected. Raw logs/results/screenshots are under `/var/tmp/token-signal-compact-release-2026-10-02-hapOXv/`. [verification.json](verification.json) retains the receipt, package hashes, both HTTP proofs, suite exits/checks/logs, source closure and coverage limits. Earlier local implementation reports retain their historical results and failures separately.

## Limits

Verification is Chromium-based with emulated touch, reduced motion and computed text enlargement. Native browser zoom, spoken screen-reader output, other engines, physical devices and field Core Web Vitals remain unverified. The preceding 24-run chart timing diagnostic was not repeated for this UI-only release. No task-owned server was required for production QA, no unrelated process was stopped, and no commit was created.
