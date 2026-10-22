// Fast local gate: syntax, unit tests, data/manifest validation, whitespace.
// Never deploys. Run with `npm run preflight`.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { repoRoot } from './lib/qa.mjs';
import { deriveDeployFiles } from './lib/deploy-files.mjs';
import { unlistedDataFiles } from './write-integrity.mjs';
import { validateMeta, validatePayload } from '../model.js';

const root = repoRoot();
const failures = [];
const notes = [];
const run = (label, command, args, options = {}) => {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', ...options });
  if (result.status !== 0) {
    failures.push(`${label} failed (exit ${result.status})\n${(result.stdout || '') + (result.stderr || '')}`);
  } else {
    notes.push(label);
  }
  return result;
};

// 1. Syntax of every runtime and script file.
const syntaxFiles = ['app.js', 'app-core.js', 'app-pip.js', 'app-detail.js', 'model.js', 'chart.js', 'views.js', 'i18n.js', 'i18n-all.js', 'providers.js', 'sw.js'];
// The per-locale dictionary chunks are runtime files too: each one is a
// module the page imports on demand, so a syntax error in one would break
// exactly that language.
for (const entry of fs.readdirSync(path.join(root, 'i18n'), { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.js')) syntaxFiles.push(`i18n/${entry.name}`);
}
const walkScripts = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walkScripts(file);
    else if (entry.name.endsWith('.mjs')) syntaxFiles.push(path.relative(root, file));
  }
};
walkScripts(path.join(root, 'scripts'));
for (const file of syntaxFiles) run(`syntax ${file}`, process.execPath, ['--check', file]);

// 2. Unit tests, measured under the coverage ratchet. `test:coverage` enforces
// the recorded floors; preflight runs the same measurement with --advisory so
// a coverage dip is reported on every push without blocking unrelated work.
// Test failures stay fatal in either mode.
const testFiles = fs.readdirSync(path.join(root, 'tests')).filter(file => file.endsWith('.test.mjs'));
const testRun = run('unit tests + coverage (advisory)', process.execPath, ['scripts/coverage.mjs', '--advisory']);
const coverage = (testRun.stdout || '').split('\n').find(line => line.startsWith('COVERAGE '));
if (coverage) {
  notes.push(coverage);
  if (coverage.startsWith('COVERAGE ADVISORY')) console.warn(coverage);
}

// 3. Data payload and metadata validation.
try {
  const points = JSON.parse(fs.readFileSync(path.join(root, 'data/points.json'), 'utf8'));
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8'));
  validatePayload(points);
  validateMeta(meta);
  for (const catalogue of ['data/aa-catalogue.json', 'data/aa-catalogue-v4.3.json', 'data/aa-catalogue-v4.2.json']) {
    JSON.parse(fs.readFileSync(path.join(root, catalogue), 'utf8'));
  }
  notes.push('data payload and metadata');
} catch (error) {
  failures.push(`data validation failed: ${error.message}`);
}

// 4. Optional integrity sidecar: every listed data hash must match, and every
// data/*.json must be listed so a new data file cannot ship unhashed.
try {
  const manifestPath = path.join(root, 'data/integrity.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const [file, expected] of Object.entries(manifest.files || {})) {
      const actual = createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
      if (actual !== expected) failures.push(`integrity mismatch: ${file}`);
    }
    const unlisted = unlistedDataFiles(root);
    if (unlisted.length) failures.push(`integrity manifest is missing: ${unlisted.join(', ')}`);
    notes.push(`integrity manifest (${Object.keys(manifest.files || {}).length} files)`);
  }
} catch (error) {
  failures.push(`integrity manifest failed: ${error.message}`);
}

// 5. Whitespace: git's own check plus a scan of shipped text files.
run('git diff --check', 'git', ['diff', '--check']);
run('git diff --cached --check', 'git', ['diff', '--cached', '--check']);
const textFiles = ['index.html', 'app.js', 'app-core.js', 'app-pip.js', 'app-detail.js', 'model.js', 'chart.js', 'views.js', 'i18n.js', 'i18n-all.js', 'providers.js', 'sw.js', 'styles.css', 'favicon.svg', 'vercel.json', 'package.json', 'README.md', 'AGENTS.md', 'DEPLOYMENT.md', 'CHANGELOG.md'];
for (const entry of fs.readdirSync(path.join(root, 'i18n'), { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.js')) textFiles.push(`i18n/${entry.name}`);
}
for (const file of textFiles) {
  if (!fs.existsSync(path.join(root, file))) continue;
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  if (/\r/.test(text)) failures.push(`CRLF line endings: ${file}`);
  if (/[ \t]+\n/.test(text)) failures.push(`trailing whitespace: ${file}`);
  if (text.length && !text.endsWith('\n')) failures.push(`missing final newline: ${file}`);
}

// 6. The deployment allowlist must carry every public file and nothing internal.
try {
  const deployed = deriveDeployFiles(root);
  const present = new Set(deployed);
  const required = ['index.html', 'app.js', 'app-core.js', 'app-pip.js', 'app-detail.js', 'model.js', 'chart.js', 'views.js', 'providers.js', 'i18n.js', 'styles.css', 'favicon.svg', 'manifest.webmanifest', 'sw.js', 'robots.txt', 'sitemap.xml', 'vercel.json', 'assets/og.png', 'assets/icon-192.png', 'assets/icon-512.png', 'data/points.json', 'data/meta.json', 'data/integrity.json', 'data/aa-catalogue.json', 'data/aa-catalogue-v4.3.json', 'data/aa-catalogue-v4.2.json', 'data/board-configurations.json', 'data/downloads/adopted.json'];
  // The per-locale chunks ship with the release: the page imports them on
  // demand, so a missing chunk would break exactly that language.
  for (const locale of ['zh-CN', 'es', 'hi', 'ar', 'bn', 'pt-BR', 'ru', 'ur', 'id', 'de', 'ja']) required.push(`i18n/${locale}.js`);
  const missing = required.filter(file => !present.has(file));
  if (missing.length) failures.push(`deploy allowlist is missing: ${missing.join(', ')}`);
  const forbidden = ['package.json', '.vercelignore', 'README.md', 'AGENTS.md', 'DEPLOYMENT.md', 'CHANGELOG.md', 'i18n-all.js'];
  const leaked = deployed.filter(file => forbidden.includes(file) || /^(qa|review|scripts|tests)\//.test(file));
  if (leaked.length) failures.push(`deploy allowlist leaks: ${leaked.join(', ')}`);
  notes.push(`deploy allowlist (${deployed.length} files)`);
} catch (error) {
  failures.push(`deploy allowlist check failed: ${error.message}`);
}

if (failures.length) {
  console.error('PREFLIGHT FAILED\n');
  for (const failure of failures) console.error(`- ${failure}\n`);
  process.exit(1);
}
console.log(`PREFLIGHT OK — ${notes.join('; ')} (${syntaxFiles.length} syntax files, ${testFiles.length} test files)`);
