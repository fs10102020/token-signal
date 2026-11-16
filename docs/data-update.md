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
   release through `npm run release -- --execute`.

Catalogue refreshes follow the same rule: `python3 scripts/catalogue-aa.py
<saved-leaderboard.html> --version 5.0.1` requires the explicit reviewed
version, verifies it against AA's live methodology page (or
`--methodology <saved-page>` for an offline run), refreshes only previously
reviewed slots, preserves the previous catalogue, and refuses partial pages,
version mismatches or an unverifiable methodology. A successful refresh writes
`data/catalogue-adoption.json` (or `--receipt <path>`) recording the input
hash, methodology source and version, previous catalogue, reviewed/refreshed/
unmatched counts and changed mappings. Keep that receipt out of `data/`
(`--receipt review/aa-<date>/...`): it is an internal record, not adopted data,
and a stray copy fails the integrity gate as an unlisted `data/*.json`. Evidence depth
follows the capture: v5.0.1, v5.0 and v4.3.2 record the input page's `htmlSha256`
and methodology URL, v4.3 records its `sourceCommit` and research evidence file,
and v4.2 records only the source URL and retrieval time. A v5.0 refresh seeds
its reviewed slots from the v4.3.2 map, and a v5.0.1 refresh seeds from the v5.0
map; both refresh only slots AA actually scored under that version, and write
every other reviewed slot as `score: null` / `match: 'unmatched'` — a v4.x or
v5.0 number must never cross an index-version boundary. Fixture regressions
live in `tests/catalogue.test.mjs` under `tests/fixtures/`.

Two payload facts drive the v5.0.1 refresh:

- **Configuration keys.** Records no longer carry a per-configuration `slug`.
  The family slug is `release.slug`, the effort variant is `suffix`, and the
  parser keys a configuration as `<family>--<suffix>`. A reviewed slot resolves
  by exact `slug` first, then by the effort suffix in its own reviewed `name`
  against that family — never by prefix or rename. The exact key is recorded as
  `resolvedSlug`; the reviewed `slug` stays the slot's identity.
- **The payload is current-generation only.** It lists ~290 configurations,
  while superseded models' own pages still publish scores. Pass
  `--page-dir <dir>` (saved `<slug>.html` files, optional `index.json` mapping a
  reviewed slug to its `effectiveSlug` after an AA redirect) or `--model-pages`
  (live fetch) so a refresh can tell "not scored" from "no longer listed".
  Without either flag an absent slug is recorded as a gap.

`--allow-older` re-extracts a supported version older than the one AA currently
names — saved pages only, one-directional, and recorded as `methodologyOverride`
in the receipt. It exists so an archived extract can still be reproduced after
AA ships a patch revision; it is never a way to guess a newer version.

Live upstream Refresh in the browser is separate from this pipeline: it
validates a fetched snapshot against the loaded shape before replacing memory,
never touches the bundled manifest, and rejects malformed payloads.

## Benchmark channels and version breaks

AA Intelligence scores arrive through more than one channel, and index
versions are not interchangeable. Keep both facts in mind when a refresh
touches scores.

- **Reviewed archive.** The `aa-intelligence-4.3` selector serves the
  reviewed v4.3 score map (`modelScoresV43`): 52 scored families — 51
  reviewed 2026-09-22 against upstream `766806b`, plus `grok-4.7` reviewed
  2026-09-24 against `07b7a3a`.
- **Two archive pins.** `meta.archiveCommit` (`a7e22b9`) is the fallback blob
  revision for archived coding rows that carry no per-mapping source;
  `meta.benchmarks['aa-coding-1.4'].sourceCommit` (`202b04a`) records when
  that mapping was reviewed. They are different pins, not drift — never align
  one to the other.
- **Upstream board.** `board-aa-intelligence` ("AA Intelligence Index v4.3
  (upstream)") relays the upstream board extract at snapshot 2026-10-01 and
  covers 59 families — twelve of them are not in the reviewed archive, and
  five reviewed archive entries (contributor/fast variants) are not on the
  board.
- **Divergence.** Against the reviewed v4.3.2 values, three board families
  differ: `gpt-6-sol` (board 47.5276 vs reviewed raw 47.6305), `gpt-6-luna`
  (37.256 vs 38.1245) and `claude-sonnet-5.5` (55.978 vs 56.0001). Every
  other overlapping family matches at raw precision.
- **Rule.** Channels are never mixed. A family missing from a channel stays
  unscored there; board values are never back-filled into reviewed maps and
  never replace a reviewed mapping. To score a family on another channel,
  add an explicit reviewed mapping with its exact slug and provenance.

### v4.2 → v4.3 is a scale break

AA rescaled the index between v4.2 and v4.3: across the 47 families common
to both maps the score drops by about six points on average (`gpt-5.6-sol`
51 → 47, `gpt-5.5` 46 → 38, `claude-sonnet-5` 45 → 38). Values from
different index versions are therefore not comparable and are never filled
from one another. Guards in place:

- `scripts/catalogue-aa.py` refuses to mix scales: `--version` is required,
  must be one of 4.2, 4.3, 4.3.2, 5.0 or 5.0.1, and must equal the version named by AA's
  methodology page; `--allow-older` is the only, explicit exception. The script refuses when the methodology page cannot be
  read or names no version, and records the methodology source and hash in the
  catalogue and adoption receipt. It no longer depends on the leaderboard's
  removed "Updated to Intelligence Index" banner.
- Catalogue refreshes update only previously reviewed slots, by exact match;
  a new release is never fuzzy-matched. v5.0.1 covers 29 of 82 reviewed model
  families (163 of 345 rows) and v5.0 covers 23, so most reviewed slots are
  recorded as explicit gaps (`meta.aaV501Unmatched`, `meta.aaV5Unmatched`);
  v4.3.2 remains the default benchmark at 65 families / 315 rows.
- The app keeps per-version selectors and score maps separate and renders
  missing scores as unscored (see the matching rule in `README.md`).

### Transition-report blindness (known limitation)

The `benchmarkTransitions` section of the `npm run data:diff` report compares
each mapping on `{score, variant, match, date}` only. A revision that changes
just the agent harness, reasoning effort, estimated flag or source URL of a
mapping produces an empty `changed` list. Never read an empty transition
report as "mappings unchanged": inspect those attributes at the source when
reviewing a candidate commit.

## Board configurations

`node scripts/build-board-configs.mjs` regenerates the per-configuration
table behind the All-configurations view. It fetches
`derived/benchmark-configurations.json` from the canonical
`Fei2411/real-api-pricing` repository at `$PRICING_COMMIT` (default: the
pinned commit in the script) with a 30-second timeout (`$PRICING_TIMEOUT_MS`
overrides it), then regroups
the rows by board, then by model, into `data/board-configurations.json`
(`{generatedAt, boards}`; 8 boards, ~292 models, ~245 KB). Each entry keeps
the configuration id, variant, harness, reasoning effort, service mode,
score and score interval, estimate/self-report flags and per-task costs.

Regenerate and commit the file when upstream board snapshots move; the app
reads it lazily from `/data/board-configurations.json` (fetched at most
once, `cache:'no-store'`) only when Configurations is All on a board
benchmark — the Best default never fetches it, so first paint is unaffected.
The file ships with the deploy through the existing `!/data` allowlist.
