# Token Signal agent guide

Working guide for `/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source`. User instructions override anything below.

## Operating rules

- Check `git status --short` and branch before editing; preserve unrelated worktree edits and never reset or overwrite them.
- Keep the site dependency-free (zero framework, bundler, analytics, telemetry, or third-party runtime fetches).
- Build cleanly for maintainability: extract shared helpers and cohesive modules when complexity warrants it rather than stuffing unrelated UI subsystems into monoliths. Register any runtime file in all active registration points (`.vercelignore` / `scripts/lib/deploy-files.mjs`, `sw.js` `RELEASE_FILES`, `scripts/build-standalone.py`, `scripts/preflight.mjs`, `tests/sw.test.mjs`, and `scripts/check-performance.mjs` if eagerly loaded).
- Give shell examples that work in Fish as well as Bash (`env NAME=value command`, one command per line).
- Never run `npm run release -- --execute` or deploy to production unless executing an explicit deploy task. Distinguish local validation from production verification.

## Project map

| Path | Responsibility |
| --- | --- |
| `index.html` | Page shell, inline theme/card bootstrap, SVG sprite symbols, 8-dialog `#modal` host |
| `styles.css` | Theme/accent tokens, layout, responsive/phone cards, PiP dock/morph, print, `@supports not (color-mix)` |
| `app.js` | Application wiring, controls, plot interaction, lazy `#palette`, dialogs, snapshot card, refresh, share/export |
| `app-core.js` | Pure helpers for snapshot card rendering/dedup, frontier tour, and simulator math (unit-tested) |
| `app-pip.js` | Floating statistics card drag momentum, docking, morph choreography, and first-Tab keyboard auto-dock |
| `app-detail.js` | Pure detail-dialog note composition (`detailNotes`) |
| `model.js` | Data validation, benchmark normalization/bounds, filtering, Pareto frontier, ranking, URL `v=1`, CSV export |
| `chart.js` | Pareto frontier label placement, deterministic 8-slot `Nearest` label solver, keyboard plot navigation |
| `views.js` | Built-in presets (`BUILTIN_VIEWS`), saved views, watchlist, budget presets (`ts-views` v2) |
| `providers.js` | Device-local custom relay providers import, validation, and merge (`ts-providers`) |
| `i18n.js` | Locale runtime (`LANGS`, `RTL_LANGS`, `t`, `tCount`, `Intl` decimal-comma formatting) + inline English dictionary |
| `i18n/<code>.js` | Eleven lazy-loaded locale chunks (`zh-CN`, `es`, `hi`, `ar`, `bn`, `pt-BR`, `ru`, `ur`, `id`, `de`, `ja`) |
| `i18n-all.js` | Tooling/test aggregator importing all 12 locales (never deployed) |
| `sw.js` | Offline release cache (`RELEASE_FILES` precache + network-first locale/archive/config caching) |
| `cli/token-signal.mjs` | Offline CLI sharing `model.js` (`price`, `allowance`, `query`, `list`, `show`, `compare`) |
| `assets/` | Self-hosted variable font (`fonts/AlloVariable.woff2`, ROND=40 instanced, `tabular-nums`, `cv01`/`cv02`), provider logos, PWA icons, OG image |
| `data/` | `points.json`, `meta.json`, `integrity.json`, `aa-catalogue*.json`, `vals-catalogue.json`, `board-configurations.json`, `downloads/*` |
| `scripts/` | `preflight.mjs`, `verify.mjs`, `verify-production.mjs`, `release.mjs`, `build-standalone.py`, `i18n-tool.mjs`, `split-i18n.mjs`, `catalogue-*.py`, 23 `check-*.mjs` suites |
| `tests/` | Node unit test suites + coverage ratchet (`99.46%` line / `85.90%` branch floor) |
| `security/` | Dependency audit baseline and policy (`npm run audit`, excluded from deploy) |
| `review/` | Dated release receipts, audit reports, screenshot/perf/motion baselines |

Serve this directory as web root; `../token-signal.html` is the standalone single-file output built by `scripts/build-standalone.py`.

## Data & benchmark invariants

- Upstream pricing comes from `Fei2411/real-api-pricing` at the 40-hex commit in `data/meta.json` (`npm run data:diff`, `npm run data:adopt -- --commit <40-hex> --write`; see [docs/data-update.md](docs/data-update.md)).
- Transactional validation (`validatePayload`, `validateMeta`) rejects partial, older, or malformed updates before swapping runtime data.
- Keep all 21 benchmarks strictly separated — never cross-fill missing scores across AA versions (`aa-intelligence-5.0.2` default, `5.0.1`, `5.0`, `4.3.2`, `4.3`, `4.2`, `4.1.1`; `aa-coding-2.1`, `1.5`, `1.4`), Vals.ai benchmarks (`vals-index-2.2`, `vals-vibe-code-1.1.1`, `vals-terminal-bench-4`), or the 8 upstream leaderboards.
- Preserve benchmark native scales (`[0, 100]` for reviewed scales and percentage boards; `>= 0` Elo on `board-code-arena`; signed Net Improvement % including negatives on `board-agent-arena`).
- Subscription seller (`vendor`) stays distinct from model creator (`company`); shared pools are never summed; `midpoint` GLM scenario and daytime MiMo rates stay default while peak/offpeak/night rates remain opt-in.
- Unmetered offers keep their monthly fee and allowance terms while staying excluded from finite-rate value tiers, frontier selection, and numeric comparison winners.

## UI & design system invariants

- Tokens: two radii only (`--radius-frame: 6px`, `--radius-control: 2px`), dark ground `#131311` / light ground `#F1F1ED`, five accents (`blue`, `lime`, `teal`, `violet`, `amber`), one font stack built on `assets/fonts/AlloVariable.woff2` (never monospace).
- Shell: sticky 52px `.app-bar` with `<h1 class="sr-only">` and five actions (`Filters`, `Views`, `Snapshot`, `Share`, `Refresh`); one-row desktop footer (Brand, `Search and run`, `Methodology`, `Data`, `Glossary`, `Device` disclosure, Theme/Accent/Language pickers, update timestamp).
- Modals & palette: eight consolidated dialog surfaces (`detail`, `compare`, `methodology` [incl. Prices & eligibility], `data` [CSV export, downloads pack, score coverage, sources], `glossary`, `views` [incl. built-in views & budget presets], `device` [offline + my providers], `snapshot`) hosted in `#modal`, plus lazy `Ctrl/Cmd+K` `#palette`.
- Chart & ranking: deterministic 8-slot `Nearest` hover/selection label placement (`3`-label cap `<480px`, `.chart-footer` `#label-lock`), Frontier tour, zoom/pan, progressive spotlight, row↔chart cross-highlighting, `Usage simulator` inside detail modal, first-Tab PiP stats auto-dock (`>=761px` & `>=4:3`), value grades conveyed via `--ok`/`--warn`/`--bad` + font weights `600`/`540`/`480` + SR text (no colored status dots).
- Controls follow a consistent component system (buttons, `.text-button`, `.segmented-item` tabs/presets/chips, custom `.listbox` / `.number-field` steppers / range slider / checkbox) respecting `--control` (`40px` pointer / `44px` touch & `<=760px`) and WCAG 2.2 AA contrast (`4.5:1` text, `3:1` UI boundaries).
- Apply Motivated Move UI discipline: every border, badge, shadow, blur, label, and control state must earn its keep functionally and match its sibling components (`color-mix()` rules always paired with `@supports not` fallbacks at the end of `styles.css`).

## Verification gates & workstation discipline

- Local server: `python3 -m http.server 3000 --bind 127.0.0.1`
- Fast gate: `npm run preflight` (syntax checks, unit tests + advisory coverage, payload/meta/integrity hashes, whitespace, deploy allowlist).
- Coverage & i18n: `npm run test:coverage` (`99.46%` lines / `85.90%` branches), `npm run i18n:check`, `npm run i18n:stats`.
- Standalone build: `python3 scripts/build-standalone.py` + `node --test tests/build-standalone.test.mjs`.
- Browser suites (23 suites via `npm run verify`, artifacts in `qa/`): run Chromium suites **strictly serially** on this 4C/4T / 7.7 GiB RAM host; never use `pkill -f` or `pgrep -f` (kill exact `$!` PIDs only).
- Performance & motion budgets: `review/performance-baseline.json` (`158,000` gz code / `175,500` gz worst active locale / `5,000 ms` throttled LCP / `2%` size-drift window — keep verbose comments slim so source comments don't exhaust gzip headroom) and `review/motion-baseline.json` (`240ms` median / `300ms` ceiling). Never weaken failing assertions or auto-create missing fail-closed baselines during routine verification (`--update-baseline` only with explicit justification and localization proof).

## Release & environment notes

- Linked Vercel project: `fspersonal/token-signal` (`https://token-signal.vercel.app`, `https://token-signal-fspersonal.vercel.app`), pinned CLI `vercel@59.26.0`, commit author `frontstreet.2020@gmail.com`.
- `npm run release` is dry-run by default; `--execute` runs staged freeze -> preflight -> verify -> `--prod --skip-domain` candidate parity -> promote -> alias parity -> receipt archiving under `review/release-*` and `DEPLOYMENT.md`.
- `vercel.json` sends `Content-Security-Policy-Report-Only` pinned to the SHA-256 hash of `index.html`'s inline bootstrap script (`scripts/lib/headers.mjs` + `tests/headers.test.mjs`). Update the hash whenever the inline bootstrap changes.
- Environment limits on this host: WebKit lacks system libs (`check-engines.mjs` reports it cleanly without failing Chromium/Firefox), GitHub Actions CI is unavailable remotely (`workflow` file retained for repo parity), and Vercel rate-limits at ~2,000 req/10 min per alias during remote verification (`--targeted` / `SUITE_DELAY_MS`).
