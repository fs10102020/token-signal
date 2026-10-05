# Token Signal: Design and Repository Handoff

Prepared October 2, 2026 after the compact UI and preset-bar release. This document explains the decisions a future agent should preserve. Read the current source and deployment record before treating dated counts, revisions or receipts as current.

## Start Here

1. Read [AGENTS.md](AGENTS.md) for repository instructions, this handoff for design intent, [README.md](README.md) for product/data context, and the first section of [DEPLOYMENT.md](DEPLOYMENT.md) for release status.
2. Check `git branch --show-current` and `git status --short`. This checkout has substantial uncommitted and untracked work, including runtime files. Preserve it. A Git commit alone does not describe the published application.
3. Read `data/meta.json` for the adopted pricing revision and benchmark provenance. A browser Refresh, a locally adopted snapshot and a published bundle are three different states.
4. Make the requested implementation before launching a broad audit. Add a focused regression for a demonstrated defect, complete the relevant checks, then report what changed and what remains unverified.

Authoritative checkout:

```text
/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source
```

The branch at handoff is `codex/chart-focus-data-refresh`. No commit was created for the latest release. This handoff is a documentation-only follow-up; it does not change the public application or require another upload.

## Verification state — 2026-10-03

Tooling: `npm run preflight`, `npm run verify` (14 serial suites under a lock,
artifacts in `qa/`), `npm run verify:production` (public-file SHA-256 parity,
root equality, exclusion probes, headers, compression, integrity manifest,
optional runtime suites) and `npm run release` (staged upload, candidate proof,
promotion, alias proof, receipts, rollback; dry unless `--execute`). Pinned
tooling: Node 26.10.0, Playwright 1.63.0, Vercel 59.26.0, axe-core 4.13.0.

New verification:

- `check-a11y.mjs` — axe across themes/accents/dialogs/responsive states with
  zero findings, keyboard journeys with focus rings, ARIA snapshots, focus
  restoration, token contrast, forced colors/increased contrast, reflow.
- `check-engines.mjs` — Chromium 153 and Firefox 155 across widths, themes and
  chart sizes. WebKit needs system libraries this host cannot install; it is
  reported as an unverified gap.
- `check-performance.mjs` — 4× CPU / 1.6 Mbps / 150ms profile against a
  gzip-negotiating server, three cold loads, render marks, DOM count and 20%
  median-regression checks against `review/performance-baseline.json`.
- `check-motion-performance.mjs` — dock frame/main-thread/layout/idle sampling
  at normal and 4× CPU against `review/motion-baseline.json`.
- `tests/catalogue.test.mjs` — saved-fixture AA parser regressions.

Data integrity: `data/integrity.json` hashes points, metadata and the three
catalogues. The app verifies it before the first render (a mismatch blocks with
a specific message), preflight re-checks it, and production verification
compares every listed file against the remote bytes. Adoption runbook:
`docs/data-update.md`; snapshots live under `data/snapshots/` (six retained,
older archived, never deployed). GitHub Actions is account-blocked; the local
pipeline is the release path. Orca 50.3 evidence and its limits are in
`review/a11y-2026-10-03/`.

## Product and Design Intent

Token Signal is an English comparison tool for AI subscriptions. Users compare monthly fees, effective token costs, usable allowances, benchmark scores, eligibility and confidence. The working explorer is the first screen. Treat it as an analytical tool used for scanning and repeated filtering.

The user has repeatedly asked for a concise default view, less empty space and direct copy. Keep the comparison facts visible: units, active benchmark version, fees, allowances, missing scores and eligibility badges. Put longer workload assumptions, methodology, source evidence and configuration caveats in offer details or Methodology. Avoid restoring repeated explanatory subtitles and footnotes across the page.

Compactness comes from grouping, alignment, spacing and removing duplication. Keep action targets, keyboard focus, readable values and responsive wrapping. Do not force a desktop row onto a phone or reduce targets to make it fit.

Use the existing native controls, inline icon symbols, CSS tokens and DOM helpers. The application has no runtime framework or package dependency. Add an abstraction or dependency only for a demonstrated need; preserve the separation between calculations and rendering.

The original eight-skill review covered copy, UI craft, layout, typography, interface design, accessibility, web quality and implementation simplicity. Its accepted changes are implemented. Those reviews are historical context, not standing authorization to rerun eight agents or redesign unrelated parts of the application. If the user requests a particular agent model, honor that model and verify its effective runtime identity.

## Layout Decisions

### Explorer Header

The explorer header spans the page content frame, independently of the filter sidebar. Its wide arrangement is title left, quick-view presets aligned to the graph, and Filters / Share view / Refresh actions right. The six presets belong inside this bar, not in a separate band beneath it.

Presets are not viewport-centered. Their right edge aligns with the right edge of the "Intelligence vs. cost" panel, computed from `--graph-inset`: the efficiency panel's share of the results column plus its grid gap. The inset is defined on `.explorer` and re-derived at every breakpoint that changes `--sidebar-width` or `.chart-grid` (1101–1250 is one column, 951–1100 is 1.3fr/1fr, 761–950 and ≤760 are one column; a collapsed sidebar drops the sidebar term so the inset tracks the full-width graph, and an expanded chart resets it to 0). Keep that formula in sync when chart ratios change; the alignment matrix in `check-topbar-presets.mjs` is the regression that catches drift.

Above `87em` the header is always one row: the title is content-fit and does not shrink, and the toolbar is taken out of flow (`position:absolute`) so the chip row's right edge does not depend on the toolbar's width. When the graph inset leaves the scroller narrower than its chips — including a collapsed sidebar at 1393–1494px — the scroller absorbs the shrink and scrolls instead of wrapping. At or below `87em` the presets take their own full-width row with the same inset as end padding. The row never wraps: chips keep their size and scroll horizontally (hidden scrollbar), and the first chip keeps an `auto` start margin so the row right-aligns when it fits and stays reachable from the start when it overflows. On an expanded chart the toolbar returns to flow on the same single row; the header's 16px column gap keeps a visible separation (regression floor 2px) between the preset scroller and the toolbar, so they never touch.

The latest regression verifies the 40px single row at 1440, 1524 and 1920px in both filter states, the expanded-chart toolbar gap, plus the 16-width alignment and scroll matrix. Narrow and enlarged-text arrangements may use multiple rows, but the chip strip itself stays one scrollable line.

### Panel and Ranking Headers

Individual panel titles align to their own panel. Chart color/label controls and expand/compact action sit beside the chart title. Allowance metric modes sit beside the allowance title as a pressed-state segmented control. Filters and Reset share their header.

The Value ranking header keeps the result count inside a `.ranking-title` group with the heading (count beside the title at every width), then the simplified `Value: ● Great ● Okay ● Bad` legend as a header sibling — right-aligned before the controls on wide panels, flush right under the `32em` container query — and the view/sort/CSV controls last. At phone widths the controls take their own centred full-width row while the count and legend stay on the title line. Preserve fixed CSV target dimensions; long titles, native select text and enlarged fonts must wrap without colliding with the count or neighbouring controls.

Hidden-scrollbar strips stay mouse-operable on desktop: `bindHorizontalPanners()` maps wheel to horizontal scrolling only while the strip can move (then the page scrolls), pans on a fine-pointer drag past a 4px threshold, and toggles `can-left`/`can-right` edge fades; touch and pen keep native panning. The phone chart header shares the title line by moving the option labels under compact select boxes (4.6em at 14px) and shrinking the expand button to the same 32px-tall line, all top-aligned so the boxes sit level; the decorative title icon hides at ≤430px, the footer keeps its 40/44px tap floor, and at 320px the controls may wrap below. The floating card's dock tab is hidden outside the wide-aspect media query, and the footer appearance selects share the chart selects' padding and radius.

### Spacing and Density

The compact pass uses 16px explorer vertical padding, 16px layout/panel gaps, 12px header-to-content spacing, 8px vertical panel-header padding, 10px vertical desktop ranking-cell padding and 8px vertical footer padding. Mobile ranking rows use 12px vertical padding. Prefer these existing rules to layers of override CSS.

The filter sidebar is deliberately dense: 10px panel padding, 7px between fields, 4–5px label gaps, 40px desktop control floors (`--control`), 8px checkbox rows with 2px gaps, and a 210px sidebar (200px at ≤1250px). Touch and ≤760px layouts restore the 44px floor through `--control`. The 761–1100px filter grid uses `gap: 10px 12px` with zero field margins so rows never double-space.

Allowance rows have a natural 12px gap. The allowance panel does not stretch its five rows to match the taller chart. Expansion remains five rows at a time, with More / Fewer / Collapse controls and preserved focus behavior.

The chart selection area reserves at least 96px on desktop and 152px on phones. Selection or clearing must not shift the plot. Larger content can use additional space when necessary.

### Footer and Mobile Layout

The former global top navigation is a document-flow footer. It contains brand, Methodology, appearance, sources, score coverage and catalogue downloads in one compact desktop row, with centered wrapping on smaller screens. The redundant Explorer / Value landscape jump links were removed; their section anchors still work.

The explorer's action/preset top bar is separate from this metadata/footer group. Do not move appearance and source controls back to a large page header when adjusting the explorer bar.

At 761-950px the chart uses a full-width row. Narrow screens use ranking cards while retaining fee, cost, score and active-use allowance. Missing and unmetered values stay explicit. The fixed mobile summary and comparison tray have measured overlay clearance so focused footer and ranking controls remain visible.

## Chart Interaction

The scatter plot uses SVG. `app.js` renders and handles selection; `chart.js` supplies static label placement and directional keyboard navigation.

- Hover highlights a fixed point. Click/tap or keyboard selection populates a stationary panel below the plot.
- Preserve Clear selection, arrow navigation, Enter for details, Space selection, Escape, Home/End behavior, overlap choosing and focus restoration.
- Selection is transient and excluded from share URLs. Filtering away a selected option clears stale selection content.
- Label modes are None by default and static Frontier. Old `labels=nearby` and `labels=all` links migrate to None.
- Value colors show relative token-price tiers. Split colors identify model company and subscription plan; identities stay stable across sorting/filtering and have an accessible color key.
- Optional API references follow benchmark score limits, but ignore subscription fee, provider, usage and confidence filters. Keep that distinction in Methodology.
- Do not restore moving hover callouts, pointer corridors, distance fading, drifting points or a perpetual animation loop. An idle chart should have no recurring frames.

## Floating Statistics Card

The current-selection overview floats only on viewports at least 761px wide and at least 4:3 in aspect ratio. Narrow and portrait layouts retain document-flow statistics and the mobile-summary path.

The card behaves like a freely placed PiP overlay: dragging, momentum and elastic edges, then a resting position anywhere within bounds. Docking is release-only: the pointer must be released with at least 24px of the card past a horizontal viewport edge after moving toward that edge. Dragging back inside before release cancels eligibility, a mid-screen throw never docks, and post-release momentum can settle or rebound but can never initiate docking. A qualifying release docks the card into a 40×112 tab flush to that edge (a 6px gutter keeps it clear of the scrollbar). The docked tab shows a centered inward chevron; clicking it, pressing Enter/Space, or pressing Home expands the card back to its clamped pre-dock position. `End` on the handle docks to the nearest side and moves focus to the tab; `Home` on either control undocks and resets to the bottom-right default.

Position, dock side and the restore position are stored locally under `ts-stats-card` as `{x, y, docked, restore}`, never in a share URL. The comparison tray reduces the card's available lower edge for both states. Bounds use `document.documentElement.clientWidth/clientHeight`, not `innerWidth/innerHeight`, so the card and tab never sit under a classic scrollbar; the expanded card keeps a 12px margin.

Dragging belongs to the handle; the statistics body remains click-through. Pointer moves are batched into one write per animation frame, card size and bounds are cached and refreshed on shell/document/tray changes instead of read per frame, and pointercancel/lostpointercapture settle safely without docking. Preserve keyboard movement, bounds on resize, and reduced-motion behavior (which places and docks immediately).

Docking and undocking animate with a 280ms transform/opacity transition on `.stats-card` (no width/height morph) while the handle/stats/dock content crossfades; `prefers-reduced-motion` snaps instantly. Inertia uses fixed 1/120s sub-steps so it is frame-rate independent and settles well inside 1.2s; when a card is in bounds it glides on friction and when past an edge it springs back. Layers are promoted only during motion and all work stops when settled, interrupted, hidden or outside the breakpoint. `.stats-shell` uses a direct inline transform (the head script's `--stats-x/--stats-y` still cover the pre-paint state), and `data-stats-docked`/`data-stats-ready` gate the tab and first paint. The document-element ResizeObserver plus a one-shot load snap catch a classic scrollbar appearing without a window resize event.

The compact pass doubled the grip from 56px to 112px, created a full-width control strip, aligned its corners with the card and gave the card a continuous accent border. Hover/drag treatments follow the entire card edge. Keyboard focus outlines the whole card, not a rectangle around the handle alone. Check all five accents in both themes.

### Ranking, filters and panel headers (2026-10-03)

Value-grade colors (`--ok`/`--warn`/`--bad`, neutral `--text` when unmetered) belong on the model name, matching the original design; the effective-cost value stays plain text. Keep the screen-reader grade description on the cost cell. (Review correction 2026-10-03: the accent-shade name coloring was reverted.) The monthly-subscription group heading, provider heading and confidence heading are visually removed but remain in the DOM as accessible names; the price inputs use visible `Min USD/mo` and `Max USD/mo` labels with the `$` prefix retained.

When the two chart panels sit side by side, their headers share `min-height: calc(var(--control) + 22px)` and vertically centered contents so the title and control centerlines match within 0.5px; stacked layouts and the expanded chart keep natural header heights, and enlarged or wrapped content may exceed the minimum. The outer header-to-panel edge alignment (below 0.02px) must not regress.

### Saved views and watchlist (2026-10-03)

Saved views and the watchlist live under `ts-views` (version 1) and never enter share URLs. `views.js` holds the pure helpers: `sanitizeFilters` keeps only known typed keys and coerces primitives for string defaults, `sanitizeStore` repairs records and caps counts, `parseImport` rejects wrong versions or empty files before storage is replaced, and `exportStore` writes a versioned file with an `exportedAt` stamp. The ranking exposes one star per row plus one in the detail dialog, both with `aria-pressed` and accessible names; the dynamic Watching chip shows a count badge and filters ranking, stats, bars and chart, with a note when watched offers are no longer in the snapshot. The toolbar Views dialog lists, applies, deletes, exports, imports and two-step-clears saved filters. `npm run verify` includes `scripts/check-views.mjs` (8 checks) and `tests/views.test.mjs` (7 tests); `scripts/build-standalone.py` embeds `views.js` after `model.js` and before `app.js` with its import stripped.

### PWA, offline and sharing (2026-10-04)

`sw.js` derives its cache name from the released data hashes in `data/integrity.json`, downloads the whole release during install, keeps the previous cache if that fails, and only removes it after activation. Shell files (`index.html`, CSS, JS, icons, manifest) are served cache-first and revalidated in the background with `cache:'reload'`, so a runtime-only release that leaves the data hashes (and cache name) unchanged still reaches returning clients on the next load; data files stay cache-first because they only change with a new cache id. `tests/sw.test.mjs` drives the install/activate/fetch handlers in a VM harness and locks this contract. The page registers it solely with `location.protocol.startsWith('http')`, so the standalone edition never registers a worker or keeps a manifest link; the builder strips both tags. Updates are opt-in through the Offline data dialog, which also reports the snapshot/download dates and can clear caches and unregister the worker; `navigator.onLine` disables upstream Refresh. Sharing writes `v=1` URLs through `queryFor`; watchlists and saved views stay device-local, the share dialog offers a filters-only link plus a watchlist JSON export when a watchlist exists, and links beyond 8,000 characters fall back to a view-file export. `scripts/check-offline.mjs`, `scripts/check-screenshots.mjs` and the expanded `check-views.mjs` cover these paths. The full local runner is now 17 suites.

## Typography, Color and Accessibility

Typography uses the existing Inter/system sans stack for body/headings and a system monospace stack for numeric and technical labels. Main title size is 20px; compact panel titles are generally 16px. Use tabular numerals for changing statistics, ranking metrics and pagination. Detailed reading paragraphs have a 60ch cap without narrowing comparison grids and tables.

Theme mode is System / Light / Dark, with Blue / Lime / Teal / Violet / Amber accents. Preferences are device-local under `ts-theme-mode` and `ts-theme-accent`. They stay outside share URLs. Theme switching paints the new palette without animating through unreadable intermediate colors.

Reuse semantic tokens such as `--text`, `--muted`, `--line`, `--accent`, `--ok`, `--warn` and `--bad`. Light accents split roles: `--accent` is the readable text/focus shade (≥4.5:1 on `--panel`, `--panel2` and the selected-row tint) and is used for links, focus rings, chip text and chart accents; `--accent-fill` is the vivid shade used by the brand mark, allowance bars, slider/checkbox accents and `.button.primary`, with `--accent-fill-ink` for text on it and `--accent-boundary` drawn wherever the fill alone cannot reach 3:1 against its surface (bar fill and primary buttons). Blue is `#2457e6`/`#1261ff`, lime `#507800`/`#82bd12`, teal `#007568`/`#009e87`; violet and amber keep a single vivid fill with a darker boundary (violet `#6d28d9`, amber `#bf400c` text and fill `#c2410c`). Dark theme keeps fill=accent. `check-browser.mjs` asserts rendered contrast and that rendered fills equal the fill token. The light selected-row tint is 4%; a prior stronger tint caused grade-text contrast failures. Verify text against its actual selected/tinted background, not only a plain white panel. Provider logos have neutral theme-specific outlines.

Corner radii come only from `--radius-lg` (surfaces: panels, dialogs, filters, compare tray, floating card), `--radius-md` (controls and medium marks), `--radius-sm` (pills/tabs/badges), `--radius-xs` (flags/swatches) and `--radius-pill` (bars/grip); `check-polish.mjs` verifies computed values and rejects any raw pixel radius. The docked floating card keeps rounded corners on every side, and the footer carries no AA catalogue downloads — the three links live in the Score coverage modal, reachable at 390–1440px.

Accessibility behavior is part of the implementation:

- Preserve named controls, native inputs/selects, grouped modes, pressed/expanded states, visible focus and 40px action/label targets on fine-pointer desktops (44px on coarse pointers and ≤760px).
- Range errors identify each affected field through invalid state and an associated description. Correction removes only attributes managed by validation; existing descriptions survive.
- Unscored exclusions explain score-range/frontier restrictions without discarding the user's saved choice.
- A stable polite results region announces user filtering, sorting, presets, budgets, reset and pagination. Continuous input is debounced 300ms; initial rendering and unrelated appearance/chart/comparison changes remain silent there.
- Dialogs use accessible names and return focus to a usable invoker or fallback. Sticky dialog top padding belongs to the sticky header so scrolled content cannot appear above Close. Status feedback remains below it.
- Preserve text enlargement, text-spacing stress, RTL containment, reduced motion, touch behavior and overlay clearance. Do not make the table itself a constantly announcing live region.

## Repository and Runtime

| File or directory | Responsibility |
| --- | --- |
| `index.html` | Semantic page structure, controls, inline icon symbols, footer, summary and dialogs |
| `styles.css` | Theme tokens, component styling, responsive layout, chart/overlay/focus rules |
| `app.js` | Browser state and events, rendering, chart interactions, comparisons, dialogs, refresh/share/downloads |
| `model.js` | Validation, normalization, benchmark registry, offer conditions, economics, filtering/ranking, URL state and CSV |
| `chart.js` | Pure static-label geometry and directional point-navigation helpers |
| `data/points.json` | Adopted upstream pricing payload |
| `data/meta.json` | Pinned source revision, offer terms, benchmark/mapping archives, provenance and identity colors |
| `data/aa-catalogue*.json` | Current and preserved benchmark catalogue snapshots |
| `assets/` and `favicon.svg` | Bundled artwork; preserve model-developer and seller identity |
| `scripts/update-pricing.mjs` | Dry-run pricing importer; reviewed adoption requires `--write` |
| `scripts/catalogue-aa.py` | AA catalogue extraction/version verification and reviewed exact-slug updates; this script writes files |
| `scripts/build-standalone.py` | Generates the separate single-file edition in the parent directory |
| `tests/` | Node unit tests for model and chart helpers |
| `scripts/check-*.mjs` | Browser, interaction, geometry, source/data and diagnostic performance checks |
| `review/` | Internal implementation reports, dated release receipts and machine-readable proof |
| `.vercelignore`, `vercel.json`, `package.json` | Deployment allowlist/headers and small local command metadata |

`app.js` reads URL-backed view state, initializes device appearance and the floating card, loads `/data/points.json` and `/data/meta.json`, validates both, normalizes the dataset, binds controls and renders. Failed initial loading has explicit visible errors.

`apply()` synchronizes controls, updates the URL and renders. `selectRows()` returns filtered rows, the pre-frontier base, frontier membership and value grades. Keep calculations and eligibility in `model.js`; derive ranking, bars, details, comparison and CSV from the same model helpers. Escape source-derived text before inserting HTML.

Share URLs include filters, usage, sorting and chart/allowance options. Appearance, floating position, selected chart point, comparison choices and pagination remain outside those URLs. Comparison is limited to three choices; pagination uses 12 rows. Do not recreate focused comparison controls unnecessarily.

The site uses root-relative runtime/data/asset paths. Serve this directory as the root, not its parent. `package.json` has no runtime dependencies; the existing `node_modules` is test tooling and excluded from deployment.

## Data and Economics Safeguards

Pricing originates from [FeiZhuLulu/real-api-pricing](https://github.com/FeiZhuLulu/real-api-pricing). The handoff snapshot is revision `35b06e01ea25dd0ee0d34cf43e4654042c286f84`, dated October 1: 318 entries, comprising 299 subscription combinations and 19 API references. The release's default view contained 252 matching offers. Evaluation dates and future data changes can alter that result.

AA Intelligence v4.3.2 is the default, with 689 catalogue variants and 64/74 served model families matched. Intelligence v4.3, v4.2 and v4.1.1, plus Coding Agent v1.5 and v1.4, remain separate. Missing scores stay missing. Preserve exact reasoning/harness/effort configurations, estimated-score flags and inferred-alias warnings. No fuzzy matching or cross-version score fallback.

The seller/provider and the model developer/company are separate identities. Allowances can be alternative uses of one shared subscription pool; never add them as independent benefits. Effective subscription token cost is monthly fee divided by the allowance used, while metered API rates do not change with the usage slider. Value grades are thirds of distinct comparable token costs in the current selection, not model-quality judgments; tied prices receive tied grades.

Preserve these terms in filters, details, comparisons and exports:

- Eligibility, geography, dates, legacy pricing, data-sharing requirements and evidence confidence.
- Workload/caching assumptions, allowance periods, currency conversion and raw-versus-normalized totals.
- GLM midpoint as the default scenario; peak/off-peak alternatives remain explicit. MiMo Beijing-night estimates are opt-in; daytime is default.
- Unmetered promotions retain their monthly fee and conditions. They have no finite allowance bar and cannot win lowest finite cost, numeric comparisons or frontier placement. Token-value sorting places them after comparable finite rates.
- Contributor/new-customer language does not establish an introductory discount. Require reviewed structured offer terms. The current Introductory preset intentionally has an empty state.
- Annual prices are monthly equivalents requiring upfront payment, not introductory discounts. Factory multiplier estimates share a seller pool; Kimi/MiMo international fees can have China-derived allowances. Retain those limitations.
- API price evidence is labeled Source evidence; subscription allowance evidence remains distinct. A pricing snapshot date is not the date every quota was measured.

For adoption, run `node scripts/update-pricing.mjs --commit main` to inspect additions, removals and changed economics. Review new `offerTerms` and source evidence before `--write`; preferably pin the reviewed full commit SHA for that write. The importer rejects unreviewed offers and preserves archived Intelligence maps. AA extraction is a separate operation and requires a separate review.

Browser Refresh fetches a pinned GitHub payload after resolving main. It validates before replacing memory, keeps current reviewed AA metadata, and rolls back on failure. It captures the latest user view immediately before mutation so edits made during a network wait survive rejected refreshes. Refresh never writes repository files or redeploys the site.

See [the October 1 data review](review/release-2026-10-01-data/data-review.md) for adopted economic changes and source limitations. `AUDIT.md`, `PLAN.md`, `REDESIGN-REVIEW.md` and `STYLE-REVIEW-2026-09-28.md` contain older checkpoints; use their dates rather than assuming they describe the latest data or UI.

## Verification Workflow

Use an available port and only stop a server/process you started. No installation or app build is needed to serve the site:

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Run static and unit checks after code/data changes:

```sh
node --check app.js
node --check model.js
node --check chart.js
node --test tests/*.test.mjs
git diff --check
python3 scripts/build-standalone.py
```

Run browser suites serially on this host. Use the existing Playwright installation and `/usr/bin/chromium`; `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` accept existing alternate locations. Give each run a fresh `QA_OUTPUT` outside the public package. The example paths below should be replaced for a later run so earlier evidence is preserved.

```sh
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-browser STANDALONE_PATH="$PWD/../token-signal.html" node scripts/check-browser.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-chart STANDALONE_PATH="$PWD/../token-signal.html" node scripts/check-chart.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-connections node scripts/check-connections.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-final node scripts/check-final-review.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-float node scripts/check-float-card.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-redesign node scripts/check-redesign.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-polish node scripts/check-polish.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-data node scripts/check-data-refresh.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-compact node scripts/check-compact.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-handoff-presets node scripts/check-topbar-presets.mjs
```

Rebuild the standalone after any HTML/CSS/JS/data/embedded-asset edit, including a small change after broad QA. The builder transforms exact source snippets to embed data, modules and logos; initialization/import/path refactors can break those transformations. Verify the generated file in the general and chart suites, not only that the builder exited zero. Its output is `../token-signal.html`; hosted sharing differs from file-mode sharing.

Use `LIVE_REFRESH=1` for a separate real upstream refresh check. Mocked network failures, live refresh, local adoption and bundled production parity prove different behaviors. `check-chart-performance.mjs` is a separate 24-run timing diagnostic; run it without other browser workloads. Its timings are host measurements, not field Core Web Vitals or retry-until-green gates.

For UI defects, reproduce the reported viewport/scroll state and add a regression that fails before the fix. Measure bounds and inspect screenshots at desktop, tablet, 320/390px and enlarged text. Do not weaken assertions to pass. The cleanup check warms one interaction cycle for bounded browser caches, then retains the existing retained-node tolerance and exact connected-node equality.

Documentation-only work needs link/path/command checks and `git diff --check`, not another full browser run. Keep raw accepted evidence separate from failed/intermediate diagnostics.

## Release Status and Procedure

The latest verified release at handoff is `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`, created October 2 at 01:20:47 EDT / 05:20:47 UTC. Its immutable URL is https://token-signal-ik58ishu5-fspersonal.vercel.app; aliases are https://token-signal.vercel.app and https://token-signal-fspersonal.vercel.app.

The package has 33 allowlisted files, including 30 public files, five data files and 19 assets. Only `app.js`, `index.html` and `styles.css` changed from the preceding production release. Pricing, mappings and artwork stayed unchanged. All package hashes still matched the receipt when this handoff was prepared.

Accepted evidence: 41 Node tests and 117 local browser checks, including the rebuilt standalone; 115 production checks across all ten suites, including live Refresh. Production count excludes three standalone checks and adds one live-refresh check. Coverage includes 72 responsive renders, 72 ranking width/text/sort cases, 28 allowance states and the compact/preset regressions. SHA-256 parity passed 90/90 on the immutable URL and both aliases, plus three root hashes, 54 exclusion 404s and nine security-header checks, repeated after runtime QA.

Read [the release report](review/release-2026-10-02-compact/release-report.md) and [machine-readable proof](review/release-2026-10-02-compact/verification.json). Earlier local reports retain their original checkpoint statuses; the release record establishes subsequent publication. These results are dated evidence, not automatic validation of future edits.

Deployment requires current user authorization. Confirm `.vercel/project.json` without printing credentials, then verify the actual CLI account/project. The linked target at release was `fspersonal/token-signal`, project ID `prj_PGuM1RSmKcpT5OqtkrcqeHQCAcvt`. The proven manual path is pinned CLI 59.26.0; CLI 60 previously failed authorization.

```sh
npx --yes vercel@59.26.0 whoami
npx --yes vercel@59.26.0 project inspect token-signal --scope fspersonal
npx --yes vercel@59.26.0 deploy --dry --format=json --scope fspersonal
```

Inspect the manifest before any upload. Preserve `.vercelignore` directory negations `!/assets` and `!/data` without trailing slashes: slash forms previously omitted their contents despite a Ready deployment. Keep credentials, `.vercel/`, `node_modules/`, scripts, tests, agent guidance, handoffs, reviews and internal source notes excluded. Vercel's automatic system mitigation challenges this test client after roughly 2,000 requests per 10 minutes per alias (observed 2026-10-05 on both the deployment URL and the primary alias), which blocks the full remote suite matrix. `SUITE_DELAY_MS=<ms>` paces `verify-production.mjs` but does not prevent it; agents must not pause mitigations (`vercel firewall system-mitigations pause` is refused non-interactively by design), so a project owner can run that command interactively, re-run `npm run verify:production`, then `vercel firewall system-mitigations resume`.

Only after authorization, local gates and manifest review:

```sh
npx --yes vercel@59.26.0 deploy --prod --yes --scope fspersonal
```

Record the new receipt, inspect target/aliases, verify every public-file SHA-256 on the immutable URL and both aliases, probe private-file 404s, and check `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. Run the complete production browser suites serially and recheck package parity afterward. Update `DEPLOYMENT.md` with local validation, upload receipt and production proof as separate facts. HTTP 200 or Vercel Ready alone is insufficient.

## Coverage Limits

The latest release was checked with Chromium, emulated touch/reduced motion and computed text enlargement. Native browser zoom, spoken screen-reader output, other browser engines, physical devices and field performance remain unverified. The earlier 24-run dense chart diagnostic was not repeated for the compact/preset release. Faithful source adoption does not independently measure every provider quota, model multiplier or cache assumption.

Future UI work should preserve compact grouping, stable interaction geometry and clear economic distinctions, then verify the requested change at its actual failing viewport. Recheck source and release status after any later user edits; do not infer publication from this dated handoff.
