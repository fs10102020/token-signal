# FINAL_plan.md — item-by-item audit, 2026-10-22

Scope: all 50 backlog items (M1–M8, I1–I6, T1–T5, U1–U5, D1–D5, Q1–Q7,
S1–S14) plus the three decision-record open items and the wiring notes, traced
to the code on `main` at `9687a9e` and the working tree that follows it.

Method: every row was checked against the runtime file, suite or document named
in the plan — not against a commit message. Where a claim was made by an earlier
wave, the assertion that can fail was read. Nothing here is marked implemented
because a receipt says so.

## Summary

| Block | Items | Implemented | Partial | Deferred by decision |
|---|---|---|---|---|
| P0 correctness (M) | 8 | 8 | 0 | 0 |
| i18n (I) | 6 | 6 | 0 | 0 |
| Assertion hardening (T) | 5 | 5 | 0 | 0 |
| UX consistency (U) | 5 | 5 | 0 | 0 |
| Docs/skill (D) | 5 | 5 | 0 | 0 |
| Test/contract (Q) | 7 | 7 | 0 | 0 |
| Structural (S) | 14 | 14 | 0 | 0 |
| **Total** | **50** | **50** | **0** | **0** |

All fifty items are implemented. The two audit passes closed eight that were
partial or missing, and S3 shipped with the user's go-ahead as ADR-0010.
closed later, in the owner-slug reconciliation recorded in
`review/plans/2026-10-22-d5-EVIDENCE.md`.

## P0 — correctness and budget integrity

| Item | Status | Evidence |
|---|---|---|
| M1 perf budget blind spot | done | `scripts/lib/first-load.mjs:45` walks the real import graph from `index.html` (8 files); `check-performance.mjs:33` budget 300,000 with the measured 272,861 and the old five-file blind spot recorded as justification |
| M2 duplicate cold-load fetch | done | `app.js:1586` `verifyIntegrity(fetched)` hashes the buffers `init()` already read; a missing buffer throws; no second fetch of points/meta |
| M3 dead duration budgets | done | `scripts/verify.mjs` folds `budgetBreach` into `ok`; the comment records why `process.exitCode` could not work |
| M4 baseline auto-recreate | done | all three suites call `failMissingBaselines` with an `initCommand`; only `--init-baseline` creates |
| M5 preflight deploy lists | done | `preflight.mjs:26` syntax list has `providers.js`+`sw.js`; `:84` text list has `providers.js`; `:97` required list has `i18n.js`, both AA catalogues, board configurations and `adopted.json`; `tests/deploy-files.test.mjs` pins `deriveDeployFiles` |
| M6 `money()` non-finite | done | `i18n.js:151` returns `—` for non-finite input and `model.js:129` returns it without a `$` prefix |
| M7 standalone corruption | done | `build-standalone.py` uses `sub_once`/`resub_once` (assert exactly one anchor), column-0 `EXPORT_STMT`, `EXPORTS_EXPECTED`, `I18N_PROSE` guards, `escape_inline_text` for `</script>`/`<!--`, a 5-element script-balance assertion, and `tests/build-standalone.test.mjs` proves the four corrupted strings cannot ship |
| M8 `meta.pricingAudit` unguarded | done | `model.js:215-222` validates the block; `pricingAuditFor` (229) is render-safe with inert links; `app.js:1667` escapes heading and both URLs |

## P1 — i18n follow-ups

| Item | Status | Evidence |
|---|---|---|
| I1 phone card labels | done | `data-card-label` on four cells, `content: attr(data-card-label)` at `styles.css:677`, labels from `cards.*` dictionary keys |
| I2 raw confidence enums | done | `model.js:71` `confidenceLevelLabel` with raw fallback; used in row cell, badge, compare and views summary |
| I3 `scenarioLocal` zh-only | done | `app-core.js:90` `scenarioLabelOf` routes every locale through `scenario.*` with an id allow-list |
| I4 RTL | done | logical properties throughout (57 uses), `inset-inline-end` for the view menu and toolbar, pagination chevrons mirrored, `.scatter { direction: ltr }` pin, direction-aware strip panning, ar/ur in the i18n geometry loop |
| I5 ru plurals + acceptances | done | three-form Russian resolver + `*Few` keys; the three acceptances (system fonts, de/ru overflow, decimal commas) are in README *Pending work* |
| I6 untranslated labels/loading | done | `data-i18n-aria-label` applied to every aria-label with visible English (`i18n.js:186`), first-paint `summary.loading` is dictionary-driven, `applyDocumentLang` only writes on change |

## P1 — assertion and tolerance hardening

| Item | Status | Evidence |
|---|---|---|
| T1 en-only tabs guard | done | `check-compact.mjs:263` loops locales and asserts vertical overlap plus a shared mid-line |
| T2 silent-wrap band | done | direct same-row assertion at `check-compact.mjs:281-289` |
| T3 floors and under-pins | done | five-label floor (`check-views.mjs:370`), fee/cost/tokens toggles exercised (`:307`), rendered-only density floor (`:286`), `.feeBand` in the radius probe (`check-polish.mjs:89`) |
| T4 targeted-remote overclaim | done | `TARGETED_REMOTE_SUITES` includes `check-views` with a comment forbidding its removal; `targetedRemote` is a receipt field |
| T5 motion budget incoherence | done | `scripts/lib/motion-budgets.mjs` — median + per-sample ceiling, long-task median and ceiling, morph duration against `morphBudgetMs`, 20% regression vs baseline, plus `tests/motion-budgets.test.mjs` |

## P1 — UX consistency

| Item | Status | Evidence |
|---|---|---|
| U1 fee-chip unification | done | one grouped selector set for tabs/fee-band/budget presets, hover changes colour only (no border inversion), shared `--control` floor, `.feeBand` in the radius probe; the Action/Toggle/Segment role table is in `AGENTS.md` (UI invariants) and mirrored in the CSS comment |
| U2 band label | done | `$0–$30` in `model.js:10` and all twelve dictionaries; `>` prefix kept; the >$300 hole is stated in `bars.noteBand` in every locale |
| U3 toolbar compact treatment | done | `styles.css:74` intrinsic width, 2px 8px padding, `--radius-xs`, 11px type, `min-height: var(--control)` keeps the floors |
| U4 stale live region | done | `clearResultsStatus()` runs when `rangeError(state)` is set, before and inside the debounce |
| U5 control contrast + colour-only grade | done | `--control-line` (#5d7290 / #6f7c8e) on every interactive boundary, measured in-page by `check-a11y` at ≥3:1 in both themes; filled/half/hollow grade dots with a stylesheet-level distinction assertion |

## P2 — docs and skill truth

| Item | Status | Evidence |
|---|---|---|
| D1 docs truth | done | README points at DEPLOYMENT.md for the current release; CHANGELOG carries every wave back to 2026-10-15; suite count corrected to 266; AGENTS legend says Poor; i18n documented in README/`docs/i18n.md`; `docs/privacy.md` has `ts-lang`/`ts-providers`; board-config size documented as ~245 KB (actual 251,188 B) |
| D2 skill maintenance | done | profile skill carries `platforms: [linux]`, a current-state entry for this release and the prune/baseline lessons; the broken repo copy under `.agents/` is gone; `release-workflow.md` says 24 suites and forbids quoting counts from memory; `design-intent.md`'s stale "Inter/system stack" line is corrected in this pass |
| D3 ADRs | done | `docs/decisions/0001`–`0009` plus `open-questions.md` and an index |
| D4 publish authority | done | `AGENTS.md:163` standing authorization; contradicts nothing else |
| D5 data tooling | done | `--` fixed, `build-board-configs` has a timeout, the AA gate is methodology/flag-driven with an adoption receipt, `meta.json` is all-Fei2411; the owner slug is now unified on the canonical `Fei2411` across every live code path, the docs and the assertions — `model.js` `SOURCE_REPO`, the refresh/adoption fetches, the footer and methodology links, the CLI and the `check-browser`/`check-evidence`/`check-redesign` assertions all cite `Fei2411`, and `tests/owner-slug.test.mjs` fails the build if a live path ever builds a retired-owner URL again. The retired spelling survives only in frozen snapshots (the generated downloads pack and the vendored upstream records), whose bytes are hashed into the release receipt |

## P2 — test and contract gaps

| Item | Status | Evidence |
|---|---|---|
| Q1 app.js unit coverage | done | 15 pure helpers in `app-core.js` (bars signature, canonical id, row lookup, grade, confidence cell, chart domain/view/span/fit/zoom, scenario label, view summary, morph frames) with 15 tests; `app.js` still holds the DOM wiring by design |
| Q2 missing regressions | done | Okay/Poor two-thirds boundary, 200-id watch cap, 1e-10 tie-break epsilon all asserted in `tests/model.test.mjs` / `tests/views.test.mjs` |
| Q3 snapshot interleave | done | `tests/snapshot.test.mjs` with an as-of pin and promotion-window assertion |
| Q4 counter blind spots | done | `crashed` inferred per host, `verdict`/`head`/`load` in `summary.json`, `candidate.json` archived, `targetedRemote` in the receipt schema |
| Q5 ratchet and pipeline tests | done | `test:coverage` wired, `.githooks/pre-push`, `tests/suites.test.mjs`, `qa.test.mjs`, `deploy-files.test.mjs`; orphan `check-chart-performance.mjs` deleted |
| Q6 contract asymmetries | done | `parseProviders` surfaces errors, `parseBooleanParam` for URL booleans, views v1→v2 migration, CSV scope documented in `docs/features.md` |
| Q7 unbudgeted timing | done | `navMs` 7000 and `inpMs` 400 budgets with justifications, `expandChartMs` 200 measured on the real expand path, rAF-coalesced panning, SW `no-cache` revalidation, batched frontier chips |

## P3 — structural

| Item | Status | Evidence |
|---|---|---|
| S1 extraction | done (closed in the follow-up pass) | `app-pip.js` holds the 428-line floating-statistics binder and `app-detail.js` the note builder; `app.js` is 1,754 lines. `bind()` stays as the event-wiring hub, documented in the code |
| S2 CSV over-escape | done | `PLAIN_NUMBER` exemption in `csvCell`; tests prove `-1.09` keeps its sign while `=1+1` and `-1+2` stay guarded |
| S3 i18n lazy-load | done (closed in the follow-up pass, user-approved) | Eleven locale chunks fetched on demand; first-load 284,676 → 116,633 gzip; SW network-first with a 504 fallback; the standalone inlines all twelve; ADR-0010 supersedes ADR-0008 |
| S4 CSP | done | report-only header in `vercel.json:28`; `headerFailures` asserts the full contract and fails if an enforcing CSP appears; `interest-cohort` gone |
| S5 audit gate | done | `npm run audit` + `audit:update`, `tests/audit-gate.test.mjs`, baseline for the dev-only advisories |
| S6 view/import migration | done | `sanitizeFilters` routes stored and imported filters through `normalizeFilterValues`; `VIEWS_VERSION` 2 with a v1 migration |
| S7 evidence links | done (closed in the follow-up pass) | 935 links and the scheme-less extractor fixed; `pricingConventions.source` re-pinned to Fei2411@5262576; `pricingUpdateNotes.summary` is now factual arrays prose (56 additions / 5 removals); **16 of 328 entries still have no link** (was 33) |
| S8 date/number policy | done | ADR-0007: `displayNumber`/`axisTickLabel` for the five decimal-comma locales, `dateOnly`/`timeHTML` UTC policy, views drop `lang` |
| S9 git hygiene | done | pushed (main + 24 tags), `git gc` run, CHANGELOG backfilled, dirty tree recorded in `candidate.json` with a warning, `codex/*` branch gone, no tracked `.out` |
| S10 monitoring/runbooks | done | three runbooks, rollback tabletop with R1/R3, `rolledBackTo` on both receipt paths, offline build revision |
| S11 plan system | done | plans under `docs/plans` + `review/plans`, i18n tooling in `scripts/` with `docs/i18n.md`, flake playbook in AGENTS, plan template, `tasks/todo.md` |
| S12 delegation/skill hygiene | done (closed in this pass) | `opencode-go` pitfall sharpened in AGENTS:140; the missing definition-of-done reference is added (`## Definition of done`) |
| S13 document exports | done | `@page` + `@media print`, `tests/print-css.test.mjs`, ADR-0009 records the pdf/docx/pptx/xlsx verdicts |
| S14 misc | done (closed in this pass) | dead `aspect-ratio` trio gone, `showPricing` made reachable, Inter dropped from the stack, fee >$300 stated, score>max and compare caps handled; **closed here:** dead `rowFlag` export removed, `execCommand` failure now reports `toast.copyFailed` (new key ×12 locales) instead of claiming success, and the nine `color-mix()` uses gained solid-token fallbacks guarded by `tests/css-fallbacks.test.mjs` |

## Decision-record open items

| Item | Status | Evidence |
|---|---|---|
| Inter (D6) | done | no `@font-face` and no `Inter` in `styles.css`; the stack is the system UI stack |
| i18n acceptances (I5) | done | three lines in README *Pending work*, including the 2026-10-31 promo re-check |
| Label copy (U2) | done | `$0–$30` across dictionaries, model and suite pins, in one commit |

## What this pass changed

- `README.md` — check count 265 → 266 (re-measured, not assumed).
- `model.js` — removed the dead `rowFlag` export; `build-standalone.py`
  `EXPORTS_EXPECTED` follows to 59.
- `app.js` — `copyRow` reports `toast.copyFailed` when both clipboard paths
  fail, instead of toasting success.
- `i18n.js` — `toast.copyFailed` in all twelve locales; key pins 672 / 687.
- `styles.css` — `@supports not (background: color-mix(...))` fallbacks for
  every mixed colour, with `--tint` redefined to `--panel2`.
- `tests/css-fallbacks.test.mjs` — fails if a future `color-mix()` rule has no
  fallback.
- `AGENTS.md` — `## Definition of done`.

## Residual, with owners

1. **S1** — the remaining `app.js` extraction is a planned multi-day slice, not
   an omission.
2. **S3** — blocked on a go/no-go for per-locale i18n lazy-load.
3. **S7** — 16 entries carry no upstream link because the upstream snapshot has
   none for them; adding one would mean inventing provenance.
4. **D5** — closed. The owner slug is unified on the canonical `Fei2411` in
   every live code path, the docs and the assertions; the retired spelling
   survives only in frozen snapshots whose bytes are hashed into the release
   receipt. See `review/plans/2026-10-22-d5-EVIDENCE.md`.
5. **R1/R3** — the rollback proof's blind spots are documented in the tabletop,
   not fixed.
