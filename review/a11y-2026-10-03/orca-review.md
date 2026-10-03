# Orca spoken-output review — 2026-10-03

Versions: Orca 50.3 (rev 911b5c87b), AT-SPI2 2.60.7, speech-dispatcher present,
KDE Wayland session. Harness: private `dbus-run-session` + `xvfb-run -a`
(1440×1000), manually started `/usr/lib/at-spi2-registryd` (the packaged
D-Bus service file for `org.a11y.atspi.Registry` is missing on this host),
headed Chromium 153 with `--force-renderer-accessibility`. Orca ran with
`--debug --debug-file /tmp/orca-debug.out`.

## Captured utterances (saved excerpt: `orca-speech.txt`)

- `Screen reader on.`
- `Token Signal — Intelligence, priced clearly.`
- `document web`
- `Browse mode`
- `Finished loading Token Signal — Intelligence, priced clearly..`
- `Page has 5 landmarks, 5 headings, 1 form, 1 table, 7 unvisited links.`

In an earlier interactive session of the same harness Orca additionally spoke
the skip link (`Skip to subscription explorer, link.`), the main-content and
table structure (`main content`, `table with 13 rows 8 columns`, `Compare
column header.`, `row 2.`, `column 1`), the comparison checkboxes with their
checked state (`Compare Step 3.5 Flash on Step Plan Max (¥699), check box
checked.`), and the comparison removal button (`Remove Step 3.5 Flash on Step
Plan Pro (¥199), button.`). Those later utterances were not reproducible on
demand because the WM-less Xvfb session delivers focus events inconsistently.

## Findings

- Where captured, names, roles, table headers and checkbox states are correct;
  no announcement fix was required.
- Filter typing, chart selection, dialog titles and floating-card dock/restore
  were not captured as reproducible Orca speech in this harness. They remain
  **partially unverified with a real screen reader** and must not be claimed as
  Orca-verified.
- The browser accessibility snapshots in `axe-results.json` and the keyboard
  journeys cover those regions mechanically, but snapshots are not Orca proof.

## Environment limitations

- GitHub Actions is account-blocked, so no CI-runner Orca pass is available.
- NVDA, VoiceOver and physical devices remain unverified.
