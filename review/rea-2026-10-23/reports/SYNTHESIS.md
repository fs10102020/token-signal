# Adversarial audit — synthesis and adjudication (2026-10-24)

Six read-only reviewer slices re-derived every `FINAL_plan.md` item against
HEAD `133b297` and the REA-captured production evidence. Their reports live in
this directory (`p0-m.md`, `i-t.md`, `u-d.md`, `q-s1-s4.md`, `s5-s14.md`,
`decision-record-rea.md`). This file is the orchestrator's adjudication: what
was confirmed, what the reviewers got wrong, and what was fixed in the
follow-up implementation wave.

## Final verdicts (after adjudication)

All 50 backlog items are **IMPLEMENTED**, plus all three former
decision-record open items (Inter dropped, i18n acceptances documented, U2
`$0–$30`). The six "PARTIAL" flags the reviewers raised were re-derived and
resolved as follows:

| Flag | Adjudication |
| --- | --- |
| U1 `aria-describedby` band→bar-note wiring absent | **TRUE** — real decided-but-missing sub-item. Fixed: every fee-band chip carries `aria-describedby="bar-note"`; `check-fee-bands` asserts the wiring (red→green). |
| D2 profile skill `references/data-adoption.md` stale owner paragraph | **TRUE** — the reference called the closed owner decision "open". Fixed (skill reference rewritten: unified on `Fei2411`, frozen-pack exception explained, `tests/owner-slug.test.mjs` named as enforcement). |
| S9 dirty-tree guard warn-only | **TRUE** — a guard that only warns is not a guard. Fixed: `scripts/release.mjs` now refuses tracked changes from HEAD unless `--allow-dirty`; untracked files only warn; `candidate.json` records `dirty`/`allowDirty`/`trackedChanges`/`untrackedFiles` (`scripts/lib/worktree.mjs` + `tests/worktree.test.mjs`). |
| S1 `bind()` chain + modal templates remain in app.js | **REJECTED as a gap** — the plan item S1 is "staged extraction only"; the two largest pieces (437-line PiP binder, note builder) shipped in `app-pip.js`/`app-detail.js` with an anti-regrowth test. `bind()` remains the event-wiring hub by documented design. |
| S12 host-side facts (Claude auth, codex) unverifiable | **ACCEPTED as out of scope** — the item's in-repo asks all landed; `external_dirs` correctly stays disabled per the item's own condition. Claude Code remains unauthenticated and unwanted (plan text: "blocker if that path is wanted"). |
| Promo re-check line (2026-10-31 devin) missing | **TRUE** — the DECISION RECORD promised one README Pending line; `PLAN_AUDIT.md:120` falsely claimed it existed. Fixed (README *Pending work*). |

## Reviewer claims the orchestrator re-derived as FALSE (corrected here)

1. **S5-S14 residual "viewport-fit=cover with no env()"** — false.
   `styles.css:690` and `:700` use `env(safe-area-inset-bottom)`; the pair is
   coherent, S14 is fully closed. No change made.
2. **REA "icon-192.png is not a valid image"** — a capture artifact. The file
   is a valid 192×192 PNG (magic + IHDR verified) and production serves
   `200 image/png` (899 bytes); the warning fired during the harness's aborted
   first navigation.
3. **P0 "initial data = 209,422 gzip (points 174,185 + meta 35,237)"** —
   confirmed correct via the gate's own `zlib.gzipSync`; an earlier
   orchestrator-side Python `zlib.compress` measurement (178,609) is NOT
   comparable (Python zlib tunes differently). Suite numbers are authoritative.

## Runtime evidence (REA production capture, 63 transactions)

- **CSP `manifest-src` violation — REAL, fixed.** Two report-only violations at
  cold load: the page links `/manifest.webmanifest`, the policy had no
  `manifest-src`, and `default-src 'none'` blocked it. Fixed in
  `scripts/lib/headers.mjs` + `vercel.json`; `tests/headers.test.mjs` pins the
  directive (red→green).
- **Weak/strong ETag flip on points/meta — REAL upstream behavior, documented.**
  Vercel's edge emits `W/"…"` on cache HITs; a conditional revalidation with
  the weak form answers **200** (full body) with a strong form. The SW shields
  normal repeat visits (cache-only, no network), so the cost lands on
  pre-SW loads, hard reloads and `file://`. Not fixable from this repo (the
  etag is server-generated); no code change.
- **Duplicate fetch of points/meta — none.** One fetch per page load; the
  three sets in the capture are the harness's repeated navigations. M2 is
  closed at runtime as well as statically (`check-data-refresh` asserts
  counts == 1).
- **SW precache 22/22 == `RELEASE_FILES`; zero locale chunks on an English
  cold load; storage carries only `ts-lang`.** All as designed.
- **Legacy JSON-quoted `ts-lang` — REAL, fixed.** The capture's storage held a
  JSON-quoted value that `validLang` silently dropped. `i18n.js` now exports
  `storedLangValue` (strips one JSON-quoted wrapper, validates); `app.js`
  `readStoredLang()` uses it; `tests/i18n.test.mjs` pins the shapes
  (red→green via the missing export).

## Static findings fixed in the wave

- **Stale performance baseline (HIGH, two reviewers).** The baseline recorded
  the 9-file/116,633 pin while the graph is 11 files/118,092, invisible to
  every gate. Fixed twice over: the baseline is re-pinned deliberately
  (recorded 2026-10-24: 11 files, 118,092 code, 209,422 data, 17,804 ru,
  135,896 worst-visit), and the gate now FAILS on file-set drift or a >2% code
  size move without `--update-baseline`.
- **Deploy required-list drift (LOW, P0).** `app-pip.js`, `app-detail.js` and
  the three shipped `data/downloads/*.csv` were required by preflight but
  absent from the unit test. Fixed: `REQUIRED_DEPLOY_FILES`/`FORBIDDEN_DEPLOY_FILES`
  exported once from `scripts/lib/deploy-files.mjs`, consumed by both.
- **Vacuous zero-width pass in `check-a11y` (MEDIUM).** A zero-width control
  boundary was skipped instead of failed, so deleting a control's border made
  the 3:1 check pass vacuously. Fixed (all six audited selectors carry 1px
  `--control-line` borders; suite re-run green).
- **`csvFor` wall-clock conditions (MEDIUM).** The Offer-conditions column read
  the clock. Fixed: `csvFor(rows,s,meta,asOf)` threads `asOf` into
  `conditionsFor`; a synthetic introductory-offer fixture proves the column
  follows `asOf` (red→green). Callers omit it in production.
- **Stale prose.** README "about 266 checks" → 270 (newest full run measured);
  `motion-budgets.mjs` justification numbers aligned with the declared budgets
  (250/820, 300/880; `app-pip.js` not `app.js`) and the motion baseline's
  justification copy re-pinned to match; the perf `budgetRationale` numbers
  aligned to the recorded pin; `docs/i18n.md` decimal-comma gap updated to
  ADR-0007 and its RTL pointer resolved by the new README line; the accepted
  `tar` critical in `security/audit-baseline.json` gained a dated re-review
  trigger (2026-11-18) in `security/README.md`; `tasks/todo.md` rewritten —
  its S12/S14/D2 checkboxes were stale (work verifiably done) and its S9
  remainder is now closed by the dirty guard.

## Numbers re-derived (independent of all reviewers)

- Production ≡ HEAD: all 10 runtime JS files byte-identical (SHA-256) between
  the REA export and the working tree — auditing HEAD audits production.
- S7: **0 of 328** entries lack an evidence link; 951 links ==
  `counts.evidenceLinks`. The prior audit's "16/328" is dead.
- M1: gate green — 118,092 / 130,000 gzip (9.2% headroom), graph-derived
  11-file set cross-checked against `sw.js` `RELEASE_FILES`.
- D5: the `adopted.json` retired-owner spelling is the receipted,
  mechanically-enforced frozen-snapshot exception (`tests/owner-slug.test.mjs`
  4/4), not a deferral.
- Full local verify measured **270 checks / 24 suites** at head `2a320dd`
  (`qa/2026-10-22T15-00-07-008Z`); `scripts/` unchanged since, so the count
  holds for HEAD before this wave.

## Known, accepted, not deferred

- Upstream drift: `Fei2411/real-api-pricing` HEAD moved to `1e8e661`
  (2026-10-24) vs pinned `5262576` (2026-10-08) — normal adoption cadence;
  `npm run data:diff` is the follow-up (also scheduled after the 2026-10-31
  promo expiry).
- R1/R3 rollback-proof blind spots: documented limitations of the procedure in
  `docs/runbooks/rollback.md` + the tabletop, not plan items.
- `access-control-allow-origin: *` on static assets: Vercel default, benign for
  a credential-free public site.
