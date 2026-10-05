# Release report — sw-shell-refresh (2026-10-05)

Published deployment **dpl_EJCwCjt7y53gx1CTcrsG8ogCCYpy** at https://token-signal-qv9rkm51w-fspersonal.vercel.app, promoted over `dpl_GxMf45mC8ZdgQnMnTWng1rwENAc3`.

- Source: `0bec0e8` (clean tree).
- Package: 40 files (40 deploy files, 39 public).
- Candidate: 39/39 file matches, 120 exclusion probes (0 leaks), 5 integrity files. Browser suites were blocked by Vercel's automatic mitigation (System Rule challenge) on the deployment URL.
- Production: 78/78 file matches across both aliases, 120 exclusion probes (0 leaks), 10 integrity files, and 68 targeted suite checks (check-browser + check-offline on both aliases), 0 failed.
- Local: the frozen files passed the full local verify, **177 checks / 17 suites**, including the seven new service-worker unit tests and the browser offline lifecycle.

## Verification scope (environment incident)

Vercel's automatic system mitigation challenged the test client IP after roughly 2,000 requests per 10 minutes to each alias (persistent System Rule, windows of ~10 minutes, primary at 05:58, 06:18, 06:33 and secondary at 06:41 UTC). This blocked the full remote suite matrix on both the candidate and production URLs. The agent-side pause command is refused by design (`dangerous_operation_requires_user`); a project owner can run `vercel firewall system-mitigations pause` interactively, re-run `npm run verify:production`, then `vercel firewall system-mitigations resume`.

Evidence: `candidate/verification.json`, `production/verification.json`, `production/targeted-*.{log,json}`. Rollback command: `vercel rollback dpl_GxMf45mC8ZdgQnMnTWng1rwENAc3 --yes`.
