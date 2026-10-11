# UI audit 2026-10-11

Scope: `/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source` served at `http://127.0.0.1:3891` (python http.server). Static review + Playwright Chromium `/usr/bin/chromium` (153.0.8010.52), viewports 390x844 / 768x1024 / 1440x900. Production Vercel NOT tested.

Gates at audit time: `npm run preflight` OK (32 syntax, 66 unit, data + integrity + allowlist). `npm test` 66 pass. 3-viewport sweep: `console=[] pageerror=[] requestfailed=[] >=400=[]`, 12 ranking rows everywhere, no doc overflow, head/OG/favicon 200.

## Findings

### H1 — Dialog focus escapes to `<body>` — High, confirmed
Open Views (`#views`) then Tab x8:
`["view-name","button primary","export-views","clear-views","BODY","close-modal","view-name","button primary"]`, `dialog {open:true, role:null, ariaModal:null}`. Same for Methodology dialog. Esc/backdrop close + focus restore pass. Fix: Tab wrap in `#modal` + `role="dialog" aria-modal="true"`.
Evidence: `evidence/04-modal-views-open.png`, `verify-findings.mjs` FOCUS lines.

### M1 (rescoped) — `?page=` is silently inert; cold empty results not announced — Low, confirmed
Clean probes (`m1-clean.mjs`): `/?page=2` -> 12 rows `1-12 of 252`; `/?page=999` -> 12 rows `1-12 of 252`; `/?q=test` -> 0 rows `0 matching options`; `/?page=999&q=test` -> 0 rows (from `q=test` matching nothing, not paging). `page` is not in `defaults`/`stateFromURL`/`queryFor` (model.js:2,232,256; app.js:6) — by design in-app state only. Real gap: `#results-status` empty on cold load (only filled by `announceResults` on input, app.js:85-94). Fix: `announceResults(0)` on init path.
Original Medium severity withdrawn; recorded here for honesty.

### M2 — Failure states have no in-place retry / slow load has no indicator — Medium, confirmed
Route abort / 500 / malformed JSON / offline on `**/data/points.json` -> only `#load-status[role=alert]` text, no retry button. 6s delay -> bare shell, no `aria-busy`/skeleton. Reload-after-unroute recovers (12 rows). Fix: retry button in `#load-status` region re-invoking load; `aria-busy` + visible progress during fetch. Keep `role=alert`.
Evidence: `evidence/07-fail-abort.png`, `evidence/10-fail-slow-loading.png`.

### M3 — Security headers minimal — Medium, config
`vercel.json:1-21` only `nosniff` + `Referrer-Policy`. Missing HSTS, frame-ancestors, Permissions-Policy, no-cache for `/sw.js` + `/index.html`. No CSP enforcement (site uses inline theme script index.html:19 + pervasive inline `style=`; naive CSP breaks theme/chart). Ship safe headers now; CSP report-only follow-up. Local SimpleHTTP strips headers — must confirm on prod.

### L1 — `precise()`/`usdLabel()` no null guard — Low, confirmed via node
`model.js:19` / `model.js:17`: `precise(null)=$0.00000`, `precise(Inf)=$Infinity`, `usdLabel(null)=0`, `usdLabel(undef)=NaN`. Unreachable today (callers guard), hardening. Fix: finite-number guard returning `—`.

### L2 — `planColor()` unescaped in style attr — Low
`app.js:181` `<i style="background:${planColor(p)}">` vs line 180 `esc(companyColor(p))`. Source is meta palette / `stableColor()`, not user-controlled. Fix: `esc()`.

### L3 — Absurd price-min silently empties list — Low
`#price-min=9999999999` accepted, 0 rows, `#filter-validation` empty. Negatives validate; score>100 native max. Fix: validation message via `rangeIssues` path.

### L4 — Provider logos not in SW cache — Low
`sw.js:7-12` 15 precache files; `/assets/*_small.svg`, `kimi.jpg` served via runtime branch only when uncached — offline reload loses logos (text fallback app.js:1004 works). Fix: runtime-cache `/assets/` predicate (NOT `addAll` — atomic fail risk).

## Closed, not defects
- Floating stats card overlap + "AllowanceMonthly" concat (vision flags): PiP is documented behavior; tabs probe `["Allowance confidence","ALLOWANCE YOU USE"]`, mobile-summary `display:none` on desktop.
- Early `naturalWidth=0` logo hits: lazy timing; post-scroll sweep 0 broken at all viewports.
- `?page=2` rendering `1-12 of 252` is correct (page ignored in URL, in-app pager clamps app.js:103).

## Passes
No secrets/eval/mixed-content/`onclick=`; innerHTML via `esc()`; `target=_blank` + noopener; localStorage with sanitize + caps + try/catch; fetch with timeout + ok + SHA verify; data 318 pts / 299 sub / 19 metered / 0 dup / integrity 5/5; XSS probes inert; corrupt storage safe; 320px no overflow.

## Limits
Screen-reader timing, 200-400% zoom, reduced-motion, quota-exhausted storage, real CLS/LCP, SW install flow, prod gzip/headers, WebKit (cannot launch on host).

## Evidence index
- `evidence/04-modal-views-open.png`, `evidence/07-fail-abort.png`, `evidence/10-fail-slow-loading.png`
- `verify-findings.mjs`, `m1-clean.mjs`
- Scratch originals: `/home/frontstreet/.hermes/cache/scratch/token-audit/` (sweep.mjs, dynamic-sweep.*, run.mjs, raw.json, 15 evidence PNGs)

## Remediation order
A: L1+L2+tests. B: H1 trap+attrs+regression. C: L3 validation + init announce. D: M2 retry+busy+regression. E: L4 SW predicate + M3 safe headers. Gates: preflight per batch, full verify, dry release, go/no-go for --execute.
