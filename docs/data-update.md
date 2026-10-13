# Data adoption runbook

Bundled pricing, benchmark scores and offer terms change only through a
reviewed adoption. Upstream movement alone is never a reason to adopt.

1. **Dry-run the diff.** `npm run data:diff` (optionally
   `--commit <40-hex>`) prints a JSON report:
   `added`, `removed`, `economics` (fees, allowances, token rates, unmetered
   state), `provenance` (vendor, plan, confidence, promo dates),
   `offerTerms` (new offers and newly unreviewed terms),
   `benchmarkTransitions` (changed/added/removed mappings across every
   preserved intelligence and coding family) and `unmatched`.
2. **Review.** For new or changed mappings and offers, add the reviewed
   evidence to `data/meta.json` first: `offerTerms` classification and
   eligibility, `categoricalColors` for new companies/plans, and exact AA
   slug mappings for new models. Unreviewed offers block adoption.
3. **Pick the revision.** Adopt exactly one 40-character commit SHA from the
   report. `main` is valid only for a dry run.
4. **Adopt.** `npm run data:adopt -- --commit <40-hex> --write`. The write
   path validates the payload and metadata, archives the previous pair to
   `data/snapshots/<date>-<sha7>/` (six retained, older ones moved to
   `review/archive/snapshots/`), records `previousPricing`, swaps both files
   atomically and rewrites `data/integrity.json`.
5. **Verify.** `npm run preflight` (checks the integrity manifest),
   `python3 scripts/build-standalone.py`, `npm run verify`, then commit and
   release through `npm run release --execute`.

Catalogue refreshes follow the same rule: `python3 scripts/catalogue-aa.py
<saved-leaderboard.html> --version 4.2|4.3|4.3.2` refreshes only previously
reviewed slugs, preserves the previous catalogue, and refuses partial pages or
unverifiable index versions. Fixture regressions live in
`tests/catalogue.test.mjs` under `tests/fixtures/`.

Live upstream Refresh in the browser is separate from this pipeline: it
validates a fetched snapshot against the loaded shape before replacing memory,
never touches the bundled manifest, and rejects malformed payloads.

## Board configurations

`node scripts/build-board-configs.mjs` regenerates the per-configuration
table behind the All-configurations view. It fetches
`derived/benchmark-configurations.json` from the real-api-pricing repository
at `$PRICING_COMMIT` (default: the pinned commit in the script) and regroups
the rows by board, then by model, into `data/board-configurations.json`
(`{generatedAt, boards}`; 8 boards, ~292 models, ~177 KB). Each entry keeps
the configuration id, variant, harness, reasoning effort, service mode,
score and score interval, estimate/self-report flags and per-task costs.

Regenerate and commit the file when upstream board snapshots move; the app
reads it lazily from `/data/board-configurations.json` (fetched at most
once, `cache:'no-store'`) only when Configurations is All on a board
benchmark — the Best default never fetches it, so first paint is unaffected.
The file ships with the deploy through the existing `!/data` allowlist.
