# ADR-0006: Ship a Content-Security-Policy in Report-Only mode first

## Status

Accepted; Report-Only implemented 2026-10-18

## Date

2026-10-16

## Context

The site has no Content-Security-Policy today. It already sends
`X-Content-Type-Options: nosniff`, `Referrer-Policy`,
`Strict-Transport-Security`, `X-Frame-Options: DENY` and a restrictive
`Permissions-Policy` from `vercel.json`. `scripts/verify-production.mjs`
currently asserts only the first two; HSTS is recorded but not asserted.

A strict policy has two constraints here:

- `index.html` carries an inline theme bootstrap script that runs before first
  paint. Static hosting cannot mint a per-request nonce, so the script needs a
  hash.
- Templates and runtime code write inline styles. `style-src 'unsafe-inline'`
  is therefore part of the practical policy even though it weakens style
  protection.

The 2026-10-16 security review recommended a report-only tripwire now and a
later decision on enforcement, rather than either enforcing blind or accepting
no policy at all.

## Decision

Ship `Content-Security-Policy-Report-Only` with this baseline:

```text
default-src 'none'; script-src 'self' 'sha256-<bootstrap-hash>'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; img-src 'self' data: blob:; font-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

The hash is computed from the inline theme bootstrap in `index.html` and must
be recomputed whenever that script changes. The policy covers the same-origin
runtime, the two GitHub endpoints used by `Refresh`, the service worker and
embedded image data.

Also:

- Remove the obsolete `interest-cohort=()` token from the
  `Permissions-Policy` in `vercel.json`.
- Extend `scripts/verify-production.mjs` to assert the full header set
  (`Content-Security-Policy-Report-Only`, HSTS, `X-Frame-Options`,
  `Permissions-Policy`, nosniff and referrer), not just nosniff and referrer.
- Do not enforce yet. Enforcement requires a clean violation-free release
  cycle and a deliberate re-audit of the inline bootstrap and inline styles.
  The project's prior "never enforce CSP on this markup" position is not
  silently reversed: a new ADR must supersede this one before an enforcing
  policy ships.

Implementation shipped in code on 2026-10-18: `vercel.json` sends the policy
as `Content-Security-Policy-Report-Only`, `Permissions-Policy` no longer
carries `interest-cohort=()`, and `scripts/verify-production.mjs` asserts the
complete header set through `scripts/lib/headers.mjs`. `tests/headers.test.mjs`
pins the bootstrap hash to `index.html`, so an edited inline script without a
matching header update fails preflight.

## Alternatives Considered

### Enforce the policy now

Rejected. One missed inline script or style source would break the UI, and
there is no violation history yet. Report-Only gives the same policy expression
without a hard failure.

### Accept the risk and ship no CSP

Rejected. The policy is inexpensive, and a report-only header is a useful
tripwire for injected or unexpected sources without changing behavior.

### A nonce-based strict policy

Not feasible on static hosting, which cannot generate a fresh nonce per
response. The bootstrap hash plus `style-src 'unsafe-inline'` is the practical
static-host policy.

## Consequences

- Report-Only does not block anything. Violations appear in the browser
  console and in suite logs; there is no report collector, which is consistent
  with the privacy stance ([ADR-0005](0005-privacy-no-telemetry.md)).
- `style-src 'unsafe-inline'` leaves a real gap for style injection. That is an
  accepted limitation of the current markup, not an oversight.
- The bootstrap hash is a maintenance point: editing the inline script without
  updating the header produces a false violation report and, after enforcement,
  a broken first paint.
- Moving from Report-Only to enforcement is a separate decision with its own
  ADR, evidence cycle and release note. It is not an automatic follow-up.

## Follow-on

Enforcement is not started. Before a superseding ADR may flip the header to
enforcing, all of the following must hold:

- At least one full release cycle under Report-Only with no unexpected
  violations in the suite console logs.
- A re-audit of the inline theme bootstrap and the runtime-written inline
  styles, including recomputing the bootstrap hash from the then-current
  `index.html`.
- A deliberate supersession of the project's earlier "never enforce CSP on this
  markup" position — the enforcing policy is a new decision, not a silent
  status change.
- A policy-surface audit. The baseline has no explicit `manifest-src`; confirm
  the web app manifest fetch under the policy and add `manifest-src 'self'`
  (or an explicit equivalent) if a browser reports it.
