# ADR-0002: No framework, no build step, no runtime dependencies

## Status

Accepted

## Date

2026-09-08 (initial build); backfilled 2026-10-17

## Context

Token Signal is a single-page static explorer. It has no accounts, no backend,
no server-side storage and no framework-shaped state; the deployable artifact
is the working tree itself. It also has a second distribution target: a
double-clickable single-file HTML edition that must work from `file://`.

Those constraints make the default web-app toolchain a liability. A framework
and bundler would add a compile step, a dependency graph and a second artifact
to keep in sync, while the site needs none of the server rendering, routing or
component runtime they provide.

## Decision

Keep the runtime hand-authored and dependency-free:

- `index.html`, `styles.css`, `sw.js` and six ES modules: `app.js` plus the
  imported `model.js`, `chart.js`, `views.js`, `providers.js` and `i18n.js`.
  `index.html` loads `app.js` as a module; there is no bundler or transpiler.
- `package.json` has devDependencies only (Playwright, axe-core and the pinned
  Vercel CLI). There is no `dependencies` block and no runtime npm module.
- Data is inert JSON fetched from the same origin at runtime. The optional
  standalone build (`scripts/build-standalone.py`) inlines the modules, data
  and assets into one HTML file and does not register a service worker.
- Serving and deployment need no build: `vercel.json` uses no-op install and
  build commands with `outputDirectory: "."`, and local development is
  `python3 -m http.server 3000 --bind 127.0.0.1`.
- Adding a framework, build system or runtime dependency requires a concrete
  need and a new ADR that supersedes this one.

## Alternatives Considered

### A framework SPA (React, Vue, Svelte) with a bundler

Rejected. The site has no server rendering, routing or shared component tree
that would repay the build step. It would also complicate the `file://`
standalone and add dependency churn to a project that currently ships no
runtime packages.

### A static site generator

Rejected. There is one page and one hand-authored markup file; a content
pipeline would add tooling without removing work.

### A backend or database

Rejected. There are no accounts, writes or server-side records. Device-local
storage covers preferences, saved views and custom providers.

### Per-locale code splitting as a build step

Not adopted here. It is a possible future optimization for the i18n payload,
but it conflicts with the inline standalone and service-worker precache
assumptions and needs its own plan (see [ADR-0004](0004-runtime-i18n.md)).

## Consequences

- Deployment uploads source files; there is no compile step that can disagree
  with the tested tree. Local serving needs no install at all.
- `app.js` is a large hand-wired module and most behavior is guarded by the
  `scripts/check-*.mjs` browser suites rather than by a compiler or type
  system. Extraction of pure helpers remains a known follow-up.
- Any new runtime file must be wired into the deploy allowlist, the service
  worker precache list, the standalone build, the unit-test release list, the
  preflight lists and the performance code-file list. A missed list can pass
  silently, so additions are a six-place change rather than a drop-in file.
- The i18n dictionaries are bundled into the same runtime (ADR-0004), so their
  size is part of the performance budget rather than a separately loaded
  asset.
