# Targeted production suites — pip-morph-rework

Run 2026-10-12 after promoting `dpl_6vMDPgm2y4UkZbkvARjWAmDc9qNZ` over
`dpl_GYmkx8XvRxWzWJAfBQUXMJoVVfWS`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget, so this is the targeted remote
set covering the reworked PiP dock/undock morph: the tuck and reveal were
proven in-release by the local `check-float-card` (18/18) and
`check-motion-performance` suites, by frame-bracket captures of all four
directions (card pixels never paint outside the screen-edge window; dock
landings are pixel-identical to the settled tab), and by a vision-model defect
scan of real-backdrop mid-morph frames (clean; only the card's own drop shadow
is flagged, which is expected elevation).

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | 19/19 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 32/32 PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

Logs are the `.log` files beside this note.
