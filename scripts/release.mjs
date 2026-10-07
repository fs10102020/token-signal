// Staged production release.
//
//   freeze candidate hashes -> preflight -> full local verification ->
//   Vercel dry-run manifest check -> staged `--prod --skip-domain` upload ->
//   immutable candidate verification (parity + optional suites) -> promotion ->
//   alias verification (parity + optional suites) -> receipts + history.
//
// Dry run by default. `--execute` performs the upload and promotion.
// `--topic <slug>` names the receipt directory; `--no-suites` skips remote
// browser suites; `--no-commit` leaves the receipts uncommitted.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deriveDeployFiles } from './lib/deploy-files.mjs';
import { repoRoot, stamp } from './lib/qa.mjs';

const root = repoRoot();
const argv = process.argv.slice(2);
const value = flag => {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
};
const execute = argv.includes('--execute');
const runRemoteSuites = !argv.includes('--no-suites');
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
const dirty = run('git status', 'git', ['status', '--porcelain']).trim().length > 0;
const frozen = hashDeploySet();
fs.writeFileSync(path.join(workDir, 'candidate.json'), JSON.stringify({ createdAt: new Date().toISOString(), head, dirty, files: frozen }, null, 2));
if (dirty) console.warn('warning: the working tree has uncommitted changes; the candidate is the working tree as frozen now.');
console.log(`candidate frozen: ${Object.keys(frozen).length} files at ${head.slice(0, 7)}${dirty ? '+dirty' : ''}`);

// 2. Local gates.
runLive('preflight', process.execPath, ['scripts/preflight.mjs']);
runLive('local verification', process.execPath, ['scripts/verify.mjs']);

// 3. The uploaded manifest must match the frozen set exactly.
const dry = JSON.parse(run('vercel dry run', vercelBin, ['deploy', '--dry', '--format=json']));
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
const uploadJson = JSON.parse(run('vercel upload', vercelBin, ['deploy', '--prod', '--skip-domain', '--yes', '--format=json']));
// `--format=json` wraps the result: {status, deployment:{id,url}, message, next}.
const upload = uploadJson.deployment || uploadJson;
const candidateUrl = upload.url.startsWith('http') ? upload.url : `https://${upload.url}`;
const candidateId = upload.id;
console.log(`staged candidate: ${candidateId} at ${candidateUrl}`);

// 5. Verify the immutable candidate before promotion; abort on any failure.
const receiptDir = path.join(root, 'review', `release-${new Date().toISOString().slice(0, 10)}-${topic}`);
fs.mkdirSync(receiptDir, { recursive: true });
runLive('candidate verification', process.execPath, [
  'scripts/verify-production.mjs', '--candidate', candidateUrl,
  '--output', path.join(receiptDir, 'candidate'),
  ...(runRemoteSuites ? ['--suites'] : []),
]);

// 6. Remember the deployment that production currently serves, then promote.
const previous = JSON.parse(run('vercel inspect', vercelBin, ['inspect', 'https://token-signal.vercel.app', '--format=json']));
runLive('promotion', vercelBin, ['promote', candidateUrl, '--yes']);
console.log(`promoted ${candidateId} over ${previous.id}`);

try {
  runLive('production verification', process.execPath, [
    'scripts/verify-production.mjs',
    '--base', 'https://token-signal.vercel.app',
    '--extra', 'https://token-signal-fspersonal.vercel.app',
    '--output', path.join(receiptDir, 'production'),
    ...(runRemoteSuites ? ['--suites'] : []),
  ]);
} catch (error) {
  console.error('production verification failed after promotion; restoring the previous deployment');
  runLive('rollback', vercelBin, ['rollback', `https://${previous.url}`, '--yes']);
  runLive('rollback verification', process.execPath, [
    'scripts/verify-production.mjs',
    '--base', 'https://token-signal.vercel.app',
    '--output', path.join(receiptDir, 'rollback'),
  ]);
  fs.writeFileSync(path.join(receiptDir, 'release.json'), JSON.stringify({ ok: false, candidateId, candidateUrl, previous, rolledBackTo: `https://${previous.url}`, error: error.message }, null, 2));
  throw error;
}

// 7. Receipts: machine-readable rollup, human report and deployment history.
const candidateEvidence = JSON.parse(fs.readFileSync(path.join(receiptDir, 'candidate', 'verification.json'), 'utf8'));
const productionEvidence = JSON.parse(fs.readFileSync(path.join(receiptDir, 'production', 'verification.json'), 'utf8'));
const receipt = {
  ok: true,
  releasedAt: new Date().toISOString(),
  deploymentId: candidateId,
  immutableUrl: candidateUrl,
  aliases: ['https://token-signal.vercel.app', 'https://token-signal-fspersonal.vercel.app'],
  previousDeployment: previous.id,
  head, dirty,
  files: Object.keys(frozen).length,
  candidate: candidateEvidence.totals,
  production: productionEvidence.totals,
};
fs.writeFileSync(path.join(receiptDir, 'release.json'), JSON.stringify(receipt, null, 2));
fs.writeFileSync(path.join(receiptDir, 'release-report.md'), [
  `# Release report — ${topic} (${new Date().toISOString().slice(0, 10)})`,
  '',
  `Published deployment **${candidateId}** at ${candidateUrl}, promoted over \`${previous.id}\`.`,
  '',
  `- Source: \`${head}\`${dirty ? ' with uncommitted changes frozen into the candidate' : ''}.`,
  `- Package: ${Object.keys(frozen).length} files (${dry.totalSize} bytes).`,
  `- Candidate: ${candidateEvidence.totals.fileMatches}/${candidateEvidence.totals.fileChecks} file matches, ${candidateEvidence.totals.exclusionProbes} exclusion probes (${candidateEvidence.totals.exclusionLeaks} leaks), ${candidateEvidence.totals.suitePass} suite checks.`,
  `- Production: ${productionEvidence.totals.fileMatches}/${productionEvidence.totals.fileChecks} file matches, ${productionEvidence.totals.exclusionProbes} exclusion probes (${productionEvidence.totals.exclusionLeaks} leaks), ${productionEvidence.totals.suitePass} suite checks.`,
  '',
  `Evidence: \`candidate/verification.json\`, \`production/verification.json\`. Rollback command: \`vercel rollback ${previous.id} --yes\`.`,
  '',
].join('\n'));

const historyEntry = [
  `## Current production release - ${topic} (${new Date().toISOString().slice(0, 10)})`,
  '',
  `Deployment \`${candidateId}\`, immutable URL ${candidateUrl}, promoted over \`${previous.id}\`. Source \`${head.slice(0, 7)}\`${dirty ? ' (working tree frozen into the candidate)' : ''}; ${Object.keys(frozen).length} frozen files, ${dry.totalSize} bytes. Candidate proof ${candidateEvidence.totals.fileMatches}/${candidateEvidence.totals.fileChecks} file matches and ${candidateEvidence.totals.suitePass} suite checks; production proof ${productionEvidence.totals.fileMatches}/${productionEvidence.totals.fileChecks} file matches and ${productionEvidence.totals.suitePass} suite checks across both aliases, with ${productionEvidence.totals.exclusionLeaks} exclusion leaks. See [the release report](review/${path.basename(receiptDir)}/release-report.md) and [the receipt](review/${path.basename(receiptDir)}/release.json).`,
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
