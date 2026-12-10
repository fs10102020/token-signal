# Token Signal

A twelve-locale AI subscription value explorer. Public site: https://token-signal-fspersonal.vercel.app (alias: https://token-signal.vercel.app).

Token Signal compares AI subscription plans by monthly fee, effective token cost, usable allowances, benchmark scores, eligibility conditions and evidence confidence. It is a single static explorer — no accounts, analytics, cookies or server-side storage; preferences live in the browser's local storage.

## Run

`npm run dev` serves the working tree at http://127.0.0.1:3000 with no runtime dependency. Development tooling is pinned in `package.json` and `.nvmrc` (Node 26.10.0, Playwright 1.63.0, Vercel 59.26.0, axe-core 4.13.0); install once with `npm ci`. Serving the static site needs no install at all:

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

## Commands

| Command | Behavior |
| --- | --- |
| `npm run dev` | Serve the static site on a local port. |
| `npm run preflight` | Syntax, unit tests with an advisory coverage report, data/metadata/integrity validation, whitespace and deploy-allowlist checks. Never deploys. |
| `npm run audit` | Dependency gate: the production tree must have zero advisories, and every dev-only advisory must match `security/audit-baseline.json`. Needs the npm registry; CI runs it after `npm ci`. |
| `npm run audit:update` | Regenerate the dev advisory baseline from a live audit. Review the diff as a dependency change; never use it to make an unexplained failure pass. |
| `npm run hooks` | Point Git at the committed `.githooks/`; the pre-push hook runs `npm run preflight`. |
| `npm run verify` | Rebuild the standalone, serve on a free port and run every browser suite serially under an exclusive lock. Artifacts and durations land in `qa/`. |
| `npm run verify:production -- [--base <url>] [--extra <url>] [--candidate <url>] [--suites\|--targeted]` | Remote parity, root/index equality, exclusion probes, headers and compression. `--suites` adds the full runtime matrix; `--targeted` adds the curated remote set (including `check-views`, which owns the confidence-toggle and density paths). Never uploads. |
| `npm run release` | Staged release: freeze -> preflight -> verify -> dry-run manifest -> `--prod --skip-domain` upload -> candidate proof -> promote -> alias proof -> receipts. Dry run unless `--execute` is passed; `--targeted` runs the curated remote set instead of the full matrix, `--no-suites` skips remote suites. |
| `npm run test:coverage` | Unit tests with a Node coverage report; enforces the recorded 99.46% line / 85.90% branch floors for the unit-tested runtime modules. |
| `npm run i18n:check` | DOM-free locale contract: identical key sets, placeholders, inline HTML, Russian Few forms and picker autonyms. |
| `npm run i18n:stats` | First-load and per-locale dictionary payload (raw and gzip). |
| `npm run screenshots` | Refresh the committed screenshot baselines (existing files only; a missing baseline is fail-closed and requires `node scripts/check-screenshots.mjs --init-baseline`). |
| `npm run icons` | Regenerate the PWA icons and OG image. |
| `npm run data:diff` | Dry-run report for the upstream pricing snapshot. |
| `npm run data:adopt -- --commit <40-hex> --write` | Adopt exactly one reviewed revision through validation (new offers still need reviewed terms). |

Ordinary test commands never deploy. `npm run release` is the only path that uploads, and it verifies the immutable candidate before promoting it. Rebuild the standalone single-file edition with `python3 scripts/build-standalone.py` (writes `../token-signal.html`).

## Architecture

| Path | Responsibility |
| --- | --- |
| `index.html` | Page structure, controls, dialogs and accessible markup |
| `styles.css` | Theme tokens, layout, responsive behavior and chart styling |
| `app.js` | Rendering, chart event handling, dialogs, refresh, sharing, downloads and the floating statistics card |
| `app-core.js` | Pure chart/ranking helpers extracted from the explorer (unit-tested) |
| `app-pip.js` | Floating statistics card: drag momentum, docking and morph |
| `app-detail.js` | Detail-dialog note composition (pure, takes the committed meta) |
| `model.js` | Data validation, normalization, benchmark registry, filtering, ranking, URL state and CSV |
| `chart.js` | Frontier chip placement, deterministic 8-slot `Nearest` label solver and directional keyboard navigation |
| `i18n.js` | Locale runtime: interpolation, plurals, number/token formatting, DOM hooks, document language/direction and the inline English dictionary |
| `i18n/<code>.js` | The other eleven locale dictionaries, imported on demand (one chunk per language) |
| `views.js` | Saved views and watchlist logic (pure helpers) |
| `providers.js` | Device-local provider-file import, validation and merge |
| `sw.js` | Offline release cache (hosted edition only) |
| `data/meta.json` | Pricing revision, benchmark versions, reviewed mappings and provenance |
| `data/points.json` | Adopted upstream pricing snapshot |
| `data/aa-catalogue*.json` | Versioned Artificial Analysis benchmark catalogues (v5.0.2 current; v5.0.1, v5.0, v4.3.2, v4.3 and v4.2 archived) |
| `data/vals-catalogue.json` | Reviewed Vals.ai benchmark catalogue (Vals Index v2.2, Vibe Code Bench v1.1.1, Terminal-Bench 4.0) |
| `data/board-configurations.json` | Per-configuration rows for the All-configurations view (448 configurations across 8 boards) |
| `data/downloads/` | Derived downloads pack served with the release (410 points, 1,552 mappings, 448 configurations, 1,299 evidence links) |
| `data/integrity.json` | Hash manifest for the data files, verified before first render |
| `assets/` | Bundled logos, icons, variable font and the OG image |
| `cli/` | Offline CLI over `model.js` (price, allowance, query, list, show, compare) |
| `scripts/` | Preflight/verify/release pipeline, data/catalogue tooling and browser check suites |
| `tests/` | Node unit tests (model, views, chart, catalogue, service worker, coverage, audit gate) |
| `security/` | Dependency audit baseline and policy; not deployed |
| `review/` | Release receipts, review evidence, committed plans and screenshot baselines |

The runtime is dependency-free: `index.html`, `styles.css`, nine ES modules (plus eleven on-demand locale chunks in `i18n/`) and `sw.js`. Calculations and eligibility live in `model.js`; rendering derives from the same helpers. Serve this directory as the root, not its parent. The standalone `../token-signal.html` is a separate single-file build (embedded data and icons), not the Vercel deployment source.

Type is self-hosted `assets/fonts/AlloVariable.woff2` (instanced `ROND=40`, tabular figures, open-aperture alternates `cv01`/`cv02`, platform sans/CJK/RTL fallbacks) with zero third-party font fetches and zero monospace stacks.

## Data

- Pricing: [Fei2411/real-api-pricing](https://github.com/Fei2411/real-api-pricing), pinned revision and audit in `data/meta.json`. Latest adopted revision `e525d84760f85eb3008184eb251a4663321d9f0a` (`e525d84`, 2026-12-02): **410 entries** (382 subscriptions and 28 metered API references) across **97 model families**. Refresh with `npm run data:diff`, adopt a reviewed revision per `docs/data-update.md`.
- Artificial Analysis: `data/aa-catalogue.json` is the **v5.0.2** leaderboard extract (293 configurations across 210 releases, 127 scored); the v5.0.1 (290), v5.0 (272), v4.3.2 (697), v4.3 (646) and v4.2 (643) catalogues are preserved. **Default scores are v5.0.2**, with **45 of 97** active model families scored (**234 of 410 rows, 57.1%**; 46 reviewed slots in `modelScoresV502` including retired `step-5-preview`); v5.0.1 covers 28 of 97 active families (177 of 410 rows, 43.2%; previously 29 of 82 families / 163 of 345 rows at 2026-11-10) and v4.3.2 covers 64 of 97 families (330 of 410 rows, 80.5%). Both stay selectable alongside v5.0 (22 of 97, 144 of 410), v4.3 (51 of 97, 268 of 410), v4.2 (47 of 97, 239 of 410), v4.1.1 (21 of 97, 123 of 410), and AA Coding Agent **v2.1** (22 of 97 families, 115 of 410 rows), v1.5 (19 of 97, 125 of 410) and v1.4 (20 of 97, 64 of 410). Recorded in [ADR-0014](docs/decisions/0014-aa-v5-0-2-and-vals-ai.md) ([ADR-0011](docs/decisions/0011-aa-v5-index-version.md), [ADR-0012](docs/decisions/0012-aa-v5-0-1-patch-revision.md), [ADR-0013](docs/decisions/0013-default-benchmark-v5-0-1.md)). Different index versions must not be compared directly; missing scores are never filled from another version.
- Vals.ai: `data/vals-catalogue.json` (`valsDate` 2026-12-03, extracted via `scripts/catalogue-vals.py`) adds three strictly separate reviewed benchmarks: **Vals Index v2.2** (`vals-index-2.2`, 45 Vals models, 34 of 97 families [31 exact, 3 alias], 194 of 410 rows [47.3%]), **Vibe Code Bench v1.1.1** (`vals-vibe-code-1.1.1`, 53 Vals models, 40 of 97 families [36 exact, 4 alias], 213 of 410 rows [52.0%]), and **Terminal-Bench 4.0 (Vals.ai)** (`vals-terminal-bench-4`, 72 Vals models, 54 of 97 families [48 exact, 6 alias], 292 of 410 rows [71.2%]). Every `points.json` model carries an explicit `exact`, `alias` or `unmatched` record in `VALS_MODEL_MAP`, with zero cross-filling across Vals.ai boards, AA versions or upstream leaderboards ([ADR-0014](docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)).
- Upstream boards and downloads: `data/board-configurations.json` stores 448 configurations across 8 upstream leaderboards (`board-aa-intelligence` at AA Intelligence Index v5.0.2, `board-terminal-bench-4-aa` at Terminal-Bench 4.1 (AA), `board-aa-coding-agent` at AA Coding Agent Index v2.1, plus Terminal-Bench 4.0, Code Arena, Agent Arena, OpenDesign Arena and DeepSWE v1.1); `data/downloads/` exports the pinned pack (410 points, 1,552 mappings, 448 configurations, 1,299 evidence links).
- Integrity: `data/integrity.json` hashes all 10 data JSON files (pricing, metadata, AA/Vals catalogues and board configurations). It is checked in preflight, before the first render and during production verification. Adoption snapshots are retained under `data/snapshots/` and never deployed.

## Eligibility and interpretation

Legacy, historical and scheduled Sep 14+ offers are excluded by default and become active by evaluation date. China-gated channels (`aliyun_token_*_cn`, `kimi_allegretto_cn`, `stepfun_*_cn`) and existing-customer China legacy tiers (`glm_coding_*_new`, `stepfun_mini_cn`, `stepfun_max_old_cn`) are not generally available global new-user prices. Contributor offers require data sharing and region eligibility. GLM peak / midpoint / off-peak and StepFun `step-5` peak / off-peak are alternative scenarios; midpoint is the default. MiMo's 00:00-08:00 Beijing night estimates require a time window and appear under special conditions; daytime rates are the default.

Value tiers use distinct effective token-price thirds within the current selection; they do not measure model quality. Allowance pools are shared and cannot be added. Unmetered access options keep their fee but are excluded from finite-rate comparisons. Benchmark references identify tested reasoning configurations; subscription behavior can differ.

## UI

A responsive explorer with filters, a score-vs-cost scatter chart (stationary selection, Frontier or `Nearest` labels, tour, zoom/pan, progressive spotlight, row↔chart cross-highlighting, keyboard navigation), a token-allowance chart, a value ranking with view/sort controls (graded with color + weight, zero dots), comparison, Snapshot PNG/text export, lazy `Ctrl/Cmd+K` Command palette, Usage simulator inside Model details, saved views and a device-local watchlist. On wide viewports the selection overview floats as a draggable PiP-style card that slides into an edge tab (auto-docking on first `Tab`). Themes: system/light/dark with five accents, device-local. English ships inline in `i18n.js` while the other eleven dictionaries (`zh-CN`, `es`, `hi`, `ar`, `bn`, `pt-BR`, `ru`, `ur`, `id`, `de`, `ja`) load lazily from `i18n/<code>.js` (all twelve are inlined in the standalone build). Arabic and Urdu render right-to-left. Display numbers follow the locale: decimal-comma locales (`de`, `es`, `id`, `pt-BR`, `ru`) render `$1.234,50` and `18,33B`, every other locale keeps canonical en-US shapes, and CSV/CLI/JSON exports always keep canonical values (`csv` exports live inside the **Data** dialog alongside downloads and score coverage). Saved views store data filters only. Details: [docs/features.md](docs/features.md).

## Verification

`npm run preflight` runs the fast gate; `npm run verify` rebuilds the standalone and runs the 23 serial browser suites (including accessibility, cross-engine Chromium/Firefox and performance budgets) under a lock; `npm run verify:production` proves the deployed package (public-file SHA-256 parity on the immutable URL and both aliases, exclusion 404s, security headers). See `AGENTS.md` for the working rules and `DEPLOYMENT.md` for the current release and receipt index. Release evidence lives under `review/`; screenshot baselines are compared with a tolerant diff and refreshed only with `npm run screenshots`. Baselines are fail-closed: the performance, motion and screenshot suites exit 1 on a missing baseline (they never create one) and must be initialized deliberately with `--init-baseline`.

The deployed package also carries a `Content-Security-Policy` in **report-only** mode (`Content-Security-Policy-Report-Only`), hashed against the inline theme bootstrap so the policy names the exact script it allows. Production verification asserts the full header set — the report-only policy, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Frame-Options` and `Permissions-Policy` — and fails if an enforcing policy ever appears. Report-only is the standing decision ([ADR-0006](docs/decisions/0006-csp-report-only.md)); enforcement needs a superseding decision.

## Current release

`DEPLOYMENT.md` is the single source of truth for the current production release and the receipt index; the staged release updates it. This file does not duplicate the deployment id or date.

## Pending work

- Accepted i18n limitation: `hi`, `bn`, `ar` and `ur` rely on platform system-font fallbacks alongside the self-hosted variable face `assets/fonts/AlloVariable.woff2`; bundling multi-megabyte Devanagari/Bengali/Arabic faces stays out of scope.
- Accepted i18n limitation: de and ru text overflow is not reproduced or chased through screenshots; verification is delegated to the T1 locale-geometry extension (same-row/wrap assertions in the worst-case locales instead of en-only width pins).
- Accepted i18n limitation: display numbers use `Intl` only for the five decimal-comma locales (de, es, id, pt-BR, ru); every other locale keeps the canonical en-US digit and grouping shape, so a locale outside that set sees en-US numerals even though its text is translated. CLI and JSON exports stay canonical en-US, and CSV headers and provenance columns stay English while descriptive cells follow the active interface language. See [ADR-0007](docs/decisions/0007-date-time-and-locale-display.md).
- Per-locale i18n lazy loading is shipped: English ships inline with the runtime, and the other eleven dictionaries load on demand ([ADR-0010](docs/decisions/0010-i18n-lazy-load.md)); current compressed size budgets live in [review/performance-baseline.json](review/performance-baseline.json).
- Wording: on non-default benchmarks, `method.scoresBody` still labels the active benchmark summary with "Default:"; migrating all twelve dictionaries to an active-benchmark phrasing remains queued for a multi-locale string pass.
- Scheduled re-check: the AA Intelligence Index migration. v5.0.2 is the default ([ADR-0014](docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)) covering 234 of 410 rows (57.1%, 45 of 97 active families), superseding v5.0.1 ([ADR-0013](docs/decisions/0013-default-benchmark-v5-0-1.md)) under the currency-beats-coverage policy. Re-run `python3 scripts/catalogue-aa.py --version 5.0.2` (or the next reviewed AA methodology version) on each AA revision and watch the scored share against ADR-0013's reversal trigger.
- Resolved & monitored: `devin_pro::swe-2` moved from its 2026-10-31 introductory promotion to standing unmetered access (`standard`, `endsOn: null`, `promo_until: null`) in the 2026-12-02 adoption ([ADR-0014](docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)) after upstream dropped `promo_until` on 2026-11-21 per Cognition's 2026-11-12 announcement; keep watching for any resolution of the lingering `docs.devin.ai/desktop/models` wording conflict on future refreshes. No monitor runs by design.
- RTL support is Tier-1 only: logical properties for text alignment and glyph gutters, `inset-inline-end` for the toolbar and view menu, mirrored pagination chevrons, direction-aware strip panning, and `.scatter` pinned to `direction: ltr` because its positions are data-driven. Full mirrored-affordance polish remains a documented follow-on, not an open-ended pre-commitment.

## Documentation

- `docs/features.md`, `docs/keyboard.md`, `docs/privacy.md`, `docs/accessibility.md` — feature, keyboard, privacy and accessibility documentation
- `docs/i18n.md` — locale contract, dictionary workflow and the i18n tooling
- `docs/plans/` — committed plan index and the plan template; `review/plans/` holds review and spike plans
- `docs/decisions/` — dated architecture decision records and resolved open questions
- `docs/data-update.md` — the pricing and catalogue adoption runbook
- `docs/conventions.md` — upstream computation conventions and data import contract
- `docs/cli.md` — offline CLI commands, options and output formats
- `docs/runbooks/` — production watch, alerting, and rollback procedures
- `tasks/todo.md` — short open-items register
- `AGENTS.md` — working guide for agents operating this repository
- `DEPLOYMENT.md` — current release, release procedure and the receipts index
- `CHANGELOG.md` — feature history
- `review/` — dated release receipts, review evidence and screenshot baselines

## Attribution

Company icons are bundled from Artificial Analysis public logo assets; Cursor's icon is from its official website. Omen Alpha uses the official Anomaly Co icon for its OpenCode distribution. These marks remain their owners' property. Upstream licensing: `data/UPSTREAM-LICENSE`, `data/UPSTREAM-SOURCES.md`.
