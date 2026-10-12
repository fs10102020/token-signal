# Targeted production suites — data-2026-10-08

Run 2026-10-12 after promoting `dpl_CSZ1JbBaxQ7ECR9bZmM7svh2S6ki` over
`dpl_6vMDPgm2y4UkZbkvARjWAmDc9qNZ`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as the
2026-10-05 and 2026-10-11 releases); this is the targeted remote set, each run
paced >=8s apart. All four runs green, 0 failed.

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | 19/19 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | PASS, 0 failures |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

The adoption ships 328 priced rows (ten reviewed Claude 5.5 additions), the
live AA v4.3.2 catalogue (697 variants, 65/75 families matched) and the
cover-safe chart-interaction suite preconditions; both aliases serve the new
snapshot with identical file parity (39/39). Logs are the `.log` files beside
this note; the raw results JSON for the compact runs is included.
