// SUITES is the single declaration of runnable browser suites. This meta-test
// keeps the list and scripts/ in lockstep: an orphan check-*.mjs never runs in
// verify, and a listed suite with no file aborts the run halfway through.
// check-chart-performance.mjs was a diagnostic with no assertions and 24
// ten-second workloads; it is deleted rather than silently skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUITES } from '../scripts/lib/qa.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

test('SUITES is unique and every entry resolves to scripts/<suite>.mjs', () => {
  assert.equal(new Set(SUITES).size, SUITES.length, 'SUITES must not repeat a suite');
  for (const suite of SUITES) {
    assert.ok(fs.existsSync(path.join(root, 'scripts', `${suite}.mjs`)), `missing suite script: scripts/${suite}.mjs`);
  }
});

test('every scripts/check-*.mjs is declared in SUITES (no orphan suites)', () => {
  const onDisk = fs.readdirSync(path.join(root, 'scripts'))
    .filter(file => /^check-.*\.mjs$/.test(file))
    .map(file => file.replace(/\.mjs$/, ''))
    .sort();
  const orphans = onDisk.filter(suite => !SUITES.includes(suite));
  const missing = [...SUITES].filter(suite => !onDisk.includes(suite)).sort();
  assert.deepEqual(orphans, [], `orphan check scripts must be wired into SUITES or deleted: ${orphans.join(', ')}`);
  assert.deepEqual(missing, [], `SUITES entries without a scripts/check-*.mjs file: ${missing.join(', ')}`);
});
