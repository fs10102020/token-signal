# Token Signal agent guide

Working guide for the repository rooted here. The user's current instructions override anything below.

## Start here

- Read `README.md` for the product and data model, `DEPLOYMENT.md` for the current release and receipt index, and `docs/` for feature, privacy, keyboard, accessibility and data-update documentation.
- Before planning new work, read `docs/plans/README.md` and the backlog it indexes; start from `docs/plans/template.md`. Check `tasks/todo.md` for what is already in flight.
- Check the branch and `git status --short` before editing. This checkout can contain uncommitted or untracked work; preserve it and never reset, clean or overwrite unrelated changes.
- Prefer small changes compatible with the static application. Do not add a framework, build system, runtime dependency or global tool installation without a concrete need.
- Make the requested change first; add a focused regression for a demonstrated defect; complete the relevant checks; then report. State material assumptions and distinguish local validation from production verification.
- Give commands that work in Fish as well as Bash (`env NAME=value command`, one command per step).

## Project map

| Path | Responsibility |
| --- | --- |
| `index.html` | Page structure, controls, dialogs and accessible markup |
| `styles.css` | Theme tokens, layout, responsive behavior and chart styling |
| `app.js` | Rendering, chart event handling, dialogs, refresh, sharing, downloads and the floating card |
| `app-core.js` | Pure helpers extracted from the explorer (unit-tested) |
| `app-pip.js` | Floating statistics card: drag momentum, docking and morph |
| `app-detail.js` | Detail-dialog note composition (pure) |
| `model.js` | Data validation, normalization, benchmark registry, filtering, ranking, URL state and CSV |
| `chart.js` | Frontier chip placement, floating hover-label physics/selection and directional keyboard navigation |
| `i18n.js` | Locale runtime: interpolation, plurals, DOM hooks, document language/direction and the inline English dictionary |
| `i18n/<code>.js` | The other eleven locale dictionaries, imported on demand (one chunk per language) |
| `views.js` | Saved views and watchlist (pure helpers) |
| `providers.js` | Device-local provider-file import, validation and merge |
| `sw.js` | Offline release cache (hosted edition only) |
| `data/meta.json` | Pricing revision, benchmark versions, reviewed mappings and provenance |
| `data/points.json` | Adopted upstream pricing snapshot |
| `data/aa-catalogue*.json` | Versioned benchmark catalogues |
| `data/integrity.json` | Data hash manifest (checked before first render) |
| `assets/` | Bundled logos and public assets |
| `scripts/` | Preflight/verify/release pipeline, data tooling and browser check suites |
| `tests/` | Node unit tests |
| `security/` | Dependency audit baseline and policy; not deployed |
| `review/` | Release receipts, review evidence, plans and screenshot baselines |
| `docs/plans/`, `review/plans/` | Committed plans, the plan template and the plan index |
| `tasks/todo.md` | Short open-items register; detail lives in a plan |

Serve this directory, not its parent. `../token-signal.html` is a separate standalone build, not the Vercel deployment source.

## Plans and task tracking

- Committed plans live in `docs/plans/` (product, feature and architecture) and `review/plans/` (review, spike and implementation evidence). `.hermes/plans/` is disposable scratch: gitignored, pruned, and never the only copy. Promote a plan before implementation starts.
- Start from `docs/plans/template.md`. Required sections: **Scope** (in and out), **Dependencies**, **Checkpoint** (the go/no-go gate before coding) and **Acceptance** (observable criteria with commands and expected results). Then tasks, verification, risks/rollback and a status log.
- Name plans `YYYY-MM-DD-slug.md`; open with `Status:` and `Base:`; update the status log as work lands. Add the plan to the index in `docs/plans/README.md`.
- `tasks/todo.md` is the short open-items register: in flight, waiting on a decision, next. Do not duplicate a plan's task table there.
- A plan that changes runtime behavior, data or a contract is committed before the code lands. A docs-only plan may land with its change.
- Raw review inputs and machine-local transcripts are not plans; cite their conclusions from the committed record instead of committing the transcript.

### Plans and review evidence

- New durable review plans are tracked in `review/plans/` named `YYYY-MM-DD-<slug>.md` (date first, hyphenated); `review/` is not deployed. The older `review/plans/light-theme-2026-09-28.md` keeps its historical name.
- New machine-local plans use `YYYY-MM-DD_HHMMSS-<slug>.md` under `.hermes/plans/` and stay untracked. Do not add new root-level `*plan*.md` files; scope and synthesis documents there are scratch, not repo plans.
- Review-scope documents are not implementation plans and stay untracked unless the owner promotes one.

## Data and economics invariants

- Pricing comes from Fei2411/real-api-pricing; read `data/meta.json` for the adopted revision — never assume documentation is current. Inspect with `npm run data:diff`; adopt only a reviewed 40-hex commit with `--write` (see `docs/data-update.md`).
- Transactional refresh: older or malformed snapshots, unknown benchmark transitions and unreviewed offers must not silently replace a working dataset.
- Keep benchmark versions separate. Intelligence and Coding scores are different measures; never fill a missing score from another version or fuzzy-match model names into unsupported configurations. Preserve archived catalogues, exact tested configurations and inferred-alias warnings.
- The subscription seller/provider is distinct from the model's developer/company; preserve both identities in filters, artwork, details, comparisons and exports.
- Allowances within one subscription can be alternative uses of a shared pool — never add them as independent benefits. Preserve workload, cache assumptions, allowance period, currency conversion and confidence.
- Midpoint is the default GLM scenario; peak/off-peak and MiMo night rates stay opt-in. Keep eligibility, dates, regions and data-sharing requirements consistent across filters, details, comparison and CSV.
- Unmetered promotions keep their fee and source convention but are excluded from finite-rate value tiers, the frontier, lowest-cost summaries and numeric comparison winners.
- Annual prices are monthly equivalents requiring upfront payment, not introductory discounts. No verified introductory discount exists; the Introductory preset intentionally reports an empty state.
- API price evidence dates describe pricing sources, not measured allowances. Keep the pricing snapshot date separate from allowance evidence dates.

## UI and regression invariants

The `scripts/check-*.mjs` suites encode the approved layout and behavior; keep them green and never weaken assertions to get a pass. Key rules:

- Keep the default view concise; do not restore repeated explanatory subheadings or footnotes (details belong in Methodology or offer details).
- App bar: sticky 52px, wordmark + title left, `Filters` / `Views` / share / refresh right. It never wraps or changes height; below 430px the title truncates to `Token Signal` and the four actions go icon-only. The one-row footer carries brand, Methodology, Data, Device, appearance and the snapshot date.
- Chart: fixed data points; hover highlights, click/tap or keyboard selects into a stationary panel below the plot. Label modes: None (default), static Frontier chips with dashed connectors, and All — floating chips that trail the mouse or an 8px touch drag with spring/repulsion physics (the only sanctioned per-frame loop; it clamps inside the plot, stops itself when settled, and shows a persistent touch dot plus a lock/unlock button seated inside the plot's lower-right corner). Legacy `labels=nearby`/`labels=all` links migrate to None.
- Floating statistics card (only at >=761px and >=4:3): PiP drag with momentum, release-only docking (>=24px past a horizontal edge after moving toward it), device-local position under `ts-stats-card`, keyboard-operable tab. Docking/undocking never scales or reflows content — slide + clip-path window + content blur/fade, chevron pops in late, and the whole choreography runs both ways. Keep the base `.stats-dock { display:none }` so narrow layouts never render it.
- Ranking header: title with sort and the view trigger beside it, simplified `Value: ● Great ● Okay ● Poor` legend right-aligned, controls centered on phones. Model names keep the value-grade colors (`--ok`/`--warn`/`--bad`, neutral when unmetered); the effective-cost value stays plain.
- Controls belong to four documented families (buttons / inline-ghost / chips-segments / selects-inputs) with token radii (`--radius-*`) and the `--control` floor (40px fine pointer, 44px coarse/<=760px), plus the documented phone chart-header 32px exception. Chip-shaped controls keep two distinct selection roles; do not collapse them into one visual language:

  | Role | Controls | Hover | Selected |
  | --- | --- | --- | --- |
  | Action | explorer toolbar (`.toolbar .button`: Filters / Views / Share / Refresh) | Accent text only over the resting line border | None — these are one-shot actions, not toggles |
  | Toggle | quick views and active filters (`.chip`), watch toggle, label lock, colour-key toggles (`.key-item`) | Accent outline and/or accent text, optionally over `--tint` | Accent outline (full or the soft mix used by plot chrome) and/or accent text; the outline is the on/off signal |
  | Segment | measure switch (`.chart-tabs button`), fee bands (`.fee-band`), budget presets (`.budget-presets button`) | Accent text only | `--tint` fill + 600 text with a transparent border; the fill is the one-of-N signal |

  Segment chips share `--radius-xs`, one hover/active rule and the `--control` floor (40/44); toolbar actions borrow that chip-scale face (intrinsic width, `--radius-xs`, 11px, 2px/8px padding) but keep button semantics — line border at rest, accent text hover, no selected state. Toggle chips keep their own radii and dense sizes. Hover must not add an accent border to a segment chip: its selected state drops the border, so that would invert emphasis exactly when the chip is chosen.
- Hidden-scrollbar strips (`.quick-views`, `.active-filters`, `.value-legend`) stay mouse-operable: wheel/drag pan while they overflow, edge fades mark overflow, touch/pen keep native panning.
- Footer: one compact desktop row in document flow (brand, navigation, appearance, sources); catalogue downloads live in the Score coverage modal.
- Saved views and the watchlist are device-local (`ts-views`, current version 2; version-1 records migrate on read) and never enter share URLs; imports are validated before storage is replaced. Sharing writes `v=1` links; links over 8,000 characters fall back to a view-file export.
- Service worker: cache name derives from the data hashes; the whole release installs before activation; shell files revalidate in the background; never register a worker in the standalone edition.
- Screenshot baselines live in `review/screenshots`; refresh only with `npm run screenshots` after an intentional UI change. Selecting or clearing chart content must not shift the plot.
- Timing and screenshot baselines (`review/performance-baseline.json`, `review/motion-baseline.json`, `review/screenshots/`) are fail-closed: a check run never creates a missing baseline — it exits 1 and names the file — so a lost baseline cannot silently re-pin the gate. Create a missing baseline deliberately with `--init-baseline`; `--update-baseline` re-pins an existing one and never creates.

## Definition of done

A change is done only when every line below holds; a report that skips one says
which and why.

- The behaviour lives in the runtime files, not only in a plan, a test or a
  receipt.
- A demonstrated defect gets a focused regression; a new UI rule gets a suite
  assertion that can actually fail.
- `npm run preflight` passes. `npm run verify` passes whenever HTML, CSS, JS,
  data or assets changed; a docs-only change needs link/path/command checks and
  `git diff --check` instead.
- The standalone is rebuilt and `tests/build-standalone.test.mjs` passes after
  any runtime edit.
- An intentional visual change carries refreshed baselines with a localization
  proof (`review/baselines-<date>.md`) and a note separating browser churn from
  the code delta.
- Every count, command and file list a doc quotes matches the code, and
  `CHANGELOG.md` names the release.
- The work is committed under a message naming its plan item; nothing needed to
  reproduce it is left only in `~/.hermes/cache/scratch` (pruned at 24 h).

## Local validation

No package installation or build is required to serve the site:

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

- `npm run preflight` covers syntax, unit tests with an advisory coverage report, data/metadata/integrity validation, whitespace and the deploy-allowlist check.
- `npm run audit` covers the dependency tree: the production tree must stay at zero advisories, and every dev-only advisory must match `security/audit-baseline.json` (see `security/README.md`). It needs the npm registry, so CI runs it after `npm ci` while preflight stays offline. `npm run audit:update` rewrites the baseline and is a reviewed dependency change, never a way to silence an unexplained failure.
- `npm run test:coverage` enforces the recorded 99.46% line / 85.90% branch floors for the unit-tested runtime modules; preflight runs the same measurement with `--advisory`, so only a direct coverage run fails the ratchet.
- `npm run hooks` points Git at the committed `.githooks/`; the pre-push hook runs `npm run preflight`. Bypass a push only deliberately with `SKIP_PREFLIGHT=1` and say so in the report; never bypass a release push.
- `npm run verify` rebuilds the standalone and runs the 23 browser suites serially under an exclusive lock; artifacts land in `qa/`.
- `qa/<stamp>/summary.json` records the run `verdict`, git `head`, host `load` (1/5/15-minute averages plus CPU count) and a per-suite `crashed` flag. A suite that exits non-zero without printing a `FAIL` line is `crashed` — the table prints `CRASH` and the run exits non-zero rather than reporting a zero-failure pass. Every suite log starts with a `# suite=… run=… target=… head=…` header so a copied log still names its code and host.
- Run browser suites serially on this host. Use the existing Playwright installation and `/usr/bin/chromium`; `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` accept alternate locations. Give individual runs a fresh `QA_OUTPUT` outside the public package.
- `TEST_URL` selects a local or deployed target; `LIVE_REFRESH=1` exercises the real upstream refresh separately from mocked failure paths.
- Rebuild the standalone (`python3 scripts/build-standalone.py`) after any HTML/CSS/JS/data/asset change and check it in the general and chart suites.
- Adding a runtime file is a six-place change: the `.vercelignore` allowlist, the `sw.js` `RELEASE_FILES` list, the standalone build's file set, the pinned `RELEASE_FILES` in `tests/sw.test.mjs`, the syntax/required/text lists in `scripts/preflight.mjs`, and `codeFiles` in `scripts/check-performance.mjs`. Nothing cross-checks the last two, so an omission passes silently. Prefer extending an existing module.
- i18n dictionary changes: edit English first, then run `npm run i18n:check` and `node --test tests/i18n.test.mjs`. `npm run i18n:stats` reports the payload; reviewed locale JSON merges with `node scripts/i18n-tool.mjs merge <locale> <file.json> --write`. Full workflow: `docs/i18n.md`.
- The locale dictionaries live in `i18n/<code>.js`, one chunk per language, and are fetched on demand; `i18n.js` carries the runtime plus the inline English dictionary ([ADR-0010](docs/decisions/0010-i18n-lazy-load.md)). `scripts/split-i18n.mjs` owns that layout: `--check` verifies the checked-in chunks, `--split` regenerates them from a monolithic dictionary and `--join` rebuilds that dictionary. `npm run i18n:check` runs the layout check, so a chunk that drifts from the canonical split fails the fast gate. The chunks are deliberately **not** in `sw.js` `RELEASE_FILES` (the worker fetches them network-first and caches them on first use) and **not** in the static first-load graph; `scripts/check-performance.mjs` fails if a chunk ever joins that graph.
- For UI defects, reproduce the reported viewport/scroll state, add a regression that fails before the fix, and measure at desktop, tablet, 320/390px and enlarged text. Do not weaken assertions.
- Documentation-only changes need link/path/command checks (including relative Markdown links resolving) and `git diff --check`, not another full browser run.
- Stop only servers/processes you started for the task.

### Debugging a failing suite

The `scripts/check-*.mjs` suites are plain ESM and run directly under Node, so `node inspect` attaches without sourcemaps. Prefer one suite over a full runner:

```sh
python3 -m http.server 3000 --bind 127.0.0.1          # terminal 1
env TEST_URL=http://127.0.0.1:3000 QA_OUTPUT="$PWD/qa/manual" \
  node --inspect-brk=127.0.0.1:9229 scripts/check-score-labels.mjs   # terminal 2
node inspect -p <pid>                                 # terminal 3; PID from: pgrep -f check-score-labels.mjs
# debug> sb('check-score-labels.mjs', <line>); cont; repl
```

- Detach before the suite finishes: an attached CDP client keeps a completed child alive, `runSuite` (`scripts/lib/qa.mjs`) resolves on `close`, and the 900 s watchdog then kills it — a fully green suite is recorded as a false `CRASH` (non-zero exit with no `FAIL` line).
- `node inspect` breakpoint lines are 1-based; raw CDP `lineNumber` is 0-based. `sb('functionName')` is the stable form when lines move.
- Attach mid-run: get the PID with `pgrep -f check-browser.mjs`, then `kill -SIGUSR1 <pid>`, then `node inspect ws://127.0.0.1:9229/<uuid>`. Node does not auto-increment child ports, so for multiple targets spawn with `--inspect-brk=0` (or set `--inspect-port=0` before a later SIGUSR1 attach).
- `env NODE_OPTIONS='--inspect-brk=0' npm run verify` gives each child an ephemeral port logged as `Debugger listening on ws://…` in `qa/<stamp>/<suite>.log`; the parent also pauses and the watchdog still runs, so use this only when the runner is the suspect.
- `check-performance`, `check-motion-performance` and `check-screenshots` fail closed on missing baselines; never pass `--init-baseline`/`--update-baseline` during a debug run.
- Page-level inspection reuses `page.context().newCDPSession(page)` for Performance/Emulation/Network/Input/DOM/Accessibility/Memory, as in `check-redesign.mjs` and `check-final-review.mjs`.
- For page-behavior questions, a throwaway Playwright probe that mirrors `check-performance.mjs`'s CPU/network profile is often cheaper than a debugger; keep probes in `.hermes/cache/scratch`, never in the repo.
- In a Hermes agent shell, run the `node inspect` REPL with `pty=true`.

### Delegated work

Delegation from Hermes uses `delegate_task` children configured under `delegation.provider`/`delegation.model`/`delegation.reasoning_effort`. `opencode-go` in that config is a Hermes model provider, not the `opencode` CLI — the CLI has its own `opencode-go` credential. Use the CLI only when explicitly asked, and never shell out to it to obtain "subagents".

## Flakes, timing gates and baselines

A flake is a diagnosis, not a first guess. Browser suites share one checkout and one host; a second `verify`, `release`, probe server or screenshot run alongside them is itself a failure source. `qa/verify.lock` refuses a duplicate run; never remove the lock while a live process holds it.

Treat a red as an infrastructure flake only when all of these hold:

1. `qa/<stamp>/summary.json` shows no real failing assertion: read the per-suite `code`, `crashed` and the suite log, not just the headline counts. A suite reported `FAIL` with zero recorded checks crashed on an uncaught throw.
2. The same suite passes solo with the tree untouched and a fresh `QA_OUTPUT`, one suite at a time.
3. For timing or motion reds, the same suite fails on a pristine-HEAD worktree (`git worktree add --detach <dir> <head>` plus a symlinked `node_modules`) or the recorded host load explains it. If HEAD is green and the branch fails solo on a cool host, the cost is real: profile before re-pinning anything.

A deterministic value repeated exactly (the same CLS decimal, the same geometry), an exception with a real cause, or an assertion that fails on rendered content is not a flake. Fix the code or the test; never weaken the assertion.

- Timing suites measure cold renders under ambient load. Check `uptime` and the run's recorded load first. Do not trust `check-performance` or `check-motion-performance` during a parallel fan-out; let the host cool (cap the wait at 120s) or run the timing command under `systemd-run --user --scope --quiet -p CPUWeight=600 --`.
- The motion suite checks a per-sample 200ms main-thread budget, so one loaded sample can red while medians are green. Re-run solo, then scoped; do not edit the budget to clear a loaded host.
- Re-pin a baseline (`review/performance-baseline.json`, `review/motion-baseline.json`, `review/screenshots/`) only after the pristine worktree proves the old value cannot pass, and only with a per-metric justification in the commit. Baselines are fail-closed: create a missing one deliberately with `--init-baseline`; `--update-baseline` never creates. A check run must never re-baseline as a side effect.
- Screenshot refreshes require the localization proof: changed-pixel bounding box confined to the intended region, plus two byte-stable re-runs. Unrelated pixel churn stops the refresh.
- Clean up only what you started: a stale lock after a confirmed-dead pid, orphaned suite servers, and your own scratch directories. Never kill another agent's probe server to reclaim a port.
- Preserve evidence before scratch is pruned: copy the suite log and `summary.json` into the receipt or plan record. A green rerun does not replace the failing run's log.

## Deployment and proof

- Standing publish authorization (user-confirmed 2026-10-11): once the gates that apply to the change are green, publish without asking again — staged `npm run release -- --execute`, then the targeted remote checks and receipt commit described below. This is the single standing deploy approval; it never covers changing the linked project, aliases, credentials or pinned CLI. Report a change as production-verified only after its remote checks and receipt exist; otherwise report it as locally validated. The linked project is `fspersonal/token-signal` (aliases `https://token-signal.vercel.app`, `https://token-signal-fspersonal.vercel.app`); recheck the link and target when deploying.
- Keep the `.vercelignore` allowlist explicit. `!/assets` and `!/data` must not have trailing slashes. Keep `package.json`, `.vercelignore`, agent docs, scripts, tests, `qa/` and `review/` out of the public package.
- Vercel requirements: commit author `frontstreet.2020@gmail.com`; `engines.node` inside Vercel's supported range (never `>=26`); `outputDirectory: "."` in `vercel.json`; pinned CLI 59.26.0 (CLI 60 returned `Not authorized`). `vercel deploy --format=json` wraps results as `{status, deployment:{id,url}}`.
- Inspect before upload: `npx --yes vercel@59.26.0 deploy --dry --format=json`. Staged release: `npm run release -- --execute` (freeze -> verify -> candidate -> promote -> alias proof -> receipts); manual fallback: `npx --yes vercel@59.26.0 deploy --prod` followed by full verification.
- A receipt, HTTP 200 or Vercel Ready alone is not release correctness. After deployment verify public-file SHA-256 parity on the immutable URL and both aliases, expected 404s for excluded files, `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` headers, and the production browser suites. Record receipts in `DEPLOYMENT.md`/`review/`.
- When the full matrix is unaffordable, `npm run release -- --execute --targeted` (or `npm run verify:production -- --targeted`) runs the curated remote set: `check-browser`, `check-compact`, `check-polish`, `check-views`. `check-views` is load-bearing — it alone toggles the confidence column and changes density state — so a receipt may claim those paths only when it actually ran, and it must not be dropped to save requests. Both `release.json` and every `verification.json` (candidate, production, rollback) carry a `targetedRemote` block recording the mode, requested set, checks, failures, crashes and per-host results; release notes must not claim beyond it. The frozen `candidate.json` (the per-file hash manifest behind `files: N`) is archived in the receipt directory.
- Vercel's automatic system mitigation challenges this client after roughly 2,000 requests per 10 minutes per alias; `SUITE_DELAY_MS` paces `verify-production.mjs` but does not prevent it. Agents must not pause mitigations (owner-only, interactive). Roll back with `vercel rollback <deployment-id> --yes`.

## Environment limits (current)

- GitHub Actions is account-blocked (the workflow file exists; CI is not available). Git push may be unavailable in a session (no credential); commits can accumulate locally — check before claiming anything is pushed.
- WebKit cannot launch on this host (missing system libraries); `check-engines.mjs` reports it as an unverified gap instead of claiming coverage. Spoken screen readers are only partially verified (Orca 50.3); NVDA, VoiceOver, native zoom, physical devices and field performance remain unverified.
- No scheduled monitors, bots or recurring checks exist by design; data and integrity checks run on demand and during releases.
