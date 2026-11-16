# AA v5.0.1 refresh — 2026-11-15

Artificial Analysis moved its Intelligence Index from v5.0 to **v5.0.1** and
changed the shape of its leaderboard payload. This record covers the refresh
that adopted v5.0.1 as its own selectable version (ADR-0012).

## Inputs

| Input | Value |
| --- | --- |
| Leaderboard page | `https://artificialanalysis.ai/leaderboards/models`, saved `leaderboard.html` |
| Leaderboard `htmlSha256` | recorded as `inputSha256` in the receipt |
| Methodology page | `https://artificialanalysis.ai/methodology/intelligence-benchmarking` → names `v5.0.1` |
| Feature extraction | `python3 scripts/catalogue-aa.py <leaderboard> --version 5.0.1 --methodology <saved> --page-dir <saved pages> --receipt review/aa-2026-11-15/catalogue-adoption-v5.0.1.json` |

## Result

- 290 configurations catalogued across 202 releases (previous v5.0 extract: 272).
- 25 of 67 reviewed slots refreshed (22 from the leaderboard payload, 3 from
  saved model pages), 42 recorded as explicit gaps.
- 4 reviewed slots added by hand for the plan rows the same snapshot introduced:
  Claude Fable 5.2 (65), Kimi K3.1 Pro (46), MiniMax M3.1 Flash (29), Muse
  Wonder (44) — `match: 'alias'`, each with a name-match note.
- Score moves on the shared slots: Claude Opus 5.5 58 → 59, Claude Sonnet 5.5
  54 → 55, DeepSeek V4.1 Flash 32 → 33, Grok 4.7 34 → 35.
- Gaps that filled: GLM-5.3-Flash (28), Mistral Medium 3.5 (5).
- Three slots are absent from the current-generation leaderboard payload and
  were resolved from AA's own model pages: Claude Fable 5.1 (49, AA marks it
  deprecated in favour of 5.2), Step 5 Preview (29, AA redirects `step-5` →
  `step-5-preview`), Nemotron 3 Ultra (12).

## Coverage after the refresh

| Selector | Rows | Families |
| --- | --- | --- |
| AA Intelligence v5.0.1 | 163 / 345 (47%) | 29 / 82 |
| AA Intelligence v5.0 | 135 / 345 (39%) | 23 / 82 |
| AA Intelligence v4.3.2 (default) | 315 / 345 (91%) | 65 / 82 |

The default stays v4.3.2: v5.0.1 is a fresher reading of a smaller part of the
line-up, and switching the default would halve scored coverage.

## Artefacts

- `catalogue-adoption-v5.0.1.json` — parser receipt (input hash, methodology,
  reviewed/refreshed/unmatched counts, per-slot changes, model-page resolutions).
- `data/aa-catalogue.json` — the v5.0.1 extract.
- `data/aa-catalogue-v5.0.json` — the replaced v5.0 extract. It was archived by
  the first pass of the refresh; the re-run that produced this receipt found
  v5.0.1 already current and therefore recorded `previous.version: 5.0.1`.
