# Targeted remote verification — 2026-10-28 pricing + AA v5.0 wave

The staged release ran with `--no-suites` (Vercel's managed-challenge budget), so
production browser coverage ran separately against the promoted deployment
`dpl_2fbS4bf4Sd7cCR6D4JbbKGnXQ4az`, paced >= 8 s between suites.

| Suite | Alias | Checks | Failed | Log |
| --- | --- | ---: | ---: | --- |
| `check-compact` | primary `token-signal.vercel.app` | 14 | 0 | `check-compact-primary.log` |
| `check-polish` | primary `token-signal.vercel.app` | 20 | 0 | `check-polish-primary.log` |
| `check-browser` | secondary `token-signal-fspersonal.vercel.app` | 35 | 0 | `check-browser-secondary.log` |
| `check-compact` | secondary `token-signal-fspersonal.vercel.app` | 14 | 0 | `check-compact-secondary.log` |

Total: **83 checks, 0 failed, 0 errors**. Each suite's own `results.json`
(under `qa-*/`) is committed beside its log; `*.log` is gitignored, so the logs
were force-added deliberately as receipt evidence.

## Live proof for this wave (the reason it shipped)

Fetched from the primary alias after promotion:

- `/data/meta.json` → `200`, `commit = 63e8bee05d1a944c722e6c90935b840fc2c2e882`,
  `pricingDate = 2026-10-27`, `pricingPoints = 337`.
- `modelScoresV5` present with **67 reviewed slots, 23 scored**; the
  `aa-intelligence-5.0` benchmark block is in `meta.benchmarks`, and the default
  benchmark remains `aa-intelligence-4.3.2`.
- The reviewed offer-term correction is live: the `opencode_go::step-5-preview`
  note reads "shared **$60** monthly pool".
- `/data/aa-catalogue.json` → `200` (104,332 bytes, the v5.0 extract) and
  `/data/aa-catalogue-v4.3.2.json` → `200` (270,357 bytes, the preserved
  697-model extract).

## Wave facts

- Local gate: **270 checks across 24 suites, 0 failed** (`qa/2026-10-28T09-24-09-792Z`,
  run inside the release), 62 deploy files, 61 public.
- Candidate and production parity: **61/61 files** on the immutable URL and both
  aliases; 0 exclusion leaks; integrity verified.
- Promoted over `dpl_J2CRFgfLMaDB6AsbZzfQ5KCNNa2R` (2026-10-24 audit wave).
