# Light theme color revision — plan

## Goal

Make the light theme brighter and more vibrant without changing the dark theme,
the data-driven identity colors, or the repository's accessibility gate.
`scripts/check-browser.mjs` (lines 113–122) already asserts that, for all five
light accents, `--text`, `--muted`, `--accent`, `--ok`, `--warn`, and `--bad`
each keep **≥ 4.5:1** contrast against `--panel` (#fff). That gate fixes the
boundary; this plan moves the palette from the 6–7:1 range down to the
4.8–5.7:1 band where more chroma is available.

## Review findings

- The light tokens were chosen almost purely for contrast. Measured on white:
  `--accent` 6.35:1, `--ok` 7.07:1, `--warn` 6.98:1, `--bad` 7.12:1. Forcing
  those ratios is what turns the colors into dark forest green, olive brown,
  and wine red.
- The amber accent (`#825900`, contrast 6.22:1) is a dark brown, and the
  `--warn` token (`#765300`) is almost the same color: **ΔE76 4.8**. In the
  attached screenshot the amber chrome (bars, slider, values) and the "okay"
  points all read as the same muddy brown.
- `--api` (`#7046a2`) and the four light accent variants (lime `#466d0b`,
  teal `#086d61`, violet `#7045b9`, amber `#825900`) are all similarly
  over-darkened.
- Yellow is the one hue that cannot be both vivid and ≥ 4.5:1 on white: its
  luminance is green-dominated, so an accessible "warning" color tops out
  around 4.9:1. The warning token therefore stays a rich golden amber while
  the amber *accent* moves to a vivid orange, which also separates the two
  roles.
- Body text (`--text` 15.6:1) and secondary text (`--muted` 6.13:1) already
  read well; `--muted` only gets a small lift toward a clearer blue-gray.

## Proposed light palette (`styles.css`)

Base `:root[data-theme=light]`:

| Token | Old | New | New contrast on #fff | Change |
| --- | --- | --- | ---: | --- |
| `--bg` | `#f3f6fa` | `#f5f8fc` | — | slightly brighter |
| `--panel` | `#fff` | `#fff` | — | unchanged |
| `--panel2` | `#eaf0f7` | `#e8eff9` | — | clearer blue tint |
| `--line` | `#c8d2df` | `#cbd8e8` | — | clearer blue tint |
| `--text` | `#172438` | `#172438` | 15.60 | unchanged |
| `--muted` | `#52637a` | `#5b6b82` | 5.43 | lighter, bluer |
| `--accent` | `#235eb1` | `#2563eb` | 5.17 | vivid blue-600 |
| `--ok` | `#19653e` | `#15803d` | 5.02 | vivid green-700 |
| `--warn` | `#765300` | `#a16207` | 4.92 | golden amber |
| `--bad` | `#a22c35` | `#dc2626` | 4.83 | vivid red-600 |
| `--api` | `#7046a2` | `#7c3aed` | 5.70 | vivid violet-600 |
| `--accent-ink` | `#fff` | `#fff` | — | white ink still ≥ 4.8:1 on every accent |

Light accent variants (all are the brightest passing shade for their hue):

| Accent | Old | New | New contrast on #fff |
| --- | --- | --- | ---: |
| blue (base) | `#235eb1` | `#2563eb` | 5.17 |
| lime | `#466d0b` | `#4d7c0f` | 4.99 |
| teal | `#086d61` | `#0f766e` | 5.47 |
| violet | `#7045b9` | `#7c3aed` | 5.70 |
| amber | `#825900` | `#c2410c` | 5.18 |

Separation checks:

- `--warn` vs amber accent: ΔE76 **30.1** (was 4.8) — the two roles no longer
  read as the same brown.
- Grade colors: ok/warn ΔE76 68.8, ok/bad 112.8, warn/bad 47.8 — the
  green/gold/red scale stays clearly distinguishable.
- Worst gate value for any accent: **4.83:1** (`--bad`), comfortably above the
  4.5:1 assertion.

Initial review risk, resolved before publication: brilliant colors lowered
contrast on secondary tinted surfaces (for example grade text on a selected
row's original `--tint` background landed at ~4.2–4.5:1). The release review
below adjusted the light-only tint and added a rendered contrast check.

## Out of scope

- Dark theme tokens: unchanged (the user says dark mode looks good).
- `meta.categoricalColors` split-identity colors: audited data, byte-stable,
  and used identically in both themes. 56 of 149 are below 3:1 on white; a
  theme-aware variant would require new data plus re-auditing ΔE76 and a
  theme-change re-render. Noted as a possible follow-up.
- Markup, JavaScript, tests, or data.

## Implementation steps

1. Update the `:root[data-theme=light]` token block in `styles.css`.
2. Update the four `:root[data-theme=light][data-accent=…]` override rules.
3. No other files change.

## Verification

1. `node --check` is unnecessary (CSS only); run `git diff --check`.
2. `node --test tests/*.test.mjs` — confirms data/model behavior is untouched.
3. Start the static server (`python3 -m http.server 3000 --bind 127.0.0.1`)
   and run `env TEST_URL=http://127.0.0.1:3000 node scripts/check-browser.mjs`.
   This executes the five-light-palette 4.5:1 assertion, appearance
   persistence, and the responsive/interaction checks.
4. Capture light-mode screenshots (default blue and amber accent) to
   `/var/tmp` and inspect them against the prior light rendering for vibrancy
   and legibility. Stop the server afterwards.

## Rollout

Local change only. If the user wants it published, rebuild the standalone and
deploy with the pinned CLI per `AGENTS.md` / `DEPLOYMENT.md`:

```sh
python3 scripts/build-standalone.py
npx --yes vercel@59.26.0 deploy --prod
```

## Execution result — 2026-09-28

Executed exactly as planned; only `styles.css` (light tokens and four light
accent overrides) and this plan file changed.

- `node --test tests/*.test.mjs`: 36/36 pass. `git diff --check`: clean.
- `scripts/check-browser.mjs`: all checks pass, including "Five light palettes
  meet 4.5:1 text contrast; appearance persists outside URL".
- `scripts/check-chart.mjs` 17/17, `scripts/check-connections.mjs` 9/9, and
  `scripts/check-polish.mjs` all pass with zero page/first-party errors.
- Rendered light screenshots for all five accents, split-color mode, the
  ranking table, and a 390px phone view were inspected at
  `/var/tmp/token-signal-light-review/`. Pixel sampling confirmed exact
  rendered accents (`#c2410c` amber, `#2563eb` blue) and no browser errors.
- Dark-theme rendering was inspected and is unchanged.
- `python3 scripts/build-standalone.py` rebuilt `../token-signal.html` with the
  new light tokens embedded.

The change is local only; no upload was performed.

## Release review and publication — 2026-09-29

The release review compared the current tree with the prior deployment's 29
public-file hashes. Only `styles.css` differed. It also found an accessibility
gap in the original execution: the five-color gate checked white panels, while
the 10% accent-tinted selected ranking rows reduced grade-label contrast to
4.16–4.41:1. The light theme now uses a 4% selection tint. The rendered
selected-row gate in `scripts/check-browser.mjs` checks all five accents and
passes at 4.55:1 or higher. The dark theme remains unchanged.

All local release gates passed: 36 Node tests, 89 browser checks across seven
serial suites, JavaScript syntax, and `git diff --check`. The standalone was
rebuilt. The pinned Vercel CLI dry run included all 32 intended files and
excluded internal files. Production deployment
`dpl_8QY7PgqzDFn2ox7SxBpscQVBiecx` is Ready at
`https://token-signal-bzjuph1lq-fspersonal.vercel.app`. All 29 public files
matched local SHA-256 on the immutable URL and both aliases (87/87); all 27
exclusion and nine security-header checks passed. The production browser
suites passed 88 checks, including live Refresh and 72 responsive renders.
`DEPLOYMENT.md` and `review/release-2026-09-29-light/verification.json` carry
the full receipt and runtime evidence. The preceding local-only status is
historical.
