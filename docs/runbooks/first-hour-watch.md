# First-hour watch

Run this after every production release. The release itself is atomic — the
candidate is promoted to 100% at once — so the first hour is the only window in
which a bad build reaches every user before anyone notices.

Monitoring is absent **by design**: the app ships no telemetry, no analytics and
no third-party beacons (see `docs/privacy.md`). Every signal below is a manual
check you perform, not an alert you receive.

## 0. Before you start

- The release wrote a receipt under `review/release-<date>-<topic>/`. Open
  `release-report.md` and `release.json` side by side.
- Note the promoted deployment id, the previous deployment id and the aliases.
  The rollback command is already printed in the report:
  `vercel rollback <previous-id> --yes`.

## 1. Minutes 0–5: is it up at all?

```sh
curl -sS -o /dev/null -w '%{http_code} %{size_download}\n' https://token-signal.vercel.app/
curl -sS -o /dev/null -w '%{http_code} %{size_download}\n' https://token-signal-fspersonal.vercel.app/
curl -sS -o /dev/null -w '%{http_code} %{size_download}\n' https://token-signal.vercel.app/app.js
```

Expected: `200` for all three, and `app.js` within a few KB of the local file
size. **Both aliases must answer** — the release promotes one deployment, but
both hostnames must serve it.

### Reading a 403 correctly

A `403` with a `server-timing` value around `708s` and a body mentioning
`/.well-known/vercel/security/request-challenge` is Vercel's automatic
mitigation challenge, **not** a broken deploy. It appears after roughly 2,000
requests in ten minutes from one client (the browser suites can trigger it).
Tell them apart:

| Signal | Challenge | Real failure |
|---|---|---|
| Status | `403` | `5xx`, or `404` on an asset |
| `server-timing` | ~`708s` | anything else |
| Body | `request-challenge` marker | app HTML, or a Vercel error page |
| File parity check | passes | fails |
| Recovers by itself | yes, after the window cools | no |

Do not redeploy or roll back for a challenge. Wait for the window to cool and
re-check.

## 2. Minutes 5–15: does the app actually work?

Open both aliases in a fresh profile (not the profile that ran the suites).

1. **Ranking renders** — rows, grades, budget presets. Not "Loading pricing
   snapshot…" forever.
2. **Chart renders** — dots, axis labels, the promo fence if a promo is active.
3. **Detail modal** — open one row, check the evidence fold and its links.
4. **Views** — save a view, reload, apply it. The UI language must not change
   when the view is applied.
5. **Language** — switch to `de` (or `?lang=de`) and confirm decimal commas
   (`$1.234,50`), then back to `en` for byte-identical `$1,234.50`.
6. **Offline dialog** — open it; the build revision line must match the commit
   the release recorded.
7. **Service worker** — reload twice. The second load must be the new release
   (check the build revision again), not a cached old one.

## 3. Minutes 15–45: the machine checks

```sh
npm run verify:production -- --base https://token-signal.vercel.app \
  --extra https://token-signal-fspersonal.vercel.app \
  --output review/release-<date>-<topic>/first-hour
```

This compares every deployable file's SHA-256 against the local tree, checks
both aliases, the security headers, compression and the exclusion probes. It
never uploads.

Expected: every file matches, `0` exclusion leaks, all header fields present.
A single mismatch means the promoted build is not the tree you think it is —
roll back.

## 4. Rollback triggers

Roll back immediately, without waiting for a second opinion, when any of these
is true:

- Either alias returns `5xx` for more than a minute, or serves an error page.
- The ranking or chart fails to render on a cold load in a fresh profile.
- File parity fails against the released tree.
- The service worker serves a mixed release (old HTML with new JS, or vice
  versa).
- A data-integrity failure is visible (the app refuses to render and shows the
  integrity error).

Procedure: `docs/runbooks/rollback.md`. Record the outcome in the receipt — see
"Recording the outcome" there.

## 5. Minutes 45–60: close the loop

- Append the watch result to the release receipt: either "first hour clean" or
  what failed and when.
- If the release was rolled back, open a follow-up item in `tasks/todo.md`.
- If the challenge appeared, note it; it is not a release failure but it does
  mean the next verification run should be paced (`SUITE_DELAY_MS`).
