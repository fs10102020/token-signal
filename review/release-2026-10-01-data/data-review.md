# October 1 GitHub data adoption

Pricing source: [FeiZhuLulu/real-api-pricing at 35b06e0](https://github.com/FeiZhuLulu/real-api-pricing/commit/35b06e01ea25dd0ee0d34cf43e4654042c286f84). Source snapshot date: October 1, 2026. The review and AA retrieval occurred October 1 EDT / October 2 UTC.

## Adopted Changes

| Item | Before | Adopted |
| --- | ---: | ---: |
| Total plan/model entries | 267 | 318 |
| Subscription combinations | 248 | 299 |
| Metered API references | 19 | 19 |
| Served model families | 62 | 74 |
| Reviewed current AA matches | 56 | 64 |
| Current AA catalogue variants | 679 | 689 |

The pricing update has **56 additions, five removals and 40 changed existing records**. Among retained records, 27 allowances change, one confidence rating changes, 21 vendor labels change and 21 workload classifications change. These counts overlap. No retained monthly fee changes. Source notes and new evidence-date fields were also reviewed, beyond the importer's short economic diff.

The adopted `data/points.json` is byte-identical to the pinned GitHub `derived/points.json`. Independent CSV validation checked all 318 records, 954 price/allowance fields and 1,590 confidence/workload/date fields. Source rates were reconstructed using unrounded CNY conversion, with the source's intentional international-fee overrides for Kimi and MiMo. The app calculates from the source's published two-decimal USD fee, so minor rate rounding differences remain expected.

All 56 additions have explicitly reviewed offer classification and provenance. The active offer map has no unreviewed rows. Annual discounts, regional prices and unmetered promotions are not inferred to be introductory subscriptions.

## Material Economic Changes

| Record | Previous tokens | Adopted tokens | Basis |
| --- | ---: | ---: | --- |
| ChatGPT Plus / GPT-5.6 Luna | 7.511B | 7.058B | Standard-workload conversion |
| ChatGPT Plus / GPT-6 Sol | 1.048B | 1.100B | Standard-workload conversion |
| ChatGPT Plus / GPT-6 Luna | 9.177B | 9.203B | Standard-workload conversion |
| Google AI Pro / Gemini 3.8 Flash | 2.241B | 2.581B | Additional samples and low-cache conversion |
| Claude Pro / Opus 5 | 1.878B | 2.589B | Community sample and Anthropic conversion |
| Claude Pro / Opus 5.5 | 2.899B | 3.054B | New sample; confidence rises from low to high |
| Claude Max 20x / Opus 5.5 | 30.170B | 31.538B | Additional local sample |
| OpenCode Go / GLM 5.3 Flash | 0.4243B | 1.6973B | Official monthly limit recheck |
| OpenCode Go / DeepSeek V4.1 Flash | 1.5528B | 6.2112B | Official monthly limit recheck |
| Command Code GOAT / DeepSeek V4.1 Flash | 4.1408B | 6.2112B | Permanent official limit |
| Command Code GOAT / MiMo V2.6 Flash | 3.9391B | 2.6261B | Official per-model limit recheck |

Other tier and model rows follow the pinned source's scaling decisions. The machine-readable economic audit retains every changed field and all added/removed records.

Five removed OpenCode entries: GLM 5.1, MiniMax M2.5, Qwen3.7 Max, Qwen3.6 Plus and Omen Alpha. DeepSeek V4 Flash and Vision Exp return following the official catalogue recheck. No removed offer is restored from old metadata.

## New Offers And Caveats

**GPT-6.1 Sol / ChatGPT Plus:** 870M normalized tokens over four weeks. The sample contains 55.53M raw tokens across a displayed 31-percentage-point quota change. Source prices are $0.10 cached / $2 input / $10 output per million tokens. The final segment's worth per quota point is about 30% lower than the first two; the cause is unresolved and is disclosed. No Pro tier is invented.

**Factory/Droid:** 28 combinations. Max Opus 5.5 uses a local sample converted to 5.052B tokens. Pro Opus 5.5 is a separate low-confidence community estimate of 382M tokens. The other 26 Max rows use official multipliers applied to the Opus anchor. The source retains the Anthropic workload for these cross-model estimates; model-specific cache discounts and price structures remain unverified. Five-hour, seven-day and 30-day limits can bind, and unmeasured extra Droid Core capacity is excluded. Allowances share one pool and cannot be added. Factory is the subscription seller; model developers remain separately attributed.

**Google AI Pro / Gemini 3.6 Flash:** 2.489B normalized tokens from a single partial-window community sample. Medium confidence is retained. No Ultra estimate is invented.

**MiniMax M3.1 Flash Preview:** six China M Plan rows. Go is a provisional raw-token anchor at 1.598B tokens over four weeks; Explore and Build are cross-tier estimates. M3.1 public price ratios are unavailable, so no M3 price or benchmark score is substituted. A zero starting hourly counter and exclusive pool consumption were not independently confirmed. Integer quota readings introduce a 1.370B-1.918B sensitivity range before other errors. Go monthly has medium confidence; annual and cross-tier rows have low confidence.

Annual Go/Explore/Build require CNY **490 / 1,190 / 4,690 upfront**. The displayed monthly fee is annual price / 12, with the same estimated periodic allowance rather than a one-time yearly token pool. The Explore screenshot's conflicting struck-through amount is retained as a caveat; the payable annual value is CNY 1,190. Legacy Token Plan rows remain separate from M Plan; migration can remove legacy benefits. [Source research](https://github.com/FeiZhuLulu/real-api-pricing/blob/35b06e01ea25dd0ee0d34cf43e4654042c286f84/data/research/minimax-m31-flash-preview-cn-round1-2026-10-01.json), [official FAQ](https://platform.minimax.cn/docs/m-plan/faq).

**OpenCode and GOAT:** official per-model monthly dollar/credit limits are used within the shared $60/$70 pools. Shorter limits, context bands, cache-write charges and any excluded processing fee can reduce realized capacity. DeepSeek conversions use off-peak prices; peak prices may halve the allowance. [OpenCode limits](https://opencode.ai/docs/go/), [GOAT limits](https://commandcode.ai/docs/plans/goat).

**Regional estimates:** 38 Kimi/MiMo rows pair international names and fees with China-derived allowance estimates, as upstream explicitly directs. Names, badges, details and CSV now retain that distinction. International absolute allowances were not independently measured. Kimi's monthly-pool convention and MiMo's separate Beijing night window remain intact.

## Benchmark Review

[AA's current methodology](https://artificialanalysis.ai/methodology/intelligence-benchmarking) still identifies v4.3.2. The refreshed public catalogue has 689 variants. Existing reviewed matches refresh only by exact slug; seven additional model families were checked against their public model pages:

| Family | Exact configuration | Rounded score |
| --- | --- | ---: |
| [GPT-6.1 Sol](https://artificialanalysis.ai/models/gpt-6-1-sol) | Max | 52 |
| [Gemini 3.6 Flash](https://artificialanalysis.ai/models/gemini-3-6-flash) | High | 34 |
| [Claude Sonnet 5.5](https://artificialanalysis.ai/models/claude-sonnet-5-5) | Adaptive reasoning, Max, default fallback | 56 |
| [Kimi K2.5](https://artificialanalysis.ai/models/kimi-k2-5) | Reasoning | 23* |
| [GLM 5](https://artificialanalysis.ai/models/glm-5) | Reasoning | 28* |
| [Qwen3.6 Max Preview](https://artificialanalysis.ai/models/qwen3-6-max) | Exact public release | 28* |
| [Mistral Medium 3.5](https://artificialanalysis.ai/models/mistral-medium-3-5) | Exact public release | 14 |

*AA marks these three scores as estimates; the explorer retains their asterisks and warnings.* Scores describe the listed AA configuration; subscription effort and harness remain unverified. The metadata retains full raw scores, estimation flags, slugs and caveats. GPT-6 Luna's rounded score changes 37 to 38, Inkling Small changes 28 to 26, and GPT-6 Sol's raw score changes while its rounded score stays 48.

MiniMax M3.1 Flash Preview, DeepSeek V4.1 Flash Fast, Qwen3.8 Omni Flash, GLM 5.3 FlashX and Qwen3.7 Flash remain unscored without exact evidence. Other previously unsupported configurations retain their warnings.

The v4.2/v4.3 model maps, Coding v1.4 map and archive commit remain identical to the prior release. Both archived catalogue files retain their hashes. Coding v1.5 metadata follows the pinned GitHub snapshot and remains dated September 22; current Intelligence scores do not fill missing Coding scores. The complete imported payload retains GitHub's additional board references, although the explorer continues using its established benchmark selectors.

## Application Changes

- Factory seller attribution and source English plan names are now normalized correctly.
- Details identify workload tier, raw totals, evidence dates, derived anchors, annual prepayment and reviewed economic caveats.
- Comparison and CSV retain workload, evidence and billing terms; CSV also names the model developer and pinned pricing source separately.
- Annual metadata and unknown workload tiers are validated; invalid values cannot enter a working snapshot.
- OpenCode/GOAT allowances use a monthly-pool period; four-week estimates and provider monthly pools remain distinct.
- Mistral's newly required logo is bundled from AA's public asset, with source and SHA-256 provenance. Existing artwork remains unchanged.

## Verification And Release

The final source review found no unresolved release-blocking issue. It checked the actual application diff against the task-start copy, pinned CSV economics, all active offer classifications, seven exact AA catalogue mappings, preserved versioned archives, unchanged existing assets, and the upload allowlist. A new regression caught a missing MiMo regional disclosure when the existing eligibility list contained only a night restriction or was empty; the normalization now supplies the disclosure for every source English international-plan name.

The full-suite baseline passed 41 Node tests, four JavaScript syntax checks, whitespace validation, a rebuilt standalone and 108 local browser checks across eight serial suites. The additional viewport-only probes confirmed Close stayed within the viewport, remained stationary after scrolling and was clickable in eight annual-dialog states; a rendered MiMo ranking probe retained the regional disclosure. The separate 24-run chart diagnostic reported no long tasks or pending frames after idle. Host timing is diagnostic, not field performance evidence.

The initial production data release passed 106 browser checks across all eight suites. A final content check found that API price dates used the shared label "Allowance evidence." The final source changes exactly one display literal to "Source evidence"; every other deployment file remains unchanged. A focused regression reproduced the old label and passed with the correction. After rebuilding the standalone, 41 Node tests, four syntax checks, whitespace validation and 51 relevant local browser checks passed again. The final deployment passed 50 corresponding production checks: general 26, polish 15 and data-refresh nine. The data-refresh suite now includes the API-evidence regression as well as all 56 added offer details.

Final production release: `dpl_4fMFyR9zdztDFpzfjF629L6NUY26`, created October 1 at 23:33:33 EDT. The [immutable deployment](https://token-signal-ay7wfvntg-fspersonal.vercel.app) and both production aliases have the same 318-entry bundle and 689-variant AA catalogue. All 30 public files match local SHA-256 on all three hosts (90/90), all 54 private-file probes return 404, all nine security-header checks pass, and all three root responses match `index.html`. The same HTTP verification was repeated after the final runtime suites. GitHub's main branch still matched the adopted revision at the final recheck.

Release receipt and completed local/production results are recorded in `verification.json` and `DEPLOYMENT.md`. Raw evidence is outside the public package at `/var/tmp/token-signal-data-refresh-2026-10-01-xp8n0m/`, including the pinned source files, full economic audit, reviewed mapping list, source hashes, browser results and responsive screenshots.

Coverage uses Chromium and emulated touch/computed text enlargement. Spoken screen-reader output, native browser zoom, other engines, physical devices and field Core Web Vitals remain unverified. Source uncertainty is retained in the application; validation establishes faithful adoption and working behavior, not independent measurement of every upstream quota.
