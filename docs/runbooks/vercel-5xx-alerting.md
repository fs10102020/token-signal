# Vercel 5xx and bad-deploy alerting (without runtime telemetry)

The app has no runtime telemetry by design. Nothing inside the page reports an
error to a server, so "alerting" here means **noticing** a failure from the
outside: HTTP probes, the Vercel control plane, and the release receipts.

## What counts as a signal

| Signal | Where | Meaning |
|---|---|---|
| `5xx` on either alias | HTTP probe | The deployment or the platform is failing. Page-level errors cannot be seen from outside, so treat any 5xx as real. |
| `404` on a first-party asset | HTTP probe | A file is missing from the deploy set (allowlist mistake or partial upload). |
| Deployment state `ERROR` / `CANCELED` | `vercel ls`, dashboard | The build itself failed. Production is untouched unless it was promoted. |
| Alias pointing at an old deployment | `vercel inspect <alias> --json` | Promotion did not land, or someone rolled back. |
| Response time collapse | probe latency | Platform degradation or an asset retry storm. |
| Challenge `403` | probe | **Not** a failure — see below. |

## The 403 challenge is not an outage

Vercel's automatic mitigation answers with `403` and a
`server-timing` near `708s`, plus a body mentioning
`/.well-known/vercel/security/request-challenge`. It appears after roughly 2,000
requests in ten minutes from one client — the browser suites can trip it. It
recovers on its own once the window cools. Only the account owner can pause a
mitigation, and doing so is an interactive action; do not automate it.

Distinguishing rule: **a challenge keeps file parity green; a real failure
breaks it.** Run the parity check before concluding anything.

## Probing

```sh
curl -sS -o /dev/null -w 'token-signal.vercel.app/ %{http_code} %{time_total}s\n' https://token-signal.vercel.app/
curl -sS -o /dev/null -w 'token-signal.vercel.app/app.js %{http_code} %{time_total}s\n' https://token-signal.vercel.app/app.js
curl -sS -o /dev/null -w 'token-signal.vercel.app/data/points.json %{http_code} %{time_total}s\n' https://token-signal.vercel.app/data/points.json
curl -sS -o /dev/null -w 'token-signal-fspersonal.vercel.app/ %{http_code} %{time_total}s\n' https://token-signal-fspersonal.vercel.app/
curl -sS -o /dev/null -w 'token-signal-fspersonal.vercel.app/app.js %{http_code} %{time_total}s\n' https://token-signal-fspersonal.vercel.app/app.js
curl -sS -o /dev/null -w 'token-signal-fspersonal.vercel.app/data/points.json %{http_code} %{time_total}s\n' https://token-signal-fspersonal.vercel.app/data/points.json
```

Record the three expected states: `200` (healthy), `403` + challenge marker
(mitigation), anything else (investigate).

## Deployment-level checks

```sh
node_modules/.bin/vercel ls token-signal --yes           # recent deployments + state
node_modules/.bin/vercel inspect https://token-signal.vercel.app --json
node_modules/.bin/vercel inspect https://token-signal-fspersonal.vercel.app --json
```

`inspect` returns the deployment id, the immutable URL, the aliases and the
build metadata. Compare both aliases: they must resolve to the **same**
deployment id. A split alias is a real incident (see `rollback.md`, gap R3).

## Parity check

```sh
npm run verify:production -- --base https://token-signal.vercel.app \
  --extra https://token-signal-fspersonal.vercel.app \
  --output /tmp/token-signal-parity
```

It never uploads. A clean run is the strongest available evidence that the
served bytes are the released bytes.

## Escalation

1. **Single alias 5xx, other alias healthy** — check `vercel inspect` for both;
   re-point the broken alias (or roll back) and record it. This is the R3 gap.
2. **Both aliases 5xx** — roll back to the previous deployment
   (`rollback.md`), then investigate the candidate from its immutable URL.
3. **Build failing, production fine** — do not roll back. Fix the build; the
   last good deployment is still serving.
4. **Parity failing while HTTP is 200** — the served build is not the released
   tree. Roll back and treat it as a release-process bug.

## What we deliberately do not have

- No uptime monitor with paging (would require a third-party account and a
  data-processing decision).
- No error tracking, no analytics, no log drain.
- No SLO. The working targets are the release gates themselves: parity green,
  headers present, suites green, and the first-hour checklist clean.

If monitoring is ever added, it must be recorded as an ADR first — the privacy
stance is a product decision, not an implementation detail.
