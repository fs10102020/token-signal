// Write the data integrity sidecar: SHA-256 for every adopted data file except
// the manifest itself. Checked by preflight, the app before first render and
// production verification. Run after any data adoption.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { repoRoot } from './lib/qa.mjs';

export function writeIntegrity(root = repoRoot()) {
  const dataDir = path.join(root, 'data');
  const files = fs.readdirSync(dataDir)
    .filter(name => name.endsWith('.json') && name !== 'integrity.json')
    .sort();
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
