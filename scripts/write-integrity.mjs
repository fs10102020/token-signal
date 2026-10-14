// Write the data integrity sidecar: SHA-256 for every adopted data file except
// the manifest itself. Checked by preflight, the app before first render and
// production verification. Run after any data adoption.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { repoRoot } from './lib/qa.mjs';

// Every top-level data/*.json except the manifest itself is adopted data and
// must be listed; preflight fails when a data file is missing from the manifest.
export function dataJsonFiles(root = repoRoot()) {
  const dataDir = path.join(root, 'data');
  return fs.readdirSync(dataDir)
    .filter(name => name.endsWith('.json') && name !== 'integrity.json')
    .sort();
}

export function unlistedDataFiles(root = repoRoot()) {
  const manifestPath = path.join(root, 'data/integrity.json');
  if (!fs.existsSync(manifestPath)) return [];
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const listed = new Set(Object.keys(manifest.files || {}));
  return dataJsonFiles(root)
    .map(name => `data/${name}`)
    .filter(file => !listed.has(file));
}

export function writeIntegrity(root = repoRoot()) {
  const dataDir = path.join(root, 'data');
  const files = dataJsonFiles(root);
  const manifest = {
    generatedAt: new Date().toISOString(),
    algorithm: 'sha256',
    files: Object.fromEntries(files.map(name => [
      `data/${name}`,
      createHash('sha256').update(fs.readFileSync(path.join(dataDir, name))).digest('hex'),
    ])),
  };
  fs.writeFileSync(path.join(dataDir, 'integrity.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  const manifest = writeIntegrity();
  console.log(`integrity manifest: ${Object.keys(manifest.files).length} files`);
  for (const [file, hash] of Object.entries(manifest.files)) console.log(`  ${hash.slice(0, 16)}  ${file}`);
}
