# Accessibility

## Verification

- `scripts/check-a11y.mjs` runs axe-core with zero serious or critical findings
  across both themes, all five accents, the detail/comparison/methodology/
  data/glossary/views/device/snapshot dialogs, custom ARIA listboxes, `−/+` number
  steppers, `Ctrl/Cmd+K` palette, mobile filters, the expanded chart and a selected
  chart point.
- Keyboard journeys cover custom listboxes (`role="listbox"` + typeahead),
  filter controls, `Ctrl/Cmd+K` palette, Frontier tour, chart zoom/pan, comparison,
  all eight consolidated dialogs, first-Tab auto-docking of the floating stats card
  (WCAG 2.4.11), and focus restoration after closing overlays.
- Contrast is checked against rendered surfaces (including selected rows, active
  accent borders/controls, and secondary panels) with a 4.5:1 text and 3:1
  non-text boundary target; value grades use color plus font weight (`600`/`540`/`480`)
  and screen-reader labels.
- Forced-colors and increased-contrast modes, 320px reflow, 24px dense / 44px touch
  target floors (WCAG 2.5.8), and 200% text scaling are part of the suite.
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
