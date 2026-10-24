# Targeted remote verification — 2026-10-24 audit wave

The staged release ran with `--no-suites` (Vercel's managed-challenge budget),
so production browser coverage ran separately against the promoted deployment
`dpl_J2CRFgfLMaDB6AsbZzfQ5KCNNa2R`, paced >= 6 s between suites.

| Suite | Alias | Checks | Failed | Log |
| --- | --- | --- | --- | --- |
| `check-compact` | primary `token-signal.vercel.app` | 14 | 0 | `check-compact-primary.log` |
| `check-polish` | primary `token-signal.vercel.app` | 20 | 0 | `check-polish-primary.log` |
| `check-browser` | secondary `token-signal-fspersonal.vercel.app` | 35 | 0 | `check-browser-secondary.log` |
| `check-compact` | secondary `token-signal-fspersonal.vercel.app` | 14 | 0 | `check-compact-secondary.log` |

Total: **83 checks, 0 failed, 0 errors**. Each suite's own `results.json`
(under `qa-*/`) is committed beside its log; `*.log` is gitignored, so the logs
were force-added deliberately as receipt evidence.

Additional live proof for this wave (the reason it shipped):

- `Content-Security-Policy-Report-Only` on the primary alias now carries
  `manifest-src 'self'` (the 2026-10-23 REA capture showed the manifest blocked
  under `default-src 'none'`), and `/manifest.webmanifest` answers
  `200 application/manifest+json`.
