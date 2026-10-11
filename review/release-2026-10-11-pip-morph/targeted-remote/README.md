# Targeted production suites — pip-morph

Run 2026-10-11 after promoting `dpl_GYmkx8XvRxWzWJAfBQUXMJoVVfWS` over
`dpl_JCxx5kF4nZSAVB4MBYXsHg4kgS44`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as previous
releases); this is the targeted remote set covering the shipped fixes.
The chevron morph itself was proven in-release by the local
`check-float-card` (18/18) and `check-motion-performance` suites plus
frame captures of the new morph in both directions (no ghost box, no
scrim, chevron clean at the edge).

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | 19/19 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 32/32 PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

Logs are the `.log` files beside this note.
