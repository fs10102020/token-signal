# Independent audit brief — FINAL_plan.md + adversarial site review (2026-10-23)

Repo: `/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source`
Branch `main`, HEAD `133b297`, working tree clean except untracked plan/receipt files.
24 browser suites (`scripts/check-*.mjs`), 34 unit test files (`tests/*.test.mjs`).
Runtime: `index.html` 102 lines, `app.js` 1753, `app-core.js` 136, `app-pip.js` 437,
`app-detail.js` 36, `model.js` 526, `i18n.js` 976, `chart.js` 148, `views.js` 140,
`providers.js` 101, `sw.js` 108, `styles.css` 893.

## Mission

Independently verify every item in `FINAL_plan.md` (lines 14-76 define the 50 items;
lines 144-163 define the decision record and open items) against the code. This is an
adversarial audit: a prior audit (`review/audit-2026-10-22/PLAN_AUDIT.md`) claims 50/50,
but claims in that file are **not evidence**. Re-derive every number and open the code.

Also surface defects the plan never named — the review is adversarial, not a checklist
compliance exercise.

## Hard rules

- **READ-ONLY on code.** Never edit, format, delete, or create tracked files. The only
  file you may write is your report at
  `review/rea-2026-10-23/reports/<your-slice>.md` (create the dir if needed), plus
  scratch under `$TMPDIR`.
- **Do not run** `npm run verify`, `npm run release`, `npm run dev`, `npm run preflight`,
  any `scripts/check-*.mjs` suite, or any HTTP server. Do not start a browser. (The one
  exception is the standalone-artifact task, which is told so explicitly.)
- Do not commit, stage, stash, checkout, or clean. Do not touch other agents' files.
- You may run: `git log/show/diff/status`, `rg`/`grep`, `read_file`, `python3` static
  scripts, `node -e` snippets, and at most two single-file unit tests
  (`node --test tests/<one>.test.mjs`) if your slice needs them.
- Host has 4 cores and other agents running. Do not trust timing measurements.

## Verdict vocabulary (use exactly these)

- **IMPLEMENTED** — the behavior exists in the runtime code AND there is a test/assertion
  that can fail, or (for docs-only items) the exact text exists at the cited path.
- **PARTIAL** — some named behavior is missing or weaker than specified; say exactly what.
- **NOT IMPLEMENTED** — absent.
- **SUPERSEDED** — a later decision/ADR changed the requirement; cite the ADR or plan line.
- **UNVERIFIABLE** — cannot be settled statically; name the runtime evidence that would.

A grep hit is not implementation. A commit message is not implementation. A test that
passes vacuously (e.g. `toHaveCount(0)` against absent markup) is not an assertion.
For every item: cite `file:line` and quote the decisive line(s); for a test, name the
test file, test name, and the assertion line.

## Report shape (write to your report file AND return it)

```
## Slice <id> — <items>
| Item | Verdict | Evidence (file:line + quote) | Gap / what would fail |
...
## Details on non-IMPLEMENTED items
...
## Adversarial extras (things the plan did not name)
- [severity] file:line — finding — why it matters — suggested fix
## Re-derived numbers
- <claim> = <recomputed value> (method)
```

Keep it under ~1500 words. Rank extras by severity. No filler.

## Prior claims to re-derive (do not trust)

- M1: `scripts/lib/first-load.mjs` walks the real import graph; `check-performance.mjs`
  budget 300,000 gz; measured 272,861. Recompute with the gate's own constants.
- M3: `scripts/verify.mjs` folds `budgetBreach` into `ok`. Read the actual exit logic.
- M5: `preflight.mjs` syntax/text/required lists. Count entries; check every deployed
  runtime/data file is covered.
- M7: `build-standalone.py` `sub_once`/`resub_once`, `EXPORTS_EXPECTED`, `I18N_PROSE`,
  `escape_inline_text`. Read the actual anchors and guards.
- T5: `scripts/lib/motion-budgets.mjs`; declared vs enforced vs actual.
- S7: prior audit says 16/328 entries lack a link; `data/downloads/adopted.json` reports
  `counts.evidenceLinks = 951` and every entry has an `evidence` array. Re-derive the
  real count and say which claim is true.
- D1/D2: README/AGENTS/CHANGELOG suite counts, release pointer, legend, i18n docs,
  privacy keys, skill references. Check the text, not the audit table.
- Q5: `test:coverage`, `.githooks/pre-push`, `tests/suites.test.mjs`, `qa.test.mjs`,
  `deploy-files.test.mjs`; is the orphan `check-chart-performance.mjs` gone?
- U5: `--control-line` computed contrast in both themes; the grade marker's non-color
  distinction. Recompute the ratio from the CSS tokens.

## REA evidence already captured (production)

- `review/rea-2026-10-23/production-inspect.json` — passive page inspection.
- `review/rea-2026-10-23/production-coldload.json` — cold-load scenario, 63 network
  transactions, console events, SW precache, DOM/accessibility/storage.
- `review/rea-2026-10-23/production-scripts/manifest.json` + `files/` — exported
  production scripts with SHA-256. Production JS hashes match HEAD byte-for-byte for
  `app.js`, `i18n.js`, `model.js`, `views.js`, `providers.js`, `chart.js`,
  `app-core.js`, `app-pip.js`, `app-detail.js`, `sw.js` (re-derive if your slice cares).
- REA tools are available through `tool_search`/`tool_describe`/`tool_call` as
  `mcp__rea__*`. `analyze_javascript_application` works on the exported directory
  (`review/rea-2026-10-23/production-scripts/files`, `format: "directory"`,
  `detail: "summary"`). If REA tools are unavailable in your session, say so and use
  the JSON/manifest plus normal static tools.

## Plan line map

- Items M1-M8: FINAL_plan.md lines 14-22
- Items I1-I6: lines 24-30
- Items T1-T5: lines 32-37
- Items U1-U5: lines 39-44
- Items D1-D5: lines 46-51
- Items Q1-Q7: lines 53-60
- Items S1-S14: lines 62-76
- Decision record / open items: lines 144-163
- Wiring notes: lines 165-170
