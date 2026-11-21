# ADR-0011 — AA Intelligence Index v5.0 is selectable, not the default

Date: 2026-10-28
Status: accepted; clause 2 (v4.3.2 stays the default) superseded by
[ADR-0013](0013-default-benchmark-v5-0-1.md)

## Context

Artificial Analysis published Intelligence Index **v5.0** on 2026-10-27. It is a
new index composed of nine evaluations (AA-Briefcase v1.1, AutomationBench-AA,
Terminal-Bench 4.0, FrontierCode 2.0, AA-Omniscience v1.1, GDP.pdf, HLE-Diamond,
CritPt v2 (Hard Subset), Terminal-Bench-Science 0.1). Because the evaluation set
changed, the numbers are **not comparable** with v4.x: on matched models the new
scale moved both ways (GPT-6 Astra 53 → 57, GLM-5.3 45 → 32, Claude Sonnet 5.5
56 → 54).

At the moment of adoption AA had re-scored 76 of its 715 listed models. Of the 67
reviewed slots this site tracks (65 reviewed models plus two plan-specific
aliases), 23 carry a v5 score; those 23 cover 131 of the 337 adopted plan rows
(39%). The v4.3.2 map covers 311 rows (92%).

## Decision

1. v5.0 ships as a first-class reviewed benchmark (`aa-intelligence-5.0`) in the
   benchmark selector, first in the "AA reviewed versions" group.
2. **v4.3.2 stays the default** (`defaults.benchmark`). Switching the default
   would drop scored coverage from 311 to 131 rows and make most of the ranking
   unscored — a worse comparison, not a fresher one. This is revisited when AA's
   migration fills the plans in scope. *(Superseded 2026-11-20 by
   [ADR-0013](0013-default-benchmark-v5-0-1.md): v5.0.1 is the default, because
   the currency of the index outweighs the coverage cost. The reasoning below is
   kept as the record of what was decided at the time.)*
3. A v5.0 refresh **never carries a v4.x score across index versions**. A
   reviewed slot that AA has not scored is recorded with `score: null` and
   `match: 'unmatched'`, together with the note explaining the gap, so
   `meta.modelScoresV5` documents both what was checked and what is missing.
   `validateMeta` enforces the pairing: a null score is only legal as an
   `unmatched` record.
4. The v5 catalogue is the current `data/aa-catalogue.json`; the v4.3.2 extract
   is preserved as `data/aa-catalogue-v4.3.2.json` and the coverage dialog links
   all four extracts.

## Alternatives Considered

- **Make v5.0 the default.** Rejected for now: it would leave 206 of 337 rows
  unscored, because AA has re-scored only 76 models. Revisit when the plans in
  scope are covered.
- **Keep v5.0 out of the app until AA finishes.** Rejected: the index is
  published and the apex scores (GPT-6 Astra 57, Claude Opus 5.5 58, GPT-6.1 Sol
  55) are the ones readers will look for; withholding them hides a real signal.
- **Blend v5 and v4.x scores into one column.** Rejected outright: the invariant
  is that index versions never mix, and AA states the versions are not
  comparable.
- **Carry the v4.3.2 score into the v5 map for unscored models.** Rejected: it
  would silently mix scales and look like data. The gap is recorded instead.

## Consequences

- The v5.0 selector renders 131 scored rows; the rest are unscored and sortable
  and filterable exactly like any other missing score.
- The gap list is auditable: `meta.aaV5Unmatched` names 44 reviewed models with
  no v5 score, and `review/aa-2026-10-28/catalogue-adoption-v5.0.json` is the
  refresh receipt (23 refreshed / 67 reviewed).
- AA's leaderboard payload now embeds a filtered subset (272 of 715 models, 77
  scored) instead of the 697 variant records the 4.3.2 refresh parsed. The
  parser floor (100 records) still holds, the methodology page still proves the
  version, and the drift is recorded here as a follow-up: a parser change that
  captures the client-side full list would give the catalogue the same shape as
  the older extracts.
- Two v5 judgements are deliberately conservative and can be revisited with
  vendor evidence: `ling-3.1-flash` (AA's only entry is the dated
  `ling-3-1-flash-1019`) and `minimax-m3.1-flash-preview` (AA lists the released
  MiniMax-M3.1-Flash) stay unmapped rather than being matched by name.
