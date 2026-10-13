# Targeted remote verification — boards-and-providers

Release `dpl_EWvwziduuGftj9wM73pWUJ8zkJaG` (2026-10-13), paced ≥8s apart per suite.

| Suite | Target | Result |
|---|---|---|
| check-compact | https://token-signal.vercel.app | 12/12 PASS |
| check-polish | https://token-signal.vercel.app | 19/19 PASS |
| check-browser | https://token-signal-fspersonal.vercel.app | 0 failures |
| check-compact | https://token-signal-fspersonal.vercel.app | 12/12 PASS |

Logs are tee-captured at run time (`*.log`, force-added; `*.log` is gitignored).
QX probe captures (`*.png`, `results.json`) are local artifacts, not committed.
