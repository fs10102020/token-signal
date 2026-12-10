// Service-worker release cache: install/activate lifecycle plus the
// stale-while-revalidate path that lets runtime-only releases reach clients
// whose data hashes (and therefore cache name) have not changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SW_SOURCE = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const INTEGRITY = { files: { 'data/points.json': '95ea2c08f073aaaa', 'data/meta.json': 'd6ff3f4419a7bbbb' } };
const RELEASE_ID = '95ea2c08f073-d6ff3f4419a7';
const CACHE = 'token-signal-' + RELEASE_ID;
const RELEASE_FILES = [
  '/index.html', '/styles.css', '/app.js', '/app-core.js', '/app-pip.js', '/app-detail.js', '/model.js', '/chart.js', '/views.js', '/providers.js', '/i18n.js',
  '/favicon.svg', '/manifest.webmanifest', '/assets/icon-192.png', '/assets/icon-512.png', '/assets/fonts/AlloVariable.woff2',
  '/data/points.json', '/data/meta.json', '/data/integrity.json',
  '/data/aa-catalogue.json',
  '/data/downloads/adopted.json',
];
// The generated download CSVs stay out of the release cache on purpose: they
// are large raw exports for explicit user downloads, never needed offline.
const DOWNLOAD_EXPORTS = [
  '/data/downloads/points.csv',
  '/data/downloads/benchmark-points.csv',
  '/data/downloads/benchmark-configurations.csv',
];
// Superseded AA catalogue extracts and Vals.ai catalogue follow the network-first
// archive policy: omitted from install precache, cached on first fetch, served
// from cache when offline, and 504 if both unreachable and uncached.
const CATALOGUE_ARCHIVES = [
  '/data/aa-catalogue-v5.0.1.json',
  '/data/aa-catalogue-v5.0.json',
  '/data/aa-catalogue-v4.3.2.json',
  '/data/aa-catalogue-v4.3.json',
  '/data/aa-catalogue-v4.2.json',
  '/data/vals-catalogue.json',
  '/data/board-configurations.json',
];
// The per-locale dictionary chunks are not precached either: only the English
// core (i18n.js) ships with the release, so a visitor who never leaves English
// never downloads the other eleven dictionaries.
const LOCALE_CHUNKS = [
  '/i18n/ar.js', '/i18n/bn.js', '/i18n/de.js', '/i18n/es.js', '/i18n/hi.js', '/i18n/id.js',
  '/i18n/ja.js', '/i18n/pt-BR.js', '/i18n/ru.js', '/i18n/ur.js', '/i18n/zh-CN.js',
];

// The worker builds a Response itself when a chunk is neither reachable nor
// cached, so the sandbox needs a minimal Response.
class FakeResponse {
  constructor(body, init = {}) {
    this.body = body;
    this.status = init.status || 200;
    this.statusText = init.statusText || '';
    this.ok = this.status >= 200 && this.status < 300;
  }
  clone() { return new FakeResponse(this.body, { status: this.status, statusText: this.statusText }); }
}

function response(body, ok = true) {
  return { ok, body, clone() { return response(body, ok); }, json: async () => INTEGRITY };
}

function harness({ seed = {}, network } = {}) {
  const handlers = {};
  const stores = new Map();
  const events = { addAll: [], puts: [], deletes: [], claimed: 0, skipped: 0 };
  const fetches = [];
  for (const [name, files] of Object.entries(seed)) stores.set(name, new Map(Object.entries(files)));
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      async addAll(paths) { events.addAll.push({ name, paths }); for (const path of paths) store.set(path, response('cached:' + path)); },
      async match(path) { return store.get(path); },
      async put(path, value) { events.puts.push({ name, path, body: value.body }); store.set(path, value); },
    };
  };
  const caches = {
    open,
    async keys() { return [...stores.keys()]; },
    async delete(name) { events.deletes.push(name); return stores.delete(name); },
  };
  const calls = network || (() => response('net'));
  const sandboxFetch = async (request, init) => {
    const url = typeof request === 'string' ? request : request.url;
    fetches.push({ url, cache: init && init.cache });
    if (url.endsWith('/data/integrity.json')) return response('integrity');
    return calls(url, init);
  };
  const self = {
    location: { origin: 'https://token-signal.test' },
    clients: { claim: async () => { events.claimed += 1; } },
    skipWaiting: () => { events.skipped += 1; },
    addEventListener: (type, handler) => { handlers[type] = handler; },
  };
  vm.runInContext(SW_SOURCE, vm.createContext({ self, caches, fetch: sandboxFetch, URL, console, Response: FakeResponse }));
  return { handlers, stores, events, fetches, self };
}

function fetchEvent(url) {
  const waits = [];
  const event = {
    request: { method: 'GET', url },
    responded: null,
    waitUntil(promise) { waits.push(promise); },
    respondWith(promise) { this.responded = promise; },
  };
  return { event, waits };
}

test('install downloads the whole release into the data-hash cache', async () => {
  const h = harness();
  const waits = [];
  h.handlers.install({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  assert.equal(h.events.addAll.length, 1);
  assert.equal(h.events.addAll[0].name, CACHE);
  assert.deepEqual(Array.from(h.events.addAll[0].paths), RELEASE_FILES);
  const store = h.stores.get(CACHE);
  assert.equal(store.size, RELEASE_FILES.length);
  assert.ok(store.has('/index.html') && store.has('/data/points.json'));
});

test('activate keeps the release cache, deletes stale caches and claims clients', async () => {
  const h = harness({ seed: { [CACHE]: { '/index.html': response('keep') }, 'token-signal-old': { '/index.html': response('old') }, 'other-app': { '/x': response('x') } } });
  const waits = [];
  h.handlers.activate({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  assert.deepEqual(h.events.deletes, ['token-signal-old']);
  assert.equal(h.stores.has('other-app'), true);
  assert.equal(h.events.claimed, 1);
});

test('cached shell files are served immediately and revalidated in the background', async () => {
  const h = harness({
    seed: { [CACHE]: { '/styles.css': response('cached-css') } },
    network: (url) => response('fresh:' + url.split('/').pop()),
  });
  const { event, waits } = fetchEvent('https://token-signal.test/styles.css');
  h.handlers.fetch(event);
  const served = await event.responded;
  assert.equal(served.body, 'cached-css', 'the cached response is served first');
  assert.equal(waits.length, 1, 'a background refresh is kept alive');
  await Promise.all(waits);
  // `no-cache` revalidates (304 -> cached body) instead of `reload`, which
  // bypassed the HTTP cache and re-downloaded the shell on every visit.
  assert.deepEqual(h.fetches.filter(f => f.url.endsWith('/styles.css')), [{ url: 'https://token-signal.test/styles.css', cache: 'no-cache' }]);
  assert.equal(h.stores.get(CACHE).get('/styles.css').body, 'fresh:styles.css', 'the cache is updated for the next load');
});

test('navigation roots revalidate /index.html', async () => {
  const h = harness({
    seed: { [CACHE]: { '/index.html': response('cached-html') } },
    network: () => response('fresh-html'),
  });
  const { event, waits } = fetchEvent('https://token-signal.test/');
  h.handlers.fetch(event);
  assert.equal((await event.responded).body, 'cached-html');
  await Promise.all(waits);
  assert.equal(h.stores.get(CACHE).get('/index.html').body, 'fresh-html');
});

test('data files stay cache-first without background revalidation', async () => {
  const h = harness({ seed: { [CACHE]: { '/data/points.json': response('cached-points') } } });
  const { event, waits } = fetchEvent('https://token-signal.test/data/points.json');
  h.handlers.fetch(event);
  assert.equal((await event.responded).body, 'cached-points');
  assert.equal(waits.length, 0);
  assert.equal(h.fetches.filter(f => f.url.endsWith('/data/points.json')).length, 0);
});

test('uncached release files fall through to the network and are stored', async () => {
  const h = harness({ network: url => response('net:' + url.split('/').pop()) });
  const { event, waits } = fetchEvent('https://token-signal.test/app.js');
  h.handlers.fetch(event);
  assert.equal((await event.responded).body, 'net:app.js');
  assert.equal(waits.length, 0);
  assert.equal(h.stores.get(CACHE).get('/app.js').body, 'net:app.js');
});

test('a failed background refresh keeps the cached response', async () => {
  const h = harness({
    seed: { [CACHE]: { '/app.js': response('cached-app') } },
    network: () => { throw new Error('offline'); },
  });
  const { event, waits } = fetchEvent('https://token-signal.test/app.js');
  h.handlers.fetch(event);
  assert.equal((await event.responded).body, 'cached-app');
  await Promise.all(waits);
  assert.equal(h.stores.get(CACHE).get('/app.js').body, 'cached-app');
});

test('install precaches the evidence bundle but not the download exports', async () => {
  const h = harness();
  const waits = [];
  h.handlers.install({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  const precached = h.events.addAll[0].paths;
  assert.ok(precached.includes('/data/downloads/adopted.json'));
  for (const file of DOWNLOAD_EXPORTS) {
    assert.ok(!precached.includes(file), `${file} must not be precached`);
    assert.ok(!h.stores.get(CACHE).has(file), `${file} must not be in the release cache`);
  }
});

test('the evidence bundle revalidates in the background like shell files', async () => {
  const h = harness({
    seed: { [CACHE]: { '/data/downloads/adopted.json': response('cached-evidence') } },
    network: () => response('fresh-evidence'),
  });
  const { event, waits } = fetchEvent('https://token-signal.test/data/downloads/adopted.json');
  h.handlers.fetch(event);
  assert.equal((await event.responded).body, 'cached-evidence', 'the cached bundle is served first');
  assert.equal(waits.length, 1, 'the evidence bundle revalidates because it is outside the data-hash cache id');
  await Promise.all(waits);
  assert.equal(h.stores.get(CACHE).get('/data/downloads/adopted.json').body, 'fresh-evidence');
});

test('download exports fall through to the network and are never stored', async () => {
  const h = harness({ network: url => response('net:' + url.split('/').pop()) });
  for (const file of DOWNLOAD_EXPORTS) {
    const { event, waits } = fetchEvent('https://token-signal.test' + file);
    h.handlers.fetch(event);
    assert.equal((await event.responded).body, 'net:' + file.split('/').pop());
    assert.equal(waits.length, 0, `${file} must not be revalidated into the cache`);
    assert.equal(h.stores.get(CACHE).has(file), false, `${file} must never be cached`);
  }
  assert.deepEqual(h.fetches.filter(f => f.url.includes('/data/downloads/')).map(f => f.cache), [undefined, undefined, undefined]);
});

test('install precaches the English core but not the locale chunks', async () => {
  const h = harness();
  const waits = [];
  h.handlers.install({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  const precached = h.events.addAll[0].paths;
  assert.ok(precached.includes('/i18n.js'), 'the English core ships with the release');
  for (const file of LOCALE_CHUNKS) {
    assert.ok(!precached.includes(file), `${file} must not be precached`);
    assert.ok(!h.stores.get(CACHE).has(file), `${file} must not be in the release cache`);
  }
});

test('a locale chunk is fetched network-first and cached for the next visit', async () => {
  const h = harness({ network: url => response('chunk:' + url.split('/').pop()) });
  const { event, waits } = fetchEvent('https://token-signal.test/i18n/zh-CN.js');
  h.handlers.fetch(event);
  const served = await event.responded;
  assert.equal(served.body, 'chunk:zh-CN.js');
  assert.equal(waits.length, 0, 'a chunk is not revalidated in the background');
  assert.equal(h.stores.get(CACHE).get('/i18n/zh-CN.js').body, 'chunk:zh-CN.js', 'the chunk is cached for the offline path');
});

test('an offline locale chunk falls back to the cached copy', async () => {
  const h = harness({
    seed: { [CACHE]: { '/i18n/ru.js': response('cached-ru') } },
    network: () => { throw new Error('offline'); },
  });
  const { event } = fetchEvent('https://token-signal.test/i18n/ru.js');
  h.handlers.fetch(event);
  assert.equal((await event.responded).body, 'cached-ru');
});

test('an unreachable and uncached locale chunk answers 504 so the page falls back to English', async () => {
  const h = harness({ network: () => { throw new Error('offline'); } });
  const { event } = fetchEvent('https://token-signal.test/i18n/de.js');
  h.handlers.fetch(event);
  const served = await event.responded;
  assert.equal(served.status, 504);
  assert.equal(served.ok, false, 'the import must reject so the runtime can fall back');
});

test('install precaches current aa-catalogue.json but keeps archive catalogues and vals-catalogue out of precache', async () => {
  const h = harness();
  const waits = [];
  h.handlers.install({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  const precached = h.events.addAll[0].paths;
  assert.ok(precached.includes('/data/aa-catalogue.json'));
  for (const file of CATALOGUE_ARCHIVES) {
    assert.ok(!precached.includes(file), `${file} must not be precached`);
    assert.ok(!h.stores.get(CACHE).has(file), `${file} must not be in the install cache`);
  }
});

test('archived AA catalogues, vals-catalogue, and board-configurations are handled network-first, cached on fetch, and served cached offline', async () => {
  for (const file of ['/data/aa-catalogue-v5.0.1.json', '/data/vals-catalogue.json', '/data/board-configurations.json']) {
    const h = harness({ network: url => response('net:' + url.split('/').pop()) });
    const { event, waits } = fetchEvent('https://token-signal.test' + file);
    h.handlers.fetch(event);
    const served = await event.responded;
    assert.equal(served.body, 'net:' + file.split('/').pop());
    assert.equal(waits.length, 0, `${file} is network-first without background revalidation`);
    assert.equal(h.stores.get(CACHE).get(file).body, 'net:' + file.split('/').pop(), `${file} is cached on first fetch`);

    const offline = harness({
      seed: { [CACHE]: { [file]: response('cached:' + file.split('/').pop()) } },
      network: () => { throw new Error('offline'); },
    });
    const offEv = fetchEvent('https://token-signal.test' + file);
    offline.handlers.fetch(offEv.event);
    assert.equal((await offEv.event.responded).body, 'cached:' + file.split('/').pop());

    const miss = harness({ network: () => { throw new Error('offline'); } });
    const missEv = fetchEvent('https://token-signal.test' + file);
    miss.handlers.fetch(missEv.event);
    const missRes = await missEv.event.responded;
    assert.equal(missRes.status, 504);
    assert.equal(missRes.ok, false);
  }
});

test('cold-start offline wakeups serve the existing release cache even if integrity.json is unreachable', async () => {
  const handlers = {};
  const stores = new Map([[CACHE, new Map([
    ['/index.html', response('cached-offline-html')],
    ['/data/points.json', response('cached-offline-points')],
  ])]]);
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async match(path) { return store.get(path); },
        async put(path, value) { store.set(path, value); },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  const offlineFetch = async () => { throw new Error('offline'); };
  const self = {
    location: { origin: 'https://token-signal.test' },
    clients: { async claim() {} },
    skipWaiting() {},
    addEventListener: (type, handler) => { handlers[type] = handler; },
  };
  vm.runInContext(SW_SOURCE, vm.createContext({ self, caches, fetch: offlineFetch, URL, console, Response: FakeResponse }));
  for (const [reqPath, expected] of [['/index.html', 'cached-offline-html'], ['/data/points.json', 'cached-offline-points']]) {
    const ev = fetchEvent('https://token-signal.test' + reqPath);
    handlers.fetch(ev.event);
    const res = await ev.event.responded;
    assert.equal(res.body, expected);
  }
});
