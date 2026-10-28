# Review brief — Token Signal wave 2026-10-28

Repository: `/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source`

You are reviewing an uncommitted wave on `main`. Read `AGENTS.md` for the project
invariants first. Do NOT modify any file; this is a read-only audit. Do NOT run
browser suites (`npm run verify`, `scripts/check-*.mjs`) — the host is shared and
the orchestrator owns the gate. `node --test tests/*.test.mjs` and small
`node -e` reads are fine.

## What the wave claims to do

1. Adopt upstream pricing revision `63e8bee05d1a944c722e6c90935b840fc2c2e882`
   (2026-10-27, 337 points) from `Fei2411/real-api-pricing`, replacing
   `5262576201a2d5b02c3cec79845ed85aecf97401` (2026-10-08, 328 points).
2. Add the Artificial Analysis **Intelligence Index v5.0** (published 2026-10-27)
   as a selectable benchmark (`aa-intelligence-5.0`) while keeping v4.3.2 as the
   default, because AA has re-scored only 77 of its 715 models.
3. Re-vendor the upstream records (`data/vendor/real-api-pricing-63e8bee/`) and
   regenerate the downloads pack.
4. Re-pin screenshot baselines (attributed in `review/baselines-2026-10-28.md`)
   and refresh the perf baseline `sizes` + rationale prose.

## Claims to re-derive independently (do not trust these numbers)

- `data/points.json` carries 337 points; 316 subscriptions + 21 metered API
  references; `meta.commit` = the new revision; `meta.pricingDate` = 2026-10-27.
- 14 rows added, 5 removed, 22 rows changed allowance or price, versus the
  previous snapshot (`data/snapshots/2026-10-08-5262576/`).
- Every point in `meta.offerTerms` has a reviewed classification (no
  `unreviewed`); the 14 new points carry notes that match upstream's
  `data/adopted.csv` decision notes at the pinned commit.
- `meta.modelScoresV5` has 67 reviewed slots: 23 with a finite score, 44 with
  `score: null` + `match: 'unmatched'`. No record carries a score inherited from
  a v4.x map. `meta.aaV5Unmatched` lists the 44.
- Under `aa-intelligence-5.0` the app scores **131 of 337** rows; under
  `aa-intelligence-4.3.2` it scores **311 of 337**.
- `defaults.benchmark` is still `aa-intelligence-4.3.2`.
- `data/aa-catalogue.json` is the v5.0 extract (272 models, 76 with a score);
  `data/aa-catalogue-v4.3.2.json` preserves the 697-model extract.
- The deploy allowlist resolves to 62 files and includes the new catalogue.

## Specific questions to answer

1. **Scale mixing.** Is there any code path, data record, or UI surface where a
   v4.x score can be read as a v5.0 score (or vice versa)? Check
   `model.js` (`BENCHMARKS`, `normalize`, `validateMeta`, `scoreOf`) and the
   `csvFor` export.
2. **Offer-terms honesty.** Compare the 14 new `offerTerms` entries against
   upstream's decision notes. Do the notes overstate precision (e.g. calling a
   derived allowance measured) or misclassify an offer (introductory/promotion
   vs standard)?
3. **Test integrity.** `scripts/check-redesign.mjs` changed its near-group
   assertion from an exact recomputed count to a band (13.4–14.6 px) plus
   panel↔chooser equality. Judge whether that is a legitimate fix for a
   cached-vs-live CTM mismatch or a weakened assertion, and say what stronger
   assertion would be available. Also check the re-pinned literals in
   `tests/snapshot.test.mjs`, `tests/csv-export.test.mjs`,
   `scripts/check-data-refresh.mjs`, `scripts/check-topbar-presets.mjs`,
   `scripts/check-browser.mjs` — each must reflect the new snapshot, not mask a
   regression.
4. **Vendor re-pin.** `tests/owner-slug.test.mjs` was rewritten: it used to pin
   the retired owner spelling in the frozen pack; it now asserts the vendor
   record, the generated pack and `data/meta.json` name one canonical revision.
   Is that a sound replacement, and does `data/vendor/README.md` describe the new
   procedure accurately?
5. **Registration completeness.** The new `data/aa-catalogue-v4.3.2.json` must
   appear in `.vercelignore` coverage, `scripts/lib/deploy-files.mjs`, `sw.js`
   `RELEASE_FILES`, `tests/sw.test.mjs`, `scripts/preflight.mjs` and
   `scripts/build-standalone.py`. Anything missed?
6. **Doc truth.** README, CHANGELOG, `docs/data-update.md`, ADR-0011 and
   `docs/i18n.md` must match the code and data (counts, key totals 675/690,
   default version, catalogue names).

## Output

Write `review/audit-2026-10-28/REVIEW.md` with:
- a verdict per claim (`CONFIRMED` / `CONTRADICTED` / `UNCLEAR`) and the command
  or file:line that proves it;
- every number you re-derived, with the command used;
- a ranked list of defects (blocking / should-fix / note);
- an explicit statement of what you did NOT verify.

Keep it under ~1,500 words. Evidence over prose.
