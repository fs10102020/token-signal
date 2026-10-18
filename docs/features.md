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
the distinct token costs in the current results); unmetered promotions stay
neutral. The effective-cost value is plain text. Score pills mark inferred
aliases with ≈ and Artificial Analysis estimates with *. The dashed chart line
is the frontier: options with no rival that is both cheaper and stronger.

Chart selection is stationary: click or focus a point to inspect it in the
panel below the plot. API reference points can be shown alongside
subscriptions, and Coding benchmarks can be selected from Filters.

The Labels menu picks None, Frontier or All. Frontier paints the top columns
as labelled chips with dashed leader lines. All floats a chip per point near
the cursor (five on phones, five otherwise) with spring-and-repulsion motion, a
velocity lead ahead of the pointer and a persistent touch dot on touch devices.
A dashed lock seated inside the plot's lower-right corner freezes the labels in place;
while locked the chips stay where they are and the pointer passes through to
the plot. On phones the allowance measure switch beside the Token allowance
title uses the compact "Per $1" / "Allowance" labels; below 386px the heading
steps down one size so the switch keeps the title's row (Spanish is the longest
case).

## Upstream leaderboards

The benchmark filter carries two groups: the six reviewed Artificial Analysis
versions and eight upstream leaderboards selectable as first-class benchmarks:

- AA Intelligence Index v4.3 (upstream) — Intelligence Index, 2026-10-01
- Terminal-Bench 4.0 — Resolution Rate %, 2026-09-21
- Terminal-Bench 4.0 (AA) — Resolution Rate %, 2026-10-01
- Code Arena · WebDev Overall — Arena Score, 2026-09-30
- Agent Arena · Overall — Net Improvement %, 2026-09-30
- AA Coding Agent Index v1.5 (upstream) — Coding Agent Index, 2026-10-01
- OpenDesign Arena · Quality — Average task score, 2026-10-01
- DeepSWE v1.1 — Pass@1 %, 2026-09-03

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
density. These preferences stay on the device. The filtered CSV export always
contains every column regardless of what is hidden. Desktop headers stay
sticky while scrolling, and every row has a Copy action.

## Saved views and the watchlist

Star any option in the ranking or in its detail dialog to watch it. The
Watching chip filters the whole page to watched offers and explains any
watched IDs that are no longer in the pricing snapshot. Names, filters and the
watchlist are stored under one versioned local record (`ts-views`); records
written by earlier versions migrate when read instead of being discarded. The
Views dialog can apply, delete, export or import them, and clearing everything
needs a second confirmation.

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
fills such as grade dots and allowance bars visible. Paper width would otherwise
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
