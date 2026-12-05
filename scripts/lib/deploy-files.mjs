// Derive the Vercel deploy set from .vercelignore without uploading.
// The file uses the simple allowlist dialect this repository relies on:
// `/*` denies everything, `!/path` allows a file or subtree, `/path` denies
// again. The last matching rule wins.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const SKIP_DIRS = new Set(['.git', '.vercel', 'node_modules', 'qa']);

// The locale chunks ship with the release: the page imports one on demand, so
// a missing chunk breaks exactly that language.
export const LOCALE_CHUNK_FILES = ['zh-CN', 'es', 'hi', 'ar', 'bn', 'pt-BR', 'ru', 'ur', 'id', 'de', 'ja']
  .map(code => `i18n/${code}.js`);

// The required deploy set, named ONCE. preflight and
// tests/deploy-files.test.mjs both consume this list, so a file cannot be
// required by one and forgotten by the other — which is how app-pip.js,
// app-detail.js and the three shipped data/downloads/*.csv exports stayed
// outside the unit test while preflight (or the release parity check) carried
// them.
export const REQUIRED_DEPLOY_FILES = [
  'index.html', 'app.js', 'app-core.js', 'app-pip.js', 'app-detail.js', 'model.js',
  'chart.js', 'views.js', 'providers.js', 'i18n.js', 'styles.css',
  'favicon.svg', 'manifest.webmanifest', 'sw.js', 'robots.txt', 'sitemap.xml', 'vercel.json',
  'assets/og.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/fonts/AlloVariable.woff2',
  'data/points.json', 'data/meta.json', 'data/integrity.json',
  'data/aa-catalogue.json', 'data/aa-catalogue-v5.0.1.json', 'data/aa-catalogue-v5.0.json', 'data/aa-catalogue-v4.3.2.json', 'data/aa-catalogue-v4.3.json', 'data/aa-catalogue-v4.2.json',
  'data/vals-catalogue.json', 'data/board-configurations.json',
  'data/downloads/adopted.json', 'data/downloads/points.csv',
  'data/downloads/benchmark-points.csv', 'data/downloads/benchmark-configurations.csv',
  ...LOCALE_CHUNK_FILES,
];

// Internal files that must never reach the deploy set.
export const FORBIDDEN_DEPLOY_FILES = [
  'package.json', '.vercelignore', 'README.md', 'AGENTS.md', 'DEPLOYMENT.md', 'CHANGELOG.md',
  'i18n-all.js', 'data/UPSTREAM-LICENSE', 'data/UPSTREAM-SOURCES.md',
];

export function deployRules(root) {
  const text = fs.readFileSync(path.join(root, '.vercelignore'), 'utf8');
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const allow = line.startsWith('!');
      const pattern = (allow ? line.slice(1) : line).replace(/^\/+/, '').replace(/\/+$/, '');
      return { allow, pattern };
    });
}

export function isDeployedPath(relative, rules) {
  let allowed = false;
  for (const rule of rules) {
    if (rule.pattern === '*' || relative === rule.pattern || relative.startsWith(rule.pattern + '/')) {
      allowed = rule.allow;
    }
  }
  return allowed;
}

export function listRepoFiles(root) {
  const files = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        files.push(path.relative(root, path.join(dir, entry.name)).split(path.sep).join('/'));
      }
    }
  };
  walk(root);
  return files.sort();
}

export function deriveDeployFiles(root) {
  const rules = deployRules(root);
  return listRepoFiles(root).filter(file => isDeployedPath(file, rules));
}

// Vercel excludes its configuration and manifest files from the "public"
// content proof; they are still checked for byte parity when requested.
export function publicFiles(files) {
  return files.filter(file => !['.vercelignore', 'vercel.json', 'package.json'].includes(file));
}

export function sha256Map(root, files) {
  return Object.fromEntries(files.map(file => [
    file,
    createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'),
  ]));
}
