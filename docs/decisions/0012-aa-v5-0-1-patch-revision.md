# ADR-0012 — AA Intelligence Index v5.0.1 ships as its own selectable version

Date: 2026-11-15
Status: accepted

## Context

Artificial Analysis moved its methodology from Intelligence Index v5.0 to
**v5.0.1**. The evaluation set is unchanged (the same nine evaluations); the
patch revises question wording, grader models and weightings, and re-scores the
index accordingly. Two consequences matter here:

1. **The numbers move.** On the reviewed slots the v5.0.1 values differ from
   v5.0 by +0.1 to +1.15 raw points, which crosses a rounding boundary for four
   slots: Claude Opus 5.5 58 → 59, Claude Sonnet 5.5 54 → 55, DeepSeek V4.1
   Flash 32 → 33, Grok 4.7 34 → 35.
2. **The leaderboard payload changed shape.** A model record no longer carries a
   per-configuration `slug`; the family slug is `release.slug`, the effort
   variant is `suffix` (`Max`, `High`, `Xhigh`, `None`, `"Max, Default Fallback"`),
   `intelligenceIndex` is a float, and each record embeds a `scores` sub-dict of
   individual benchmarks. The payload now lists only AA's current generation —
   290 configurations across 202 releases — while superseded models' own pages
   still publish their scores.

Because the tool gates a refresh on the version named by the live methodology
page, the v5.0 extract became unreachable the moment AA published v5.0.1:
`--version 5.0` fails the methodology check and `--version 5.0.1` was not
supported.

## Decision

1. **v5.0.1 is a first-class reviewed benchmark** (`aa-intelligence-5.0.1`,
   map `meta.modelScoresV501`), selectable first in the "AA reviewed versions"
   group. v5.0 keeps its own map and selector entry — a patch revision is a new
   scale reading, not a relabel of the old one, so falling back to v5.0 (or any
   older version) stays possible.
2. **v4.3.2 remains the default** (`defaults.benchmark`). v5.0.1 covers 29 of
   82 reviewed model families and 163 of 345 adopted rows (47%); v4.3.2 covers
   65 families and 315 rows (91%). Switching the default would halve scored
   coverage.
3. **The parser accepts both payload generations and resolves a reviewed slot
   explicitly**: exact `slug` first, then the reviewed name's own effort suffix
   on the same family (`release.slug` + `suffix`). It never prefix-matches,
   never matches a renamed model, and never carries a score across versions. The
   exact key a slot resolved to is recorded as `resolvedSlug`, and the reviewed
   `slug` stays the slot's stable identity so a refresh does not churn 60 names.
4. **A superseded model's page is a legitimate source.** `--page-dir` resolves
   a slot the leaderboard omits from a saved model page, and `--model-pages`
   fetches it live. Three slots depend on it today (`claude-fable-5.1`,
   `step-5-preview`, `nemotron-3-ultra`); without it a refresh would record a
   false gap for models AA still scores.
5. **Falling back is explicit.** `--allow-older` permits re-extracting an older
   supported version from a saved page while AA publishes a newer one. It is
   one-directional (never to a newer version), saved-page-only, and recorded as
   `methodologyOverride` in the adoption receipt.

## Alternatives Considered

- **Relabel `modelScoresV5` as v5.0.1.** Rejected: the v5.0 numbers, their
  frozen catalogue and their selector entry would silently become something
  they are not, and readers could not tell which reading they are looking at.
- **Treat v5.0.1 as "just a patch" and carry v5.0 scores for unscored slots.**
  Rejected: the rule that versions never cross exists precisely so a stale
  reading cannot masquerade as a measurement. Unscored stays unscored.
- **Resolve absent slugs by prefix.** Rejected: `claude-opus-5` prefix-matches
  `claude-opus-5-5`, a different model. The suffix-aware family match is exact
  and auditable; anything else stays a reviewed gap.
- **Adopt the leaderboard as the only source.** Rejected: it lists only the
  current generation, so it would null three valid scores.

## Consequences

- The v5.0.1 selector renders 163 scored rows; the other 182 are unscored and
  sortable/filterable like any other missing score.
- `meta.aaV501Unmatched` names 42 reviewed slots without a v5.0.1 score — the
  GPT-5.6 family is genuinely unscored (all seven Sol configurations read
  `intelligenceIndex: null` on AA's own page), as are superseded generations.
- Four slots were added by review for the plan rows the same snapshot
  introduced: Claude Fable 5.2 (65, AA's top of the index), Kimi K3.1 Pro (46),
  MiniMax M3.1 Flash (29) and Muse Wonder (44). Each carries `match: 'alias'`
  and a note stating that the equivalence is a name match, not a measured
  configuration.
- The archived extracts now form a chain: `aa-catalogue.json` is v5.0.1,
  `aa-catalogue-v5.0.json` is the previous extract, then v4.3.2, v4.3 and v4.2.
  The coverage dialog links all five.
- Refresh receipt: `review/aa-2026-11-15/catalogue-adoption-v5.0.1.json`
  (25 refreshed / 67 reviewed from the leaderboard payload, 3 of them from
  model pages).
