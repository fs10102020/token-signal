// Shared verification runner and suite sets: free port, one server, serial
// suites, exclusive lock, per-suite logs and durations, own-process cleanup
// only, plus the remote matrices used by production verification and releases.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export const SUITES = [
  'check-browser',
  'check-a11y',
  'check-score-labels',
  'check-i18n',
  'check-expanded-actions',
  'check-engines',
  'check-chart',
  'check-connections',
  'check-final-review',
  'check-float-card',
  'check-redesign',
  'check-polish',
  'check-data-refresh',
  'check-downloads',
  'check-fee-bands',
  'check-evidence',
  'check-ranking',
  'check-compact',
  'check-topbar-presets',
  'check-performance',
  'check-motion-performance',
  'check-views',
  'check-offline',
  'check-screenshots',
];

// Remote suite matrix for verify-production.mjs --suites.
export const REMOTE_SUITES = [
  'check-browser',
  'check-a11y',
  'check-engines',
  'check-chart',
  'check-connections',
  'check-final-review',
  'check-float-card',
  'check-redesign',
  'check-polish',
  'check-data-refresh',
  'check-compact',
  'check-topbar-presets',
  'check-views',
  'check-offline',
];

// Curated remote set for staged releases that cannot afford the full matrix
// under Vercel's managed-challenge budget. check-views is load-bearing: it is
// the only suite that exercises the confidence-column toggle and the density
// change/persistence paths, so a receipt from this set may only claim those
// paths when check-views actually ran. Do not drop it to save requests.
export const TARGETED_REMOTE_SUITES = [
  'check-browser',
  'check-compact',
  'check-polish',
  'check-views',
];

// Roll per-suite remote results into the receipt shape. Callers pair this with
// the requested `set`; `hosts[].suites` records what actually ran on each host,
// so a missing or crashed suite is visible instead of being averaged away.
// `crashed` is inferred for evidence written before the flag existed: a
// non-zero run with no explicit FAIL line failed without a check naming it.
export function summarizeRemoteRuns(runs = []) {
  const hosts = new Map();
  for (const { suite, host, pass = 0, fail = 0, code = 0, crashed } of runs) {
    const didCrash = crashed === undefined ? code !== 0 && fail === 0 : Boolean(crashed);
    if (!hosts.has(host)) hosts.set(host, { host, checks: 0, failed: 0, crashed: 0, suites: {} });
    const entry = hosts.get(host);
    entry.checks += pass;
    entry.failed += fail;
    if (didCrash) entry.crashed += 1;
    entry.suites[suite] = { pass, fail, code, crashed: didCrash };
  }
  const list = [...hosts.values()];
  return {
    checks: list.reduce((sum, host) => sum + host.checks, 0),
    failed: list.reduce((sum, host) => sum + host.failed, 0),
    crashed: list.reduce((sum, host) => sum + host.crashed, 0),
    hosts: list,
  };
}

// The receipt block every remote run must carry, whichever entry point wrote
// it: `mode` is skipped/full/targeted, `set` is the requested matrix and the
// rolled fields describe what actually ran on each host.
export function buildTargetedRemote(mode, set = [], runs = []) {
  const rolled = summarizeRemoteRuns(runs);
  return {
    mode: mode || 'skipped',
    set: mode ? [...set] : [],
    checks: rolled.checks,
    failed: rolled.failed,
    crashed: rolled.crashed,
    hosts: rolled.hosts,
  };
}

const headCache = new Map();

// Git head and host load travel inside the evidence: a summary or suite log
// copied out of the tree must still name the code it measured and the machine
// contention it ran under.
export function gitHead(root, { short = false } = {}) {
  const key = `${root}:${short ? 'short' : 'full'}`;
  if (headCache.has(key)) return headCache.get(key);
  const result = spawnSync('git', ['rev-parse', ...(short ? ['--short'] : []), 'HEAD'], { cwd: root, encoding: 'utf8' });
  const head = result.status === 0 ? result.stdout.trim() : null;
  headCache.set(key, head);
  return head;
}

export function loadSnapshot() {
  const [one, five, fifteen] = os.loadavg();
  return { one, five, fifteen, cpus: os.cpus().length };
}

// Count only explicit `PASS `/`FAIL ` lines. A non-zero exit with no FAIL line
// is a crash (uncaught throw, timeout kill, missing check line), never a pass
// with zero failures: that is the counter blind spot this flag closes.
export function classifySuiteLog(text, code) {
  const pass = (text.match(/^PASS /gm) || []).length;
  const fail = (text.match(/^FAIL /gm) || []).length;
  return { pass, fail, crashed: code !== 0 && fail === 0 };
}

// One shape for qa/<stamp>/summary.json: verdict, code identity and host load
// sit beside the per-suite results so a copied summary is self-describing.
export function buildVerificationSummary({ startedAt, durationMs, results, verdict, root, head = gitHead(root) }) {
  return {
    startedAt,
    durationMs,
    verdict,
    head,
    load: loadSnapshot(),
    crashed: results.filter(result => result.crashed).length,
    results,
  };
}

export function writeVerificationSummary(outDir, options) {
  const file = path.join(outDir, 'summary.json');
  fs.writeFileSync(file, JSON.stringify(buildVerificationSummary(options), null, 2));
  return file;
}

export function repoRoot() {
  return path.resolve(new URL('../..', import.meta.url).pathname);
}

export function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

export async function waitForServer(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`Server did not answer at ${url}`);
}

export async function acquireLock(root, name = 'verify') {
  const dir = path.join(root, 'qa');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.lock`);
  if (fs.existsSync(file)) {
    const pid = Number(fs.readFileSync(file, 'utf8').trim());
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch {}
    if (alive) throw new Error(`Another ${name} run is active (pid ${pid}); refusing to start a second one.`);
    fs.rmSync(file, { force: true });
  }
  fs.writeFileSync(file, String(process.pid));
  return () => fs.rmSync(file, { force: true });
}

export function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

// Baseline write policy for the timing and screenshot gates. A check run must
// never create a missing baseline: silently recording one turns a lost
// baseline file into a green gate that pins whatever the current build
// happens to measure. `--init-baseline` is the only flag that authorizes
// creating a missing baseline; `--update-baseline` deliberately re-pins an
// existing baseline and never creates one.
export function baselineMode(exists, argv = process.argv.slice(2)) {
  if (!exists) return argv.includes('--init-baseline') ? 'init' : 'missing';
  return argv.includes('--update-baseline') ? 'update' : 'compare';
}

// Fail closed (exit 1, nothing written) when requested baselines are missing.
// Writes to fd 2 synchronously: console.error through a pipe can be truncated
// by the immediate process.exit.
export function failMissingBaselines(missing, { root, suite, initCommand }) {
  if (!missing.length) return;
  const plural = missing.length > 1;
  const files = missing.map(file => (root ? path.relative(root, file) : file));
  const lines = [
    `${suite}: missing baseline${plural ? 's' : ''}: ${files.join(', ')}`,
    `${suite}: a check run never creates its own baseline${plural ? 's' : ''} (that would silently re-pin the gate); initialize ${plural ? 'them' : 'it'} deliberately with:`,
    `  ${initCommand}`,
  ];
  fs.writeSync(2, `${lines.join('\n')}\n`);
  process.exit(1);
}

export function runSuite(suite, { root, url, outDir, extraEnv = {}, timeoutMs = 900000 }) {
  return new Promise(resolve => {
    const logFile = path.join(outDir, `${suite}.log`);
    const log = fs.createWriteStream(logFile);
    const started = Date.now();
    // Header line: a log copied out of qa/ keeps the suite, run, target and
    // code it belongs to. It starts with `#`, so it never counts as a check.
    const head = gitHead(root, { short: true }) || 'unknown';
    log.write(`# suite=${suite} run=${path.relative(root, outDir)} target=${url} head=${head} started=${new Date(started).toISOString()}\n`);
    const child = spawn(process.execPath, [path.join('scripts', `${suite}.mjs`)], {
      cwd: root,
      env: { ...process.env, TEST_URL: url, QA_OUTPUT: path.join(outDir, suite), ...extraEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', chunk => log.write(chunk));
    child.stderr.on('data', chunk => log.write(chunk));
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      log.write(`\n[runner] ${suite} exceeded ${timeoutMs}ms and was killed\n`);
    }, timeoutMs);
    child.on('error', error => {
      clearTimeout(timer);
      log.end(() => resolve({
        suite,
        code: 1,
        durationMs: Date.now() - started,
        logFile,
        pass: 0,
        fail: 0,
        crashed: true,
        error: String(error),
      }));
    });
    child.on('close', code => {
      clearTimeout(timer);
      log.end(() => {
        const text = fs.readFileSync(logFile, 'utf8');
        resolve({
          suite,
          code,
          durationMs: Date.now() - started,
          logFile,
          ...classifySuiteLog(text, code),
          tail: text.split('\n').filter(Boolean).slice(-12).join('\n'),
        });
      });
    });
  });
}

export function startServer(root, port) {
  const child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.resume();
  child.stderr.resume();
  return child;
}

export function printResults(results) {
  let pass = 0;
  let fail = 0;
  let crashed = 0;
  console.log(`\n${'Suite'.padEnd(24)} ${'Result'.padEnd(6)} ${'PASS'.padStart(4)}  ${'FAIL'.padStart(4)}   Time`);
  for (const result of results) {
    pass += result.pass;
    fail += result.fail;
    if (result.crashed) crashed += 1;
    const status = result.crashed ? 'CRASH' : result.code === 0 ? 'ok' : 'FAIL';
    console.log(`${result.suite.padEnd(24)} ${status.padEnd(6)} ${String(result.pass).padStart(4)}  ${String(result.fail).padStart(4)}  ${(result.durationMs / 1000).toFixed(1)}s`);
    if (result.code !== 0) console.log(result.tail);
  }
  const total = results.reduce((sum, result) => sum + result.durationMs, 0);
  console.log(`\n${pass} checks passed, ${fail} failed${crashed ? `, ${crashed} crashed` : ''}, ${results.length} suites in ${(total / 60000).toFixed(1)} min`);
  return fail === 0 && crashed === 0 && results.every(result => result.code === 0);
}
