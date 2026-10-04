# Accessibility

## Verification

- `scripts/check-a11y.mjs` runs axe-core with zero serious or critical findings
  across both themes, all five accents, the detail/comparison/methodology/
  coverage/pricing dialogs, mobile filters, the expanded chart and a selected
  chart point.
- Keyboard journeys cover the ranking, comparison, dialogs, chart navigation
  and focus restoration after closing dialogs.
- Contrast is checked against rendered surfaces (including selected rows and
  secondary panels) with a 4.5:1 text and 3:1 boundary target.
- Forced-colors and increased-contrast modes, 320px reflow and 200% text are
  part of the suite.
- Motion respects `prefers-reduced-motion` and stops when settled, hidden or
  interrupted.

## Assistive technology

Orca 50.3 was exercised with a real AT-SPI session; page structure, table
semantics, compare checkboxes and the remove button were announced. A full
scripted journey is not reproducible on this host, and NVDA, VoiceOver and
mobile screen readers remain unverified. WebKit could not be installed here;
Chromium and Firefox are verified by `scripts/check-engines.mjs`.

## Keyboard

See [keyboard.md](keyboard.md).
