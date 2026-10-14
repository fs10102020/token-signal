# Vendored upstream records (read-only)

Frozen inputs for `scripts/generate-downloads.mjs`. These files are copies of
records published by the upstream [real-api-pricing](https://github.com/FeiZhuLulu/real-api-pricing)
project at pinned commit `5262576201a2d5b02c3cec79845ed85aecf97401` (the
revision this site's `data/meta.json` pins). They are never modified and never
deployed: `.vercelignore` denies `/data/vendor`, so nothing here is served or
cached.

- `adopted.en.json` — upstream's zh→en translation entries for adoption
  source/decision text (`data/i18n/adopted.en.json` at the pinned commit). Used
  to render `decision_note_en` / `source_en` in the downloads pack and the
  detail-modal evidence fold. No live fetch at build or run time.
- `research-files.json` — the sorted list of `data/research/*.json` records at
  the same commit, used to turn file references inside adoption notes into
  links pinned to that revision.

To refresh after a pricing revision: re-copy both files from the new pinned
commit (upstream updates `adopted.en.json` via its own `verify_i18n.py`), run
`node scripts/generate-downloads.mjs`, then `node scripts/write-integrity.mjs`.

Licensing: these are third-party records; see `data/UPSTREAM-SOURCES.md`.
