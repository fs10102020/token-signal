// Complete local verification: rebuild the standalone, serve the repo on a
// free port, run every browser suite serially under an exclusive lock, and
// keep per-suite logs, durations and artifacts under qa/. Never deploys.
// Run with `npm run verify`.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SUITES, acquireLock, freePort, printResults, repoRoot, runSuite, stamp, startServer, waitForServer } from './lib/qa.mjs';

const root = repoRoot();
const release = await acquireLock(root);
const outDir = path.join(root, 'qa', stamp());
fs.mkdirSync(outDir, { recursive: true });
const started = Date.now();

let server = null;
let results = [];
try {
  // The standalone must be rebuilt from the current sources before it is checked.
  const build = spawnSync('python3', ['scripts/build-standalone.py'], { cwd: root, encoding: 'utf8' });
  if (build.status !== 0) throw new Error(`standalone build failed:\n${build.stdout}${build.stderr}`);
  const standalone = path.join(root, '..', 'token-signal.html');
  console.log(`standalone rebuilt: ${standalone} (${fs.statSync(standalone).size} bytes)`);

  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  server = startServer(root, port);
  await waitForServer(url);
  console.log(`serving ${root} at ${url}\n`);

  for (const suite of SUITES) {
    process.stdout.write(`running ${suite} … `);
    // Suites that embed data can use the standalone; the variable is ignored elsewhere.
    const result = await runSuite(suite, { root, url, outDir, extraEnv: { STANDALONE_PATH: standalone } });
    results.push(result);
    console.log(result.code === 0 ? `ok (${result.pass} checks, ${(result.durationMs / 1000).toFixed(1)}s)` : `FAILED (exit ${result.code})`);
  }
} catch (error) {
  console.error(`verification aborted: ${error.message}`);
  results.push({ suite: 'runner', code: 1, durationMs: 0, pass: 0, fail: 0, tail: error.message, logFile: '' });
} finally {
  if (server) {
    server.kill('SIGTERM');
    await new Promise(resolve => setTimeout(resolve, 300));
    if (!server.killed) server.kill('SIGKILL');
  }
  release();
}

fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({
  startedAt: new Date(started).toISOString(),
  durationMs: Date.now() - started,
  results,
}, null, 2));

// Duration budgets: suites over 150s are flagged, and a suite over 300s or a
// 12-minute total fails the run so creeping runtimes are noticed without
// flaky per-check failures. Breaches fold into `ok` below: process.exitCode
// set here would be silently discarded by the explicit process.exit.
const slow = results.filter(r => r.durationMs > 150000);
for (const result of slow) console.log(`slow suite: ${result.suite} took ${(result.durationMs / 1000).toFixed(1)}s (budget 150s)`);
const totalMs = Date.now() - started;
let budgetBreach = false;
if (totalMs > 720000) { console.error(`verify exceeded the 12-minute budget (${(totalMs / 1000).toFixed(1)}s)`); budgetBreach = true; }
if (results.some(r => r.durationMs > 300000)) { console.error('a suite exceeded the 300s hard budget'); budgetBreach = true; }

const ok = printResults(results) && !budgetBreach;
console.log(`artifacts: ${outDir}`);
process.exit(ok ? 0 : 1);
