# Rollback drill

A rollback restores the deployment that production served before the last
release. The release already knows that deployment — it records `previous` and
prints the exact command in `release-report.md`.

## When to roll back

See the trigger list in `first-hour-watch.md` §4. In short: 5xx on either
alias, a page that does not render, a parity failure, or a mixed service-worker
release.

## The command

```sh
# The id/URL the receipt recorded (see review/release-<date>-<topic>/release.json -> previous)
node_modules/.bin/vercel rollback https://<previous-url> --yes
```

`vercel rollback` re-points the **primary** alias at the previous deployment.
It does not rebuild, does not re-upload, and does not touch git.

### Check both aliases

The command above is single-alias by design of the CLI. Immediately re-point
the secondary alias as well:

```sh
node_modules/.bin/vercel inspect https://token-signal.vercel.app --json
node_modules/.bin/vercel inspect https://token-signal-fspersonal.vercel.app --json
```

Both must report the **same** deployment id. If they differ, promote the
previous deployment explicitly:

```sh
node_modules/.bin/vercel promote https://<previous-url> --yes
```

## Verify the rollback

```sh
npm run verify:production -- --base https://token-signal.vercel.app \
  --extra https://token-signal-fspersonal.vercel.app \
  --output review/release-<date>-<topic>/rollback
```

Then, in a fresh profile on both aliases:

1. Ranking, chart and a detail modal render.
2. The build revision in the Offline dialog matches the **previous** commit.
3. Reload twice — the service worker must serve the restored release, not a
   cached candidate.
4. `curl -sSI` shows the expected security headers.

## Recording the outcome

Append to the release receipt:

- `rolledBackTo`: the deployment URL the rollback restored.
- The reason, in one sentence.
- The verification output path.
- Whether both aliases were confirmed.

The release script writes `rolledBackTo` on the automatic rollback path
(`scripts/release.mjs`, the production-verification failure branch). A **manual**
rollback is not scripted: record it by hand in the receipt and in
`tasks/todo.md`.

## Known gaps (must be closed, currently manual)

**R1 — the automatic rollback proof compares the wrong trees.** After an
automatic rollback the script re-runs `verify-production` against the restored
deployment, but the parity check compares the served files with the **failed
candidate's local tree**. For any release that changes bytes — which is every
release — that comparison fails by construction, so the automatic proof cannot
distinguish "rollback restored the right build" from "rollback did nothing".
Until it is fixed, verify a rollback manually against the previous release's
receipt (`review/release-<previous-date>-<topic>/release.json` records its file
hashes), not against the working tree.

**R3 — only the primary alias is verified.** Both the automatic rollback and
the post-promotion production check treat `token-signal.vercel.app` as the
target; `token-signal-fspersonal.vercel.app` is checked as an "extra" host for
parity but is never the thing that gets rolled back. A split alias would go
unnoticed by the script. Always confirm both with `vercel inspect` (above).

## What a rollback does not fix

- A bad **data** adoption: rolling back the deployment restores the previous
  `data/` bundle, which is the correct fix. Then revert the data commit so the
  next release does not re-ship it.
- A broken **alias** configuration or a platform-wide incident: the rollback
  will appear to succeed and the site will still fail. Check the Vercel status
  page before assuming the rollback worked.
- A cached service worker on a user's device: it converges on the next
  navigation because the cache name is derived from the release hashes.
