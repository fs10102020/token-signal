// Derive the Vercel deploy set from .vercelignore without uploading.
// The file uses the simple allowlist dialect this repository relies on:
// `/*` denies everything, `!/path` allows a file or subtree, `/path` denies
// again. The last matching rule wins.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const SKIP_DIRS = new Set(['.git', '.vercel', 'node_modules', 'qa']);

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
