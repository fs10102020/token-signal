# Release report — single-row wide header fix (2026-10-02)

Status: **published and verified** on `fspersonal/token-signal`.

## What changed

1. **No 1440px preset wrap with a collapsed sidebar.** Above `87.0625em` the
   header is now explicitly one row (`flex-wrap: nowrap`) and the content-fit
   title does not shrink (`flex: 0 0 auto`). The preset scroller absorbs the
   shrink and scrolls instead of pushing the chips to a second line. The
   previous accepted deviation — a wrapped preset row at 1440px when the filter
   sidebar is hidden — no longer occurs at any wide width.
2. **Toolbar separation is explicit and regression-checked.** With the chart
   expanded the toolbar returns to the header row; the 16px header column gap
   keeps at least a 2px separation between the preset scroller and the toolbar.
   No header elements touch.
3. **Docs and regression updated** (`AGENTS.md`, `AGENT-HANDOFF.md`,
   `scripts/check-topbar-presets.mjs`). The top-bar suite now asserts the
   single row, the graph-edge alignment and the expanded toolbar gap at
   1393/1440/1524/1920px in both filter states, and adds one expanded-row check.

## Package

- 33 allowlisted files, 4,583,303 bytes: 30 public files (five data files,
  19 assets), plus `vercel.json`, `package.json`, `.vercelignore`.
- Only `styles.css` differs among public files from the previous verified
  release `dpl_A5tneJZNoyc1CKAJhbBzKXqd5TBE`; the other 29 public hashes match.
- Internal docs, scripts, tests, review artifacts, `.env.local`, `.vercel/`,
  `.git/` and `node_modules/` remain excluded.

## Verification

- Local: 41/41 Node tests, `node --check` on three runtime files, `git diff
  --check` clean, 121 browser checks across ten serial suites (0 failures,
  0 page errors), including three local-only standalone checks against the
  rebuilt `../token-signal.html`.
- Production on `https://token-signal.vercel.app`: 118 checks across ten
  serial suites, 0 failures and 0 page errors, including 72 responsive
  redesign renders and both filter states at 1440/1524/1920px.
- Public proof: 90/90 public SHA-256 comparisons match on the immutable URL
  and both aliases; all three roots match `index.html`; 54/54 internal-file
  probes return 404; 9/9 security-header checks pass.
- Machine-readable evidence: `verification.json` in this directory.

## Git

The working tree is committed locally at `53bd35e` on `main` (parent
`f6e7a37`). No remote, no credential helper, no token was configured or
printed. The prior branch `codex/chart-focus-data-refresh` still points at
`f6e7a37`.

## Limits

Chromium-based verification only; spoken screen readers, native browser zoom,
other engines, physical touch devices and field performance remain
unverified.
