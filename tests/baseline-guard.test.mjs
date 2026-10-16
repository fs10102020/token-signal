// Fail-closed baselines (review plan M4): unit tests for the shared write
// policy plus one spawn test per suite proving that a check run with a missing
// baseline exits 1, names the file and writes nothing — instead of silently
// recording a fresh baseline, which would turn a lost baseline into a green
// gate that pins whatever the current build happens to measure.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {baselineMode, failMissingBaselines} from '../scripts/lib/qa.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

test('baselineMode: a missing baseline is fail-closed unless --init-baseline', () => {
  assert.equal(baselineMode(false, []), 'missing');
  assert.equal(baselineMode(false, ['--update-baseline']), 'missing');
  assert.equal(baselineMode(false, ['--init-baseline']), 'init');
  assert.equal(baselineMode(false, ['--init-baseline', '--update-baseline']), 'init');
});

test('baselineMode: an existing baseline compares unless --update-baseline', () => {
  assert.equal(baselineMode(true, []), 'compare');
  assert.equal(baselineMode(true, ['--init-baseline']), 'compare');
  assert.equal(baselineMode(true, ['--update-baseline']), 'update');
  assert.equal(baselineMode(true, ['--init-baseline', '--update-baseline']), 'update');
});

test('failMissingBaselines: writes nothing and exits 1 when nothing is missing', () => {
  assert.equal(failMissingBaselines([], { root, suite: 'check-test', initCommand: 'x' }), undefined);
});

// The suites resolve repoRoot() from their own location, so a copied scripts/
// tree with an empty review/ is a complete missing-baseline fixture. Each
// spawn must exit via the guard before any server or browser work; the 30s
// timeout catches a run that got as far as measuring, and the baseline-path
// assertions catch one that wrote a file.
const suites = [
  { script: 'check-performance.mjs', baseline: path.join('review', 'performance-baseline.json') },
  { script: 'check-motion-performance.mjs', baseline: path.join('review', 'motion-baseline.json') },
  { script: 'check-screenshots.mjs', baseline: path.join('review', 'screenshots') },
];

for (const suite of suites) {
  test(`${suite.script}: missing baseline fails closed and is never created`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-baseline-guard-'));
    try {
      fs.cpSync(path.join(root, 'scripts'), path.join(dir, 'scripts'), { recursive: true });
      fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
      fs.mkdirSync(path.join(dir, 'review'));
      const qaOut = path.join(dir, 'qa-out');
      const result = spawnSync(process.execPath, [path.join('scripts', suite.script)], {
        cwd: dir, encoding: 'utf8', timeout: 30000,
        env: { ...process.env, QA_OUTPUT: qaOut },
      });
      assert.equal(result.status, 1, `expected exit 1\nstdout: ${result.stdout}\nstderr: ${result.stderr}`);
      assert.match(result.stderr, /missing baseline/);
      assert.match(result.stderr, /--init-baseline/);
      assert.equal(fs.existsSync(path.join(dir, suite.baseline)), false, 'the check run must not create the baseline');
      assert.equal(fs.existsSync(qaOut), false, 'a fail-closed run fails before writing anything');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
