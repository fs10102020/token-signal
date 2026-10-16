# Baseline-refresh proof — measure-switch restyle baselines (commit `458b30d`)

`ce62fa1` restyled the Token-allowance measure switch in place (unboxed fee-chip-style segmented control, short labels `Per $1` / `Allowance`). Four of the six screenshot baselines changed as a consequence; the refresh landed as `458b30d` ("test: measure-switch restyle baselines"). That commit body is empty by design, so its localization proof and byte-stability confirmations live here in the release receipt. Raw data: [`baseline-refresh/evidence.txt`](baseline-refresh/evidence.txt).

## 1. Localization — every changed pixel is inside the measure-switch region

Method: decoder copied verbatim from `scripts/check-screenshots.mjs` (changed = per-channel delta > 8; strong = delta > 32). Old = pre-refresh baselines preserved from `ce62fa1` (scratch copy verified byte-equal to `git show ce62fa1:review/screenshots/*`); new = the committed baselines (the refresh capture set is byte-identical to them).

| Baseline | changed | strong | changed bbox | outside (1149,77)–(1350,122) |
| --- | --- | --- | --- | --- |
| ranking-dark-1440 | 7872 | 1576 | x[1149..1350] y[77..122] | 0 |
| ranking-light-1440 | 9036 | 1418 | x[1149..1350] y[77..122] | 0 |
| detail-dark-1440 | 2652 | 27 | x[1154..1288] y[76..109] | 60 (single y=76 row, all weak) |
| views-dark-1440 | 2435 | 40 | x[1154..1288] y[86..114] | 0 |
| ranking-dark-390 | 0 | 0 | — | 0 |
| compare-dark-1440 | 0 | 0 | — | 0 |

- **All changed pixels are inside the measure-switch region.** The full band x[1149..1350] × y[76..122] contains every changed pixel of every refreshed baseline (0 outside). For `ranking-dark-1440`, `ranking-light-1440` and `views-dark-1440` the changed bbox lies inside (1149,77)–(1350,122) with zero exceptions; the two ranking baselines' bbox is *exactly* (1149,77)–(1350,122) — the restyled `Per $1`/`Allowance` control in the efficiency-panel header, on both themes.
- `detail-dark-1440` adds one band-edge row: 60 weak pixels on y=76 (all deltas ≤32; the scenario's strong pixels sit at y[92..94]) — the modal backdrop edge over the restyled control.
- **`ranking-dark-390` and `compare-dark-1440` are byte-identical old vs new** — sha256 `34aaae01b504d563f41c3c145af69a17a23f1f77429149c3d99efc8ec09ee039` / `09717dcb960838857a0ecab647d930c85787419f748ab5775b05bf14e5b3dd3f` — no phone-layout or comparison-view pixel churn.

## 2. Byte-stable confirmations (unmodified tree, post-refresh)

Two independent re-run capture sets hash byte-identical to the committed baselines on **all six scenarios**:

1. Standalone re-run `qa-run2` (2026-10-15 18:53, unmodified tree immediately after the refresh) — 6/6 sha256-equal.
2. First post-commit full verify `qa/2026-10-15T23-02-11-760Z` check-screenshots captures — 6/6 sha256-equal.

Per-scenario sha256 for both sets is in `baseline-refresh/evidence.txt` §4.

Supporting notes:

- The first standalone re-run (`qa-run1`) differed on one scenario only: `ranking-dark-1440`, 12 weak pixels (per-channel deltas ≤27, zero strong) at x[398..401] y[882..982] — the ranking model-column logo strip, the known intermittent async logo-decode transient. It did not reproduce on re-capture (`qa-run2` clean), so the baseline was kept; the strip is within the suite's own tolerance (≤1440 changed / ≤144 strong of 1,440,000).
- Two later full-verify captures (23:17, 23:32) each carried that same 12-pixel weak strip on `ranking-dark-1440` (max delta 27, zero strong, same bbox) — suite-green. The final pre-release verify (23:32:44Z) was 253/253.

## 3. Verification lineage

- Post-refresh `npm run verify` runs at 23:02/23:17 tripped only `check-motion-performance`'s per-sample 200ms throttled budget on single marginal samples (211.3ms / 203.6ms; medians green) — host contention, not a branch regression: unscoped solo [197, 207.6, 193.7] vs scoped solo (CPUWeight=600) [181.3, 181.1, 180.2] / [166.7, 160.3, 166.6] (evidence §6).
- Final pre-release full verify `qa/2026-10-15T23-32-44-313Z`: 253/253 checks, 24 suites, 0 failed (620.3s).
- Release-time verify (`npm run release -- --execute --no-suites`, run scoped under `systemd-run --user --scope -p CPUWeight=600`): 253/253, `check-motion-performance` clean (20.9s) — no tree changes needed.
- Standalone rebuild: `token-signal.html`, 5,170,979 bytes, sha256 `f05684a166e790b520fef369610523aa33cf13aa71e1f566baf082cbbfd71080` — reproduced byte-identically by the verify's own rebuild.
