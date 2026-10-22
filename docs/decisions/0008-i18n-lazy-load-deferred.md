# ADR-0008: Per-locale i18n lazy loading deferred; keep the bundled dictionary

## Status

Superseded by [ADR-0010](0010-i18n-lazy-load.md) (2026-10-22). The deferral
held until the gate work it named was done; the per-locale split is now
shipped. This record stays as written — see ADR-0010 for the decision, the
measured numbers and the rollback.

## Date

2026-10-18

## Context

At HEAD `95dd9fd`, `i18n.js` is the single largest first-load asset (KB
values below are 1,024-byte KiB, matching the repo's perf log):

- first-load code (the nine files `index.html`, `styles.css`, `app.js`,
  `app-core.js`, `model.js`, `chart.js`, `views.js`, `providers.js`,
  `i18n.js`) totals **1,014.9 KB raw / 270.9 KB gzip / 201.1 KB brotli**;
- `i18n.js` alone is **718,688 bytes (701.8 KiB) raw**, **180.6 KB gzip**,
  **124.5 KB brotli** — **66.7% of the gzip first-load code** and 69.2% of the
  raw bytes;
- it carries 12 locales and 669 base keys per locale (Russian adds 15 `*Few`
  forms, 684 total). The English block is 45.0 KB raw / 13.7 KB gzip; the
  eleven unread locales are the rest.

[ADR-0004](0004-runtime-i18n.md) deferred per-locale lazy loading because the
dictionaries are inlined into the standalone build and precached by the service
worker. This spike measured the payload, prototyped a core+English split in an
isolated worktree, and assessed both assumptions before deciding whether the
runtime could change safely.

## Evidence

Measurement (reproducible with `review/s3-i18n-lazy-load/measure.mjs`):

- core (everything outside the twelve dictionary blocks) is 7.0 KB raw /
  2.8 KB gzip; the English dictionary is 45.0 KB raw / 13.7 KB gzip;
- a core+English module would be **52.0 KB raw / 16.5 KB gzip / 14.0 KB
  brotli**, saving **649.8 KB raw / 164.1 KB gzip / 110.5 KB brotli** on an
  English first load (first-load code falls to 109,786 gzip bytes, about −60%);
- a non-English first visit would fetch the core, English (the fallback) and
  one locale block: 30.2–33.6 KB gzip, still roughly 81–83% below today's module;
- the eleven non-English blocks are 13.6–17.1 KB gzip each (Russian is the
  largest at 17.1 KB).

Prototype (isolated worktree at `95dd9fd`):

- hosted lazy-load probe: **22/22 checks green** — English cold load requests
  only `/i18n.js`; switching to `zh-CN` fetches exactly that module and renders
  Chinese; `?lang=ar` fetches `ar` before the first row and flips `dir="rtl"`;
  a blocked locale module falls back to English with no uncaught error; the page
  requests no other locale. The service-worker install downloads the rest after
  first paint, as it already downloads the release (`sw.js` idle registration).
- standalone probe: **28/28 checks green** — after teaching the build to
  concatenate the locale modules, the `file://` build renders `en`, `zh-CN`,
  `ja` and `ar` (including RTL) from the inline bundle with zero locale
  requests and zero console errors.
- However, the runtime change is **not proof-green** against the repository's
  own contracts without additional gate work:
  - `tests/i18n.test.mjs` fails **7/14** because it imports `messages` and
    expects all twelve dictionaries at module-evaluation time;
  - `tests/first-load.test.mjs` fails its drift check because `sw.js`
    `RELEASE_FILES` would list eleven lazy modules that are not in the static
    import graph (`1/5` tests fail);
  - `scripts/build-standalone.py` stops loudly on the changed export count
    (`i18n.js: stripped 19 export statements, expected 16`); the build needs an
    explicit locale-file pass;
  - `npm run preflight` fails on the i18n unit tests, so the fast gate is red;
  - a full `npm run verify` was not attempted: the host was at load average
    ~20 with another agent's `check-performance` running, the documented
    condition under which timing suites measure noise. A green claim from that
    run would not be evidence.

The full run, logs and prototype patch are preserved under
`review/s3-i18n-lazy-load/`.

## Decision

Keep the single bundled `i18n.js` module for this release. Do not ship a
per-locale split in the current wave.

The core+English design is technically sound and is retained as the target for
a dedicated wave: `i18n.js` keeps the runtime and the English fallback, each
non-English locale becomes a self-registering `i18n/<code>.js` module loaded
on demand, the standalone build concatenates every module so `file://` still
works, and the service worker precaches every module so offline switching is
preserved. The implementation plan enumerates the full file-set change, the
Node-only aggregator for tests and the browser i18n suite, the first-load and
performance gate changes, and the acceptance checks.

## Alternatives Considered

### Keep one bundled module (chosen for now)

No runtime risk, no gate surgery, no standalone or service-worker change. The
cost stays at 180.6 KB gzip on the critical path for every visitor, including
the English majority who never read another locale.

### Split core+English, lazy-load the other eleven (deferred, planned)

Proven mechanically (22/22 hosted, 28/28 standalone) and cuts the English
critical path by ~60%. It is deferred because it is not proof-green: it needs
an aggregator for Node consumers, async boot/switch plumbing, a standalone
build pass, service-worker list and test updates, deploy-allowlist and
preflight entries, and a first-load/performance gate that understands lazy
bundles. That is a wave of work, not a drive-by edit, and the current host
could not produce a trustworthy full verify.

### Split all twelve locales, including English

Rejected. English is the fallback table inside `t()`; removing it would make
every miss and every failed locale fetch render raw keys or block the first
paint on a fetch. English stays static.

### Build-time per-locale pages

Rejected in [ADR-0004](0004-runtime-i18n.md): twelve builds duplicate the page,
break the in-place language switch and complicate share links and saved views.

## Consequences

- The first-load code budget keeps carrying 180.6 KB gzip of dictionaries;
  the current 300 KB `codeGzipBytes` pin remains unchanged. This is a known,
  measured cost, not a gate blind spot.
- Any future i18n growth must be weighed against this ADR. Revisit when a new
  locale or a large string wave pushes the measured module materially higher,
  when the nav/LCP budget needs the ~164 KB gzip saving, or when a dedicated
  wave can absorb the gate work.
- A future implementation must update, together: `i18n.js`, the eleven
  `i18n/*.js` modules, `i18n-all.js` (the Node-only aggregator), `app.js`,
  `scripts/build-standalone.py`, `sw.js` + `tests/sw.test.mjs`,
  `.vercelignore`, `scripts/preflight.mjs`,
  `scripts/lib/first-load.mjs` + `tests/first-load.test.mjs`,
  `scripts/check-performance.mjs`, `tests/i18n.test.mjs`,
  `scripts/check-i18n.mjs`, `tests/deploy-files.test.mjs` and
  `tests/build-standalone.test.mjs`. Leaving any one out either ships an
  uncached module or lets a lazy bundle escape the budget.
- No data, export, CLI or URL contract changes in this decision.
