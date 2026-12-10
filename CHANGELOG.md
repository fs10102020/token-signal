# Changelog

Release receipts and full evidence live under `review/`; the deployment history and receipts index live in `DEPLOYMENT.md`.

## 2026-12-10 — audit remediation, Birep UI consistency, Arena score bounds & docs consolidation

- **UI consistency, RTL & WCAG 2.2 AA fixes:** fixed RTL centering and narrow-viewport containment for `#palette` and `#footer-device`, restored sticky desktop `.ranking-table thead th` (`overflow: clip` + `top: 52px`), fixed light-mode `3:1` borders on `.button.danger` and `#label-lock[aria-pressed="true"]`, added `zh-CN` trigger gap, mirrored RTL `#usage` slider fill and logical `.summary-filter`/`row-linked` borders, fixed `.view-status` specificity, styled active `.dialog-nav-item[aria-current="true"]`, unified `.provider-picker > summary` with `.listbox-trigger` (`12px/40px` + SVG chevron), aligned `#export`, `.allowance-label`, `11px` `<kbd>`, removed `#palette` blur/shadow & dead `#modal-eyebrow`, guarded phone Tab auto-dock (`!wide.matches`) in `app-pip.js`, and refreshed desktop screenshot baselines.
- **Scale-aware Arena bounds, SW, CLI & bundler:** added explicit `minScore`/`maxScore` metadata per benchmark in `model.js` (`board-code-arena` `[0, null]`, `board-agent-arena` `[null, null]`, others `[0, 100]`), ordered unscored rows strictly after finite negative scores in `selectRows()` and `showCompare()`, synced `#score-min`/`#score-max` input bounds dynamically on render, allowed negative CLI score flags and forwarded `--as-of` to CSV exports, fixed `sw.js` cold-start offline `releaseId()` fallback and `board-configurations.json` caching, fixed missing `node:os` import in `check-performance.mjs`, cleaned orphaned standalone `modulepreload` tags and social PNG bloat in `build-standalone.py`, and unified Playwright Chromium fallback discovery across all 23 browser suites.
- **Docs & repository cleanup:** rewrote `AGENTS.md` (harness-agnostic, Fish-safe, zero pre-code plan gates), reconciled `README.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `docs/**`, and `tasks/todo.md` with `1647599`, and removed 6 tracked root scratch files plus 13 already-landed `.patch` files under `review/plans/`.

## 2026-12-04 — pricing snapshot e525d84, AA Intelligence v5.0.2 default, AA Coding v2.1 and Vals.ai benchmarks

- **Pricing adopted at `e525d84` (2026-12-02), 345 → 410 points (382 subscriptions, 28 metered API references; 97 model families).**
  `74` new plan × model rows enter (including **OpenDesign Go** `11` rows,
  China-gated **Alibaba Cloud Bailian Token Plan** `20` rows across Lite/Essential/Standard/Pro,
  **Step Plan** `10` peak/off-peak `step-5` rows and `4` legacy `stepfun_max_old_cn` rows,
  **Command Code GOAT** `+7`, **OpenCode Go** `+5`, **Devin** `+6`, **Google AI** `+3`,
  **Kimi Allegretto** `+3`, and `7` metered APIs), `19` existing rows are modified,
  and `9` rows retire (`step-5-preview` across Command Code GOAT, OpenCode Go and Step Plan,
  plus `opencode_go::{glm-5.2, kimi-k2.7-code, longcat-2.0}`). All `410` rows
  carry `standard` classification (`0` promotions): `devin_pro::swe-2` transitions
  to standing unmetered (`promo_until: null`, `endsOn: null`). Ten Gemini rows
  adopt the new `gemini` workload (**90% cache reads / 9.5% fresh input / 0.5% output**),
  with support added in `model.js` and `i18n.js` ([`review/upstream-2026-12-04/offer-terms.md`](review/upstream-2026-12-04/offer-terms.md)).
- **AA Intelligence Index v5.0.2 becomes the default benchmark**
  ([ADR-0014](docs/decisions/0014-aa-v5-0-2-and-vals-ai.md), superseding v5.0.1's
  default literal in [ADR-0013](docs/decisions/0013-default-benchmark-v5-0-1.md)).
  Incorporating Terminal-Bench 4.1 and regraded FrontierCode-AA 2.0, v5.0.2 scores
  `234` of `410` rows (`57.1%`) and `45` of `97` active model families (`46/82`
  reviewed slots including retired `step-5-preview`; `165/321` default-visible rows).
  `data/aa-catalogue.json` holds the v5.0.2 extract (`293` configurations across
  `210` releases), `data/aa-catalogue-v5.0.1.json` archives v5.0.1 (`290` configurations),
  and the refresh receipt sits at
  [`review/aa-2026-12-04/README.md`](review/aa-2026-12-04/README.md)
  ([`catalogue-adoption-5.0.2.json`](review/aa-2026-12-04/catalogue-adoption-5.0.2.json)).
  Older AA Intelligence versions (`v5.0.1`, `v5.0`, `v4.3.2`, `v4.3`, `v4.2`, `v4.1.1`)
  remain selectable with zero cross-version score filling.
- **AA Coding Agent v2.1 (`aa-coding-2.1`) added as a separate scale.** Maps `22/97`
  model families (`115/410` rows, `2026-11-21`) in `meta.codingScoresV21` while
  preserving `aa-coding-1.5` (`19/97` families, `125/410` rows) and `aa-coding-1.4`
  (`20/97` families, `64/410` rows).
- **Vals.ai added as a strictly separate reviewed benchmark family**
  (`data/vals-catalogue.json`, `scripts/catalogue-vals.py`,
  [`review/vals-2026-12-04/README.md`](review/vals-2026-12-04/README.md)):
  **Vals Index v2.2** (`vals-index-2.2`, `45` Vals models, `34/97` families [`31` exact, `3` alias], `194/410` rows),
  **Vibe Code Bench v1.1.1** (`vals-vibe-code-1.1.1`, `53` Vals models, `40/97` families [`36` exact, `4` alias], `213/410` rows),
  and **Terminal-Bench 4.0 (Vals.ai)** (`vals-terminal-bench-4`, `72` Vals models, `54/97` families [`48` exact, `6` alias], `292/410` rows),
  with explicit `VALS_MODEL_MAP` records across all `97` models and zero cross-filling.
- **Upstream boards, downloads, vendored records and assets:**
  `data/board-configurations.json` regenerated (`448` configurations across `8` boards;
  `board-aa-intelligence` upgraded to v5.0.2, `board-terminal-bench-4-aa` to
  Terminal-Bench 4.1 (AA), `board-aa-coding-agent` to Coding v2.1);
  `data/vendor/real-api-pricing-e525d84/` vendored; `data/downloads/` regenerated
  (`410` points, `1,552` mappings, `448` configurations, `1,299` evidence links);
  `data/integrity.json` updated (`10` data files); `assets/inclusionai_small.jpg` added;
  and new benchmark/workload keys ship across all twelve locales (`713` English base keys),
  bringing the deploy set to `67` files.

## 2026-11-29 — dialog steppers & accessibility polish (`dpl_6ZHrPftPAuYkZVuwjcKRNpsfKuqt`)

- Dialog numeric inputs (`budget-form`, custom provider rates, and the usage simulator)
  now render the site's `−/+` `.number-field` stepper component instead of bare browser spinners,
  wrapping cleanly to two or one column down to `320px`.
- First `Tab` automatically docks the wide floating statistics card (`app-pip.js`) to satisfy
  WCAG 2.4.11 focus-not-obscured rules; provider logos wait for decode before passing checks.

## 2026-11-23 — snapshot card, frontier tour & usage simulator (`dpl_9AcF3Qiu5mVPLyMFck94SFRteTdf`)

- Added a **Snapshot** canvas/PNG and plain-text summary dialog (5th app-bar action)
  backed by pure helpers in `app-core.js`, an interactive **Frontier tour** across plotted
  frontier options, and a **Usage simulator** inside the detail dialog.
- Shell files in `sw.js` switched background revalidation from `cache: 'reload'` to
  conditional `cache: 'no-cache'` and removed redundant archive catalogues from precache.

## 2026-11-20 – 2026-11-21 — instrument redesign v2, command palette & cross-highlighting (`dpl_GmWYvS1894rtHF7kqoHwmY2rgVpQ` -> `dpl_GxBMpHBZ9sxGw3PCxuB8ThoP5zux`)

- **Instrument redesign:** shipped `assets/fonts/AlloVariable.woff2` (`ROND=40`, tabular figures),
  warm graphite (`#131311`) / warm paper (`#F1F1ED`) surface tokens, 2-radius system (`6px` frames / `2px` controls),
  52px sticky bar with `<h1 class="sr-only">`, custom accessible component family (`.listbox`, `.number-field`,
  `.segmented-item`, range, custom checkbox), consolidated 12 dialogs into 8 (adding `Glossary`,
  moving presets to `Views`, moving prices/eligibility to `Methodology`, moving CSV to `Data`),
  removed colored value dots (`color` + weight `600`/`540`/`480`), and replaced physics hover chips
  with a deterministic 8-slot `Nearest` solver + footer `#label-lock`.
- **Command palette & interaction:** added lazy `Ctrl/Cmd+K` palette with pointer/touch trigger in the footer,
  row↔chart hover cross-highlighting, authored initial frontier draw animation, and accessible
  listbox/trigger naming refinements across all 23 browser suites.

## 2026-11-16 — upstream 2026-11-10 snapshot, AA v5.0.1 default & Devin SWE-2 standing terms (`dpl_Db5crecaNPzna15zgppzMroc5NiX`)

- Adopted `aa-intelligence-5.0.1` (`modelScoresV501`, [ADR-0012](docs/decisions/0012-aa-v5-0-1-patch-revision.md) / [ADR-0013](docs/decisions/0013-default-benchmark-v5-0-1.md))
  and updated Devin SWE-2 offer classification.

## 2026-10-28 — upstream pricing refresh and the AA Intelligence Index v5.0

- **Pricing adopted at `63e8bee0` (2026-10-27), 328 → 337 points.** Fourteen new
  plan × model points: the Kimi v2 tiers (Plus/Pro/Max/Ultra on K3 and
  K2.7 Code, weekly cap replaced by a 5-hour window plus a monthly pool, drawn
  at the international list fee), Google AI Pro · Gemini 4 Argon,
  OpenCode Go · Claude Haiku 5.5 / Gemini 4 Argon Contributor / Step 5 Preview,
  and Command Code GOAT · Claude Haiku 5.5 / Ling 3.1 Flash. Five OpenCode Go
  points retired (Grok 4.6, Kimi K2.6, MiniMax M2.7, DeepSeek V4 Flash and its
  vision variant) and 22 rows whose allowance or price moved (8 of them revisions of existing rows), each with upstream's
  dated decision note. Every new point carries reviewed offer terms; the 21
  metered API references are unchanged.
- **AA Intelligence Index v5.0 is selectable** ([ADR-0011](docs/decisions/0011-aa-v5-index-version.md)).
  The 2026-10-27 revision changes nine evaluations, so its scores are not
  comparable with v4.x (GPT-6 Astra 53 → 57, GLM-5.3 45 → 32, Claude Sonnet 5.5
  56 → 54). AA has re-scored 76 of its 715 models, which covers 23 of the 67
  reviewed slots here and 131 of 337 rows, so **v4.3.2 stays the default** and
  v5.0 ships first in the selector. A v5 refresh records the 44 unscored
  reviewed slots as explicit `unmatched` gaps — a v4.x number never crosses the
  version boundary — and `meta.aaV5Unmatched` names them.
- **Catalogue and receipts.** `data/aa-catalogue.json` is the v5.0 extract (272
  models, 77 scored); the v4.3.2 extract is preserved at
  `data/aa-catalogue-v4.3.2.json` and all four are linked from the coverage
  dialog. The refresh receipt is `review/aa-2026-10-28/catalogue-adoption-v5.0.json`
  (23 refreshed / 67 reviewed, methodology v5.0 proven).
- **Upstream records re-vendored** at the new commit: `adopted.en.json` and the
  research-file list moved to `data/vendor/real-api-pricing-63e8bee/`, the
  downloads pack was regenerated (337 points, 1,669 mappings, 525
  configurations, 970 evidence links), and `tests/owner-slug.test.mjs` now fails
  if the vendor record, the pack and `data/meta.json` disagree about the pinned
  revision instead of pinning a historical owner spelling.
- Two new dictionary keys (`bench.aa5`, `coverage.catalogue5`) ship in all
  twelve locales: 675 base keys / 690 Russian keys. The deploy set grows to 62
  files with the preserved catalogue extract.

## 2026-10-22 — per-locale i18n lazy loading, app extraction & owner normalization (S1, S3, S7, D5)

- The first-load graph fell from **284,676 to 116,633 gzip bytes (−59%)**.
  `i18n.js` now carries the runtime plus the inline English dictionary
  (725,512 → 56,689 bytes raw, 186,499 → 18,049 gzip) and the other eleven
  dictionaries ship as one chunk per language in `i18n/<code>.js`, fetched
  when a visitor opens that language. An English visitor downloads no
  dictionary at all; a visitor who opens another language pays one extra
  13.9-17.8 KB gzip chunk.
- A locale is loaded before the first render, so the page never paints English
  labels under a foreign `<html lang>`. If a chunk cannot be fetched the page
  stays in its current language, the picker reverts, and the new
  `toast.localeFailed` string explains why. English needs no fetch at all.
- The service worker precaches the English core only and serves a locale chunk
  network-first, caching it on first use: offline switching keeps working for
  the locales that were opened before, and a locale that was never opened
  falls back to English instead of breaking the page.
- The standalone single-file build inlines every locale, so the `file://`
  edition keeps all twelve languages; the build now asserts that each one is
  present in the bundle.
- `npm run i18n:check` proves the dictionary contract *and* the file layout:
  one chunk per locale, the complete English key set in each, and the
  checked-in files exactly as `scripts/split-i18n.mjs` produces them. The
  reviewed-JSON merge tool now rewrites `i18n/<locale>.js`.
- New performance budgets pin the largest chunk (20,000 gzip bytes) and the
  worst non-English first visit (155,000 gzip bytes); the first-load budget is
  re-pinned from 300,000 to 130,000. The timing medians are untouched.
- Decision and rationale: [ADR-0010](docs/decisions/0010-i18n-lazy-load.md),
  which supersedes [ADR-0008](docs/decisions/0008-i18n-lazy-load-deferred.md).
- `app.js` 2,189 → 1,754 lines (S1): the 428-line floating-statistics binder
  moves to `app-pip.js` and the detail-dialog note builder to `app-detail.js`,
  registered in the allowlist, the service worker, the standalone build, the
  preflight lists and the file tables. Behaviour is unchanged — float-card 31/31
  and every screenshot baseline byte-identical.
- Every adopted row cites its record (S7): the sixteen rows whose notes name no
  vendor page now link the commit-pinned upstream adoption record on the
  canonical owner instead of rendering an empty fold. Evidence links 935 → 951;
  `check-evidence` asserts all 328 rows carry an absolute https link.
- One upstream owner (D5): `SOURCE_REPO`, the refresh fetches, the footer, the
  CLI and four suite assertions move to `Fei2411`; frozen snapshots and the
  downloads pack keep their original URLs because rewriting them would change
  data provenance. A guard fails if a live path builds the retired redirect.

## 2026-10-21 — locale number display, UTC date policy and language-safe saved views

- Display numbers format through `Intl` for the decimal-comma locales (de, es,
  id, pt-BR, ru); every other locale keeps the canonical en-US shape
  byte-for-byte, so the existing screenshots and geometry stay stable. A
  German reader now sees `$1.234,50` and `18,33B` where the page previously
  showed `$1,234.50` and `18.33B`.
- `money()`, `usdLabel()`, `precise()`, `tokensFor()` and the chart axis ticks
  all read the same cached formatter instead of each formatting its own way.
  CSV, CLI and JSON exports keep raw canonical values (`39.5`, not `39,5`).
- Dates follow one written policy: a `YYYY-MM-DD` value is a calendar date in
  the publisher's frame and renders verbatim, a UTC timestamp renders its UTC
  date, and the exact instant stays recoverable in a `<time datetime>` element.
  A viewer west of UTC can no longer see yesterday's snapshot date.
- Saved and imported views drop a stale `lang` key. Applying a saved view
  stores data filters only and can no longer switch the interface language,
  which belongs to the tab (`?lang=` > stored preference > `en`).
- Decision and rationale: [ADR-0007](docs/decisions/0007-date-time-and-locale-display.md);
  working summary in `docs/conventions.md` section 7.

## 2026-10-21 — standalone build hardening, shared CSV escaping and the dependency audit gate

- The standalone single-file build fails loudly instead of silently: every
  source rewrite is an assertion, the `export` strip only matches top-level
  declarations (it no longer eats the word "export" inside translated
  sentences such as "There is no chart to export in this view."), and inline
  text and script blocks are escaped. A drifted anchor now stops the build
  rather than shipping a broken file.
- `csvCell()` is shared by the ranking and comparison exports, so plain numeric
  literals are no longer apostrophe-escaped: `-1.09`, `+1.5` and `-1.09e-7`
  stay numbers instead of becoming text (235 cells in the shipped downloads
  pack). A value that merely starts with a sign is still guarded.
- `npm run audit` is a real gate: the production dependency tree must have
  zero advisories and every dev-only advisory must match
  `security/audit-baseline.json`. CI runs it after `npm ci`. `npm run
  audit:update` regenerates the baseline from a live audit, and `--json`
  prints the verdict for scripts.
- The floating-card morph geometry moved into `app-core.js` and is
  unit-tested; dead symbols, unused i18n keys and superseded CSS are gone.
  [ADR-0007](docs/decisions/0007-date-time-and-locale-display.md) and
  [ADR-0008](docs/decisions/0008-i18n-lazy-load-deferred.md) are committed;
  the per-locale lazy-load split is deferred, not cancelled.

## 2026-10-18 — filter value migration, plan system and the print surface

- One sanitizer now guards every path into the filter state — shared links,
  stored views and imported view files. A retired enum value (a saved
  `labels:nearby`) can no longer blank a select and keep writing the stale
  value back into the address bar. Unknown values fall back to defaults, the
  legacy `benchmark=current` alias still resolves to v4.2, and the search
  query is capped.
- Print is a supported output surface. A print-only token reset maps the
  active theme and accents to ink-safe values, `@page` sets the paper
  margins, `print-color-adjust: exact` keeps data-bearing fills visible, and
  the ranking returns to table semantics with a repeating header because
  paper width falls under the phone breakpoint. Toolbars, filters, the
  floating card and row controls are dropped.
- The committed plan system arrives: `docs/plans/` holds the plan index and
  template, `tasks/todo.md` is the short open-items register, and
  `npm run i18n:check` / `npm run i18n:stats` are the locale contract and
  payload tools.

## 2026-10-18 — contract and snapshot tests split, and the saved-view record pinned to version 2

- The unit suite separates what the code promises from what the current
  snapshot happens to contain. `tests/snapshot.test.mjs` holds the pinned
  literals for the adopted upstream revision (row composition, plan
  composition, benchmark versions) and `tests/model.test.mjs` asserts
  behavior, so re-adopting a reviewed pricing revision edits the snapshot
  file instead of rewriting the contract tests.
- The saved-views record is version 2 and the browser suite pins it: the
  stored record, the exported view file and the watchlist export all carry
  `version: 2`, and a version-1 record still migrates on read.

## 2026-10-18 — provider hardening, crash-visible verification counters and scheme-less evidence links

- Importing a provider file now names the problem instead of failing
  silently: an unreadable file or an unsupported version is reported in the
  dialog, and a file with some unusable entries imports the valid providers
  and lists every skipped entry.
- A suite that exits non-zero without a `FAIL` line is classified as
  **crashed**, not as a zero-failure pass, and the run fails. The verification
  summary now records the verdict, the git head and the host load beside the
  per-suite results, and every suite log names the code it measured, so a
  copied log or summary is self-describing.
- Upstream evidence notes that cite a documentation site without a scheme
  (`docs.x.ai`, `platform.claude.com/docs/en/about-claude/pricing`) are now
  linked: the downloads pack carries 935 evidence links and the link-less
  entries fall from 33 to 16.
- The pricing conventions source is re-pinned to the adopted revision, and
  the integrity manifest is regenerated to match.

## 2026-10-18 — extracted app core, CSP report-only, first-paint localization and the toolbar restyle

- `app-core.js` holds the pure chart and ranking helpers extracted from the
  explorer, so they are unit-tested instead of only exercised through the
  browser. Boundary, cap and epsilon regressions are pinned.
- A `Content-Security-Policy` ships in **report-only** mode: it is delivered
  as a header, asserted by production verification, and the verifier fails if
  an enforcing policy ever appears. The inline theme bootstrap is hashed, so
  the policy names the exact script it allows.
- The first paint is localized. The interface renders in the active locale
  before the ranking appears, and the `lang`/`dir` attributes are only
  rewritten when they actually change.
- The explorer header actions become dense chips that share the fee-chip
  face: intrinsic width, the xs radius and 11px type, while still staying
  buttons and keeping the 40px desktop / 44px touch control floor.
- Performance budgets now cover time-to-content, INP and the expanded-chart
  path, and the code budget is measured over the real first-load graph
  rather than a short list that could not fail on what ships.
- `npm run test:coverage` enforces the recorded 99.46% line / 85.90% branch
  floors for the unit-tested runtime modules (`*.js`); `npm run preflight` runs the
  same measurement with `--advisory`, so a coverage dip is reported on every
  push without blocking unrelated work.
- `npm run hooks` points Git at the committed `.githooks/`; its `pre-push`
  hook runs `npm run preflight`. A bypass must be deliberate via
  `SKIP_PREFLIGHT=1` and named in the report.
- `tests/suites.test.mjs` keeps `SUITES` and `scripts/check-*.mjs` in lockstep.
  The orphan `check-chart-performance.mjs` diagnostic is deleted: it had no
  assertions, was never in `SUITES`, and ran 24 ten-second workloads that no
  gate consumed.
- Pipeline tests now cover `scripts/lib/qa.mjs` (ports, server wait/start, the
  exclusive lock, per-suite spawn/log counting and results printing) and the
  remaining `deploy-files` helpers (`publicFiles`, `sha256Map`).

## 2026-10-18 — phone card labels, fee-band copy and a live-region fix

- The phone card layout labels each column from the row markup
  (`data-card-label`) instead of hardcoding English per column, so the score,
  confidence, fee and cost labels follow the active locale in all twelve
  locales while the English layout is unchanged.
- The lowest fee band reads `$0–$30` (it was `$0–30`), and the allowance
  note discloses that fees above $300 belong to no band. Fee chips carry
  `dir="ltr"` in Arabic and Urdu so the numbers read left to right.
- An invalid filter range no longer leaves a stale result count in the live
  region: the status is cleared, and the announcement contract is unchanged.

## 2026-10-18 — documentation truth, decision records, data-tooling fixes and publish authority

- The documentation set is reconciled with the code: the README points at
  `DEPLOYMENT.md` for the current release, the suite and check counts are
  corrected, and the i18n, privacy, data-update and conventions pages are
  added or repaired.
- `docs/decisions/` records the standing decisions as dated ADRs (0001–0006)
  with a resolved-open-questions ledger, so a later cleanup does not re-open
  a settled question.
- The data tooling is hardened: the upstream owner is canonicalized, the
  board-configuration fetch has a timeout, the catalogue methodology and
  version are gated before an adoption is accepted, and `docs/data-update.md`
  describes the real steps.
- The standing publish authorization is written down once, in `AGENTS.md`,
  as the single owner of "publish after the gates are green".

## 2026-10-17 — performance budgets over the real first-load graph, and motion budgets that fail a stall

- The compressed-code budget is measured over the actual first-load graph
  instead of a hand-written list, and the ceiling is re-pinned to 300,000
  gzip bytes. A drift guard compares that graph with the service worker's
  release list, so a module that ships in one and not the other fails
  instead of silently falling behind the shipped code.
- The motion suite gains median and ceiling budgets instead of a single
  per-sample limit, asserts the longest-task time, and aligns with the
  320 ms morph duration. One over-budget sample on a busy host no longer
  reds an otherwise green run, while a real stall still fails immediately.
- `scripts/lib/qa.mjs` now owns the remote suite sets. `TARGETED_REMOTE_SUITES`
  is `check-browser`, `check-compact`, `check-polish`, `check-views` — the
  curated set used when Vercel's managed-challenge budget rules out the full
  matrix. `scripts/verify-production.mjs --targeted` runs that set on each host
  (`--suites` still runs the full matrix; passing both is an error), and
  `scripts/release.mjs --targeted` passes it through candidate and alias
  verification.
- A new `targetedRemote` receipt block records the mode, requested set,
  per-host suite results, checks and failures. Release reports and
  `DEPLOYMENT.md` entries now say "remote suites skipped" instead of "0 suite
  checks" and list the targeted runs separately. The ranking-options-measure
  receipt is corrected: `check-views` was not in its remote set, so the
  confidence-column toggle and density-change paths were local-only and are
  no longer attributed to `check-browser`/`check-compact`. The
  i18n-ten-locales receipt gains the same block for its 121 targeted checks.

## 2026-10-17 — localized confidence values, Russian plurals and locale-aware header geometry

- The confidence column reads a dictionary value map, so "high / medium /
  low" is translated instead of hardcoded English. The English output is
  byte-identical.
- Russian plural strings gain their `Few` form, and the locale contract
  tool checks the key sets, placeholders, inline HTML, Russian plurals and
  the picker autonyms.
- The Token allowance switch keeps the title's row in the longest locales
  (English, Spanish, German, Russian) instead of only in English: a
  same-row assertion checks the vertical overlap, the shared centre line and
  the switch's own single line at 360/390/430/760 px. The `html lang`
  attribute is asserted so a dropped `?lang` cannot quietly turn the test
  back into an English-only check.
- The fee chips get an explicit role table (grouped selectors, an inversion
  fix and a radius probe) so the segmented controls and the fee bands cannot
  be confused for one another.

## 2026-10-16 — first-load integrity reads each file once, and the pricing audit is guarded

- The bundled data files are fetched exactly once per cold load. The
  integrity hash now covers the bytes that render, instead of a second
  request to hash separately.
- The pricing audit block in `data/meta.json` is validated on load and
  rendered through a safe view, so a missing or tampered block yields an
  em-dash review date, no eligibility note and inert links rather than a
  crash or an unescaped `href`.
- The GLM scenario labels route through the dictionary on all five surfaces
  that show them.
- The right-to-left pass is Tier-1: physical left/right properties become
  logical ones, the direction-aware pan follows the writing direction, and
  the scatter plot is pinned to left-to-right because its geometry is
  data-driven in CSS pixels.
- `scripts/verify.mjs` folds duration-budget breaches into its final exit
  code: a suite over 300s or a total over 12 minutes exits non-zero. Before,
  a breach only set `process.exitCode`, which the explicit
  `process.exit(ok ? 0 : 1)` discarded — the 2026-10-15 pip-undock-tuck-feealign
  local verification ran 789.1s (`qa/2026-10-15T00-38-00-431Z/summary.json`,
  24/24 suites green) and still exited 0. Suites over 150s keep their report
  line and stay non-fatal; `npm run release` aborts on the non-zero exit as it
  already does for any failed verify.

## 2026-10-16 — i18n-ten-locales (shipped)

- Ten more UI locales — es, hi, ar, bn, pt-BR, ru, ur, id, de and ja — join
  en and zh-CN for twelve locales in the dependency-free `i18n.js`
  dictionary, with translated plan names where upstream supplies them,
  locale-specific plural forms (including Russian's Few) and the zh yi/wan
  token units.
- The footer Language selector persists to `ts-lang`; `?lang=<tag>` is
  authoritative for that load, wins over the stored preference and is then
  persisted. Arabic and Urdu set `dir="rtl"` on the document; every other
  locale stays left-to-right.
- English remains the default and the only language for CSV/CLI output; the
  standalone build embeds the same dictionary.

## 2026-10-16 — ranking-options-measure (shipped)

- The View menu gains a Confidence column toggle; the density option is hidden
  where the card layout makes it meaningless.
- The Token allowance measure switch becomes a fee-chip-style segmented
  control, with refreshed screenshot baselines.

## 2026-10-15 — pip-undock-tuck-feealign (shipped)

- The docked statistics pill undocks from its repositioned position, with a
  live progressive tuck and seeded promote.
- Short-flight morphs scale down under a cap (removing the measured crawl),
  and tuck state is cleared on every non-dock/release path.
- Fee-band chips are right-aligned to the panel edge.

## 2026-10-14 — pip-docked-reposition (shipped)

- The docked pill drags vertically while a tap still undocks; keyboard
  reposition is supported.
- Dock handoff uses one layout with safe clip endpoints; docked reloads clamp
  into view, and a frame-0 continuity test guards the morph.

## 2026-10-14 — feature release (shipped)

- Scatter chart zoom, pan and reset.
- First i18n wave: an `i18n.js` locale module for English and Simplified
  Chinese, a persisted language toggle, `lang` URL state, CN plan names and
  yi/wan token units; new `check-i18n` suite.
- Offline CLI over `model.js` (price, allowance, query, list, show, compare)
  and a pinned derived downloads pack with a footer dialog.
- Per-point adoption evidence with methodology expansion, a fee-band selector,
  column-header sorting and legend click-to-filter, the ≈$0 promotion with its
  end date, and a sparse-board coverage note.
- Copy and behavior fixes: legend "Poor", singular result count, CSV Unmetered
  rate, mapping-vs-allowance confidence, reflective sort arrows,
  All-configuration row actions and the High-score chip on boards without a
  threshold.

## 2026-10-13 — upstream leaderboard boards and custom relay providers (shipped)

- Benchmark selector gains an "Upstream leaderboards" group: 8 boards
  (AA Intelligence Index, Terminal-Bench 4.0 + AA variant, Code Arena,
  Agent Arena, AA Coding Agent Index, OpenDesign Arena, DeepSWE v1.1) in
  native units, with a rescaled chart axis, per-kind stat labels, †
  vendor self-report badges, an unmatched-count status line and a
  Confidence column.
- Best/All configurations switch backed by `data/board-configurations.json`,
  generated by `scripts/build-board-configs.mjs` and fetched lazily only
  for the All view on board benchmarks.
- Browser-local custom relay providers (`providers.js`, `ts-providers` in
  localStorage) with add/edit/delete, JSON export/import and exact-name
  score reuse; unmatched names stay unscored.
- New suites: `tests/boards.test.mjs`, `tests/chart-axis.test.mjs`,
  `tests/board-configs.test.mjs`, `tests/providers.test.mjs`.

## 2026-10-07 — documentation consolidation

- Consolidated the documentation suite: `README.md`, `AGENTS.md`, `DEPLOYMENT.md` and this changelog rewritten to current state; dated release and plan sections removed.
- Removed `AGENT-HANDOFF.md` and `PLAN.md` (their content is folded into the current docs; git history retains both). `scripts/preflight.mjs` updated accordingly.
- `scripts/release.mjs` now demotes the previous "Current production release" heading when it inserts a new receipt, so only one section ever claims to be current.
- Historical reviews moved into `review/`: `STYLE-REVIEW-2026-09-28.md` -> `review/style-2026-09-28/`, `REDESIGN-REVIEW.md` -> `review/redesign-2026-09-25/`, `AUDIT.md` -> `review/audit-2026-09-28/`.
- Local-only leftovers (old plans, Orca debug logs, backups, saved pages, the original ChatGPT conversation export and build screenshots) moved out of the checkout to `/home/frontstreet/Desktop/token-signal/archive/`.
- Pending work recorded in `README.md`: the explorer top toolbar (Filters / Views / Share / Refresh) still needs the compact control treatment (user-confirmed 2026-10-07).

## 2026-10-03 – 2026-10-05 — product features, PWA and mobile polish (shipped)

- Service-worker shell revalidation: HTML/CSS/JS/icon/manifest files are served
  cache-first but refreshed in the background with `cache:'reload'`. A release
  that changes runtime code while leaving the data hashes (and therefore the
  cache name) unchanged now reaches returning installed clients on the next
  load instead of serving the old shell forever; data files stay cache-first.
- Seven VM-harness tests (`tests/sw.test.mjs`) lock the install/activate/fetch
  contract, including the no-revalidation-for-data and offline-failure paths.

- Desktop mouse panning for hidden-scrollbar strips: the quick-view presets (and
  the active-filter and value-legend rows) translate vertical wheel movement
  into horizontal panning while they overflow, support fine-pointer drag-to-pan,
  show edge fades, and hand scrolling back to the page at the ends or when the
  strip fits.
- Phone header compression: chart option labels sit under compact select boxes
  on the title line, and the ranking header keeps the result count beside the
  title with a simplified right-aligned `Value: ● Great ● Okay ● Bad` legend and
  centred view/sort/CSV controls.
- Chart header follow-up: the phone option boxes and the expand button share one
  32px-tall line top-aligned with the title (14px select type, 4.6em wide),
  down from 44px tall with 16px type, taking the header from 71px to 58.6px at
  390px while the footer keeps its 40/44px tap floor.
- One documented control system: budget presets use the same segmented
  treatment as the allowance tabs, text buttons and section resets sit on a
  32px dense floor with larger hit areas, terms and chips share the type scale,
  and the chart and footer selects share padding and radius, with the phone
  chart-header row as the documented compact exception.
- The floating-card dock tab is hidden outside the wide 4:3 viewport, so narrow
  layouts no longer render a stray unstyled button below the ranking.
- Five corrected UI behaviors: model names keep the original value-grade
  colors while the effective-cost value stays plain (review correction); the
  monthly-subscription, provider and confidence headings are visually removed
  but keep accessible names and the price fields read “Min USD/mo”/“Max
  USD/mo”; light accents split readable text/focus shades from vivid fills
  with boundaries; the floating card docks only on a release with 24px past an
  edge, never from momentum, animates with a 280ms transform/opacity
  transition and settles inside 1.2s; side-by-side panel headers share a
  height so their centerlines align.
- Footer trimming: the AA catalogue download links moved out of the footer and
  remain available in the Score coverage modal at every breakpoint.
- Saved views and a device-local watchlist: per-row and detail stars, a
  Watching preset with stale-offer explanations, a Views dialog with apply,
  delete, export, import and two-step clear-all, and versioned local records
  validated before storage is replaced.
- Corner radii now come from one token scale (`--radius-lg/md/sm/xs/pill`)
  across panels, dialogs, controls, badges and the floating card; the docked
  card stays rounded on every side and no raw pixel radii remain.
- P0 tooling: `preflight`, `verify`, `verify:production` and staged `release`
  commands, pinned dev tooling with a committed lockfile, command table,
  changelog and repository hygiene.
- Private `fs10102020/token-signal` repository with the full history.
- Provider unions with repeated `provider=` parameters and `v=1` share links;
  provider checkboxes, editable budget presets, per-section resets and mobile
  active-filter chips.
- Ranking view controls (column visibility, density), sticky desktop headers,
  per-row copy, and comparison zero/one-item states with CSV export.
- Glossary terms and centralized Intl formatting; print stylesheet; PWA
  manifest, generated icons, offline release cache with opt-in updates and a
  clear-data control; honest sharing for watchlists and oversized links.
- Screenshot baselines with a tolerant pixel diff, coverage reporting and
  per-suite duration budgets.
- SEO metadata, canonical/OG/Twitter tags, robots/sitemap, feature, privacy,
  keyboard and accessibility documentation.

## 2026-10-02 — single-row wide header fix

Fixed the wide header wrapping the preset strip onto a second line at 1440px
with a collapsed sidebar and added the expanded-chart toolbar-gap guard.
Receipt: `review/release-2026-10-02-header-fix/`.

## 2026-10-02 — compact UI and preset bar

Compact explorer spacing, chart controls in title rows, allowance rows on a
natural 12px gap, all six quick views in the top bar and the full-card floating
control treatment. Receipts: `review/release-2026-10-02-compact/`,
`review/topbar-presets-2026-10-02/`.

## 2026-09-29 — light palette review

Brighter accessible light tokens, 4% selection tint and rendered selected-row
contrast checks. Receipt: `review/release-2026-09-29-light/`.

## 2026-09-28 — floating statistics card

PiP-style draggable selection overview with docking, plus the interrupted
pointer-capture fix. Receipt: `review/release-2026-09-28-pip/`.

## Earlier

See `review/` and the receipts index in `DEPLOYMENT.md` for the
compact-header, redesign, style-review, light-theme and data-refresh passes.
