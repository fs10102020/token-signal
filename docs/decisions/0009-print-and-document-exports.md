# ADR-0009: Print CSS is the document-export surface; generated Office artifacts are deferred

## Status

Accepted; print slice implemented 2026-10-18; PDF/DOCX/PPTX/XLSX artifacts not
built

## Date

2026-10-18

## Context

The export review found no PDF, Word, PowerPoint or Excel touchpoint in the
product. The shipped downloaded surfaces are CSV, JSON and SVG; the browser
print dialog is the only path to a paginated document. That print path was
treated as an afterthought: it set a white body but left the dark-theme panel
tokens in place, defined no `@page` margins, and did not reset the phone card
layout even though paper width falls under the 760px breakpoint. Its only test
asserted that chrome was hidden.

The neighbouring office formats have concrete blockers. PowerPoint generation
needs `python-pptx` and LibreOffice (`soffice`) for rendering, and neither is
present on the release host; the review recommended no site change. A Word
edition of Methodology and Glossary is feasible at build time, but raw
`python-docx` output embeds the build clock in ZIP entry timestamps, so two
builds of the same input are not byte-identical; a deterministic repack fixes
that. Excel is deliberately absent: CSV is the canonical tabular export and
already carries the English-pinned headers and provenance columns.

The project has no runtime dependencies ([ADR-0002](0002-no-framework-runtime.md))
and adding a PDF or office library to the browser would break that constraint
for a peripheral feature.

## Decision

- Treat browser print as the PDF surface. Ship a print-only light token reset,
  `@page` paper margins, `print-color-adjust: exact` and a paper-width layout
  reset in `styles.css`. No runtime dependency and no export button.
- Cover it in `scripts/check-browser.mjs` with a Chromium `page.pdf()` probe
  plus computed-style assertions for ink, surfaces, table semantics, margins
  and page box. The PDF is a test artifact, not a shipped file.
- Do not add generated PDF, DOCX, PPTX or XLSX artifacts to the site or the
  release pack in this slice.
- If a Word edition is added later, build it only at release time and repack it
  deterministically: fixed ZIP entry order, fixed timestamp (for example
  1980-01-01), normalized core properties and fixed compression, with a test
  that two builds are byte-identical. Do not ship raw `python-docx` output.
- Keep xlsx out; CSV remains the machine-readable tabular surface. Keep pptx
  out; the black chart-export margins are an agent-side artifact concern, not a
  site feature.
- `python-docx`, `python-pptx` and `soffice` must not become preflight, test,
  verify or runtime requirements.

## Alternatives Considered

- **Runtime PDF generation (jsPDF or similar).** Rejected: a runtime
  dependency and a second rendering path for a feature the browser already
  provides; it would also inflate the standalone build.
- **Pre-generated static PDF of the ranking.** Rejected: the ranking is
  filtered, sorted, localized and repriced per view and per data refresh; a
  static file would be stale on arrival.
- **XLSX export.** Rejected: CSV is canonical, already tested and already
  English-pinned at the CLI boundary; xlsx would add a second schema and a
  runtime library.
- **DOCX built during preflight or on demand.** Rejected: `soffice` is absent,
  raw `python-docx` is non-deterministic, and a Word edition belongs to the
  release pack, not the site.

## Consequences

- A dark-theme session prints dark ink on white paper with readable semantic
  grades, paper margins and a repeating table header instead of phone cards.
- PDF production stays in the browser: no new dependency, bundle weight or
  supply-chain surface, and nothing extra to cache in the service worker.
- Deterministic Word output remains a release-pack task with its own
  byte-identical acceptance test; it is not part of the site runtime.
- The print suite now runs one extra `page.pdf()` per `check-browser` run; the
  probe adds a few hundred kilobytes of transient output under `QA_OUTPUT`.
