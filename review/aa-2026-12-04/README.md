# AA v5.0.2 refresh — 2026-12-04

Artificial Analysis moved its Intelligence Index from v5.0.1 to **v5.0.2**
(incorporating Terminal-Bench 4.1 and regraded FrontierCode-AA 2.0). This record
covers the refresh that extracted v5.0.2 alongside the `2026-12-02` pricing
snapshot (`e525d84`) and promoted `defaults.benchmark` to
`'aa-intelligence-5.0.2'` ([ADR-0014](../../docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)).

## Inputs

| Input | Value |
| --- | --- |
| Leaderboard page | `https://artificialanalysis.ai/leaderboards/models`, saved `leaderboards-models.html` (`sourceKind: "saved"`) |
| Leaderboard `inputSha256` | `ed9d292458a77f933816c50d6a649c02f32a5b256a18bad4b8021f5dab26da75` |
| Methodology page | `https://artificialanalysis.ai/methodology/intelligence-benchmarking` → names `5.0.2` (`sha256: e8c362f507b8b9ed7133802033ee01a86b9c941ee6ffda4fa9116b02161aa9a9`) |
| Model pages (`--page-dir`) | `44` requested, `44` resolved, `0` not saved, `0` failures |
| Feature extraction | `python3 scripts/catalogue-aa.py leaderboards-models.html --version 5.0.2 --methodology methodology-intelligence-benchmarking.html --page-dir <saved-pages> --receipt review/aa-2026-12-04/catalogue-adoption-5.0.2.json` |

## Result

- **293 configurations** catalogued across **210 releases** (`127` scored
  variants; previous v5.0.1 extract: `290` configurations across `202` releases,
  `113` scored variants).
- **46 of 82 reviewed slots** refreshed (`29` from the leaderboard payload,
  `17` from saved model pages), **36** recorded as explicit `unmatched` gaps
  (`meta.aaV502Unmatched`). Across the `46` scored slots (`43` `variant`, `3`
  `alias`), `step-5-preview` (`29`, resolved from its own model page) was
  retired from `data/points.json`, leaving **45 of 97** active model families
  scored in `points.json`.
- **11 new reviewed slots** added vs v5.0.1 for the 2026-12-02 pricing
  snapshot: `gpt-6.2-astra` (62), `gemini-4-neon` (62), `gemini-4-carbon` (60),
  `gpt-6.2-sol` (57), `gemini-4-hydrogen` (54), `qwen4-max` (43), `step-5` (40),
  `muse-ember` (36), `hy4` (35), `ling-3.1-flash-1019` (30), and hand-reviewed
  alias `hy4-flash` (`24`, `match: 'alias'`).
- **6 v5.0.1 gaps filled** via saved model pages: `claude-opus-5` (44),
  `gpt-6-sol` (44), `muse-spark-1.3` (37), `muse-spark-1.3-contributor` (`37`,
  `match: 'alias'`), `gpt-5.6-terra` (32), and `gpt-5.6-luna` (24).
- **6 rounded score moves** on shared slots: `deepseek-v4.1-flash` 33 → 32
  (`32.5896 → 32.4042`), `inkling` 12 → 13 (`12.4782 → 12.5287`),
  `claude-haiku-5.5` 36 → 37 (`36.4845 → 36.5350`), `gemini-4-argon` 50 → 51
  (`50.4122 → 50.5132`), `gemini-4-argon-contributor` 50 → 51 (`50.4122 → 50.5132`),
  and `kimi-k3.1-pro` 46 → 47 (`46.4526 → 46.5536`).
- **7 `resolvedSlug` updates** reflecting payload key normalization while
  preserving each slot's stable `slug`: `gemini-3.8-flash`, `qwen3.8-27b`,
  `glm-5.3`, `glm-5.3-flash`, `gpt-6-astra`, `step-5-preview`, and
  `gpt-6.1-sol`.
- **Upstream board comparison:** `board-aa-intelligence` (`2026-12-02`) covers
  `31/97` families (`190/410` rows); every overlapping family matches
  `modelScoresV502` at raw precision, while `modelScoresV502` gains `14`
  additional active families (`12` from saved model pages plus `hy4-flash` and
  `gemini-4-argon-contributor`).

## Coverage after the refresh

Measured through `normalize()` + `selectRows()` on the `2026-12-02` pricing
snapshot (`410` total rows, `97` model families, `321` default-visible
subscription rows):

| Selector | Rows | Share | Families | Default visible |
| --- | --- | --- | --- | --- |
| `AA Intelligence v5.0.2` (default) | **234 / 410** | **57.1%** | **45 / 97** | **165 / 321** (156 unscored) |
| `AA Intelligence v5.0.1` | 177 / 410 | 43.2% | 28 / 97 | 126 / 321 (195 unscored) |
| `AA Intelligence v5.0` | 144 / 410 | 35.1% | 22 / 97 | 109 / 321 (212 unscored) |
| `AA Intelligence v4.3.2` | 330 / 410 | 80.5% | 64 / 97 | 259 / 321 (62 unscored) |
| `AA Intelligence v4.3` | 268 / 410 | 65.4% | 51 / 97 | 210 / 321 (111 unscored) |
| `AA Intelligence v4.2` | 239 / 410 | 58.3% | 47 / 97 | 185 / 321 (136 unscored) |
| `AA Intelligence v4.1.1` | 123 / 410 | 30.0% | 21 / 97 | 81 / 321 (240 unscored) |
| `AA Coding Agent v2.1` | 115 / 410 | 28.0% | 22 / 97 | 86 / 321 (235 unscored) |

Under [ADR-0013](../../docs/decisions/0013-default-benchmark-v5-0-1.md)'s
currency-beats-coverage policy, v5.0.2 becomes the default benchmark
([ADR-0014](../../docs/decisions/0014-aa-v5-0-2-and-vals-ai.md)), raising both
recency and default coverage (+13.9 pp over v5.0.1 on the 410-row dataset).

## Artefacts

- [`catalogue-adoption-5.0.2.json`](catalogue-adoption-5.0.2.json) — parser
  receipt (`generatedAt: 2026-12-05T05:12:21.509175+00:00`, `293` variants,
  `46/82` refreshed, `36` unmatched; records intermediate post-AA `meta.json`
  sha256 `9e1dad5971f4e33a5389fa4ab764909661366fba6dbd81e088a160f8d4f9bea2`
  before the subsequent Vals.ai and review-fix writes updated `meta.json` to
  `9413be5c3b62e3b3578a291b6ba0376da70181f376edde1bc0cf144ca889ab24`).
- [`../../data/aa-catalogue.json`](../../data/aa-catalogue.json) — the v5.0.2
  extract (`sha256: 839c4a0cb619e91643795134e6402b2d0625180c7f0153974b64fc4b4ac57a45`).
- [`../../data/aa-catalogue-v5.0.1.json`](../../data/aa-catalogue-v5.0.1.json) —
  archived previous v5.0.1 extract (`sha256: 8cfacf37df0a038412adcd3c73faa505bc47ea00d46d0c3b9c181eb0c7416319`).
