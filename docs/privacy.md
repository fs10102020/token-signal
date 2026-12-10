# Privacy

Token Signal has no accounts, no analytics, no cookies and no server-side
storage. Everything is a static file plus your browser's local storage.

## Device-local records

| Key | Contents |
| --- | --- |
| `ts-theme-mode`, `ts-theme-accent` | Appearance preferences. |
| `ts-stats-card` | Floating statistics card position and dock state. |
| `ts-views` | Saved views, watchlist and budget presets (current version 2; version-1 records migrate on read). |
| `ts-ranking-view` | Column visibility and row density. |
| `ts-lang` | Interface language (one of the twelve locale tags). |
| `ts-providers` | Custom relay providers and their per-model rates. |

These stay in your browser and are never sent anywhere. Clearing site data
removes them; the Views dialog deletes saved views and watchlists, and My
providers deletes provider records.

## Network use

- Page loads fetch only this site's own files (including the self-hosted
  `assets/fonts/AlloVariable.woff2` webfont under `font-src 'self'` and lazy
  same-origin locale/catalogue JSON chunks; zero third-party fonts or beacons).
- `Refresh` is user-initiated and asks GitHub for the pinned pricing snapshot;
  the request contains no personal data.
- Offline mode serves the cached release with no network access.
- Outbound links (source repositories, Artificial Analysis) open with plain
  browser navigation once you follow them.

## Offline cache

The service worker caches the published release (HTML, CSS, scripts, data and
icons). `Offline data -> Clear offline data` deletes those caches and
unregisters the worker.
