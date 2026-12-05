# Baseline refresh — 2026-12-05 (pricing adoption e525d84 + AA Intelligence v5.0.2 + Vals.ai)

Screenshot baselines in `review/screenshots/` were refreshed for the `2026-12-02` pricing adoption (`e525d84`, 345 → 410 rows), the `AA Intelligence v5.0.2` default benchmark promotion ([ADR-0014](../docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)), and standing unmetered `devin_pro::swe-2`. Neither `review/performance-baseline.json` nor `review/motion-baseline.json` required re-pinning.

## Screenshots (`review/screenshots/`)

Captured on the host Playwright Chromium (`153.0.8010.12`, `/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`) against an ephemeral local `http.server` with `QA_OUTPUT` outside the repository. Pixel counts come from Python PIL (`ImageChops.difference`) and the suite decoder (`channel delta > 8` = changed, `> 32` = strong).

### 1. Browser delta — old baselines vs `HEAD` (`031a76d`) on the same Chromium

Checked out `HEAD` (`031a76d`) in a detached worktree and ran `scripts/check-screenshots.mjs` in compare mode:

| Capture | `getbbox()` | Nonzero px (`>0`) | Changed (`>8`) | Share (`>8`) | Strong (`>32`) |
| --- | --- | ---: | ---: | ---: | ---: |
| `ranking-dark-1440` | `None` | 0 | 0 | 0.000% | 0 |
| `ranking-light-1440` | `(262, 68, 945, 71)` | 16 | 0 | 0.000% | 0 |
| `ranking-dark-390` | `None` | 0 | 0 | 0.000% | 0 |
| `detail-dark-1440` | `None` | 0 | 0 | 0.000% | 0 |
| `compare-dark-1440` | `None` | 0 | 0 | 0.000% | 0 |
| `views-dark-1440` | `None` | 0 | 0 | 0.000% | 0 |

All six scenarios passed with `changed: 0, strong: 0` on `HEAD`; browser-version churn is zero (`0` changed pixels above threshold).

### 2. Code + data delta — old baselines vs current working tree

Because `old -> HEAD` has zero above-threshold pixels, `old -> new` and `HEAD -> new` share identical `>8` and `>32` pixel counts and boxes:

| Capture | Frame | `getbbox()` | Nonzero px (`>0`) | Changed (`>8`) | Share (`>8`) | Strong (`>32`) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| `ranking-dark-1440` | 1440×1000 | `(195, 137, 1340, 990)` | 36,391 (2.527%) | 34,369 | 2.387% | 30,235 |
| `ranking-light-1440` | 1440×1000 | `(195, 137, 1340, 990)` | 36,198 (2.514%) | 34,616 | 2.404% | 31,131 |
| `ranking-dark-390` | 390×844 | `(17, 141, 313, 817)` | 8,625 (2.620%) | 7,741 | 2.352% | 6,601 |
| `detail-dark-1440` | 1440×1000 | `(195, 163, 1340, 990)` | 10,702 (0.743%) | 8,840 | 0.614% | 3,292 |
| `compare-dark-1440` | 1440×1000 | `(195, 106, 1340, 1000)` | 8,215 (0.570%) | 7,016 | 0.487% | 2,932 |
| `views-dark-1440` | 1440×1000 | `(195, 163, 1340, 990)` | 10,479 (0.728%) | 8,631 | 0.599% | 3,096 |

Connected-component localization confirms every pixel delta falls inside the expected data and benchmark surfaces, with zero unintended chrome or layout shifts (top bar, filter rail geometry, chart axes/labels, and modal framing all have 0 changed pixels):

- **`ranking-dark-1440` / `ranking-light-1440`**:
  - `(761,137)–(844,145)`: chart subtitle count `114 scored, 162 unscored` → `165 scored, 156 unscored`.
  - `(336,163)–(364,460)`: `≈$0` dashed vertical reference line on the scatter plot (now present because `devin_pro::swe-2` is standing unmetered rather than an expired promo).
  - `(393,177)–(846,371)` & `(440,353)–(769,418)`: scatter points and frontier line updated for `v5.0.2` scores and the `2026-12-02` dataset.
  - `(957,404)–(1340,543)`: Tokens bar rows #4–#5 (`Step Plan Max (¥699)` / `Pro (¥199)` → `Hy4 Flash · OpenCode Go` 1.65B and `Step 3.5 Flash · Step Plan Max (¥399)` 1.47B, plus bar fill lengths) and `Show 5 more (5/276)` → `Show 5 more (5/320)`.
  - `(307,527)–(321,535)`: unscored notice `162 plans...` → `156 plans...`.
  - `(195,586)–(202,595)`: Benchmark selector `AA Intelligence v5.0.1` → `AA Intelligence v5.0.2` (single digit `1` → `2`).
  - `(400,749)–(1214,990)`: Ranking table rows #01–#05 (`Intelligence` `36` → `37` on the three Claude Haiku 5.5 rows; rows #04–#05 updated to `Hy4 Flash · OpenCode Go` and `Step 3.5 Flash · Step Plan Max (¥399)`).
- **`ranking-dark-390`**:
  - `(197,141)–(280,149)`: `114 scored, 162 unscored` → `165 scored, 156 unscored`.
  - `(58,167)–(313,399)`: `≈$0` dashed vertical line, scatter points, and frontier line.
  - `(39,457)–(53,465)`: `162 plans...` → `156 plans...`.
  - `(17,809)–(41,817)`: sticky bottom summary `276 options` → `321 options`.
- **`detail-dark-1440`**:
  - Modal card `(859,312)–(881,359)`: `Intelligence` `36` / `v5.0.1` → `37` / `v5.0.2`.
  - Remaining boxes (`(336,163)–(1214,989)`): the dimmed background page showing through the translucent backdrop (`≈$0` line, Tokens rows #4–#5 + `(5/320)`, `156 plans...`, `v5.0.2`, ranking rows #01–#05).
- **`compare-dark-1440`**:
  - Modal table `(498,252)–(505,260)` and `(523,470)–(849,481)`: benchmark subtitle `v5.0.1` → `v5.0.2` and both `Intelligence` cells `36 (v5.0.1)` → `37 (v5.0.2)`.
  - Remaining boxes: dimmed background page behind the translucent backdrop (including scrolled offset matching the Compare modal layout).
- **`views-dark-1440`**:
  - Zero pixels changed inside the Saved Views modal itself; all changed pixels lie in the dimmed background page behind the translucent backdrop (`≈$0` line, Tokens rows #4–#5 + `(5/320)`, `156 plans...`, `v5.0.2`, ranking rows #01–#05).

*(The footer date `2026-12-02` and coverage download links sit below the `1000px` / `844px` viewport captures and do not appear in the six baseline PNGs.)*

### 3. Stability

After running `scripts/check-screenshots.mjs --update-baseline`, two consecutive unmodified compare-mode runs passed all six scenarios with `changed: 0, strong: 0`:

- `ranking-dark-390`, `detail-dark-1440`, `compare-dark-1440`, `views-dark-1440`: SHA-256 byte-identical across the committed baseline and both verification runs.
- `ranking-light-1440`: 162 sub-threshold AA pixels (`max delta = 7 ≤ 8`) on run 1, SHA-256 byte-identical (`0` nonzero pixels) on run 2.
- `ranking-dark-1440`: 29 sub-threshold AA pixels (`max delta = 2 ≤ 8`) across both runs.

## Performance (`review/performance-baseline.json`) and Motion (`review/motion-baseline.json`)

Both timing/size gates passed without modifying baselines or budgets:

- **`check-performance.mjs`**: `codeGzipBytes` measured `157,722` across the same 11-file graph (`+0.69%` vs `156,644`, under `158,000` budget and inside the `2%` code-drift rule); `dataGzipBytes` measured `263,734` (budget `1,200,000`); `localeGzipBytes` measured `17,738` (`i18n/ru.js`, budget `20,000`); `activeLocaleGzipBytes` measured `175,460` (budget `175,500`); median `LCP` `1384ms`, `CLS` `0.014`, `navMs` `4715ms`, `inpMs` `128ms`, `chartMs` `36.3ms`, `expandChartMs` `23.8ms`, `rankingMs` `10.4ms`, `domNodes` `1609`, `regressions: []` (from `qa/2026-12-05T07-07-24-050Z/check-performance/performance.json`).
- **`check-motion-performance.mjs`**: normal `settleWallMs 357ms` / `p95FrameMs 16.7ms`; 4x CPU `settleWallMs 390ms` / `p95FrameMs 16.7ms`; peak long task `815ms`; `regressions: []` (from `qa/2026-12-05T07-07-24-050Z/check-motion-performance/motion.json`).
