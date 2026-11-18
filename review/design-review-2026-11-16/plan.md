# Token Signal — visual / frontend / UX review and redesign plan

> **SUPERSEDED** by `plan-v2.md` (final) after owner review on 2026-11-16. Kept for the record: v1's findings and measurements still hold; its proposed deletions (grade, stats, accents) were reversed.

Date: 2026-11-16 · Reviewer: design lead pass against the `frontend-design` brief
Scope: the whole deployed site — shell, filters, chart, allowance readout, ranking, mobile cards, footer, 12 dialogs, both themes, 12 locales.
Status: **plan only, nothing implemented.**

---

## 0. Evidence base

Measured on the working tree at `token-signal-source/token-signal-source` (branch `main`, ahead 17), served at 127.0.0.1:3000, rendered in Chromium at 1440×960, 900×1000 and 390×844, dark and light.

| Fact | Value | How measured |
| --- | --- | --- |
| Page height @1440×960 | 1 767 px (1.8 screens) | `document.body.scrollHeight` |
| Page height @390×844 | 4 530 px (5.4 screens) | same |
| Interactive elements | 160 desktop / 78 phone | `button,a,input,select,summary,[tabindex]` visible |
| Text nodes ≤10 px | **93** desktop (8 px×16, 9 px×16, 10 px×61) | computed `font-size` of leaf text nodes |
| Text nodes ≥16 px | **7** (16×3, 20×3, 15×1) | same |
| Largest type on the page | 20 px (the `h1`) | `styles.css:19` |
| Status/grade dots in DOM | **15** (12 row `.grade-mark` + 3 `.legend` dots) | `querySelectorAll` |
| Filters rail | 9 field blocks, 13 controls, 5 checkboxes, **8** "Reset" buttons | `index.html` `#filter-form` |
| Benchmark `<option>`s | **16** in one select | `index.html:55-75` |
| Ranking columns | 10 `<th>` / 9 `<td>` per row | `index.html`, `app.js:915` |
| Table rows | 276 total (248 scored + 28 unscored), 12 per page | `chart.count`, `#stats` |
| i18n | 680 base keys × 12 locales | `i18n.js`, `i18n/*.js` |
| Dialogs | **12** `modal()` surfaces | `app.js` |
| Methodology dialog | 2 665 characters of prose | `#modal-content.innerText` |
| Strings containing `·`, `—` or `→` | **47** base strings (+14 `·` in HTML, 21 in JS) | regex over `i18n.js` |
| ALL-CAPS label strings | **27** | regex over `i18n.js` |
| Chart marks | r=5/6 (10–12 px), 8 px overlap numerals, 9–10 px axis text | `app.js:520`, `styles.css:155` |
| Fonts shipped | **0** — `ui-sans-serif, system-ui` + `ui-monospace` | `styles.css:2`, no `@font-face` |

Contrast audit (all pairs pass, so **legibility is a size problem, not a colour problem**): text 15.4:1 on panel, muted 8.2:1 dark / 5.4:1 light, accent 8.5:1 / 5.9:1, control borders 3.5:1 dark / 4.2:1 light (≥3:1 for UI boundaries). No contrast failures found; do not "fix" the palette's contrast, fix its *volume of tiny type*.

---

## 1. Diagnosis — five problems behind every symptom

1. **No type hierarchy.** The page is 93 text nodes at ≤10 px and 7 at ≥16 px. Everything is a 10–13 px label, so nothing leads; the 20 px title is only marginally bigger than a table header. Reading order is implied by card position, never by type.
2. **Card soup.** Six bordered, 16 px-radius panels of equal weight (filters, chart, allowance, selection, ranking, stats), plus nested cards inside dialogs. No panel is subordinate, so attention is split three ways — the chart, the toolbar chips and the right-hand bar list all shout at the same volume.
3. **Template chrome.** 27 ALL-CAPS labels, 47 middot/em-dash/arrow meta strings, monospace used as a "data label" face, 5 identical chip families (`.chip`, `.chart-tabs`, `.fee-band`, `.budget-presets`, `.key-item`), a status-dot legend, and the system UI font. These are the exact defaults the brief tells us not to spend our freedom on.
4. **Repetition instead of structure.** Each mobile row repeats five ALL-CAPS labels; the sidebar repeats "Reset" eight times; the stats strip repeats numbers already in the table; the legend repeats the colour that is already on the row.
5. **Everything is exposed at once.** 9 filter blocks + 5 checkboxes + 16 benchmark options + 3 chart controls + 4 fee bands + sort + view menu + 12 dialogs. The tool never asks "what do you need now?" Progressive disclosure is missing, so density is carried by shrinking type.

Symptom: at 1440 the eye bounces title → chips → right list → chart; on a phone the first screen is a header, four utility buttons, a scrollable chip row and the top third of a chart — no answer to the user's actual question.

---

## 2. Your annotations → decisions

| # | Your note | Decision |
| --- | --- | --- |
| 1 | "Remove these tiny dots" (arrow at the allowance row, next to `Max 5x`) | Ambiguous between (a) the `·` middot separators in meta strings, (b) the 248 scatter points, (c) the 8 px overlap numerals. Plan removes **(a) everywhere** (47 strings), **restyles (b)** at 10 px with an ink ring and **(c)** down to ≥3 only. See Q1. |
| 2 | "Implement custom buttons that fit the site's theme" (arrow at the Max score "Any" field + circle on Max USD/mo; budget chips adjacent) | Build one themed control system: **custom listbox** replacing native `<select>` closed+open states, themed number field with stepper, and one **segmented control** replacing all 5 chip families. See Q2. |
| 3 | Wavy underline on "no score" in "28 points without a matching score — no score is inferred." | Deleted. New string: "28 plans have no score on this benchmark. Show them." (`chart.unmatchedSummary{,Plural}`). |
| 4 | "NO POINTLESS STATUS DOTS! OR CLARIFICATIONS" | All 15 dots deleted (12 `.grade-mark`, 3 legend dots), plus the round `?` term badges (5) and the "Active since 2026-09-14" row flag. Grade survives only as screen-reader text and as colour on the point in the chart, where the colour is the data. |

---

## 3. Design direction

**Subject:** a live readout of the AI subscription market — 276 plans, each with a monthly fee, a token allowance and a benchmark score.
**Audience:** engineers and technical buyers deciding where $20–$200/month goes, comparing repeatedly over weeks, often on a phone in a chat thread.
**Primary job:** answer "what does capability actually cost me per month, and which three plans should I shortlist?" — then let the reader narrow to their own constraints without breaking flow.

**Thesis: the interface is a measuring instrument, and only the measurement gets colour.**

Everything below follows from that one sentence. Chrome is achromatic; hue is reserved for data. Type — not decoration — carries hierarchy. Structure comes from rules inside one frame, not from floating cards.

### 3.1 Colour (6 named values + a data ramp)

| Token | Dark (default) | Light | Role |
| --- | --- | --- | --- |
| `--ground` | `#131311` | `#F1F1ED` | page. Warm-neutral graphite / neutral paper — deliberately *not* blue-black `#0c1017`, *not* cream `#F4F1EA` |
| `--surface` | `#1A1A17` | `#FAFAF7` | the one frame, table header |
| `--surface-2` | `#22221E` | `#E9E9E2` | inset rows, selected row, bars track |
| `--rule` | `#33332D` | `#D5D5CB` | every divider (1 px) |
| `--ink` | `#F3F1E9` | `#1A1A16` | all text; also the focus ring and the frontier line |
| `--ink-muted` | `#A6A498` | `#57564D` | secondary text only — never below 11 px |
| `--data-1/2/3` | `#7FE3C8` `#3FA98F` `#1E6B5C` | `#0B4A3F` `#2E8C77` `#6FC7AF` | one-hue ramp: cheap → mid → expensive |

Destroyed: 5 accent themes (25 hex overrides), `--ok/--warn/--bad` traffic lights, `--api` purple, `--tint` washes, gradient point fills, `.chart-glow`.

Rules: hue appears only in marks that encode a number (chart points, ramp legend, bar fill). A control is never coloured to look "on" — selection is `--surface-2` plus a 2 px `--ink` rule. Focus is `--ink`, 2 px, 2 px offset. This is what makes the "no status dots" demand structurally possible: there is no chromatic chrome left to put dots on.

### 3.2 Type

One family, self-hosted, variable: **Archivo** (OFL-1.1, `wght 100–900`, `wdth 62–125`, latin/latin-ext/vietnamese, ~29 KB woff2 subset). Two files (`Archivo[wdth,wght].woff2` + a condensed instance if we use the width axis), preloaded, `font-display: swap`. Replaces both `--display` and `--mono`.

| Step | Size / line | Weight, width | Use |
| --- | --- | --- | --- |
| `--t-display` | 28 / 1.15 | 600, wdth 92 | the page title |
| `--t-title` | 17 / 1.25 | 600 | panel titles |
| `--t-lead` | 15 / 1.4 | 500 | row names, dialog intros |
| `--t-body` | 14 / 1.5 | 400 | body, filter labels |
| `--t-ui` | 13 / 1.35 | 450 | controls, cells |
| `--t-meta` | 12 / 1.4 | 450, muted | units, captions |
| `--t-micro` | 11 / 1.3 | 500, faint | the smallest thing allowed anywhere |
| `--t-figure` | 15 / 1.2 | 500 + `tnum`, wdth 88 | every number in a table |
| `--t-figure-xl` | 34 / 1 | 700, wdth 88 | the one summary number |

Non-negotiables: no size below 11 px; no all-caps; no letter-spacing on labels; figures always tabular; sheared/condensed width used only for figures and the display title, so the width axis does real work instead of being decoration. Prose `max-inline-size: 68ch`; dialog prose 60ch.

### 3.3 Layout

One frame, 1 560 px max, 24 px gutters. Left rail 208 px, collapsible at *every* width (not only ≥1101 px). Panels are regions of the frame divided by 1 px rules — radii only 6 px on the frame and 2 px on controls (no 10/16/4/999 pile-up; pills only for the segmented thumb).

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TOKENSIGNAL   Compare AI subscriptions     276 plans · AA 5.0.1 · 10 Nov 26  │
│ [All plans] [≤$20] [≥$100] [Top scores] [Frontier]     Filters  Views  ⤴   ⟳ │
├────────────┬─────────────────────────────────────────────────────────────────┤
│ Search…    │ ┌────────────────────────────────────────┬──────────────────────┐│
│            │ │ Intelligence vs cost    Color▾ Labels▾ │ Tokens  [Per $1|All] ││
│ Benchmark  │ │                       ·                │ ▁▁▁▁▁▁▁▁ 3.58B       ││
│  Index  ▾  │ │            ·  ···  ·                  │ ▁▁▁▁▁▁  3.08B        ││
│  Version ▾ │ │       ·  ··                          │ ▁▁▁▁▁   2.98B        ││
│ Min   Max  │ │   ·  ╱ ← frontier                    │ ▁▁▁    1.68B         ││
│            │ │ chevrons: dots  |  axes 10px          │                      ││
│ Price      │ └────────────────────────────────────────┴──────────────────────┘│
│  $0   Any  │  Ranking        276 plans, from $0.00028/1M      Sort: Value ▾  ⋮ │
│ [20][50]   │  ┌──────────────────────────────────────────────────────────────┐│
│            │  │ #  PLAN                SCORE  MONTHLY   $/1M      TOKENS     ││
│ ▾ More     │  │ 01 Claude Haiku 5.5     43    $100     .00028   358.05B      ││
│   filters  │  │    Max 5x                                                    ││
└────────────┴─────────────────────────────────────────────────────────────────┘
```

Alignment: everything left-aligned on a 4 px grid; no centred micro-labels (today `SEARCH`/`BENCHMARK`/`CONFIGURATIONS` are centred above left-aligned controls — `styles.css:96`). Numeric columns right-aligned with tabular figures; one header row that is sticky.

Phone (≤760) reading order flips to what a phone user wants: **answer first, plot second.**

```
┌──────────────────────────┐
│ TOKENSIGNAL              │
│ Compare AI subscriptions │
│ 276 plans, from $0.00028 │
│ [All][≤$20][≥$100]   ⚙  │
│ ┌──────────────────────┐ │
│ │ 01 Claude Haiku 5.5  │ │
│ │    Max 5x   43 · $100│ │
│ │    .00028 · 358.05B  │ │
│ └──────────────────────┘ │
│ … 11 more                │
│ ┌─ chart (300 px) ─────┐ │
```

### 3.4 Principles

1. **Only the data gets colour.** (One hue family, or company hues in split mode.)
2. **Type carries hierarchy.** Three weights, one family, tabular figures, nothing under 11 px.
3. **Rules, not boxes.** One frame; dividers at full bleed; no nested card inside a card.
4. **Each figure appears once.** Delete the strip that repeats the table.
5. **Progressive disclosure.** Four filter groups visible; the rest behind "More filters".
6. **Never shrink type to fit — cut content instead.**
7. **Functional motion only.** 120 ms colour/border response; no entrance animation; reduced-motion honoured.
8. **Empty states are instructions.** "Click a point for its numbers", not "Select a point to inspect."

### 3.5 Self-critique pass against the brief (what I changed and why)

| First instinct | Why it was a default | Revised to |
| --- | --- | --- |
| Hairline broadsheet, 0 radius, dense columns | The brief's tell #3 (newspaper layout) | One frame with a 6 px radius and 44 px rows — rules where they divide, padding where they don't |
| Near-black `#0B0B0B` + one vivid accent | Tells #2 and #5 (tinted near-black, single acid accent) | Warm-neutral graphite + a single-hue **data** ramp; chrome strictly achromatic |
| Cream `#F4F1EA` light theme | Tell #1 (cream + serif + terracotta) | Neutral paper `#F1F1ED`, grotesque only, no terracotta anywhere |
| Monospace for figures and micro labels | Tell #5 (mono for small data labels) | One grotesque, tabular figures; the "technical" feel comes from alignment, not a mono face |
| Big number + small caps label for the summary | The default hero treatment the brief warns about | A single 13 px summary line in the ranking header — the numbers stay in the table |
| Numbered 01/02/03 row markers | Only legitimate for real sequences | Kept **only** because the rows genuinely are a ranking; the number is the rank, and the column header says "Rank" |

---

## 4. Surface-by-surface plan

### 4.1 Shell and header
- Brand mark + `TOKENSIGNAL` wordmark top-left (today the brand exists only in the footer), `h1` 28 px sentence case beside it.
- One context line: `276 plans · AA 5.0.1 · 10 Nov 2026` at 12 px muted (middots removed → spaced groups, muted).
- Presets become a **segmented control** (one container, 2 px radius, thumb = `--surface-2`), 5 → 4: `All plans`, `≤$20`, `≥$100`, `Top scores`, `Frontier`. `Watching` moves to the rail foot and only renders when the watchlist is non-empty.
- Actions: `Filters` (text) · `Views` (text) · share (icon) · refresh (icon). Two labels removed; icon buttons get `aria-label` + `title`.
- Delete the `--graph-inset` alignment machinery (`styles.css:58-60, 546-577`) and `scripts/check-topbar-presets.mjs`: it aligns the presets to the chart's right edge, which no one perceives, and costs ~40 lines of CSS plus a suite. **Decision needed — see Q5.**

### 4.2 Filters rail
- **4 groups visible**: Search · Benchmark (Index + Version, 8 + 2–4 options instead of 16) · Price (min/max + 3 presets) · `More filters` disclosure.
- Behind `More filters`: Settings tested (`Best setting per model` / `All settings`), Providers, Evidence, GLM hours, and three checkboxes. GLM hours renders **only when a GLM plan is in the current result set** (it is currently always on screen at `index.html:86`).
- **The usage slider moves out of the rail** into the Tokens panel, where its effect is visible. It is a view control, not a filter.
- Delete 7 of the 8 per-section `Reset` buttons; one `Clear` in the rail header, disabled when nothing is set (`filters.reset` reused).
- Labels: sentence case, left-aligned, 12 px muted — `Search`, `Benchmark`, `Price range`, `Share of allowance used`.
- Native `<select>` → themed **listbox** (button + `role="listbox"`, type-ahead, arrow/Home/End/Esc, focus return). Applies to benchmark index, version, sort, chart colour, chart labels, theme, language, evidence, GLM hours, settings tested — 9 controls, one component.

### 4.3 Chart (the signature element)
- Panel title 17 px `Intelligence vs cost`; controls `Color` and `Labels` as compact listboxes at the header's end.
- Plot 380 px desktop / 300 px phone. Points r=5 with a 1 px `--surface` ring; hover/select = 2 px `--ink` ring. Overlap numeral only where ≥3, rendered 9 px on a `--surface-2` pill.
- **Frontier becomes the one memorable mark**: solid 1 px `--ink` line with a 10 px caption `frontier` at its right end, instead of the dashed pale-blue line that reads as a generic trend line.
- Axes: `Intelligence` (y, sentence case) and `Cost per 1M tokens (log)` (x). Grid 1 px `--rule` at 4 y-ticks; no `↑`, no middot, no `→`.
- Colour: default **single-hue ramp** by cost (replaces green/amber/pink); `Split colors` keeps company hues but re-tuned to equal tone.
- Delete the empty `.chart-selection` card (96 px of reserved emptiness — `styles.css:531`); replace with a 32 px hint line that swaps to the readout when a point is selected.
- Footer: `248 with scores, 28 without` · `Show them` (unmatched fold) · zoom −/reset/+ · a one-line text legend: `Brighter means cheaper.`
- Mobile: chart moves **below** the ranking, 300 px tall, labels mode default `None`.

### 4.4 Tokens readout (was "Token allowance")
- Title `Tokens`; segmented `Per dollar` / `Total`; the usage slider lives here (`Share of allowance used — 100%`).
- Fee bands (4 chips) collapse into one listbox `Any fee` — 4 controls → 1.
- Bars: 12 px name, tabular value, 2 px track in `--surface-2`, fill `--data-2`; row separated by a 1 px rule, not a 12 px gap. `Show 5 more` → `More` / `Top 5`, with `5 of 276` as the count.

### 4.5 Ranking
- Header: `Ranking` + one summary line (`276 plans, from $0.00028/1M`) + sort listbox + view menu.
- **Legend deleted** (3 dots gone), along with `legend.*` keys.
- Columns 9 → 6: checkbox · `Rank` · `Plan` · `Score` · `Monthly` · `$/1M` · `Tokens`. `Evidence` column dropped from the table (survives as a filter + tooltip + detail field) — 12 identical words removed from every page.
- Row: rank · logo · name at 15 px in `--ink` (**no colour**, no dot) · plan line at 12 px muted · regional tag (`China`) as plain muted text, not a bordered chip. **`Active since …` flag deleted** (`rowFlags`).
- Row actions 3 → 1 chevron (copy moves into the detail dialog; watch becomes a star that appears in the row's trailing edge only on hover/focus-within, still keyboard-reachable).
- Table header: round `?` term buttons → plain underlined terms. Sticky header, 44 px rows, 12 px padding.

### 4.6 Stats strip and floating card
- Delete the 4-stat strip (`stats.options/lowestCost/highestIntelligence/lowestFee`, 9 px caps, 25 px numbers) — it repeats the table.
- Delete the draggable/dockable floating stats card: ~200 lines of JS, 90 lines of CSS, `scripts/check-float-card.mjs`, the `ts-stats-card` storage contract and a 289-character aria hint. All four numbers survive in the summary line and the ranking header. **See Q4.**

### 4.7 Footer
- One row today packs brand + Methodology + 3 selects + 8 links + a 419-character provenance string.
- Becomes: brand · `Methodology` · `Data` · theme · language · `Updated 10 Nov 2026`.
- `Sources` / `Open data` / `Artificial Analysis` / `Score coverage` / `Downloads` / `Download CSV` / `Glossary` / `Offline data` / `My providers` → **3 destinations**: Methodology (absorbs Glossary), Data (sources, coverage, downloads, provenance), Device (offline, my providers, theme).
- Accent picker deleted (chrome is achromatic). *Caveat:* the colour-mode bootstrap in `index.html:19` carries a CSP hash in `vercel.json` and `scripts/lib/headers.mjs` — editing it requires recomputing both.

### 4.8 Dialogs: 12 → 6
| Keep | Absorbs |
| --- | --- |
| Methodology | Glossary, `term.*` definitions, pricing & eligibility, archive note |
| Data | Coverage, downloads, provenance, sources, score coverage |
| Device | Offline data, my providers, theme/language |
| Plan detail | unchanged in purpose, restyled (evidence badges become plain lines) |
| Compare | unchanged in purpose, restyled |
| Views | unchanged in purpose, restyled |
| *(popovers, not dialogs)* | Share (input + copy), budget presets (3 fields) |

Methodology content: 2 665 characters → a definition list of 7 terms, one sentence each, plus the formula block. Delete `method.floorBody`, `method.archiveBody`, `term.workload.body` (merge), `method.apiNote` (one clause), and the provenance paragraph (moves to Data).

### 4.9 Mobile cards
- Kill the five repeated ALL-CAPS labels per card. New anatomy: rank · name · plan · one figure line `43 · $100/mo · $0.00034 · 59.6B`, with a single sticky micro-header naming the order once.
- Remove `MONTHLY` + `/ mo` duplication and the `$` in `$/1M` (unit lives in the header).
- Target page height 4 530 → ≈2 400 px.

### 4.10 Typography + chrome cleanup (site-wide)
- 27 ALL-CAPS strings → sentence case.
- 47 `·` / `—` / `→` strings → either a sentence, a space-separated group, or a separate line.
- 5 chip families → 1 segmented control + 1 listbox + 1 text button.
- `--radius-lg/md/sm/xs/pill` (5) → `--radius-frame: 6px`, `--radius-control: 2px`; `check-polish.mjs` rule updated accordingly.
- Delete `--shadow` (three consumers) — a rule-based frame needs no drop shadows.
- Motion: keep hover (`border-color`, `background`), drop `.point`'s opacity transition, keep `prefers-reduced-motion`.

---

## 5. Copy deck (English base; before → after)

| Key | Before | After |
| --- | --- | --- |
| `heading.title` | Explore subscriptions | Compare AI subscriptions |
| `quick.all` | Current offers | All plans |
| `quick.intelligence` | High score | Top scores |
| `quick.frontier` | On the frontier | Frontier |
| `toolbar.filters/views/share/refresh` | Filters · Views · Share · Refresh | Filters · Views · (icons) |
| `label.search` | SEARCH | Search |
| `placeholder.search` | Model or subscription… | Model or plan |
| `label.minScore/maxScore` | Min score / Max score | Min / Max (under "Benchmark") |
| `label.configuration` | CONFIGURATIONS | Settings tested |
| `config.best` | Best score per model | Best setting per model |
| `config.all` | All configurations | All settings |
| `label.minPrice/maxPrice` | Min USD/mo / Max USD/mo | Min $/mo / Max $/mo |
| `confidence.all` | All confidence levels | Any evidence |
| `confidence.medium` | High + medium | Measured or estimated |
| `confidence.high` | High only | Measured only |
| `label.scenario` | GLM SCENARIO | GLM pricing hours |
| `label.usage` | ALLOWANCE YOU USE | Share of allowance used |
| `check.unscored` | Include unscored models | Show plans without a score |
| `check.special` | Include restricted / dated offers | Show restricted offers |
| `check.intro` | Introductory offers only | Intro offers only |
| `check.unique` | Best option per model | One plan per model |
| `check.frontier` | Frontier options only | Frontier only |
| `chart.count` | 248 scored · 28 unscored | 248 with scores, 28 without |
| `chart.unmatchedSummary{,Plural}` | 28 points without a matching score — no score is inferred. Show list. | 28 plans have no score on this benchmark. Show them. |
| `chart.axisX` | USD / 1M TOKENS · LOG SCALE → | Cost per 1M tokens (log) |
| `chart.colors/labels` | Colors / Labels | Color / Labels |
| `allowance.title` | Token allowance | Tokens |
| `allowance.tab.tokens/allowance` | Per $1 / Allowance | Per dollar / Total |
| `feeband.all` | All fees | Any fee |
| `bars.noteInitial` | All token types · at selected usage | All token types at 100% usage |
| `bars.more` | Show 5 more (5/276) | More |
| `bars.less` | Show 5 fewer | Fewer |
| `bars.collapse` | Collapse to 5 | Top 5 |
| `ranking.title` | Value ranking | Ranking |
| `legend.*` | Value: ● Great ● Okay ● Poor | *deleted* |
| `sort.intelligence` | High score | Highest score |
| `sort.allowance` | Most tokens | Most tokens |
| `th.model` | MODEL / SUBSCRIPTION | Plan |
| `th.confidence` | CONFIDENCE | *column deleted* |
| `th.fee` | MONTHLY FEE | Monthly |
| `th.cost` | COST $/1M | $/1M |
| `th.tokens` | TOKENS / MONTH | Tokens |
| `stats.*` (4) | MATCHING OPTIONS / LOWEST TOKEN COST / … | *deleted; one summary line* |
| `summary.from` | · from {cost} / 1M | from {cost} per 1M |
| `footer.*` | 8 links + 3 selects | Methodology · Data · Theme · Language · updated |
| `method.*` | 2 665 chars | 7 definitions + formula (~700 chars) |
| `row.allowanceLabel` | Tokens / month | Tokens |
| `row.flagActiveSince` | Active since {date} | *deleted* |

Net: ~680 base keys → ≈600; 47 template-chrome strings → 0; 27 caps labels → 0.

---

## 6. Status-dot removal map (15 → 0)

| Element | Where | Action |
| --- | --- | --- |
| `.grade-mark` ×12 | `app.js:915` row template | delete; grade stays in `sr-only` text (`row.inSelection`) |
| `.green-dot/.yellow-dot/.red-dot` ×3 | `index.html:93` legend | delete legend + `legend.*` keys |
| `.term` round `?` ×5 | table headers | plain underlined terms opening the glossary |
| `.overlap-count` 8 px numerals | `app.js:528` | only ≥3, 9 px on a `--surface-2` pill |
| `.label-dot` 12 px accent ring | `app.js:619` | 2 px `--ink` crosshair, 8 px, no glow |
| (new) `--data-1..3` | chart only | the only colour on the page |

---

## 7. Implementation sequence

| Phase | Work | Files | Gate |
| --- | --- | --- | --- |
| 0 | Branch `design/instrument`, `npm ci`, refresh baselines | — | `npm run screenshots` |
| 1 | Tokens + type: `:root`, `@font-face`, `assets/fonts/*.woff2`, preload, `sw.js` `RELEASE_FILES` | `styles.css`, `index.html`, `sw.js` | `preflight` |
| 2 | Shell: frame, header, footer, radii, shadows | `styles.css`, `index.html` | baselines |
| 3 | Controls: listbox component, segmented control, number field | `app.js` + new `controls.js`, `styles.css` | `check-polish`, `check-browser` |
| 4 | Filters restructure + usage slider relocation | `index.html`, `app.js`, `i18n.js`×12 | `check-connections`, `check-views` |
| 5 | Chart: ramp, frontier, axes, hint line, overlap | `app.js`, `chart.js`, `styles.css` | `check-chart`, `check-chart-performance` |
| 6 | Ranking + mobile cards + dot removal | `app.js`, `styles.css` | `check-polish`, `check-browser` |
| 7 | Copy pass across 12 locales | `i18n.js`, `i18n/*.js` | `npm run i18n:check` |
| 8 | Dialog consolidation 12 → 6 | `app.js`, `styles.css` | `check-views`, `check-compact` |
| 9 | Delete stats strip + float card + accent themes | `app.js`, `styles.css`, `scripts/lib/qa.mjs`, `scripts/check-float-card.mjs`, `docs/` | 24 → 22–23 suites |
| 10 | Refresh baselines, standalone rebuild, release | — | `verify`, `build-standalone.py`, `release --execute` |

### Known costs and traps (from the project's own rules)
- **Every string change is a 12-file change**: `i18n.js` + 11 locales, then re-pin the base key count **and** the `ru` count in `tests/i18n-tool.test.mjs`.
- **New runtime module = six places** (`.vercelignore`, `sw.js RELEASE_FILES`, standalone build, `tests/sw.test.mjs`, `preflight.mjs`, `check-performance.mjs codeFiles`). Prefer extending `app.js`; if a `controls.js` is added, all six.
- **Font assets** need `sw.js RELEASE_FILES` for offline fidelity + a `<link rel=preload>`; `/assets` is already allowlisted.
- **Deleting the accent picker** changes the inline theme bootstrap → recompute the CSP hash in `vercel.json` **and** `scripts/lib/headers.mjs`.
- **Baselines are fail-closed**; every visual phase re-pins `ranking-dark-1440`, `ranking-light-1440`, `ranking-dark-390`, `detail-dark-1440`, `compare-dark-1440`, `views-dark-1440`.
- **Removing the confidence column** also touches the view-menu column toggles (5 → 4) and `check-views`.
- **The 24-suite gate measures this host**; run under `systemd-run --user --scope -p CPUWeight=600 --`, clean `/tmp`, expect 12–15 min.

---

## 8. Risks

- **Losing the value grade** removes the product's most explicit "is this a good deal" cue. Mitigation: the table is sorted by value by default, the summary line states the floor price, and grade survives for screen readers. This is the decision I most want your call on (Q3).
- **Achromatic chrome** is a strong identity move that also removes a shipped feature (5 accents). Reversible, but not silently.
- **Deleting the float card** removes documented behaviour and a suite; `docs/features.md` and ADRs must be updated in the same change.
- **Warm granite + teal ramp** must be checked for deuteranopia (the ramp is lightness-based, so it should hold; verify with a simulation pass).
- **Scope**: this touches essentially every file. It is a redesign, not a tidy-up. Sequenced so each phase is independently releasable.

---

## 9. Open questions

1. "Remove these tiny dots" — middot separators in meta strings, the 248 scatter points, or the 8 px overlap numerals?
2. "Custom buttons that fit the theme" — the native selects (benchmark, sort, theme), the "Any" number fields, or the budget preset chips?
3. Value grade: delete entirely, keep as a text column, or keep as a 2 px row rule?
4. Delete the 4-stat strip and the floating stats card?
5. Delete the 5 accent themes (monochrome chrome) and the `--graph-inset` preset alignment?
6. Self-host Archivo (~29 KB woff2, 2 files) or stay on the system stack?
