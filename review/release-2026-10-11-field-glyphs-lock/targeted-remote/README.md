# Targeted production suites — field-glyphs-lock

Run 2026-10-11 after promoting `dpl_QSFyWiXUZyzoky2FTJJzd7m4NpVY` over
`dpl_GRG2iTnZpLcc4NZ95iEuEwmuVGuM`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as the
2026-10-05 releases); this is the targeted remote set covering the shipped
fixes.

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | PASS (19 checks) |
| check-browser | https://token-signal-fspersonal.vercel.app | PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

Both compact runs include the field-glyph and label-lock checks (`Filter icon
glyphs centre on the field text and never overlap it`, `The label lock seats
inside the plot corner, dashed like the grid`), so both aliases are verified
to serve the fixed rendering. Logs are the `.log` files beside this note; the
raw results JSON for the compact runs is included.
