---
name: token-signal
description: Use when changing the Token Signal site (app.js, model.js, data, checks): local conventions, data flow, and the gates a change must pass.
---

# Token Signal

Token Signal is a no-build static site (open `index.html`) that compares AI
subscription value over a pinned pricing bundle. All logic is browser ES
modules; the only tooling is Node scripts for data, checks, and release. Work
from the repository root and keep the data pinned — adopted values are reviewed
records, not live numbers.

## Where things live

- `model.js` — pure data logic and every source of truth: `defaults` (the URL
  state schema), `selectRows` (filter/sort), `FEE_BANDS`, `csvFor`, formatting.
  Suites and tests import it directly; new state keys go in `defaults` with a
  validator line in `stateFromURL`.
- `app.js` — DOM rendering (`renderScatter`, `renderBars`, `renderTable`,
  `showDetail`, dialogs) and all event wiring (`bind`).
- `chart.js` — plot geometry/label helpers. `views.js` / `providers.js` —
  localStorage features.
- `data/` — the pinned bundle (`points.json`, `meta.json`, catalogues).
  `data/downloads/` is generated (never hand-edit); `data/vendor/` holds
  read-only upstream records and is excluded from deploys.
- `scripts/check-*.mjs` — Playwright suites; the release set is the `SUITES`
  list in `scripts/lib/qa.mjs`. `tests/*.test.mjs` — Node unit tests.
- `docs/` — conventions and data-update process; `AGENTS.md` — team rules.

## Everyday commands

```sh
npm run preflight                         # syntax, unit tests, data, deploy allowlist
python3 -m http.server 4100 --bind 127.0.0.1   &   # a server for suites
TEST_URL=http://127.0.0.1:4100 node scripts/check-browser.mjs   # one suite
node --test tests/sw.test.mjs             # one unit file
node scripts/generate-downloads.mjs --check    # pack freshness
node scripts/write-integrity.mjs          # after ANY data/ edit
python3 scripts/build-standalone.py       # ../token-signal.html (file:// edition)
```

## Non-negotiables

1. **After any `data/` change**: `node scripts/write-integrity.mjs` first, then
   `npm run preflight`. The manifest covers every top-level `data/*.json`; new
   ones must never ship unhashed.
2. **A new data file is a four-place change**: deploy allowlist
   (`.vercelignore`), service-worker precache decision (`sw.js` plus a pinned
   case in `tests/sw.test.mjs`), integrity manifest, and a check under
   `scripts/` when the app reads it.
3. **Downloads are generated**: change `scripts/generate-downloads.mjs`, rerun
   it, and `check-downloads` byte-compares a fresh generation with the
   committed pack. Vendored upstream inputs stay out of the deploy set.
4. **New UI needs a suite**, wired into `scripts/lib/qa.mjs` `SUITES`. Never
   weaken an existing assertion — fix the code, or evolve copy and assertion
   together in one commit.
5. **`file://` must degrade**: `build-standalone.py` asserts exact strings in
   `app.js` (init fetch block, `share()`, asset and catalogue URLs) and drops
   the manifest/SW. Fetch-dependent additions need a caught failure and a
   readable fallback (see the evidence box and the downloads dialog).
6. **One item per commit** with `frontstreet.2020@gmail.com`, TDD (failing
   suite first), never push (no remote exists).

## Data flow in one line

`points.json` (+ `meta.json`) → `normalize()` → `selectRows()` → render;
`retrievedAt`/`commit` pins the upstream revision shown in provenance links,
`integrity.json` hashes the bundle at load, and `data/downloads/adopted.json`
carries the English adoption notes the detail modal folds in.

## Verification tail

`npm run preflight` green is the commit gate. Before a release: the full suite
(`npm run verify`), the standalone suites over `../token-signal.html`, and the
paced production receipts — all owned by the release plan in `docs/`.
