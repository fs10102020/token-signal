# Resolved open questions

Planning questions that could have gone either way, with the outcome that
shipped. Recording them here stops a later cleanup from re-opening a decision
that was already settled. Decisions large enough to need context have their own
ADR; this page is the ledger for the rest.

| Question | Outcome | Status | Record |
| --- | --- | --- | --- |
| Move the Token allowance measure switch into the Filters drawer? | No. Restyle it in place as fee-chip-style segment chips; the relocate path remains viable only with the four fixes listed in the ADR. | Resolved 2026-10-15 | [ADR-0001](0001-restyle-measure-switch-in-place.md) |
| Resurrect `?labels=all` as the floating-labels share value? | No. `?labels=all` and `?labels=nearby` stay legacy values that migrate to `off`; the floating mode is shared as `?labels=floating`. | Resolved 2026-10-10 | This page |
| Keep the raw upstream AA Intelligence board alongside the reviewed AA versions? | Yes. Both remain selectable, labelled by group and never merged or fuzzy-matched. | Resolved in the 2026-10-13 boards-and-providers release | This page |
| CSP: enforce now, accept the risk, or Report-Only first? | Report-Only first (with `font-src 'self'` and `manifest-src 'self'` added); enforcement remains pending a clean audit & ADR. | Implemented 2026-10-18; enforcement follow-on pending | [ADR-0006](0006-csp-report-only.md) |
| Bundle a third-party webfont vs self-host? | Ship self-hosted `assets/fonts/AlloVariable.woff2` (`ROND=40`, tabular figures, `font-src 'self'`); system fallbacks stay in place for Indic/Arabic scripts. | Shipped 2026-11-20 | `styles.css` / `vercel.json` |

## `?labels=all`

The 2026-10-10 floating-labels plan introduced a new `floating` label mode
while keeping the existing legacy migration: shared links with `labels=all`
or `labels=nearby` resolve to `off` (None), not to the new animated mode. The
plan flagged that resurrecting `labels=all` as the floating mode was a two-line
change in `model.js` plus one test line. That change was not made.

Current behavior is pinned by both layers:

- `model.js` `stateFromURL()` rewrites `labels=all` and `labels=nearby` to
  `off`, and accepts only `off`, `frontier` and `floating`.
- `tests/model.test.mjs` asserts the rewrite, and `scripts/check-chart.mjs`
  checks that both legacy URLs render None while `?labels=floating`
  round-trips.

Resurrecting `labels=all` would break the deliberate "legacy links mean None"
contract, so it needs a new decision, not a drive-by edit.

## Raw upstream AA Intelligence board

The 2026-10-12 boards plan asked whether to keep the raw
`aa_intelligence_index` leaderboard (snapshot 2026-10-01) next to the reviewed
`aa-intelligence-4.3` entry (snapshot 2026-09-22). The default was to keep
both, and that is what shipped:

- The selector has separate groups: "AA reviewed versions" (v4.3.2, v4.3,
  v4.2, v4.1.1, Coding v1.5 and v1.4) and "Upstream leaderboards" (including
  "AA Intel Index · v4.3").
- The raw board is the distinct `board-aa-intelligence` key with its own
  `aa_intelligence_index` fields, threshold and `(upstream)` label in the
  benchmark registry; the reviewed versions keep their separate score maps.
- Scores from different boards are never mixed; the raw board uses its native
  units and is not a replacement for a reviewed version.

The duplication is intentional provenance, not a deduplication target. Any
future cleanup must keep the two identities distinct unless a new decision
supersedes this one.

## Not recorded here

New open questions belong in the relevant plan while they are undecided. Once
an outcome ships, add a row here or an ADR if the decision needs context,
alternatives and consequences.
