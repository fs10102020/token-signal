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
<saved-leaderboard.html> --version 5.0.2` requires the explicit reviewed
version, verifies it against AA's live methodology page (or
`--methodology <saved-page>` for an offline run), refreshes only previously
reviewed slots, preserves the previous catalogue, and refuses partial pages,
version mismatches or an unverifiable methodology. A successful refresh writes
`data/catalogue-adoption.json` (or `--receipt <path>`) recording the input
hash, methodology source and version, previous catalogue, reviewed/refreshed/
unmatched counts and changed mappings. Keep that receipt out of `data/`
(`--receipt review/aa-<date>/...`): it is an internal record, not adopted data,
and a stray copy fails the integrity gate as an unlisted `data/*.json`. Evidence depth
follows the capture: v5.0.2, v5.0.1, v5.0 and v4.3.2 record the input page's `htmlSha256`
and methodology URL, v4.3 records its `sourceCommit` and research evidence file,
and v4.2 records only the source URL and retrieval time. A v5.0 refresh seeds
its reviewed slots from the v4.3.2 map, a v5.0.1 refresh seeds from the v5.0
map, and a v5.0.2 refresh seeds from the v5.0.1 map; each refreshes only slots
AA actually scored under that version, and writes every other reviewed slot as
`score: null` / `match: 'unmatched'` — a v4.x or earlier v5.x number must never
cross an index-version boundary. Fixture regressions
live in `tests/catalogue.test.mjs` under `tests/fixtures/`.

Two payload facts drive the v5.0.1 / v5.0.2 refresh:

- **Configuration keys.** Records no longer carry a per-configuration `slug`.
  The family slug is `release.slug`, the effort variant is `suffix`, and the
  parser keys a configuration as `<family>--<suffix>`. A reviewed slot resolves
  by exact `slug` first, then by the effort suffix in its own reviewed `name`
  against that family — never by prefix or rename. The exact key is recorded as
  `resolvedSlug`; the reviewed `slug` stays the slot's identity.
- **The payload is current-generation only.** It lists ~293 configurations
  (290 in v5.0.1),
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
- **Upstream board.** `board-aa-intelligence` originally relayed the upstream
  v4.3 board at snapshot 2026-10-01 (59 families) and now relays the upstream
  v5.0.2 board at snapshot 2026-12-02 (`31/97` families, `190/410` rows).
  Meanwhile the reviewed `modelScoresV502` map covers `45/97` active families
  (`234/410` rows, `46` reviewed slots including retired `step-5-preview`)
  because `17` slots omitted from AA's current-generation leaderboard payload
  were resolved via saved AA model pages (`--page-dir`) alongside explicit
  aliases (`hy4-flash`, `gemini-4-argon-contributor`, `muse-spark-1.3-contributor`).
- **Divergence.** Against the reviewed v4.3.2 values, three archived board
  families differed: `gpt-6-sol` (board 47.5276 vs reviewed raw 47.6305),
  `gpt-6-luna` (37.256 vs 38.1245) and `claude-sonnet-5.5` (55.978 vs 56.0001).
  On v5.0.2, every overlapping family between `board-aa-intelligence` and
  `modelScoresV502` matches at raw precision.
- **AA Coding Agent versions.** `scripts/update-pricing.mjs` matches
  `\bv(1\.[45]|2\.1)\b` on `points.boards.aa_coding_agent_index.name`, routing
  v2.1 (`2026-11-21`, `22/97` families, `115/410` rows) to
  `meta.codingScoresV21` while preserving `meta.codingScoresV15` (v1.5, `19/97`
  families, `125/410` rows) and `meta.codingScores` (v1.4, `20/97` families,
  `64/410` rows).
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
  must be one of `4.2`, `4.3`, `4.3.2`, `5.0`, `5.0.1` or `5.0.2`, and must
  equal the version named by AA's
  methodology page; `--allow-older` is the only, explicit exception. The script refuses when the methodology page cannot be
  read or names no version, and records the methodology source and hash in the
  catalogue and adoption receipt. It no longer depends on the leaderboard's
  removed "Updated to Intelligence Index" banner.
- Catalogue refreshes update only previously reviewed slots, by exact match;
  a new release is never fuzzy-matched. On the 2026-12-02 snapshot (`410` rows,
  `97` model families), v5.0.2 is the default benchmark covering `45` of `97`
  active families (`234` of `410` rows, `57.1%`; `46` of `82` reviewed slots
  including retired `step-5-preview`), v5.0.1 covers `28/97` active families
  (`177/410` rows, `43.2%`; `29/71` reviewed slots), v5.0 covers `22/97`
  (`144/410` rows), and v4.3.2 covers `64/97` (`330/410` rows, `80.5%`) while
  staying selectable; explicit gaps live in `meta.aaV502Unmatched`,
  `meta.aaV501Unmatched` and `meta.aaV5Unmatched`.
- The app keeps per-version selectors and score maps separate and renders
  missing scores as unscored (see the matching rule in [`README.md`](../README.md)).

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
pinned commit in `data/meta.json`) with a 30-second timeout (`$PRICING_TIMEOUT_MS`
overrides it), asserts `EXPECTED_ROWS = 448`, then regroups
the rows by board, then by model, into `data/board-configurations.json`
(`{generatedAt, boards}`; `8` boards, `263` board-model entries across `82`
unique models, `448` configurations, ~215 KB). Each entry keeps
the configuration id, variant, harness, reasoning effort, service mode,
score and score interval, estimate/self-report flags and per-task costs.

In the 2026-12-02 adoption (`e525d84`), three upstream boards upgraded:
`board-aa-intelligence` (AA Intelligence Index v5.0.2, `2026-12-02`, `190`
rows), `board-terminal-bench-4-aa` (Terminal-Bench 4.1 (AA), `2026-12-02`,
`209` rows), and `board-aa-coding-agent` (AA Coding Agent Index v2.1,
`2026-11-21`, `115` rows), alongside `board-terminal-bench-4` (v4.0,
`2026-10-06`, `165` rows), `board-code-arena` (`2026-10-19`, `304` rows),
`board-agent-arena` (`2026-10-19`, `259` rows), `board-open-design-arena`
(`2026-10-01`, `92` rows), and `board-deepswe-1-1` (v1.1, `2026-09-22`,
`218` rows).

Regenerate and commit the file when upstream board snapshots move; the app
reads it lazily from `/data/board-configurations.json` (fetched at most
once, `cache:'no-store'`) only when Configurations is All on a board
benchmark — the Best default never fetches it, so first paint is unaffected.
The file ships with the deploy through the existing `!/data` allowlist.

## Vals.ai benchmarks

`python3 scripts/catalogue-vals.py` builds `data/vals-catalogue.json` and
updates `meta.valsScores` (`valsIndexV22`, `valsVibeCodeV111`,
`valsTerminalBench4`), `meta.valsDate`, `meta.valsCatalogueCounts` and the
`meta.benchmarks['vals-*']` entries for three strictly separate Vals.ai scales:

- `vals-index-2.2` (`vals_index` -> `valsIndexV22`, v2.2)
- `vals-vibe-code-1.1.1` (`vibe-code-v1-1-1` -> `valsVibeCodeV111`, v1.1.1)
- `vals-terminal-bench-4` (`terminal-bench-4` -> `valsTerminalBench4`, v4.0)

Workflow and flags:

1. **Choose input mode** (mutually exclusive): `--input-dir <dir>` reads saved
   `<slug>.html` plus `<slug>.json` (or `benchmark_view_*.json`) files for
   offline reproducible runs; `--live` fetches the benchmark HTML and Astro
   `benchmarkViewUrl` JSONs from `https://www.vals.ai` (pass `--save-dir <dir>`
   to archive the raw inputs).
2. **Dry run first.** Omit `--write` (optionally pass `--preview <path>`) to
   verify counts, `VALS_MODEL_MAP` coverage and SHA-256 hashes without touching
   `data/`. Pass `--points data/points.json` so the script checks that every
   `p.model` in `points.json` has an explicit entry in `VALS_MODEL_MAP`.
3. **Write and receipt.** Pass `--write` (or `--out-dir <dir>` for isolated
   tests) and `--receipt review/vals-<date>/vals-adoption.json`:
   ```sh
   python3 scripts/catalogue-vals.py --input-dir <saved-dir> --points data/points.json --write --receipt review/vals-<date>/vals-adoption.json
   ```
   Keep receipts under `review/vals-<date>/`, never inside `data/`, and update
   `data/integrity.json` (`node scripts/write-integrity.mjs`) after writing.

Validation and explicit-mapping rules enforced by `scripts/catalogue-vals.py`:

- **Fail-closed payload gates.** Refuses payloads where `metadata.slug` or
  `metadata.version` disagrees with the requested scale (preventing scale mixing),
  `metadata.updated` is missing/invalid, or `tasks.overall` has fewer than
  `MIN_BENCHMARK_MODELS = 20` valid entries (`accuracy` in `[0, 100]`,
  non-negative `stderr` and `cost_per_test`).
- **Explicit mapping of every adopted model.** `VALS_MODEL_MAP` defines an
  explicit `exact`, `alias` or `unmatched` record with a non-empty provenance
  `note` for every unique `p.model` in `data/points.json` (`97` models).
- **No fuzzy matching or cross-filling.** Never guesses across families,
  dated releases (`step-5` never borrows `stepfun/step-5-preview`;
  `nemotron-3-ultra` never borrows `baseten/nemotron-3.5-super-vl-120b-a12b`),
  variant suffixes (`glm-5.3-flashx`, `minimax-m3.1-flash-preview`), or
  service/speed tiers (`-fast`, `-eco`, `-ultrafast`, `-highspeed`). Verified
  internal Vals.ai storage keys (`google/cobalt-c-high-1p00` -> `gemini-4-neon`,
  `alibaba/qwen3.8-max-internal` -> `qwen3.8-max-0902`) and dated/contributor
  aliases are mapped explicitly, and multi-provider duplicates resolve via
  `PROVIDER_PREFIX_PRIORITY` (first-party before cloud/routers). Vals.ai scores
  are never mixed with AA versions or upstream boards.
