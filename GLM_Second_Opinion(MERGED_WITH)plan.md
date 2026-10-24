## Second opinion: the plan holds up

I re-verified every load-bearing claim in plan.md and DeepSeek's ten answers against the repo, read-only (~40 cited file:line sites, plus computed metrics). The evidence base is unusually accurate — **three corrections found, zero overturned claims**:

| Claim | Verification |
|---|---|
| M1 perf-budget blind spot | Confirmed exactly: gate sums 85,073 gz over 5 listed files vs true 270,891 gz vs 250,000 budget — but that's **+8.4%**, not +9% |
| M2 duplicate fetch | Mechanism confirmed; cost is **+163 KB gz** (points 131 + meta 33), not +209 KB (that figure belonged to the SW brotli reload in Q7) |
| M5 preflight gaps | Confirmed, and worse than stated: `:89` required list omits providers.js, i18n.js, both catalogue versions, board-configurations.json, adopted.json — all deployed today |
| M7 standalone corruption | Confirmed byte-for-byte: four corrupted strings ship in `token-signal.html` (e.g. *"There is no chart to in this view."*); the `:29` share-guard replace target no longer exists in app.js |
| M3/M4/M6/M8, T1/T3/T5, I1-I4, U2/U5, Q1/Q4/Q5/Q6, and all 10 of DeepSeek's decision bases | All confirmed (T5 exactly: `morphBudgetMs:300` declared, literal `<=360` enforced at `:116`, 320 ms shipped; ru plurals genuinely wrong grammar; Inter genuinely never shipped; devin promo genuinely the only one; both CSP `connect-src` hosts are live fetch targets; contrast recomputed 1.67:1/1.49:1) |

**On DeepSeek's decisions: I concur with all ten.** Two imprecisions noted (the "+209 KB" figure above, and the toolbar grid is `repeat(4,minmax(0,1fr))` at styles.css:66, not "4×1fr+92px" — recommendation unaffected). One caveat I added: flipping CSP report-only → enforcing later must deliberately supersede the skill's "never enforce on this markup" pitfall, not just ride a clean cycle.

## What changed in plan.md (per your choices)

- **Header**: Status FINAL with review provenance; headline corrected to +8.4%.
- **P0 block**: every M-item now tagged [VERIFIED] with the measured numbers.
- **New DECISION RECORD**: your two signatures (push-as-backup as its own wave with hygiene + policy reconciliation preconditions — premises all verified: private remote, 134 unpushed, gh repo scope, codex branch 0-ahead; toolbar look-not-size); six concurred DeepSeek decisions ungated; **three still open: Inter, i18n acceptances, U2 label copy** — marked "do not start without sign-off."
- **Wave split updated to 8 waves**: P0 integrity → docs/skill truth (incl. AGENTS push-policy reconciliation) → push wave → i18n defects → RTL Tier-1 → assertion hardening → fee-chip + toolbar (+ CSP slice) → Q-batch. Waves 1-3 need no further answers.
- Also patched the token-signal skill's Current State so future sessions know the backlog is final and that **the never-push rule stands until the push wave actually lands its reconciliation**.

Repo untouched: `git status` shows only the four untracked files, HEAD still `1326cef`. One bookkeeping note: `deepseek_prompt.md` actually contains the consolidation's completion summary rather than the question list — DeepSeek's ten answers map to the plan's own line-148 question list, so nothing is missing.

Waves 1-3 are ready to commission whenever you want execution started; the three open items only gate later scope.
