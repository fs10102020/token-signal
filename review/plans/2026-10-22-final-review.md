# Final review sheet — the four partials, 2026-10-22

Four workers run in isolated worktrees from `74e5fed`. This sheet is the merge
gate: an item is accepted only when the row's evidence is reproduced by the
orchestrator, not quoted from the worker.

## Acceptance criteria

### S1 — app.js extraction

- [ ] `app.js` no longer defines `bindFloatingStats`, `detailNotes` or the detail
      modal template; the moved code lives in real modules with named exports.
- [ ] The six-place registration is complete: `.vercelignore`, `sw.js`
      `RELEASE_FILES`, `build-standalone.py` file set + `EXPORTS_EXPECTED` +
      `IMPORTS_EXPECTED`, `preflight.mjs` syntax/text/required lists, docs lists.
- [ ] `scripts/lib/first-load.mjs` picks the new files up from imports (no hand
      list anywhere).
- [ ] First-load code gzip measured before/after; still under 300,000.
- [ ] No DOM id, class or copy changed — `check-screenshots` must pass without a
      baseline refresh.
- [ ] Standalone builds and `tests/build-standalone.test.mjs` passes.

### S7 — every adopted row carries a real link

- [ ] All 328 entries have an absolute `https://` evidence link.
- [ ] Existing specific vendor links are preserved; only link-less rows fall back
      to the commit-pinned upstream record.
- [ ] The fallback is provenance, not invention: the row is in the upstream file
      at that commit.
- [ ] A test fails if any entry lacks a link or a link is scheme-less.
- [ ] `generate-downloads --check` is current; integrity manifest regenerated if
      covered.

### D5 — one owner slug

- [ ] No live code path builds a `FeiZhuLulu` URL; `model.js` states the
      canonical owner without the "intentional legacy" caveat.
- [ ] Every assertion that pinned the legacy href moved with it.
- [ ] Historical receipts, CHANGELOG entries and data provenance untouched.
- [ ] A repo-wide grep report shows only historical/embedded occurrences.

### S3 — i18n lazy-load

- [ ] English stays inline; first paint never awaits a locale chunk.
- [ ] The other eleven locales load on demand; switching works for all twelve,
      including ar/ur RTL, ru plurals and decimal-comma numbers.
- [ ] A failed chunk fetch falls back to English with a visible, non-throwing
      state — covered by a test.
- [ ] The standalone build still inlines every locale and stays file://-usable.
- [ ] `sw.js` precaches the English core only and serves chunks network-first
      with cache fallback; offline second visit for an already-loaded locale
      works.
- [ ] `i18n:check` still proves key parity across all twelve locales.
- [ ] First-load code gzip drops measurably; report the number.
- [ ] ADR-0010 supersedes ADR-0008 with the decision, measurements and rollback.

## Final site review (after merge, before release)

- [ ] `npm run verify` 266+ checks, 0 failed, on a quiet host.
- [ ] Manual pass at 1440 dark/light and 390: ranking, chart, detail modal,
      compare, views, fee bands, language switch to de and ar, offline dialog.
- [ ] Offline/standalone: open `token-signal.html` from `file://`, switch to
      zh-CN and ar, confirm both render (S3's riskiest surface).
- [ ] Production: 47/47 parity both aliases, header contract, targeted remote
      suites green.
- [ ] CHANGELOG entry, receipt committed, skill current state updated.
