// Receipt archiving: the frozen candidate manifest is written under qa/ while a
// release runs and gitignored, so the per-file hashes that justify the receipt
// must be copied into the receipt directory before it is committed.
import fs from 'node:fs';
import path from 'node:path';

export function archiveCandidate(workDir, receiptDir) {
  const target = path.join(receiptDir, 'candidate.json');
  fs.copyFileSync(path.join(workDir, 'candidate.json'), target);
  return target;
}
