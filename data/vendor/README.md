# Vendored upstream records (read-only)

Frozen inputs for `scripts/generate-downloads.mjs`. These files are copies of
records published by the upstream [real-api-pricing](https://github.com/Fei2411/real-api-pricing)
project at pinned commit `63e8bee05d1a944c722e6c90935b840fc2c2e882` (the
revision this site's `data/meta.json` pins). They are never modified and never
deployed: `.vercelignore` denies `/data/vendor`, so nothing here is served or
cached.

- `adopted.en.json` — upstream's zh→en translation entries for adoption
  source/decision text (`data/i18n/adopted.en.json` at the pinned commit). Used
  to render `decision_note_en` / `source_en` in the downloads pack and the
  detail-modal evidence fold. No live fetch at build or run time.
- `research-files.json` — the sorted list of `data/research/*.json` records at
  the same commit, used to turn file references inside adoption notes into
  links pinned to that revision. `repo` names the canonical owner the commit
lives under; the owner was renamed FeiZhuLulu -> Fei2411 and GitHub redirects
the retired path, but no shipped artifact cites it any more.

To refresh after a pricing revision: re-copy both files from the new pinned
commit (upstream updates `adopted.en.json` via its own `verify_i18n.py`), point
`VENDOR_DIR` in `scripts/generate-downloads.mjs` at the new directory, run
`node scripts/generate-downloads.mjs`, then `node scripts/write-integrity.mjs`.
`tests/owner-slug.test.mjs` fails if the vendor record, the generated pack and
`data/meta.json` disagree about the pinned revision.

Licensing: these are third-party records; see `data/UPSTREAM-SOURCES.md`.
