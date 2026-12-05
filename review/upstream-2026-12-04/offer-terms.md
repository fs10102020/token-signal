# Offer terms for the 74 rows added (and 19 modified, 9 retired) by the 2026-12-02 snapshot

Status: **adopted** in the working tree on 2026-12-04/2026-12-05 (see
[ADR-0014](../../docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)); written to
[`data/points.json`](../../data/points.json) and [`data/meta.json`](../../data/meta.json),
with upstream translation and research-file indices vendored under
[`data/vendor/real-api-pricing-e525d84/`](../../data/vendor/real-api-pricing-e525d84/).

Source of truth: `Fei2411/real-api-pricing@e525d84760f85eb3008184eb251a4663321d9f0a`
(`derived/points.json`, `data/adopted.csv`, `data/conventions.json`, `data/research/*.json`).
Each entry in `data/meta.json` → `offerTerms` carries `classification`,
`eligibility`, `promoPrice`, `renewalPrice`, `startsOn`, `endsOn`, `source`
(canonical `Fei2411` owner URL), `checkedAt` (`2026-12-04`) and the reviewed `notes`
array.

## How the classification was derived

All **74 added rows** are `standard` (bringing the 410-row snapshot to **410** `standard`
rows and **0** `promotion` rows with `devin_pro::swe-2` moved to standing):

- **Standing consumer / API plans with no active promo tag:** OpenDesign Go ($10 regular;
  $8 first-month, $84/year, Black Friday 11/21–12/05, and stale Oct 20–27 0.25× DeepSeek
  promo excluded), Alibaba Cloud Bailian Token Plan (CNY 39/79/139/312 standing fees;
  new-user CNY 19.5/39.5 first-month promos through 11/30 excluded), Devin Max / Pro,
  Google AI Pro / Ultra, Command Code GOAT (including `ling-3.1-flash-1019` post-11/03
  paid tier and GA `step-5`), OpenCode Go (including `hy4-flash` post-12/01 paid tier,
  `longcat-2.5`, and GA `step-5`), and 7 metered API references.
- **Regional gates (`eligibility: ["china"]`):** 20 `aliyun_token_*_cn` rows (CNY domestic
  pricing; international USD same-name tiers share the Credits pool with unverified USD
  model rates), 3 `kimi_allegretto_cn` rows (merged CN/international tier display with
  China v1 allowance basis), and 6 standing `stepfun_{plus,pro,max}_cn_{offpeak,peak}`
  `step-5` rows.
- **Existing-customer + China gates (`eligibility: ["existing", "china"]`):**
  `stepfun_mini_cn` (existing 2 rows modified + 2 new `step-5` peak/off-peak rows) and
  `stepfun_max_old_cn` (4 new rows: `step-3.5-flash`, `step-3.7-flash`, and
  `step-5` peak/off-peak). Both legacy Step Plan tiers stopped for new purchases on
  2026-11-20; existing subscribers keep their fee and Credit pool on continuous renewal
  within 15 days.
- **Standing unmetered inclusion (`devin_pro::swe-2`):** upstream removed `promo_until:
  "2026-10-31"` and the `"促销至 10/31"` label on 2026-11-21 per Cognition's 2026-11-12
  permanent Desktop/CLI announcement. Reclassified from `promotion` (`endsOn: "2026-10-31"`)
  to `standard` (`endsOn: null`).

## The seventy-four added rows

| row | plan | fee | allowance | period / workload | effective $/MTok | upstream confidence | classification | eligibility | ends |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `aliyun_token_essential_cn::deepseek-v4.1-flash` | Alibaba Cloud Bailian Token Plan Essential (¥79) | $11.65 | 3.4938B | monthly pool / standard | 0.0033357 | medium | standard | china | — |
| `aliyun_token_essential_cn::glm-5.3` | Alibaba Cloud Bailian Token Plan Essential (¥79) | $11.65 | 197.4M | monthly pool / standard | 0.059038 | medium | standard | china | — |
| `aliyun_token_essential_cn::qwen3.8-flash` | Alibaba Cloud Bailian Token Plan Essential (¥79) | $11.65 | 3.4483B | monthly pool / standard | 0.0033797 | medium | standard | china | — |
| `aliyun_token_essential_cn::qwen3.8-max` | Alibaba Cloud Bailian Token Plan Essential (¥79) | $11.65 | 232.6M | monthly pool / standard | 0.050104 | medium | standard | china | — |
| `aliyun_token_essential_cn::qwen4-max` | Alibaba Cloud Bailian Token Plan Essential (¥79) | $11.65 | 508.5M | monthly pool / standard | 0.022919 | medium | standard | china | — |
| `aliyun_token_lite_cn::deepseek-v4.1-flash` | Alibaba Cloud Bailian Token Plan Lite (¥39) | $5.75 | 1.5528B | monthly pool / standard | 0.0037051 | high | standard | china | — |
| `aliyun_token_lite_cn::glm-5.3` | Alibaba Cloud Bailian Token Plan Lite (¥39) | $5.75 | 87.7M | monthly pool / standard | 0.065602 | medium | standard | china | — |
| `aliyun_token_lite_cn::qwen3.8-flash` | Alibaba Cloud Bailian Token Plan Lite (¥39) | $5.75 | 1.5326B | monthly pool / standard | 0.003754 | medium | standard | china | — |
| `aliyun_token_lite_cn::qwen3.8-max` | Alibaba Cloud Bailian Token Plan Lite (¥39) | $5.75 | 103.4M | monthly pool / standard | 0.055641 | medium | standard | china | — |
| `aliyun_token_lite_cn::qwen4-max` | Alibaba Cloud Bailian Token Plan Lite (¥39) | $5.75 | 226M | monthly pool / standard | 0.025457 | medium | standard | china | — |
| `aliyun_token_pro_cn::deepseek-v4.1-flash` | Alibaba Cloud Bailian Token Plan Pro (¥312) | $46.03 | 15.528B | monthly pool / standard | 0.0029641 | medium | standard | china | — |
| `aliyun_token_pro_cn::glm-5.3` | Alibaba Cloud Bailian Token Plan Pro (¥312) | $46.03 | 877.2M | monthly pool / standard | 0.05247 | medium | standard | china | — |
| `aliyun_token_pro_cn::qwen3.8-flash` | Alibaba Cloud Bailian Token Plan Pro (¥312) | $46.03 | 15.3257B | monthly pool / standard | 0.0030032 | medium | standard | china | — |
| `aliyun_token_pro_cn::qwen3.8-max` | Alibaba Cloud Bailian Token Plan Pro (¥312) | $46.03 | 1.0336B | monthly pool / standard | 0.04453 | medium | standard | china | — |
| `aliyun_token_pro_cn::qwen4-max` | Alibaba Cloud Bailian Token Plan Pro (¥312) | $46.03 | 2.2599B | monthly pool / standard | 0.020367 | medium | standard | china | — |
| `aliyun_token_standard_cn::deepseek-v4.1-flash` | Alibaba Cloud Bailian Token Plan Standard (¥139) | $20.51 | 6.2112B | monthly pool / standard | 0.0033014 | medium | standard | china | — |
| `aliyun_token_standard_cn::glm-5.3` | Alibaba Cloud Bailian Token Plan Standard (¥139) | $20.51 | 350.9M | monthly pool / standard | 0.058437 | medium | standard | china | — |
| `aliyun_token_standard_cn::qwen3.8-flash` | Alibaba Cloud Bailian Token Plan Standard (¥139) | $20.51 | 6.1303B | monthly pool / standard | 0.0033449 | medium | standard | china | — |
| `aliyun_token_standard_cn::qwen3.8-max` | Alibaba Cloud Bailian Token Plan Standard (¥139) | $20.51 | 413.4M | monthly pool / standard | 0.049602 | medium | standard | china | — |
| `aliyun_token_standard_cn::qwen4-max` | Alibaba Cloud Bailian Token Plan Standard (¥139) | $20.51 | 904M | monthly pool / standard | 0.022683 | medium | standard | china | — |
| `anthropic_fable52_api::claude-fable-5.2` | Claude Fable 5.2 API | metered | — | metered / anthropic | 0.644 | high | standard | — | — |
| `command_code_goat::deepseek-v4.1-flash-ultrafast` | Command Code GOAT | $10 | 129.4M | monthly pool / standard | 0.07728 | medium | standard | — | — |
| `command_code_goat::hy4` | Command Code GOAT | $10 | 269.9M | monthly pool / standard | 0.037051 | medium | standard | — | — |
| `command_code_goat::hy4-flash` | Command Code GOAT | $10 | 2.4732B | monthly pool / standard | 0.0040433 | medium | standard | — | — |
| `command_code_goat::ling-3.1-flash-1019` | Command Code GOAT | $10 | 997.2M | monthly pool / standard | 0.010028 | medium | standard | — | — |
| `command_code_goat::muse-ember` | Command Code GOAT | $10 | 2.2523B | monthly pool / standard | 0.0044399 | medium | standard | — | — |
| `command_code_goat::qwen4-max` | Command Code GOAT | $10 | 113M | monthly pool / standard | 0.088496 | medium | standard | — | — |
| `command_code_goat::step-5` | Command Code GOAT | $10 | 147.6M | monthly pool / standard | 0.067751 | medium | standard | — | — |
| `devin_max::claude-fable-5.2` | Devin Max | $200 | 1.242B | four weeks / anthropic | 0.16103 | low | standard | — | — |
| `devin_max::claude-sonnet-5.5` | Devin Max | $200 | 3.819B | four weeks / anthropic | 0.05237 | low | standard | — | — |
| `devin_max::gemini-4-carbon` | Devin Max | $200 | 2.424B | four weeks / gemini | 0.082508 | medium | standard | — | — |
| `devin_max::gemini-4-neon` | Devin Max | $200 | 1.616B | four weeks / gemini | 0.12376 | low | standard | — | — |
| `devin_max::gpt-6.1-sol` | Devin Max | $200 | 4.061B | four weeks / standard | 0.049249 | low | standard | — | — |
| `devin_pro::gemini-4-neon` | Devin Pro | $20 | 155M | four weeks / gemini | 0.12903 | medium | standard | — | — |
| `google_ai_argon_api::gemini-4-argon` | Gemini 4 Argon API | metered | — | metered / standard | 0.394 | high | standard | — | — |
| `google_ai_carbon_api::gemini-4-carbon` | Gemini 4 Carbon API | metered | — | metered / standard | 0.394 | high | standard | — | — |
| `google_ai_hydrogen_api::gemini-4-hydrogen` | Gemini 4 Hydrogen API | metered | — | metered / standard | 0.14775 | high | standard | — | — |
| `google_ai_neon_api::gemini-4-neon` | Gemini 4 Neon API | metered | — | metered / standard | 0.2955 | high | standard | — | — |
| `google_ai_pro_us::gemini-4-neon` | Google AI Pro | $19.99 | 691M | four weeks / gemini | 0.028929 | medium | standard | — | — |
| `google_ai_ultra_20x_us::gemini-4-neon` | Google AI Ultra 20x | $199.99 | 14.155B | four weeks / gemini | 0.014129 | medium | standard | — | — |
| `google_ai_ultra_5x_us::gemini-4-neon` | Google AI Ultra 5x | $99.99 | 4.306B | four weeks / gemini | 0.023221 | medium | standard | — | — |
| `kimi_allegretto_cn::kimi-k2.8` | Kimi Allegretto | $39 | 1.565B | monthly pool / standard | 0.02492 | high | standard | china | — |
| `kimi_allegretto_cn::kimi-k3.1-pro` | Kimi Allegretto | $39 | 1.274B | monthly pool / standard | 0.030612 | high | standard | china | — |
| `kimi_allegretto_cn::kimi-k3.1-pro-highspeed` | Kimi Allegretto | $39 | 637M | monthly pool / standard | 0.061224 | medium | standard | china | — |
| `openai_astra62_api::gpt-6.2-astra` | GPT-6.2 Astra API | metered | — | metered / standard | 0.788 | high | standard | — | — |
| `openai_sol62_api::gpt-6.2-sol` | GPT-6.2 Sol API | metered | — | metered / standard | 0.197 | high | standard | — | — |
| `opencode_go::hy4` | OpenCode Go | $10 | 809.8M | monthly pool / standard | 0.012349 | medium | standard | — | — |
| `opencode_go::hy4-flash` | OpenCode Go | $10 | 16.488B | monthly pool / standard | 0.0006065 | medium | standard | — | — |
| `opencode_go::longcat-2.5` | OpenCode Go | $10 | 3.1056B | monthly pool / standard | 0.00322 | medium | standard | — | — |
| `opencode_go::qwen4-max` | OpenCode Go | $10 | 113M | monthly pool / standard | 0.088496 | medium | standard | — | — |
| `opencode_go::step-5` | OpenCode Go | $10 | 110.7M | monthly pool / standard | 0.090334 | medium | standard | — | — |
| `opendesign_go::deepseek-v4-flash` | OpenDesign Go | $10 | 1.9243B | monthly pool / standard | 0.0051967 | medium | standard | — | — |
| `opendesign_go::deepseek-v4-flash-vision-exp` | OpenDesign Go | $10 | 1.9243B | monthly pool / standard | 0.0051967 | medium | standard | — | — |
| `opendesign_go::deepseek-v4-pro` | OpenDesign Go | $10 | 628.4M | monthly pool / standard | 0.015913 | medium | standard | — | — |
| `opendesign_go::deepseek-v4.1-flash` | OpenDesign Go | $10 | 6.2112B | monthly pool / standard | 0.00161 | medium | standard | — | — |
| `opendesign_go::deepseek-v4.1-flash-eco` | OpenDesign Go | $10 | 11.3872B | monthly pool / standard | 0.00087818 | medium | standard | — | — |
| `opendesign_go::glm-5.3-flash` | OpenDesign Go | $10 | 3.3946B | monthly pool / standard | 0.0029459 | medium | standard | — | — |
| `opendesign_go::hy4-preview` | OpenDesign Go | $10 | 809.8M | monthly pool / standard | 0.012349 | medium | standard | — | — |
| `opendesign_go::kimi-k2.7-code` | OpenDesign Go | $10 | 263.1M | monthly pool / standard | 0.038008 | medium | standard | — | — |
| `opendesign_go::mimo-v2.6-flash` | OpenDesign Go | $10 | 1.9695B | monthly pool / standard | 0.0050774 | medium | standard | — | — |
| `opendesign_go::mimo-v2.6-pro` | OpenDesign Go | $10 | 801.4M | monthly pool / standard | 0.012478 | medium | standard | — | — |
| `opendesign_go::minimax-m3.1-flash` | OpenDesign Go | $10 | 2.8169B | monthly pool / standard | 0.00355 | medium | standard | — | — |
| `stepfun_max_cn_offpeak::step-5` | Step Plan Max (¥399) off-peak | $58.86 | 20.9644B | monthly pool / standard | 0.0028077 | medium | standard | china | — |
| `stepfun_max_cn_peak::step-5` | Step Plan Max (¥399) peak | $58.86 | 10.4822B | monthly pool / standard | 0.0056153 | medium | standard | china | — |
| `stepfun_max_old_cn::step-3.5-flash` | Step Plan Max (existing customer ¥699) | $103.12 | 173.16B | monthly pool / lowCache | 0.0005955 | medium | standard | existing, china | — |
| `stepfun_max_old_cn::step-3.7-flash` | Step Plan Max (existing customer ¥699) | $103.12 | 85.883B | monthly pool / lowCache | 0.0012007 | medium | standard | existing, china | — |
| `stepfun_max_old_cn_offpeak::step-5` | Step Plan Max (existing customer ¥699) off-peak | $103.12 | 41.9287B | monthly pool / standard | 0.0024593 | medium | standard | existing, china | — |
| `stepfun_max_old_cn_peak::step-5` | Step Plan Max (existing customer ¥699) peak | $103.12 | 20.9644B | monthly pool / standard | 0.0049187 | medium | standard | existing, china | — |
| `stepfun_mini_cn_offpeak::step-5` | Step Plan Mini (existing customer ¥49) off-peak | $7.23 | 419.3M | monthly pool / standard | 0.01724 | medium | standard | existing, china | — |
| `stepfun_mini_cn_peak::step-5` | Step Plan Mini (existing customer ¥49) peak | $7.23 | 209.6M | monthly pool / standard | 0.034487 | medium | standard | existing, china | — |
| `stepfun_plus_cn_offpeak::step-5` | Step Plan Plus (¥99) off-peak | $14.6 | 1.6771B | monthly pool / standard | 0.0087082 | high | standard | china | — |
| `stepfun_plus_cn_peak::step-5` | Step Plan Plus (¥99) peak | $14.6 | 838.6M | monthly pool / standard | 0.017415 | high | standard | china | — |
| `stepfun_pro_cn_offpeak::step-5` | Step Plan Pro (¥199) off-peak | $29.36 | 8.3857B | monthly pool / standard | 0.0035008 | medium | standard | china | — |
| `stepfun_pro_cn_peak::step-5` | Step Plan Pro (¥199) peak | $29.36 | 4.1929B | monthly pool / standard | 0.0070015 | medium | standard | china | — |

Confidence distribution across the 74 added rows:

- **high (12 rows)** — the 7 metered APIs (`anthropic_fable52_api`,
  `google_ai_*_api`, `openai_*_api`), `aliyun_token_lite_cn::deepseek-v4.1-flash`
  (#247 loop-closure telemetry), `kimi_allegretto_cn::{kimi-k2.8, kimi-k3.1-pro}`
  (8-day controlled probes), and `stepfun_plus_cn_{offpeak,peak}::step-5` (#276 hourly
  billing ledger).
- **medium (58 rows)** — 19 `aliyun_token_*` official Credit
  conversions, 11 `opendesign_go` official multiplier/catalogue conversions, 7
  `command_code_goat` and 5 `opencode_go` official monthly limits, `kimi_allegretto_cn::kimi-k3.1-pro-highspeed`
  (single controlled probe corroborated by 2 archived samples), `devin_max::gemini-4-carbon`
  (#251 anchor), `devin_pro::gemini-4-neon` (39pp across 2 consecutive checkpoints),
  `google_ai_{pro,ultra_5x,ultra_20x}_us::gemini-4-neon` (all 3 independently measured),
  and 10 `stepfun_*` non-Plus official Credit conversions.
- **low (4 rows)** — 4 derived `devin_max` rows
  (`claude-fable-5.2`, `claude-sonnet-5.5`, `gemini-4-neon`, `gpt-6.1-sol`) computed
  from the $200/week ($800/month) Carbon-anchored pool assuming 1× API list deduction.

## Modified existing rows (19)

| row | changes | classification | eligibility |
| --- | --- | --- | --- |
| `command_code_goat::deepseek-v4.1-flash` | notes/date refresh | standard | — |
| `command_code_goat::glm-5.3` | allowance `64.7M` → `226.4M` | standard | — |
| `command_code_goat::glm-5.3-flash` | notes/date refresh | standard | — |
| `devin_max::claude-opus-5.5` | allowance `6.69B` → `1.909B`; conf `medium` → `low` | standard | — |
| `devin_max::gpt-6-astra` | allowance `1.115B` → `544M`; conf `medium` → `low` | standard | — |
| `devin_pro::swe-2` | plan `Devin Pro (promotion through 10/31)` → `Devin Pro`; promo_until `2026-10-31` → `None`; class `promotion` → `standard`; endsOn `2026-10-31` → `None` | standard | — |
| `google_ai_pro_us::gemini-3.8-flash` | allowance `2.581B` → `3.134B`; workload `lowCache` → `gemini` | standard | — |
| `google_ai_pro_us::gemini-4-argon` | allowance `66M` → `85M`; workload `lowCache` → `gemini` | standard | — |
| `google_ai_ultra_20x_us::gemini-3.8-flash` | allowance `51.62B` → `62.68B`; workload `lowCache` → `gemini` | standard | — |
| `google_ai_ultra_5x_us::gemini-3.8-flash` | allowance `12.905B` → `15.67B`; workload `lowCache` → `gemini` | standard | — |
| `kimi_allegro_cn::kimi-k3` | allowance `5.838B` → `3.795B`; workload `measured` → `standard` | standard | china |
| `kimi_max_cn::kimi-k3` | allowance `2.919B` → `1.898B`; workload `measured` → `standard` | standard | china |
| `kimi_ultra_cn::kimi-k3` | allowance `5.838B` → `3.795B`; workload `measured` → `standard` | standard | china |
| `opencode_go::glm-5.3` | allowance `48.5M` → `646.8M` | standard | — |
| `opencode_go::kimi-k3.1-pro` | allowance `51M` → `204.1M` | standard | — |
| `stepfun_max_cn::step-3.5-flash` | plan `Step Plan Max (¥699)` → `Step Plan Max (¥399)`; fee `$103.12` → `$58.86`; allowance `173.16B` → `86.5801B` | standard | china |
| `stepfun_max_cn::step-3.7-flash` | plan `Step Plan Max (¥699)` → `Step Plan Max (¥399)`; fee `$103.12` → `$58.86`; allowance `85.883B` → `42.9415B` | standard | china |
| `stepfun_mini_cn::step-3.5-flash` | plan `Step Plan Mini (¥49)` → `Step Plan Mini (existing customer ¥49)`; elig `['china']` → `['existing', 'china']` | standard | existing, china |
| `stepfun_mini_cn::step-3.7-flash` | plan `Step Plan Mini (¥49)` → `Step Plan Mini (existing customer ¥49)`; elig `['china']` → `['existing', 'china']` | standard | existing, china |

*(Note: 5 additional existing rows — `claude_pro::claude-fable-5.2` and `stepfun_{plus,pro}_cn::{step-3.5-flash, step-3.7-flash}` — had minor upstream `list_price` or `source` URL refreshes with unchanged fees, allowances, workloads, and offer terms.)*

## Retired rows (9)

| retired row | replacement / status |
| --- | --- |
| `command_code_goat::step-5-preview` | Replaced by `command_code_goat::step-5` (GA, 2026-12-01) |
| `opencode_go::glm-5.2` | Delisted from OpenCode Go catalog |
| `opencode_go::kimi-k2.7-code` | Delisted from OpenCode Go catalog (2026-12-01) |
| `opencode_go::longcat-2.0` | Replaced by `opencode_go::longcat-2.5` (2026-11-23) |
| `opencode_go::step-5-preview` | Replaced by `opencode_go::step-5` (GA, 2026-12-01) |
| `stepfun_max_cn::step-5-preview` | Replaced by `stepfun_max_cn_{offpeak,peak}::step-5` (¥399 standing) and `stepfun_max_old_cn_{offpeak,peak}::step-5` (legacy ¥699) |
| `stepfun_mini_cn::step-5-preview` | Replaced by `stepfun_mini_cn_{offpeak,peak}::step-5` (legacy existing-customer ¥49) |
| `stepfun_plus_cn::step-5-preview` | Replaced by `stepfun_plus_cn_{offpeak,peak}::step-5` |
| `stepfun_pro_cn::step-5-preview` | Replaced by `stepfun_pro_cn_{offpeak,peak}::step-5` |

## Resolution of runtime and review items

1. **`workload: "gemini"` runtime support (`model.js`, `i18n*`):** Resolved and
   shipped — `model.js` (`validatePayload`, `workloadBasis`) and `i18n.js` + all
   11 `i18n/*.js` locale chunks (`basis.gemini`) now support `"gemini"` (**90%
   cache reads / 9.5% fresh input / 0.5% output**) for the 10 Gemini rows
   (`google_ai_*_us` excluding legacy `3.6-flash`, `devin_max::{gemini-4-carbon, gemini-4-neon}`,
   and `devin_pro::gemini-4-neon`).
2. **`OpenDesign` and `Alibaba` provider mapping + `monthly pool` period (`model.js`):**
   Resolved and shipped — `model.js` `normalize()` maps `opendesign_` to
   `'OpenDesign'` (11 rows) and `aliyun_` to `'Alibaba'` (20 `aliyun_token_*_cn`
   rows alongside the 2 existing `aliyun_coding_*` rows), and `allowancePeriod`
   includes `opendesign_` and `aliyun_token_` under `'monthly pool'`.
3. **`devin_pro::swe-2` standing unmetered (`model.js`, `tests/model.test.mjs`):**
   Resolved and shipped — `validatePayload()` accepts `p.promo_until == null || validDate(p.promo_until)`
   for `unmetered: true`, `allowancePeriod` distinguishes `'unmetered'` from
   `'unmetered promotion'`, and `offerTerms['devin_pro::swe-2']` is `standard`
   (`endsOn: null`) while recording the Nov 19 `docs.devin.ai/desktop/models`
   wording conflict in its notes.
4. **Post-11/30 Gemini intro-price carry-overs:** Adopted at the upstream
   sample-period worth as published (`google_ai_pro_us::gemini-4-argon` 85M at
   `$7.05/week` and `devin_max::gemini-4-carbon` 2.424B + 4 derived siblings at
   the `$0.10/$2/$10` list tier), with explicit re-check caveat notes retained
   in `data/meta.json` → `offerTerms` for the next upstream refresh.
5. **StepFun `step-5` scenario visibility:** Adopted as published — the 10
   `stepfun_*_{offpeak,peak}::step-5` rows split into `offpeak` and `peak`
   scenarios with no `midpoint` row, so under default `scenario: "midpoint"` they
   stay hidden unless `offpeak`, `peak`, or `all` is selected (matching GLM
   scenario filtering).
6. **Devin Max rebase & low-confidence derived rows:** Adopted verbatim from
   `e525d84` — `devin_max::{claude-opus-5.5, gpt-6-astra}` updated to the
   `$200/week` (`$800/month`) Carbon-anchored pool (`low` confidence) alongside
   the 4 new derived `devin_max` rows (`claude-fable-5.2`, `claude-sonnet-5.5`,
   `gemini-4-neon`, `gpt-6.1-sol`).
7. **AA Coding Agent v2.1 (`2026-11-21`) vs live `2026-12-04` delta:** Adopted
   upstream `2026-11-21` Coding Agent v2.1 verbatim in `data/meta.json`
   (`codingScoresV21`, `22/97` families, `115/410` rows) and
   `data/board-configurations.json`; `glm-5.3-flash` stays `unmatched`
   (`score: null`) on `aa-coding-2.1` rather than supplementing post-11/21
   configurations outside `data/points.json`.

## Verification of adopted artifacts

- [`data/points.json`](../../data/points.json) and [`data/meta.json`](../../data/meta.json)
  validated with `offerTerms` covering 410/410 rows identically: 74 `added`,
  19 `modified`, 9 `removed`; zero `unreviewed`, zero CJK characters in
  `offerTerms` notes, and every `source` matching
  `^https://github\.com/Fei2411/real-api-pricing/blob/e525d84760f85eb3008184eb251a4663321d9f0a/data/adopted\.csv$`.
- [`data/vendor/real-api-pricing-e525d84/research-files.json`](../../data/vendor/real-api-pricing-e525d84/research-files.json)
  and [`data/vendor/real-api-pricing-e525d84/adopted.en.json`](../../data/vendor/real-api-pricing-e525d84/adopted.en.json)
  vendored from the `e525d847` tree (244 sorted `data/research/*.json` basenames
  under canonical `https://github.com/Fei2411/real-api-pricing`).
- [`data/downloads/`](../../data/downloads/) and [`data/integrity.json`](../../data/integrity.json)
  regenerated and verified via `npm run preflight` and `npm run verify`.
