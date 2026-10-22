// First-load graph coverage for the performance budget: the compressed-code
// gate must measure index.html, its stylesheet, the module entry and every
// statically imported module, and the list must agree with sw.js RELEASE_FILES
// so it cannot silently fall behind the shipped code again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {codeFileDrift, firstLoadCodeFiles, lazyCodeFiles, releaseCodeFiles} from '../scripts/lib/first-load.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const EXPECTED = ['app-core.js', 'app-detail.js', 'app-pip.js', 'app.js', 'chart.js', 'i18n.js', 'index.html', 'model.js', 'providers.js', 'styles.css', 'views.js'];
const EXPECTED_LAZY = ['i18n/ar.js', 'i18n/bn.js', 'i18n/de.js', 'i18n/es.js', 'i18n/hi.js', 'i18n/id.js', 'i18n/ja.js', 'i18n/pt-BR.js', 'i18n/ru.js', 'i18n/ur.js', 'i18n/zh-CN.js'];

test('the shipped first-load graph is the full eleven-file code set', () => {
  assert.deepEqual(firstLoadCodeFiles(root), EXPECTED);
});

test('the per-locale chunks stay out of the static first-load graph', () => {
  assert.deepEqual(lazyCodeFiles(root), EXPECTED_LAZY);
  // A dynamic import with a runtime-built specifier is invisible to the
  // static graph walk, so the chunks must not show up in it.
  for (const file of EXPECTED_LAZY) assert.ok(!EXPECTED.includes(file), `${file} must not be a first-load file`);
});

test('sw.js RELEASE_FILES names exactly the same code files', () => {
  assert.deepEqual(releaseCodeFiles(root), EXPECTED);
  assert.deepEqual(codeFileDrift(root), {
    firstLoad: EXPECTED,
    release: EXPECTED,
    lazy: EXPECTED_LAZY,
    missingFromGate: [],
    missingFromRelease: [],
    lazyInFirstLoad: [],
  });
});

function fixture({entryImports = [], swFiles, pageExtra = ''}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-first-load-'));
  fs.writeFileSync(path.join(dir, 'index.html'), [
    '<link href="/style.css" rel="stylesheet">',
    '<script src="/entry.js" type="module"></script>',
    pageExtra,
  ].join('\n'));
  fs.writeFileSync(path.join(dir, 'style.css'), 'body{}');
  fs.writeFileSync(path.join(dir, 'entry.js'), entryImports.join('\n'));
  fs.writeFileSync(path.join(dir, 'b.js'), "import './c.js';\n");
  fs.writeFileSync(path.join(dir, 'c.js'), 'export const c = 1;\n');
  fs.writeFileSync(path.join(dir, 'd.js'), 'export const d = 1;\n');
  fs.writeFileSync(path.join(dir, 'sw.js'), `const RELEASE_FILES = [${swFiles.map(file => `'${file}'`).join(', ')}];\n`);
  return dir;
}

test('the graph follows transitive imports and resolves root-relative references', () => {
  const dir = fixture({
    entryImports: ["import {b} from './b.js';", "export {d} from './d.js';", "import 'node:fs';", "import 'https://example.test/x.js';"],
    swFiles: ['/index.html', '/style.css', '/entry.js', '/b.js', '/c.js', '/d.js', '/data/points.json'],
  });
  try {
    assert.deepEqual(firstLoadCodeFiles(dir), ['b.js', 'c.js', 'd.js', 'entry.js', 'index.html', 'style.css']);
    assert.deepEqual(releaseCodeFiles(dir), ['b.js', 'c.js', 'd.js', 'entry.js', 'index.html', 'style.css']);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('drift guard reports modules that are cached by sw.js but absent from the page', () => {
  const dir = fixture({
    entryImports: ["import './b.js';"],
    swFiles: ['/index.html', '/style.css', '/entry.js', '/b.js', '/c.js', '/extra.js'],
  });
  try {
    assert.deepEqual(codeFileDrift(dir).missingFromGate, ['extra.js']);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('drift guard reports modules that load on the page but are absent from sw.js', () => {
  const dir = fixture({
    entryImports: ["import './b.js';"],
    swFiles: ['/index.html', '/style.css', '/entry.js', '/b.js'],
    pageExtra: '<script type="module" src="/analytics.js"></script>',
  });
  try {
    fs.writeFileSync(path.join(dir, 'analytics.js'), 'export {};\n');
    assert.deepEqual(codeFileDrift(dir).missingFromRelease, ['analytics.js', 'c.js']);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
