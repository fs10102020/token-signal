# Token Signal — design plan v2 (FINAL)

**Status: final.** All open questions answered by the owner on 2026-11-16. This document is the build contract; nothing in it is provisional.
**Scope:** the whole deployed site — shell, filters, chart, label system, ranking, tokens panel, stats, footer, dialogs, both themes, five accents, twelve locales.
**File base:** `token-signal-source/token-signal-source` (branch `main`, ahead 17 of `origin/main`, clean tree).
**Supersedes:** `plan.md` (v1) in this folder.

---

## 0. What changed from v1

| Topic | v1 | v2 (final) |
| --- | --- | --- |
| Chart | keep, restyle | keep; **add progressive spotlight hover** (desktop only) |
| Scatter points | restyle | keep points; **remove only the overlap badges** |
| `All` labels | not addressed | **full rework**: no cursor-follow, no springs, stable slots, hysteresis |
| Value grade | delete | **keep color on names; delete dots; add weight as a second channel; text legend** |
| Stats strip + float card | delete | **keep both, one renderer**, restyled |
| Accent themes | delete (monochrome) | **keep all 5** + System/Light/Dark |
| Confidence column | delete | **keep** |
| Dialogs | 12 → 6 | **12 → 8** by merging duplicate *content*; every function still reachable |
| Presets | segmented control in header | **removed from header; become built-in Views** |
| Header | static, full width | **52 px sticky bar: title + Filters / Views / Share / Refresh** |
| Font | Archivo | **Allo, `ROND 40`** (configuration below) |
| Controls | themed listbox | listbox + number stepper + segmented + range + checkbox — **everything** |

---

## 1. Direction

**Thesis: a measuring instrument that is pleasant to hold.** Density stays; repetition goes.

Because grades, accents and statistics all survive, v1's "only data gets color" rule is sharpened rather than dropped:

> **Three color channels, never mixed.**
> **accent** = interaction (focus, links, selected fill, slider).
> **grade** = value (great / okay / poor).
> **company** = identity (only in the chart's split-color mode).
> No element uses a channel it doesn't own. Accents never tint a grade; grades never tint a control.

That is what lets five accents, semantic grades and a categorical chart palette coexist without looking like a toy: each hue answers exactly one question.

---

## 2. Type — Allo

Self-hosted, SIL OFL-1.1, variable. 606 glyphs / 467 characters, Latin script (~50 Latin languages). Axes: `opsz 9–32` (default 14), `wght 100–900`, `ROND 0–100` (default 50) — verified from the shipped font's `fvar` table. Features: `tnum`, `ss01`–`ss03`, `cv01`–`cv05`, `zero`, `frac`, `case`, `calt`, true obliques.

### 2.1 Configuration

| Decision | Setting | Why |
| --- | --- | --- |
| Build | **`AlloVariable.woff2`, 442 KB** | `AlloVariableFriendly.woff2` (229 KB) pins `ROND` at 50; we need the axis. 442 KB is acceptable for a variable display face, preloaded once and cached by the service worker |
| Roundness | **`ROND 40`, site-wide** | Warm but precise at display sizes; measured to be invisible below 20 px, so it costs nothing in the table (§12) |
| Optical size | `font-optical-sizing: auto` | 11 px meta gets wide open shapes, 28 px title gets display-tight corrections, for free |
| Weights | body 400 · UI 500 · row names 560 · panel titles 620 · display 700 | Allo is Inter-derived and slightly wide; 400 on a dark ground already reads like 450 |
| Figures | `font-variant-numeric: tabular-nums` **+ `"cv01" 1, "cv02" 1`** | Footed `1`, slashed `0` in `$0.00028`, `1M`, `358.05B`. The most valuable feature in the font for a pricing table |
| Numeric cells | `font-variant-ligatures: no-contextual` | `calt` raises brackets and dashes beside figures (`(¥699)`); kill it in cells so columns sit on the baseline |
| `ss01` single-story a | **on: wordmark + display title only** | A brand gesture at 28 px; off in data, where it costs legibility at 11–13 px |
| `ss03` open figures | **on: stats-card numerals only** | Open `4/6/9` at 25 px |
| `ss02` | **off** | It serifs capital `I` and tails `l`, changing model names. `cv01`+`cv02` give the same digit clarity with no word-shape side effects |
| `case` | on for the wordmark | Raised punctuation beside capitals |
| Obliques | **do not ship** | No italic text on the site |
| Fallbacks | `"Allo", system-ui, sans-serif` + per-script `:lang()` stacks | Allo is Latin-only; `zh-CN`, `ja`, `ar`, `ur`, `hi`, `bn` (and probably `ru`) fall back — declare deliberate companions instead of whatever the OS picks |
| Loading | `@font-face` + `<link rel="preload">` + `sw.js RELEASE_FILES` + `font-display: swap` | Offline fidelity (`check-offline`), no FOUT in the sticky bar |

`tnum`, `cv01`, `cv02`, scoped `ss01`/`ss03`, `ROND 40`. That is the entire configuration.

### 2.2 Size scale

Allo's x-height is 0.75 of cap height (large for a grotesque), so 11 px Allo reads like 12 px Inter. The scale stays compact without the current "wall of 10 px":

`11 / 12 / 13 / 15 / 17 / 21 / 28 / 34` · floor **11 px** · no all-caps · letter-spacing only on the wordmark (+0.04em) and the display title (−0.01em).

### 2.3 Measured effect on the real page

Allo adds 43 px to full-page height (1 810 vs 1 767 at 1440 × 960) and causes **no reflow** — the ranking panel sits at y = 741 in all six roundness runs. Nothing wraps differently, nothing overflows.

---

## 3. Color tokens (contrast verified)

| Token | Dark | Light |
| --- | --- | --- |
| `--ground` | `#131311` | `#F1F1ED` |
| `--surface` | `#1A1A17` | `#FAFAF7` |
| `--surface-2` | `#22221E` | `#E9E9E2` |
| `--rule` | `#33332D` | `#D5D5CB` |
| `--ink` | `#F3F1E9` (15.4:1) | `#1A1A16` (16.7:1) |
| `--ink-muted` | `#A6A498` (7.0:1) | `#57564D` (7.1:1) |

**Accents** — five, retained, re-derived for the warm ground (≥7:1 dark, ≥4.5:1 light):

| | Dark | Light |
| --- | --- | --- |
| Blue | `#7AA2FF` (7.5) | `#2457E6` (5.2) |
| Teal | `#5FD3C0` (10.2) | `#0B7265` (5.1) |
| Lime | `#B9E06A` (12.3) | `#446A08` (5.4) |
| Violet | `#C0A6FF` (9.0) | `#6D28D9` (6.3) |
| Amber | `#F2C56B` (11.5) | `#A7550A` (4.7) |

**Grade** (fixed across accents): great `#7FD8A8` / `#116B38` · okay `#E8C57A` / `#8A5A06` · poor `#F0A0A0` / `#B3261E` — ≥8.5:1 dark, ≥5.2:1 light.

Radii reduce to two: `--radius-frame: 6px`, `--radius-control: 2px`. `--shadow` is deleted (a rule-based frame needs no drop shadows).

---

## 4. Shell and sticky header

- **Sticky app bar, 52 px.** Wordmark + title on the left; `Filters` · `Views` · share · refresh on the right. `position: sticky; top: 0`, backdrop `color-mix(--ground 88%, transparent)` + `blur(12px)`, 1 px bottom rule, rule opacity rises after 8 px of scroll. No height change → no CLS. 40 px control floor inside 52 px.
- Phone: title truncates to `Token Signal`; the four actions become icon-only buttons (4 × 40 px + gaps fits 350 px).
- **No summary line.** v1 invented one; it is deleted. The existing `#mobile-summary` bar stays — it is a real disclosure control that expands into the stats, not decoration.
- **Preset chips leave the header** and become **built-in views** inside `Views` (they were always saved filter sets — one implementation, same convenience).
- `--graph-inset` machinery (≈40 lines of CSS) and `scripts/check-topbar-presets.mjs` retire with the chips.
- Footer, one row: brand · Methodology · Data · Theme · Accent · Language · `Updated 10 Nov 2026`. The eight links collapse into Methodology + Data + Device.

---

## 5. Chart

### 5.1 Progressive spotlight (new; desktop only)

- On `pointermove`, squared distance to every visible point (≤276 — trivial), bucketed:
  `≤36 px` full + ring · `36–70` 0.80 · `70–110` 0.55 · `110–150` 0.30 · `>150` 0.15.
- Applied as five classes (`p-lit-0..4`), each point remembering its last bucket in `data-b`; only changed points are touched, at most once per `requestAnimationFrame`.
- Nearest point gets `.p-near`: 2 px `--ink` ring, raised to the top of the SVG **once**, not per frame.
- Clears over 150 ms on `pointerleave`. Off under `(pointer: coarse)`, while panning, when a point is selected, or when labels are locked.
- Keyboard focus keeps its own ring; the spotlight is additive, never the only affordance.

### 5.2 Label system rework (`All` → `Nearest`)

Today chips are placed at `slotOffset + cursor`, retargeted on **every** `pointermove` through `pickNearest`, and animated with spring physics plus a cursor-velocity lead. Three independent sources of motion — that is the bounce.

Replacement:

1. **No cursor attachment.** A chip anchors to its *point*, never to the pointer.
2. **Slot solver, only when the labeled set changes.** Eight slots (N, NE, E, SE, S, SW, W, NW); score = label–label overlap (hard reject) → point–label overlap (soft) → edge distance (clamp) → distance from its own point → **+cost for changing slot since the last solve**. Deterministic: same set, same layout.
3. **Hysteresis on retarget.** Never per mousemove. Swap a member only when the new candidate is **>18 % closer** than the current farthest label, and only after the pointer has been still **90 ms** or traveled **>32 px** since the last solve.
4. **No physics.** Chips move only on creation and destruction: enter = opacity + 4 px rise over 120 ms, exit = opacity over 90 ms. Everything else stays nailed down.
5. **Leader lines**: straight 1 px at 55 % opacity, drawn only when the chip edge is >14 px from its point.
6. **Cap** 5 chips (3 under 480 px); labels off by default on touch.
7. **Lock** remains, as a real toggle in the chart footer (`aria-pressed`).

Net: at most one retarget per ~90 ms, zero per-frame animation at rest, a layout stable enough to read mid-hover.

### 5.3 Other chart changes

- Overlap badges **deleted**; the overlap chooser still opens on a stacked point.
- Frontier: solid 1 px `--ink` with a 10 px `frontier` caption (replaces the dashed pale-blue line).
- Axes: `Intelligence` / `Cost per 1M tokens (log)`; 4 y-ticks; no `↑`, no `→`, no middots.
- `chart-glow` deleted.
- The 96 px empty selection card becomes a 32 px hint: `Click a point for its numbers.`
- Legend: one line of text, no marks: `Brighter means cheaper.`

---

## 6. Value grade without dots

| Grade | Name color (dark / light) | Weight |
| --- | --- | --- |
| Great | `#7FD8A8` / `#116B38` | 600 |
| Okay | `#E8C57A` / `#8A5A06` | 540 |
| Poor | `#F0A0A0` / `#B3261E` | 480 |

- Weight carries the grade as well as color, so the signal survives color blindness and grayscale (WCAG 1.4.1). A column of names gains a subtle texture — good rows read heavier — which is a better effect than twelve identical dots.
- **Legend**: three colored words, no marks — `Great  Okay  Poor` beside a muted `Value`. Nothing round anywhere.
- The same grade tints the chart point and the mobile card's name, so the color→meaning link is consistent across surfaces.

Deleted: `.grade-mark` (12 nodes), `.green/.yellow/.red-dot` (3), the round `?` term badges (5).

---

## 7. Controls — all of them, themed

| Control | Replacement |
| --- | --- |
| 9 `<select>`s | **Listbox**: button + popup, `role="listbox"`, type-ahead, ↑ ↓ Home End Esc, focus return, 40 px rows |
| `Any` / min / max inputs | **Number field** with −/+ steppers, `inputmode="decimal"`, unit affix, inline validation |
| Budget presets, fee bands, chart tabs, label mode | **One segmented control** |
| Usage range | **Range** with filled track, 16 px thumb, 2 px ink ring, editable value beside it |
| Checkboxes | 18 px, 2 px radius, accent fill, `:indeterminate` supported |
| Dialogs, toast, tooltip, scrollbars, selection | themed across both modes × all five accents |

The site stops having five chip families and one native widget language; it has one.

---

## 8. De-duplication (what actually gets deleted)

1. Header preset chips → **built-in views**.
2. `≤$20/≤$50/≤$100` budget chips + the `≤$20/≥$100` quick views → **one** preset row in the rail.
3. Fee-band chips → they set the same state as the price field. **Delete the chips, keep the state.**
4. Eight per-section `Reset` buttons → one `Clear` + per-field clear inside each listbox.
5. Three glossary surfaces (header `?`, Glossary dialog, Methodology definitions) → **one glossary**.
6. Four data entry points (Sources, Open data, Artificial Analysis, Score coverage) + Downloads + Download CSV → **one Data dialog**.
7. Pricing & eligibility dialog → a Methodology section.
8. `Watching` chip + watch buttons + watchlist view → one watchlist view.
9. `Frontier` static labels + `All` floating labels → **one** label system.
10. Stats strip + float card → keep both presentations, **one renderer, one dataset**.
11. `chart-glow`, `.micro-badge`, `.row-flag` (Active since), overlap numerals → deleted.
12. Duplicate `data-open-*` wiring in `index.html` and `app.js` → one delegated handler.

Nothing else leaves: all filters, all columns, all statistics, saved views, five accents, both themes and twelve locales stay.

---

## 9. Copy

- `legend.*` **stay**; values drop the marks — `Great` `Okay` `Poor` as colored words.
- `stats.*` **stay**; 9 px caps labels become 11 px sentence case — `Options` · `Lowest cost` · `Highest score` · `Lowest fee`.
- All 47 middot/em-dash/arrow strings are rewritten; all 27 all-caps labels become sentence case.
- Specific rewrites carried from v1: `28 plans have no score on this benchmark. Show them.` · `Tokens` / `Per dollar` / `Total` · `Ranking` · `Monthly` · `$/1M` · `Compare AI subscriptions` · `Share of allowance used`.
- No status dots, no `Active since`, no `no score is inferred`.

---

## 10. Build sequence

| Phase | Work |
| --- | --- |
| 0 | Branch `design/instrument`, `npm ci`, refresh baselines |
| 1 | Allo: `@font-face`, preload, `sw.js`, `:lang()` stacks, `ROND 40`, `cv01`/`cv02`/`tnum`, numeric-cell ligatures off |
| 2 | Tokens: ground/surface/rule/ink, five accents, grade hues, radii 6/2, shadows out |
| 3 | Sticky bar + footer restructure + preset removal → built-in views |
| 4 | Control system: listbox, number field, segmented, range, checkbox |
| 5 | Filters rail: four visible groups + `More`; usage slider → Tokens panel |
| 6 | Chart: spotlight, label solver, frontier, axes, hint line, overlap-badge removal |
| 7 | Ranking: grade weight + color, dots out, text legend, row anatomy |
| 8 | Tokens panel; stats strip + float card restyle (shared renderer) |
| 9 | Dialogs 12 → 8; copy pass across twelve locales |
| 10 | Baselines, standalone rebuild, `verify`, release |

Costs and traps are unchanged: every string is a twelve-file i18n change plus re-pinned base and `ru` counts; every new runtime module is a six-place change; the CSP hash only moves if the theme bootstrap changes (it does not — the accent list is unchanged); baselines are fail-closed and each visual phase re-pins six of them.

---

## 11. Decisions locked (owner review, 2026-11-16)

1. **Grade** = color + weight on the name; dots deleted; legend is three colored words. ✔
2. **Allo `ROND 40`**, chosen from the six-value specimen sheet. ✔
3. **Presets** become built-in views; nothing is removed from the feature set. ✔
4. Label modes renamed **`None / Frontier / Nearest`**. ✔
5. **No summary line** anywhere — it was an invention in v1. The existing mobile summary bar stays. ✔
6. Header = **title + Filters / Views / Share / Refresh only**. ✔

---

## 12. Appendix — measured behavior of the ROND axis

Six screenshots of the live site at ROND 0/20/40/60/80/100, identical content and layout (ranking panel y = 741, body height 1 810 in every run).

| Region | Mean absolute pixel change, ROND 0 → 100 |
| --- | --- |
| 84 px sample (`Claude Haiku 5.5`) | 0.82 — monotonic per step: 0.38 / 0.54 / 0.64 / 0.72 / 0.82 |
| Ranking rows (13 px names, 12 px figures) | 1.05 |
| Explorer header (20 px title, 12–13 px UI) | 0.34 |

Conclusion: ROND is a **style axis, not a legibility control**. It shapes the display voice and is invisible in dense data — so it can be tuned once and forgotten, and it will never destabilize the table.

Specimens: `review/design-review-2026-11-16/specimens/` (`allo-rond-000…100.jpg`, `allo-axis-sheet.jpg`).

---

## 13. Definition of done

`npm run preflight` green · `npm run verify` green with `verdict: pass` and exit 0 · standalone rebuilt · screenshot baselines re-pinned with a written localization proof · `npm run i18n:check` green across twelve locales · float card, chart, ranking, views, compact and browser suites all passing · no dot survives anywhere in the DOM (`querySelectorAll('.grade-mark,.green-dot,.yellow-dot,.red-dot').length === 0`) · no string in the deploy set contains `·`, ` — ` or `→` except where the data itself does.
