# Token Signal

An English AI subscription value explorer. Public site: https://token-signal-fspersonal.vercel.app

## Run

`python3 -m http.server 8000` from this directory. No package installation is needed.

## Data

- Pricing: FeiZhuLulu/real-api-pricing, pinned revision and audit in data/meta.json. Pricing refresh validates boards metadata and replaces the working snapshot transactionally, retaining the previous state on failure.
- Artificial Analysis: data/aa-catalogue.json is v4.3 (644 variants, 2026-09-08); data/aa-catalogue-v4.2.json preserves v4.2 (643 variants). data/meta.json contains 47 reviewed family-to-variant matches per index, including explicitly inferred Contributor, speed-tier, dated-release, and experimental Vision aliases.
- Default scores are v4.3. Preserved selectors: v4.2, archived Intelligence v4.1.1, Coding Agent v1.4. Different index versions must not be compared directly. Legacy `?benchmark=current` URLs migrate to v4.2. Coding scores never fill missing Intelligence scores.
- Run `python3 scripts/catalogue-aa.py [--version 4.3]` to extract AA's public page payload and update reviewed matches by exact slug. The script preserves the previous catalogue as aa-catalogue-v<old>.json. Review schema/index-version changes before running against a new index. New models require a reviewed mapping; the updater does not fuzzy-match them.
- Four families have no verified Intelligence match in either index: Composer 2.5, Omen Alpha, Hy4 preview, Qwen3.8 Flash. Explanations appear in Score coverage. Flash-Next is not silently substituted for Flash. No verified standalone introductory discounts were found in the 2026-09-07 snapshot; the Introductory preset honestly reports an empty state.
- Company icons are bundled from AA's public logo assets; Cursor's icon is from its official website. These marks remain their owners' property.

## Eligibility and interpretation

Legacy, historical and scheduled Sep 14+ offers are excluded by default and become active by evaluation date. China GLM existing-customer fees are not generally available new-user prices. The pricing audit distinguishes China plans from Z.AI global plans and records the limited available price history. Contributor offers require data sharing and region eligibility. GLM peak / midpoint / off-peak are alternative assumptions; midpoint is the default to avoid optimistic selection.

Value tiers use distinct effective token-price thirds within the current selection. They do not measure model quality. Allowance pools are shared and cannot be added. Benchmark references identify tested reasoning configurations; subscription behavior can differ.

## UI and verification

Responsive mobile ranking cards, compact persistent mobile summary, provider filtering separate from company, GLM scenario filter, stable distinct split company/plan chart colors with legend highlight, collision-aware labels, overlap details, 5-at-a-time allowance expansion, comparison and CSV/share controls, system/light/dark mode with blue/lime/teal/violet/amber accents (device preference, never in share URLs).

`node --test tests/model.test.mjs` tests calculations, mappings, eligibility, provider attribution, serialization and refresh validation. `python3 scripts/build-standalone.py` creates ../token-signal.html with embedded data and icons.
