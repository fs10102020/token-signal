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
the plot. On small phones the allowance measure switch beside the Token
allowance title uses the short "Allowance" label so it keeps the title's row.

## Ranking view options

The View menu above the table controls which metric columns are visible
(score, fee, cost, tokens) and whether rows use the Compact or Comfortable
density. These preferences stay on the device. The filtered CSV export always
contains every column regardless of what is hidden. Desktop headers stay
sticky while scrolling, and every row has a Copy action.

## Saved views and the watchlist

Star any option in the ranking or in its detail dialog to watch it. The
Watching chip filters the whole page to watched offers and explains any
watched IDs that are no longer in the pricing snapshot. Names, filters and the
watchlist are stored under one versioned local record (`ts-views`); the Views
dialog can apply, delete, export or import them, and clearing everything needs
a second confirmation.

## Comparison and export

Two or three selected options open a side-by-side comparison with highlighted
best values; one selected option gets an explicit prompt and a single-row CSV
export. The comparison CSV and the ranking CSV both carry pricing provenance,
allowance evidence, offer conditions and benchmark metadata.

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

The print stylesheet keeps the ranking and comparison tables and drops
toolbars, the floating statistics card, the footer and row controls.
