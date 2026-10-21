# ADR-0007: Dates, time zones and locale number display

## Status

Accepted

## Date

2026-10-18

## Context

The explorer carries two different date shapes:

- calendar dates (`pricingDate`, `generatedAt`, benchmark dates, `data_date`,
  promotion `startsOn` / `endsOn`, `promo_until`), stored as `YYYY-MM-DD`;
- a UTC ISO timestamp (`retrievedAt`), written by the refresh path and by the
  data tooling.

A third convention comes from the Chinese vendors: MiMo's night estimate and
other peak/off-peak windows are published in **Beijing local time**
(00:00–08:00 Beijing, UTC+8). The data records those windows as text, not as
instants, so a conversion would be an invention rather than a computation.

Three display defects followed from having no written policy:

1. `retrievedAt` was rendered as a bare sliced date with no machine-readable
   date element, and the exact instant was not recoverable from the page.
2. Every number was formatted with `en-US`, including the five decimal-comma
   locales (de, es, id, pt-BR, ru), even though those locales render the rest
   of the page translated.
3. Saved views stored the whole state including `lang`, so applying a view
   silently switched the UI language.

## Decision

### Calendar dates and UTC boundaries

- A `YYYY-MM-DD` value is a calendar date in the publisher's frame. It is
  displayed verbatim, never passed through local-time `Date` getters, and
  never shifted by the viewer's time zone.
- UTC timestamps display their **UTC** calendar date. The full ISO instant
  stays in the `<time datetime>` attribute and its `title`, so the exact
  retrieval time is still available.
- Eligibility comparisons stay on UTC dates: promotion start/end checks and
  future-offer activation use `T00:00:00Z` / `T23:59:59.999Z` boundaries and
  `toISOString().slice(0, 10)` for "today". No client-local midnight enters a
  comparison.

### Beijing windows

- Beijing wall-clock windows are quoted exactly as published, in Beijing
  local time (UTC+8). The UI names Beijing wherever the window appears.
- They are never converted to UTC or to the viewer's local time, and never
  shifted by the client clock. A "night" row is a published offer condition,
  not a time-of-day selector.

### Number display and exports

- `Intl.NumberFormat` formats display numbers for the decimal-comma locales
  `de`, `es`, `id`, `pt-BR` and `ru`. Other locales keep the canonical en-US
  shape byte-for-byte, so existing screenshots and geometry stay stable.
- The formatter is cached; the ranking renders hundreds of money labels per
  pass and constructing a formatter per cell would be measurable.
- USD remains marked with `$` in every locale; only the decimal separator and
  grouping change.
- CSV, CLI and JSON exports never use the display formatters. They stay
  canonical en-US (`39.5`, not `39,5`) and keep the machine-readable date
  strings unchanged.

### Saved views and the UI language

- Saved views store **data filters only**. `lang` is a tab/device preference
  with the existing precedence `?lang=` > `localStorage["ts-lang"]` > `en`;
  applying a view never changes the language.
- Older stored or imported views that carry `lang` are sanitized on load and
  the key is dropped. The `?lang=` parameter remains shareable.
- `<time datetime>` wraps displayed calendar dates where the markup is
  assembled directly (provenance and comparison evidence); text assembled
  through translated templates keeps the readable date string.

## Alternatives Considered

### Convert Beijing windows to the viewer's time zone

Rejected. It would make the offer condition change meaning across viewers,
introduce DST mistakes where the source has none, and contradict the published
terms. Beijing is the vendor's frame, not a presentation choice.

### Store or display every date as a UTC instant

Rejected. Most source dates are calendar dates with no instant. Converting a
date to an instant at midnight UTC and back through local time can move the
displayed day; the policy keeps the date as published.

### Route every locale through `Intl` digits and grouping

Rejected for this pass. It changes digit scripts and grouping beyond the
reported decimal-comma defect, would churn every UI suite and screenshot, and
was not requested. The five decimal-comma locales are the targeted fix.

### Keep the language in saved views

Rejected. It makes a data-filter action mutate a device preference, and the
switch is invisible until the whole page re-renders. Language belongs to the
tab/device, not to a saved filter set.

## Consequences

- `retrievedAt` remains a UTC timestamp in data; the UI shows its UTC date
  with the exact instant in `datetime`/`title`.
- Beijing windows are documentation (and tests) rather than code paths; no
  timezone conversion code exists to drift.
- Decimal-comma users see `$1.234,50`, `0,00060` and `18,33B`; other locales
  are unchanged. CSV, CLI and the JSON view file keep their canonical values.
- A saved view created before this change loses its stored `lang` key on the
  next load; the active language is retained instead of being overridden.
- `docs/conventions.md` section 7 is the working summary; this record is the
  durable decision.
