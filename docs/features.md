# Features

## Ranking and filters

The explorer ranks subscription combinations by effective cost, monthly fee,
score or allowance. Filters cover search text, benchmark version and score
range, monthly USD range (with editable quick presets), providers (select
several to union them), GLM scenario, allowance confidence, restricted and
introductory offers, one-best-per-model and the Pareto frontier. Unscored
models stay visible but unranked unless a score range excludes them.

On phones, active filters appear as removable chips above the table, and each
filter section has a Reset control that appears only when that section is
non-default.

## Reading the results

Model names carry the value grade (great / okay / poor, measured in thirds of
the distinct token costs in the current results) as colour plus font weight —
600, 540 and 480 — so the grade still reads in greyscale and for colour-blind
readers, and each row restates it as screen-reader text. The legend beside the
heading is three coloured words and no marks, and no status dot appears
anywhere in the ranking. Unmetered offers stay neutral. The effective-cost
value is plain text. Score pills mark inferred
aliases with ≈ and Artificial Analysis estimates with *. The dashed chart line
is the frontier: options with no rival that is both cheaper and stronger.

Chart selection is stationary: click or focus a point to inspect it in the
panel below the plot. API reference points can be shown alongside
subscriptions, and Coding benchmarks can be selected from Filters.

The Labels menu picks None, Frontier or Nearest. Frontier paints the top columns
as labelled chips with dashed leader lines. Nearest places clean non-overlapping
chips near hovered or selected points through a deterministic 8-slot solver
(capped at 3 below 480px), with a lock/unlock toggle (`#label-lock`) seated in
the chart footer. Progressive spotlight quiets distant points during hover, row↔chart
cross-highlighting links table rows to plotted points, a Frontier tour steps across
frontier options, and scroll/+/-/0/drag pan and zoom the plot. On phones the
allowance measure switch beside the Tokens title keeps full labels while stepping
the heading down slightly below 430px/386px so the switch stays on the title row.

## Benchmark groups and upstream leaderboards

The benchmark filter carries three groups: ten reviewed Artificial Analysis
versions (Intelligence v5.0.2 default, v5.0.1, v5.0, v4.3.2, v4.3, v4.2,
v4.1.1; Coding Agent v2.1, v1.5, v1.4), three reviewed Vals.ai benchmarks, and
eight upstream leaderboards selectable as first-class benchmarks:

- Vals Index v2.2 — Accuracy %, 2026-12-03
- Vibe Code Bench v1.1.1 — Accuracy %, 2026-12-03
- Terminal-Bench 4.0 (Vals.ai) — Accuracy %, 2026-12-02

Upstream leaderboards:

- AA Intelligence Index v5.0.2 (upstream) — Intelligence Index, 2026-12-02
- Terminal-Bench 4.0 — Resolution Rate %, 2026-10-06
- Terminal-Bench 4.1 (AA) — Resolution Rate %, 2026-12-02
- Code Arena · WebDev Overall — Arena Score, 2026-10-19
- Agent Arena · Overall — Net Improvement %, 2026-10-19
- AA Coding Agent Index v2.1 (upstream) — Coding Agent Index, 2026-11-21
- OpenDesign Arena · Quality — Average task score, 2026-10-01
- DeepSWE v1.1 — Pass@1 %, 2026-09-22

Boards use their native units and are never cross-compared: the chart y-axis
rescales to each board's range instead of a fixed 0–100, the overview stat
reads HIGHEST ARENA SCORE or HIGHEST AGENTIC SCORE for arena and agentic
boards, and share links carry the board id.

Scores render with * for Artificial Analysis estimates, ≈ for inferred
aliases and † for vendor self-reports. A status line under the chart counts
points without a matching score — no score is ever inferred. The ranking
adds a Confidence column showing each row's board mapping confidence
(allowance confidence everywhere else).

A Configurations control sits beside the benchmark. Best score per model
(the default) keeps one row per model; All configurations expands each model
into its per-configuration rows (harness, reasoning effort, service mode,
score interval, per-task cost) from a lazily loaded table that is fetched at
most once and only when needed.

## Ranking view options

The View menu above the table controls which metric columns are visible
(score, confidence, fee, cost, tokens) and whether rows use the Compact or Comfortable
density. These preferences stay on the device. Filtered CSV export and static
dataset downloads live in the **Data** dialog (`Download CSV` always contains every
column regardless of UI toggles). Desktop headers stay sticky under the 52px bar
while scrolling, and every desktop row includes copy, watchlist star, and detail controls.

## Eight consolidated dialogs, Snapshot & Command palette

- **Eight dialogs inside `#modal`:** Model detail (including the interactive **Usage simulator**),
  Compare (up to 3 options), Methodology (combining methodology, **Prices & eligibility**,
  and provenance), Data (`Download CSV`, complete pack downloads, **Score coverage** & archives,
  and Sources), Glossary, Views (combining built-in presets, saved views, and budget presets),
  Device (`Offline data` and `My providers`), and **Snapshot** (downloadable 1200×630 PNG
  summary card and copyable plain-text summary).
- **Command palette (`Ctrl/Cmd+K`, or footer `Search and run`):** fuzzy jumps across
  models, benchmarks, theme, accent, language, filter toggles, and dialogs.

## Saved views and the watchlist

Star any option in the ranking or in its detail dialog to watch it. A **Watching**
built-in view inside the **Views** dialog filters the explorer to watched offers
and explains any watched IDs that are no longer in the pricing snapshot. Names, filters and the
watchlist are stored under one versioned local record (`ts-views`, currently
version 2); records written by earlier versions migrate when read instead of
being discarded, and an unknown version is rejected rather than coerced. The
Views dialog can apply, delete, export or import them, and clearing everything
needs a second confirmation.

Saved views store **data filters only**. The interface language is a tab and
device preference with the existing precedence `?lang=` > stored `ts-lang` >
`en`, so applying a saved view never switches the language; older stored or
imported views that carry a `lang` key have it dropped when they load.

## Custom providers

The footer My providers button opens a device-local list of custom relay
providers for comparing relay per-token rates against subscriptions. Each
provider has a name and per-model rates in USD per million tokens (input,
output, cached input); the blended cost uses the dataset token mix. A model
named exactly like a known model reuses its benchmark scores; anything else
stays unscored and never gets an inferred score.

Providers live in browser localStorage (`ts-providers`), never enter share
links and never leave the device. The dialog supports add, edit and delete
plus JSON export and import of a versioned `{version: 1, providers: [...]}` file.
An unreadable file or an unsupported version is named in the dialog; a file
with some unusable entries imports the valid providers and lists every skipped
entry instead of failing silently.

## Languages

The interface ships twelve locales: English, Simplified Chinese, Spanish,
Hindi, Arabic, Bengali, Brazilian Portuguese, Russian, Urdu, Indonesian,
German and Japanese. The footer Language selector applies a locale
immediately and stores it in `ts-lang`; a `?lang=<tag>` URL parameter is
authoritative for that load, wins over the stored preference, and is then
persisted like the other shareable state. Arabic and Urdu switch the document
to right-to-left (`dir="rtl"`); every other locale stays left-to-right.
English is the default. CLI output stays canonical English; ranking and
comparison CSV files keep an English header row and English provenance
columns, while plan names, condition labels and workload labels follow the
active interface language.

### Numbers

Displayed numbers follow the active locale. The five decimal-comma locales
(de, es, id, pt-BR, ru) render `$1.234,50` and `18,33B`; every other locale
keeps the canonical en-US shape byte-for-byte, so the English and Chinese
readings are unchanged. USD keeps its `$` mark in every locale; only the
decimal separator and the grouping change. CSV, CLI and JSON exports never
use the display formatters — they stay canonical (`39.5`, not `39,5`) so a
spreadsheet or a script reads the same value everywhere.

### Dates and times

Dates follow one written policy
([ADR-0007](decisions/0007-date-time-and-locale-display.md)):

- A `YYYY-MM-DD` value — the pricing snapshot, benchmark and catalogue
  dates, promotion start and end, the allowance evidence date — is a
  calendar date in the publisher's frame. It renders verbatim and is never
  shifted by the viewer's time zone.
- A UTC timestamp renders its UTC calendar date, and the exact instant stays
  recoverable from the page in a `<time datetime>` element (the provenance
  panel's snapshot and retrieval dates are wrapped this way).
- Eligibility comparisons stay on UTC dates: promotion windows and
  future-offer activation use `T00:00:00Z` / `T23:59:59.999Z` boundaries, so
  a viewer west of UTC never sees yesterday's snapshot.
- Beijing peak and off-peak windows are quoted exactly as published, in
  Beijing local time (UTC+8), and are never converted. They are an offer
  condition, not a time-of-day selector.

## Comparison and export

Two or three selected options open a side-by-side comparison with highlighted
best values; one selected option gets an explicit prompt and a single-row CSV
export. The comparison CSV and the ranking CSV both carry pricing provenance,
allowance evidence, offer conditions and benchmark metadata, plus score
interval, self-report flag and mapping confidence columns.

## Sharing

`Share view` copies a `v=1` link containing filters, sorting, chart options and
usage. Appearance, position, saved views and the watchlist are device-local
and never enter URLs. With a watchlist active the dialog offers a filters-only
link plus a watchlist JSON export; links over 8,000 characters fall back to a
lossless view-file export.

## Offline

The hosted edition registers a service worker that downloads the whole
verified release before activating and keeps the previous copy if a download
fails. The Offline data dialog shows the snapshot and download dates, installs
updates only when asked, and can clear the downloaded copy. Offline, upstream
pricing refresh is disabled and the cached snapshot is used.

## Print

Printing is a supported output surface, not a screenshot of the dark UI. A
print-only token reset maps the active theme and all five accents to ink-safe
values (`#111` text, white surfaces, darkened semantic grades), `@page` supplies
12/10/14 mm paper margins, and `print-color-adjust: exact` keeps data-bearing
fills such as graded names and allowance bars visible. Paper width would otherwise
match the 760px phone breakpoint, so print forces the ranking back to table
semantics with a repeating header. Toolbars, filters, the floating statistics
card, chart controls, the footer and row controls are dropped.
`scripts/check-browser.mjs` covers the result, including a real Chromium
`page.pdf()` probe that asserts an A4 PDF with a page box.

## Document exports

There is no generated PDF, Word, PowerPoint or Excel artifact, and no runtime
export button for them: print is the PDF surface, and CSV/SVG/JSON are the
downloaded data surfaces. If a Word edition of Methodology and Glossary is ever
added to the release pack, build it at release time only and repack it
deterministically — fixed ZIP entry order, fixed timestamp (for example
1980-01-01), normalized core properties and fixed compression — because raw
`python-docx` output embeds the build clock and is not byte-reproducible; verify
two builds are identical. Keep xlsx out: CSV is the canonical tabular export.
Neither `python-docx` nor LibreOffice (`soffice`) may become a preflight, test
or runtime requirement.

## Release gates

The features above are only as trustworthy as the gates that check them, and
the gates are part of the product:

- `npm run preflight` is the fast local gate: syntax, unit tests with an
  advisory coverage report, data/metadata/integrity validation, whitespace and
  the deploy-allowlist check. It never deploys.
- `npm run test:coverage` enforces the recorded 99.46% line / 85.90% branch
  floors for the unit-tested runtime modules, so a coverage drop is a
  reviewed change rather than a number that quietly follows the last run.
- `npm run audit` is the dependency gate. The production dependency tree must
  have zero advisories, and every dev-only advisory must match
  `security/audit-baseline.json`; CI runs it after `npm ci`.
  `npm run audit:update` regenerates the baseline from a live audit, which is
  a reviewed dependency change and never a way to silence an unexplained
  failure. The gate needs the npm registry, so it stays out of `preflight`,
  which must work offline.
- `npm run verify` rebuilds the standalone and runs the 23 browser suites
  serially under an exclusive lock. A suite that exits non-zero without a
  `FAIL` line is recorded as **crashed** rather than as a pass, and the run
  fails. Timing and screenshot baselines are fail-closed: a check run never
  creates a missing baseline, it exits 1 and names the file, so a lost
  baseline cannot silently re-pin the gate.
- `npm run release` is the only path that uploads, and it verifies the
  immutable candidate before promoting it. A receipt, an HTTP 200 or a
  "Vercel Ready" alone is not release correctness; the receipt records what
  actually ran.
- The deployed package carries a `Content-Security-Policy` in report-only
  mode, and production verification asserts the full security-header set and
  fails if an enforcing policy ever appears.
