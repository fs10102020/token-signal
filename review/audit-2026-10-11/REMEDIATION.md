# UI audit 2026-10-11 — implementation record

Scope: `/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source`. Findings and evidence: `AUDIT.md` (same directory).

## Remediation implemented (working tree; local commits per batch)

| ID | Change | Files |
|----|--------|-------|
| L1 | `precise()`/`usdLabel()` return `—` for null/empty/non-finite instead of `$NaN`/`$Infinity` | `model.js:17,19`; regression `tests/model.test.mjs` ("currency labels never leak null, NaN or Infinity") |
| L2 | `esc()` around `planColor()` in the chart key, split gradients and the overlap list | `app.js` (three sites) |
| H1 | Tab focus trap on `#modal` + `role="dialog" aria-modal="true"`; regression added to `check-a11y` ("keyboard: modal traps Tab focus inside the dialog") | `app.js` (`#modal` keydown), `index.html:71`, `scripts/check-a11y.mjs` |
| L3/M1 | Loading affordance shown in `#page-label` (`Loading pricing snapshot…`), the exact `/Loading/` contract `check-data-refresh` already waits on. **Cold-load live-region announcement was NOT added**: `check-final-review` encodes "Results status is initially silent" and asserts the debounce emits exactly one mutation — the audit's suggested `announceResults()` on init contradicted the approved behavior, so it was reverted and the audit suggestion withdrawn. | `app.js` init |
| M2 | `aria-busy` on `#ranking-body`/`#scatter` during fetch (set and cleared on both paths); visible retry button (`#load-retry`, click = reload) in the error state; recovery regression added to `check-data-refresh` ("A transient data failure offers an in-place retry that recovers the ranking"). Loading text moved out of `#load-status` so the alert region's first paint is only ever a real error. | `app.js` init/catch, `scripts/check-data-refresh.mjs` |
| L4 | Service worker runtime-caches `/assets/` (predicate OR'd into the put; no `addAll` change) | `sw.js:62` |
| M3 | +HSTS, `X-Frame-Options: DENY`, `Permissions-Policy`; `Cache-Control: max-age=0, must-revalidate` for `/sw.js` and `/index.html` | `vercel.json` |

Standalone rebuilt via `python3 scripts/build-standalone.py` after every runtime change (final rebuild after the M1 revert).

## Verification evidence

- `npm run preflight` OK after every batch (32 syntax files, unit tests, data + integrity, allowlist). `node --test tests/model.test.mjs` 43/43.
- Targeted runs against the final tree (serial, `http://127.0.0.1:3891`):
  - `check-final-review` PASS (9 checks) — the init-announce revert restores its "initially silent" contract.
  - `check-a11y` PASS (12 checks, +1 new modal-trap check; 0 axe serious/critical).
  - `check-data-refresh` PASS (all checks including the new retry-recovery block).
- Full `npm run verify` at 13:20Z (final tree minus the init-announce revert): 15/17 suites ok — `check-browser`, `check-a11y`, `check-engines`, `check-chart`, `check-connections`, `check-float-card`, `check-redesign`, `check-polish`, `check-data-refresh` (11 PASS, page-label fix confirmed), `check-compact`, `check-topbar-presets`, `check-views`, `check-offline`, `check-screenshots`; `check-final-review` failed on the init announce (fixed by the revert, re-verified); `check-performance` and `check-motion-performance` failed under host load.
- Earlier full verify at 12:40Z: `check-data-refresh` failed because the loading text lived in `#load-status` (the tampered-manifest assertion reads it); fixed by moving the affordance to `#page-label`.

## Performance/motion failures: environment, not the patch

- Host was at load ~4.4–5.6 on 4 cores (Hermes desktop, Plasma, chrome); the 12:40Z verify ran 2.1× longer than the day's passing runs (~1089s vs ~500s).
- Control experiment: a pristine `HEAD` worktree (`36e03c5`, none of these changes) under the same conditions fails worse — `chart 217.9ms` vs the patched tree's `183.5ms`; LCP 1620 vs 1616; CLS identical (0.0245).
- The same suites show the same failure family on runs before any change (07:39Z `dock settle 943ms`, 07:51Z `p95 frame 949.9ms`) and pass clean on quieter runs (08:06Z: p95 16.7, settle 354, throttled taskMs 160.1 → MOTION OK; chart 51.4ms → PERFORMANCE OK).
- CLS on both trees matches the historical 0.0245 exactly on re-runs.

Conclusion: performance/motion suite failures track ambient CPU contention, not the remediation. Re-run when the desktop load is low for a green receipt.

## Dry release outcome (2026-10-11, candidate `b1bb335`, frozen clean)

- `npm run release` (dry) completed legs 1–2, then aborted at the local-verify gate (`release.mjs:56`): 14/17 suites green, 188 checks passed; failures confined to `check-performance`, `check-motion-performance` (proven environmental — pristine HEAD worktree fails worse under the same host load) and one non-reproducing `check-float-card` throw-physics flake (18/18 PASS on solo re-run; float-card code untouched by this change).
- Leg 3 (Vercel dry-run manifest parity) verified manually against the frozen `qa/release-2026-10-11T13-48-20-012Z/candidate.json`: frozen 40 files vs dry 40 files, missing [] extra [] — candidate files match dry manifest exactly. `npm run preflight` green on the same tree.
- `npm run release -- --execute` NOT run: it uploads, promotes, and only rolls back on post-promotion failure. Requires explicit user go/no-go.
