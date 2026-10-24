# Decision record + open items — static audit + REA runtime review (2026-10-24)

Repo @ `133b297`, tree clean. Evidence: `review/rea-2026-10-23/{production-inspect,production-coldload}.json`, `production-scripts/manifest.json`+`files/`.

## Slice DR+REA — decision record, open items, runtime cold load

| Item | Verdict | Evidence (file:line + quote) | Gap |
|---|---|---|---|
| Open: Inter dropped (D6) | IMPLEMENTED | `styles.css:2` `--display: ui-sans-serif,system-ui,sans-serif`; 0 `@font-face`, 0 Inter in stacks; `git ls-files` → zero font binaries | none |
| Open: hi/bn/ar/ur font acceptance | IMPLEMENTED | `README.md:99` "render through the platform's system-font fallback… bundling … stays out of scope" | none |
| Open: de/ru overflow acceptance | IMPLEMENTED | `README.md:100` "verification is delegated to the T1 locale-geometry extension" | none |
| Open: decimal-comma acceptance | IMPLEMENTED (updated) | `README.md:101` Intl ships for de/es/id/pt-BR/ru + ADR-0007 link — beyond the "document en-US" plan text | none |
| Open: 2026-10-31 devin promo re-check line | **NOT IMPLEMENTED** | README *Pending work* = `README.md:97-102`, four bullets, none promo; `git grep 2026-10-31` → only suite pins (`check-browser.mjs:32`, `check-downloads.mjs:97/122`) + audit files | dated task unrecorded 7 days before due — see Details |
| Push wave (S9) | IMPLEMENTED | `git status -sb`: `main...origin/main` level; `origin/main`=133b297; tags incl. `release-2026-10-22-partials`; `git branch -r` → only `origin/main` (stale codex branch gone); `.gitignore` `*.out`; 0 tracked debug dumps; `AGENTS.md:189` standing publish authorization; `tasks/todo.md`: "main is level with origin/main… `git gc --prune=now` run after the push" | remote deletion verified via local remote-tracking refs only |
| Toolbar restyle (U3) | IMPLEMENTED | `styles.css:66-76` `.toolbar .button … padding: 2px 8px … font-size: 11px … var(--radius-xs) … min-height: var(--control)` (chip face, floors kept); baselines re-pinned `cd839c1` "re-pin baselines for U1/U3/S7/U5" | none |
| Fee-chip role table (U1) | IMPLEMENTED | `AGENTS.md:81-89` four families + role table + "Hover must not add an accent border to a segment chip"; `styles.css:199-209` one grouped hover rule (color-only), `.fee-band.active` `border-color: transparent; background: var(--tint)` (inversion fixed); `check-polish.mjs:81,89` feeBand pinned to `--radius-xs` | aria-describedby sub-item missing (Details) |
| RTL Tier-1 (I4) | IMPLEMENTED | logical props pervasive (`styles.css:48,73,103-112,253-257,286,304`); `.scatter { direction: ltr }` `:153`; view-menu `inset-inline-end: 0` `:304`; chevron mirror `:359-362` `html[dir="rtl"] #next .icon { transform: scaleX(-1) }`; ar/ur in `check-i18n.mjs:23` + Tier-1 geometry header :6-8 | full mirror polish stays documented follow-on (as decided) |
| CSP report-only (S4) | IMPLEMENTED | `vercel.json` CSP-Report-Only w/ bootstrap sha256 + connect-src api.github.com/raw.githubusercontent.com; Permissions-Policy without interest-cohort; `scripts/lib/headers.mjs` exact full-set contract, fails if enforcing CSP appears; `verify-production.mjs:140-149` asserts it; production response carries all six (coldload request-1) | policy lacks `manifest-src` — extras |
| I1 phone card labels | IMPLEMENTED | `app.js:189,915` `data-card-label` from dictionary keys; `styles.css:677` `content: attr(data-card-label)`; `check-i18n.mjs:54-61` per-locale labels | none |
| I2 confidence map | IMPLEMENTED | `model.js:73` `confidenceLevelLabel` → `confidence.level.<raw>`, keys ×12 dicts; sites app.js:915/:957/:1000, app-core.js:103 | none |
| I3 scenarioLocal | IMPLEMENTED | `app-core.js:90` `scenarioLabelOf=id=>…t('scenario.'+id):id`; sites app.js:185/957/1000/1058; `scenario.*` ×12 dicts | none |
| ru plurals | IMPLEMENTED | `i18n.js:82-101` `countForm` ru Few/one/other + `tCount`; `i18n/ru.js` 15 `*Few` keys; `check-i18n.mjs:23` ru-only `*Few` asserted | none |
| Fee-filter collapse NOT done | IMPLEMENTED (non-collapse) | four distinct gates: (1) band chips `model.js:11-14` + `inFeeBand` :61-67 + `index.html:90`; (2) `priceMin/priceMax` `model.js:424-425`; (3) fee sort column `index.html:91` `#fee-th`; (4) band note `app.js:846-848` + `i18n.js:385` | PARTIAL: decided `aria-describedby`→bar-note wiring absent; `#bar-note` sr-only without `role="status"`/`aria-live` |

## Details on non-IMPLEMENTED items

**2026-10-31 devin promo README line.** FINAL_plan.md:157 decided "one README Pending line — re-check the devin promo after 2026-10-31, then `npm run data:diff`". No such line in README, tasks/todo.md, docs/, AGENTS.md or CHANGELOG.md. Runtime side is fine (`app-detail.js:14` renders `note.devinPromo`, "…October 31 end date; check current billing terms"; the row exits via `promo_until`), but the dated human task is unrecorded. `review/audit-2026-10-20/PLAN_STATUS.md:81,153` already flagged this absence; `review/audit-2026-10-22/PLAN_AUDIT.md:120` then claimed the line is "included" — false against `README.md:97-102`. Fix: one Pending-work line naming the date and `npm run data:diff`.

**aria-describedby (U1 sub-item).** The decision (FINAL_plan.md:158) also announced band semantics "via `aria-describedby` to the bar note". `index.html:90` gives `.fee-bands` only `role="group"`+`aria-label`; `#bar-note` is a plain sr-only `<p>` updated by `app.js:846-848` — no describedby, no live region, so band presses are silent to screen readers. Everything else in the fee-chip decision landed.

## REA runtime review — production cold load (2026-10-23, Chrome/Chromium 155)

Byte-parity: all 10 exported scripts re-hashed locally — every sha256 matches `production-scripts/manifest.json` and HEAD (app.js `363c9960…`, i18n.js `6d22b0af…`, model.js `6f8499b8…`, views.js `8de072f7…`, providers.js `0193b237…`, chart.js `415b9746…`, app-core.js `eef793ca…`, app-pip.js `7299a0ce…`, app-detail.js `f9c307a2…`, sw.js `6906c767…`).

**(a) Network — 63 request transactions** (`request-1…-63`): 40 responses, 37 finished, 22 unfinished, 4 failed. Per page load, `points.json`/`meta.json` are each fetched **exactly once** (load 1: request-13/-14; load 2: request-29/-30) — M2 holds, no verifyIntegrity duplicate. `data/integrity.json` twice, different agents: page (request-33, `cache-control: no-cache`) and sw.js `releaseId()` (request-41, `cache:'no-store'`, referer sw.js) — by design. **Locale chunks: zero** of 63 URLs match `/i18n/*.js` — English cold load is inline-only (matches `check-i18n.mjs:36-52`). The 4 failures are `net::ERR_ABORTED` on request-13/-14/-16/-17 (points, meta, favicon, icon-192), killed by the capture's own second `goto` (step 1 after step 0) — harness artifact, not site behavior. The 22 unfinished (request-42…-63) are the SW `cache.addAll` in flight at capture end. Load-2 shell revalidation: all ten scripts + styles returned **304** (requests 18-28) — Q7's brotli re-download is gone. points/meta re-fetched full **200** despite `if-none-match W/"ac8a734…"` — server answered strong etag `"ac8a734…"` (weak↔strong mismatch; request-29 response headers).

**(b) Console — 4 events, no unexplained errors:** seq 5 + 86 info: CSP violation "manifest … violates … `default-src 'none'`. 'manifest-src' was not explicitly set" (report-only, ×2); seq 81 **error** `TypeError: Failed to fetch` — the aborted load-1 fetch surfacing via the app's handled failure path (`app.js:1626-1632` renders `load.failed` + Retry, `console.error(e)`); seq 84 warning: manifest icon-192 download error (same abort's consequence). A real single-navigation first visit would not hit the abort trio.

**(c) SW precache — exact match.** Deployed sw.js `RELEASE_FILES` (22 paths) == observed `cache.addAll` batch request-42…-63 one-for-one (index.html, styles.css, 10 scripts incl. app-pip/app-detail, favicon, manifest, icon-192/512, points, meta, integrity, aa-catalogue + v4.3 + v4.2, downloads/adopted.json). Cache name `token-signal-43e2092ae363-f733a27353aa` = points/meta hash prefixes per `releaseId()`; inspect fingerprints = 22 cache entries + 1 localStorage. No mismatch.

**(d) Storage — no lang leakage into views.** Coldload per-step storage artifacts are `not_requested` (scenario failed before its storage capture). Passive inspect: `local_storage_keys: ["ts-lang"]` only — no `ts-views`, nothing else; and `views.js:18` `KEYS = Object.keys(defaults).filter(key => key !== 'lang')` excludes lang from saved filters (ADR-0007). Fingerprint: ts-lang's `value_sha256 50eac10e…` == sha256 of the literal string `"en"` (quoted) — a legacy-format leftover current `validLang` (`i18n.js:20-25`) reads as invalid and silently discards (extras).

**(e) Other.** Production document response (request-1) carries the full header set: CSP-Report-Only (`sha256-eFyimH6v…` matches vercel.json), nosniff, referrer-policy, HSTS, XFO DENY, Permissions-Policy without interest-cohort, plus `access-control-allow-origin: *`, `age: 55685`. Inspect AX tree (structure kept, 1503 name fields policy-filtered): 13 rows / 108 cells / 318 buttons / 10 comboboxes / 5 headings / 5 status — sane. Inspect policy-excluded 10 script sources, 2 workers, 2 off-site DOM hrefs; coldload completeness `incomplete` because step 3's `wait_for #ranking-body tr` hit a **strict-mode violation (12 rows resolved)** and step 4 was cancelled — harness defect; the site itself rendered 12 ranking rows.

REA `analyze_javascript_application` (files/, directory, summary): 10/10 JS parsed, **0 parse failures**, 46,325 AST nodes, 288,072 bytes, 297 findings, 24 request relations, 0 Electron surfaces, root sha256 `5642037c…`; graph coverage partial (9,715 static unknowns) — inert-text pass; no new module anomalies beyond plan-known S-items.

## Adversarial extras (things the plan did not name)

- **[HIGH, pre-enforcement] CSP has no `manifest-src`.** Every load logs the violation (seq 5/86). Report-only today, but the S4 flip gate ("clean violation-free release cycle") can never be satisfied, and on enforcement day the PWA manifest breaks. Fix: add `manifest-src 'self'` to `scripts/lib/headers.mjs contentSecurityPolicy()` + `vercel.json` in one change (the verifier recomputes the policy, so it cannot drift).
- **[MEDIUM] Repeat-visit full re-download of points/meta on validator mismatch.** request-29 sent `if-none-match W/"ac8a734…"`, got 200 + strong `"ac8a734…"` — Vercel flips weak/strong etag forms across cache layers, so a revalidation can pay the full points.json body. Steady state is protected (SW serves cached-first for `CACHEABLE` paths); only cold-cache/reinstall pays. Document or stabilize etag form at build time.
- **[LOW] Legacy quoted `ts-lang` in production storage.** Value is `"en"` quoted; `validLang` can never read it back — returning users with the old format silently reset to en until they re-pick. Fix: strip quotes in `readStoredLang` (`app.js:83`) or bump the key.
- **[LOW] Band presses not announced.** `#bar-note` updates (`app.js:846-848`) but is not a live region and not referenced by the chips (the decided announce-wiring; U1 partial above).
- **[INFO] `access-control-allow-origin: *`** on the document response — harmless for a public static site; keep only if deliberate.
- **[INFO, evidence] The "cold-load" capture spans two navigations** (scenario_start + cold), producing the 4 aborts, the console error and the icon warning; its step-3 locator (`#ranking-body tr`, 12 matches) is a strict-mode bug; per-step storage/AX/DOM never captured. A one-navigation re-capture with `.first()` would be artifact-clean.

## Re-derived numbers

- Transactions = **63** requests (40 responses / 37 finished / 22 unfinished / 4 failed) — matches the brief's "63".
- points.json = **once per page load** (13 aborted by capture goto / 29 load-2 / 57 SW precache); meta.json same (14/30/58); integrity.json once page (33) + once SW (41).
- Locale chunks on cold load = **0/63**.
- Console = **4** events (1 error, 1 warning, 2 info-CSP), seq 5/81/84/86.
- SW precache = **22/22** URLs == sw.js `RELEASE_FILES`; cache fingerprints 22 + 1.
- Byte parity = **10/10** exported scripts sha256-identical to HEAD (hashlib).
- U2 = **12/12** dictionaries carry `$0–$30` (en inline `i18n.js:972` + 11 `i18n/*.js`), plus `model.js:12`, `index.html:90`, `check-fee-bands.mjs:1,79`; >$300 hole stated in note (`i18n.js:385`, asserted `check-fee-bands.mjs:82`).
- ru plurals = **15** `*Few` keys in `i18n/ru.js`; `confidence.level.*` ×12, `scenario.*` ×12.
- Rows rendered at capture end = **12** (step-3 strict-mode error listing).
- Audit conflict resolved: `audit-2026-10-22/PLAN_AUDIT.md:120` ("promo line included in README Pending") is **false**; `audit-2026-10-20/PLAN_STATUS.md:81` was right.
