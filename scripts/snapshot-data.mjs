// Retain verified adoption snapshots locally. Keeps the newest six under
// data/snapshots/ (gitignored and excluded from the public package) and moves
// older snapshots to review/archive/snapshots/. Benchmark-version catalogues
// are never pruned. Exported for update-pricing.mjs; also runnable directly to
// snapshot the currently adopted pair.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { repoRoot } from './lib/qa.mjs';

const KEEP = 6;

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

export function snapshotCurrent(root = repoRoot(), { keep = KEEP } = {}) {
  const dataDir = path.join(root, 'data');
  const meta = JSON.parse(fs.readFileSync(path.join(dataDir, 'meta.json'), 'utf8'));
  const points = fs.readFileSync(path.join(dataDir, 'points.json'));
  const metaRaw = fs.readFileSync(path.join(dataDir, 'meta.json'));
  const label = `${meta.pricingDate || 'unknown'}-${(meta.commit || 'unknown').slice(0, 7)}`;
  const snapshots = path.join(dataDir, 'snapshots');
  const dir = path.join(snapshots, label);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'points.json'), points);
  fs.writeFileSync(path.join(dir, 'meta.json'), metaRaw);
  fs.writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify({
    label,
    pricingDate: meta.pricingDate || null,
    commit: meta.commit || null,
    retrievedAt: meta.retrievedAt || null,
    archivedAt: new Date().toISOString(),
    files: {
      'data/points.json': sha256(points),
      'data/meta.json': sha256(metaRaw),
    },
  }, null, 2) + '\n');
  const kept = fs.readdirSync(snapshots).filter(name => fs.existsSync(path.join(snapshots, name, 'snapshot.json'))).sort();
  const archived = [];
  for (const old of kept.slice(0, Math.max(0, kept.length - keep))) {
    const destination = path.join(root, 'review', 'archive', 'snapshots', old);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.rmSync(destination, { recursive: true, force: true });
    fs.renameSync(path.join(snapshots, old), destination);
    archived.push(old);
  }
  return { label, dir, kept: kept.slice(Math.max(0, kept.length - keep)), archived };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  const result = snapshotCurrent();
  console.log(`snapshot ${result.label} -> ${path.relative(repoRoot(), result.dir)}`);
  if (result.archived.length) console.log(`archived: ${result.archived.join(', ')}`);
  console.log(`retained: ${result.kept.join(', ') || '(none)'}`);
}
