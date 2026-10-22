# Release readiness review — `npm run release -- --execute`

**Target:** `token-signal-source` @ `74d3983` (wave9) on `main`
**Date of review:** 2026-10-20 (host clock 2026-10-22T00:5x UTC)
**Scope:** read-only. No edits, no commits, no deploy, no `release --execute`.
**Verdict: NO-GO.** The local verification gate (`scripts/verify.mjs`) fails on this tree, so
the release aborts at step 2 of `scripts/release.mjs` — before any upload. Two of the three
failures are deterministic (not flakes).

---

## 1. Verdict summary

`npm run release -- --execute` **will not succeed** on this tree.

`scripts/release.mjs:73` runs `scripts/verify.mjs` via `runLive`, which throws on a non-zero
exit. `scripts/verify.mjs:77` exits 1 when any suite fails. The full local verify was executed
during this review and returned **`verdict: "fail"`** with 3 red suites (24 suites, 611 s):

| Suite | Exit | PASS | FAIL | Crashed | Deterministic? |
|---|---|---|---|---|---|
| `check-screenshots` | 1 | 1 | 5 | no | **Yes** — fails identically solo and in the batch |
| `check-evidence` | 1 | 1 | 0 | **yes** | **Yes** — fails identically solo and in the batch |
| `check-polish` | 1 | 19 | 1 | no | **No** — a load-induced flake; passes 20/20 solo |
| all other 21 suites | 0 | — | 0 | no | green |

Because the abort happens at `scripts/release.mjs:73`, **no candidate is uploaded, no promotion
happens, and no receipt is written.** The deploy, the manifest, the receipt schema and the
allowlist were therefore audited statically (and the CLI's dry-run manifest was executed
read-only) rather than by a real release.

### The receipt would have been correct if the gate were green

Everything downstream of the failing gate was verified to be sound:

- The Vercel dry-run manifest was executed (`vercel deploy --dry --json`, the sanctioned
  pre-upload inspection from `AGENTS.md:166`) and returns **48 files** that match the repo's
  derived deploy set **exactly** — zero missing, zero extra. `.vercel/project.json` was
  byte-identical before and after.
- The CLI's `--json` flag is accepted by `deploy`, `inspect`, `promote` and `rollback` in
  v59.26.0 (`validateJsonOutput` in `chunk-D4MW3RDW.js` accepts both `--json` and
  `--format=json`). The `--format=json` → `--json` change at `scripts/release.mjs:76,92,112`
  is safe on this CLI version. `AGENTS.md:166` still documents `--format=json`; the two are
  equivalent in 59.26.0, but the doc and the script have drifted apart.
- The pinned CLI matches: `package.json:31` pins `vercel: 59.26.0`; `node_modules/vercel`
  is `59.26.0`; `node_modules/.bin/vercel --version` reports `59.26.0`.
- Auth is live: `vercel whoami` returns `frontstreet2020-4759` (the stored token's `expiresAt`
  had passed, but the CLI auto-refreshed it via the refresh token).
- `vercel inspect https://token-signal.vercel.app --json` returns the live production
  deployment `dpl_CiehTz2oRFwARSyPzkrgXZx23BVy` (READY, target `production`) — i.e. the
  current production is still the 2026-10-16 release, so nothing has been published from
  this tree.

---

## 2. Blockers

### B1 — `check-screenshots` fails on 5 of 6 baselines (deterministic)

**File:** `scripts/check-screenshots.mjs:81-83` (tolerance check)
**File:** `scripts/check-screenshots.mjs:14` (baseline dir)
**File:** `review/screenshots/*.png` (the baselines themselves)

Observed on HEAD `74d3983`:

```
FAIL ranking-dark-1440: 65737 changed / 41333 strong pixels of 1440000
FAIL ranking-light-1440: 65318 changed / 40534 strong pixels of 1440000
FAIL ranking-dark-390: 13763 changed / 2331 strong pixels of 329160
FAIL detail-dark-1440: 16073 changed / 1172 strong pixels of 1440000
PASS compare-dark-1440: matches baseline (changed 506, strong 0)
FAIL views-dark-1440: 26258 changed / 0 strong pixels of 1440000
```

The gate at `scripts/check-screenshots.mjs:81` fails when
`changed > total * 0.001 || strong > total * 0.0001`. These are 1–5 % of the frame — far
outside tolerance.

**Root cause — two independent contributors, both confirmed by bisecting the tree:**

1. **A Chromium upgrade invalidated the committed baselines.** The host's Chromium went
   `153.0.8010.52` → `154.0.8037.97` on 2026-10-13 and `154.0.8037.97` → `155.0.8059.84`
   on **2026-10-21 19:14** (per `/var/log/pacman.log`), i.e. *after* the last green verify
   (`qa/2026-10-16T06-49-07-011Z`, 6/6 PASS) and *before* the wave8/wave9 commits. The
   baselines in `review/screenshots/` were captured on 2026-10-15 under the older rasteriser.
   Proof: replaying the **last release's own tree** (`0698f00`) on the current host now fails
   3 of 6 — so the tree that shipped on 2026-10-16 no longer passes its own gate here.
2. **Wave5 (`9d22a7c`) changed the rendered output.** The `devin_pro::swe-2` detail row gained
   a second evidence link, and `app.js`/`views.js` changed in the same commit. Replaying the
   trees shows the failure count grow from 3 (at `0698f00`) to 5 (at `9d22a7c` and later),
   and the changed-pixel counts grow from ~15.7 k to ~65.7 k on `ranking-dark-1440`.

**Exact fix (orchestrator's call — both are needed):**
- Re-pin the baselines under the *current* Chromium: `npm run screenshots`
  (i.e. `node scripts/check-screenshots.mjs --update-baseline`).
  `scripts/check-screenshots.mjs:72-78` re-pins only in `update`/`init` mode and never
  creates a baseline implicitly, so this is an explicit, auditable action.
- `AGENTS.md:157` requires the refresh to be justified: record the changed-pixel bounding box
  confined to the intended region, plus two byte-stable re-runs. The wave5 evidence-link
  addition legitimately changes the detail modal, so the re-pin is justified — but the
  Chromium delta affects *every* scenario and must be stated as such in the commit message,
  otherwise a future reader will read the re-pin as "the UI was always like this".
- Do **not** loosen the tolerance at `scripts/check-screenshots.mjs:81`. `AGENTS.md:92` and
  `AGENTS.md:156` make the baselines fail-closed on purpose.

### B2 — `check-evidence` crashes on the Devin Pro evidence link (deterministic)

**File:** `scripts/check-evidence.mjs:50`
**File:** `data/downloads/adopted.json` (the `devin_pro::swe-2` entry)

```
AssertionError [ERR_ASSERTION]: The input did not match the regular expression
/^https:\/\/github\.com\/[A-Za-z0-9]+\/real-api-pricing\/blob\/5262576201a2d5b02c3cec79845ed85aecf97401\/data\//
Input: 'https://docs.devin.ai/admin/billing/usage'
    at scripts/check-evidence.mjs:50:10
```

The suite asserts that the **first** link in the Devin Pro SWE-2 evidence fold is the pinned
upstream-revision GitHub blob URL. The wave5 commit (`9d22a7c`, "S7 scheme-less evidence
links, 33→16 link-less, 847→935 links") added a vendor-documentation URL
(`https://docs.devin.ai/admin/billing/usage`) to that entry and placed it **first**, ahead of
the GitHub blob link:

| Tree | `devin_pro::swe-2` evidence URLs |
|---|---|
| `0698f00` (last release) | 1 URL — GitHub blob only → assertion held |
| `34fcb59` … `74d3983` | 2 URLs — **docs.devin.ai first**, GitHub blob second → assertion broken |

The exit code is 1 with **no `FAIL ` line**, so the runner classifies it as a **crash**
(`scripts/lib/qa.mjs:129-133` — a non-zero exit with no `FAIL` line is a crash, never a
zero-failure pass). The suite made no progress past line 50, so the 7 checks it would
otherwise run were never executed.

**Exact fix — pick one, and make the same change in the same commit:**
- **(a) Assert on the pinned link, not on the first link.** The intent of
  `scripts/check-evidence.mjs:50` is that the fold carries a link pinned to the upstream
  revision. Change it to search the fold's links for one matching the regex (e.g. collect
  `href`s and assert that at least one matches) rather than asserting on `.first()`. This
  preserves the actual contract — "the evidence includes an upstream-revision-pinned link" —
  and tolerates the additional vendor-documentation link the product now ships. Note that
  line 51 already asserts that *every* link in the fold is `target="_blank" rel="noopener
  noreferrer"`, so the extra link is already covered by that safety check.
- **(b) Reorder the data** so the GitHub blob link is first. This is a `data/downloads/
  adopted.json` change and would require re-running `scripts/write-integrity.mjs`
  (`data/integrity.json` carries the hash) and re-pinning the affected screenshot.

Option (a) is the smaller, more truthful change: the suite's contract is about the presence
of a pinned link, and the data change in wave5 was deliberate product work, not a defect.

### B3 — `check-polish` failed on a screenshot-capture protocol error (load flake)

**File:** `scripts/check-polish.mjs:364`

```
error: 'page.screenshot: Protocol error (Page.captureScreenshot): Unable to capture screenshot'
name: 'Page header keeps title left and actions right; presets align to the graph edge'
```

This one is **not** a code blocker: the same suite passes **20/20 solo** on the current tree
(verified by re-running it alone against a fresh server). The in-batch failure is a Chromium
screenshot-capture failure under host load — the batch ran with 24 suites and the host's
load average was 1.64/2.32/3.29 on 4 cores.

It is still a **release risk**: `scripts/verify.mjs` has a 12-minute total budget
(`scripts/verify.mjs:61`) and a 300 s per-suite hard budget (`:62`). The observed run took
611 s, so the budget is not the issue, but a loaded host can tip this suite over and abort
the release. `AGENTS.md:154-155` gives the standing guidance: don't trust the timing/screenshot
suites during a fan-out; let the host cool, and re-run solo or under
`systemd-run --user --scope --quiet -p CPUWeight=600 --` before concluding the code is broken.

**Not a blocker to fix in the tree. A chore for the orchestrator** (see §4).

---

## 3. Receipt schema review (Q4 fields)

The receipt writer is `scripts/release.mjs:160-173` (success path) and `:132-141` (rollback
path); the field helpers are in `scripts/lib/qa.mjs` and `scripts/lib/receipts.mjs`.

### Written and tested

| Field | Written at | Tested at |
|---|---|---|
| `targetedRemote` block (mode/set/checks/failed/crashed/hosts) | `scripts/release.mjs:172` | `tests/qa.test.mjs:53-71`, `tests/remote-suites.test.mjs:28-49` (the `buildTargetedRemote` / `summarizeRemoteRuns` helpers) |
| `crashed` classification (suite non-zero + no `FAIL` line ⇒ crash) | `scripts/lib/qa.mjs:74-81, 129-133` | `tests/qa.test.mjs:22-29` (`classifySuiteLog`), `tests/qa.test.mjs:31-51` (`summarizeRemoteRuns` crashed) |
| `verdict` / `head` / `load` in `summary.json` | `scripts/lib/qa.mjs:137-147` | `tests/qa.test.mjs:73-99` |
| `archiveCandidate` copies the frozen manifest into the receipt | `scripts/lib/receipts.mjs:7-11` | `tests/qa.test.mjs:130-145` |

### Written but never tested

| Field | Written at | Gap |
|---|---|---|
| `candidateManifest: 'candidate.json'` | `scripts/release.mjs:169` (success), `:138` (rollback) | No test asserts the receipt names the manifest, nor that the archived `candidate.json` exists at that path. The *copy* is tested; the *reference* is not. |
| `rolledBackTo` | `scripts/release.mjs:137` (rollback path only) | Never asserted by any test. Also note it is **absent from the success-path receipt** — see below. |
| `head` / `dirty` in `release.json` | `scripts/release.mjs:167` | `scripts/release.mjs:64-65` computes them; the receipt carries them; nothing tests the mapping. |
| `files: N` | `scripts/release.mjs:168` | Derived from `Object.keys(frozen).length`; untested against the dry-run manifest size. |
| `deploymentId` / `immutableUrl` / `aliases` / `previousDeployment` | `scripts/release.mjs:163-166` | No test asserts the shape, the alias list, or that `immutableUrl` is the *candidate* URL rather than the promoted alias. |
| `release.json` as a whole | `scripts/release.mjs:174` | **No test file exercises the release receipt at all.** `tests/release-receipt.test.mjs` — the file named in the review brief — **does not exist**; the nearest coverage is the helper-level tests in `tests/qa.test.mjs` and `tests/remote-suites.test.mjs`. |

### The `rolledBackTo` field: absent from the success receipt, and it is a real gap

`AGENTS.md:168` and the wave5 receipt contract say the receipt must carry the same
`targetedRemote` block either way — and it does (`:139` in the rollback path, `:172` in the
success path). But `rolledBackTo` is written **only** in the failure path
(`scripts/release.mjs:137`).

The S10 plan item (`review/plans/2026-10-16-59-skill-review-consolidation.md:79`) says the
gap is that *"`rolledBackTo` never in receipts"* — i.e. the receipt never records where a
rollback would land. The current code fixes that only for the failure case. In the
**success** case the receipt has `previousDeployment: previous.id`
(`scripts/release.mjs:166`) but no `rolledBackTo` field and no machine-readable rollback
target, so a consumer reading `release.json` cannot tell where to roll back without parsing
the human report (`scripts/release.mjs:185` mentions `vercel rollback <id> --yes` in prose
only).

This is **absent-but-plannable** and, per the brief, is reported, not implemented. The
minimal shape would be to add `rolledBackTo: \`https://${previous.url}\`` (the same expression
already used at `:137`) to the success receipt at `scripts/release.mjs:166`, plus a test in
the (currently missing) `tests/release-receipt.test.mjs` asserting it.

### Other receipt-integrity risks

1. **The rollback path reads `production/verification.json`, but the rollback verification
   writes to `rollback/`.** `scripts/release.mjs:139` reads
   `receiptDir/production/verification.json` via `remoteBlockFrom`. At that point the
   production verification has *failed*, and `scripts/verify-production.mjs:223` writes
   `verification.json` before exiting 1 (`:236`), so the file does exist. This is correct but
   fragile: `remoteBlockFrom` swallows a read error and returns an empty block
   (`scripts/release.mjs:40-41`), so a missing file silently yields
   `mode: 'skipped', set: [], checks: 0` rather than an error. A receipt that claims zero
   remote coverage is indistinguishable from one where the read failed.
2. **The `qa/` local-verification evidence is never archived.** `scripts/verify.mjs:68-75`
   writes `qa/<stamp>/summary.json` (with the Q4 `verdict`/`head`/`load` fields) and per-suite
   logs; `qa/` is gitignored (`.gitignore:14`) and is pruned. The receipt only archives
   `candidate.json` (`scripts/lib/receipts.mjs:7-11`). The prior receipts confirm this:
   `git ls-files review/release-2026-10-16-i18n-ten-locales/` lists 17 files and **no
   `summary.json` and no `candidate.json`** — `candidate.json` was only added to the receipt
   in wave5, and the last release predates wave5. `AGENTS.md:159` requires the suite log and
   `summary.json` to be copied into the receipt; that copy does not exist for the local gate.
3. **Suite `.log` files inside the receipt are silently dropped by the commit step.**
   `scripts/release.mjs:206` runs `git add <receiptDir> DEPLOYMENT.md`. `.gitignore:11` is
   `*.log`, and plain `git add` skips ignored files (verified in an isolated repo: only
   `verification.json` and `release.json` were staged; the `check-views.log` was dropped).
   So the candidate/production suite logs written by `runSuite`
   (`scripts/lib/qa.mjs:238-239`) into `receiptDir/candidate/` and `receiptDir/production/`
   will **not** be committed. The prior receipts *do* track `.log` files
   (`review/release-2026-10-16-i18n-ten-locales/targeted-remote/*.log`) — those were added
   in a separate manual commit (`1326cef`, "Record targeted remote verification"), not by
   `release.mjs`. `AGENTS.md:159` explicitly wants the logs preserved, so the release should
   use `git add -f` for the receipt, or the receipt should carry the logs under a non-`.log`
   name.
4. **The receipt directory name can collide.** `scripts/release.mjs:100` names the directory
   `review/release-<YYYY-MM-DD>-<topic>` using **UTC** (`toISOString()`), while
   `scripts/release.mjs:176,190` label the report and the `DEPLOYMENT.md` entry with the same
   UTC date. The local calendar date at the time of this review was 2026-10-21 local /
   2026-10-22 UTC, so a run tonight lands in `review/release-2026-10-22-<topic>`. A
   re-run on the same UTC day with the same `--topic` **overwrites the previous receipt
   in place** (`fs.mkdirSync(..., {recursive: true})` at `:101` succeeds on an existing
   directory) — the prior `release.json` is replaced with no warning. There is no
   `review/release-2026-10-22-*` yet, so a single run is safe, but pick a `--topic` and do
   not re-run the same topic on the same UTC day.

---

## 4. Pre-flight chores the orchestrator must do before releasing

1. **Fix B1 and B2 first** (re-pin the screenshots under Chromium 155 with the
   `AGENTS.md:157` justification; relax `scripts/check-evidence.mjs:50` to assert the
   *presence* of a pinned link rather than the first link's identity).
2. **Re-run `npm run verify` solo on a cool host** and confirm 24/24 green. The host was at
   load average 1.64/2.32/3.29 on 4 cores during this review; per `AGENTS.md:154`, let it
   settle (cap ~120 s) and re-run the timing/screenshot suites before trusting them. Do not
   treat B3 (`check-polish`) as a code defect — it passes 20/20 solo.
3. **Clear stale `qa/` scratch.** `qa/` holds **37** `qa/release-*` directories from earlier
   runs, all gitignored and never cleaned. `scripts/release.mjs:62` creates a *new*
   `qa/release-<stamp>` on every invocation, including the dry run, and nothing removes them.
   Remove the old ones (they are gitignored, so this is safe) or they will keep accumulating.
4. **No `qa/verify.lock` is present** — confirmed absent at review time, and the review's own
   verify run released it. `scripts/lib/qa.mjs:183-196` already handles a stale lock from a
   dead pid by removing it, so a leftover lock is self-healing; but note that a lock file left
   by a *live* pid aborts the run. If the release aborts mid-verify, delete
   `qa/verify.lock` before retrying.
5. **No server is squatting on the suite ports.** `ss -ltn` shows listeners only on
   60461 (hermes), 8317 (cli-proxy-api), 5355 (avahi/mDNS), 1716 (kdeconnect) and the
   systemd-resolved stub — **nothing on 3000 or 3001**, which are the defaults in
   `scripts/check-*.mjs` (`check-browser.mjs:9` etc.). `scripts/verify.mjs:28-30` picks a
   free ephemeral port via `freePort()` anyway, so no action is needed; there is no
   `python3 -m http.server` running to stop. Do not kill any of the listed processes.
6. **Untrack or ignore the 16 untracked working-tree files** before releasing, or accept that
   the receipt will say `dirty: true`. Currently untracked: `FINAL_plan.md`,
   `GLM_Second_Opinion(MERGED_WITH)plan.md`, `REFERENCE_SKILLS_REVIEW_PLAN.md`,
   `deepseek(MERGED_WITH)plan.md`, `deepseek_prompt(MERGED_WITH)plan.md` and
   `review/s3-i18n-lazy-load/` (11 files). None of them are in the deploy allowlist, so
   **none would ship** — but `scripts/release.mjs:65` will set `dirty: true` and the receipt
   and `DEPLOYMENT.md` entry will say "working tree frozen into the candidate"
   (`scripts/release.mjs:180`). The deploy set itself is unaffected (all 48 deploy files are
   tracked and unmodified — verified).
7. **The git author identity is correct**: `frontstreet <frontstreet.2020@gmail.com>` in
   `.git/config`, matching the Vercel requirement at `AGENTS.md:165` and the Vercel account
   (`vercel whoami` → `frontstreet2020-4759`, team `fspersonal` / `team_IeCxKfD8wcSDiBgBgNOeidrt`,
   matching `.vercel/project.json`). The receipt commit at `scripts/release.mjs:207` will
   therefore be authored correctly. Note `core.hooksPath` is **unset** — the `pre-push` gate
   in `.githooks/` is not active, and `scripts/release.mjs` commits but does not push, so
   this is not a blocker; run `npm run hooks` if you want the push gate back.
8. **`engines.node` is `">=20"`** (`package.json:33-35`), unchanged from the last release
   and inside Vercel's supported range. The local Node is **v26.11.1** while `.nvmrc` pins
   `26.10.0` — a drift, not a blocker, but `AGENTS.md:165` warns that `engines.node` must
   never be `>=26`; it is `>=20`, which is fine. The deployed build resolved to
   `nodeVersion 24.x` (from the live deployment's build config), so the range is being
   honoured.
9. **Use a distinct `--topic`** (e.g. `--topic wave9-release`) and be aware the directory
   name uses the **UTC** date — a run after 20:00 local on 2026-10-21 lands in
   `review/release-2026-10-22-<topic>/`.
10. **Consider `--targeted` over the full matrix.** `AGENTS.md:169` records that Vercel's
    mitigation challenges this client after ~2 000 requests per 10 minutes per alias, and the
    full remote matrix is 14 suites × 3 hosts. `--targeted` runs the curated four
    (`check-browser`, `check-compact`, `check-polish`, `check-views`) — and `check-views` is
    load-bearing (`AGENTS.md:168`), so it must not be dropped.
11. **`SUITE_DELAY_MS`** can be set to pace the remote suites (`scripts/verify-production.mjs:188`).

---

## 5. Deployment allowlist audit

**The allowlist is correct and the dry-run manifest matches exactly.** Verified by
executing the real `vercel deploy --dry --json` and by replaying the CLI's *own* ignore
engine (the `ignore@4.0.6` package bundled inside `@vercel/client`, with the CLI's default
ignore list plus this repo's `.vercelignore`):

- Real Vercel dry-run file set: **48 files**, `totalSize` 7 731 146 bytes.
- Repo-derived set (`scripts/lib/deploy-files.mjs:50-53`): **48 files**.
- **Missing: none. Extra: none.** The two independent derivations agree, so the
  manifest check at `scripts/release.mjs:78-80` will pass.

### The two dialects are equivalent *on this tree* — but not by construction

`scripts/lib/deploy-files.mjs:2-4` documents a deliberately simple dialect ("last matching
rule wins") while the CLI uses real gitignore semantics. Replaying the CLI's engine
confirmed the two agree here, but the repo's `isDeployedPath`
(`scripts/lib/deploy-files.mjs:24-32`) is a prefix match, not a gitignore matcher. The
specific difference that matters: `!/data` followed by `/data/vendor` in `.vercelignore`
denies `data/vendor/**` in the repo dialect via the later deny rule, and gitignore agrees
here — but gitignore also applies "cannot re-include a file if a parent directory is
excluded", which the simple dialect does not model. The current rules do not exercise the
difference (the deny rules are *after* the allow, never *before* it). Worth a comment, not a
change.

### Every `!` entry and the new wave files

`.vercelignore` (24 lines) allowlists: `index.html`, `app.js`, `app-core.js`, `model.js`,
`i18n.js`, `chart.js`, `views.js`, `providers.js`, `styles.css`, `favicon.svg`,
`manifest.webmanifest`, `sw.js`, `robots.txt`, `sitemap.xml`, `vercel.json`, `assets/`,
`data/`, `data/downloads/`, then denies `data/snapshots`, `data/UPSTREAM-LICENSE`,
`data/UPSTREAM-SOURCES.md`, `data/vendor`.

- **`app-core.js`** was added in wave8 and **is** allowlisted (`.vercelignore:5`) — correct.
  It is a real runtime dependency: `app.js` imports it (`from './app-core.js'`) and
  `sw.js` precaches `/app-core.js`. It ships. ✓
- **`views.js`** is allowlisted (`:9`) and imported by `app.js`. ✓
- **No wave 1-9 file is missing from the allowlist.** The new `docs/decisions/*`,
  `docs/plans/*`, `tasks/todo.md`, `review/plans/*.patch` and `review/s3-i18n-lazy-load/*`
  are internal and correctly excluded (the `/*` deny at `.vercelignore:1` covers them; there
  is no `!` entry for `docs/`, `tasks/`, `review/`, `qa/`, `scripts/`, `tests/`, `cli/` or
  `security/`).
- **No internal file can leak.** `package.json`, `.vercelignore`, `README.md`, `AGENTS.md`,
  `DEPLOYMENT.md`, `CHANGELOG.md` are all denied by the `/*` rule and absent from the
  dry-run set. `.env.local` is denied by the CLI's default ignore list
  (`.env.local`) *and* by the `/*` rule.
- The `data/` subtree is where the real risk lives: `data/snapshots/` (gitignored,
  `data/snapshots/` also denied), `data/vendor/` and the two `UPSTREAM-*` files are all
  correctly denied. `data/downloads/*.csv` and `adopted.json` **do** ship and are
  allowlisted via `!/data/downloads` — correct, they are the pinned derived-downloads pack
  the app links to.
- `scripts/preflight.mjs:97-102` and `tests/deploy-files.test.mjs:113-131` both assert the
  same contract, and **preflight passed** during this review (48 files, no leak).
- The `assets/` and `data/` entries have **no trailing slash**, as `AGENTS.md:164` requires.
  ✓

### The one allowlist-adjacent gap: the exclusion probes do not cover `scripts/` or `tests/`

`scripts/verify-production.mjs:117` builds the exclusion probe set as
`listRepoFiles(root).filter(file => !deploySet.includes(file)).slice(0, 120)` — the first
**120** non-deployed files in sorted order. With 1 984 files in the tree, that 120-file window
reaches only `review/release-2026-10-01-review/`. Measured coverage of the probe set:
`review/` 59, `docs/` 22, `cli/` 1, and **zero** for `scripts/`, `tests/`, `qa/`, `tasks/`
and `security/`. So a leak of `scripts/release.mjs` or `tests/*.test.mjs` would **not** be
detected by the exclusion probe. The `.vercelignore` allowlist makes a leak impossible today
(verified by the dry-run manifest), and the `/*` deny rule covers it — but the probe window is
too narrow to be an independent check. Worth noting; not a release blocker.

### The receipt directory and `review/` tracked-vs-ignored rules

- `review/` is **tracked** (1 676 files) and **not deployed** — it is not in the
  `.vercelignore` allowlist, and the dry-run set contains no `review/` path. `AGENTS.md:53`
  says "`review/` is not deployed". ✓
- `review/archive/` is gitignored (`.gitignore:18`); everything else under `review/` is
  tracked. `scripts/release.mjs:206` adds `path.relative(root, receiptDir)` — a path
  *inside* `review/`, so the new receipt is committed with the rest. ✓
- `qa/` is gitignored (`.gitignore:14`) — which is exactly why `scripts/lib/receipts.mjs`
  exists (to copy the frozen manifest out of `qa/` into the receipt before it is committed).
  ✓
- `scripts/release.mjs:100` writes the receipt under `review/`, and `DEPLOYMENT.md:192`
  links to it as `review/<dir>/release-report.md` — the link path matches the on-disk layout
  (verified against the prior receipts). ✓
- The `DEPLOYMENT.md` rewrite logic was simulated against the live file
  (`scripts/release.mjs:196-203`): the new "## Current production release" section is
  inserted at the top, the previous "## Current production release" is demoted to
  "## Previous production release", and the "## Release procedure" / "## Receipts index"
  sections are preserved. One current-release heading remains. ✓

---

## 6. Full external-command trace of `scripts/release.mjs`

Every command the script runs, in order, with its availability and destructiveness.

| # | Line | Command | Available? | Destructive? | Notes |
|---|---|---|---|---|---|
| 1 | 64 | `git rev-parse HEAD` | yes | no | read-only |
| 2 | 65 | `git status --porcelain` | yes | no | read-only; currently **non-empty** → `dirty: true` |
| 3 | 62-67 | `fs.mkdirSync(qa/release-<stamp>)` + write `candidate.json` | yes | writes to gitignored `qa/` | Leaves a scratch dir on every run (37 already exist) |
| 4 | 72 | `node scripts/preflight.mjs` | yes | no | **PASSED** in this review: syntax ×53, 30 test files, `COVERAGE OK — 99.80% lines / 89.94% branches` (floors 99.46 / 85.90), data + integrity (6 files) OK, `deploy allowlist (48 files)` OK, no whitespace errors |
| 5 | 73 | `node scripts/verify.mjs` | yes | no | **FAILS** → throws → release aborts here. See §1 |
| 6 | 76 | `node_modules/.bin/vercel deploy --dry --json` | yes (v59.26.0) | no (dry) | **Verified working**: 48 files, manifest matches exactly. Uploads nothing; `.vercel/project.json` unchanged |
| 7 | 92 | `node_modules/.bin/vercel deploy --prod --skip-domain --yes --json` | yes | **YES — creates a real production deployment** | Not reached. `AGENTS.md:166` says CLI 60 returned "Not authorized"; the pin is 59.26.0, which `whoami` confirms is authenticated |
| 8 | 105-109 | `node scripts/verify-production.mjs --candidate <url> --output <receipt>/candidate [--suites\|--targeted]` | yes | no (network reads) | Not reached |
| 9 | 112 | `node_modules/.bin/vercel inspect https://token-signal.vercel.app --json` | yes | no | **Verified working**: returns the live `dpl_CiehTz2oRFwARSyPzkrgXZx23BVy`. Note `previous.url` is the *deployment* URL (`token-signal-d0lp2znux-fspersonal.vercel.app`), so `rolledBackTo` at `:137` is that URL, not the alias |
| 10 | 113 | `node_modules/.bin/vercel promote <candidateUrl> --yes` | yes | **YES — moves the production alias** | Not reached. `vercel promote --help` confirms the `-y, --yes` flag exists |
| 11 | 117-123 | `node scripts/verify-production.mjs --base … --extra … --output <receipt>/production [--suites\|--targeted]` | yes | no (network reads) | Not reached |
| 12 | 126 | `node_modules/.bin/vercel rollback https://<previous.url> --yes` | yes | **YES — reverts production** | Not reached (failure path only). `isValidName` blacklists `:#?&@%+~` — a URL is accepted |
| 13 | 127-131 | `node scripts/verify-production.mjs --base … --output <receipt>/rollback` | yes | no | Not reached |
| 14 | 206 | `git add <receiptDir> DEPLOYMENT.md` | yes | stages files | **Drops `*.log` files** (`.gitignore:11`) — see §3 risk 3 |
| 15 | 207 | `git commit -m "Record production release: …"` | yes | **YES — commits** | Author identity correct. `.githooks/pre-push` is *not* active (`core.hooksPath` unset) and this is a commit, not a push |

`vercel` is invoked via `path.join(root, 'node_modules', '.bin', 'vercel')`
(`scripts/release.mjs:45`) — the pinned local binary, not `npx`. The CLI's own
`engines.node` is `>= 18`; the local Node is v26.11.1 and the CLI runs fine on it.

**JSON stdout purity:** every human-readable CLI message goes to **stderr** — the output
manager is constructed as `new Output(process.stderr, …)`
(`node_modules/vercel/dist/chunks/chunk-EWWFNMPZ.js`), and the JSON payloads are written
explicitly to `client.stdout`. `scripts/release.mjs:47-51` captures stdout only and
`JSON.parse`s it, so this is correct. Verified live for both `deploy --dry --json` and
`inspect --json`.

**The `--json` vs `--format=json` change:** `scripts/release.mjs:76,92,112` switched from
`--format=json` to `--json` in wave8 (`60824ba`). `validateJsonOutput` in v59.26.0 accepts
either, and both were exercised live in this review. However, `AGENTS.md:166` still documents
`--dry --format=json` and `AGENTS.md:165` still says "`vercel deploy --format=json` wraps
results as `{status, deployment:{id,url}}`" — the doc should be updated to match the script
(cosmetic, but the doc is what the next operator reads).

---

## 7. What could NOT be verified without running the release

Everything below is downstream of the failing local gate, and this review was read-only:

1. **That the upload, promotion and alias proof actually succeed.** Steps 7-11 of
   `scripts/release.mjs` were never executed. The dry-run manifest was verified, but a real
   upload to `fspersonal/token-signal` and a `vercel promote` were not attempted.
2. **That the receipt is written and committed with the expected contents.** No receipt
   directory was created. The receipt *shape* was audited statically and the `DEPLOYMENT.md`
   rewrite was simulated against a copy of the live file, but no `release.json` /
   `release-report.md` was produced.
3. **The remote suite results.** No remote suite ran against a candidate or against
   production. The `targetedRemote` block's *population* (checks, failures, crashes, per-host
   results) is therefore unverified end-to-end — only its shape and its helper logic are
   tested. `check-views` ownership of the confidence-toggle/density paths
   (`AGENTS.md:168`) could not be exercised.
4. **The production header / compression / integrity assertions.**
   `scripts/verify-production.mjs:135-163` (nosniff, Referrer-Policy, HSTS, CSP-report-only,
   `must-revalidate`, no `immutable`) and `checkIntegrity` (`:64-79`) were not run against a
   live host.
5. **The exclusion probes against a live host.** The 120-probe window was computed
   statically; no 404 assertion was made against production.
6. **The rollback path end-to-end.** `vercel rollback` was not invoked, so the failure-path
   receipt (`:132-141`) and its `rolledBackTo` value were not exercised.
7. **Whether the receipt's `git add` + `git commit` succeeds** on a receipt that contains
   `*.log` files. The staging behaviour was reproduced in an isolated repository, not on the
   real receipt.
8. **Whether `vercel deploy --prod --skip-domain` uploads the same 48 files** the dry run
   reports. The dry run and the real upload share the same file-collection code path
   (`inspectDeploymentFiles` / `buildFileTree`), so the risk is low, but it is unproven here.
9. **The Vercel mitigation / challenge budget** (`AGENTS.md:169`) was not tested — no request
   burst was generated.

---

## 8. Recommendation

**Do not release.** The tree is close — the manifest, the allowlist, the CLI contract, the
auth, the receipt schema and the `DEPLOYMENT.md` rewrite are all sound — but
`scripts/verify.mjs` is red on two deterministic suites, and `scripts/release.mjs:73` will
abort the run before it uploads anything. The cost of proceeding is a wasted candidate
deployment; the cost of the red gate being ignored is a receipt that claims a verification
that never passed.

**Minimal path to green:** fix B2 (one assertion, `scripts/check-evidence.mjs:50`) and B1
(re-pin the screenshot baselines under Chromium 155 with the `AGENTS.md:157` justification),
re-run `npm run verify` solo on a cool host, then release with
`npm run release -- --execute --targeted --topic <distinct-slug>`.

**Follow-ups worth filing separately (not release blockers):** add the missing
`tests/release-receipt.test.mjs` to assert the receipt shape, the `candidateManifest`
reference and `rolledBackTo`; widen the exclusion-probe window beyond 120 files so
`scripts/` and `tests/` are actually probed; archive the local verify `summary.json` and
suite logs into the receipt; make `git add` in the receipt commit include the `*.log`
evidence; and teach `scripts/release.mjs` to refuse to overwrite an existing receipt
directory.
