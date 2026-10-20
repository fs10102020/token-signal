> **Reference appendix, not an executable plan.** This skill inventory and
> review lens was the scope document for the 59-skill review. It has no task
> table or acceptance criteria by design; the synthesis and backlog live in
> [`2026-10-16-59-skill-review-consolidation.md`](2026-10-16-59-skill-review-consolidation.md).

Directly about the site

token-signal — the project's own working knowledge: repo paths, release workflow, QA procedures, standing conventions. Loaded before every repo task.
How work gets done (used constantly on the site)

parallel-agent-fanout — fan-out/fan-in orchestration pattern for the multi-agent waves.
planning-and-task-breakdown — spec → implementable tasks, parallel-work splits.
incremental-implementation — thin verifiable slices behind the phased plans.
agent-skills/test-driven-development + software-development/test-driven-development — red-green-refactor discipline behind the suite updates.
spec-driven-development — specs/PRDs before coding new features.
interview-me — disambiguating vague feature asks before planning.
idea-refine — stress-testing plans and design options.
doubt-driven-development — adversarial review of non-trivial decisions (used in spirit on the Filters-merge call).
using-agent-skills — meta-skill for skill discovery/routing.
Code quality and review

code-review-and-quality — multi-axis pre-merge review (MiMo waves cover this today).
requesting-code-review — pre-commit security scan + quality gates.
code-simplification + simplify-code — cleanup passes on accumulated complexity.
constraint-driven-development — written quality bar (CONSTRAINTS.md); directly relevant to the assertion-weakening and tolerance re-pin questions that keep coming up.
deprecation-and-migration — sunsetting old UI paths (short/long label swap removal was this).
git-workflow-and-versioning — commit hygiene, atomic commits, release tagging.
documentation-and-adrs — ADRs for decisions like restyle-in-place vs relocation.
Debugging and troubleshooting

debugging-and-error-recovery — systematic root-cause for suite failures.
systematic-debugging — 4-phase variant of the same.
node-inspect-debugger — Node/CDP debugging for the Playwright verify scripts.
spike — throwaway experiments before committing to an approach.
blocked-page-recovery — fetch/extract failures behind WAFs or paywalls (relevant to data sourcing).
Frontend and UX

frontend-ui-engineering — accessible, responsive UI work; WCAG, state, layout.
impeccable — the deep frontend critique/polish skill: hierarchy, motion, i18n, edge cases, design tokens. Directly on-point for the fee-chip unification and label-cleanup follow-ups.
browser-testing-with-devtools — real-browser DOM/console/network inspection.
popular-web-designs — reference design systems for future redesigns.
claude-design — one-off HTML artifacts (landing pages, prototypes, decks).
architecture-diagram — architecture/infra diagrams if the site's docs ever need them.
design-md — Google DESIGN.md token specs; relevant if design tokens get formalized.
humanizer — UX copy polish, stripping AI-isms from user-facing strings.
Performance, security, shipping

performance-optimization — Core Web Vitals, load times, canvas/chart profiling (motion-budget work lives here).
observability-and-instrumentation — logging/metrics to diagnose production behavior.
security-and-hardening — input handling, supply-chain audits, OWASP; relevant to the standalone HTML build and any user-input surface.
shipping-and-launch — pre-launch checklists, staged rollouts, rollback strategy.
ci-cd-and-automation — CI pipelines and automated quality gates (nothing exists yet beyond local verify).
api-and-interface-design — module boundaries and contracts (model.js data layer, i18n plumbing).
Delegation providers

opencode, claude-code, codex — the agent CLIs work gets delegated through.
hermes-agent — configuring/extending Hermes itself.
computer-use — desktop driving, mostly irrelevant to the static site.
Occasionally useful

codebase-inspection — LOC/language stats for codebase overviews.
dogfood — exploratory QA passes on the live site.
github — gh CLI for PRs/issues if the repo ever moves to GitHub flow.
hermes-agent-skill-authoring — maintaining the token-signal skill itself.
source-driven-development — doc-grounded implementation for framework-heavy changes.
grounded-citations — cited research for data/methodology questions.
competitor-news-monitor — tracking AI-pricing news relevant to the site's data.
product-price-monitor — same idea applied to subscription prices.
maps — geocoding/timezones if locale work ever needs it.
weekly-review-planning — weekly planning cadence around the project.
meeting-action-items / document-to-action-items — extracting tasks from notes/docs.
pdf / xlsx / docx / powerpoint — data ingestion or exporting site data to those formats.
