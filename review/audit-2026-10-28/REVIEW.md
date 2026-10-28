# Audit — wave 8728a16..9e73e95 (pricing 2026-10-27 + AA v5.0)

Read-only review of the tree at `9e73e95` (clean, no uncommitted files). Every
number below was re-derived; no figure is taken from the brief or the commit
message. `node --test tests/*.test.mjs` → **316 pass, 0 fail**.

## Claim verdicts

| # | Claim | Verdict | Evidence |
|---|---|---|---|
| 1 | 337 points, 316 subscription + 21 metered | **CONFIRMED** | `node -e "const p=require('./data/points.json');p.points.length"` → 337; `billing` histogram → `{subscription:316, metered:21}` |
| 1b | `meta.commit` = 63e8bee…, `meta.pricingDate` = 2026-10-27 | **CONFIRMED** | `data/meta.json`; `previousPricing` = `{commit:5262576…, pricingDate:2026-10-08}` |
| 2 | 14 added, 5 removed | **CONFIRMED** | `git show 8728a16:data/points.json` vs `data/points.json`: 14 ids only in new, 5 only in old; `pricingUpdateNotes.addedIds`/`removedIds` are set-equal to both |
| 2b | **22** rows changed allowance or price | **CONTRADICTED — 8** | same diff over `['price_usd','monthly_yi','real_usd_per_mtok','unmetered','promo_until','list_price']` → 8 rows (3 Kimi K3 tiers, `opencode_go::deepseek-v4.1-flash`, 4 `command_code_goat`). Cross-checked at source (`curl` of `data/adopted.csv` at both commits, economics columns only) → **also 8**. 22 = 14 added + 8 changed |
| 3 | every `offerTerms` entry reviewed, none `unreviewed` | **CONFIRMED** | 337 entries, 337 points, 0 orphans, classifications `{standard:336, promotion:1}`, `unreviewed` → `[]` |
| 3b | the 14 new notes match upstream `adopted.csv` | **CONTRADICTED in one row** | 13/14 match the upstream `decision_note` in substance. `opencode_go::step-5-preview` note 2 says “within a shared **$10** monthly pool” while note 1 says “$15 monthly Usage” (impossible: one model's usage > the pool) and the other 23 `opencode_go` notes say “shared **$60** monthly pool” (`grep -o 'shared \$60 monthly pool' data/meta.json | wc -l` → 23; `…\$10…` → 1) |
| 4 | `modelScoresV5`: 67 slots, 23 finite, 44 null+`unmatched` | **CONFIRMED** | 67 / 23 / 44; all `match==='unmatched'`; `meta.aaV5Unmatched` is exactly the 44 null keys (no dups, no extras) |
| 4b | no score inherited from a v4.x map | **CONFIRMED** | 22/23 v5 scores differ from their v4.3.2 value; the one equal pair (`claude-opus-5.5` 58) has different `rawScore` (58.406 vs 57.622) and a v5 source. `validateMeta` rejects any non-5.0 version or a null score that is not `unmatched` (model.js:214-221). 0 of the 44 gaps are scored in the v5 catalogue |
| 5 | 131/337 under v5, 311/337 under v4.3.2 | **CONFIRMED** | `normalize()` + `scoreOf()` per `BENCHMARK_ORDER`: v5 131, v4.3.2 311 |
| 6 | `defaults.benchmark` still v4.3.2 | **CONFIRMED** | model.js:7; index.html:57-58 also keeps v4.3.2 selected first-by-default markup |
| 7 | `aa-catalogue.json` v5.0, 272 models / 76 scored; v4.3.2 preserved at 697 | **CONFIRMED** | 272/76 and 697/687. The preserved file is **byte-identical** to the pre-wave catalogue: `git show 8728a16:data/aa-catalogue.json \| sha256sum` = `7a95c346…` = `sha256sum data/aa-catalogue-v4.3.2.json` |
| 8 | deploy allowlist 62 files incl. the new catalogue | **CONFIRMED** | `deriveDeployFiles(process.cwd()).length` → 62; `data/aa-catalogue-v4.3.2.json` present |
| — | “AA re-scored 77 of its 715 models” / “272 models, 77 scored” | **CONTRADICTED (77→76)** | catalogue has 76 finite scores of 272 models. 715 is not derivable from any committed artifact |
| — | “23 of the **65** reviewed slots” (commit msg, CHANGELOG, ADR-0011) | **CONTRADICTED — 67** | `Object.keys(meta.modelScoresV5).length` = 67; the receipt itself says `reviewed: 67` |

### Re-pinned test literals (all re-derived, none masking a regression)

- `tests/csv-export.test.mjs`: 80 negative score cells, `-2.23` present, 96 guarded cells — recomputed through `csvFor(rows,{...defaults,benchmark:'board-agent-arena'},meta)`; all 96 land in “Score interval”, and the “no guarded plain number” invariant still runs.
- `tests/snapshot.test.mjs`: 337 / 316 / 21 / 46 `plan_en` / 8 Kimi K2.7 rows / allowance pins 8.2816e9 and 1.946e9 / v5 pins 58, 32, 57, null — all reproduce. The v5 assertions can fail (tied to `data/aa-catalogue.json` by slug+score+rawScore).
- `scripts/check-data-refresh.mjs`: 65/78 families (78 unique models, 65 scored) and `added.length` 14 reproduce.
- `scripts/check-topbar-presets.mjs`: 269 = `selectRows(all,defaults).rows.length`.
- `scripts/check-browser.mjs`: 5 download links = 4 catalogue anchors + mapping CSV (app.js:1651).
- `scripts/check-evidence.mjs`: 337 bundle entries; 970 evidence links.

## Answers to the briefed questions

**1. Scale mixing — none found in code or data.** v5 lives in its own fields (`v5Score…`), its own map, and its own `BENCHMARKS` entry; `scoreOf`/`variantOf`/`noteOf`/`sourceOf`/`csvFor` all read the field names of the *selected* benchmark key, so the CSV “Benchmark version” and “Benchmark score” columns cannot disagree. `scripts/catalogue-aa.py` seeds v5 from the v4.3.2 slot set but only accepts `fresh['score'] is not None`, otherwise writing `score:null`+`unmatched` (lines 110-138) — no v4 number can cross. Residual, non-blocking: the Methodology dialog's provenance line enumerates only v4.3.2/v4.3/v4.2 (i18n.js:722), and `method.scoresBody` calls the other versions “Older … in Filters” although v5.0 is newer.

**2. Offer honesty.** The notes do not overstate precision: the Gemini 4 Argon row is labelled “single third-party … Confidence is low … not a vendor-documented allowance”; the eight Kimi rows say “not independently measured”, keep the shared-pool warning, and disclose the domestic/international merge. The one classification call (Argon = `standard`, not `promotion`) is right — the *API list price* is introductory, and the note says so with its 2026-11-30 expiry. Defect: the step-5-preview pool figure (above).

**3. Test integrity.** `check-redesign.mjs` genuinely improved its measurement (target `cx/cy` through the CTM instead of animated client rects, matching `chartGeometry()`), and it *added* two assertions (clicked mark is `.point-selected` with the expected id; chooser count == panel count). But the heading count is now pinned only to a 13.4–14.6 px annulus, while the `ok()` line still claims “the exact 14 CSS-pixel group”. **Stronger assertion available:** force the app to drop its cached geometry (it already sets `ix.geometry=null` on resize/scroll/re-render, app.js:358/488/1569/1572), then assert `shown === rowsAt(14)` and set-equal chooser ids. As written: weakened assertion plus stale label — should-fix, not a flake fix.

**4. Vendor re-pin.** Sound. `data/vendor/real-api-pricing-63e8bee/adopted.en.json` is **byte-identical** to upstream `data/i18n/adopted.en.json` at 63e8bee (sha256 `e9f565c7…`); `research-files.json` lists all 164 upstream `data/research/*.json` (the 10 unlisted paths are PNG/MD/subdir, outside its stated scope); record/pack/`meta.commit` agree. The new test converts a frozen historical fact into a cross-file invariant — better, though it hardcodes the vendor directory. `data/vendor/README.md` is accurate, including the `VENDOR_DIR` step.

**5. Registration.** All six mandated places carry `data/aa-catalogue-v4.3.2.json` (.vercelignore via `!/data` → derived set; deploy-files; sw.js; tests/sw.test.mjs; preflight; build-standalone.py), plus `tests/catalogue.test.mjs`. Missed: `scripts/check-connections.mjs:37` still probes only three catalogues, so the new one's 200 is unasserted.

**6. Doc truth.** README/ADR/CHANGELOG are right on 337/316/21, 272, 697, 131, 311, default version, 62 files, 675/690 keys. Wrong: 65 (→67) in CHANGELOG and ADR-0011 “At the moment of adoption … 65 models”; 77 scored (→76) in CHANGELOG and README/ADR “77 of 715”; “22 allowances” (→8) in CHANGELOG, commit message and `review/baselines-2026-10-28.md` (twice). ADR-0011 also says “44 reviewed models” with no v5 score, which is consistent with 67, not with its own 65.

**Baselines.** Decoded-pixel comparison of `git show 8728a16:review/screenshots/*.png` vs the committed PNGs reproduces the doc's table exactly for five captures (5,175 / 3,732 / 7,706 / 788 / 405 px, shares 0.359 / 1.134 / 0.535 / 0.055 / 0.028 %, bboxes identical). `ranking-dark-1440` does not: actual **5,097 px / 0.354 % / bbox 305,138–1205,536** vs claimed 5,263 / 0.365 % / …–1205,**1000**. The 166-px difference is exactly the browser delta, i.e. the “code+data delta” row double-counts the noise it was supposed to exclude.

**Perf pin.** `firstLoadCodeFiles()` + `zlib.gzipSync` reproduces code **118,507**, ru **17,825**, worst visit **136,332**, but data **221,306**, not the recorded 221,239 (`points.json` 181,849 + `meta.json` 39,457; points.json is byte-identical to upstream, so `meta.json` changed after the measurement). `sizesUpdatedAt` was added correctly; only `codeGzipBytes` has a drift guard (check-performance.mjs:99), so this will never surface.

## Ranked defects

**Blocking — none.** No invariant (version mixing, pool addition, unmetered winner, annual equivalence, evidence review) is violated by the shipped data.

**Should-fix**
1. `opencode_go::step-5-preview` offer note: “shared $10 monthly pool” contradicts its own “$15 monthly Usage” and the other 23 `opencode_go` notes ($60). User-visible in details and the CSV “Allowance review notes”.
2. “22 allowances or prices” (→8) in the commit message, CHANGELOG, and twice in `review/baselines-2026-10-28.md`; the phrase “22 allowances re-sorted rows” attributes 14 new rows to revisions.
3. `check-redesign.mjs`: restore an exact count after forcing the app to drop its cached CTM, and fix the `ok()` label if the band stays.
4. `review/performance-baseline.json` `sizes.dataGzipBytes` 221,239 does not reproduce (221,306); add a data-size drift guard or re-measure.
5. “23 of the 65 reviewed slots” (commit, CHANGELOG, ADR-0011) → 67; “77 scored” → 76.
6. Baseline attribution for `ranking-dark-1440` includes the 166 browser-noise pixels in the code delta.

**Notes**
1. `scripts/build-board-configs.mjs:6` still defaults `PRICING_COMMIT` to 5262576 — a stale-pin trap under a 63e8bee dataset (the file has no revision stamp).
2. Methodology provenance omits the v5.0 catalogue that the selector now ships first.
3. `check-connections.mjs` catalogue reachability list misses `aa-catalogue-v4.3.2.json`.
4. v5 `unmatched` records keep `sourceCommit: 5262576…` while `checkedAt: 2026-10-28`; “sourceCommit” now means slug provenance, not gap verification.
5. `aaDateV5` / `meta.benchmarks['aa-intelligence-5.0'].date` = **2026-10-28** (retrieval) while ADR/brief call the revision 2026-10-27 — consistent with the v4.3.2 convention, but the briefed date is not what the app shows.
6. `aa-catalogue.json` note says “the embedded payload carries the scored subset only” although 196 of 272 models are unscored.
7. `docs/data-update.md` says keep the receipt out of `data/`, but `catalogue-aa.py` still defaults it to `<out-dir>/catalogue-adoption.json` and its docstring says “next to the catalogue”.
8. `snapshot.test.mjs` does not cross-check the 44 `unmatched` slots against the v5 catalogue (currently 0 stale — verified by hand).

## Not verified

Browser suites (`npm run verify`, every `scripts/check-*.mjs`), the screenshot stability re-runs, the perf sample medians/LCP/CLS (the baseline's `samples`/`medians` were not re-measured), AA's live leaderboard (so 77/715 and the “272 of 715” filter claim are unverified), the v5 catalogue's `htmlSha256`, any deployment/Vercel parity, i18n rendering, and the claim that the 166 ranking-dark pixels are antialiasing (I reproduced the count and bbox, not the visual inspection).
