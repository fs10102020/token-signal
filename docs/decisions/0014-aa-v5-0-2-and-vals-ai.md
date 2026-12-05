# ADR-0014 — AA Intelligence v5.0.2 default, AA Coding v2.1, Vals.ai benchmarks, gemini workload and standing unmetered swe-2

Date: 2026-12-04
Status: accepted

## Context

The 2026-12-02 upstream pricing adoption (`Fei2411/real-api-pricing@e525d84760f85eb3008184eb251a4663321d9f0a`) expands `data/points.json` from `345` rows (`82` model families at `2026-11-10`, `3d1be6c`) to **410 rows** (`382` subscriptions and `28` metered API references) across **97 model families**: `74` added rows, `19` modified rows, and `9` retired rows ([`review/upstream-2026-12-04/offer-terms.md`](../../review/upstream-2026-12-04/offer-terms.md)).

Four benchmark and data-contract changes land together with that snapshot:

1. **Artificial Analysis moved Intelligence Index from v5.0.1 to v5.0.2.** The v5.0.2 revision incorporates **Terminal-Bench 4.1** and a regraded **FrontierCode-AA 2.0**, shifting raw scores across shared configurations and adding AA's newest frontier releases (`gpt-6.2-astra`, `gpt-6.2-sol`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-4-hydrogen`, `qwen4-max`, `step-5`, `muse-ember`, `hy4`, `hy4-flash`, `ling-3.1-flash-1019`). Under [ADR-0013](0013-default-benchmark-v5-0-1.md)'s currency-beats-coverage policy, leaving `defaults.benchmark` on `'aa-intelligence-5.0.1'` would score only `177` of `410` rows (`43.2%`, `28/97` families) and leave all `11` newly added models unscored on the opening screen, whereas v5.0.2 scores `234` of `410` rows (`57.1%`, `45/97` active families).
2. **Upstream upgraded AA Coding Agent Index from v1.5 to v2.1 (`2026-11-21`).** `data/points.json` carries `aa_coding_agent_index` v2.1 mappings across `22/97` model families (`115/410` rows). Treating v2.1 as a replacement for `codingScoresV15` would erase the archived v1.5 scale (`19/97` families, `125/410` rows).
3. **Vals.ai benchmark integration.** Readers comparing models on intelligence, agentic coding, and terminal execution need an independent multi-suite signal alongside Artificial Analysis. Vals.ai publishes **Vals Index v2.2** (`vals_index`), **Vibe Code Bench v1.1.1** (`vibe-code-v1-1-1`), and **Terminal-Bench 4.0 (Vals.ai)** (`terminal-bench-4`) with distinct evaluation sets, harnesses (`Mini-SWE-agent` on Terminal-Bench 4.0), and Accuracy % scales (`0–100`) that must never be blended with AA or upstream leaderboard numbers (including `board-terminal-bench-4` and `board-terminal-bench-4-aa`).
4. **Pricing workload, channel, and standing-unmetered contract updates.** Ten Gemini rows in `points.json` now compute allowances under a `gemini` token mix (**90% cache reads / 9.5% fresh input / 0.5% output**); two new subscription channels enter (**OpenDesign Go** `opendesign_go::*` and China-gated **Alibaba Cloud Bailian Token Plan** `aliyun_token_*_cn::*`); and upstream removed `promo_until: "2026-10-31"` on `devin_pro::swe-2` on 2026-11-21 per Cognition's 2026-11-12 permanent Desktop/CLI announcement.

## Decision

1. **Promote `defaults.benchmark` from `'aa-intelligence-5.0.1'` to `'aa-intelligence-5.0.2'`.**
   - This supersedes ADR-0013's default-version literal while retaining ADR-0013's currency-beats-coverage policy and reversal trigger.
   - The refresh in [`review/aa-2026-12-04/README.md`](../../review/aa-2026-12-04/README.md) (`catalogue-adoption-5.0.2.json`) extracts `293` configurations across `210` releases (`127` scored) into `data/aa-catalogue.json`, archives the v5.0.1 extract as `data/aa-catalogue-v5.0.1.json`, and seeds `meta.modelScoresV502` from `meta.modelScoresV501` (`82` reviewed slots: `46` scored [`43` `variant`, `3` `alias`], `36` explicit `unmatched` gaps in `meta.aaV502Unmatched`). Because retired `step-5-preview` (29) remains in `modelScoresV502` while leaving `points.json`, `45` of the `97` active model families carry a v5.0.2 score.
   - Measured through `normalize()` + `selectRows()` against the pinned `2026-12-02` snapshot (`410` total rows, `97` families, `321` default-visible subscription rows):

     | Benchmark | Rows with a score | Share | Served families | Default visible | Unscored visible |
     | --- | --- | --- | --- | --- | --- |
     | `aa-intelligence-5.0.2` (new default) | **234 of 410** | **57.1%** | **45 of 97** | **165 of 321** | **156** |
     | `aa-intelligence-5.0.1` (previous default, at 2026-12-02) | 177 of 410 | 43.2% | 28 of 97 | 126 of 321 | 195 |
     | `aa-intelligence-5.0.1` (previous default, at 2026-11-10 in ADR-0013) | 163 of 345 | 47% | 29 of 82 | 114 of 276 | 162 |
     | `aa-intelligence-4.3.2` (archived v4.x scale, at 2026-12-02) | 330 of 410 | 80.5% | 64 of 97 | 259 of 321 | 62 |

   - `aa-intelligence-5.0.1`, `aa-intelligence-5.0`, `aa-intelligence-4.3.2`, `aa-intelligence-4.3`, `aa-intelligence-4.2`, and `aa-intelligence-4.1.1` stay selectable in `BENCHMARK_ORDER` with zero cross-version score filling. Slots without a v5.0.2 score remain `score: null` + `match: 'unmatched'`.
   - Individual saved AA model pages (`--page-dir`, `44` requested, `44` resolved, `0` failures) resolve `17` scored slots omitted from AA's current-generation leaderboard payload (`16` active families plus retired `step-5-preview`), which explains why the reviewed map covers `45/97` families (`234/410` rows) against the upstream `board-aa-intelligence` extract's `31/97` families (`190/410` rows) while agreeing at raw precision on every overlapping family.

2. **Add AA Coding Agent v2.1 (`aa-coding-2.1`) as its own selectable scale.**
   - `model.js` adds `aa-coding-2.1` (`codingV21` fields) backed by `meta.codingScoresV21` (`22/97` model families, `115/410` rows, `86/321` default-visible rows).
   - `scripts/update-pricing.mjs` routes `aa_coding_agent_index` by parsed version (`\bv(1\.[45]|2\.1)\b`) to `codingScores`, `codingScoresV15`, or `codingScoresV21`, preserving `aa-coding-1.5` (`19/97` families, `125/410` rows) and `aa-coding-1.4` (`20/97` families, `64/410` rows) untouched. Upstream `board-aa-coding-agent` also upgrades to Coding v2.1 (`2026-11-21`, `115` rows).

3. **Add Vals.ai as a strictly separate reviewed benchmark family (`Vals.ai benchmarks`).**
   - Three reviewed benchmarks ship in their own optgroup (`benchmark.valsGroup` in `index.html` / `VALS_BENCHMARKS` in `model.js`):
     - `vals-index-2.2` (**Vals Index v2.2**, `2026-12-03`): `45` Vals models, `34/97` families (`31` exact, `3` alias, `63` unmatched), `194/410` rows (`47.3%`), `139/321` default-visible.
     - `vals-vibe-code-1.1.1` (**Vibe Code Bench v1.1.1**, `2026-12-03`): `53` Vals models, `40/97` families (`36` exact, `4` alias, `57` unmatched), `213/410` rows (`52.0%`), `155/321` default-visible.
     - `vals-terminal-bench-4` (**Terminal-Bench 4.0 (Vals.ai)**, `2026-12-02`): `72` Vals models, `54/97` families (`48` exact, `6` alias, `43` unmatched), `292/410` rows (`71.2%`), `222/321` default-visible.
   - `scripts/catalogue-vals.py` is the single reproducible ingestion pipeline (`--input-dir` offline or `--live`, dry run by default, `--write` updating `data/vals-catalogue.json` and `data/meta.json`, `--receipt` recording SHA-256 hashes of every HTML and Astro `benchmark_view_*.json` payload, and `--points` asserting zero uncovered models in `data/points.json`).
   - `VALS_MODEL_MAP` holds explicit `exact`, `alias`, or `unmatched` records with provenance notes for all `97` models in `points.json`. Verified internal storage keys (`google/cobalt-c-high-1p00` → `gemini-4-neon`, `alibaba/qwen3.8-max-internal` → `qwen3.8-max-0902`) and dated DeepSeek / contributor aliases are explicitly documented; speed tiers (`-fast`, `-eco`, `-ultrafast`, `-highspeed`), preview vs GA releases (`step-5` vs `stepfun/step-5-preview`), and distinct variants (`glm-5.3-flashx`, `minimax-m3.1-flash-preview`, `nemotron-3-ultra`) remain `unmatched` rather than guessed. Vals.ai scores never mix with AA versions or upstream boards (`validateMeta` enforces `https://www.vals.ai/benchmarks/` provenance and `score == null => match === 'unmatched'`).

4. **Adopt the `gemini` workload, OpenDesign Go and Alibaba Cloud Bailian Token Plan channels, and standing unmetered `devin_pro::swe-2`.**
   - `validatePayload()` and `workloadBasis()` in `model.js` plus `basis.gemini` in `i18n.js` add `'gemini'` (`90%` cache reads / `9.5%` fresh input / `0.5%` output) for the `10` Gemini subscription rows (`google_ai_*_us` excluding `3.6-flash`, `devin_max::{gemini-4-carbon, gemini-4-neon}`, `devin_pro::gemini-4-neon`).
   - `normalize()` maps `opendesign_` to provider `'OpenDesign'` (`11` `opendesign_go` rows, `$10` monthly pool) and `aliyun_` to provider `'Alibaba'` (`20` `aliyun_token_{lite,essential,standard,pro}_cn` rows with `eligibility: ["china"]`, alongside existing `aliyun_coding_pro_*`), and includes both `opendesign_` and `aliyun_token_` in the `'monthly pool'` allowance period.
   - `devin_pro::swe-2` moves from `promotion` (`endsOn: "2026-10-31"`) to standing `standard` (`endsOn: null`, `promo_until: null`), bringing `offerTerms` to `410` `standard` rows and `0` `promotion` rows. `validatePayload()` accepts `p.promo_until == null || validDate(p.promo_until)` for `unmetered: true`, `allowancePeriod` distinguishes `'unmetered'` from `'unmetered promotion'`, and unmetered rows remain excluded from finite-rate comparisons and the Pareto frontier (`costOf` = `0`, `comparableCost` = `Infinity`, `isFrontier` = `false`).

## Alternatives Considered

- **Keep `aa-intelligence-5.0.1` as the default benchmark.** Rejected: v5.0.1 is superseded by v5.0.2 (Terminal-Bench 4.1 and FrontierCode-AA 2.0) and drops to `43.2%` row coverage (`28/97` families) on the 2026-12-02 dataset, leaving all `11` newly adopted models unscored on the opening screen. v5.0.2 improves both currency and coverage (`57.1%`, `45/97` families).
- **Revert the default to `aa-intelligence-4.3.2`.** Rejected per [ADR-0013](0013-default-benchmark-v5-0-1.md): v4.3.2 covers `80.5%` (`64/97` families) only by using a retired October methodology that omits `gpt-6.2-*`, `gemini-4-*`, `qwen4-max`, `step-5`, and `claude-fable-5.2`.
- **Overwrite `codingScoresV15` with v2.1 or merge Vals.ai Terminal-Bench 4.0 into `board-terminal-bench-4`.** Rejected: scale breaks and different evaluation harnesses/provider sets cannot be compared on a single axis; each version and source keeps its own map and selector entry.
- **Keep requiring `promo_until` on all `unmetered: true` rows.** Rejected: `devin_pro::swe-2` is now a standing unmetered plan inclusion upstream with `promo_until: null`; rejecting `null` would block the entire 2026-12-02 adoption.

## Consequences

- `defaults.benchmark` in `model.js` and `--board` in `cli/token-signal.mjs` default to `'aa-intelligence-5.0.2'`; unknown `benchmark` URL parameters fall back to `aa-intelligence-5.0.2`.
- `data/aa-catalogue.json` (`v5.0.2`), `data/aa-catalogue-v5.0.1.json`, and `data/vals-catalogue.json` are all registered in `scripts/lib/deploy-files.mjs`, `scripts/preflight.mjs`, `scripts/write-integrity.mjs` / `data/integrity.json`, `scripts/build-standalone.py`, and `sw.js` (with `aa-catalogue-v*` and `vals-catalogue.json` served network-first and cached on demand rather than precached on install).
- `data/board-configurations.json` is regenerated for `448` configurations across `8` boards (`263` board-model entries across `82` unique models, `215,387` bytes), and `data/downloads/` is regenerated (`410` points, `1,552` benchmark mappings, `448` configurations, `1,299` evidence links).
- `tests/snapshot.test.mjs`, `tests/model.test.mjs`, and browser suites that pinned `defaults.benchmark === 'aa-intelligence-5.0.1'`, `345` rows, or `devin_pro::swe-2` as an expiring promotion must be re-pinned to the 2026-12-02 / v5.0.2 / Vals.ai snapshot values, and `review/` screenshot baselines re-pinned after the wave lands.
- Evidence and runbooks: [`review/aa-2026-12-04/README.md`](../../review/aa-2026-12-04/README.md), [`review/vals-2026-12-04/README.md`](../../review/vals-2026-12-04/README.md), [`review/upstream-2026-12-04/offer-terms.md`](../../review/upstream-2026-12-04/offer-terms.md), and [`docs/data-update.md`](../data-update.md).
