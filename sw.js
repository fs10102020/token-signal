// Offline release cache. The cache name is derived from the released data
// hashes, the whole release is downloaded before install succeeds, and the
// previous cache is only removed after the new service worker activates.
const PREFIX = 'token-signal-';
const RELEASE_FILES = [
  '/index.html', '/styles.css', '/app.js', '/model.js', '/chart.js', '/views.js',
  '/favicon.svg', '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png',
  '/data/points.json', '/data/meta.json', '/data/integrity.json',
  '/data/aa-catalogue.json', '/data/aa-catalogue-v4.3.json', '/data/aa-catalogue-v4.2.json',
];
const CACHEABLE = new Set(RELEASE_FILES);
let release = null;

async function releaseId() {
  if (release) return release;
  const response = await fetch('/data/integrity.json', { cache: 'no-store' });
  const manifest = await response.json();
  release = (manifest.files['data/points.json'] || 'points').slice(0, 12) + '-' + (manifest.files['data/meta.json'] || 'meta').slice(0, 12);
  return release;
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
    const cached = await cache.match(path);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && CACHEABLE.has(path)) await cache.put(path, response.clone());
    return response;
  })());
});
