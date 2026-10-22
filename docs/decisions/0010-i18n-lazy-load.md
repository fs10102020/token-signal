# ADR-0010: Per-locale i18n lazy loading; English inline, the other eleven on demand

## Status

Accepted — supersedes [ADR-0008](0008-i18n-lazy-load-deferred.md).

## Date

2026-10-22

## Context

[ADR-0008](0008-i18n-lazy-load-deferred.md) deferred per-locale lazy loading
because two assumptions held it back: the standalone build inlines `i18n.js`
and must stay `file://`-usable in every language, and the service worker
precaches the release. It also recorded that the runtime change was not
proof-green: the unit tests, the first-load drift guard, the standalone
build's export counter and the preflight gate all needed work that did not
fit the wave it was deferred from.

That work is done here, and the deferral is reversed.

The measurement that motivated it still holds at the pre-change HEAD
(`74e5fed`):

- the nine-file first-load graph (`index.html`, `styles.css`, `app.js`,
  `app-core.js`, `model.js`, `chart.js`, `views.js`, `providers.js`,
  `i18n.js`) totals **284,676 gzip bytes**;
- `i18n.js` alone is **725,512 bytes raw / 186,499 gzip** — **65.5% of the
  gzip first-load code**, and 100% of it for a visitor who reads only
  English;
- the file carried twelve dictionaries of 669 base keys each (Russian adds 15
  `*Few` forms), of which the English block is a small minority.

## Decision

**English stays inline; the other eleven dictionaries ship as one chunk per
locale and are imported on demand.**

### File layout

| File | Role | First load? |
| --- | --- | --- |
| `i18n.js` | the runtime (`t`, `tCount`, plural resolver, number formatting, `applyTranslations`, the locale registry) plus the **inline English dictionary** | yes |
| `i18n/<code>.js` × 11 | one self-registering module per non-English locale | no, on demand |
| `i18n-all.js` | Node-only aggregator that imports all eleven chunks so tests, tooling and the browser suites see the full key space | never shipped |

Every dictionary string exists **exactly once** in the repository: English in
`i18n.js`, each other locale in its own chunk. The chunks are produced by
`scripts/split-i18n.mjs`, which can split a monolithic dictionary into the
layout (`--split`), join the layout back into the monolithic form (`--join`)
and verify that the checked-in files are exactly what the split produces
(`--check`, the default). `npm run i18n:check` runs that verification, so the
split is reproducible and drift fails the gate instead of shipping.

### Loading contract

`i18n.js` exports `ensureLocale(code)`, `hasLocale(code)` and
`registerLocale(code, dict)`. `ensureLocale` imports `./i18n/<code>.js` with a
**runtime-built specifier**, so the chunks stay out of the static import
graph and out of the first-load budget. It resolves to the locale that is
actually available: the requested one, or English when the chunk could not be
fetched. The import is caught, so a failed chunk never rejects into the
page.

`app.js` loads the active locale before it applies translations:

- `initLanguage()` is async and awaits `ensureLocale()` before the first
  render, so a non-English URL never paints English labels under a foreign
  `<html lang>`;
- the picker awaits `ensureLocale()` before switching. A chunk that cannot be
  fetched leaves the page in its current language, reverts the picker and
  explains the failure with the new `toast.localeFailed` string (translated
  into all twelve locales);
- `syncLanguage()` refuses to activate a locale whose dictionary is not
  loaded, so an unloaded locale can never become the active one;
- the back/forward path awaits the chunk as well.

English needs no fetch at all: it is in the same module as the runtime, so
the English first paint is unchanged in behaviour and 59% smaller in bytes.

### Service worker

`sw.js` precaches the English core (`/i18n.js`) with the rest of the release
and **does not** precache the eleven chunks: a visitor who never leaves
English must not download them. A chunk request is served **network-first**
and cached on first use, so switching offline keeps working for the locales
that were opened before. With no network and no cached copy the worker
answers `504`, the import rejects, and the page falls back to English.

### Standalone edition

`scripts/build-standalone.py` inlines the core **and all eleven chunks** into
the single-file build, in that order, so the `file://` edition keeps every
language and needs no network. The build asserts that each locale is present
in the bundle and that the export/import counters still match, so a missing
chunk fails the build instead of shipping a half-translated file.

### Gates

- `scripts/lib/first-load.mjs` learned the lazy set (`lazyCodeFiles`), and the
  drift guard now reports it: the chunks must stay out of the static graph
  and are deliberately not in `sw.js` `RELEASE_FILES`.
- `scripts/check-performance.mjs` budgets the chunks separately
  (`localeGzipBytes`, `activeLocaleGzipBytes`) and fails if a chunk ever
  enters the static graph.
- `scripts/preflight.mjs` syntax-checks and whitespace-checks every chunk and
  requires all eleven in the deploy allowlist; `.vercelignore` allows the
  `i18n/` directory.
- `scripts/i18n-tool.mjs merge` now rewrites `i18n/<locale>.js` instead of a
  block inside `i18n.js`. The merge contract (complete dictionary, matching
  placeholders and inline HTML, English key order for new keys) is unchanged.

### Measured result

`node scripts/check-performance.mjs`, same host, same machine:

| | before (`74e5fed`) | after |
| --- | ---: | ---: |
| first-load graph (9 files) | 284,676 gzip | **116,633 gzip** (−168,043, −59.0%) |
| `i18n.js` | 725,512 raw / 186,499 gzip | 56,689 raw / **18,049 gzip** (−90.3%) |
| share of the graph | 65.5% | 15.5% |
| largest locale chunk | — | 17,804 gzip (`i18n/ru.js`) |
| all eleven chunks | — | 173,900 gzip (never fetched by an English visitor) |
| worst non-English first visit | 284,676 | **134,437** (static graph + `ru`) |

The `codeGzipBytes` budget is re-pinned from 300,000 to **130,000** (11.5%
headroom over the measured 116,633), and two new budgets pin the chunk
(`localeGzipBytes` 20,000) and the worst non-English visit
(`activeLocaleGzipBytes` 155,000). The timing medians in
`review/performance-baseline.json` are deliberately untouched: this change
moves bytes, not render timings.

## Alternatives Considered

### Keep the bundled dictionary (ADR-0008's choice, now reversed)

The dictionary stays one 186 KB gzip file on the critical path for every
visitor, English included. It was the right call while the gate work was
unfunded; the gate work is now done and the saving is 59% of the first-load
graph.

### Keep all twelve dictionaries in `i18n.js` and split only the runtime

Rejected: the browser downloads the whole module or nothing, so the
dictionary bytes would stay on the critical path. Splitting the runtime out
of the file that holds the dictionaries cannot reduce the transfer.

### Ship a build step that emits the chunks

Rejected under [ADR-0002](0002-no-framework-runtime.md) (no build step): the
chunks are checked in, and `scripts/split-i18n.mjs` is the tool that
regenerates and re-verifies them, exactly like the checked-in data snapshots.

### Fetch the chunk on every language switch, with no cache

Rejected: it costs a round trip per switch even on a warm connection. The
service worker caches every chunk it has seen, so a second visit to the same
language is offline-capable.

### Precache all eleven chunks in the service worker

Rejected: the service worker installs after first paint, but it would still
download 173,900 gzip bytes for every visitor — including the English
majority — and re-download them whenever the data-hash cache id changes.
Precaching the English core only is what makes the saving real.

### Split all twelve locales, including English

Rejected, as in ADR-0008: English is the fallback table inside `t()`. Without
it inline, every miss and every failed chunk fetch would render raw keys or
block the first paint.

## Consequences

- The English first load is 168,043 gzip bytes smaller (59%). A visitor who
  opens another language pays one extra chunk (13.9-17.8 KB gzip) and one
  extra round trip on the first switch; the worst first visit is 134,437
  gzip bytes, less than half of the old all-locales bundle.
- A non-English visitor waits for the chunk before the first render instead
  of rendering English. The alternative — painting English and swapping later
  — is a visible flash, which the previous behaviour never had.
- Offline, switching to a locale that was never opened falls back to English
  with an explanation instead of failing. Locales that were opened before
  keep working offline from the service-worker cache.
- The dictionary text now lives in twelve files instead of one. The key space
  is still defined by English, and `npm run i18n:check` still proves
  identical base key sets, matching placeholders and inline HTML, the Russian
  `*Few` family and the autonyms across all twelve locales — now against the
  new file layout as well.
- The key **order** inside a chunk is not enforced. The shipped dictionaries
  are not uniform (`ru` lists each `Few` form before its `Plural` base,
  `zh-CN` moves the fee-band keys ahead of the `load.*` group) and the merge
  tool preserves the position of every existing key, so an order rule would
  fail on the files that ship today and on every future merge. The layout
  check pins the key *set*, the module wrapper and the canonical formatting.
- **Rollback:** revert this change. `i18n.js` returns to carrying all twelve
  dictionaries, `i18n/` and `i18n-all.js` are deleted, `app.js` drops
  `ensureLocale`/`hasLocale` and the async boot, `sw.js` drops the locale
  branch, `scripts/build-standalone.py` drops the chunk pass, the tooling goes
  back to merging blocks inside `i18n.js`, and the `codeGzipBytes` budget
  returns to 300,000 with the 284,676-byte measurement. Nothing else in the
  repository depends on the split: no data, export, CLI or URL contract
  changed.
