// Counter and receipt contracts (review plan Q4): a suite that exits non-zero
// without printing FAIL is a crash, not a zero-failure pass; suite logs carry
// their run identity; summary.json carries verdict/head/load; and every remote
// receipt writer emits the same targetedRemote block.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  buildTargetedRemote,
  classifySuiteLog,
  runSuite,
  summarizeRemoteRuns,
  writeVerificationSummary,
} from '../scripts/lib/qa.mjs';
import { archiveCandidate } from '../scripts/lib/receipts.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

test('classifySuiteLog: explicit PASS/FAIL lines are counted, a bare non-zero exit crashes', () => {
  assert.deepEqual(classifySuiteLog('PASS one\nPASS two\n', 0), {pass: 2, fail: 0, crashed: false});
  assert.deepEqual(classifySuiteLog('PASS one\nFAIL two\n', 1), {pass: 1, fail: 1, crashed: false});
  assert.deepEqual(classifySuiteLog('PASS one\n', 1), {pass: 1, fail: 0, crashed: true});
  assert.deepEqual(classifySuiteLog('', 1), {pass: 0, fail: 0, crashed: true});
  // A header line starts with # and must never inflate the counters.
  assert.deepEqual(classifySuiteLog('# suite=fake run=qa/x head=abc\nPASS one\n', 0), {pass: 1, fail: 0, crashed: false});
});

test('summarizeRemoteRuns keeps crashed suites visible per host and in totals', () => {
  const summary = summarizeRemoteRuns([
    { suite: 'check-browser', host: 'https://a.example', pass: 35, fail: 0, code: 0 },
    { suite: 'check-views', host: 'https://a.example', pass: 0, fail: 0, code: 1 },
    { suite: 'check-compact', host: 'https://b.example', pass: 12, fail: 1, code: 1 },
  ]);
  assert.equal(summary.checks, 47);
  assert.equal(summary.failed, 1);
  assert.equal(summary.crashed, 1);
  const primary = summary.hosts.find(host => host.host === 'https://a.example');
  assert.deepEqual(primary, {
    host: 'https://a.example',
    checks: 35,
    failed: 0,
    crashed: 1,
    suites: {
      'check-browser': { pass: 35, fail: 0, code: 0, crashed: false },
      'check-views': { pass: 0, fail: 0, code: 1, crashed: true },
    },
  });
});

test('buildTargetedRemote: skipped runs carry an empty set, run sets are copied', () => {
  assert.deepEqual(buildTargetedRemote(null, ['check-browser'], []), {
    mode: 'skipped',
    set: [],
    checks: 0,
    failed: 0,
    crashed: 0,
    hosts: [],
  });
  const targeted = buildTargetedRemote('targeted', ['check-browser', 'check-views'], [
    { suite: 'check-browser', host: 'https://a.example', pass: 5, fail: 0, code: 0 },
  ]);
  assert.equal(targeted.mode, 'targeted');
  assert.deepEqual(targeted.set, ['check-browser', 'check-views']);
  assert.equal(targeted.checks, 5);
  assert.equal(targeted.failed, 0);
  assert.equal(targeted.crashed, 0);
  assert.equal(targeted.hosts[0].suites['check-browser'].pass, 5);
});

test('writeVerificationSummary writes verdict, git head and host load', () => {
  const results = [
    { suite: 'check-browser', code: 0, pass: 5, fail: 0, crashed: false, durationMs: 10 },
    { suite: 'check-views', code: 1, pass: 0, fail: 0, crashed: true, durationMs: 20 },
  ];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-summary-'));
  try {
    const file = writeVerificationSummary(dir, {
      startedAt: '2026-10-18T00:00:00.000Z',
      durationMs: 30,
      results,
      verdict: 'fail',
      root,
    });
    assert.equal(file, path.join(dir, 'summary.json'));
    const summary = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(summary.verdict, 'fail');
    assert.match(summary.head, /^[0-9a-f]{40}$/);
    assert.equal(summary.crashed, 1);
    assert.equal(summary.results.length, 2);
    assert.deepEqual(Object.keys(summary.load), ['one', 'five', 'fifteen', 'cpus']);
    for (const key of ['one', 'five', 'fifteen']) assert.equal(typeof summary.load[key], 'number');
    assert.ok(summary.load.cpus > 0);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('runSuite writes a run-identity header and classifies green, failed and crashed exits', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-qa-runner-'));
  try {
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.mkdirSync(path.join(dir, 'qa', 'run'), {recursive: true});
    fs.writeFileSync(path.join(dir, 'scripts', 'fake-green.mjs'), "console.log('PASS green check');\n");
    fs.writeFileSync(path.join(dir, 'scripts', 'fake-fail.mjs'), "console.log('FAIL broken check');\nprocess.exit(1);\n");
    fs.writeFileSync(path.join(dir, 'scripts', 'fake-crash.mjs'), "console.log('PASS partial check');\nprocess.exit(1);\n");

    const green = await runSuite('fake-green', {root: dir, url: 'http://example.test', outDir: path.join(dir, 'qa', 'run')});
    assert.equal(green.pass, 1);
    assert.equal(green.fail, 0);
    assert.equal(green.crashed, false);
    const greenLog = fs.readFileSync(green.logFile, 'utf8');
    assert.match(greenLog, /^# suite=fake-green run=qa\/run target=http:\/\/example\.test head=\S+ started=/);

    const failed = await runSuite('fake-fail', {root: dir, url: 'http://example.test', outDir: path.join(dir, 'qa', 'run')});
    assert.equal(failed.fail, 1);
    assert.equal(failed.crashed, false);

    const crashed = await runSuite('fake-crash', {root: dir, url: 'http://example.test', outDir: path.join(dir, 'qa', 'run')});
    assert.equal(crashed.pass, 1);
    assert.equal(crashed.fail, 0);
    assert.equal(crashed.crashed, true);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('archiveCandidate copies the frozen manifest into the receipt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-receipt-'));
  try {
    const work = path.join(dir, 'qa', 'release-x');
    const receipt = path.join(dir, 'review', 'release-x');
    fs.mkdirSync(work, {recursive: true});
    fs.mkdirSync(receipt, {recursive: true});
    const manifest = JSON.stringify({head: 'abc', dirty: false, files: {'app.js': 'deadbeef'}});
    fs.writeFileSync(path.join(work, 'candidate.json'), manifest);
    const target = archiveCandidate(work, receipt);
    assert.equal(target, path.join(receipt, 'candidate.json'));
    assert.equal(fs.readFileSync(target, 'utf8'), manifest);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('perf and motion suites emit a PASS line for the runner counters', () => {
  for (const file of ['check-performance.mjs', 'check-motion-performance.mjs']) {
    const source = fs.readFileSync(path.join(root, 'scripts', file), 'utf8');
    assert.match(source, /console\.log\(`PASS /, `${file} must print a PASS summary line`);
  }
});
