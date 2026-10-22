// The release receipt is the only durable proof that a deployment matched the
// tree it claimed. These tests pin its shape on BOTH paths: a field that exists
// on the success path but not the rollback path (or the reverse) is exactly how
// `rolledBackTo` went missing for months.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RECEIPT_FIELDS, RECEIPT_SCHEMA_VERSION, releaseReceipt } from '../scripts/lib/receipts.mjs';

const successFields = {
  ok: true,
  releasedAt: '2026-10-20T12:00:00.000Z',
  deploymentId: 'dpl_candidate',
  immutableUrl: 'https://token-signal-abc-fspersonal.vercel.app',
  aliases: ['https://token-signal.vercel.app', 'https://token-signal-fspersonal.vercel.app'],
  previousDeployment: 'dpl_previous',
  head: 'a'.repeat(40),
  dirty: false,
  files: 48,
  candidateManifest: 'candidate.json',
  candidate: { fileMatches: 48, fileChecks: 48 },
  production: { fileMatches: 48, fileChecks: 48, exclusionLeaks: 0 },
  targetedRemote: { mode: 'targeted', suites: ['check-compact'], checks: 20, failed: 0, crashed: 0 },
};

const failureFields = {
  ok: false,
  releasedAt: '2026-10-20T12:05:00.000Z',
  candidateId: 'dpl_candidate',
  candidateUrl: 'https://token-signal-abc-fspersonal.vercel.app',
  previous: { id: 'dpl_previous', url: 'token-signal-xyz-fspersonal.vercel.app' },
  rolledBackTo: 'https://token-signal-xyz-fspersonal.vercel.app',
  candidateManifest: 'candidate.json',
  targetedRemote: { mode: 'targeted', suites: [], checks: 0, failed: 0, crashed: 0 },
  error: 'production verification failed',
};

test('a clean release receipt records rolledBackTo as null and carries every success field', () => {
  const receipt = releaseReceipt(successFields);
  assert.equal(receipt.schema, RECEIPT_SCHEMA_VERSION);
  assert.equal(receipt.ok, true);
  assert.equal(receipt.rolledBackTo, null, 'a clean release restores nothing');
  for (const key of RECEIPT_FIELDS.success) assert.ok(key in receipt, `success receipt is missing ${key}`);
  assert.deepEqual(Object.keys(receipt), RECEIPT_FIELDS.success, 'field order is the declared schema order');
});

test('a rollback receipt records the deployment it restored', () => {
  const receipt = releaseReceipt(failureFields);
  assert.equal(receipt.ok, false);
  assert.equal(receipt.rolledBackTo, 'https://token-signal-xyz-fspersonal.vercel.app');
  for (const key of RECEIPT_FIELDS.failure) assert.ok(key in receipt, `failure receipt is missing ${key}`);
  assert.deepEqual(Object.keys(receipt), RECEIPT_FIELDS.failure);
});

test('rolledBackTo defaults to null instead of disappearing when omitted', () => {
  const { rolledBackTo, ...withoutField } = successFields;
  const receipt = releaseReceipt(withoutField);
  assert.equal(receipt.rolledBackTo, null);
  assert.ok('rolledBackTo' in receipt);
});

test('a receipt missing a required field fails loudly instead of writing a partial record', () => {
  const { deploymentId, ...broken } = successFields;
  assert.throws(() => releaseReceipt(broken), /deploymentId/);
  const { candidateId, ...brokenFailure } = failureFields;
  assert.throws(() => releaseReceipt(brokenFailure), /candidateId/);
});

test('both paths declare the same schema version and a rolledBackTo field', () => {
  for (const shape of [RECEIPT_FIELDS.success, RECEIPT_FIELDS.failure]) {
    assert.ok(shape.includes('schema'));
    assert.ok(shape.includes('rolledBackTo'));
  }
});

test('release.mjs builds both receipts through the schema builder', () => {
  const source = fs.readFileSync(path.join(import.meta.dirname, '..', 'scripts', 'release.mjs'), 'utf8');
  assert.equal((source.match(/releaseReceipt\(/g) || []).length, 2, 'success and failure paths both use releaseReceipt()');
  assert.equal(source.includes('rolledBackTo: null'), true, 'the success path states the null explicitly');
  assert.equal(/rolledBackTo: `https:\/\/\$\{previous\.url\}`/.test(source), true, 'the rollback path records the restored deployment');
});
