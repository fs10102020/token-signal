// Receipt archiving and the receipt schema.
//
// The frozen candidate manifest is written under qa/ while a release runs and
// gitignored, so the per-file hashes that justify the receipt must be copied
// into the receipt directory before it is committed.
//
// Both release paths (success and rollback) build their JSON through
// releaseReceipt() so a field can never exist on one path and be missing from
// the other — that asymmetry is how `rolledBackTo` stayed invisible for so long.
import fs from 'node:fs';
import path from 'node:path';

export function archiveCandidate(workDir, receiptDir) {
  const target = path.join(receiptDir, 'candidate.json');
  fs.copyFileSync(path.join(workDir, 'candidate.json'), target);
  return target;
}

export const RECEIPT_SCHEMA_VERSION = 1;

// Declared field order per path. `rolledBackTo` is always present: null on a
// clean release, the restored deployment URL when the release rolled back.
export const RECEIPT_FIELDS = {
  success: [
    'schema', 'ok', 'releasedAt', 'deploymentId', 'immutableUrl', 'aliases',
    'previousDeployment', 'head', 'dirty', 'files', 'candidateManifest',
    'candidate', 'production', 'targetedRemote', 'rolledBackTo',
  ],
  failure: [
    'schema', 'ok', 'releasedAt', 'candidateId', 'candidateUrl', 'previous',
    'rolledBackTo', 'candidateManifest', 'targetedRemote', 'error',
  ],
};

export function releaseReceipt(fields = {}) {
  const ok = fields.ok === true;
  const shape = ok ? RECEIPT_FIELDS.success : RECEIPT_FIELDS.failure;
  const missing = shape.filter(key => key !== 'schema' && key !== 'rolledBackTo' && fields[key] === undefined);
  if (missing.length) throw new Error(`release receipt is missing required field(s): ${missing.join(', ')}`);
  const receipt = {};
  for (const key of shape) {
    if (key === 'schema') receipt.schema = RECEIPT_SCHEMA_VERSION;
    else if (key === 'rolledBackTo') receipt.rolledBackTo = fields.rolledBackTo ?? null;
    else receipt[key] = fields[key];
  }
  return receipt;
}
