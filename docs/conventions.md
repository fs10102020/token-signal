# Conventions

The computation conventions this explorer follows come from the upstream
[real-api-pricing](https://github.com/Fei2411/real-api-pricing) project,
inherited with the data. This page is the English working summary of the
pinned upstream
[`CONVENTIONS.md`](https://github.com/Fei2411/real-api-pricing/blob/e525d84760f85eb3008184eb251a4663321d9f0a/CONVENTIONS.md)
(whose numeric values live in upstream
[`data/conventions.json`](https://github.com/Fei2411/real-api-pricing/blob/e525d84760f85eb3008184eb251a4663321d9f0a/data/conventions.json)),
followed by the contract under which upstream data is imported. The adopted
mirror of the numeric conventions lives in `data/meta.json` under
`pricingConventions`; where this page and the pinned upstream source
disagree, upstream wins. Adoption procedures: `docs/data-update.md`.

## 1. Core formula

**Real unit price = monthly subscription fee ÷ monthly usable tokens** — the
chart's X axis. The Y axis reuses external benchmark scores as published,
never recomputed, and charts connect the upper-right envelope as a Pareto
frontier. The core asset is the trustworthiness of the X-axis data; the
scores are relayed.

## 2. Token conventions

1. **Full token scope.** Input, cache reads, cache writes and output count
   alike; measured samples use the tool-reported total (cache is already in
   the distribution, not modelled separately).
2. **Saturated usage** — the price floor when a plan is fully used — with
   **1 month = 4 weeks** by default. A vendor's explicitly separate month
   pool keeps its own convention (currently Kimi: month = week × 5).
3. **Each point is a (plan, actually served model) pair**; the score is
   looked up for the served model.
4. **Workload conversion.** Any dollar or credit allowance, tiered rate or
   cross-model price ratio is converted to tokens with the project mixes in
   `pricingConventions`:
   - *standard* (default): 97% cache reads / 2.5% fresh input / 0.5% output;
   - *low cache* (channels measured below the standard cache rate: Step Plan):
     85% / 14.5% / 0.5%;
   - *gemini* (Google AI tiers): 90% cache reads / 9.5% fresh input / 0.5% output;
   - *Anthropic*: 97% cache reads / 2.5% cache writes / 0.5% output, with
     the fresh-input share priced at the 5-minute cache-write rate.
   These are comparison baselines, not measurements of any platform; mixes
   are chosen per channel by adjudication, never per sample.
5. **Measured samples with token breakdowns** are normalized the same way
   (segment worth ÷ share of the allowance → weekly worth × 4 weeks ÷ the
   channel's mix price). Samples without a breakdown keep the raw total,
   carry `workload=measured` and are labeled "not converted" on the site
   and in the README. Factory Droid is the known 30-day-window exception
   (month = weekly worth × 2).
6. **Cache writes** are not listed separately outside the Anthropic mix.
7. **Vendor multipliers are not comparable.** Claude's 5h window ratio,
   Google's token worth and Cursor's agent limits each mean something
   different and are never multiplied together.
8. **Cross-model derivations inside one plan** use official credit ratios
   (OpenAI) or posted price ratios (Cursor, Anthropic Sonnet/Opus) and
   carry medium/low confidence.
9. **No second-order corrections** (tokenizer differences, sub-100%
   utilization) — a footnote suffices.

## 3. Evidence levels

| Level | Sources |
| --- | --- |
| high | Maintainer panel screenshots, controlled saturating runs, official absolute token/credit tables |
| medium | ccusage + maintainer-stated percentages, official multiplier × one high anchor, several independent medium sources |
| low | A single statement, third-party summaries, cross-region or cross-tier assumptions |

- Every number traces to a URL or a maintainer statement; if none is found,
  record `notFound` — never invent a value or reuse a remembered old price.
- Contradicting sources are kept together and escalated, never silently
  resolved.
- `data_date` / `data_date_kind` / `data_date_from` record the date of the
  underlying evidence, not the adoption date; upstream's build keeps a
  `DATA_DATES` registry and fails when a date is missing.

## 4. Channel conventions (current)

- **Claude Max**: permanent convention since 2026-09-14; 5x derives from 20x
  by the adjudicated weekly-pool ratio (about 2×), not the 5h multiplier or
  the old 2.25 ratio.
- **Cursor**: a different channel from SuperGrok; the current decision is in
  the latest cursor adoption round.
- **Kimi**: month pool = week × 5; the ¥49 tier has no K3 access.
- **GLM Coding Plan**: official weekly credits with three peak factors
  (1×/1.5×/2×) are independent scenarios; the site's default is midpoint.
- **Step Plan**: domestic credit pool via the low-cache mix; international
  USD pricing is not adopted.
- **Google**: Antigravity quota is a shared token-worth pool; measured
  samples use the low-cache mix; Ultra 5x/20x are derived at low confidence.
- **FX**: CFETS central parity from `pricingConventions.exchangeRate`; old
  research rates are never rewritten.
- **Promotions**: every promotion states its end date and is re-checked
  after expiry; in-plan ≈$0 positions use the dedicated chart slot.
- **Snapshot date**: the site and README snapshot date advances whenever
  adopted values change; upstream fails the build on a moved `adopted.csv`
  with a stale snapshot date.

## 5. Chart and display rules

Upstream charting rules (this explorer renders its own presentation, which
never alters adopted values or scores):

- Log X axis, cheaper to the right (upstream orientation); the frontier is
  the upper-right envelope, non-frontier points are de-emphasized, and the
  frontier endpoints extend horizontally — the highest score toward the
  expensive side, the cheapest point to the right. This explorer's own axis
  direction is a separate, local presentation decision that never changes
  the underlying values.
- Co-located points merge with `/`-joined labels; free tiers are not
  plotted; unscored models are listed, not plotted; one chart per board,
  titled with the board name and snapshot date, and scores from different
  boards are never mixed.
- **Price precision**: full values (8 significant digits) are stored and
  drive ordering and frontier decisions; displays use the short form (up to
  5 decimals) and detail dialogs show the full value. Stored prices are
  never truncated for display.
- **Palette**: bright, clean, high-saturation channel colors, unique per
  channel (CIEDE2000 ≥ 15 between any two channels present in the data);
  the frontier line is near-black. The site's own theme accents are a
  separate, local system.

## 6. Import contract

How this repository consumes upstream:

- **Pinned revisions only.** Bundled data comes from one reviewed 40-hex
  commit of `Fei2411/real-api-pricing`, adopted a revision at a time with
  `npm run data:adopt -- --commit <40-hex> --write`; `main` is valid for dry
  runs only. The current pin lives in `data/meta.json` (`commit`,
  `pricingDate`) and the previous pair is archived under `data/snapshots/`.
- **One-way data flow.** The upstream `derived/` files (points, benchmark
  configurations and catalogue extracts) are imported as inert data. This
  project never pushes upstream, never re-derives economics and never
  mutates adopted values; local edits are limited to reviewed mappings,
  offer terms and provenance in `data/meta.json`.
- **No scale mixing.** Score maps per index version stay separate; missing
  scores are never filled from another version or channel and names are
  never fuzzy-matched onto unsupported configurations (see
  `docs/data-update.md`). Native benchmark bounds (`[0, 100]` on reviewed
  versions and percentage boards, `>= 0` Elo on Code Arena, signed Net
  Improvement % on Agent Arena) are preserved per benchmark.
- **Integrity.** Every import passes validation, then `data/integrity.json`
  is regenerated and the app verifies the manifest before the first render.
- **Attribution and licensing.** Upstream software is MIT
  (`data/UPSTREAM-LICENSE`); third-party sources and the required
  attribution are recorded in `data/UPSTREAM-SOURCES.md`.

## 7. Dates, time zones and number display

Working summary of [ADR-0007](decisions/0007-date-time-and-locale-display.md).

- **Calendar dates are publisher dates.** A `YYYY-MM-DD` value (`pricingDate`,
  `generatedAt`, benchmark and catalogue dates, `startsOn`/`endsOn`,
  `promo_until`) renders verbatim. It is never passed through a local-time
  `Date` getter and never shifted by the viewer's zone.
- **Timestamps show their UTC date.** `retrievedAt` renders the UTC calendar
  date inside `<time datetime="…" title="…">`; the exact instant stays in the
  attribute so it is recoverable from the page.
- **Eligibility stays on UTC dates.** Promotion windows and future-offer
  activation compare against `T00:00:00Z` / `T23:59:59.999Z` boundaries and
  `toISOString().slice(0, 10)` for "today".
- **Beijing windows are quoted, never converted.** Peak/off-peak windows are
  published in Beijing local time (UTC+8) and the UI says so. No timezone
  conversion code exists.
- **Display numbers follow the locale, exports do not.** `displayNumber()` and
  `axisTickLabel()` format through `Intl` for the decimal-comma locales (`de`,
  `es`, `id`, `pt-BR`, `ru`); every other locale keeps the canonical en-US
  shape byte-for-byte. `money()`, `usdLabel()`, `precise()` and `tokensFor()`
  read through the same formatter, so a German user sees `$1.234,50` and
  `18,33B`. CSV, CLI and JSON exports keep raw canonical values.
- **Saved views carry filters, not language.** `lang` lives in the tab
  (`?lang=` > `localStorage["ts-lang"]` > `en`); stored and imported views drop
  the stale key on load and applying a view never switches the language.
