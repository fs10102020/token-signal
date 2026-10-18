// Production parity and runtime verification. Compares every deployable file's
// SHA-256 with the local working tree, checks root/index equality, exclusion
// probes, security headers and compression, and can run the browser suites.
// Never uploads. Run with `npm run verify:production -- [options]`.
//
//   --base <url>       primary host (default https://token-signal.vercel.app)
//   --extra <url>      additional host (repeatable)
//   --candidate <url>  immutable deployment URL to verify as well
//   --suites           run the full browser-suite matrix against the hosts
//   --targeted         run the curated targeted remote set instead (includes
//                      check-views, the confidence-toggle/density owner)
//   --output <dir>     evidence directory (default qa/production-<stamp>)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { deriveDeployFiles, listRepoFiles, publicFiles } from './lib/deploy-files.mjs';
import { bootstrapHash, expectedHeaders, headerFailures } from './lib/headers.mjs';
import { REMOTE_SUITES, TARGETED_REMOTE_SUITES, acquireLock, buildTargetedRemote, printResults, repoRoot, runSuite, stamp } from './lib/qa.mjs';

const root = repoRoot();
const argv = process.argv.slice(2);
const value = flag => {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
};
const repeatable = flag => argv.flatMap((arg, index) => (arg === flag && argv[index + 1] ? [argv[index + 1]] : []));
const baseFlag = value('--base');
const candidate = value('--candidate')?.replace(/\/+$/, '');
// A candidate-only run must not compare the old production base with the new
// working tree, so the default base is skipped unless it is asked for.
const base = (baseFlag || (candidate ? null : 'https://token-signal.vercel.app'))?.replace(/\/+$/, '') || null;
const extraHosts = repeatable('--extra').map(host => host.replace(/\/+$/, ''));
const fullSuites = argv.includes('--suites');
const targetedSuites = argv.includes('--targeted');
if (fullSuites && targetedSuites) throw new Error('Pass either --suites or --targeted, not both');
const suiteMode = targetedSuites ? 'targeted' : fullSuites ? 'full' : null;
const suiteSet = targetedSuites ? TARGETED_REMOTE_SUITES : fullSuites ? REMOTE_SUITES : [];
const runSuites = suiteMode !== null;
const outDir = path.resolve(root, value('--output') || path.join('qa', `production-${stamp()}`));

fs.mkdirSync(outDir, { recursive: true });
const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');
const deploySet = deriveDeployFiles(root);
const publicSet = publicFiles(deploySet);
const localHash = file => sha256(fs.readFileSync(path.join(root, file)));
const failures = [];
const evidence = { checkedAt: new Date().toISOString(), base, extraHosts, candidate: candidate || null, suiteMode, suiteSet, files: {}, exclusions: {}, headers: {}, compression: {}, suites: [] };

// The expected set derives from the local index.html bootstrap hash, so an
// edited bootstrap without a matching vercel.json update fails here instead of
// deploying a stale-hash policy.
let headerContract = null;
try {
  headerContract = expectedHeaders(bootstrapHash(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
} catch (error) {
  failures.push(`security headers: ${error.message}`);
}

async function fetchBytes(url) {
  const response = await fetch(url, { redirect: 'follow' });
  return { status: response.status, headers: response.headers, buffer: Buffer.from(await response.arrayBuffer()) };
}

async function checkIntegrity(host, label) {
  const response = await fetch(`${host}/data/integrity.json`, { redirect: 'follow' });
  if (response.status !== 200) {
    failures.push(`${label}: data/integrity.json is missing (${response.status})`);
    return;
  }
  const manifest = await response.json();
  let checked = 0;
  for (const [file, expected] of Object.entries(manifest.files || {})) {
    const { status, buffer } = await fetchBytes(`${host}/${file}`);
    if (status !== 200 || sha256(buffer) !== expected) failures.push(`${label}: integrity mismatch for ${file}`);
    else checked += 1;
  }
  evidence.integrity = evidence.integrity || {};
  evidence.integrity[label] = { files: Object.keys(manifest.files || {}).length, checked, generatedAt: manifest.generatedAt || null };
}

async function checkHost(host, label) {
  evidence.files[label] = { host, ok: 0, mismatched: [], missing: [] };
  let matched = 0;
  // Vercel keeps its own config/manifest files out of the public response, so
  // byte parity is proven for the public set (the dry-run manifest covers the rest).
  for (const file of publicSet) {
    try {
      const { status, buffer } = await fetchBytes(`${host}/${file}`);
      if (status !== 200) {
        evidence.files[label].missing.push({ file, status });
        failures.push(`${label}: ${file} returned ${status}`);
      } else if (sha256(buffer) !== localHash(file)) {
        evidence.files[label].mismatched.push(file);
        failures.push(`${label}: ${file} bytes differ from the working tree`);
      } else {
        matched += 1;
      }
    } catch (error) {
      evidence.files[label].missing.push({ file, error: String(error) });
      failures.push(`${label}: ${file} fetch failed (${error})`);
    }
  }
  evidence.files[label].ok = matched;
  await checkIntegrity(host, label);
  // Root must serve exactly the local index.html.
  try {
    const { status, buffer } = await fetchBytes(`${host}/`);
    const local = fs.readFileSync(path.join(root, 'index.html'));
    if (status !== 200 || sha256(buffer) !== sha256(local)) failures.push(`${label}: root response is not the local index.html`);
    evidence.files[label].root = status === 200 && sha256(buffer) === sha256(local);
  } catch (error) {
    failures.push(`${label}: root fetch failed (${error})`);
  }
}

async function checkExclusions(host) {
  const probes = listRepoFiles(root).filter(file => !deploySet.includes(file)).slice(0, 120);
  evidence.exclusions[host] = { probes: probes.length, leaked: [], failed: [] };
  const results = await Promise.all(probes.map(async file => {
    try {
      const response = await fetch(`${host}/${file}`, { redirect: 'follow' });
      await response.arrayBuffer();
      return { file, status: response.status };
    } catch (error) {
      return { file, error: String(error) };
    }
  }));
  for (const result of results) {
    if (result.error) evidence.exclusions[host].failed.push(result);
    else if (result.status !== 404) evidence.exclusions[host].leaked.push(result);
  }
  if (evidence.exclusions[host].leaked.length) failures.push(`${host}: internal files are public: ${JSON.stringify(evidence.exclusions[host].leaked)}`);
}

async function checkHeadersAndCompression(host) {
  const rootResponse = await fetch(`${host}/`, { redirect: 'follow' });
  await rootResponse.arrayBuffer();
  const headers = rootResponse.headers;
  evidence.headers[host] = {
    cspReportOnly: headers.get('content-security-policy-report-only'),
    csp: headers.get('content-security-policy'),
    nosniff: headers.get('x-content-type-options'),
    referrer: headers.get('referrer-policy'),
    hsts: headers.get('strict-transport-security'),
    xFrameOptions: headers.get('x-frame-options'),
    permissionsPolicy: headers.get('permissions-policy'),
  };
  if (headerContract) {
    for (const failure of headerFailures(headers, headerContract)) failures.push(`${host}: ${failure}`);
  }

  for (const file of ['styles.css', 'app.js', 'data/points.json']) {
    const response = await fetch(`${host}/${file}`, { headers: { 'accept-encoding': 'br, gzip' }, redirect: 'follow' });
    const body = Buffer.from(await response.arrayBuffer());
    const cacheControl = response.headers.get('cache-control') || '';
    const record = { status: response.status, encoding: response.headers.get('content-encoding'), contentLength: response.headers.get('content-length'), decodedBytes: body.length, cacheControl };
    evidence.compression[`${host}/${file}`] = record;
    if (response.status !== 200) failures.push(`${host}/${file}: ${response.status}`);
    if (!record.encoding) failures.push(`${host}/${file}: no content-encoding under br/gzip negotiation`);
    // Every public URL is unversioned: revalidation is expected, immutable caching is not.
    if (!/must-revalidate|no-cache|max-age=0/.test(cacheControl)) failures.push(`${host}/${file}: cache-control does not revalidate (${cacheControl || 'missing'})`);
    if (/immutable/.test(cacheControl)) failures.push(`${host}/${file}: immutable caching on an unversioned URL`);
  }
}

// 1. Hosts: base, optional extras and the immutable candidate.
const hostsToCheck = [...(base ? [base] : []), ...extraHosts, ...(candidate ? [candidate] : [])];
if (!hostsToCheck.length) throw new Error('Nothing to verify: pass --base or --candidate');
if (base) await checkHost(base, 'base');
for (const host of extraHosts) await checkHost(host, `extra:${host}`);
if (candidate) await checkHost(candidate, 'candidate');

// 2. Exclusions, headers and compression on the primary host for this run.
const primary = base || candidate;
await checkExclusions(primary);
await checkHeadersAndCompression(primary);
if (candidate && candidate !== primary) {
  await checkExclusions(candidate);
  await checkHeadersAndCompression(candidate);
}

// 3. Optional runtime suites, serialized under the repo lock.
// SUITE_DELAY_MS paces the remote runs; Vercel's managed challenge can trip on
// bursty automated traffic against deployment URLs.
let suiteResults = [];
if (runSuites) {
  const release = await acquireLock(root, 'production');
  const suiteDelayMs = Math.max(0, Number(process.env.SUITE_DELAY_MS) || 0);
  try {
    const hosts = candidate ? [candidate, ...(base ? [base] : []), ...extraHosts] : [base, ...extraHosts];
    for (const host of [...new Set(hosts)]) {
      for (const suite of suiteSet) {
        const slug = `${host.replace(/[^a-z0-9]+/gi, '-')}-${suite}`;
        const result = await runSuite(suite, { root, url: host, outDir, extraEnv: {} });
        suiteResults.push({ host, ...result, slug });
        if (suiteDelayMs) await new Promise(resolve => setTimeout(resolve, suiteDelayMs));
      }
    }
  } finally {
    release();
  }
  evidence.suites = suiteResults.map(({ suite, host, pass, fail, code, crashed, durationMs }) => ({ suite, host, pass, fail, code, crashed, durationMs }));
}

const summary = {
  ...evidence,
  targetedRemote: buildTargetedRemote(suiteMode, suiteSet, suiteResults),
  totals: {
    deployFiles: deploySet.length,
    publicFiles: publicSet.length,
    fileMatches: Object.values(evidence.files).reduce((sum, host) => sum + host.ok, 0),
    fileChecks: Object.values(evidence.files).reduce((sum, host) => sum + host.ok + host.mismatched.length + host.missing.length, 0),
    exclusionProbes: Object.values(evidence.exclusions).reduce((sum, host) => sum + host.probes, 0),
    exclusionLeaks: Object.values(evidence.exclusions).reduce((sum, host) => sum + host.leaked.length, 0),
    integrityChecked: Object.values(evidence.integrity || {}).reduce((sum, host) => sum + host.checked, 0),
    suitePass: suiteResults.reduce((sum, result) => sum + result.pass, 0),
    suiteFail: suiteResults.reduce((sum, result) => sum + result.fail, 0),
    suiteCrashed: suiteResults.filter(result => result.crashed).length,
  },
  failures,
  ok: failures.length === 0 && suiteResults.every(result => result.code === 0 && !result.crashed),
};
fs.writeFileSync(path.join(outDir, 'verification.json'), JSON.stringify(summary, null, 2));

console.log(`deploy files: ${deploySet.length} (${publicSet.length} public)`);
for (const [label, host] of Object.entries(evidence.files)) console.log(`${label.padEnd(10)} ${host.ok}/${publicSet.length} files match, root=${host.root}`);
console.log(`exclusions: ${summary.totals.exclusionProbes} probes, ${summary.totals.exclusionLeaks} leaks; integrity: ${summary.totals.integrityChecked} files verified`);
if (runSuites) {
  console.log(`suites: ${suiteMode} (${suiteSet.join(', ')})`);
  printResults(suiteResults.map(result => ({ ...result, suite: result.slug })));
}
console.log(`evidence: ${path.join(outDir, 'verification.json')}`);
if (!summary.ok) {
  console.error('\nPRODUCTION VERIFICATION FAILED');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(summary.ok ? '\nPRODUCTION VERIFICATION OK' : '');
