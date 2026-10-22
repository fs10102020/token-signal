# S3 — per-locale i18n lazy-load spike

Status: **spike complete, runtime unchanged**. The decision is recorded in
[ADR-0008](../../docs/decisions/0008-i18n-lazy-load-deferred.md); the
implementation plan is `.hermes/plans/2026-10-18_s3-i18n-lazy-load.md`.
Baseline revision: `95dd9fd` (the task HEAD). The working tree was not
modified by the spike; the prototype lives in an isolated scratch worktree and
is preserved as a patch here.

## Measurement

`node review/s3-i18n-lazy-load/measure.mjs` (raw, gzip and brotli; gzip is
Node's default level, matching `scripts/check-performance.mjs`. KB values are
1,024-byte KiB, the repo's perf-log convention):

| file | raw | gzip | brotli |
| --- | ---: | ---: | ---: |
| app-core.js | 3.6 KB | 1.6 KB | 1.4 KB |
| app.js | 158.6 KB | 49.1 KB | 41.3 KB |
| chart.js | 6.5 KB | 2.8 KB | 2.5 KB |
| **i18n.js** | **701.8 KB** | **180.6 KB** | **124.5 KB** |
| index.html | 32.9 KB | 8.4 KB | 6.8 KB |
| model.js | 34.0 KB | 10.8 KB | 9.6 KB |
| providers.js | 1.4 KB | 0.6 KB | 0.5 KB |
| styles.css | 71.0 KB | 15.3 KB | 13.1 KB |
| views.js | 5.1 KB | 1.7 KB | 1.5 KB |
| **total** | **1,014.9 KB** | **270.9 KB** | **201.1 KB** |

- `i18n.js` is **66.7% of the gzip first-load code** and **69.2% of the raw
  bytes**. The task's "705 KB / 67%" is confirmed; the exact current file is
  718,688 bytes (701.8 KiB).
- Core (everything outside the twelve dictionary blocks) is 7.0 KB raw /
  2.8 KB gzip. The English dictionary is 45.0 KB raw / 13.7 KB gzip.
- A core+English module is 52.0 KB raw / 16.5 KB gzip / 14.0 KB brotli:
  a saving of 649.8 KB raw / 164.1 KB gzip / 110.5 KB brotli on an English
  first load. The nine-file first-load graph would fall to **109,786 gzip bytes**
  (107.2 KiB, about −60%).
- A non-English first visit needs core + English (fallback) + one locale:
  30.2–33.6 KB gzip, still ~81–83% below today's module. The largest locale block
  is Russian at 17.1 KB gzip; the smallest is Indonesian at 13.6 KB.
- 669 base keys per locale; Russian adds 15 `*Few` forms (684 entries).

Full numbers: [measurement.json](measurement.json) and
[measurement.md](measurement.md).

## Prototype result

The prototype split `i18n.js` into a core+English module plus eleven
self-registering `i18n/<code>.js` modules, made `initLanguage()` / `apply()`
await `ensureLocale()`, and taught `scripts/build-standalone.py` to concatenate
the modules for `file://`. It is preserved as
[poc/poc-runtime.patch](poc/poc-runtime.patch) (applies cleanly to `95dd9fd`)
with the generator and probes beside it.

The prototype's `apply()` is async because that was the shortest proof. The
plan improves on it: `apply()` stays synchronous and the picker/`popstate`
paths await `ensureLocale()` before calling it, because 22 handlers call
`announceResults()` immediately after `apply()` and would otherwise read a
pre-render DOM. See plan Task 4.

Green parts:

- **Hosted probe: 22/22 checks** ([poc-results.json](poc-results.json)):
  - English cold load requests only `/i18n.js`; no `/i18n/*.js` from the page,
    even after the idle window (the service-worker install is the only
    background download, and it downloads the release by design);
  - switching to `zh-CN` fetches exactly one locale module and renders
    Chinese; `html lang` follows;
  - `?lang=ar` fetches `ar` before the first row and flips `dir="rtl"`;
  - a blocked `es` module falls back to English with the picker and `html
    lang` agreeing, and no uncaught error;
  - the English core is 54,094 bytes (uncompressed local server); `zh-CN` adds
    43,397 bytes.
- **Standalone probe: 28/28 checks**
  ([poc-standalone-results.json](poc-standalone-results.json)): the rebuilt
  `file://` HTML renders `en`, `zh-CN`, `ja` and `ar` (RTL included), with zero
  locale requests and zero console errors. The build must concatenate all
  locale modules; with that change the standalone is 5,808,296 bytes vs
  5,785,091 bytes today (+23,205 bytes, +0.4%).

Red parts — the reason no runtime patch is left:

- `tests/i18n.test.mjs`: **7/14 fail**. The suite imports `messages` and
  expects all twelve dictionaries at evaluation time; a Node-only aggregator
  (`i18n-all.js`) is required for tests/`check-i18n`.
  Log: [poc-i18n-unit-red.log](poc-i18n-unit-red.log).
- `tests/first-load.test.mjs`: **1/5 fail**. Adding the locale modules to
  `sw.js` `RELEASE_FILES` makes the release list diverge from the static
  import graph; the checker needs an explicit lazy-module set.
  Log: [poc-first-load-red.log](poc-first-load-red.log).
- `scripts/build-standalone.py`: stops loudly at
  `i18n.js: stripped 19 export statements, expected 16` until the locale pass
  and count maps are added. After that change,
  `tests/build-standalone.test.mjs` is green
  ([poc-build-standalone-green.log](poc-build-standalone-green.log)).
- `tests/sw.test.mjs`: green **after** adding the eleven paths to the pinned
  list (10/10); [poc-sw-green.log](poc-sw-green.log).
- `npm run preflight`: **red**, carried by the i18n unit failures
  ([poc-preflight.log](poc-preflight.log)).
- A full `npm run verify` was not run: the host was at load average ~20 with
  another agent's `check-performance` active — the documented condition under
  which timing suites measure noise. A green claim from it would not be
  evidence; the plan requires a cool-host run.

## Standalone and service-worker breakage (assessment)

**Standalone.** The current build strips ESM syntax and concatenates one
`i18n.js`; a split makes `strip_module_syntax` fail on the export count and
would otherwise ship only the core+English (non-English users would silently
fall back). The fix is a build-time pass that reads every `i18n/*.js`, strips
its one import, and appends it after the core. This preserves `file://` and
all twelve locales at the cost of ~23 KB in the standalone file. The
prototype proves the fix; the patch is in `poc/`.

**Service worker.** `sw.js` precaches `RELEASE_FILES` atomically. Today one
718 KB `i18n.js` is cached. A split adds eleven URLs: if they are not in
`RELEASE_FILES`, the fetch handler will not cache them (`CACHEABLE` is built
from that list), so a later offline switch to an unseen locale fails; if they
are added, install downloads the same total bytes but has eleven more
atomic-install failure points and needs `tests/sw.test.mjs`,
`.vercelignore`, preflight and deploy-file lists updated together. The
prototype updated the list/test and the SW suite passed; the first-load
drift check is the gate that must learn the lazy set. No prefetch of unused
locales is proposed — the SW install is the only place that downloads them,
and only after first paint (existing idle registration).

## Artifacts

- `measure.mjs`, `measurement.json`, `measurement.md` — reproducible payload
  measurement.
- `poc/poc-split-i18n.mjs` — deterministic splitter (core+English + eleven
  self-registering modules).
- `poc/poc-probe.mjs` — hosted Playwright probe (22 checks).
- `poc/poc-standalone-probe.mjs` — `file://` Playwright probe (28 checks).
- `poc/poc-runtime.patch` — full prototype diff against `95dd9fd` (runtime,
  build, SW list and pin). **Prototype only; known-red gates.**
- `poc/poc-runtime-stat.txt` — diff stat.
- `poc-results.json`, `poc-standalone-results.json` — raw probe output.
- `poc-*.log` — unit/first-load/SW/build/preflight evidence.

## Reproduce

```sh
cd /home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source
# The measurement is pinned to 95dd9fd; use a pristine worktree because the
# shared checkout may carry other waves.
git worktree add --detach /tmp/s3-baseline 95dd9fd
TS_ROOT=/tmp/s3-baseline node review/s3-i18n-lazy-load/measure.mjs
git worktree remove --force /tmp/s3-baseline

# Prototype in a throwaway worktree:
git worktree add --detach /tmp/s3-i18n-poc 95dd9fd
ln -s "$PWD/node_modules" /tmp/s3-i18n-poc/node_modules
cd /tmp/s3-i18n-poc
git apply /home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source/review/s3-i18n-lazy-load/poc/poc-runtime.patch
python3 -m http.server 3123 --bind 127.0.0.1   # separate shell
# Browser launch on this host may need a manual CDP endpoint:
#   /usr/bin/chromium --headless=new --no-sandbox --remote-debugging-port=9333 about:blank
CDP_URL=http://127.0.0.1:9333 OUT=/tmp/poc-results.json node poc-probe.mjs
python3 scripts/build-standalone.py /tmp/s3-standalone-poc.html
CDP_URL=http://127.0.0.1:9333 STANDALONE=/tmp/s3-standalone-poc.html \
  OUT=/tmp/poc-standalone-results.json node poc-standalone-probe.mjs
```

`git worktree remove --force /tmp/s3-i18n-poc` afterwards. The `poc/` scripts
are copies; the patch contains the runtime changes only.
