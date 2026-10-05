# Changelog

Release receipts and full evidence live under `review/`; the deployment
history lives in `DEPLOYMENT.md`.

## Unreleased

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

See `review/` and the dated sections in `README.md`/`AGENT-HANDOFF.md` for the
compact-header, redesign, style-review, light-theme and data-refresh passes.
