# Token Signal agent guide

This guide applies to the repository rooted here. Follow the user's current instructions when they change a workflow or preference documented below.

## Start here

- Read `README.md` for the application and data model, `AGENT-HANDOFF.md` for design intent and architecture, and `DEPLOYMENT.md` for release history, pending local changes, and deployment instructions. Older dated receipts below are historical; use the latest deployment section rather than an old "current" statement.
- Inspect the current branch and `git status --short` before editing. This checkout can contain substantial uncommitted work from earlier tasks, including untracked runtime files. Preserve it; do not reset, clean, or overwrite unrelated changes.
- Prefer small changes compatible with the existing static application. Do not add a framework, build system, runtime dependency, or global tool installation without a concrete need.
- Complete authorized implementation and verification without repeatedly asking for confirmation. State material assumptions and distinguish local validation from production verification.
- Give the user commands that work in Fish as well as Bash. Use `env NAME=value command` for command-specific environment variables in shared instructions.

## Project map

| Path | Responsibility |
| --- | --- |
| `index.html` | Page structure, controls, dialogs, and accessible markup |
| `styles.css` | Theme tokens, layout, responsive behavior, and chart styling |
| `app.js` | Rendering, chart event handling, dialogs, refresh, sharing, and downloads |
| `model.js` | Data validation, normalization, benchmark registry, filtering, ranking, and CSV |
| `chart.js` | Static frontier-label placement and directional keyboard navigation |
| `data/meta.json` | Pricing revision, benchmark versions, reviewed mappings, and provenance |
| `data/points.json` | Adopted upstream pricing snapshot |
| `data/aa-catalogue*.json` | Versioned benchmark catalogues |
| `assets/` | Bundled logos and other public assets |
| `scripts/update-pricing.mjs` | Pricing importer; dry-run by default |
| `scripts/build-standalone.py` | Builds `../token-signal.html` with embedded data and assets |
| `tests/` and `scripts/check-*.mjs` | Model, geometry, browser, chart, and connection verification |

The authoritative checkout used in this conversation is:

```text
/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source
```

Serve this directory, not its parent. The standalone HTML output is a separate artifact and is not the Vercel deployment source.

## Data and economics invariants

- Pricing comes from `https://github.com/FeiZhuLulu/real-api-pricing`. Read `data/meta.json` for the adopted revision; never assume a revision in documentation is still the latest upstream revision.
- Inspect an update with `node scripts/update-pricing.mjs --commit main`. Review economic changes, removed rows, new models, and offer terms before adopting with `--write`.
- Preserve transactional refresh behavior: older or malformed snapshots, unknown benchmark transitions, and unreviewed offers must not silently replace a working dataset.
- Keep benchmark versions separate. Intelligence and Coding scores are different measures; missing scores must not be filled from another version or index. Preserve archived catalogues, exact tested configurations, inferred-alias warnings, and legacy URL migration.
- New benchmark matches require reviewed source evidence. Do not invent scores or fuzzy-match model names into unsupported configurations.
- The subscription seller/provider is distinct from the model's developer/company. Preserve both identities in filters, artwork, details, comparisons, and exports.
- Allowances within one subscription can be alternative uses of a shared pool. Never add them as independent benefits. Preserve each source's workload, cache assumptions, allowance period, currency conversion, and confidence.
- Keep eligibility, dates, regional restrictions, data-sharing requirements, and GLM scenarios consistent across filters, details, comparison, and CSV. Midpoint is the default GLM scenario; special time-window rates remain opt-in.
- An unmetered promotion is not a free subscription or a measured finite allowance. Preserve its fee and source convention, but display it as unmetered. Exclude it from finite-rate value tiers, the frontier, lowest-cost summaries, and numeric comparison winners; place it after comparable rates when sorting by token value.

## UI and chart expectations

- Keep the default view concise. The user explicitly requested removal of repeated explanatory subheadings and footnotes. Put detailed assumptions and provenance in Methodology or offer details instead of restoring visible paragraphs throughout the explorer.
- Preserve meaningful control labels, units, eligibility badges, accessible descriptions, and useful failure/empty states.
- Keep the footer in normal document flow as one compact desktop row containing brand, navigation, appearance, sources, and downloads. Allow centered wrapping on smaller screens; do not restore five stacked desktop rows. Reserve measured mobile-summary/comparison heights so focused controls stay visible.
- On viewports at least 4:3 wide and at least 761px, the selection overview floats as a draggable PiP-style card with momentum, elastic edges, and a device-local position; it settles anywhere within bounds. Docking is release-only and requires at least 24px of the card past a horizontal viewport edge after movement toward that edge; dragging back inside cancels it, mid-screen throws never dock, and post-release momentum cannot dock. Keep the drag affordance on the handle, leave the statistics body click-through, keep the tab keyboard-operable (End docks to the nearest side, Enter/Space/Home restore and reset), and keep narrow/portrait layouts on the existing document-flow/mobile-summary path. The dock tab belongs to that wide-aspect media query only: keep the base `.stats-dock { display:none }` so narrow layouts never render it as a raw button. Batch pointer writes to one frame, cache bounds on shell/document/tray changes (a classic scrollbar fires no resize event), keep inertia frame-rate independent and settled within 1.2s, use direct transforms with a 280ms transform/opacity dock transition instead of width/height morphs, promote layers only during motion, and stop work when settled, interrupted, hidden or outside the breakpoint. Bounds must use `clientWidth/clientHeight` so neither state sits under the scrollbar.
- Align the explorer header to the page content frame, including when the filter sidebar is hidden: title left, quick-view presets right-aligned to the graph panel's right edge, actions right. Presets stay inside this top bar, never wrap, and scroll horizontally when they cannot fit; above `87em` they stay on the title's single row (the content-fit title does not shrink) and the graph-edge inset is their end margin, while at or below `87em` the same inset is end padding on their own full-width row. When the chart is expanded the toolbar returns to flow on that same row and keeps at least a 2px gap (16px by default) from the presets. Do not center the header on the viewport or on only the results column. Individual panels keep their own title-left/controls-right alignment.
- Side-by-side chart panels share a header minimum height of `calc(var(--control) + 22px)` with vertically centered contents so title and control centerlines match within 0.5px; stacked layouts and the expanded chart keep natural heights, and enlarged or wrapped headers may exceed the minimum. Do not change the sub-0.02px outer header-to-panel alignment.
- Keep the original value-grade colors (`--ok`/`--warn`/`--bad`, neutral `--text` when unmetered) on model names and leave the effective-cost value plain, keeping the accessible grade description. (Review correction 2026-10-03: the accent-shade name coloring was reverted.) The price fields use visible `Min USD/mo`/`Max USD/mo` labels; the monthly-subscription, provider and confidence headings stay as accessible names but are visually removed.
- Light accents split a readable text/focus shade (`--accent`) from a vivid fill (`--accent-fill`) with `--accent-fill-ink`; use the fill for the brand mark, allowance bars, slider/checkbox accents and primary buttons, and draw `--accent-boundary` wherever the fill alone cannot reach 3:1 against its surface. Dark keeps fill=accent. Keep `check-browser.mjs`'s rendered contrast/fill assertions green.
- Saved views and the watchlist are device-local (`ts-views`, version 1) and never enter share URLs. `views.js` owns pure validation: imports must declare version 1, unknown filter keys are dropped, duplicate or empty names are rejected, and clear-all needs a second confirmation click. The Watching chip filters ranking, stats, bars and chart to starred offers and explains IDs missing from the snapshot; star buttons in ranking rows and the detail dialog carry `aria-pressed`. Keep `check-views.mjs` and `tests/views.test.mjs` green, and embed `views.js` in the standalone builder.
- Vercel only accepts a deployment when the commit author is a project member and the project does not trigger a real build: keep the repo committing as `frontstreet.2020@gmail.com`, keep `engines.node` inside Vercel's supported range (never `>=26`), keep `outputDirectory: "."` in `vercel.json`, and never add `package.json`/`.vercelignore` to the deploy allowlist. `vercel deploy --format=json` wraps results as `{status, deployment:{id,url}}` and `release.mjs` parses that; `npm run preflight` now fails if the allowlist drops a public file or leaks internals.
- The hosted edition registers `sw.js` for offline releases: the cache name derives from the released data hashes, the whole release downloads before install succeeds, the previous cache is only removed after the replacement activates, updates are opt-in from the Offline data dialog, and offline mode disables upstream Refresh. Shell files (HTML/CSS/JS/icons/manifest) are cache-first but revalidate in the background with `cache:'reload'`, so a runtime-only release that leaves the data hashes (and cache name) unchanged still reaches returning clients on the next load; data files stay cache-first because they only change with a new cache id. Keep `tests/sw.test.mjs` and `check-offline.mjs` green, and never register a worker or ship a manifest link in the standalone edition. Regenerate icons/OG via `npm run icons`.
- Sharing stays honest: `queryFor` writes `v=1`, watchlists and saved views never enter URLs, the share dialog offers filters-only links plus a watchlist export when a watchlist exists, links over 8,000 characters fall back to a view-file export, and unsupported versions reset filters with a clear message.
- Screenshot baselines live in `review/screenshots` and are compared with a tolerant PNG diff; the draggable statistics card is hidden for captures. Refresh them only with `npm run screenshots` after an intentional UI change.
- All corner radii come from the shared tokens `--radius-lg` (panels, dialogs, filters, compare tray and the floating card), `--radius-md` (buttons, inputs, chips, brand/provider marks and inset boxes), `--radius-sm` (pills, badges, tabs, key items), `--radius-xs` (flags, swatches, tab buttons) and `--radius-pill` (allowance bars, grip). Never hard-code pixel radii; `check-polish.mjs` rejects raw px radii and verifies computed values. The docked floating card keeps rounded corners on every side. The footer carries no AA catalogue downloads; those live in the Score coverage modal and stay reachable at every breakpoint.
- Preserve the compact header/spacing pattern, natural 12px allowance-row gaps, 112px floating grip, full-width control strip and whole-card focus outline. The desktop control floor is `--control` (40px fine-pointer, 44px coarse/touch); the filter sidebar is intentionally tight (7px field gaps, 8px checkbox rows, 210/200px width) with no doubled grid gaps. Compactness must retain control targets, units, values and enlarged-text wrapping.
- The ranking header keeps the result count beside the “Value ranking” title (wrapped together in `.ranking-title`), the simplified `Value: ● Great ● Okay ● Bad` legend right-aligned as a header sibling (flush to the panel edge under the `32em` container query, immediately before the controls on wide panels), and the view/sort/CSV controls on their own centred row at phone widths. On phones the chart options share the title line with their labels underneath compact boxes; keep taps at the `--control` floor and let 200% text wrap instead of colliding.
- Every interactive control belongs to one documented family: buttons (`.button`/`.button.small`/`.icon-button`, radius-md, `--control` height, 12px/550), inline/ghost actions (`.text-button`/`.section-reset`, borderless, 32px dense floor, 11–12px), chips/segments (`.chip`/`.filter-chip`/`.budget-presets`/`.chart-tabs`/`.key-item`; free chips radius-md, grouped toggles radius-sm containers with radius-xs children, 11px) and selects/inputs (radius-md, `--control` height, 4px 6px desktop / 2px 3px mobile padding). Chart and footer selects share the same shape, with one documented phone exception: the scatter-panel header's option boxes and expand button are a compact 32px-tall row (14px select type, top-aligned with the title) so they sit on one line with the labels beneath, while the footer keeps the 40/44px tap floor. New controls must pick a family; `check-polish.mjs` audits visible controls for token radii, the type scale and the 32px dense floor, with documented exceptions for the help “?” buttons, inline model links and the floating-card drag handle.
- Hidden-scrollbar strips (`.quick-views`, `.active-filters`, `.value-legend`) must stay mouse-operable on fine pointers: vertical wheel pans them while they can move and otherwise passes through to the page, mouse drag pans past a 4px threshold, edge fades mark the overflow, and touch/pen keep native panning.
- Keep chart data points fixed. Hover may highlight a point; click/tap or keyboard focus selects it in a stationary panel below the plot. Do not restore moving callouts, pointer corridors, distance fading, or an ongoing animation loop.
- Labels modes are None (default) and static Frontier. Legacy `labels=nearby` and `labels=all` links migrate to None. Selection is transient and is not shared in URLs.
- Retain click/tap selection, Clear selection, arrow-key navigation, Enter for details, Escape, overlap selection, reduced motion, and focus restoration. Selecting and clearing must not shift the plot.
- The former top bar is a document footer containing brand, navigation, appearance, sources, and catalogue downloads. Keep all controls reachable at narrow widths and above the fixed mobile summary.
- At tablet widths from 761–950px, the chart uses a full-width row. Check narrow layouts, toolbar wrapping, touch targets, and horizontal overflow when changing layout.
- Keep theme/accent preferences on the device, outside share URLs. Keep categorical identity colors stable across filtering and sorting.
- Preserve provider filters, five-at-a-time allowance expansion, comparison, CSV/catalogue downloads, share links, and clipboard fallback.

## Local validation

No package installation or build is required to serve the site:

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

For code or data changes, run the relevant checks. Complete the browser suites before calling a UI/data pass fully verified. Run browser suites serially on this host to limit memory use. `npm run preflight` covers syntax, unit tests, data/metadata validation and whitespace; `npm run verify` runs the twelve suites (including `check-a11y.mjs` for axe/keyboard/ARIA/contrast/forced-colors/reflow and `check-engines.mjs` for Chromium/Firefox/WebKit coverage) under one lock. The light grade tokens (`--ok`/`--warn`/`--bad`) are dark enough to pass 4.5:1 on `--panel2` as well as the panel and tinted rows; keep them that way. WebKit cannot launch on the current host (missing system libraries, no package install); the suite records it as an unverified gap instead of claiming coverage. GitHub Actions is account-blocked, so CI verification is not available.

```sh
node --check app.js
node --check model.js
node --check chart.js
node --test tests/*.test.mjs
git diff --check
```

With the local server running in another terminal:

```sh
python3 scripts/build-standalone.py
env TEST_URL=http://127.0.0.1:3000 STANDALONE_PATH="$PWD/../token-signal.html" node scripts/check-browser.mjs
env TEST_URL=http://127.0.0.1:3000 STANDALONE_PATH="$PWD/../token-signal.html" node scripts/check-chart.mjs
env TEST_URL=http://127.0.0.1:3000 node scripts/check-connections.mjs
env TEST_URL=http://127.0.0.1:3000 node scripts/check-final-review.mjs
env TEST_URL=http://127.0.0.1:3000 node scripts/check-float-card.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-redesign node scripts/check-redesign.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-polish node scripts/check-polish.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-data node scripts/check-data-refresh.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-compact node scripts/check-compact.mjs
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-presets node scripts/check-topbar-presets.mjs
```

- Rebuild the standalone artifact after changes to HTML, CSS, JavaScript, data, or embedded assets.
- Use the existing Playwright installation. Browser scripts accept `PLAYWRIGHT_MODULE` for an existing module path and `CHROMIUM_PATH` for a browser executable; the verified local browser is `/usr/bin/chromium`.
- `TEST_URL` selects a local or deployed target. `LIVE_REFRESH=1` optionally exercises the actual upstream browser refresh; distinguish it from mocked failure-path coverage.
- Use `scripts/check-chart-performance.mjs` for a 10-second dense sweep, three runs each for compact/expanded, Value/Split colors, normal/4× CPU. Save `QA_OUTPUT` outside the public package and run it without concurrent browser suites. Timing evidence is diagnostic, not a retry-until-green test.
- Inspect representative desktop, tablet, and 320/390px renders. Check keyboard/touch behavior, enlarged text, contrast, reduced motion, and browser errors when relevant.
- Add meaningful regression coverage for bugs, rather than tests that merely mirror trivial styling or copy edits. Do not weaken assertions just to get a green run.
- Stop only servers/processes you started for the task. Do not terminate unrelated user applications.
- For documentation-only changes, verify the document and referenced paths/commands; rerunning the application suites is unnecessary.

## Deployment and proof

- The user's current preference is manual Vercel CLI upload after local work. Provide deployment commands and report that changes are local unless the user explicitly asks you to deploy.
- The linked project has been `fspersonal/token-signal`, with aliases `https://token-signal.vercel.app` and `https://token-signal-fspersonal.vercel.app`. Recheck the local link and actual target when doing deployment work.
- The Vercel plugin previously failed because its upload tool was missing and other tool schemas disagreed with the backend. Treat that as dated diagnostic evidence, not proof of its current status. See `DEPLOYMENT.md` for exact failures and receipts.
- Preserve the explicit `.vercelignore` allowlist. Directory entries `!/assets` and `!/data` are intentional: adding trailing slashes previously omitted their contents and produced a broken deployment despite a Ready status.
- Keep `.env.local`, credentials, `.vercel/`, `node_modules/`, scripts, tests, agent guidance, review artifacts, and internal documentation out of the public package. Do not print credentials while inspecting configuration.
- A dry run may inspect the package without uploading:

```sh
npx --yes vercel@59.26.0 deploy --dry --format=json
```

- The October 2 verified package contained 33 deployment files and 30 public runtime/data/asset files. Review the actual manifest; these counts may legitimately change when assets are added or removed.
- Manual production upload from this repository is:

```sh
npx --yes vercel@59.26.0 deploy --prod
```

- A deployment receipt, HTTP 200, or metadata response alone does not establish release correctness. After deployment, verify public-file SHA-256 parity, expected 404s for excluded files, security headers, and the full browser/chart/connection suites against the deployed target. Check both the deployment URL and production alias for parity.
- Expected headers include `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
- Record new receipts and verification evidence in `DEPLOYMENT.md`; keep historical receipts distinct from pending local changes.

## Dated handoff: 2026-09-24

At the time this guide was created, the checkout contained the reviewed pricing revision `07b7a3adcda253f76fc4daea6851c361c759420d`, dated 2026-09-23, with 264 entries. A prior manual deployment of that data was verified. The subsequent copy cleanup, chart pointer-corridor changes, tablet layout adjustment, and unmetered-ranking fix were complete locally but had not been uploaded.

The last local pass reported 43 Node tests, 20 general browser checks including standalone, 21 chart checks, and 9 connection checks passing. These are historical results, not a substitute for validating later edits. Recheck `git status`, metadata, `DEPLOYMENT.md`, and live responses before stating current release status.

## Deployment history: 2026-09-24

CLI 60.0.0 returned `Not authorized` for production upload even though login, project inspection, deployment listing, and dry-run packaging worked. CLI 59.26.0 deployed the same linked working tree successfully with Node 26.8.2. Keep manual upload commands pinned to 59.26.0 until a later CLI version is proven for this project. Deployment `dpl_Eqs2aZYuK8JD82LDovRaPr2BkooM` was the verified 2026-09-24 release; see `DEPLOYMENT.md` for its historical receipt. The bundled data remained the reviewed 264-entry snapshot; the browser's live Refresh fetched a newer 266-entry snapshot without changing the package.

## Published UI redesign — 2026-09-26

The centered layout, consolidated footer, and fixed chart selection panel were uploaded with pinned CLI 59.26.0 as deployment `dpl_2b1xHhLaKNfcSQ11moWty31zN9U7`. The final local verification passed 35 Node tests, 25 general browser checks, 18 chart checks, 9 connection checks, 5 final interaction checks, and 10 redesign acceptance checks with 72 labeled renders. The standalone was rebuilt. All 28 public files matched local SHA-256 hashes on the immutable deployment URL and both production aliases; the deployed browser suites passed. `REDESIGN-REVIEW.md` contains screenshots, performance evidence, and limitations; `DEPLOYMENT.md` retains this historical receipt. Run the local suites and rebuild the standalone after further UI edits; use the pinned CLI 59.26.0 for later uploads, then verify the deployed package and browser behavior.

## Published data and style refresh — 2026-09-28

The data and style refresh was published as `dpl_MpQZ6L9gCCB8CquNmPDcUecSQb5X`. Bundled pricing is pinned to `5ebdca116bf2bcd39d73b5aee58ba6dcfdc7c20d` (2026-09-28, 267 rows). AA Intelligence v4.3.2 is the default from a 679-variant public leaderboard extract, with v4.3, v4.2, v4.1.1, and Coding Agent versions preserved separately. The viewport-centered explorer controls and compact one-row desktop footer are included. The 32-file manifest contains 29 public files; all matched local hashes on the immutable deployment and both aliases (87/87), with 27/27 expected 404s and 9/9 header checks. Local and production browser suites passed; see `DEPLOYMENT.md` for exact counts, source caveats, and the receipt.

## Published floating overview — 2026-09-28

The previous production release was `dpl_5fTvbjfAgPdTitSbS7Uftv13QJVe`, immutable URL `https://token-signal-5syltuemt-fspersonal.vercel.app`, uploaded with CLI 59.26.0 and Node 26.10.0. It includes the reviewed PiP stats card, interrupted-pointer-capture fix and 10px stat labels; pricing and benchmark snapshots remain as above. Final gates passed 36 Node tests and 89 local browser checks (including standalone). Production passed 88 browser checks, including live Refresh, 10 floating-card checks and 72 responsive renders. All 29 public files matched local SHA-256 across the immutable deployment and both aliases (87/87), with 27/27 exclusion probes and 9/9 security-header checks. `DEPLOYMENT.md` and `review/release-2026-09-28-pip/evidence.json` contain the historical receipt and proof.

## Published light palette — 2026-09-29

The previous production release was `dpl_8QY7PgqzDFn2ox7SxBpscQVBiecx`, immutable URL `https://token-signal-bzjuph1lq-fspersonal.vercel.app`, uploaded with CLI 59.26.0. Only `styles.css` changed among the public files since the floating-card release. The light-theme selection tint was reduced to 4% after review found that the brighter grade text fell below 4.5:1 on the old 10% tinted rows; the new rendered gate passes across all five accents. Local verification passed 36 Node tests and 89 browser checks; production passed 88 browser checks including live Refresh and 72 responsive renders. All 29 public files matched local SHA-256 across the immutable deployment and both aliases (87/87), with 27/27 exclusion probes and 9/9 security-header checks. `DEPLOYMENT.md` and `review/release-2026-09-29-light/verification.json` contain the historical receipt and proof.

## Published Methodology dialog header — 2026-09-29

The production release at that checkpoint was `dpl_6U9ou8UkgDi4xYvgzD7E88HaGwzL`, immutable URL `https://token-signal-3i24qg1gf-fspersonal.vercel.app`, uploaded with CLI 59.26.0. The sticky dialog header now covers the scrollable top edge without moving Close or obscuring status feedback. `styles.css` is the only changed public file. Local verification passed 36 Node tests, 90 browser checks and 12 additional dialog cases; production passed 89 browser checks including the new scrolled-header regression and 72 responsive renders. All 29 public files matched local SHA-256 across the immutable deployment and both aliases (87/87), with 27/27 exclusion probes and 9/9 security-header checks. Bundled pricing remains the reviewed 267-row September 28 snapshot; live Refresh fetched a 268-row September 29 snapshot without adopting it. `DEPLOYMENT.md` and `review/release-2026-09-29-modal/verification.json` contain the historical receipt and proof.

## Published compact UI and presets - 2026-10-02

The latest verified release at this checkpoint is `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`, immutable URL `https://token-signal-ik58ishu5-fspersonal.vercel.app`, with both production aliases assigned. It includes same-row compact headers, all six quick-view presets in the explorer top bar, tighter spacing and the full-card floating control/focus treatment. Bundled pricing is revision `35b06e01ea25dd0ee0d34cf43e4654042c286f84`: 318 entries, AA Intelligence v4.3.2 with 689 variants and 64/74 served families matched. The release changed only `app.js`, `index.html` and `styles.css` among public files; data and artwork were unchanged.

Local validation passed 41 Node tests and 117 browser checks including the rebuilt standalone; all ten production suites passed 115 checks including live Refresh. All 30 public files matched local SHA-256 on three hosts (90/90), with three root hashes, 54/54 exclusion probes and 9/9 security-header checks, repeated after runtime QA. See `AGENT-HANDOFF.md`, the latest `DEPLOYMENT.md` section, and `review/release-2026-10-02-compact/verification.json`. This dated section supersedes earlier release checkpoints; recheck after future edits.
