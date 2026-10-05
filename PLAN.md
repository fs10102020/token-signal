# Token Signal: finalized implementation and release plan (canonical roadmap)

Status: active. Live execution tracking lives in the parent `TODO.md`; release
receipts live in `review/`. The prior light-theme palette plan is archived at
[review/plans/light-theme-2026-09-28.md](review/plans/light-theme-2026-09-28.md).

## 1. Objective and agreed boundaries

Complete the unfinished P0–P6 roadmap, incorporating the four original critiques and the newly measured panel-header alignment issue. This plan replaces the previous proposal.

The starting point is a clean checkout on `main` at `fe85053`. The repository records the header-fix production release; those historical checks are not verification of the changes planned here. **Orca 50.3 is now installed**, and actual screen-reader testing remains to be performed.

Preserve the static HTML/CSS/JavaScript architecture, dependency-free runtime, compact default interface, standalone edition, and existing economic/data safeguards. Development-only test dependencies are permitted.

The following decisions are final:

- Include all P4 product features, with secondary controls placed in compact menus and dialogs.
- Create a **private `fs10102020/token-signal` GitHub repository**, preserving existing history.
- Attempt a small GitHub Actions smoke run. If account restrictions prevent Actions from running, use the local verification and release pipeline without making CI a dependency.
- Release automatically after verification succeeds, without another approval step.
- **Do not create recurring monitoring, scheduled upstream checks, tracking-issue bots, or local scheduled automations.** Data and integrity checks run on demand and during releases.
- Keep dark-theme palettes, Amber/Violet accents, and categorical identity colors stable.
- Do not adopt newer pricing or benchmark data merely because upstream has changed. Adoption still requires a reviewed, pinned revision.

Make the repository’s [PLAN.md](/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source/PLAN.md) the canonical roadmap during implementation. Preserve its completed historical palette plan as a dated record, and replace the parent [CURRENT-PLAN.md](/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/CURRENT-PLAN.md) with a pointer to it.

## 2. First milestone: the five concrete UI corrections

**Ranking model names**

Keep the original value-grade coloring on model names in desktop rows and mobile cards (review correction 2026-10-03). The effective-cost value stays plain text; the accessible grade description on the cost cell and the neutral, explicit treatment of unmetered offers remain unchanged.

**Redundant filter headings**

Visually remove exactly the three headings crossed out in the screenshot:

- Monthly subscription · USD
- Subscription provider
- Allowance confidence

Preserve accessible names and grouping. Use **Min USD/mo** and **Max USD/mo** for the price fields so currency and billing period remain visible. Retain the other labels, validation feedback, tight spacing, and control targets.

**More vibrant light accents**

Separate readable text/focus colors from decorative and control fills:

| Accent | Text and focus | Vivid fill | Text on fill |
|---|---|---|---|
| Blue | `#2457e6` | `#1261ff` | `#ffffff` |
| Teal | `#007568` | `#009e87` | `#172438` |
| Lime | `#507800` | `#82bd12` | `#172438` |

Use vivid fills for the brand mark, allowance bars, and appropriate filled controls. Use the darker shade for links, focus indicators, and necessary outlines. Add a contrasting boundary wherever a bright fill alone does not adequately distinguish a control or value.

Retain subtle selection backgrounds. Require **4.5:1 text contrast** against actual rendered surfaces, including selected rows and secondary panels, and **3:1 for necessary graphical boundaries**.

**Intentional floating-card docking and smoother motion**

The current velocity rule reproduced docking **421px before reaching the edge**. Replace it with these rules:

- Dock on pointer release only when at least **24 CSS pixels of the displayed card extend beyond a horizontal viewport edge**, following movement toward that edge.
- Dragging back inside before release cancels docking eligibility.
- Momentum may settle or rebound, but cannot initiate docking after release.
- Pointer cancellation and lost capture settle safely without docking.
- Preserve scrollbar-safe bounds, comparison-tray clearance, device-local restoration, click-through statistics, and existing narrow/portrait behavior.
- Preserve arrow-key movement and Home reset. Add **End** on the handle to dock to the nearest side; Enter/Space on the docked tab restores it. Update the accessible instructions.

For animation:

- Batch pointer updates into one write per animation frame.
- Cache card dimensions and bounds, refreshing them on relevant resize/content/tray changes rather than reading layout every frame.
- Translate the positioned shell directly instead of animating inherited CSS custom properties.
- Replace the 420ms width/height morph with a **280ms transform/opacity transition**. Fade content separately to avoid stretching text.
- Apply layer promotion only during motion. Stop work when settled, interrupted, hidden, or outside the floating-layout breakpoint.
- Make inertia frame-rate independent and settle within **1.2 seconds**. Reduced-motion mode places and docks immediately.

**Panel-header alignment**

Keep the top-bar groups’ existing outer-edge alignment: measurements found errors below **0.02px**. The 17px offset from panel-internal controls is their existing padding and border.

Fix the actual inconsistency: the allowance toggle’s wrapper is 46px tall versus the graph controls’ 40px, placing the allowance title/control centerline **3px lower**.

When the panels appear side by side with single-row headers, give their headers a shared minimum height of **`calc(var(--control) + 22px)`**, with vertically centered contents. Allow enlarged text and wrapped controls to increase height naturally. Do not shrink control targets or add unnecessary height to stacked layouts.

## 3. P0–P3: verification, accessibility, performance, and data integrity

**P0 — Reproducible local tooling and optional CI**

Expose these command interfaces:

| Command | Behavior |
|---|---|
| `npm run preflight` | Syntax checks, unit tests, manifest validation, whitespace checks |
| `npm run verify` | Standalone rebuild and complete local functional/browser verification |
| `npm run verify:production -- …` | Manifest-derived remote parity, exclusions, headers, and runtime verification |
| `npm run release` | Verification, candidate upload, candidate checks, production promotion, final proof |
| Data-diff/adoption commands | Dry-run report by default; explicit adoption of an exact reviewed commit |

The verification runner must use a free local port, serialize browser workloads, hold an exclusive test lock, preserve failure artifacts, report durations, and clean up only processes it started. Ordinary test commands must never deploy.

Pin Node **26.10.0**, Playwright **1.63.0**, Vercel **59.26.0**, and axe-core **4.13.0** as development tooling. Commit the lockfile and use `npm ci`. Keep dependency installation/build detection from turning the static Vercel site into a framework deployment.

Add formatting conventions, repository hygiene, changelog, and a concise command table.

Review tracked files/history for credentials before creating and pushing the private repository. Run one minimal Actions capability test. If Actions works, run verification for changes and automatically release verified runtime changes on `main`; documentation/receipt-only commits must not trigger deployment loops. Apply supported branch protections.

If Actions is account-blocked, record the evidence and use the local release command. If CI verification works but deployment credentials are unavailable, keep CI verification and release through the existing authenticated local CLI. Do not copy credentials into source or require an account upgrade.

**P1 — Accessibility and cross-engine verification**

- Add axe coverage for filters, chart states, dialogs, comparison, mobile summary, themes, and accents. Fail on serious/critical findings and record lower-severity findings.
- Add complete keyboard journeys and focused ARIA snapshots, including focus restoration, chart navigation, comparison removal, and docking.
- Exercise Chromium, Firefox, and WebKit at 390, 820, and 1440px, in both themes and chart sizes. Use a supported isolated Linux environment when an engine cannot run on this host; missing coverage must be reported.
- Test forced colors, increased contrast, reduced motion, 200% text, and actual 400% zoom/reflow.
- Preserve categorical identity colors; add outlines and non-color cues where needed.
- Use the installed Orca for real navigation and spoken-output review of filters, ranking, chart selection, dialogs, comparison, and the floating card. Record versions, findings, and fixes. Browser accessibility snapshots alone do not count as Orca proof.
- Keep NVDA, VoiceOver, and physical-device coverage explicitly unverified unless exercised.

**P2 — Performance and delivery**

Use a pinned browser and documented profile: 4× CPU throttling, 1.6Mbps download, 750Kbps upload, and 150ms network latency for loading budgets. Record three cold-load samples and their median/range.

Retain the roadmap’s targets:

- Compressed application code ≤250KB; initial compressed data ≤1.2MB.
- LCP ≤2.5s and CLS ≤0.05.
- Chart render ≤100ms; ranking render ≤50ms.
- ≤3,000 connected DOM nodes in the specified interaction workload.

Initial catalogue loading is already deferred, and normalization already occurs per dataset. Preserve these behaviors and add regressions rather than rebuilding them.

Run the existing chart diagnostic and a new card-motion diagnostic at normal and 4× CPU speed, three samples per scenario. Record frame timing, main-thread cost, layout/style work, interruptions, and idle activity. Flag median regressions above 20%; do not retry until green.

Use revalidation for existing unversioned public URLs. Reserve immutable caching for genuinely versioned resources. Verify real production compression and transfer sizes; do not attach Brotli headers to responses without correct content negotiation.

**P3 — Data review and integrity**

- Add an on-demand report for additions/removals, economics, workloads, offer terms, benchmark transitions, and unmatched configurations.
- Adopt only the reviewed full commit through the existing validation path. New benchmark matches and offers require evidence; preserve rollback and version separation.
- Add a sidecar integrity manifest covering pricing, metadata, and catalogue JSON, excluding the manifest itself. Check it in preflight, packaged-data loading, offline-cache installation, and production verification.
- Detect mismatched packaged data before replacement; preserve an existing usable snapshot and show a useful failure state.
- Keep live upstream Refresh separate from the bundled manifest. Verify pinned source/schema/benchmark compatibility and reject unreviewed offer additions or material offer changes that cannot safely use the reviewed metadata.
- Retain six verified adoption snapshots and archive older ones outside the public package. Never prune preserved benchmark-version catalogues.
- Add saved-fixture AA parser tests for partial pages, missing fields, renamed configurations, and methodology/layout changes. Fail before modifying adopted files.
- Extend Methodology with adopted revision, retrieval date, checksum, and preceding revision, and document the complete adoption runbook.

No scheduled data checker or issue bot is included.

## 4. P4–P6: compact product features and maintainability

**P4 — Product capabilities and interfaces**

Implement these in order:

1. **Saved views and watchlist.** Named saved views, per-offer stars, Watching preset, versioned local records, JSON import/export, and confirmed clear-all. Validate imports before replacing storage. Keep removed offer IDs with an unavailable explanation.
2. **Share versioning and provider multi-select.** Introduce `v=1`; preserve unversioned links and all existing benchmark/label migrations. Internally represent providers as a list, serialized as repeated `provider` parameters; an existing single-provider link remains valid. Providers combine with OR, independent filter groups with AND.
3. **Ranking controls.** A compact View menu for column visibility and Comfortable/Compact density, retaining today’s compact default and target sizes. Add a sticky desktop table header and Copy row. Filtered CSV remains complete regardless of hidden columns.
4. **Comparison export.** Preserve the already-present benchmark, evidence, allowance-period, workload, and annual-term fields. Add CSV export and explicit zero/one-item states. Retain the three-item limit and shared-pool/unmetered safeguards.
5. **Filter conveniences.** Editable budget presets, section resets, and removable active-filter chips on mobile. Place provider checkboxes in a compact, accessible disclosure.
6. **Glossary and formatting.** Keyboard/touch-accessible definitions using existing dialog patterns, plus centralized English number/date formatting with explicit currency and billing units.
7. **Print and PWA.** Readable printed rankings/comparisons; install metadata; verified offline app/data snapshots; explicit update and clear-offline-data controls.

Sharing must remain honest:

- Appearance, watchlist membership, floating position, display preferences, and transient selections remain device-local.
- While Watching is active, offer watchlist/view JSON export and an explicitly labeled **Share filters only** action; do not claim a normal link reproduces a private watchlist.
- Links exceeding 8KB use a lossless view-file export fallback instead of silently omitting filters.
- Unknown future share/export versions receive a clear unsupported-version message.

For PWA behavior, derive the cache version from the release contents. Install an entire verified release before making it available, retain the previous usable cache on failure, and activate an update only after the user selects Update. Offline pages show their snapshot date and offline status; filtering and local preferences remain usable, while upstream refresh is unavailable. Cache only validated adopted data. Never mix cached app/data versions or register a service worker from the standalone file edition.

**P5 — Regression coverage**

Convert the existing responsive renders into reviewed screenshot baselines in a pinned environment, keeping geometry and accessibility assertions alongside them. Make snapshot updates explicit and review their diffs.

Add meaningful coverage for annual terms, GLM boundaries, shared pools, unmetered comparisons, CSV escaping/formula safety, URL migration, provider lists, card bounds, malformed storage/imports, corrupted manifests, failed refreshes, and interrupted PWA updates.

Record suite durations. Target roughly 20 minutes for the core local gate; longer release diagnostics may exceed that without silently dropping coverage. Integrity verification runs on demand and at release, with no recurring monitor.

**P6 — Documentation and packaging**

Maintain README, architecture/data-flow documentation, handoff guidance, contribution instructions, templates, changelog, and third-party license notices as milestones land. Preserve historical receipts while removing contradictory claims about current behavior.

Add canonical, robots, sitemap, Open Graph, and PWA metadata. Keep the existing canonical production hostname unless its project configuration establishes a different target.

Explicitly allowlist every new runtime file. Keep tests, scripts, credentials, Git metadata, dependencies, internal plans, review evidence, and archived snapshots out of the public package. Update the standalone builder whenever initialization, imports, asset paths, or exports change, and test the generated artifact.

## 5. Execution order, acceptance, and automatic release

Implement in reviewable milestones:

1. Five UI corrections, focused regressions, and before/after motion evidence.
2. Local verification/release tooling, private repository, and the Actions trial.
3. Accessibility/Orca, performance, and data-integrity work.
4. P4 features in the order above, adding their regression coverage as they land.
5. Complete roadmap reconciliation, documentation, and final release proof.

Each public milestone must pass the existing ten browser suites and applicable new coverage. Rebuild and verify the standalone edition. Inspect desktop, tablet, 320/390px, 1393/1440px boundary states, collapsed filters, expanded chart, selected rows, enlarged text, and both themes.

Specific UI acceptance:

- Model names keep their value-grade colors in both themes; the accent drives links, focus indicators and fills.
- Corner radii use the shared scale (`--radius-lg` surfaces, `--radius-md` controls, `--radius-sm` pills/tabs, `--radius-xs` small markers, `--radius-pill` bars); no raw pixel radii remain, and the docked card keeps rounded corners on every side.
- The three redundant headings disappear visually while controls remain correctly named.
- Mid-screen throws never dock; deliberate 24px edge overlap does; cancellation and drag-back do not.
- Motion ends without recurring frames or continuous layout animation.
- Side-by-side panel title/control centerlines differ by no more than **0.5px** when single-row; outer header-to-panel alignment remains within **0.5px**.
- Existing compactness, target sizes, chart stability, and mobile overlay clearance remain intact.

Use this release sequence:

1. Freeze the candidate contents and record their hashes; any subsequent runtime edit invalidates the verification.
2. Run local gates and inspect the actual Vercel dry-run manifest.
3. Recheck the linked project and upload with pinned CLI **59.26.0**, using **`--prod --skip-domain`**. The installed CLI’s help confirms support for this staged upload.
4. Verify the immutable candidate: public hashes, root/index equality, exclusions, headers, compression, browser behavior, and relevant offline/update scenarios.
5. Automatically promote that same verified deployment to production.
6. Verify both production aliases against the candidate and run the production runtime checks. If promotion introduces a failure, restore the recorded previous verified deployment and verify the rollback.
7. Record local results, candidate verification, promotion receipt, and production proof separately in the release evidence and deployment history.

If Actions works, verified runtime changes on `main` run this sequence. If Actions is blocked, `npm run release` runs the same sequence locally without a second approval prompt. Ordinary tests remain non-deploying, and no watcher or scheduled job is introduced.

Completion means every retained roadmap item is implemented and evidenced, or explicitly identified as an external capability limitation. Historical passes, an installed screen reader, or a Vercel Ready status alone do not satisfy acceptance.


## Delivery status (2026-10-04)

All planned implementation milestones are complete and verified locally:

- M1/M2 UI corrections (value-grade model names, trimmed footer, one radius scale).
- P0 tooling, private repository, local release pipeline (Actions blocked by the account).
- P1 accessibility, cross-engine (Chromium/Firefox; WebKit unavailable), Orca evidence.
- P2 performance budgets (CLS 0.0168, LCP 644ms, chart 47.8ms, 1276 DOM nodes) and the motion diagnostic.
- P3 data integrity, snapshots and fixture-tested adoption.
- P4.1-P4.9 saved views/watchlist, `v=1` share links with provider unions, ranking view
  controls, comparison CSV, filter conveniences, glossary and Intl formatting, print,
  PWA offline release, and honest sharing.
- P5 screenshot baselines, unit coverage (55 tests, 99.6% lines) and duration budgets.
- P6 docs, SEO/OG metadata, packaging allowlist and the standalone regression.

`npm run verify` runs 17 suites (173 checks) plus the standalone build. The
staged release completed on 2026-10-04: `dpl_J3CY58vDiN2EQEJ3b5jyG6RRpRvq` is
live on both production aliases, with 39/39 candidate file matches, 163
candidate suite checks and 326 production suite checks across the aliases.

## M3 — phone header compression, control consistency and desktop strip panning (2026-10-04)

Status: implemented and locally verified; release tracked in the parent `TODO.md`.

Six measured issues drove this batch:

1. `.quick-views` overflowed by 60px at 1024px and 20px at 1100px with no wheel
   or drag panning; `bindHorizontalPanners()` now maps wheel and fine-pointer
   drag to horizontal scrolling, toggles `can-left`/`can-right` fades, and
   passes the page through at the ends.
2. The phone chart panel header was 143px tall across three rows; labels now sit
   under compact select boxes that share the title line, and a follow-up review
   tightened it further: the option boxes (4.6em at 14px) and the expand button
   are one 32px-tall row top-aligned with the title (58.6px header at 390px),
   while the footer keeps its 40/44px tap floor and 200%-text wrapping stays
   intact.
3. The ranking count sat on its own centred row; it now rides the title with a
   simplified right-aligned legend, and the controls centre below at phone
   widths.
4. The floating-card `#stats-dock` rendered as a raw 34×28 button on phones;
   the base rule is now `display:none` and only the wide-aspect media query
   shows it.
5. Footer appearance selects were full-width and used different padding; they
   now share the chart selects' compact treatment.
6. Control styles were inventoried into four documented families with a tested
   32px dense floor; `check-polish.mjs` now audits visible controls for token
   radii, the type scale and target sizes.

Guardrail suites were updated in the same change: `check-browser.mjs`
(count-beside-title/legend placement), `check-polish.mjs` (ranking header +
control family audit + budget-segment radii), `check-compact.mjs` (phone header
compression + dock regression) and `check-topbar-presets.mjs` (wheel/drag
panning with page pass-through). Screenshot baselines are refreshed with
`npm run screenshots`.

Follow-up found during review (2026-10-05): the M3 release changed only runtime
files, but the service-worker cache name derives from the data hashes, which did
not change, and `sw.js` itself was byte-identical — so returning installed
clients kept serving the pre-M3 shell from the offline cache even though the
production files were new. `sw.js` now serves shell files cache-first but
revalidates them in the background with `cache:'reload'` (data files stay
cache-first), so a runtime-only release reaches clients on the next load and the
shipping change itself re-runs install for existing clients. `tests/sw.test.mjs`
drives the install/activate/fetch handlers in a VM harness (7 tests) and
`check-offline.mjs` keeps covering the browser lifecycle; the follow-up release
re-verifies production before it is recorded as delivered.
