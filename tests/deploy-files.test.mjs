// Deploy allowlist derivation (scripts/lib/deploy-files.mjs): the .vercelignore
// dialect, the file-walk skips, and the shipped repository set that
// preflight.mjs trusts as its deployment contract. A public file silently
// dropped from the allowlist fails here before it can ship.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deployRules, isDeployedPath, deriveDeployFiles, publicFiles, sha256Map } from '../scripts/lib/deploy-files.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-deploy-'));
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return dir;
}

test('deployRules: comments and blanks dropped, boundary slashes stripped, ! marks allow', () => {
  const dir = fixture({
    '.vercelignore': '# deploy only the public site\n\n/*\n!/assets/\n!/license.txt\n',
  });
  try {
    assert.deepEqual(deployRules(dir), [
      { allow: false, pattern: '*' },
      { allow: true, pattern: 'assets' },
      { allow: true, pattern: 'license.txt' },
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('isDeployedPath: last matching rule wins; prefix matches respect path boundaries', () => {
  const dir = fixture({
    '.vercelignore': '/*\n!/assets\n!/data\n/data/snapshots\n',
  });
  try {
    const rules = deployRules(dir);
    assert.equal(isDeployedPath('assets', rules), true);
    assert.equal(isDeployedPath('assets/icon-192.png', rules), true);
    assert.equal(isDeployedPath('data/points.json', rules), true);
    assert.equal(isDeployedPath('data/snapshots/2026-10-01.json', rules), false);
    assert.equal(isDeployedPath('app.js', rules), false);
    assert.equal(isDeployedPath('assets-preview/render.png', rules), false);
    assert.equal(isDeployedPath('database.json', rules), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('deriveDeployFiles walks the allowlist only, skipping git, vercel, node_modules and qa', () => {
  const dir = fixture({
    '.vercelignore': '/*\n!/index.html\n!/app.js\n!/assets\n!/data\n/data/snapshots\n/data/vendor\n!/node_modules\n!/qa\n',
    'index.html': '<!doctype html>\n',
    'app.js': 'console.log(1)\n',
    'README.md': '# internal\n',
    'package.json': '{}\n',
    'scripts/preflight.mjs': '// internal\n',
    'review/receipt.md': '# internal\n',
    'assets/icon-192.png': 'png',
    'assets/logo.svg': 'svg',
    'assets/nested/deep.svg': 'svg',
    'data/meta.json': '{}\n',
    'data/points.json': '{}\n',
    'data/snapshots/2026-10-01.json': '{}\n',
    'data/vendor/notes.txt': 'x\n',
    'node_modules/pkg/index.js': 'x\n',
    'qa/artifact.json': '{}\n',
    '.git/config': 'x\n',
    '.vercel/project.json': '{}\n',
  });
  try {
    assert.deepEqual(deriveDeployFiles(dir), [
      'app.js',
      'assets/icon-192.png',
      'assets/logo.svg',
      'assets/nested/deep.svg',
      'data/meta.json',
      'data/points.json',
      'index.html',
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('publicFiles drops Vercel control files from the public-content proof', () => {
  assert.deepEqual(
    publicFiles(['.vercelignore', 'vercel.json', 'package.json', 'index.html', 'assets/og.png', 'data/points.json']),
    ['index.html', 'assets/og.png', 'data/points.json'],
  );
});

test('sha256Map hashes exactly the requested files', () => {
  const dir = fixture({ 'a.txt': 'x\n', 'nested/b.txt': 'y\n', 'ignored.txt': 'z\n' });
  try {
    assert.deepEqual(sha256Map(dir, ['a.txt', 'nested/b.txt']), {
      'a.txt': '73cb3858a687a8494ca3323053016282f3dad39d42cf62ca4e79dda2aac7d9ac',
      'nested/b.txt': '3bb2abb69ebb27fbfe63c7639624c6ec5e331b841a5bc8c3ebc10b9285e90877',
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the repository deploy set carries every required runtime and data file, and nothing internal', () => {
  const deployed = deriveDeployFiles(root);
  const present = new Set(deployed);
  const required = [
    'index.html', 'app.js', 'app-core.js', 'model.js', 'chart.js', 'views.js', 'providers.js', 'i18n.js', 'styles.css',
    'favicon.svg', 'manifest.webmanifest', 'sw.js', 'robots.txt', 'sitemap.xml', 'vercel.json',
    'assets/og.png', 'assets/icon-192.png', 'assets/icon-512.png',
    'data/points.json', 'data/meta.json', 'data/integrity.json', 'data/aa-catalogue.json',
    'data/aa-catalogue-v4.3.json', 'data/aa-catalogue-v4.2.json', 'data/board-configurations.json',
    'data/downloads/adopted.json',
    // The per-locale chunks ship with the release: the page imports one on demand.
    'i18n/zh-CN.js', 'i18n/es.js', 'i18n/hi.js', 'i18n/ar.js', 'i18n/bn.js', 'i18n/pt-BR.js',
    'i18n/ru.js', 'i18n/ur.js', 'i18n/id.js', 'i18n/de.js', 'i18n/ja.js',
  ];
  for (const file of required) assert.ok(present.has(file), `deploy allowlist must include ${file}`);
  for (const file of ['package.json', '.vercelignore', 'README.md', 'AGENTS.md', 'DEPLOYMENT.md', 'CHANGELOG.md', 'data/UPSTREAM-LICENSE', 'data/UPSTREAM-SOURCES.md', 'i18n-all.js']) {
    assert.ok(!present.has(file), `deploy allowlist must exclude ${file}`);
  }
  assert.deepEqual(deployed.filter(file => /^(qa|review|scripts|tests|docs|cli)\//.test(file)), []);
  assert.deepEqual(deployed.filter(file => /^data\/(snapshots|vendor)\//.test(file)), []);
  assert.deepEqual(deployed.filter(file => file.includes('node_modules')), []);
});
