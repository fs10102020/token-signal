// Offline release cache. The cache name is derived from the released data
// hashes, the whole release is downloaded before install succeeds, and the
// previous cache is only removed after the new service worker activates.
// Shell files (HTML/CSS/JS/icons) revalidate in the background so a release
// that only changes runtime code still reaches returning clients.
//
// Downloads: the evidence bundle (adopted.json) is precached because the
// detail modal reads it offline; it sits outside the data-hash cache name, so
// it revalidates in the background like shell files. The generated *.csv
// exports stay out of the cache entirely - they are large raw downloads for
// explicit user requests, never needed offline.
const PREFIX = 'token-signal-';
const EVIDENCE_BUNDLE = '/data/downloads/adopted.json';
const RELEASE_FILES = [
  '/index.html', '/styles.css', '/app.js', '/app-core.js', '/app-pip.js', '/app-detail.js', '/model.js', '/chart.js', '/views.js', '/providers.js', '/i18n.js',
  '/favicon.svg', '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png', '/assets/fonts/AlloVariable.woff2',
  '/data/points.json', '/data/meta.json', '/data/integrity.json',
  '/data/aa-catalogue.json',
  EVIDENCE_BUNDLE,
];
const CACHEABLE = new Set(RELEASE_FILES);
// The locale chunks are not part of the precache: only the English core
// (i18n.js) ships with the release, so a visitor who never leaves English
// never downloads the other eleven dictionaries. A chunk is fetched
// network-first and cached on first use, so switching offline keeps working
// for the locales that were opened before and falls back to English for the
// rest.
const LOCALE_CHUNK = /^\/i18n\/[^/]+\.js$/;
// The superseded AA catalogue versions are read only by the coverage dialog, and
// check-browser already asserts none of them is requested on load. Precaching
// five of them cost 977 kB of every install for a dialog most visitors never
// open, so the current version stays in the precache and the archives follow the
// locale-chunk policy: network first, cached on first use, cached copy offline.
const CATALOGUE_ARCHIVE = /^\/data\/(?:aa-catalogue-v\d[\d.]*|vals-catalogue|board-configurations)\.json$/;
// Data files only change alongside the hash-derived cache name; the rest of the
// release can change with identical data, so those are revalidated on load.
const SHELL = new Set(RELEASE_FILES.filter(path => !path.startsWith('/data/') || path === EVIDENCE_BUNDLE));
let release = null;

async function releaseId() {
  if (release) return release;
  try {
    const response = await fetch('/data/integrity.json', { cache: 'no-store' });
    const manifest = await response.json();
    release = (manifest.files['data/points.json'] || 'points').slice(0, 12) + '-' + (manifest.files['data/meta.json'] || 'meta').slice(0, 12);
    return release;
  } catch (error) {
    const existing = (await caches.keys()).filter(key => key.startsWith(PREFIX));
    if (existing.length) return existing[existing.length - 1].slice(PREFIX.length);
    throw error;
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const id = await releaseId();
    const cache = await caches.open(PREFIX + id);
    await cache.addAll(RELEASE_FILES);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = PREFIX + await releaseId();
    for (const key of await caches.keys()) {
      // Previous caches survive a failed download; they are removed only after
      // the replacement install has completed.
      if (key.startsWith(PREFIX) && key !== keep) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(PREFIX + await releaseId());
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    if (LOCALE_CHUNK.test(path) || CATALOGUE_ARCHIVE.test(path)) {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put(path, fresh.clone());
        return fresh;
      } catch (error) {
        const cachedChunk = await cache.match(path);
        if (cachedChunk) return cachedChunk;
        // No network and no cached copy: the import rejects and the page falls
        // back to the inline English dictionary.
        return new Response('locale unavailable', { status: 504, statusText: 'Locale Unavailable' });
      }
    }
    const cached = await cache.match(path);
    if (!cached) {
      const response = await fetch(request);
      if (response.ok && (CACHEABLE.has(path) || path.startsWith('/assets/'))) await cache.put(path, response.clone());
      return response;
    }
    // Cached response first: shell files refresh in the background so a
    // runtime-only release (same data hashes, same cache) reaches returning
    // clients on the next load; data files only change with a new cache id.
    // `no-cache` revalidates against the HTTP cache (Vercel answers 304 when
    // the URL is unchanged), so a revisit costs a conditional request instead
    // of re-downloading the whole shell (~208 KB brotli); `reload` bypassed
    // the HTTP cache and paid that transfer on every load.
    if (SHELL.has(path)) {
      const refresh = fetch(request, { cache: 'no-cache' })
        .then(response => response.ok ? cache.put(path, response.clone()) : undefined)
        .catch(() => {});
      event.waitUntil(refresh);
    }
    return cached;
  })());
});
