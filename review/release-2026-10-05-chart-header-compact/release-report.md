# Release report — chart-header-compact (2026-10-05)

Published deployment **dpl_Du7VowTYkLXgm5LoeTkdTXNna1kK** at https://token-signal-dmru2u6cp-fspersonal.vercel.app, promoted over `dpl_EJCwCjt7y53gx1CTcrsG8ogCCYpy`.

- Source: `c56c8ce79a5ec48ead50d031f5fa322ced63e08a` (clean tree).
- Package: 40 files (4,650,850 bytes).
- Candidate: 39/39 file matches, 120 exclusion probes (0 leaks), 5 integrity files.
- Production: 78/78 file matches across both aliases, 120 exclusion probes (0 leaks), 10 integrity files, and **64 targeted suite checks** — check-compact (7) and check-polish (19) on the primary alias, check-browser (31) and check-compact (7) on the secondary — 0 failed.
- Local: the frozen files passed the full local verify, **177 checks / 17 suites**, including the new shared-top-edge, compact-size and select-family assertions.

## Verification scope

The full remote suite matrix was skipped (`--no-suites`) because Vercel's automatic system mitigation challenges this client after roughly 2,000 requests per 10 minutes per alias (see `review/release-2026-10-05-sw-shell-refresh/release-report.md`). Production parity and the targeted suites ran clean; a project owner can run `vercel firewall system-mitigations pause` interactively, re-run `npm run verify:production`, then `vercel firewall system-mitigations resume` for the full matrix.

Evidence: `candidate/verification.json`, `production/verification.json`, `production/targeted-*.{log,json}`. Rollback command: `vercel rollback dpl_EJCwCjt7y53gx1CTcrsG8ogCCYpy --yes`.
