# Changelog

Release receipts and full evidence live under `review/`; the deployment history and receipts index live in `DEPLOYMENT.md`.

## 2026-10-18 — coverage ratchet and pre-push gate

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

## 2026-10-17 — targeted remote receipts record what actually ran

- `scripts/lib/qa.mjs` now owns the remote suite sets. `TARGETED_REMOTE_SUITES`
  is `check-browser`, `check-compact`, `check-polish`, `check-views` — the
  curated set used when Vercel's managed-challenge budget rules out the full
  matrix.
- `scripts/verify-production.mjs --targeted` runs that set on each host
  (`--suites` still runs the full matrix; passing both is an error).
  `scripts/release.mjs --targeted` passes it through candidate and alias
  verification.
- New `targetedRemote` receipt block records the mode, requested set, per-host
  suite results, checks and failures. Release reports and `DEPLOYMENT.md`
  entries now say "remote suites skipped" instead of "0 suite checks" and list
  the targeted runs separately.
- Corrected the ranking-options-measure receipt: `check-views` was not in its
  remote set, so the confidence-column toggle and density-change paths were
  local-only and are no longer attributed to `check-browser`/`check-compact`.
  The i18n-ten-locales receipt gains the same block for its 121 targeted checks.

## 2026-10-16 — verify duration budgets now fail the run

- `scripts/verify.mjs` folds duration-budget breaches into its final exit
  code: a suite over 300s or a total over 12 minutes exits non-zero. Before,
  a breach only set `process.exitCode`, which the explicit
  `process.exit(ok ? 0 : 1)` discarded — the 2026-10-15 pip-undock-tuck-feealign
  local verification ran 789.1s (`qa/2026-10-15T00-38-00-431Z/summary.json`,
  24/24 suites green) and still exited 0.
- Suites over 150s keep their report line and stay non-fatal; `npm run release`
  aborts on the non-zero exit as it already does for any failed verify.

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
