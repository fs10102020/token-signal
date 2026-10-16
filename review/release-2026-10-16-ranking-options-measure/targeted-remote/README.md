# Targeted production suites — ranking-options-measure

Run 2026-10-16 after promoting `dpl_2iZ4EZRZM5dqGsZRi3XNvZv1BoGU` over
`dpl_JBJTUbKqoyxkSoakupmqkWvCkYhS`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as recent
releases); this is the targeted remote set covering the shipped
ranking-options wave (confidence-column toggle, mobile density hide,
measure-switch restyle).

| Suite | Host | Result |
| --- | --- | --- |
| check-compact | https://token-signal.vercel.app | 13/13 PASS |
| check-polish | https://token-signal.vercel.app | 20/20 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 35/35 PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 13/13 PASS |

All four ran strictly serially at least 5s apart, exit 0 each, with no
challenge fingerprints (no 403s on the security-challenge path). Logs are the
`.log` files beside this note, captured with `tee` at run time; the raw
`results.json` for every run is included as `<suite>-<alias>.results.json`.

Coverage of the shipped wave on production: check-browser asserts the
confidence column rendering ("Confidence cell shows board-mapping confidence
and marks filter disagreements with a glossary-backed dagger"), check-compact
asserts the phone density hide ("Phone card layout hides the density option
that cannot apply") and the measure switch staying beside the title, and
check-polish asserts the restyled control ("Measure switch is unboxed and
uses short labels at every width").

Totals: 81 targeted remote checks, 0 failed. The release's internal local
verify was 253/253 across 24 suites on the frozen tree (run scoped under
`systemd-run --user --scope -p CPUWeight=600`), and candidate/production
parity was 46/46 and 92/92 across both aliases, with 0 exclusion leaks. The
baseline-refresh localization proof and byte-stability confirmations for the
shipped pixel change live in
[`../baseline-refresh-proof.md`](../baseline-refresh-proof.md).
