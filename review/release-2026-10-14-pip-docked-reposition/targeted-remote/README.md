# Targeted production suites — pip-docked-reposition

Run 2026-10-14 after promoting `dpl_976ygkweaAvKGtaqVF27sUCoc8iP` over
`dpl_7zWXWgMsNiJ2JWhjDqYL95gaEQmQ`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as recent
releases); this is the targeted remote set covering the shipped PiP
dock/reposition rework.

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

The PiP-specific contract (`check-float-card`, including the new docked-drag
and keyboard-reposition scenarios, 22/22) runs only locally — it was green in
the frozen full verify (241 checks / 24 suites, 0 failed) on both the source
server and the rebuilt standalone; the remote set above confirms both aliases
serve the released layout.
