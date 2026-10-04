# Token Signal

An English AI subscription value explorer. Public site: https://token-signal-fspersonal.vercel.app

Feature, privacy, keyboard and accessibility documentation lives in [docs/](docs/features.md). For future-agent context, read [AGENT-HANDOFF.md](AGENT-HANDOFF.md) for design intent, architecture, data safeguards and verification/release workflow, alongside [AGENTS.md](AGENTS.md). Dated release status remains in [DEPLOYMENT.md](DEPLOYMENT.md).

## Run

`npm run dev` serves the working tree at http://127.0.0.1:3000 with no runtime
dependency. Development tooling is pinned in `package.json` and
`.nvmrc` (Node 26.10.0, Playwright 1.63.0, Vercel 59.26.0, axe-core 4.13.0);
install with `npm ci` once.

## Commands

| Command | Behavior |
| --- | --- |
| `npm run dev` | Serve the static site on a local port. |
| `npm run preflight` | Syntax, unit tests, data/manifest validation and whitespace. Never deploys. |
| `npm run verify` | Rebuild the standalone, serve on a free port and run every browser suite serially under an exclusive lock. Artifacts and durations land in `qa/`. |
| `npm run verify:production -- [--base <url>] [--extra <url>] [--candidate <url>] [--suites]` | Remote parity, root/index equality, exclusion probes, headers and compression. Adds runtime suites with `--suites`. Never uploads. |
| `npm run release` | Staged release: freeze -> preflight -> verify -> dry-run manifest -> `--prod --skip-domain` upload -> candidate proof -> promote -> alias proof -> receipts. Dry run unless `--execute` is passed. |
| `npm run test:coverage` | Unit tests with a Node coverage report (model/views/parser). |
| `npm run screenshots` | Refresh the committed screenshot baselines. |
| `npm run icons` | Regenerate the PWA icons and OG image. |
| `npm run data:diff` | Dry-run report for the upstream pricing snapshot. |
| `npm run data:adopt -- --commit <40-hex> --write` | Adopt exactly one reviewed revision through validation (new offers still need reviewed terms). |

Ordinary test commands never deploy. `npm run release` is the only path that
uploads, and it verifies the immutable candidate before promoting it.

## Data

- Pricing: FeiZhuLulu/real-api-pricing, pinned revision and audit in data/meta.json. Pricing refresh validates boards metadata and replaces the working snapshot transactionally, retaining the previous state on failure.
- Artificial Analysis: data/aa-catalogue.json is the current v4.3.2 leaderboard extract (689 variants, fetched 2026-10-02 UTC / October 1 EDT). data/aa-catalogue-v4.3.json preserves the prior 646-variant v4.3 snapshot; data/aa-catalogue-v4.2.json preserves v4.2. The leaderboard still labels its family v4.3 while AA's methodology identifies the current revision as v4.3.2. Reviewed family mappings are stored separately by version in data/meta.json.
- Default scores are v4.3.2. Preserved selectors: Intelligence v4.3, v4.2 and v4.1.1, plus Coding Agent v1.5 and v1.4. Different index versions must not be compared directly. Legacy `?benchmark=current` URLs migrate to v4.2, and `?benchmark=v43` retains v4.3. Coding scores never fill missing Intelligence scores.
- Run `python3 scripts/catalogue-aa.py --version 4.3.2` to extract AA's public leaderboard and verify its current methodology. The script preserves the previous catalogue as aa-catalogue-v<old>.json and refreshes only reviewed exact-slug matches. New models require a reviewed mapping; the updater does not fuzzy-match them.
- Latest adopted pricing revision: `35b06e01ea25dd0ee0d34cf43e4654042c286f84`, checked October 1 EDT: 318 entries (299 subscriptions and 19 API references). The update adds 56 combinations, removes five OpenCode rows and changes 40 existing records; existing monthly fees are unchanged. The pricing date is 2026-10-01; upstream Coding and Intelligence board snapshots remain dated 2026-09-22. Refresh with `node scripts/update-pricing.mjs --commit main` to inspect changes, then `--write` after reviewing new offer terms. See `review/release-2026-10-01-data/data-review.md` for the economic review.
- Of 74 served model families, 64 have a reviewed v4.3.2 match. Seven added exact configurations cover GPT-6.1 Sol (Max), Gemini 3.6 Flash (High), Claude Sonnet 5.5 (Max with fallback), Kimi K2.5 (Reasoning), GLM 5 (Reasoning), Qwen3.6 Max Preview and Mistral Medium 3.5. MiniMax M3.1 Flash Preview, DeepSeek V4.1 Flash Fast, Qwen3.8 Omni Flash and GLM 5.3 FlashX remain unscored without exact evidence. All prior Intelligence and Coding maps remain separate; Qwen releases and inferred aliases retain their provenance.
- Devin SWE-2 is an unmetered promotion, not a free subscription. The $20 monthly fee remains visible, finite-allowance bars omit it, and the source-supplied October 31 end date is qualified in details. No verified standalone introductory discounts were found; the Introductory preset reports an empty state.
- Company icons are bundled from AA's public logo assets; Cursor's icon is from its official website. Omen Alpha uses the official Anomaly Co icon for its OpenCode distribution. These marks remain their owners' property.

## Eligibility and interpretation

Legacy, historical and scheduled Sep 14+ offers are excluded by default and become active by evaluation date. China GLM existing-customer fees are not generally available new-user prices. The pricing audit distinguishes China plans from Z.AI global plans and records the limited available price history. Contributor offers require data sharing and region eligibility. GLM peak / midpoint / off-peak are alternative assumptions; midpoint is the default to avoid optimistic selection. MiMo's 00:00–08:00 Beijing night estimates require a time window and appear under special conditions; daytime rates are the default.

Value tiers use distinct effective token-price thirds within the current selection. They do not measure model quality. Allowance pools are shared and cannot be added. Benchmark references identify tested reasoning configurations; subscription behavior can differ.

## UI and verification

Responsive mobile ranking cards, compact persistent mobile summary, provider filtering separate from company, GLM scenario filter, stable distinct split company/plan chart colors with legend highlight, and a fixed selection panel below the scatter plot. Hover highlights a point; click/tap selects it; keyboard arrows navigate; Enter opens details; overlapping points use the chooser. The chart has optional static frontier labels, expansion, comparison, CSV/share controls, and system/light/dark themes with blue/lime/teal/violet/amber accents. Appearance stays on the device, outside share URLs. Section headers place titles left and controls right on one row when they fit, with responsive wrapping. The page header spans the viewport-centered content area; presets remain centered. Methodology, appearance, sources, and downloads live in one compact document footer. On viewports at least 4:3 wide, the selection overview becomes a draggable PiP-style card with momentum and elastic edges; its position stays on the device. Its full-width control strip has a 112px grip, and keyboard focus outlines the complete card. Narrow and portrait layouts keep the document-flow stats and mobile summary.

`node --test tests/*.test.mjs` covers calculations, mappings, eligibility, provider attribution, serialization, refresh validation, unmetered promotions, static annotation placement, and keyboard navigation. The browser suites `scripts/check-browser.mjs`, `scripts/check-chart.mjs`, `scripts/check-connections.mjs`, `scripts/check-final-review.mjs`, and `scripts/check-float-card.mjs` verify interactions, responsive layout, footer links, chart selection, accessibility, downloads, refresh failure paths, and floating-card drag/keyboard/edge behavior. `python3 scripts/build-standalone.py` creates ../token-signal.html with embedded data and icons.

Ranking rows show benchmark score, monthly fee, effective token cost, and the allowance at the selected usage percentage, including on phones and tablets. Unmetered offers retain that label rather than a finite allowance. The ranking header reflows for enlarged text, and mobile metric rows use one column when two no longer fit. Invalid ranges identify their affected fields; filtering, sorting, presets, reset, and pagination announce concise results without making the table live.

Converted samples and dollar/credit pools use the source's workload tiers: standard 97% cached / 2.5% fresh / 0.5% output; Anthropic 97% cache reads / 2.5% cache writes at the five-minute rate / 0.5% output; Step Plan and Google 85% cached / 14.5% fresh / 0.5% output. Raw totals remain explicitly not workload-normalized. Details, comparison and CSV preserve evidence dates separately from the pricing snapshot date.

Factory is the seller for 28 Droid combinations: one measured Max Opus anchor, one low-confidence Pro estimate and 26 shared-pool multiplier estimates. Large cross-model token totals retain the source's Opus workload and unverified model-price assumptions. Extra Droid Core capacity is excluded. MiniMax M3.1 China M Plan has six provisional raw-token rows; the three annual rows disclose CNY 490/1,190/4,690 upfront and show annual price / 12 as the monthly equivalent. These are not introductory discounts. Kimi and MiMo international names and fees remain paired with China-derived allowance estimates, with that limitation flagged explicitly.

`scripts/check-data-refresh.mjs` checks all 56 added offer details, source dates, Factory seller identity, new artwork, exact AA references, provisional annual terms, comparison and CSV, plus phone/tablet/desktop dialog layout. It also checks that API evidence dates describe pricing sources, not measured allowances. Run it serially with the other suites.

The nine checks in scripts/check-connections.mjs cover all provider filters, assets, v1.5 CSV/details, clipboard and fallback sharing, catalogue downloads, Step Plan and MiMo conditions, and rejected refreshes. The nine checks in scripts/check-final-review.mjs also cover field-linked range errors, disabled-unscored explanations, timer-controlled result announcements, comparison focus, dialog names, return focus from the fixed chart panel, responsive filter disclosure, and edits made during a delayed failed refresh. Set PLAYWRIGHT_MODULE to an existing installation. Browser suites accept TEST_URL and CHROMIUM_PATH. Set QA_OUTPUT outside the public package for saved evidence. Pass STANDALONE_PATH to the general and chart suites after rebuilding to check the standalone artifact. See DEPLOYMENT.md for the current production receipt and pinned manual upload commands.

### Redesign acceptance evidence

The September 28 style/edge-case pass centers the heading, actions, and presets on the browser viewport and condenses the desktop footer to one row. `STYLE-REVIEW-2026-09-28.md` records the findings and evidence; `scripts/check-polish.mjs` reproduces the regression checks. The UI/data refresh and subsequent floating statistics card are deployed and verified; `DEPLOYMENT.md` contains the current production receipt and public-file verification evidence.

Run `env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-redesign node scripts/check-redesign.mjs` for the nine-width visual matrix, centering, fixed-panel edge cases, mobile-overlay clearance, 200% text, and 20-cycle cleanup checks. Run `scripts/check-chart-performance.mjs` with the same environment for three 10-second samples of each chart-size/color/CPU scenario. Run these browser workloads serially; screenshots and JSON stay outside the public allowlist. See `REDESIGN-REVIEW.md` for measured results and the recovered baseline's provenance. The redesign was published and verified on 2026-09-26; `DEPLOYMENT.md` contains the current production receipt.

### Compact layout - published (2026-10-02)

The screenshot-guided density pass puts chart controls and allowance modes in their title rows, reduces section/header/table spacing, and gives allowance rows a natural 12px gap instead of stretching them to chart height. The chart expansion control is a named, stateful icon button. The footer omits redundant Explorer and Value landscape jump links; their section anchors still work. All 44px interaction targets, fixed plot behavior and device-local floating-card positioning remain intact.

Run `env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT=/var/tmp/token-signal-compact node scripts/check-compact.mjs` for header geometry, allowance density, whole-card focus across all accents/themes, 36 width/theme/text cases and footer regressions. The initial local pass totals 41 Node tests and 114 browser checks across nine serial suites, including the rebuilt standalone. See `review/compact-2026-10-02/implementation.md` for that checkpoint; the subsequent preset-bar follow-up and publication are recorded below.

The subsequent preset-placement follow-up moves all six quick views into the same top bar as the title and actions. Wide layouts use one 44px row with presets centered on the viewport; smaller layouts wrap within the bar. The final source passes 41 Node tests and 117 local browser checks across ten suites, including the rebuilt standalone. `scripts/check-topbar-presets.mjs` checks the screenshot-width desktop row under both filter states, 20 width/text cases and keyboard preset behavior. See `review/topbar-presets-2026-10-02/implementation.md` for the accepted local evidence.

Both changes are published as `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`. All ten production suites pass 115 browser checks, including live upstream Refresh. All 30 public files match local SHA-256 on the immutable URL and both aliases (90/90), with 54/54 exclusion probes and 9/9 security-header checks passing before and after runtime QA. Pricing, benchmarks and artwork remain unchanged. See `review/release-2026-10-02-compact/release-report.md`, its `verification.json`, and `DEPLOYMENT.md` for the current receipt, coverage and limitations.
