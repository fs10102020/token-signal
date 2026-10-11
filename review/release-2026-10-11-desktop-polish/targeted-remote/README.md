# Targeted production suites — desktop-polish

Run 2026-10-11 after promoting `dpl_JCxx5kF4nZSAVB4MBYXsHg4kgS44` over
`dpl_Bw9YUNR7ftQHZRusvkaqYk9KLAq5`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as previous
releases); this is the targeted remote set covering the shipped fixes.
Chart-label and PiP-tuck fixes were proven in-release by the local
`check-chart` (19/19) and `check-float-card` (18/18) suites; the allowance-tab
and refresh-busy fixes are covered below.

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | 19/19 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 32/32 PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

Both compact runs include the allowance-tab check (`Token allowance tabs
stay beside the title instead of wrapping to the next row`) and the polish
run asserts the single visible allowance label (`Monthly Allowance` desktop /
`Allowance` phone), so both aliases are verified to serve the fixed
rendering. Logs are the `.log` files beside this note.
