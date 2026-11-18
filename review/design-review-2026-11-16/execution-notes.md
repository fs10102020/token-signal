# Execution notes — Plan v2 build (branch `design/instrument`)

**Status: paused mid-build at the owner's request. Nothing is published. `main` and production are
untouched; all work is on `design/instrument`, 12 commits ahead of `origin/main`.**

Every phase of `plan-v2.md` that produces UI is merged and gated. What remains is the release tail:
one copy sweep, the baseline re-pin, two host-sensitive suites, the review pass, and the deploy.

## Merged (all on `design/instrument`)

| Commit | What |
| --- | --- |
| `a626366` | Allo typeface + warm graphite/paper token system |
| `547b4d9` | merge `design/i18n` — 987 copy values across 12 locales |
| `c8b607c` | Allo instanced at ROND 40 (442 KB → 233 KB), opsz + wght still live |
| `a671d11` | merge `design/header` — 52 px sticky bar, one-row footer, presets → built-in views |
| `f4730fa` | merge `design/controls` — listbox / number field / segmented / range / checkbox |
| `bd4c258` | merge `design/chart` — progressive spotlight + stable point-anchored labels |
| `6daa9c6` | merge `design/ranking` — grade by color + weight, every dot deleted |
| `b46eb10` | test: follow the copy sweep |
| `a4f6e77` | filters — four groups, usage slider → tokens panel, one stats renderer |
| `d11e5a4` | dialogs — twelve surfaces → eight, one glossary, one watchlist |
| `307ac50` | merge of both above |

Six merges, seven hand-resolved conflict sites (`styles.css` ×3, `app.js` ×1, three check scripts,
`build-standalone.py`, `tests/i18n-tool.test.mjs`). Every merge was gated with `preflight` + `npm test`
+ `npm test` 325 pass; final tree also passes `i18n:check` (692 base keys) and rebuilds the standalone.

## State of the merged page — measured, not assumed

1440 × 1000 dark, served from the repo root and probed in Chromium after the last merge:

| Metric | Before | Now |
| --- | --- | --- |
| Page height | 1 767 px | **1 471 px** |
| Sticky bar | none | **52 px**, no height change through 400 px of scroll |
| Text below 11 px | **93 nodes** | **1** — the 10 px `frontier` chart caption the plan specifies |
| Largest type | 20 px | **28 px** |
| Type histogram | 8/9/10 px × 93 | 11×145 · 12×111 · 13×154 · 15×22 · 16×3 · 17×4 · 21×4 · 28×4 |
| Status dots | 20 | **0** |
| `text-transform: uppercase` | 27 labels | **0** |
| Contrast failures | — | **0** (both themes, five accents, 1440 + 390) |
| Horizontal overflow | — | **0** |
| Filter groups | 9 fields, 8 resets | **Budget · Models · Scores · More** |
| Dialog surfaces | 12 | **8** |
| Stats renderers | 2 independent | **1** (`statsFigures()`); 8 nodes = 4 figures × 2 presentations |
| Duplicate ids | — | **0** |
| Allo loaded / ROND | — | true / `"ROND" 40` |

## Pending — in the order I would do them

1. **Middot separators in `app.js` (15 sites).** The i18n sweep covered `i18n.js` + 11 locales only;
   these are string concatenations in code. Visible ones include the ranking row sub-label `· Max 5x`,
   the chart subtitle, compare chips, the detail modal and the coverage dialog.
   Lines at `307ac50`: `367`, `931`, `988`, `1076`, `1092`, `1100` (×6), `1143`, `1147`, `1843`,
   `1848`, `1912`, `2226`, `2321`. Replace with space, colon or a layout gap — never another glyph.
2. **`check-performance`: the code-gzip budget is genuinely breached** — `137,663` vs the `130,000`
   budget (pinned baseline `118,507`). Not host noise: the control system and dialogs added real
   bytes to `app.js`. Two honest options — trim, or re-pin the budget in
   `review/performance-baseline.json` with a written rationale via `--update-baseline`. Never quietly.
3. **Screenshot baselines** — 6 differ by design (ranking, detail, compare, views dark-1440,
   ranking-light-1440, ranking-dark-390). Re-pin once with the localization proof.
4. **`check-motion-performance`** — host contention only; re-run alone.
5. **`check-browser` + `check-i18n`** — each branch reported a conflict around the footer glossary
   trigger and the `zh` `.efficiency-panel` heading, and each validated against a tree that did not
   contain the other's merge. Re-run these two first on the merged tree.
6. **`Edit presets` is 70 × 32**, under the 40 px control floor. Everything else in the rail passes,
   or is an 18 px checkbox whose 40 px `.check-label` is the real target.
7. **GLM 5.3 Flash review pass** (`z-ai/glm-5.3-flash` via commandcode) — the requested
   second-opinion bug hunt before release.
8. **Full `npm run verify`** alone on a calm host, then `npm run release -- --execute --targeted`.

## Known false positives — do not chase these

- Ten `.listbox-popup` nodes are `display:none` and 0 × 0; the hidden native `<select>` keeps
  `<option>` children with 0 × 0 boxes. A naive bounding-box overlap audit reports ~30 "overlaps"
  that are all these. Clip to ancestor scroll containers first.
- The 10 px `frontier` caption is in the plan by name; it is not a floor violation.

## Verified as *not* issues

- Allo's wider metrics: +43 px page height, **no reflow** (ranking panel y = 741 in every run).
- Chart labels: 0 position-only moves; chips move only when the labelled set changes (30/60/40/13
  moves across four sweeps, every one set-driven).
- Grade: three distinct colors **and** three distinct weights (600/540/480) plus `.sr-only` text per
  row, so WCAG 1.4.1 holds without color.
- Phone 390: 4 384 px page, 0 dots, 0 overflow.
- All five accents × both themes: 0 contrast failures, 0 overflow, 0 console errors.
