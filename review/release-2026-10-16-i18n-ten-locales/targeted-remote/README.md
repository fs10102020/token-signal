# Targeted production suites — i18n-ten-locales

Run 2026-10-16 after promoting `dpl_CiehTz2oRFwARSyPzkrgXZx23BVy` (immutable
https://token-signal-d0lp2znux-fspersonal.vercel.app) over
`dpl_2iZ4EZRZM5dqGsZRi3XNvZv1BoGU`. The staged release ran with `--no-suites`
to stay under Vercel's managed-challenge budget (same trade as recent
releases); this is the targeted remote set covering the shipped ten-locale
i18n wave and the footer rebalance it introduced.

| Suite | Host | Result |
| --- | --- | --- |
| check-i18n | https://token-signal.vercel.app | 5/5 PASS |
| check-browser | https://token-signal.vercel.app | 35/35 PASS |
| check-compact | https://token-signal.vercel.app | 13/13 PASS |
| check-polish | https://token-signal.vercel.app | 20/20 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 35/35 PASS |
| check-compact | https://token-signal-fspersonal.vercel.app | 13/13 PASS |

All six ran strictly serially at least 5s apart, exit 0 each, with no
challenge fingerprints (no 403s on the security-challenge path — greps of
every log come back clean, and file parity was unaffected). Logs are the
`.log` files beside this note, captured with `tee` at run time; the raw
`results.json` for every run is included as `<suite>-<alias>.results.json`.

Coverage of the shipped wave on production:

- check-i18n asserts all twelve locales carry identical key sets and every
  page hook resolves, the picker flips `html lang`, persists and round-trips
  through `?lang=`, zh mode renders Chinese on every surface (亿/万 units) and
  keeps the 390px layout intact, and ar/ur flip the document to `dir=rtl`
  while LTR locales stay `ltr` (the endonym picker options are exercised as
  part of the locale-set check; the page-hook check resolves the
  twelve endonym labels rendered in the select).
- check-browser asserts the full UI contract (ranking, chart, dialogs, PiP
  card, busy/aria-busy states, local assets) after the footer rebalance.
- check-compact asserts the compact header/footer behavior at phone widths —
  the footer row the language select now sits in.
- check-polish asserts control families, text-spacing/RTL stress on ranking
  values and controls, and dialog usability at every width.

Totals: 121 targeted remote checks, 0 failed. The release's internal local
verify was 254/254 across 24 suites on the frozen tree (run scoped under
`systemd-run --user --scope -p CPUWeight=600`, no motion trip: check-motion-
performance green), and candidate/production file parity plus exclusion
probes were 46/46 (120 probes, 0 leaks) and 92/92 across both aliases (120
probes, 0 leaks, 12 integrity files) inside the release receipt.

## Known gaps (from the release commit body)

- scenarioLocal and the zh-only `{level}`/`{scenario}` raw values keep
  English in the new locales (existing locales byte-identical).
- The zh-only mobile card `:before` labels (score/confidence/fee/cost) stay
  English outside zh, as do the raw scenario/level values above.
- ru plural forms: the two-form singular/plural key pairs do not cover
  Russian's three-form rules.
- Spanish keeps decimal commas (e.g. 2,5%): no suite parses numbers out of
  localized strings; verified before keeping.
- No 320px document overflow for any of the 12 locales in the default view
  (measured at 320/390/1440); de/ru-heavy views remain a watch item.
- hi/bn/ar/ur render via system-font fallback (Noto on this host); the font
  stack is unchanged and a screenshot check found no tofu.
- RTL rendering is validated at the direction/script level only (dir flip +
  own-script text); mirrored layout polish is a follow-up watch item.
