# ADR-0004: Runtime i18n with twelve locales in one dictionary module

## Status

Accepted — dictionary-packaging and deferral clauses superseded by [ADR-0010](0010-i18n-lazy-load.md) (English ships inline in `i18n.js`; eleven non-English chunks lazy-load from `i18n/<code>.js`) and [ADR-0007](0007-date-time-and-locale-display.md) (`Intl` decimal-comma number display).

## Date

2026-10-14 to 2026-10-16 (English/Chinese, then ten more locales);
backfilled 2026-10-17

## Context

The explorer shipped in English. On 2026-10-14 it gained a persisted language
toggle and a full English/Simplified-Chinese UI; on 2026-10-16 it added Spanish,
Hindi, Arabic, Bengali, Brazilian Portuguese, Russian, Urdu, Indonesian, German
and Japanese. Twelve locales now share one application, one URL scheme and one
standalone build.

The requirements are unusual for a translation layer:

- no framework, bundler or runtime dependency ([ADR-0002](0002-no-framework-runtime.md));
- switch without a reload, with the choice persisted on the device;
- a shareable `?lang=` parameter that survives saved views;
- right-to-left rendering for Arabic and Urdu;
- English remains canonical for the CLI and CSV exports;
- the single-file standalone must keep working from `file://`.

## Decision

Use one runtime module, `i18n.js`, with:

- a single flat key space and one dictionary per locale: `en`, `zh-CN`, `es`,
  `hi`, `ar`, `bn`, `pt-BR`, `ru`, `ur`, `id`, `de`, `ja`;
- `DEFAULT_LANG = 'en'` and `RTL_LANGS = ['ar', 'ur']`, with aliases such as
  `zh` and `pt` normalised by `validLang()`;
- `t(key, vars)` with `{name}` interpolation and an English fallback, plus
  `tCount(key, count, vars)` for count-aware strings. English-style locales use
  a base key for one and `<key>Plural` otherwise; Russian also has `<key>Few`
  for 2-4 and 22-24, falling back to the many form rather than a raw key;
- `applyTranslations(root)` for the declarative hooks (`data-i18n`,
  `data-i18n-aria-label`, `data-i18n-title`, `data-i18n-placeholder`,
  `data-i18n-label`, `data-i18n-content`), with dynamic strings routed through
  `t()` at render time;
- language precedence `?lang=` (authoritative for the tab load) >
  `localStorage["ts-lang"]` > `en`; the resolved choice is persisted and the
  `lang` parameter is omitted for English share URLs;
- `applyDocumentLang()` setting `<html lang>` and `dir="rtl"` for Arabic and
  Urdu, with the chart plot (`.scatter`) pinned to LTR because its coordinates
  are data-driven.

All dictionaries are bundled in the module (about 667 base keys per locale and
roughly 700 KB at this revision). The module has no DOM access at import time,
so Node, the CLI and the unit tests can import it directly; English stays
byte-identical for those consumers.

`scripts/check-i18n.mjs` is the contract: identical base key sets, the
Russian `Few` forms, every page hook resolving in every locale, no element
rendering a raw key, toggle persistence and `?lang=` round-trips, Chinese
coverage on every surface, and the Arabic/Urdu `dir` flip with the Tier-1
mirrored geometry.

## Alternatives Considered

### Per-locale lazy loading

Deferred, not adopted now. It would reduce the initial payload, but the
dictionaries are inlined into the standalone and precached by the service
worker; lazy loading changes both assumptions and needs its own plan. The
current cost is accepted and measured in the performance budget.

### A third-party i18n runtime

Rejected. A dependency-free runtime is the project constraint (ADR-0002), and
the required surface is small: lookup, interpolation, plurals and attribute
application.

### Build-time, per-locale pages

Rejected. It would duplicate the single page across twelve builds, break the
runtime language switch and complicate share links and saved views.

### `Intl` number and date formatting

Deferred. USD values currently render in en-US notation in every locale, and
CSV/CLI exports stay canonical. Decimal-comma formatting is a known limitation
to revisit with a dedicated formatting pass.

## Consequences

- Every new UI string must be added to all twelve dictionaries; the parity suite
  fails otherwise. Russian needs its extra `Few` forms.
- `i18n.js` is on the critical path and materially affects first-load size and
  the performance budget. Any change to it requires a standalone rebuild and
  service-worker cache consideration.
- The language switch updates the document language, direction, title and all
  declarative hooks without a reload. `?lang=` remains shareable.
- English remains the canonical output for the CLI and exports; a UI locale
  never changes exported values.
- RTL support covers the Tier-1 defect classes (logical properties, mirrored
  chrome, direction-aware panning). Full mirrored-affordance polish remains a
  documented follow-on.
- A dedicated `docs/i18n.md` documents the runtime contract, the dictionary
  workflow (`scripts/i18n-tool.mjs`) and the accepted gaps; this ADR remains the
  architecture decision.
