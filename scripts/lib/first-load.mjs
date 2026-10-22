// Resolve the files a visitor downloads before the first view is interactive:
// index.html, the stylesheet(s) it links, the module entry script and every
// ES module reachable through static `import`/`export ... from` declarations.
// The performance gate budgets this set instead of a hand-written list, so a
// new module cannot silently escape the compressed-code budget. sw.js
// RELEASE_FILES is the independent deployment/offline list the result is
// cross-checked against.
import fs from 'node:fs';
import path from 'node:path';

const MODULE_EXTENSION = /\.m?js$/i;
const CODE_EXTENSION = /\.(?:html|css|m?js)$/i;
const STATIC_DEPENDENCY = /\b(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function attributeMap(tag) {
  const attrs = {};
  const body = tag.replace(/^<\s*[a-z]+/i, '').replace(/\/?>$/, '');
  for (const match of body.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
}

function resolveSpecifier(fromFile, specifier) {
  if (/^[a-z][a-z\d+.-]*:/i.test(specifier) || specifier.startsWith('//')) return null;
  const pathname = specifier.split(/[?#]/, 1)[0];
  if (!pathname) return null;
  const base = pathname.startsWith('/') ? '' : path.posix.dirname(fromFile);
  const resolved = path.posix.normalize(path.posix.join(base, pathname.replace(/^\/+/, ''))).replace(/^\.\//, '');
  return resolved.startsWith('..') ? null : resolved;
}

function documentReferences(root) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const references = [];
  for (const tag of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const attrs = attributeMap(tag[0]);
    const name = tag[0].match(/^<\s*([a-z]+)/i)[1].toLowerCase();
    if (name === 'script' && (attrs.type || '').toLowerCase() === 'module' && attrs.src) references.push(attrs.src);
    if (name === 'link' && (attrs.rel || '').toLowerCase().split(/\s+/).includes('stylesheet') && attrs.href) references.push(attrs.href);
  }
  return references;
}

export function firstLoadCodeFiles(root) {
  const files = new Set(['index.html']);
  const queue = [];
  for (const reference of documentReferences(root)) {
    const file = resolveSpecifier('index.html', reference);
    if (!file || files.has(file)) continue;
    files.add(file);
    if (MODULE_EXTENSION.test(file)) queue.push(file);
  }
  while (queue.length) {
    const file = queue.shift();
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const match of source.matchAll(STATIC_DEPENDENCY)) {
      const specifier = match[1];
      if (!specifier.startsWith('.') && !specifier.startsWith('/')) continue;
      const dependency = resolveSpecifier(file, specifier);
      if (!dependency || files.has(dependency)) continue;
      files.add(dependency);
      if (MODULE_EXTENSION.test(dependency)) queue.push(dependency);
    }
  }
  return [...files].sort();
}

export function releaseCodeFiles(root) {
  const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const block = source.match(/const RELEASE_FILES = \[([\s\S]*?)\];/);
  if (!block) throw new Error('sw.js: RELEASE_FILES array not found');
  const paths = [...block[1].matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1].replace(/^\/+/, ''));
  return paths.filter(file => CODE_EXTENSION.test(file)).sort();
}

// The per-locale dictionary chunks. They are imported with a runtime-built
// specifier, so they are not part of the static first-load graph and are not
// precached by the service worker: a visitor downloads only the locale they
// actually open.
export function lazyCodeFiles(root) {
  const dir = path.join(root, 'i18n');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && /^i18n\/[^/]+\.js$/.test(`i18n/${entry.name}`))
    .map(entry => `i18n/${entry.name}`)
    .sort();
}

export function codeFileDrift(root) {
  const firstLoad = firstLoadCodeFiles(root);
  const release = releaseCodeFiles(root);
  const lazy = lazyCodeFiles(root);
  return {
    firstLoad,
    release,
    lazy,
    missingFromGate: release.filter(file => !firstLoad.includes(file)),
    missingFromRelease: firstLoad.filter(file => !release.includes(file)),
    lazyInFirstLoad: lazy.filter(file => firstLoad.includes(file)),
  };
}
