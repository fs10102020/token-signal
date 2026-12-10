# Open work

Updated 2026-12-09. Shipped history lives in [CHANGELOG.md](../CHANGELOG.md) and release proof in [DEPLOYMENT.md](../DEPLOYMENT.md).

## Current priorities

- **Branch synchronization:** fast-forward `main` to `design/instrument` once local edits are committed (`109+` commits ahead) and align `.github/workflows/verify.yml` so CI covers the active branch.
- **Architectural cleanup (next wave):**
  - Replace 7-place manual runtime-file registration with one shared `runtime-manifest.json` and eliminate `scripts/build-standalone.py` verbatim string anchors.
  - Split `app.js` (~3.2k LOC) into focused modules (`app-controls.js`, `app-chart.js`, lazy `app-dialogs.js`, core `app.js`) and extract `VALS_MODEL_MAP` data out of `scripts/catalogue-vals.py`.
  - Wire score range filters/sorting into `configuration=all` mode and surface structured detail notes cleanly in `app-detail.js`.
  - Subset `AlloVariable.woff2` / instrument LCP element attribution and bundle `app.js`/`styles.css` comment stripping so gzip budgets keep comfortable headroom without narrative comments inflating transfer weight.
  - Evaluate migrating `vercel.json` CSP from Report-Only to enforcing under an explicit ADR, and add `Intl.PluralRules` 6-form support for Arabic/Urdu.
