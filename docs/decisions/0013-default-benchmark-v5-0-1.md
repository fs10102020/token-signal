# ADR-0013 — AA Intelligence v5.0.1 becomes the default benchmark

Date: 2026-11-20
Status: Accepted (default benchmark superseded by [ADR-0014](0014-aa-v5-0-2-and-vals-ai.md); currency policy retained)

## Context

The site's default benchmark was AA Intelligence **v4.3.2** (`defaults.benchmark`
in `model.js`), chosen by [ADR-0011](0011-aa-v5-index-version.md) when v5.0
covered only 39% of the adopted rows. Since then
[ADR-0012](0012-aa-v5-0-1-patch-revision.md) adopted v5.0.1 as a first-class
selectable version and kept v4.3.2 as the default on the same grounds:
v5.0.1 scored 163 of 345 rows (47%) against v4.3.2's 315 (91%).

Both of those records optimised for the wrong quantity. A reader arriving at
the page does not compare this site's coverage between index versions; they
compare plans. Presenting a 2026-10-12 reading of a benchmark that AA has
revised twice since — the second revision re-scored every slot — makes the
ranking older than the prices it divides. The index's currency and the
prices' currency had drifted apart: `data/points.json` is the 2026-11-10
snapshot, while the score column on the default view was measured against a
methodology AA retired on 2026-11-15.

The data needed for the change was already shipped. `data/meta.json` carries
`modelScoresV501` (71 reviewed slots, 29 scored), the `benchmarks` entry for
`aa-intelligence-5.0.1` (290 catalogue configurations, dated 2026-11-15), and
`data/aa-catalogue.json` is the matching extract. v5.0.1 was already first in
the selector's "AA reviewed versions" group. Nothing about the data changed
here; only which version the page opens on.

## Decision

1. **`defaults.benchmark` is `'aa-intelligence-5.0.1'`.** The page, a bare URL,
   a fresh device and the CLI's `--board` default all resolve to the current
   index version. v4.3.2, v4.3, v4.2, v4.1.1 and both Coding versions stay
   selectable and unchanged; no score map was edited or removed.
2. **The coverage cost is accepted, stated, and visible.** Measured through
   `normalize()` + `selectRows()` against the pinned 2026-11-10 snapshot:

   | Benchmark | Rows with a score | Share | Served families | Visible rows |
   | --- | --- | --- | --- | --- |
   | `aa-intelligence-5.0.1` (new default) | **163 of 345** | **47%** | 29 of 82 | 114 of 276 |
   | `aa-intelligence-4.3.2` (previous default) | **315 of 345** | **91%** | 65 of 82 | 248 of 276 |

   The default ranking is therefore materially shorter: **162 rows carry no
   score on the opening view, up from 28** (`chart.unmatchedSummary` reports
   the count, and the Data panel's coverage section reports 29 / 82 model
   families instead of 65 / 82). The unscored rows are not dropped — they stay
   in the ranking, sortable and filterable like any other missing score — but
   they sort last on the default "Best value" ordering and read as dashes.
3. **Why the owner chose the shorter ranking anyway: currency beats coverage.**
   The product claim is "what does a plan cost per unit of current model
   quality", and a superseded index version makes the quality half of that
   ratio stale. A v5.0.1 default answers the question for the third of the
   catalogue AA currently measures; a v4.3.2 default answers it for nearly all
   of the catalogue using numbers AA no longer stands behind. The first is the
   honest presentation and the second is a fuller-looking one. The four
   apex slots that readers actually look for (Claude Fable 5.2 at 65, Claude
   Opus 5.5 at 59, GPT-6.1 Sol at 55, Claude Sonnet 5.5 at 55) only exist on
   v5.0.1 — under v4.3.2 the top of the ranking was Claude Opus 5.5 at 58, a
   score AA has since revised.
4. **The version boundary is unchanged.** A slot AA has not scored on v5.0.1
   is `score: null` + `match: 'unmatched'`; it never borrows a v5.0 or v4.x
   number. Defaulting to a newer version does not relax that rule — it makes
   it more visible, because 42 reviewed slots now surface their gap on the
   page a reader lands on rather than one click away.
5. **What would reverse this.** A default changed back to a better-covered
   version would have to be justified by measurement, not by feel. The trigger
   is a v5.0.1 map that still covers materially less of the plans in scope
   than an older version while the site's own traffic or the owner's review
   says readers are reading the gaps as breakage rather than as AA's
   coverage. Concretely: if AA's current-generation payload stops growing for
   this catalogue and the scored share stays near 47% across the next two
   pricing adoptions, revisit. The mechanical reversal is a one-line change to
   `defaults.benchmark` plus the four assertions listed under Consequences —
   which is exactly why the default is centralised in `model.js` and no
   rendering path names a version.

## Alternatives Considered

- **Keep v4.3.2 as the default.** Rejected: it is the status quo ADR-0011 and
  ADR-0012 chose, and it is what this record supersedes. It buys 152 more
  scored rows at the cost of labelling every plan's value with a retired
  measurement. The value grade on the first screen would then be computed
  against a scale AA republished on 2026-11-15.
- **Default to v5.0.1 only when coverage exceeds some threshold** (e.g. 70%).
  Rejected: a benchmark default that flips when a hidden counter crosses a
  line is a default nobody can reason about, and it couples the ranking's
  meaning to a number the reader cannot see. The coverage gap is documented
  and shown in the Data panel instead.
- **Show v5.0.1 scores alongside the v4.3.2 score in one column**, or fall
  back per row. Rejected for the third time: the invariant is that index
  versions never mix, and AA states they are not comparable. A blended column
  would look like data and be an assertion.
- **Improve coverage first, then switch.** Rejected: it is not something this
  repository can do. Coverage is AA's publication schedule, and the current
  payload lists only its current generation. Waiting leaves the default stale
  by however long AA takes.

## Consequences

- `model.js` `defaults.benchmark` is the single source of truth. Every path
  that reads it follows: `stateFromURL` (an unknown `benchmark` value falls
  back to the default), `normalizeBenchmark`, `benchmarkLabel`, `csvFor`'s
  Benchmark column, the CLI's `--board` default, and the View resets
  (`GROUP_DEFAULTS` and `apply({...defaults})` already destructure from
  `defaults` rather than naming a version).
- Four test literals that encoded the old default were re-derived from the
  payload, not guessed: the `stateFromURL` invalid-benchmark fallback, the
  `benchmarkLabel(defaults, meta)` expectation, the CSV export's active-version
  label and score column, and the CSV provenance test's alias row (the
  alias-matched slots differ between the two maps, so the test now reads the
  v5.0.1 map for its default-state assertions and names v4.3 explicitly for
  the archived one).
- Two fixture-shaped tests that built rows with a hardcoded `v432Score` had to
  carry `v501Score` too, because they construct synthetic points and then call
  `isFrontier`/`selectRows` with `defaults`. These are test fixtures, not data
  claims.
- Browser suites: `check-browser`'s initial-benchmark assertion, its coverage
  expectation (now derived from `defaults.benchmark` instead of a literal, so
  a future default change cannot silently assert the wrong version),
  `check-data-refresh`'s 29/82 coverage line, and `check-downloads`'s two chart
  export filenames. `tests/snapshot.test.mjs` keeps the full v4.3.2 score
  table pinned by naming the benchmark explicitly, and adds the v5.0.1
  reading of the same thirteen slots beside it — including the five that are
  now unscored — so the coverage cost is asserted rather than described.
- The fixture rows `chatgpt_plus::gpt-5.6-sol`, `mimo-v2.6-pro`,
  `gemini-3.6-flash`, `kimi-k2.5`, `glm-5` and `qwen3.6-max-preview` are
  unscored under v5.0.1 (AA's payload lists GPT-5.6's configurations with
  `intelligenceIndex: null`). Tests that need a scored sample must pick one
  that v5.0.1 scores.
- `method.scoresBody` renders the *selected* benchmark's version. The
  methodology dialog now reads "Default: AA Intelligence v5.0.1
  (2026-11-15)", which is true for the default view; the queued wording fix
  (it says "Default" while showing a selected value) is unchanged by this
  record and still wants its own key in twelve dictionaries.
- The screenshot baselines move, because the default ranking's score column,
  the coverage dialog and the methodology line all change. They are re-pinned
  once, after this change and the wave's other edits land — not per change.
