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
| `npm run test:coverage` | Unit tests with a Node coverage report; enforces the recorded 99.46% line / 85.90% branch floors for the unit-tested runtime modules. The current measurement is 99.80% lines / 89.94% branches. |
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
| `chart.js` | Frontier chip placement, floating hover-label physics/selection and directional keyboard navigation |
| `i18n.js` | Locale runtime: interpolation, plurals, number/token formatting, DOM hooks, document language/direction and the inline English dictionary |
| `i18n/<code>.js` | The other eleven locale dictionaries, imported on demand (one chunk per language) |
| `views.js` | Saved views and watchlist logic (pure helpers) |
| `providers.js` | Device-local provider-file import, validation and merge |
| `sw.js` | Offline release cache (hosted edition only) |
| `data/meta.json` | Pricing revision, benchmark versions, reviewed mappings and provenance |
| `data/points.json` | Adopted upstream pricing snapshot |
| `data/aa-catalogue*.json` | Versioned benchmark catalogues |
| `data/board-configurations.json` | Per-configuration rows for the All-configurations view |
| `data/downloads/` | Derived downloads pack served with the release |
| `data/integrity.json` | Hash manifest for the data files, verified before first render |
| `assets/` | Bundled logos, icons and the OG image |
| `cli/` | Offline CLI over `model.js` (price, allowance, query, list, show, compare) |
| `scripts/` | Preflight/verify/release pipeline, data tooling and browser check suites |
| `tests/` | Node unit tests (model, views, chart, catalogue, service worker, coverage, audit gate) |
| `security/` | Dependency audit baseline and policy; not deployed |
| `review/` | Release receipts, review evidence, committed plans and screenshot baselines |

The runtime is dependency-free: `index.html`, `styles.css`, seven ES modules and `sw.js`. Calculations and eligibility live in `model.js`; rendering derives from the same helpers. Serve this directory as the root, not its parent. The standalone `../token-signal.html` is a separate single-file build (embedded data and icons), not the Vercel deployment source.

Type is the platform UI stack (`ui-sans-serif, system-ui, sans-serif`) with a monospace stack for numerals; no webfont is bundled or fetched, so the display family is whatever the reader's platform provides.

## Data

- Pricing: [Fei2411/real-api-pricing](https://github.com/Fei2411/real-api-pricing), pinned revision and audit in `data/meta.json`. Latest adopted revision `3d1be6c8bd62a74a3b50c10eeace124b7241a5a9` (2026-11-10): 345 entries, 324 subscriptions and 21 API references. Refresh with `npm run data:diff`, adopt a reviewed revision per `docs/data-update.md`.
- Artificial Analysis: `data/aa-catalogue.json` is the v5.0.1 leaderboard extract (290 configurations); the v5.0 (272), v4.3.2 (697), v4.3 (646) and v4.2 (643) catalogues are preserved. **Default scores are v5.0.1**, with 29 of 82 served families scored (163 of 345 rows, 47%); v4.3.2 covers 65 families and 315 rows (91%) and stays selectable, as does v5.0 with 23, because AA has re-scored only part of its line-up and its payload now lists only the current generation. The shorter default ranking is the price of a current index and is recorded in [ADR-0013](docs/decisions/0013-default-benchmark-v5-0-1.md) ([ADR-0011](docs/decisions/0011-aa-v5-index-version.md), [ADR-0012](docs/decisions/0012-aa-v5-0-1-patch-revision.md)). Selectors v5.0, v4.3, v4.2, v4.1.1, Coding v1.5 and v1.4 remain separate. Different index versions must not be compared directly; missing scores are never filled from another version.
- Integrity: `data/integrity.json` hashes the pricing, metadata and catalogue files. It is checked in preflight, before the first render and during production verification. Adoption snapshots are retained under `data/snapshots/` and never deployed.

## Eligibility and interpretation

Legacy, historical and scheduled Sep 14+ offers are excluded by default and become active by evaluation date. China GLM existing-customer fees are not generally available new-user prices. Contributor offers require data sharing and region eligibility. GLM peak / midpoint / off-peak are alternative assumptions; midpoint is the default. MiMo's 00:00-08:00 Beijing night estimates require a time window and appear under special conditions; daytime rates are the default.

Value tiers use distinct effective token-price thirds within the current selection; they do not measure model quality. Allowance pools are shared and cannot be added. Unmetered promotions keep their fee but are excluded from finite-rate comparisons. Benchmark references identify tested reasoning configurations; subscription behavior can differ.

## UI

A responsive explorer with filters, an intelligence-vs-cost scatter chart (stationary selection, static Frontier chips or floating hover labels, keyboard navigation), a token-allowance chart, a value ranking with view/sort/CSV controls, comparison, saved views and a device-local watchlist. On wide viewports the selection overview floats as a draggable PiP-style card that slides and blurs into an edge tab. Themes: system/light/dark with five accents, device-local. Twelve locales (en, zh-CN, es, hi, ar, bn, pt-BR, ru, ur, id, de, ja) ship in one dependency-free dictionary: the footer Language selector persists to `ts-lang`, `?lang=<tag>` overrides it for a load and is persisted, and Arabic and Urdu render right-to-left. Display numbers follow the locale: the decimal-comma locales (de, es, id, pt-BR, ru) render `$1.234,50` and `18,33B`, every other locale keeps the canonical en-US shape, and CSV, CLI and JSON exports always use the canonical values. Saved views store data filters only, so applying a view never switches the interface language. CLI output stays canonical English; CSV headers and provenance columns are English-pinned while descriptive cells (plan names, conditions, workload basis) follow the active interface language. Details: [docs/features.md](docs/features.md).

## Verification

`npm run preflight` runs the fast gate; `npm run verify` rebuilds the standalone and runs the 23 serial browser suites (270 checks on the newest full run, including accessibility, cross-engine Chromium/Firefox and performance budgets) under a lock; `npm run verify:production` proves the deployed package (public-file SHA-256 parity on the immutable URL and both aliases, exclusion 404s, security headers). See `AGENTS.md` for the working rules and `DEPLOYMENT.md` for the current release and receipt index. Release evidence lives under `review/`; screenshot baselines are compared with a tolerant diff and refreshed only with `npm run screenshots`. Baselines are fail-closed: the performance, motion and screenshot suites exit 1 on a missing baseline (they never create one) and must be initialized deliberately with `--init-baseline`.

The deployed package also carries a `Content-Security-Policy` in **report-only** mode (`Content-Security-Policy-Report-Only`), hashed against the inline theme bootstrap so the policy names the exact script it allows. Production verification asserts the full header set — the report-only policy, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Frame-Options` and `Permissions-Policy` — and fails if an enforcing policy ever appears. Report-only is the standing decision ([ADR-0006](docs/decisions/0006-csp-report-only.md)); enforcement needs a superseding decision.

## Current release

`DEPLOYMENT.md` is the single source of truth for the current production release and the receipt index; the staged release updates it. This file does not duplicate the deployment id or date.

## Pending work

- Accepted i18n limitation: hi, bn, ar and ur render through the platform's system-font fallback. No webfont subsets are bundled; this is the status quo for the dependency-free runtime, not a regression, and bundling Devanagari/Bengali/Arabic faces stays out of scope.
- Accepted i18n limitation: de and ru text overflow is not reproduced or chased through screenshots; verification is delegated to the T1 locale-geometry extension (same-row/wrap assertions in the worst-case locales instead of en-only width pins).
- Accepted i18n limitation: display numbers use `Intl` only for the five decimal-comma locales (de, es, id, pt-BR, ru); every other locale keeps the canonical en-US digit and grouping shape, so a locale outside that set sees en-US numerals even though its text is translated. CLI and JSON exports stay canonical en-US, and CSV headers and provenance columns stay English while descriptive cells follow the active interface language. See [ADR-0007](docs/decisions/0007-date-time-and-locale-display.md).
- Per-locale i18n lazy loading is shipped: English ships inline with the runtime, the other eleven dictionaries are fetched as one chunk per language when a visitor opens that language ([ADR-0010](docs/decisions/0010-i18n-lazy-load.md)). The first-load graph fell from 284,676 to 116,633 gzip bytes.
- Wording: the Methodology dialog renders `method.scoresBody` with the *selected* benchmark's version but calls it "Default". With v5.0 selectable that reads wrong for any non-default choice. Fixing it needs one new key in all twelve dictionaries, so it is queued rather than patched into the current wave.
- Scheduled re-check: the AA Intelligence Index migration. v5.0.1 is the default ([ADR-0013](docs/decisions/0013-default-benchmark-v5-0-1.md)) while covering 163 of 345 rows (47%). Re-run `python3 scripts/catalogue-aa.py --version 5.0.1` on each AA revision and watch the scored share: if it stays near 47% across two pricing adoptions, ADR-0013's reversal trigger is met and the default decision is revisited.
- Scheduled re-check: the `devin_pro::swe-2` introductory promo ends **2026-10-31**. After that date run `npm run data:diff` and review the upstream snapshot (adopt if the offer expired, so the row leaves the default view through the existing state machine). No monitor runs by design.
- RTL support is Tier-1 only: logical properties for text alignment and glyph gutters, `inset-inline-end` for the toolbar and view menu, mirrored pagination chevrons, direction-aware strip panning, and `.scatter` pinned to `direction: ltr` because its positions are data-driven. Full mirrored-affordance polish remains a documented follow-on, not an open-ended pre-commitment.

## Documentation

- `docs/features.md`, `docs/keyboard.md`, `docs/privacy.md`, `docs/accessibility.md` — feature, keyboard, privacy and accessibility documentation
- `docs/i18n.md` — locale contract, dictionary workflow and the i18n tooling
- `docs/plans/` — committed plan index and the plan template; `review/plans/` holds review and spike plans
- `docs/decisions/` — dated architecture decision records and resolved open questions
- `docs/data-update.md` — the pricing and catalogue adoption runbook
- `docs/conventions.md` — the English summary of the upstream computation conventions and the data import contract
- `tasks/todo.md` — short open-items register
- `AGENTS.md` — working guide for agents operating this repository
- `DEPLOYMENT.md` — current release, release procedure and the receipts index
- `CHANGELOG.md` — feature history
- `review/` — dated release receipts, review evidence and screenshot baselines

## Attribution

Company icons are bundled from Artificial Analysis public logo assets; Cursor's icon is from its official website. Omen Alpha uses the official Anomaly Co icon for its OpenCode distribution. These marks remain their owners' property. Upstream licensing: `data/UPSTREAM-LICENSE`, `data/UPSTREAM-SOURCES.md`.
