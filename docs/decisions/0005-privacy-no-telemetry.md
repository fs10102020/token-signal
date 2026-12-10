# ADR-0005: Privacy: no telemetry, no third-party calls on load, device-local only

## Status

Accepted

## Date

2026-09-08 (initial build); backfilled 2026-10-17

## Context

Token Signal compares subscription pricing for anonymous visitors. There is no
account, no transaction and no reason to identify a reader. The project also
treats the absence of telemetry as a product property: no analytics, no
session recording, no error-reporting SDK and no scheduled monitors.

At the same time, the data-refresh feature must reach upstream GitHub on
demand, and the offline service worker must cache the release. Those are the
only places where network behavior needs a stated boundary.

## Decision

- No accounts, analytics, telemetry, cookies, session storage, IndexedDB,
  server-side storage or scheduled monitoring. No third-party scripts, CDNs or
  external webfont requests: styling uses the self-hosted `assets/fonts/AlloVariable.woff2`
  variable face (`font-src 'self'`, embedded inline in the standalone build) plus
  local system fallbacks for non-Latin scripts.
- Page loads fetch only same-origin files. Opening a model detail may lazily
  fetch the same-origin evidence bundle or board-configuration file. Nothing is
  sent to a third party.
- `Refresh` is user-initiated. It sends a request to
  `api.github.com/repos/Fei2411/real-api-pricing/commits/main` and then
  `raw.githubusercontent.com/.../derived/points.json`. The request carries no
  app or account data; like any HTTP request, it exposes the client's IP to
  GitHub.
- Outbound source and attribution links open only when the reader follows
  them.
- The service worker caches the published release (same-origin HTML, CSS,
  scripts, data and icons). `Offline data -> Clear offline data` deletes those
  caches and unregisters the worker.

Device-local storage is limited to these keys:

| Key | Contents |
| --- | --- |
| `ts-theme-mode`, `ts-theme-accent` | Appearance preferences. |
| `ts-stats-card` | Floating statistics card position and dock state. |
| `ts-views` | Saved views, watchlist and budget presets (current version 2; version-1 records migrate on read). |
| `ts-ranking-view` | Column visibility and row density. |
| `ts-lang` | Language preference. |
| `ts-providers` | Browser-local custom relay provider rates. |

All of these keys are optional. Clearing site data removes them. Saved views,
the watchlist and custom providers stay device-local and never enter share URLs
or exports of another user's data.

`docs/privacy.md` is the reader-facing inventory; this ADR is authoritative if
the two disagree, and both must be updated together when storage or network
behavior changes.

## Alternatives Considered

### Privacy-friendly analytics or error reporting

Rejected. A hosted analytics or error service is still a third-party request
and a data processor, and it contradicts the no-telemetry stance. Release
evidence comes from local suites and receipts instead.

### Cookies for preferences

Rejected. `localStorage` keeps preferences on the device without sending them
with every request, and the site needs no cookie banner or consent flow.

### Server-side accounts or sync

Rejected. The site is static and has no backend; saved views and custom
providers are device-local by design.

### A CDN or hosted webfont

Rejected. Assets and data are same-origin and bundled. The standalone edition
must also work without a network, so an external font would be a hard
dependency with a privacy cost.

## Consequences

- There is no runtime usage, performance or error telemetry. Diagnosing a
  field problem depends on a reproducible report, the local suites and the
  release receipts; Vercel's hosting logs remain outside the application.
- Any future analytics, error reporting, remote font or third-party API needs a
  new ADR superseding this one and a matching update to `docs/privacy.md`.
- The CSP decision ([ADR-0006](0006-csp-report-only.md)) is compatible with this stance: Report-Only
  violations surface in the browser console and suite logs, with no report
  collector or third-party endpoint.
- Offline mode keeps the same boundary: the cache is populated from the
  site's own release files.
