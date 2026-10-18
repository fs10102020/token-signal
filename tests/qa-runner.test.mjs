// Pipeline runner library (scripts/lib/qa.mjs): ports, waits, the exclusive
// lock, per-suite spawn/log counting, the static server and the results
// printer. These are the mechanics `verify` and `verify:production` trust;
// a silent regression here turns a red suite into a green receipt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  acquireLock,
  freePort,
  printResults,
  repoRoot,
  runSuite,
  stamp,
  startServer,
  waitForServer,
} from '../scripts/lib/qa.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const temp = prefix => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

test('repoRoot resolves to the package root', () => {
  assert.equal(repoRoot(), root);
  assert.ok(fs.existsSync(path.join(repoRoot(), 'package.json')));
});

test('freePort returns a bindable ephemeral port', async () => {
  const port = await freePort();
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  await new Promise(resolve => server.close(resolve));
});

test('waitForServer resolves on a live server and rejects after its deadline', async () => {
  const server = http.createServer((request, response) => response.end('<title>ok</title>\n'));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  try {
    await waitForServer(`http://127.0.0.1:${port}`, 5000);
    const response = await fetch(`http://127.0.0.1:${port}/index.html`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<title>ok<\/title>/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  await assert.rejects(waitForServer('http://127.0.0.1:1', 300), /Server did not answer/);
});

test('startServer launches python3 http.server on the requested port and directory', async () => {
  const dir = temp('ts-start-');
  const bin = path.join(dir, 'bin');
  const argsFile = path.join(dir, 'args.txt');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'python3'),
    '#!/bin/sh\nprintf "%s\\n" "$@" > "$QA_ARGS"\nprintf "%s\\n" "$PWD" >> "$QA_ARGS"\nexec sleep 30\n');
  fs.chmodSync(path.join(bin, 'python3'), 0o755);
  const previousPath = process.env.PATH;
  const previousArgs = process.env.QA_ARGS;
  process.env.PATH = `${bin}:${previousPath}`;
  process.env.QA_ARGS = argsFile;
  let server;
  try {
    server = startServer(dir, 4321);
    const deadline = Date.now() + 5000;
    while (!fs.existsSync(argsFile) && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.ok(fs.existsSync(argsFile), 'startServer never launched python3');
    assert.deepEqual(fs.readFileSync(argsFile, 'utf8').trim().split('\n'), [
      '-m', 'http.server', '4321', '--bind', '127.0.0.1', dir,
    ]);
  } finally {
    if (server) {
      const exited = new Promise(resolve => server.once('exit', resolve));
      server.kill('SIGTERM');
      await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 2000))]);
      if (server.exitCode === null && server.signalCode === null) server.kill('SIGKILL');
    }
    process.env.PATH = previousPath;
    if (previousArgs === undefined) delete process.env.QA_ARGS;
    else process.env.QA_ARGS = previousArgs;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('acquireLock writes the owner pid, refuses a live second run and replaces a stale lock', async () => {
  const dir = temp('ts-lock-');
  try {
    const lock = path.join(dir, 'qa', 'verify.lock');
    const release = await acquireLock(dir, 'verify');
    assert.equal(fs.readFileSync(lock, 'utf8'), String(process.pid));
    await assert.rejects(acquireLock(dir, 'verify'), /Another verify run is active/);
    release();
    assert.equal(fs.existsSync(lock), false);

    fs.mkdirSync(path.dirname(lock), { recursive: true });
    fs.writeFileSync(lock, '2147483646');
    const releaseStale = await acquireLock(dir, 'verify');
    assert.equal(fs.readFileSync(lock, 'utf8'), String(process.pid));
    releaseStale();
    assert.equal(fs.existsSync(lock), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runSuite runs scripts/<suite>.mjs with the target env and counts PASS/FAIL lines', async () => {
  const dir = temp('ts-run-');
  const outDir = path.join(dir, 'qa');
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.mkdirSync(outDir);
  fs.writeFileSync(path.join(dir, 'scripts', 'ok-suite.mjs'),
    "console.log('PASS alpha');console.log('PASS beta');console.log('TARGET='+process.env.TEST_URL);console.log('MARK='+process.env.QA_MARK);\n");
  fs.writeFileSync(path.join(dir, 'scripts', 'bad-suite.mjs'),
    "console.log('FAIL alpha');process.exit(1);\n");
  try {
    const ok = await runSuite('ok-suite', {
      root: dir,
      url: 'http://127.0.0.1:9',
      outDir,
      extraEnv: { QA_MARK: 'yes' },
    });
    assert.equal(ok.code, 0);
    assert.equal(ok.pass, 2);
    assert.equal(ok.fail, 0);
    assert.match(ok.tail, /TARGET=http:\/\/127\.0\.0\.1:9/);
    assert.match(ok.tail, /MARK=yes/);
    assert.ok(fs.existsSync(ok.logFile));

    const bad = await runSuite('bad-suite', { root: dir, url: 'http://127.0.0.1:9', outDir });
    assert.equal(bad.code, 1);
    assert.equal(bad.pass, 0);
    assert.equal(bad.fail, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runSuite kills a suite that exceeds its timeout and records the kill', async () => {
  const dir = temp('ts-timeout-');
  const outDir = path.join(dir, 'qa');
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.mkdirSync(outDir);
  fs.writeFileSync(path.join(dir, 'scripts', 'slow-suite.mjs'), 'setTimeout(() => {}, 10000);\n');
  try {
    const result = await runSuite('slow-suite', { root: dir, url: 'http://127.0.0.1:9', outDir, timeoutMs: 100 });
    assert.notEqual(result.code, 0);
    assert.match(fs.readFileSync(result.logFile, 'utf8'), /exceeded 100ms and was killed/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('printResults totals checks and returns false when a suite fails', () => {
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  try {
    assert.equal(printResults([
      { suite: 'check-a', code: 0, durationMs: 1500, pass: 2, fail: 0 },
      { suite: 'check-b', code: 0, durationMs: 500, pass: 1, fail: 0 },
    ]), true);
    assert.match(lines.join('\n'), /3 checks passed, 0 failed, 2 suites in 0\.0 min/);

    assert.equal(printResults([
      { suite: 'check-a', code: 0, durationMs: 1500, pass: 2, fail: 0 },
      { suite: 'check-b', code: 1, durationMs: 20, pass: 1, fail: 1, tail: 'FAIL detail' },
    ]), false);
    assert.match(lines.join('\n'), /FAIL detail/);
  } finally {
    console.log = original;
  }
});

test('stamp is filename-safe (no colons or dots)', () => {
  assert.match(stamp(), /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/);
});
