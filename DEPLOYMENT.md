# Deployment

Production: https://token-signal-fspersonal.vercel.app

## Current production release - chart-header-compact (2026-10-05)

Deployment `dpl_Du7VowTYkLXgm5LoeTkdTXNna1kK`, immutable URL https://token-signal-dmru2u6cp-fspersonal.vercel.app, promoted over `dpl_EJCwCjt7y53gx1CTcrsG8ogCCYpy`. Source `c56c8ce`; 40 frozen files, 4650850 bytes. Candidate proof 39/39 file matches; production proof 78/78 file matches across both aliases (0 exclusion leaks, 10 integrity files) plus 64 targeted suite checks — check-compact and check-polish on the primary alias, check-browser and check-compact on the secondary — 0 failed. The full remote matrix was skipped because Vercel's automatic mitigation challenges this client after ~2k requests/10 min per alias; the frozen files passed the full local verify (177 checks / 17 suites). See [the release report](review/release-2026-10-05-chart-header-compact/release-report.md) and [the receipt](review/release-2026-10-05-chart-header-compact/release.json).

## Current production release - sw-shell-refresh (2026-10-05)

Deployment `dpl_EJCwCjt7y53gx1CTcrsG8ogCCYpy`, immutable URL https://token-signal-qv9rkm51w-fspersonal.vercel.app, promoted over `dpl_GxMf45mC8ZdgQnMnTWng1rwENAc3`. Source `0bec0e8`; 40 frozen files. Production parity 78/78 file matches across both aliases, 120 exclusion probes (0 leaks), 10 integrity files, and 68 targeted suite checks (check-browser + check-offline on both aliases, 0 failed). The full remote suite matrix was blocked by Vercel's automatic mitigation (System Rule challenge on the test client after ~2k requests/10 min per alias; agent pause refused by design); candidate parity passed 39/39 and the frozen files passed the full local verify (177 checks / 17 suites). See [the release report](review/release-2026-10-05-sw-shell-refresh/release-report.md) and [the receipt](review/release-2026-10-05-sw-shell-refresh/release.json).

## Current production release - mobile-polish (2026-10-05)

Deployment `dpl_GxMf45mC8ZdgQnMnTWng1rwENAc3`, immutable URL https://token-signal-g2x7fcfnv-fspersonal.vercel.app, promoted over `dpl_J3CY58vDiN2EQEJ3b5jyG6RRpRvq`. Source `88b3f6d`; 40 frozen files, 4649794 bytes. Candidate proof 39/39 file matches and 167 suite checks; production proof 78/78 file matches and 334 suite checks across both aliases, with 0 exclusion leaks. See [the release report](review/release-2026-10-05-mobile-polish/release-report.md) and [the receipt](review/release-2026-10-05-mobile-polish/release.json).

## Current production release - pwa-and-sharing (2026-10-04)

Deployment `dpl_J3CY58vDiN2EQEJ3b5jyG6RRpRvq`, immutable URL https://token-signal-9aeo0k2af-fspersonal.vercel.app, promoted over `dpl_gVtQbE7kfEDMiZDQPyZvEcH4eBEK`. Source `be30ae0` (working tree frozen into the candidate); 40 frozen files, 4645496 bytes. Candidate proof 39/39 file matches and 163 suite checks; production proof 78/78 file matches and 326 suite checks across both aliases, with 0 exclusion leaks. See [the release report](review/release-2026-10-04-pwa-and-sharing/release-report.md) and [the receipt](review/release-2026-10-04-pwa-and-sharing/release.json).
## Current production release - single-row wide header fix (2026-10-02)

The wide explorer header is now always one row, including at 1440px with the filter sidebar collapsed, which previously pushed the preset strip onto its own line. The content-fit title no longer shrinks and the preset scroller absorbs the remaining width and scrolls when the graph-edge inset leaves it less than its natural width. With the chart expanded the toolbar returns to the header row and keeps at least a 2px gap (16px by default) from the presets, so the two never touch. `AGENTS.md`, `AGENT-HANDOFF.md` and the top-bar regression suite were updated with the new behavior.

- Deployment ID: `dpl_gVtQbE7kfEDMiZDQPyZvEcH4eBEK`
- Immutable URL: https://token-signal-85jxsr4a1-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/gVtQbE7kfEDMiZDQPyZvEcH4eBEK
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Created: 2026-10-02 22:21:03 UTC / 18:21:03 EDT. Pinned Vercel CLI **59.26.0** on Node **26.10.0**; the linked `fspersonal/token-signal` project and account were rechecked. The CLI reported `READY`, target `production`, with both aliases assigned.
- Package: **33 allowlisted files**, **4,583,303 bytes**, including **30 public files**, five data files and 19 assets. Only `styles.css` differs among public files from `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`; the other 29 public hashes match. Credentials, internal documents, scripts, tests, review artifacts, `.git/` and `node_modules/` are excluded.
- Local validation: **41/41 Node tests**, `node --check` on `app.js`/`model.js`/`chart.js`, `git diff --check` clean and **121 browser checks across ten serial suites** (0 failures, 0 page errors), including three local-only standalone checks against the rebuilt `../token-signal.html`. The top-bar suite now also verifies the single-row wide header and the expanded-chart toolbar gap.
- Public proof: all **90/90** public-file SHA-256 comparisons match on the immutable URL and both aliases, all three root responses match `index.html`, all **54/54** exclusion probes return 404, and all **9/9** security-header checks pass.
- Production runtime on https://token-signal.vercel.app: **118 browser checks across ten serial suites** pass - general 25, chart 17, connections nine, final interactions nine, floating card 12, redesign 12 (plus 72 responsive renders), polish 15, data-refresh nine, compact six and top-bar presets four. No page errors or failed first-party assets were reported. The production count excludes the three local-only standalone checks.
- Git: the working tree is committed locally at **`53bd35e`** on `main` (parent `f6e7a37`) with no remote, no credential helper and no token configured or printed.

Bundled pricing and data are unchanged from the previous release. See [the release report](review/release-2026-10-02-header-fix/release-report.md) and [machine-readable receipt and proof](review/release-2026-10-02-header-fix/verification.json). Chromium and emulated touch/text enlargement were tested; spoken screen readers, native zoom, other engines, physical devices and field performance remain unverified.

## Previous production release - compact UI and presets (2026-10-02)

The screenshot-guided compact layout and preset-bar follow-up are published to `fspersonal/token-signal`. Titles and controls share their header rows where they fit, all six quick-view presets sit in the explorer's top bar, and narrow or enlarged-text layouts wrap without clipping. Allowance spacing is tighter. The floating overview has a 112px grip, a full-width 44px control strip, a continuous accent border and whole-card keyboard focus. Existing chart, filter, comparison, refresh and download behavior remains intact.

- Deployment ID: `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`
- Immutable URL: https://token-signal-ik58ishu5-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/A5tneJZNoyc1CKAJhbBzKXqd5TBE
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Created: 2026-10-02 01:20:47 EDT / 05:20:47 UTC. Pinned Vercel CLI **59.26.0** on Node **26.10.0**; the linked project, account and project ID were rechecked. Upload and inspection report `READY`, target `production`, with both aliases assigned.
- Package: **33 allowlisted files**, **4,573,573 bytes**, including **30 public files**, five data files and 19 assets. Only `app.js`, `index.html` and `styles.css` differ from the previous verified production release. All 27 remaining public hashes are unchanged. Credentials, internal documents, scripts, tests and review artifacts are excluded.
- Local validation: the upload matches every public SHA-256 and the rebuilt standalone from the accepted **41 Node test / 117 browser check** snapshot. The ten local suites include both standalone checks. All 41 Node tests, application JavaScript syntax checks and whitespace validation passed again immediately before upload.
- Public proof: all 30 public files match local SHA-256 on the immutable URL and both aliases (**90/90**), all three root responses match `index.html`, all **54/54** exclusion probes return 404, and all **9/9** security-header checks pass. The full HTTP verification was repeated after runtime QA with identical results.
- Production runtime on https://token-signal.vercel.app: **115 browser checks across ten serial suites** pass: general 26 including live upstream Refresh, chart 17, connections nine, final interactions nine, floating card ten, redesign 12, polish 15, data-refresh nine, compact five and top-bar presets three. No page errors or failed first-party assets were reported. The production count excludes three local-only standalone checks and includes one additional live-Refresh check.

Production coverage includes 72 responsive renders, 72 ranking width/text/sort cases, 28 allowance states, 36 compact width/theme/text cases, ten accent/theme card-focus combinations, and 20 preset width/text cases. Presets share one 44px desktop row at 1440/1524/1920px with filters shown or hidden. Keyboard activation retains focus and pressed states. Floating-card momentum, edges, interrupted capture, keyboard movement and reduced motion pass. The 20-cycle cleanup result stays at 2,334 retained nodes, 1,263 connected nodes, 69 listeners and seven documents before/after, with zero pending idle frames. Representative live desktop, phone, tablet and card-focus captures were inspected.

Bundled pricing remains revision `35b06e01ea25dd0ee0d34cf43e4654042c286f84`: **318 entries**, AA Intelligence v4.3.2 with 689 catalogue variants and 64/74 served families matched. Live Refresh fetched the expected October 1 318-entry snapshot without altering the package. No data, benchmark mappings or artwork were changed for this release.

See [the release report](review/release-2026-10-02-compact/release-report.md) and [machine-readable receipt and proof](review/release-2026-10-02-compact/verification.json). Raw production logs, results and screenshots are under `/var/tmp/token-signal-compact-release-2026-10-02-hapOXv/`. Chromium and emulated touch/text enlargement were tested; spoken screen readers, native zoom, other engines, physical devices and field performance remain unverified. The earlier 24-run chart timing diagnostic was not repeated for this UI-only release. The preserved uncommitted working tree was uploaded; no commit was created and no task-owned server was needed.

## Local implementation checkpoints - compact UI (2026-10-02)

Latest local checkpoint: the six quick-view presets live in the top bar between the title and actions, with viewport-centered alignment and responsive wrapping. The final source passes **41 Node tests and 117 browser checks** across ten serial suites, including all nine compact-pass suites rerun after the change plus three new preset-bar checks. The new regression covers a single 44px row at 1440/1524/1920px with filters visible/hidden, 20 width/text cases, keyboard activation, pressed states and filtering. The standalone was rebuilt and tested. Only `index.html` and `styles.css` changed among public files since the initial compact baseline; the other 28 hashes, including `app.js`, match it. [Implementation report](review/topbar-presets-2026-10-02/implementation.md) and [local verification](review/topbar-presets-2026-10-02/verification.json). This accepted snapshot was subsequently published as the current release above. Raw accepted local evidence is under `/var/tmp/token-signal-topbar-qa/`.

At the initial local checkpoint, the screenshot-guided compact layout was implemented and verified but not yet uploaded. Titles and controls share a row where space permits; narrow or enlarged-text headers wrap. Chart controls and allowance modes now live in their headers. Section, panel, ranking-row and footer spacing is tighter. Allowance rows use a natural 12px gap instead of stretching to the neighboring chart. The floating card has a 112px grip, a full-width control strip, a continuous accent border and whole-card keyboard focus. Redundant footer jump links were removed; section anchors and all remaining actions still work.

Only `app.js`, `index.html` and `styles.css` differ among the 30 public files from verified production `dpl_4fMFyR9zdztDFpzfjF629L6NUY26`. SHA-256 comparison confirms that the other 27 public files, including all five data files and 19 assets, are unchanged. The standalone was rebuilt. No commit or deployment was made at that local checkpoint; existing working-tree changes were preserved.

Local validation passed 41 Node tests, JavaScript syntax and whitespace checks, and **114 browser checks** across nine serial suites: general 27, chart 18, connections nine, final interactions nine, floating card ten, redesign 12, polish 15, data-refresh nine and compact layout five. Coverage includes 72 responsive renders, 72 ranking width/text/sort cases, 36 new header width/theme/text cases, all ten accent/theme focus combinations, text-spacing/RTL stress, reduced motion, dialogs, chart selection, pointer interruption and standalone behavior. The 20-cycle cleanup test finishes with 2,333 retained nodes, 1,263 connected nodes, 69 listeners and seven documents both before and after, with zero pending frames. Its baseline now includes one warm-up cycle for bounded first-interaction browser caches; the existing growth limit is unchanged and an exact connected-node assertion was added.

See [the implementation and verification report](review/compact-2026-10-02/implementation.md) and [machine-readable local evidence](review/compact-2026-10-02/verification.json). Raw local screenshots and results are under `/var/tmp/token-signal-compact-qa/`. Chromium was tested; spoken screen readers, native browser zoom, other engines, physical devices and new field performance measurements remain unverified. The authorized publication and production verification are recorded above; the next receipt is historical.

## Previous production release - GitHub data adoption (2026-10-01)

The reviewed October 1 GitHub snapshot is now bundled and published, not merely loaded by browser Refresh. Pricing is pinned to [`35b06e01ea25dd0ee0d34cf43e4654042c286f84`](https://github.com/FeiZhuLulu/real-api-pricing/commit/35b06e01ea25dd0ee0d34cf43e4654042c286f84): **318 entries**, comprising 299 subscription combinations and 19 API references. The update adds 56 combinations, removes five OpenCode entries and changes 40 retained records; retained monthly fees are unchanged. The independent CSV audit checked all 318 rows, 954 price/allowance fields and 1,590 confidence/workload/date fields. `data/points.json` is byte-identical to the pinned upstream payload. GitHub main still matched this revision at the final recheck.

The current AA Intelligence v4.3.2 catalogue has **689 variants** and **64/74 served model families matched**. Seven additional exact public configurations were reviewed. Kimi K2.5, GLM 5 and Qwen3.6 Max Preview retain AA's estimated-score flags. Prior Intelligence and Coding versions remain separate; the v4.2/v4.3 maps, Coding v1.4 map, archive commit and archived catalogue files are unchanged. Current Coding v1.5 follows the adopted GitHub snapshot and remains dated September 22. See [the data and final source review](review/release-2026-10-01-data/data-review.md) for economic changes, configuration evidence and caveats.

- Deployment ID: `dpl_4fMFyR9zdztDFpzfjF629L6NUY26`
- Immutable URL: https://token-signal-ay7wfvntg-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/4fMFyR9zdztDFpzfjF629L6NUY26
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Created: 2026-10-01 23:33:33 EDT / 2026-10-02 03:33:33 UTC. Upload used pinned Vercel CLI **59.26.0** on Node **26.10.0**. The actual `fspersonal/token-signal` project and account were rechecked; upload and inspection report `READY`, target `production`, with both aliases assigned.
- Package: **33 allowlisted files**, **4,573,011 bytes**, including **30 public files**, 19 assets and five data files. Since the previous review-improvements release, only `app.js`, `model.js`, `data/points.json`, `data/meta.json`, `data/aa-catalogue.json` and the new `assets/mistral_small.png` differ. Existing artwork, chart code, HTML and CSS remain unchanged. Credentials, agent guidance, internal documents, scripts, tests and review evidence are excluded.
- Local validation: 41 Node tests, four JavaScript syntax checks, whitespace validation, a rebuilt standalone and **108 browser checks** across all eight serial suites passed on the full-suite baseline. This includes general 27, chart 18, connections nine, final interaction nine, floating card ten, redesign 12, polish 15 and data-refresh eight.
- Final copy correction: API price dates were incorrectly labeled "Allowance evidence." Exactly one display literal changed to "Source evidence"; a saved byte-level comparison confirms that every other deployment file is unchanged. The focused API regression failed on the old label and passed after correction. The standalone was rebuilt and 41 Node tests, four syntax checks, whitespace validation and **51 relevant local browser checks** passed again: general 27, polish 15 and data-refresh nine, including the new API-evidence case.
- Public verification: all 30 public files match local SHA-256 on the immutable URL and both aliases (**90/90**). All three root responses match `index.html`; all **54** private-file probes return 404. All **nine** root/metadata/new-logo response checks include `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. This verification was repeated after the final runtime suites.

The full eight-suite production baseline passed **106 browser checks** on the initial data deployment, `dpl_58XwT44HZEZQNnAb8E6zy8FH8FHJ` (`https://token-signal-p69si5vjl-fspersonal.vercel.app`, created 23:17:41 EDT): general 26 including live Refresh, chart 17, connections nine, final interaction nine, floating card ten, redesign 12, polish 15 and data-refresh eight. After the one-literal correction, the final deployment above passed **50 corresponding production checks**: general 26 including live Refresh, polish 15 and data-refresh nine. The final data suite checks every added offer, annual terms in ranking/details/comparison/CSV, new artwork, exact score references, all eight annual-dialog viewport/theme states and the API evidence date. Completed suites report no page errors or failed first-party assets.

Full-suite coverage retained 72 responsive renders, 72 ranking width/text/sort cases, 28 allowance states and 24 scrolled dialog states on both local and production targets. Eight additional viewport-only annual-dialog probes confirmed Close was within the viewport, stationary after scrolling and clickable; a rendered MiMo ranking probe retained the international-fee/China-allowance disclosure. A separate 24-run dense chart diagnostic, three runs per compact/expanded, Value/Split and normal/4x CPU combination, recorded no long tasks or pending idle frames. Maximum callback p95 was 2.1ms and maximum frame p95 was 33.4ms across the runs. These are host diagnostics, not field Core Web Vitals or timing pass/fail thresholds.

Factory's 28 seller/model combinations retain shared-pool and multiplier assumptions. MiniMax M3.1 annual rows retain CNY 490/1,190/4,690 upfront and provisional raw-token estimates with no invented score. The 38 Kimi/MiMo international-fee rows retain their China-derived allowance limitation. Workload, source evidence dates, billing terms, model developer and pinned pricing source now survive details, comparison and CSV. Validation establishes faithful adoption and working behavior, not independent measurement of every quota or provider cache/pricing assumption.

The [machine-readable release record](review/release-2026-10-01-data/verification.json) separates the full-suite baseline from final-copy verification and records receipts, package hashes, HTTP results, source audits, regressions and limitations. Earlier failed/intermediate local attempts remain diagnostic history and are not counted as accepted QA. Raw evidence is at `/var/tmp/token-signal-data-refresh-2026-10-01-xp8n0m/`. Verification used Chromium with emulated touch and computed text enlargement. Spoken screen-reader output, native browser zoom, other engines, physical devices and field performance remain unverified. The release packages the preserved, uncommitted working tree; no commit was created.

## Previous production release - review improvements (2026-10-01)

The eleven agreed review improvements and the earlier pending ranking-header/copy changes are published. The final review restored the concise Methodology explanation that API reference points follow score limits but ignore subscription fee, provider, usage and confidence filters, and corrected a grammar error. No unresolved release-blocking findings remained before upload. See [the final review](review/release-2026-10-01-review/final-review.md).

- Deployment ID: `dpl_6pVEC6hpkM11FPD9JHDMkVnJXCBe`
- Immutable URL: https://token-signal-emp7aqsok-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/6pVEC6hpkM11FPD9JHDMkVnJXCBe
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Created: 2026-10-01 21:18 EDT. Upload used pinned Vercel CLI **59.26.0** on Node **26.10.0**, with the linked `fspersonal/token-signal` project independently confirmed. The CLI and subsequent inspection report `READY`, target `production`, with both aliases assigned.
- Package: 32 allowlisted files, 3,923,928 bytes, including 29 public files, 18 assets and five data files. Only `app.js`, `index.html`, `model.js` and `styles.css` differ from the previous production package. Credentials, internal documentation, scripts, tests and review evidence are excluded.
- Local validation: the initial 30 source/data/asset hashes matched the accepted 37-Node-test/100-browser-check implementation snapshot. Fresh release checks passed 37 Node tests, four JavaScript syntax checks, whitespace validation, 27 general browser checks including standalone, and nine final interaction checks. After the final two-string copy correction, the standalone was rebuilt; app syntax, whitespace, 15 polish checks and 27 general browser checks including standalone passed again. The saved comparison verifies that the correction changed only those two strings.
- Public verification: all 29 public files match local SHA-256 on the immutable URL and both aliases (87/87), with all three root responses matching `index.html`. All 45 private-file probes return 404. All nine root/metadata/image response checks include `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.

Production runtime on `https://token-signal.vercel.app` passed **98 browser checks**: general 26 (including live Refresh), chart 17, connections 9, final interaction 9, floating card 10, redesign 12 and polish 15. Coverage includes 72 responsive renders, 72 ranking width/text/sort cases with no geometry failures, 28 allowance states and 24 scrolled dialog cases. Completed suites report no page errors or failed first-party assets. All package hashes remained unchanged during verification, and the root on all three hosts was rechecked afterward.

The combined runner was terminated before completing redesign, and the first separate polish attempt lost its browser connection. These partial attempts were retained as diagnostics, not counted as completed suites. The unchanged redesign suite then passed in full; the unchanged polish suite passed with browser-process logging enabled and a normal browser exit. No assertions or runtime code were changed to obtain the completed results. The termination source was not established.

Machine-readable receipt, hashes, HTTP checks and completed runtime results are in [review/release-2026-10-01-review/verification.json](review/release-2026-10-01-review/verification.json). Verification used Chromium with emulated touch and computed text enlargement. Spoken screen-reader output, native browser zoom, other engines, physical devices and field Core Web Vitals remain unverified.

Bundled pricing remains the reviewed 267-entry September 28 snapshot at `5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d`, with AA Intelligence v4.3.2 as default. The live production Refresh check successfully fetched the October 1 snapshot with 318 entries and 57/74 reviewed model-family coverage; this did not change the published bundle or local data. The release packages the uncommitted working tree, whose public-file hashes identify the contents. Raw release evidence is at `/var/tmp/token-signal-release-2026-10-01-5m9eRD/`.

## Review implementation before publication - 2026-10-01

All eleven agreed items from the eight-skill consolidated review and implementation plan are implemented locally. The ranking header reflows for enlarged text, its title can wrap without colliding with the centered count, and the native sort control wraps beside a fixed 44px CSV target. Tablet and mobile rows now retain the active-use allowance, including Unmetered. The table scroll area contains its screen-reader-only text.

Range validation now exposes structured field issues while preserving the existing string-returning API. Affected fields receive invalid state and an associated error description; correction and reset clear only the managed attributes. The disabled-unscored hint explains score-range, frontier, and combined exclusions. A stable polite results region announces user filtering, sorting, presets, budgets, reset, and pagination, with a 300ms continuous-input debounce and cancellation for invalid ranges. Initial load, chart-only changes, appearance, and comparison remain silent in that region.

Changing summary/pagination values use tabular numerals, modal reading paragraphs have a 60ch cap without narrowing grids or comparison tables, the metadata description is direct, provider images have neutral theme-specific inset outlines, and the unused app helper/import are removed. Pricing, benchmark mappings, provenance, and bundled assets are unchanged from the task-start tree. Existing uncommitted work was preserved.

The standalone `../token-signal.html` was rebuilt after the final CSS adjustment and checked in both the general and chart suites. Final local verification passed 37 Node tests, JavaScript syntax checks, `git diff --check`, and **100 browser checks**: general 27 (including standalone), chart 18 (including standalone), connections 9, final interaction 9, floating card 10, redesign 12, and polish 15. Browser workloads ran serially with installed Playwright and `/usr/bin/chromium` against `http://127.0.0.1:3000`.

The redesign retained 72 labeled responsive renders at nine widths in both themes, compact/expanded charts, and selected/empty states. It also passed 72 width/text/sort combinations, with actual row text enlarged before each check, plus 28 allowance states. The polish pass covered 32 text-spacing/sort cases, eight basic RTL stress states, and 24 scrolled dialog cases. Focused baseline regressions failed before the fixes. All 25 data/asset files retain their task-start SHA-256 hashes, and 30 captured source/data/asset files were unchanged throughout final QA.

Final evidence is outside the public package at `/var/tmp/token-signal-review-implementation-2026-10-01-WXuW0k/`: `accepted-gates.json`, `accepted-source-before.json`, `accepted-source-after.json`, `accepted-*.log`, and the `accepted-*` screenshot/results directories. Eight additional viewport/theme probes passed for rendered tabular numerals, decoded provider images and theme-specific outlines, and exact metadata; `runtime-probes.json` and compact `visual-*.png` crops record them. `completion-audit.json` records current-source parity with the accepted QA snapshot and the rebuilt standalone hash. Earlier `baseline-*`, `focused-*`, `final-*`, and `verified-*` files are diagnostic history; the **accepted** run is the final source verification.

Coverage remains Chromium-only with emulated touch and computed 200% text enlargement. Spoken screen-reader output, native browser zoom, other browser engines, physical touch devices, Lighthouse, and field Core Web Vitals are not verified. Orca and alternate Playwright browser engines were not installed. No live upstream refresh, pricing adoption, commit, PR, upload, or fresh production verification was performed.

These changes were **local only at the end of the implementation pass**. They are now included in the October 1 production release above. The following receipts preserve the earlier release history.

## Design changes before publication — 2026-09-29

The Value ranking header places its title left, result count at the panel center, and sort/CSV controls right on tablet and desktop widths. On narrow phones the controls move to a second row so they remain usable; the title stays left and the count centered. Methodology, comparison, eligibility, and offer-detail copy is shorter while retaining prices, benchmark provenance, usage mixes, shared-pool rules, and eligibility conditions. The standalone HTML has been rebuilt.

These changes were local at the time of that review and are now included in the October 1 production release above. The earlier local verification passed 36 Node tests; JavaScript syntax and `git diff --check`; and the general, chart, connection, final interaction, floating-card, redesign, and polish browser suites. The redesign suite rendered 72 responsive states at nine widths. Production at that time still served the Methodology dialog header release below.

## Previous production release — Methodology dialog header (2026-09-29)

The dialog's top padding let Methodology text remain visible above its sticky Close header when scrolled. The CSS moves that padding inside the sticky header, keeping the button in the same position and the transient dialog status below it. `styles.css` is the only public file changed since the previous release. A browser regression checks the exposed top edge at desktop and phone widths and checks status placement after scrolling. The standalone HTML was rebuilt for local use.

- Deployment ID: `dpl_6U9ou8UkgDi4xYvgzD7E88HaGwzL`
- Immutable URL: https://token-signal-3i24qg1gf-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/6U9ou8UkgDi4xYvgzD7E88HaGwzL
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Upload: pinned Vercel CLI **59.26.0** on Node 26.10.0, linked to `fspersonal/token-signal`. The CLI reported `READY` for the production target. The dry-run manifest contained 32 allowlisted files, 3,927,573 bytes, including five data files and 18 assets. Credentials, agent guidance, tests, scripts, review evidence, and internal documentation were excluded.
- Local validation: 36 Node tests, JavaScript syntax and `git diff --check`, plus 90 browser checks across the general (25, including standalone), chart (18, including standalone), connection (9), final interaction (5), floating-card (10), redesign (10), and polish (13) suites. The redesign suite generated 72 responsive renders. A further 12 local-server and standalone dialog cases passed at 320×480, 390×844, and 1100×600 in light and dark themes, including close-button visibility, no horizontal overflow, and Escape focus restoration.
- Public verification: all 29 public files matched local SHA-256 hashes on the immutable URL and both aliases (87/87). All three root responses matched local `index.html`; 27/27 private-file probes returned 404; 9/9 response checks included `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Production runtime on `https://token-signal.vercel.app`: 89 browser checks passed: general (25, including live Refresh), chart (17), connection (9), final interaction (5), floating-card (10), redesign (10, with 72 renders), and polish (13, including the scrolled-dialog regression). No page errors or failed first-party assets were reported.

The bundled pricing remains the reviewed 267-row snapshot dated 2026-09-28 at revision `5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d`. The production browser's live Refresh fetched a newer 268-row snapshot dated 2026-09-29, without changing the deployed package. This release packages the uncommitted working tree; public-file hashes identify its actual contents. Machine-readable hashes and HTTP checks are in [review/release-2026-09-29-modal/verification.json](review/release-2026-09-29-modal/verification.json). Verification used Chromium; other browser engines and physical touch devices were not tested.

## Previous production release — light palette (2026-09-29)

The reviewed light-theme palette was uploaded from the linked `fspersonal/token-signal` working tree with Vercel CLI **59.26.0** on Node 26.10.0. The CLI reported `READY` for the production target. The source remains uncommitted; the saved public hashes identify the release contents.

- Deployment ID: `dpl_8QY7PgqzDFn2ox7SxBpscQVBiecx`
- Immutable URL: https://token-signal-bzjuph1lq-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/8QY7PgqzDFn2ox7SxBpscQVBiecx
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Change review: `styles.css` is the only public file changed since the prior release. The brighter light tokens and five accent choices retain at least 4.5:1 text contrast on white panels. Review found that the old 10% selection tint lowered grade text to 4.16–4.41:1 on selected rows, so the light-only tint is now 4%. The rendered selected-row gate passes at 4.55:1 or higher across all five accents; dark tokens and categorical identity colors are unchanged. `scripts/check-browser.mjs` now covers this case.
- Package: 32 allowlisted files, 3,927,459 bytes, including 29 public runtime/data/asset files. `PLAN.md`, review evidence, tests, scripts, credentials, and local configuration were excluded. The bundled pricing remains revision `5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d` (2026-09-28, 267 entries), with AA Intelligence v4.3.2 as default.
- Local validation: JavaScript syntax and `git diff --check`, 36 Node tests, and 89 browser checks passed: 25 general including the rebuilt standalone, 18 chart including standalone, 9 connection, 5 final interaction, 10 floating-card, 10 redesign with 72 renders, and 12 polish.
- Public verification: all 29 public files matched local SHA-256 hashes on the immutable URL and both aliases (87/87), all three root responses matched local `index.html`, 27/27 exclusion probes returned 404, and 9/9 header checks found `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Production runtime on `https://token-signal.vercel.app`: 88 browser checks passed: 25 general including live upstream Refresh, 17 chart, 9 connection, 5 final interaction, 10 floating-card, 10 redesign with 72 renders, and 12 polish. Live Refresh fetched the expected 267-row snapshot with 56/62 reviewed model-family coverage. No page errors or failed first-party assets were reported.

The standalone `../token-signal.html` was rebuilt for local use; Vercel serves this repository's static files. Verification used Chromium. The machine-readable file-parity, exclusion, and header evidence is [review/release-2026-09-29-light/verification.json](review/release-2026-09-29-light/verification.json). The previous floating-card receipt below is historical.

## Previous production release — floating overview card (2026-09-28)

The reviewed PiP statistics card and interrupted-drag fix were deployed to `fspersonal/token-signal` with pinned Vercel CLI **59.26.0**, running on Node 26.10.0. Vercel reports `READY`, target `production`, with both aliases assigned. This release packages the uncommitted working tree; the saved public-file hashes identify the deployed contents.

- Deployment ID: `dpl_5fTvbjfAgPdTitSbS7Uftv13QJVe`
- Immutable URL: https://token-signal-5syltuemt-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/5fTvbjfAgPdTitSbS7Uftv13QJVe
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Created: 2026-09-28 20:30 EDT (2026-09-29 00:30 UTC). Vercel reported 3.68 seconds from build start to Ready.
- Package: 32 allowlisted files, 3,927,401 bytes, including 29 public runtime/data/asset files. Pricing remains the reviewed `5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d` snapshot: 267 entries dated 2026-09-28, with AA Intelligence v4.3.2 as default.
- Final local gates: syntax and `git diff --check`, 36 Node tests, and 89 browser checks passed: 25 general, 18 chart (including standalone), 9 connection, 5 final interaction, 10 floating-card, 10 redesign, and 12 polish. The standalone was rebuilt; the redesign suite generated 72 responsive renders.
- Public verification: all 29 public files matched their local SHA-256 on the immutable deployment and both aliases (87/87). The three root responses also matched `index.html`. All 27 exclusion probes returned 404, and all 9 header checks returned `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Production runtime on `https://token-signal.vercel.app`: 88 browser checks passed: 25 general including live upstream Refresh, 17 chart, 9 connection, 5 final interaction, 10 floating-card, 10 redesign with 72 renders, and 12 polish. Live Refresh fetched the expected 267-row snapshot and 56/62 reviewed family coverage. No page errors or failed first-party assets were reported.

The floating card retains free placement, momentum, elastic edges, keyboard movement, reduced motion, device-local position and the existing portrait/mobile paths. It includes the canceled/lost-pointer-capture fix and more readable 10px stat labels. Verification used Chromium; physical touch devices and other engines were not tested. Machine-readable receipt, manifest, hashes and verification results are saved in [review/release-2026-09-28-pip/evidence.json](review/release-2026-09-28-pip/evidence.json), outside the public package.

## Previous data and style release — 2026-09-28

The linked `fspersonal/token-signal` project was uploaded with Vercel CLI **59.26.0** from the reviewed working tree. The CLI reported `READY`, target `production`, and assigned the production alias. The source was uncommitted; the public file parity below identifies the actual deployed contents.

- Deployment ID: `dpl_MpQZ6L9gCCB8CquNmPDcUecSQb5X`
- Immutable URL: https://token-signal-ao8y40g1v-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/MpQZ6L9gCCB8CquNmPDcUecSQb5X
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Pricing: [source commit `5ebdca1`](https://github.com/FeiZhuLulu/real-api-pricing/commit/5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d), 2026-09-28, 267 entries (248 subscriptions and 19 API references). The local points JSON matched upstream byte for byte. The production browser successfully fetched this same revision through Refresh.
- Benchmark: AA Intelligence v4.3.2 is the default, with 679 public catalogue variants and 57 reviewed family mappings; 56 of 62 served families have a match. Prior Intelligence and Coding versions remain selectable and their catalogues/mappings remain separate. See `AUDIT.md` for the source and match review.
- Dry-run manifest: 32 allowlisted files, including five data JSON files and 18 assets; 3,918,479 bytes. Credentials, scripts, tests, review files and internal documentation were excluded.
- Public parity: 29 runtime/data/asset files returned 200 and matched local SHA-256 on the immutable URL and both aliases (87/87 comparisons). Nine private/internal paths returned 404 on each host (27/27). Root, metadata and image responses on each host supplied `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` (9/9).
- Local validation: 36 Node tests; 25 general browser checks including standalone, 18 chart checks including standalone, 9 connection, 5 final interaction, 10 redesign, and 12 polish checks passed. JavaScript/Python syntax, `git diff --check`, a rebuilt standalone, and 72 responsive renders also passed.
- Production runtime: 25 general browser checks including live upstream Refresh, 17 chart, 9 connection, 5 final interaction, 10 redesign checks with 72 renders, and 12 polish checks passed on the immutable URL. No browser page errors or failed first-party assets were reported.

This release includes the viewport-centered heading/actions/presets, compact one-row desktop footer, and other style/edge-case fixes documented in `STYLE-REVIEW-2026-09-28.md`. The earlier September 26 receipt below remains historical. Verification used Chromium-based browser checks; physical devices and other browser engines were not tested.

## Floating overview implementation and review — 2026-09-28

The selection overview (matching options, lowest token cost, highest intelligence, lowest monthly fee) now renders as a floating, repositionable card on viewports that are at least 4:3 wide and at least 761px. The card behaves like a PiP window: a full-width 44px drag handle, exponential momentum with an iOS-style deceleration rate, rubber-band resistance past any viewport edge, and a lightly damped spring that settles it exactly where it is dropped. Unlike iOS PiP it never snaps to a corner or edge; `Home` resets it to the bottom-right default. Dragging is confined to the handle and the statistics body is click-through, so links and controls underneath remain operable; the comparison tray reserves the lower edge while visible. Position is stored in `localStorage` on the device and never enters share URLs.

Narrow (≤760px) and portrait (<4:3) layouts keep the existing document-flow stats and mobile-summary path unchanged. CSS and JavaScript share the same `(min-width:761px) and (min-aspect-ratio:4/3)` gate.

Local validation after review: 36 Node tests; 25 general browser checks including the standalone file, 17 chart, 9 connection, 5 final interaction, 10 redesign checks with 72 renders, 12 polish, and 10 `scripts/check-float-card.mjs` checks passed. The review found and fixed an interrupted pointer-capture case that could leave the card in its dragging state; canceled gestures now settle without a throw, and a viewport change during a drag preserves the device-local position. A visual check also raised the PiP stat labels from 8px to 10px. The rebuilt standalone opens from `file://` and the card drags there as well. This work was subsequently published and verified in the current production release above.

## Previous production release — 2026-09-26

The working tree now has a centered explorer layout, one document footer replacing the top bar, and a stationary chart selection panel. Pointer movement only highlights the nearest point; click/tap or keyboard selection updates the panel. Moving callouts, pointer corridors, distance fading, and the continuous chart animation loop were removed. None and static Frontier are the chart label modes; older `labels=nearby` and `labels=all` links migrate to None. The bundled pricing data is unchanged.

This redesign was uploaded from the verified local working tree with the linked `fspersonal/token-signal` project using Vercel CLI **59.26.0**. The CLI reported `READY`, target `production`, and assigned the production alias. The older release receipt below remains a historical baseline. `REDESIGN-REVIEW.md` records the prior-build comparison, performance matrix, screenshots, and verification limits.

- Deployment ID: `dpl_2b1xHhLaKNfcSQ11moWty31zN9U7`
- Deployment URL: https://token-signal-h0sct6vxq-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/2b1xHhLaKNfcSQ11moWty31zN9U7
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- Dry-run manifest: 31 allowlisted files, including four data JSON files and 18 assets; 3,321,618 bytes. Local credentials, tests, scripts, and review files were excluded.
- Public parity: all 28 runtime/data/asset files returned 200 and matched the local SHA-256 hash on the deployment URL and both aliases (84 of 84 comparisons).
- Exclusions: nine private/internal paths returned 404 on each host (27 of 27 checks).
- Security: root, metadata, and an image on each host supplied `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` (nine of nine response checks).
- Production runtime: 24 general browser checks, 17 chart checks, 9 connection checks, 5 final interaction checks, and 10 redesign acceptance checks with 72 labeled renders passed against the immutable deployment URL. No browser page errors or failed first-party assets were reported. The local-only standalone checks account for the difference from the local general/chart counts.

The published bundled pricing revision remains `07b7a3adcda253f76fc4daea6851c361c759420d` (2026-09-23, 264 entries). This release did not refresh pricing. The production browser checks exercised the bundled site and mocked refresh failure paths; they did not adopt or verify a newer live upstream snapshot. The production package came from an uncommitted working tree, so the base Git commit does not identify its UI files. The parity checks above identify the actual published files. Evidence from this run is saved outside the public package at `/var/tmp/token-signal-release-20260926-parity.json`, `/var/tmp/token-signal-release-20260926-http.json`, and `/var/tmp/token-signal-production-20260926/`.

Final local gates: 35 Node tests, 25 general browser checks including standalone, 18 chart checks including standalone, 9 connection checks, 5 final interaction checks, and 10 redesign acceptance checks passed. JavaScript syntax and `git diff --check` passed. The standalone artifact was rebuilt; the pinned Vercel dry run contains 31 allowlisted files. The visual matrix covers nine widths, two themes, compact/expanded charts, and selected/empty states. No page errors or failed first-party assets appeared in the browser suites. This is Chromium-based local verification only.

## Previous production release — 2026-09-24

The reviewed local site is live. Vercel CLI 60.0.0 returned `Error: Not authorized` for `deploy --prod`, although the same login could list the team and project, inspect the linked project, list deployments, and produce a 31-file dry run. Pinning the previously working CLI to **59.26.0** with the same account, link, Node 26.8.2 runtime, and working tree completed the production deployment. This isolates the practical failure to the CLI 60 deployment path in this environment; the exact internal authorization change is not established. The `@renovatebot/pep440` Node-engine warning also appeared with the successful CLI 59 run, so it was not the blocking condition. Keep manual commands pinned until a newer CLI release is verified.

- Deployment ID: `dpl_Eqs2aZYuK8JD82LDovRaPr2BkooM`
- Deployment URL: https://token-signal-28c9j2i6k-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/Eqs2aZYuK8JD82LDovRaPr2BkooM
- Production aliases: https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app
- CLI receipt: `READY`, target `production`; 31 deployment files downloaded by the build, including `data/` and `assets/`.
- Public parity: all 28 runtime/data/asset files returned 200 and matched local SHA-256 hashes on the deployment URL and both aliases (84 of 84 file comparisons).
- Exclusions: nine private/internal paths returned 404 on each host (27 checks), including `.env.local`, agent guidance, deployment notes, scripts, tests, source notes, `package.json`, `vercel.json`, and `.vercelignore`.
- Security: root, metadata, and an image on each host supplied `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` (nine response checks).
- Production runtime: 25 general browser checks (including a successful live GitHub refresh and standalone artifact), 22 chart checks, 9 connection checks, and 5 final interaction/accessibility checks passed against the deployment URL. No browser page errors or failed first-party requests were reported. The unchanged local source had previously passed 43 Node tests and syntax checks.

The published *bundled* pricing revision remains `07b7a3adcda253f76fc4daea6851c361c759420d` (2026-09-23, 264 entries). The live Refresh control also accepted the newer 2026-09-24 upstream snapshot with 266 entries during browser verification; that data was not adopted into the deployment package. This release includes the design, responsiveness, chart-focus, unmetered-ranking, and final interaction fixes described in the dated sections below. It was made from an uncommitted working tree; the base Git commit alone does not identify the deployed files.

## Pricing refresh and prior release — 2026-09-24

Latest checked upstream commit: `07b7a3adcda253f76fc4daea6851c361c759420d`. Local `data/points.json` matches it byte for byte: 264 entries, comprising 245 subscriptions and 19 API references. Since the September 22 snapshot, 50 rows were added and no rows removed. The pricing date is `2026-09-23`; benchmark evidence remains dated `2026-09-22`.

Current Intelligence v4.3 uses 646 scored catalogue variants supplied in upstream's published evidence and 52 reviewed mappings (51 of 60 served families covered). Grok 4.7 and the separate Qwen3.8 Max 0803/0902 variants have exact reviewed matches. Coding Agent v1.5 is a separate selector, with v1.4 mappings and legacy URLs preserved. The default source workload is 97% cached / 2.5% fresh / 0.5% output; Step Plan uses 85% / 14.5% / 0.5%. MiMo night estimates require 00:00–08:00 Beijing use and stay outside the default ranking.

Browser refresh rejects older pricing dates and changed benchmark versions before replacing data. The importer maintains separate v1.4/v1.5 maps, reports removed rows and additional economic changes, and rejects unreviewed new offers. `.vercelignore` now uses an explicit static-file allowlist for CLI uploads.

Local validation: 42 Node tests, 20 general browser checks with live refresh and standalone export, 21 chart checks, and 9 connection checks passed. JavaScript syntax, Python parse, the upload allowlist, and `git diff --check` were reviewed. These are local results; production behavior must be checked after upload.

On September 24, a production upload was attempted through the Vercel plugin with the connected account's default scope, project name `token-signal`, and all 31 allowlisted files from this working tree. The plugin returned `INVALID_ARGUMENT: McpServerError: Tool deploy_to_vercel not found` before accepting the package. Its `list_teams` call succeeded and found `fspersonal`, but `list_projects` returned no projects and `get_project` rejected the advertised `projectId` argument because its backend expects `idOrName`. These results point to a connector tool/schema mismatch rather than a site build or upload-size error. No deployment receipt was created, and no CLI upload was attempted.

The user then linked the project and ran Vercel CLI 59.26.0. Deployment `dpl_JAAjatCBbtNNR4zNiHfEFNfepUyj` reported Ready and assigned both `token-signal.vercel.app` and `token-signal-fspersonal.vercel.app`, but production verification found a broken upload: the root HTML, JavaScript and CSS returned 200 while every checked `data/*` and `assets/*` path returned 404. A CLI `deploy --dry --format=json` showed only 9 root files included. The `.vercelignore` directory negations `!/assets/` and `!/data/` did not include their contents. After changing them to `!/assets` and `!/data` and excluding the two upstream notes explicitly, a second dry run listed exactly 31 intended files (3,329,742 bytes), including all four data JSON files and 18 assets. It excluded `.env.local`, scripts, tests, review files, and upstream notes.

The user redeployed the corrected package to production as `dpl_8r4eWBjENckiMQa9TqGYrQjpDWyb` (`https://token-signal-dh84ou3tz-fspersonal.vercel.app`). CLI inspection reports Ready and both aliases: `https://token-signal.vercel.app` and `https://token-signal-fspersonal.vercel.app`. All 28 public runtime/data/asset files match local SHA-256 hashes on the deployment URL and both aliases. The expected excluded paths, including `.env.local`, scripts, tests, source notes, and deployment configuration, return 404. The root, data, and asset responses include `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. Production passed 20 general browser checks, 21 chart checks, and 9 connector checks, including all 15 provider filters, every referenced logo, CSV and catalogue downloads, share fallback, and live refresh. A chart-test wait for points after remote navigation was added after deployment; that test script is excluded from the public package. This receipt and runtime verification describe that earlier 264-entry release.

### Design pass before current release — 2026-09-24

The working tree now removes repeated helper copy from the explorer, chart, ranking, stats and footer. Detailed pricing and eligibility guidance remains available through Methodology. Nearby chart labels are limited to three on standard plots, and a pointer corridor keeps a visible callout reachable while the cursor crosses the plot. Tablet layouts give the chart a full-width row. The unmetered promotion stays visible but is unranked against measured token rates, displays as unmetered instead of claiming a finite $0 token rate, and does not drive the lowest-cost stat.

At that point, this pass had **not** been uploaded. The 43 Node tests, 24 general browser checks (including the standalone file), 21 chart checks, and 9 connection checks pass. A Vercel CLI dry run includes 31 intended files; it did not upload them. After manual deployment, repeat the public-file parity and production browser checks before recording a new receipt.

### Design/completeness review before current release — 2026-09-24

A follow-up design, completeness and responsiveness review fixed five issues and applied one polish item:

- Catalogue downloads in the footer disappeared below 1250px because a stale media rule hid the last footer column. They now stay reachable at phone, tablet and desktop widths, with a regression check at 390–1440px.
- The summary stats dropped the redundant `score` unit after the highest-score value.
- The offer detail dialog no longer renders a duplicated period after AA-estimated benchmark notes; the comparison heading lost a stray span.
- Chart point tooltips named the measure “Intelligence” regardless of benchmark; they now follow the active measure (Intelligence vs. Coding score), with a regression check.
- The “Current offers” quick view stayed highlighted while filters it would reset were off-default (restricted/dated offers, best-option, confidence, scenario, sort). It now tracks every control it resets.
- Invalid min>max ranges now explain the empty result directly instead of only marking the hidden filter panel; appearance is applied by a small pre-paint script so light-theme devices no longer flash the dark default.

Local validation: 43 Node tests, 24 general browser checks (including standalone), 21 chart checks, 9 connection checks, JavaScript syntax checks and `git diff --check` pass. At that point, this follow-up had **not** been uploaded; the current release above now includes it.

### Final interaction and accessibility review before current release — 2026-09-24

The final review reproduced and fixed five additional interaction/accessibility defects:

- A failed delayed refresh restored filters, comparison selections and allowance depth from before the request, discarding edits made while waiting. The rollback snapshot is now captured immediately before data mutation; network or validation failures leave the current view intact.
- Toggling comparison rebuilt the ranking rows and lost keyboard focus, including the return target of an open detail dialog. Comparison now updates the existing rows and restores a useful focus target when a tray item is removed.
- Dialogs had no accessible name. Each now references its current visible heading, including when nested dialog content changes.
- Opening chart details removed the focused callout before recording the dialog return target. Closing details now returns focus to the corresponding persistent chart point.
- Filter disclosure state became incorrect when resizing across the desktop/mobile breakpoint. It now follows actual panel visibility.

Remaining Intelligence-specific quick-filter and range-error copy now uses neutral score wording so Coding mode is described correctly. Five focused regression checks in `scripts/check-final-review.mjs` failed before the fixes and pass afterward. The chart suite also asserts pointer-opened dialog return focus before separately testing pointer-only cleanup.

Final local results: **43 Node tests, 25 general browser checks (including real GitHub refresh and standalone), 22 chart checks, 9 connection checks, and 5 final-review regressions passed**. No page errors or failed first-party requests were recorded. JavaScript syntax and `git diff --check` passed. The standalone file was rebuilt, and the final Vercel dry run includes 31 files with secrets, agent guidance and test scripts excluded. Dark/light renders and mobile/tablet chart layouts were inspected. This is Chromium-based local verification, not production or cross-browser proof.

The real refresh returned **266 entries dated 2026-09-24**, with 51 of 61 model families matched. This exposed a stale hard-coded coverage assertion, which now derives the expected coverage from the fetched snapshot and reviewed mappings. This review did not adopt that newer snapshot on disk: the bundled data remains revision `07b7a3adcda253f76fc4daea6851c361c759420d`, dated 2026-09-23, with 264 entries. A data adoption requires a separate economic/offer review.

No upload was performed during that review. The later deployment and production verification are recorded above.

### Manual upload (Fish or Bash)

The directory is already linked to `fspersonal/token-signal`. For future updates, inspect the deployment manifest before uploading:

```sh
cd /home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source
npx --yes vercel@59.26.0 deploy --dry --format=json
npx --yes vercel@59.26.0 deploy --prod
```

Review the actual manifest before upload: the October 1 release has 32 files, including 29 public files, but the count can change with an intentional asset or data-file change. Require the complete runtime/data/assets and the intended configuration files, with private and internal files excluded.

If the local link or login is ever lost, `npx` downloads the CLI to your user cache; no global installation or sudo is needed. Recreate them with:

```sh
cd /home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source
npx --yes vercel@59.26.0 login
npx --yes vercel@59.26.0 link --project token-signal
```

During linking, select the account/team that owns the existing `token-signal` project (historically `fspersonal`). The source directory contains `index.html`, `vercel.json` and `data/`; use this directory rather than its parent or the standalone HTML file. If asked for settings: framework **Other**, no build command, output directory **.**. This static site has no runtime dependencies or secrets. Linking saves `.vercel/project.json` locally. Subsequent uploads only require `deploy --prod` from this directory.

After deployment, check the published metadata:

```sh
curl --fail --silent --show-error https://token-signal-fspersonal.vercel.app/data/meta.json | python3 -c 'import json,sys; m=json.load(sys.stdin); print("Commit:",m["commit"]); print("Pricing date:",m["pricingDate"]); print("Entries:",m["pricingPoints"])'
```

For the September 28 release, expected commit: `5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d`; pricing date: `2026-09-28`; entries: `267`. This verifies data provenance only. Full production verification also requires file parity, exclusions/security headers, and browser/chart checks against the production URL. Recheck these values when a later release adopts new data.

References: [link](https://vercel.com/docs/cli/link), [deploy](https://vercel.com/docs/cli/deploy), [upload exclusions](https://vercel.com/docs/deployments/vercel-ignore).

## Previous refresh — 2026-09-20 (local; publishing blocked)

The September 20 working tree adopted upstream revision `202b04a2a68f1b633f7ec21e349ad0b4722f4ead`, whose dataset declares snapshot date `2026-09-11`. It contained 202 entries: 188 subscriptions and 14 metered API references. Compared with the previous release, 18 entries were added, four retired DeepSeek subscription entries were removed, and six Kimi prices changed. Existing versioned Intelligence catalogues and mappings remained preserved.

The data importer now accepts the explicitly unmetered, dated SWE-2 promotion without inventing a finite allowance. Its subscription fee and qualified upstream expiry remain visible; finite allowance charts omit it. Devin subscriptions use Devin as seller while retaining the model developer identity. New offer terms were reviewed against the pinned upstream evidence.

Local checks: 38 unit tests, 19 browser checks, 21 chart checks, standalone export, and a focused SWE-2 browser check passed. The browser suites cover desktop and 320/390px layouts, chart interactions, benchmark migration, embedded data, and zero page or first-party asset errors.

Publishing was attempted through the connected account's default scope with `name: token-signal`, `target: production`, no explicit `teamId`, and the 30-file allowlisted package. The connector returned `McpServerError: Tool deploy_to_vercel not found`. No deployment receipt was produced and no alternative deployment route was attempted.

Production was checked separately and still serves revision `043894d8e26f21898db2e1f38c0262a2973be7d9`, snapshot `2026-09-09`, 188 entries. The September 10 receipt below describes that historical release, not the current working tree. A new release still requires deployment, complete public-file SHA-256 parity, exclusion/header checks, production browser/chart suites, and a new receipt.

Deploy with the connected Vercel account, project `token-signal`, omitting explicit teamId. Explicit teamId previously caused permission errors; the default account scope worked. Keep the user's public-access setting unchanged.

Static files: index.html, app.js, model.js, chart.js, styles.css, favicon.svg, vercel.json, .vercelignore, data/points.json, data/meta.json, data/aa-catalogue.json, data/aa-catalogue-v4.2.json and assets/*.
No build step or secrets. Do not deploy temporary mobile QA wrappers, review images, conversation exports, or source archives (.vercelignore covers Image*.jpeg, token-signal-conversation.md, token-signal.html).

Validation: `node --test tests/*.test.mjs` (36 model/geometry/motion checks); `node --check` on each of app.js, model.js and chart.js; browser suites `scripts/check-browser.mjs` (19 checks) and `scripts/check-chart.mjs` (21 checks, including standalone when `STANDALONE_PATH` is set). Browser inspection on desktop and 320/390px frames. Verify deployed source/asset responses and runtime before claiming completion.

## Layout and motion pass — 2026-09-10 UTC

Centered the header navigation with a three-column grid (measured 0.00px from viewport center at 1251–2560px), synchronized the section highlight and `aria-current` with hashes/Back-Forward and made URL rewrites preserve the current hash. Filter checkbox rows are an 18px/12px two-column grid with 44px targets; the Clear focus control and focus status now reserve their space so pinning/clearing move the plot 0.00px.

Nearby chart exploration now separates pointer targets from rendered positions: a single animation loop advances the overlay with frame-rate-independent exponential steps (tau 50ms, 12px/60Hz-frame travel cap), stable selection with exit hysteresis, challenger dwell and direct-hover priority, continuation-based label placement, and fade-reposition for blocked paths. Pins survive resize/expansion when plotted data is unchanged; reduced motion snaps without gliding or fades.

Verification: 36 unit tests, 19 browser checks, 21 chart checks (including touch pinning at 390px and standalone), JavaScript syntax checks, Python compilation, and `git diff --check` pass.


## Final production check — 2026-09-10 UTC

Published the current working tree to production through the connected account, without an explicit `teamId`, and kept the existing public-access setting unchanged.

- Deployment: `dpl_9aWS61VRzxvF3CVf6FERnpXLDtGs`
- Deployment URL: https://token-signal-htbxh073h-fspersonal.vercel.app
- Production alias: https://token-signal-fspersonal.vercel.app
- Inspector: https://vercel.com/fspersonal/token-signal/9aWS61VRzxvF3CVf6FERnpXLDtGs
- Final live status: Ready in practice; both the deployment URL and production alias served HTTP 200 with the deployed package before verification. The connector's team-scoped `get_deployment` status endpoint returned 404 for both the team ID and slug, so no separate API status payload was available.
- Package: 30 files submitted (28 public files plus `vercel.json` and `.vercelignore`). All 28 public runtime/data/asset files match the local SHA-256 manifest byte for byte. Vercel consumes `vercel.json` as configuration and returns 404 for its public path.
- Exclusions: `scripts/`, `tests/`, `node_modules/`, review images, conversation exports, `DEPLOYMENT.md`, and upstream source notes returned 404; no excluded artifacts were published.
- Security: production responses include `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Production browser checks: 19 passed, including navigation hash state, Back/Forward behavior, URL-preserving filters, checkbox geometry, responsive 320/390px layouts, `benchmark=current` migration, default benchmark state, Anomaly Co artwork/provenance, standalone behavior, and no page errors or failed first-party assets.
- Production chart checks: 21 passed, including collision safety, pointer jitter stability, label pinning, touch behavior, reduced motion, responsive widths, standalone behavior, and no page errors or failed first-party assets.

This release includes uncommitted working-tree changes based on f6e7a37; it is not represented by that commit alone.
