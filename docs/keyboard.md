# Keyboard

- `Tab` / `Shift+Tab` move across filters, chart controls, plot marks,
  allowances, the ranking table, and footer navigation. On wide 4:3+ viewports,
  the first `Tab` automatically docks the floating statistics card to the nearest
  side edge so it never obscures focused rows (WCAG 2.4.11).
- `Ctrl+K` / `Cmd+K` (or footer `Search and run`) opens the command palette
  (`ArrowUp`/`ArrowDown`/`Home`/`End`, `Enter` to run, `Escape` to close).
- Custom select menus (`.listbox`): `Enter`, `Space`, `ArrowUp`, `ArrowDown`,
  `Home`, `End`, or printable key opens the popup; `ArrowUp`/`ArrowDown`/`PageUp`/
  `PageDown`/`Home`/`End` and typeahead navigate options; `Enter`/`Space` commits
  and `Escape`/`Tab` closes.
- Number inputs wrap `-` / `+` stepper buttons alongside native arrow keys and
  direct numeric entry.
- Chart points: `Arrow` keys move between points, `Enter` opens details, `Space`
  selects, `Escape` clears selection, `+`/`-`/`0` zoom and reset; during a
  **Frontier tour**, `ArrowLeft`/`ArrowRight` step along frontier nodes and
  `Escape` exits.
- The floating statistics card: focus the grip with `Tab`, `End` docks it to
  the nearest side, `Enter`, `Space` or `Home` restores it, `Arrow` keys and
  dragging reposition it.
- Dialogs & disclosures: `Escape` closes the active modal (`#modal`), palette, or
  popover (`#view-menu`, `#footer-device`, `#provider-picker`) and restores focus
  to the invoking control.
- Status messages live in `role="status"` live regions so results announce without
  moving focus.
