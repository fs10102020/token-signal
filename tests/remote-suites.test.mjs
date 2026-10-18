// Remote suite sets and the targetedRemote receipt rollup. The targeted set
// must stay a runnable set of known suites that includes check-views: it is the
// only suite that exercises the confidence-column toggle and the density
// change/persistence paths, so dropping it would let relaunched releases claim
// coverage they did not measure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REMOTE_SUITES, SUITES, TARGETED_REMOTE_SUITES, summarizeRemoteRuns } from '../scripts/lib/qa.mjs';

test('remote sets are unique, runnable subsets of the local suite list', () => {
  for (const [name, set] of [
    ['REMOTE_SUITES', REMOTE_SUITES],
    ['TARGETED_REMOTE_SUITES', TARGETED_REMOTE_SUITES],
  ]) {
    assert.ok(set.length > 0, `${name} must not be empty`);
    assert.equal(new Set(set).size, set.length, `${name} must not repeat a suite`);
    for (const suite of set) assert.ok(SUITES.includes(suite), `${name} references unknown suite ${suite}`);
  }
});

test('targeted remote set includes check-views, the confidence-toggle and density owner', () => {
  assert.ok(TARGETED_REMOTE_SUITES.includes('check-views'));
  assert.ok(TARGETED_REMOTE_SUITES.includes('check-browser'));
  assert.ok(TARGETED_REMOTE_SUITES.includes('check-compact'));
  assert.ok(TARGETED_REMOTE_SUITES.includes('check-polish'));
});

test('summarizeRemoteRuns groups checks by host and keeps per-suite results', () => {
  const summary = summarizeRemoteRuns([
    { suite: 'check-browser', host: 'https://a.example', pass: 35, fail: 0, code: 0 },
    { suite: 'check-compact', host: 'https://a.example', pass: 13, fail: 0, code: 0 },
    { suite: 'check-compact', host: 'https://b.example', pass: 12, fail: 1, code: 1 },
  ]);
  assert.equal(summary.checks, 60);
  assert.equal(summary.failed, 1);
  assert.equal(summary.crashed, 0);
  assert.equal(summary.hosts.length, 2);
  const primary = summary.hosts.find(host => host.host === 'https://a.example');
  assert.deepEqual(primary, {
    host: 'https://a.example',
    checks: 48,
    failed: 0,
    crashed: 0,
    suites: {
      'check-browser': { pass: 35, fail: 0, code: 0, crashed: false },
      'check-compact': { pass: 13, fail: 0, code: 0, crashed: false },
    },
  });
});
