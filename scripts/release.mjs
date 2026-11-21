// Staged production release.
//
//   freeze candidate hashes -> preflight -> full local verification ->
//   Vercel dry-run manifest check -> staged `--prod --skip-domain` upload ->
//   immutable candidate verification (parity + optional suites) -> promotion ->
//   alias verification (parity + optional suites) -> receipts + history.
//
// Dry run by default. `--execute` performs the upload and promotion.
// `--topic <slug>` names the receipt directory; `--no-suites` skips remote
// browser suites; `--targeted` runs the curated remote subset (which includes
// check-views, the confidence-toggle/density owner) instead of the full
// matrix; `--no-commit` leaves the receipts uncommitted; `--allow-dirty`
// freezes a tree whose tracked files differ from HEAD (refused by default,
// because such a receipt cannot be reproduced from the commit it names).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deriveDeployFiles } from './lib/deploy-files.mjs';
import { repoRoot, stamp, buildTargetedRemote } from './lib/qa.mjs';
import { archiveCandidate, releaseReceipt } from './lib/receipts.mjs';
import { classifyWorktreeStatus } from './lib/worktree.mjs';

const root = repoRoot();
const argv = process.argv.slice(2);
const value = flag => {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
};
const execute = argv.includes('--execute');
const skipSuites = argv.includes('--no-suites');
const targetedSuites = argv.includes('--targeted');
if (skipSuites && targetedSuites) throw new Error('Pass either --no-suites or --targeted, not both');
const suiteMode = skipSuites ? 'skipped' : targetedSuites ? 'targeted' : 'full';
const suiteFlag = suiteMode === 'full' ? '--suites' : suiteMode === 'targeted' ? '--targeted' : null;
// A failed production verification still leaves its evidence file behind; a
// receipt must carry the same targetedRemote block either way.
const remoteBlockFrom = file => {
  try {
    const evidence = JSON.parse(fs.readFileSync(file, 'utf8'));
    return buildTargetedRemote(suiteMode, evidence.suiteSet || [], evidence.suites || []);
  } catch {
    return buildTargetedRemote(suiteMode, [], []);
  }
};
const commitReceipts = !argv.includes('--no-commit');
const topic = (value('--topic') || 'release').replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
const vercelBin = path.join(root, 'node_modules', '.bin', 'vercel');

const run = (label, command, args) => {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status !== 0) throw new Error(`${label} failed (exit ${result.status})\n${result.stdout || ''}${result.stderr || ''}`);
  return result.stdout;
};
const runLive = (label, command, args) => {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${label} failed (exit ${result.status})`);
};
const hashDeploySet = () => Object.fromEntries(deriveDeployFiles(root).map(file => [
  file,
  createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'),
]));

// 1. Freeze the candidate contents before any verification starts.
const workDir = path.join(root, 'qa', `release-${stamp()}`);
fs.mkdirSync(workDir, { recursive: true });
const head = run('git rev-parse', 'git', ['rev-parse', 'HEAD']).trim();
const status = run('git status', 'git', ['status', '--porcelain']).trim();
const worktree = classifyWorktreeStatus(status);
const allowDirty = argv.includes('--allow-dirty');
const dirty = worktree.tracked.length > 0 || worktree.untracked.length > 0;
// A tracked change means the receipt cannot be reproduced from the commit it
// names. Refuse by default; --allow-dirty is the deliberate escape hatch.
if (worktree.tracked.length && !allowDirty) {
  const shown = worktree.tracked.slice(0, 8).join(', ');
  const more = worktree.tracked.length > 8 ? ` (+${worktree.tracked.length - 8} more)` : '';
  throw new Error(`tracked files differ from HEAD: ${shown}${more}\nCommit them, or pass --allow-dirty to freeze an uncommitted tree deliberately.`);
}
const frozen = hashDeploySet();
fs.writeFileSync(path.join(workDir, 'candidate.json'), JSON.stringify({
  createdAt: new Date().toISOString(),
  head,
  dirty,
  allowDirty,
  trackedChanges: worktree.tracked,
  untrackedFiles: worktree.untracked,
  files: frozen,
}, null, 2));
if (worktree.tracked.length) console.warn(`warning: --allow-dirty froze ${worktree.tracked.length} tracked change(s) that are not in ${head.slice(0, 7)}: ${worktree.tracked.slice(0, 5).join(', ')}`);
else if (worktree.untracked.length) console.warn(`note: ${worktree.untracked.length} untracked file(s) in the tree; they are not part of the committed source and only ship if the allowlist includes them.`);
console.log(`candidate frozen: ${Object.keys(frozen).length} files at ${head.slice(0, 7)}${dirty ? '+dirty' : ''}`);

// 2. Local gates.
runLive('preflight', process.execPath, ['scripts/preflight.mjs']);
runLive('local verification', process.execPath, ['scripts/verify.mjs']);

// 3. The uploaded manifest must match the frozen set exactly.
const dry = JSON.parse(run('vercel dry run', vercelBin, ['deploy', '--dry', '--json']));
const dryFiles = new Set(dry.files.map(file => file.path));
const missing = Object.keys(frozen).filter(file => !dryFiles.has(file));
const extra = [...dryFiles].filter(file => !(file in frozen));
if (missing.length || extra.length) throw new Error(`dry-run manifest mismatch\nmissing: ${missing.join(', ')}\nextra: ${extra.join(', ')}`);
const recheck = hashDeploySet();
const changedDuringVerification = Object.keys(recheck).filter(file => recheck[file] !== frozen[file]);
if (changedDuringVerification.length) throw new Error(`runtime files changed after the freeze: ${changedDuringVerification.join(', ')}`);
console.log(`dry-run manifest matches ${dry.fileCount} files (${dry.totalSize} bytes)`);

if (!execute) {
  console.log('dry release complete; pass --execute to upload and promote');
  process.exit(0);
}

// 4. Staged upload: production target without moving the aliases yet.
const uploadJson = JSON.parse(run('vercel upload', vercelBin, ['deploy', '--prod', '--skip-domain', '--yes', '--json']));
// `--json` wraps the result: {status, deployment:{id,url}, message, next}.
const upload = uploadJson.deployment || uploadJson;
const candidateUrl = upload.url.startsWith('http') ? upload.url : `https://${upload.url}`;
const candidateId = upload.id;
console.log(`staged candidate: ${candidateId} at ${candidateUrl}`);

// 4b. Wait for the immutable URL to actually serve this bundle, and warm the
// payload the suites block on. A fresh deployment answers with the previous
// build, or with a routing stub, for several seconds after `vercel deploy`
// returns; and its edge cache starts cold for 3.4MB of points.json, which the
// first-load wait reads as an empty page. Both were seen here: 28 checks timed
// out on `.bar-row` while the same URL passed 39/39 once warmed. The gate
// compares served bytes to the hashes frozen before the upload, so it cannot
// pass on a cached previous build.
const readinessMarkers = ['index.html', 'styles.css', 'app.js', 'data/meta.json', 'data/points.json'].filter(file => frozen[file]);
const readyDeadline = Date.now() + 180000;
let candidateReady = false;
while (Date.now() < readyDeadline) {
  try {
    const served = await Promise.all(readinessMarkers.map(async file => {
      const res = await fetch(`${candidateUrl}/${file}`, { cache: 'no-store' });
      if (!res.ok) return null;
      return createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex');
    }));
    if (served.every((hash, i) => hash === frozen[readinessMarkers[i]])) { candidateReady = true; break; }
  } catch { /* not routing yet */ }
  await new Promise(resolve => setTimeout(resolve, 2000));
}
if (!candidateReady) throw new Error(`candidate ${candidateUrl} never served the frozen bundle (${readinessMarkers.join(', ')}) within 180s`);
console.log(`candidate ready: ${readinessMarkers.join(', ')} match the frozen hashes`);

// Remote suites run back-to-back against a deployment only seconds old, and
// Vercel's managed challenge reads that burst as automated traffic: the browser
// receives a challenge page instead of index.html, so every suite that waits
// for rendered data times out on `.bar-row` while `curl` gets the real file.
// Pacing the hosts is the documented mitigation (verify-production reads this),
// and a release that does not set it fails exactly this way.
process.env.SUITE_DELAY_MS ||= '6000';

// 5. Verify the immutable candidate before promotion; abort on any failure.
// Before the suites, prove a browser can render the deployment: the hash gate
// above proves the bytes, and this proves the origin serves them to a browser
// rather than a managed challenge page (see candidate-preflight.mjs).
runLive('candidate preflight', process.execPath, ['scripts/candidate-preflight.mjs', candidateUrl]);
const receiptDir = path.join(root, 'review', `release-${new Date().toISOString().slice(0, 10)}-${topic}`);
fs.mkdirSync(receiptDir, { recursive: true });
// The frozen manifest is the per-file hash proof behind `files: N`; qa/ is
// gitignored, so archive it with the receipt before any verification runs.
archiveCandidate(workDir, receiptDir);
runLive('candidate verification', process.execPath, [
  'scripts/verify-production.mjs', '--candidate', candidateUrl,
  '--output', path.join(receiptDir, 'candidate'),
  ...(suiteFlag ? [suiteFlag] : []),
]);

// 6. Remember the deployment that production currently serves, then promote.
const previous = JSON.parse(run('vercel inspect', vercelBin, ['inspect', 'https://token-signal.vercel.app', '--json']));
runLive('promotion', vercelBin, ['promote', candidateUrl, '--yes']);
console.log(`promoted ${candidateId} over ${previous.id}`);

try {
  runLive('production verification', process.execPath, [
    'scripts/verify-production.mjs',
    '--base', 'https://token-signal.vercel.app',
    '--extra', 'https://token-signal-fspersonal.vercel.app',
    '--output', path.join(receiptDir, 'production'),
    ...(suiteFlag ? [suiteFlag] : []),
  ]);
} catch (error) {
  console.error('production verification failed after promotion; restoring the previous deployment');
  runLive('rollback', vercelBin, ['rollback', `https://${previous.url}`, '--yes']);
  runLive('rollback verification', process.execPath, [
    'scripts/verify-production.mjs',
    '--base', 'https://token-signal.vercel.app',
    '--output', path.join(receiptDir, 'rollback'),
  ]);
  fs.writeFileSync(path.join(receiptDir, 'release.json'), JSON.stringify(releaseReceipt({
    ok: false,
    releasedAt: new Date().toISOString(),
    candidateId,
    candidateUrl,
    previous,
    rolledBackTo: `https://${previous.url}`,
    candidateManifest: 'candidate.json',
    targetedRemote: remoteBlockFrom(path.join(receiptDir, 'production', 'verification.json')),
    error: error.message,
  }), null, 2));
  throw error;
}

// 7. Receipts: machine-readable rollup, human report and deployment history.
const candidateEvidence = JSON.parse(fs.readFileSync(path.join(receiptDir, 'candidate', 'verification.json'), 'utf8'));
const productionEvidence = JSON.parse(fs.readFileSync(path.join(receiptDir, 'production', 'verification.json'), 'utf8'));
// Remote suites are either skipped, the curated targeted set, or the full
// matrix. The block records the requested set plus the suites that actually
// ran per host: a receipt must never imply coverage from a suite that did not
// run (check-views in particular owns the confidence toggle and density paths).
const targetedRemote = buildTargetedRemote(suiteMode, productionEvidence.suiteSet || [], productionEvidence.suites || []);
const remoteText = evidence => {
  if (suiteMode === 'skipped') return 'remote suites skipped (--no-suites)';
  const label = suiteMode === 'targeted' ? 'targeted remote suite checks' : 'remote suite checks';
  const set = suiteMode === 'targeted' ? ` (${(evidence.suiteSet || []).join(', ')})` : '';
  const crashed = evidence.totals.suiteCrashed || 0;
  return `${evidence.totals.suitePass} ${label}${set}, ${evidence.totals.suiteFail} failed${crashed ? `, ${crashed} crashed` : ''}`;
};
const receipt = releaseReceipt({
  ok: true,
  releasedAt: new Date().toISOString(),
  deploymentId: candidateId,
  immutableUrl: candidateUrl,
  aliases: ['https://token-signal.vercel.app', 'https://token-signal-fspersonal.vercel.app'],
  previousDeployment: previous.id,
  head, dirty,
  files: Object.keys(frozen).length,
  candidateManifest: 'candidate.json',
  candidate: candidateEvidence.totals,
  production: productionEvidence.totals,
  targetedRemote,
  // A clean release restores nothing; the field stays in the schema so every
  // receipt answers "what happened on rollback" without a missing key.
  rolledBackTo: null,
});
fs.writeFileSync(path.join(receiptDir, 'release.json'), JSON.stringify(receipt, null, 2));
fs.writeFileSync(path.join(receiptDir, 'release-report.md'), [
  `# Release report — ${topic} (${new Date().toISOString().slice(0, 10)})`,
  '',
  `Published deployment **${candidateId}** at ${candidateUrl}, promoted over \`${previous.id}\`.`,
  '',
  `- Source: \`${head}\`${dirty ? ' with uncommitted changes frozen into the candidate' : ''}.`,
  `- Package: ${Object.keys(frozen).length} files (${dry.totalSize} bytes).`,
  `- Candidate: ${candidateEvidence.totals.fileMatches}/${candidateEvidence.totals.fileChecks} file matches, ${candidateEvidence.totals.exclusionProbes} exclusion probes (${candidateEvidence.totals.exclusionLeaks} leaks); ${remoteText(candidateEvidence)}.`,
  `- Production: ${productionEvidence.totals.fileMatches}/${productionEvidence.totals.fileChecks} file matches, ${productionEvidence.totals.exclusionProbes} exclusion probes (${productionEvidence.totals.exclusionLeaks} leaks); ${remoteText(productionEvidence)}.`,
  '',
  `Evidence: \`candidate.json\` (frozen file hashes), \`candidate/verification.json\`, \`production/verification.json\`. Rollback command: \`vercel rollback ${previous.id} --yes\`.`,
  '',
].join('\n'));

const historyEntry = [
  `## Current production release - ${topic} (${new Date().toISOString().slice(0, 10)})`,
  '',
  `Deployment \`${candidateId}\`, immutable URL ${candidateUrl}, promoted over \`${previous.id}\`. Source \`${head.slice(0, 7)}\`${dirty ? ' (working tree frozen into the candidate)' : ''}; ${Object.keys(frozen).length} frozen files, ${dry.totalSize} bytes. Candidate proof ${candidateEvidence.totals.fileMatches}/${candidateEvidence.totals.fileChecks} file matches; ${remoteText(candidateEvidence)}. Production proof ${productionEvidence.totals.fileMatches}/${productionEvidence.totals.fileChecks} file matches across both aliases, with ${productionEvidence.totals.exclusionLeaks} exclusion leaks; ${remoteText(productionEvidence)}. See [the release report](review/${path.basename(receiptDir)}/release-report.md) and [the receipt](review/${path.basename(receiptDir)}/release.json).`,
  '',
  '',
].join('\n');
const deploymentPath = path.join(root, 'DEPLOYMENT.md');
const deploymentText = fs.readFileSync(deploymentPath, 'utf8');
const firstSection = deploymentText.indexOf('\n## ');
const prefix = firstSection >= 0 ? deploymentText.slice(0, firstSection + 1) : deploymentText + '\n';
let rest = firstSection >= 0 ? deploymentText.slice(firstSection + 1) : '';
// Demote the previous current-release heading so only one section claims to be current.
if (rest.startsWith('## Current production release')) rest = rest.replace('## Current production release', '## Previous production release');
fs.writeFileSync(deploymentPath, prefix + historyEntry + rest);

if (commitReceipts) {
  run('git add', 'git', ['add', path.relative(root, receiptDir), 'DEPLOYMENT.md']);
  run('git commit', 'git', ['commit', '-m', `Record production release: ${topic} (${candidateId})`]);
}
console.log(`release complete: ${candidateId} -> ${candidateUrl}${commitReceipts ? ' (receipts committed)' : ''}`);
