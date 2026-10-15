# Targeted production suites — pip-undock-tuck-feealign

Run 2026-10-15 after promoting `dpl_JBJTUbKqoyxkSoakupmqkWvCkYhS` over
`dpl_976ygkweaAvKGtaqVF27sUCoc8iP`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as recent
releases); this is the targeted remote set covering the shipped PiP
undock/tuck/fee-align wave plus the non-dock release tuck fix.

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | 19/19 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 35/35 PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

All four ran strictly serially at least 5s apart, exit 0 each, with no
challenge fingerprints (no 403s on the security-challenge path). Logs are the
`.log` files beside this note, captured with `tee` at run time; the raw
`results.json` for every run is included as `<suite>-<alias>.results.json`.

The PiP contract (`check-float-card`, including the live-tuck and non-dock
release-clear scenarios, 31/31) runs only locally — it was green in the frozen
release verify (251 checks / 24 suites, 0 failed) on the rebuilt standalone;
the remote set above confirms both aliases serve the released layout.
