// Coverage ratchet contract (scripts/lib/coverage.mjs): the recorded floors,
// the report parser and the pass/fail verdict. preflight runs the measurement
// in advisory mode, but the numbers and the comparison are the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COVERAGE_FLOORS, coverageArgv, coverageVerdict, evaluateCoverage, parseCoverageSummary } from '../scripts/lib/coverage.mjs';

test('recorded floors are the reviewed 99.46 line / 85.90 branch ratchet', () => {
  assert.deepEqual(COVERAGE_FLOORS, { lines: 99.46, branches: 85.9 });
});

test('coverageArgv scopes the report to the unit-tested runtime modules', () => {
  assert.deepEqual(coverageArgv(), [
    '--test',
    '--experimental-test-coverage',
    '--test-coverage-include=*.js',
    'tests/',
  ]);
});

test('parseCoverageSummary reads the all-files row with or without the reporter prefix', () => {
  const report = [
    'ℹ file         | line % | branch % | funcs % | uncovered lines',
    'ℹ model.js     |  99.55 |    90.81 |   85.39 | 419-420',
    'ℹ all files    |  99.46 |    85.90 |   83.10 |',
  ].join('\n');
  assert.deepEqual(parseCoverageSummary(report), { lines: 99.46, branches: 85.9 });
  assert.deepEqual(
    parseCoverageSummary('all files | 100.00 | 92.22 | 100.00 |'),
    { lines: 100, branches: 92.22 },
  );
  assert.equal(parseCoverageSummary('no coverage here'), null);
});

test('evaluateCoverage passes at the floor and names every shortfall below it', () => {
  assert.deepEqual(evaluateCoverage({ lines: 99.46, branches: 85.9 }), { ok: true, shortfalls: [] });
  assert.deepEqual(evaluateCoverage({ lines: 99.45, branches: 85.9 }), {
    ok: false,
    shortfalls: ['line coverage 99.45% is below 99.46%'],
  });
  assert.deepEqual(evaluateCoverage({ lines: 99.79, branches: 85.89 }), {
    ok: false,
    shortfalls: ['branch coverage 85.89% is below 85.90%'],
  });
  assert.deepEqual(evaluateCoverage({ lines: 90, branches: 80 }).shortfalls, [
    'line coverage 90.00% is below 99.46%',
    'branch coverage 80.00% is below 85.90%',
  ]);
});

test('coverageVerdict warns in advisory mode and fails the direct run', () => {
  const summary = { lines: 99.0, branches: 85.0 };
  const advisory = coverageVerdict(summary, { advisory: true });
  assert.equal(advisory.code, 0);
  assert.equal(advisory.stream, 'stdout');
  assert.match(advisory.message, /^COVERAGE ADVISORY — /);
  assert.match(advisory.message, /line coverage 99\.00% is below 99\.46%/);

  const strict = coverageVerdict(summary);
  assert.equal(strict.code, 1);
  assert.equal(strict.stream, 'stderr');
  assert.match(strict.message, /^COVERAGE FAILED — /);

  const ok = coverageVerdict({ lines: 99.46, branches: 85.9 });
  assert.deepEqual([ok.code, ok.stream], [0, 'stdout']);
  assert.match(ok.message, /^COVERAGE OK — 99\.46% lines \/ 85\.90% branches/);

  assert.equal(coverageVerdict(null).code, 1);
  assert.match(coverageVerdict(null).message, /no "all files" row/);
});
