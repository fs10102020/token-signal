# Decision records

Dated architecture decision records (ADRs) for Token Signal. The code shows
what the site does; these records show why a choice was made, what was
rejected, and what it costs to reverse.

## Records

| ID | Decision | Status | Date |
| --- | --- | --- | --- |
| [ADR-0001](0001-restyle-measure-switch-in-place.md) | Restyle the measure switch in place; keep view measures out of Filters | Accepted | 2026-10-15 |
| [ADR-0002](0002-no-framework-runtime.md) | No framework, no build step, no runtime dependencies | Accepted | 2026-09-08 |
| [ADR-0003](0003-vercel-pinned-cli-staged-release.md) | Vercel CLI deployment, pinned CLI and staged release | Accepted | 2026-10-03 |
| [ADR-0004](0004-runtime-i18n.md) | Runtime i18n: twelve locales in one dictionary module | Accepted | 2026-10-14 to 2026-10-16 |
| [ADR-0005](0005-privacy-no-telemetry.md) | Privacy: no telemetry, no third-party calls on load, device-local only | Accepted | 2026-09-08 |
| [ADR-0006](0006-csp-report-only.md) | CSP Report-Only first; enforce only after a clean cycle | Accepted; Report-Only implemented 2026-10-18 (`font-src 'self'` & `manifest-src 'self'` added) | 2026-10-16 |
| [ADR-0007](0007-date-time-and-locale-display.md) | Date, UTC eligibility, and decimal-comma `Intl` display policy; exports stay canonical | Accepted | 2026-10-21 |
| [ADR-0008](0008-i18n-lazy-load-deferred.md) | Per-locale i18n lazy loading deferred; keep the bundled dictionary | Superseded by ADR-0010 | 2026-10-18 |
| [ADR-0009](0009-print-and-document-exports.md) | Print CSS is the document-export surface; generated Office artifacts deferred | Accepted; print slice implemented 2026-10-18 | 2026-10-18 |
| [ADR-0010](0010-i18n-lazy-load.md) | Per-locale i18n lazy loading; English inline, the other eleven on demand | Accepted | 2026-10-22 |
| [ADR-0011](0011-aa-v5-index-version.md) | AA Intelligence Index v5.0 ships as a selectable version, v4.3.2 stays the default (default clause superseded by ADR-0013) | Accepted | 2026-10-28 |
| [ADR-0012](0012-aa-v5-0-1-patch-revision.md) | AA Intelligence Index v5.0.1 ships as its own selectable version; v5.0 and older stay selectable | Accepted | 2026-11-15 |
| [ADR-0013](0013-default-benchmark-v5-0-1.md) | AA Intelligence v5.0.1 becomes the default benchmark; the coverage cost is accepted and recorded (default version superseded by ADR-0014; currency policy retained) | Accepted | 2026-11-20 |
| [ADR-0014](0014-aa-v5-0-2-and-vals-ai.md) | AA Intelligence v5.0.2 becomes the default benchmark; AA Coding v2.1, Vals.ai benchmarks, gemini workload and standing unmetered swe-2 adopted | Accepted | 2026-12-04 |

Resolved planning questions that did not need their own ADR are recorded in
[open-questions.md](open-questions.md).

## Conventions

- One decision per record. Number sequentially; never renumber or delete.
- Statuses follow `Proposed -> Accepted -> Superseded by ADR-XXXX` (or
  `Deprecated`); use ISO dates (`YYYY-MM-DD`).
- Record `Status`, `Date`, `Context`, `Decision`, `Alternatives Considered`
  and `Consequences`. Add evidence links (commit, test, receipt) where they
  make the record checkable.
- When a decision changes, write a new ADR that supersedes the old one and
  update the old record's status. Do not rewrite history.
- Record the decision and its costs, not a transcript. Plans are working
  documents committed in `docs/plans/` or `review/plans/` (see
  [`docs/plans/README.md`](../plans/README.md)); an ADR is the durable record of
  the decision those plans produced.
- Architecture-level choices that need an ADR: a runtime dependency or build
  step, the deployment path, data or format contracts, the i18n and
  accessibility model, security headers, privacy and telemetry, and
  structural UI moves (relocation rather than a local restyle).

Records 0001-0005 were backfilled on 2026-10-17 from the commits, tests,
receipts and plans that established them. Their `Date` is the date the
decision took effect, not the date this file was written.
