# Vals.ai benchmark adoption — 2026-12-04

Token Signal adds **Vals.ai** as a new, strictly separate reviewed benchmark
family (`Vals.ai benchmarks` optgroup in the UI and `meta.valsScores` in
`data/meta.json`), extracted reproducibly by
[`../../scripts/catalogue-vals.py`](../../scripts/catalogue-vals.py) against
the `97` model families in `data/points.json` (`2026-12-02` snapshot,
`e525d84`, `410` rows). See
[ADR-0014](../../docs/decisions/0014-aa-v5-0-2-and-vals-ai.md).

## Extraction

- **Command:** `python3 scripts/catalogue-vals.py --input-dir <saved-dir> --points data/points.json --write --receipt review/vals-2026-12-04/vals-adoption.json`
- **Source mode:** `offline` (`generatedAt: 2026-12-05T05:12:35.947049+00:00`, `valsDate: 2026-12-03`, `written: true`)
- **Points coverage gate:** `97` unique `p.model` identifiers audited; `uncoveredPointsModels: []` (`0` uncovered models)
- **Multi-provider duplicates:** `{}` (none present across any of the three boards)

## Coverage

Measured against `97` reviewed model families and through `normalize()` +
`selectRows()` on `data/points.json` (`410` total rows, `321` default-visible
subscription rows):

| Benchmark | ID (`mapKey`) | Updated | Vals models | Matched families | Exact | Alias | Unmatched | Unmapped Vals keys | Scored rows | Default visible |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Vals Index v2.2 | `vals-index-2.2` (`valsIndexV22`) | 2026-12-03 | 45 | **34 / 97** | 31 | 3 | 63 | 12 | **194 / 410** (47.3%) | **139 / 321** (4 frontier) |
| Vibe Code Bench v1.1.1 | `vals-vibe-code-1.1.1` (`valsVibeCodeV111`) | 2026-12-03 | 53 | **40 / 97** | 36 | 4 | 57 | 15 | **213 / 410** (52.0%) | **155 / 321** (3 frontier) |
| Terminal-Bench 4.0 (Vals.ai) | `vals-terminal-bench-4` (`valsTerminalBench4`) | 2026-12-02 | 72 | **54 / 97** | 48 | 6 | 43 | 21 | **292 / 410** (71.2%) | **222 / 321** (3 frontier) |

`vals-vibe-code-1.1.1` records `harness: "OpenHands"` and
`vals-terminal-bench-4` records `harness: "Mini-SWE-agent"` in
`data/vals-catalogue.json`; `vals-terminal-bench-4` remains strictly separate
from upstream `board-terminal-bench-4` (`25/97` families, `165/410` rows) and
`board-terminal-bench-4-aa` (`35/97` families, `209/410` rows).

## Exact vs alias mapping summary

Every `p.model` in `data/points.json` has an explicit record in
`VALS_MODEL_MAP` inside `scripts/catalogue-vals.py`:

- **Exact matches (`exact`):**
  - `31` on `vals-index-2.2`, `36` on `vals-vibe-code-1.1.1`, `48` on
    `vals-terminal-bench-4`.
  - Includes two verified internal Vals.ai storage keys confirmed on Vals.ai's
    published model pages: `gemini-4-neon` → `google/cobalt-c-high-1p00`
    (`/models/google_gemini-4-neon`, Index `69.23`, Vibe Code `80.23`, TB 4.0
    `61.62`) and `qwen3.8-max-0902` → `alibaba/qwen3.8-max-internal`
    (`/models/alibaba_qwen3.8-max-0902`, Index `57.47`, Vibe Code `64.23`,
    TB 4.0 `38.89`).
- **Inferred aliases (`alias`, marked with `≈` in the UI):**

  | Token Signal model | Vals.ai key | Vals Index v2.2 | Vibe Code v1.1.1 | Terminal-Bench 4.0 | Basis |
  | --- | --- | ---: | ---: | ---: | --- |
  | `deepseek-v4-pro` | `deepseek/deepseek-v4-pro-0813` | 50.81 | 64.56 | 14.14 | Tracks 0813 release, not 2026-04-23 `deepseek-v4-pro` |
  | `deepseek-v4.1-flash` | `deepseek/deepseek-v4.1-flash-1017` | 59.66 | 74.64 | 31.82 | Tracks 1017 release, not 2026-09-10 `deepseek-v4.1-flash` |
  | `deepseek-v4-flash` | `deepseek/deepseek-v4-flash-0731` | — | — | 18.69 | Undated Token Signal slot tracks dated 0731 release |
  | `gemini-4-argon-contributor` | `google/gemini-4-argon` | 67.37 | 75.36 | 57.58 | Contributor data-sharing tier mapped to base model |
  | `muse-spark-1.3-contributor` | `meta/muse_spark_1_3` | — | 61.20 | 10.61 | Contributor tier mapped to base `xhigh` entry |
  | `muse-spark-1.2-contributor` | `meta/muse_spark_1_2` | — | — | 6.06 | Contributor tier mapped to base entry |

- **Strict non-substitution (`unmatched`):**
  - Speed and service tiers (`deepseek-v4-flash-fast`,
    `deepseek-v4.1-flash-{eco,fast,ultrafast}`, `kimi-k3.1-pro-highspeed`,
    `kimi-k2.7-code-highspeed`, `mimo-v2.6-pro-ultraspeed`, `glm-5.2-fast`)
    never borrow standard-tier scores.
  - Distinct releases and preview variants (`step-5` vs `stepfun/step-5-preview`,
    `glm-5.3-flashx` vs `zai/glm-5.3-flash`, `minimax-m3.1-flash-preview` vs
    `minimax/MiniMax-M3.1-flash`, `nemotron-3-ultra` vs
    `baseten/nemotron-3.5-super-vl-120b-a12b`) stay `unmatched`.
  - Models mapped in `VALS_MODEL_MAP` that are absent from a given board
    (`claude-opus-5`, `claude-sonnet-5`, `claude-fable-5`, `claude-fable-5.1`,
    `gpt-5.6-*`, `gpt-6-sol`, `grok-4.5`, `grok-4.6`, `gemini-3.7-flash`, etc.
    when omitted on a specific board) stay explicit `unmatched` gaps with no
    cross-board fill.

## SHA-256 provenance

### Inputs

| Benchmark | Source JSON URL | JSON SHA-256 | HTML SHA-256 |
| --- | --- | --- | --- |
| `vals-index-2.2` | `https://www.vals.ai/_astro/benchmark_view_vals_index.Bo1oWo-S.json` | `6fb88d302db7f2200107b24848d8f05160fe3c8cff7b95da15b4493efd1eea19` | `6addec40f22ab7df1cbd3db9def03de523b67ec10ae5acd5b6e17b21a7f25727` |
| `vals-vibe-code-1.1.1` | `https://www.vals.ai/_astro/benchmark_view_vibe_code_bench_v1_1_1.ODUv6UD-.json` | `96eba5c86eb7c5804b038ac9c0f7ad5102399524035dea090e6589438572e85f` | `ea5a05d040f6b24867b5647aa4f2b9eca957cc845adc0c14cb5a6bbfa802a12e` |
| `vals-terminal-bench-4` | `https://www.vals.ai/_astro/benchmark_view_terminal_bench_4.CbWDZHg_.json` | `4559d3e7959fdbc068e96691dd005d93bfa5439490eec24a98feb35efd2b8929` | `eb9fd29e695ce937af670f203198398e9b982e3608930bcca47a3ee2f70d1b25` |

### Outputs & artefacts

- [`../../data/vals-catalogue.json`](../../data/vals-catalogue.json) — `sha256: 10d148d5d7e1a5967661542e2ec54a50024b11c110aa423ec62f5248baefb47d`
- [`../../data/meta.json`](../../data/meta.json) — `sha256: 9413be5c3b62e3b3578a291b6ba0376da70181f376edde1bc0cf144ca889ab24` (matches [`../../data/integrity.json`](../../data/integrity.json))
- [`vals-adoption.json`](vals-adoption.json) — full per-model mapping, CI bounds (`scoreLow`/`scoreHigh`), `costPerTest`, and unmapped Vals key receipt.
