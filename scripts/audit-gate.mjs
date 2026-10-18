// Dependency audit gate.
//
//   npm run audit          production tree must be clean; dev advisories must
//                          match security/audit-baseline.json
//   npm run audit:update   rewrite the baseline from a live audit (review the
//                          resulting diff; never run this to make a red gate green)
//
// The full audit needs the npm registry, so this gate is a CI step and stays
// out of `preflight`, which must remain usable offline.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { repoRoot } from './lib/qa.mjs';
import {
  BASELINE_SCHEMA_VERSION,
  baselineFromReport,
  compareAudit,
  validateBaseline,
} from './lib/audit.mjs';

const root = repoRoot();
const baselinePath = path.join(root, 'security', 'audit-baseline.json');
const argv = process.argv.slice(2);
const jsonOutput = argv.includes('--json');
const writeBaseline = argv.includes('--write-baseline');

if (argv.includes('--help') || argv.includes('-h')) {
  console.log(`Usage: node scripts/audit-gate.mjs [--json] [--write-baseline]

  (default)         check the production tree and the dev baseline
  --write-baseline  regenerate security/audit-baseline.json from a live audit
  --json            print the verdict as JSON`);
  process.exit(0);
}

const unknown = argv.filter(arg => !['--json', '--write-baseline', '--help', '-h'].includes(arg));
if (unknown.length) {
  console.error(`AUDIT FAILED — unknown argument: ${unknown.join(' ')}`);
  process.exit(2);
}

const runAudit = extraArgs => {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npm, ['audit', '--json', ...extraArgs], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const stdout = result.stdout || '';
  try {
    const report = JSON.parse(stdout);
    if (report?.error) {
      throw new Error(report.error.message || report.error.code || 'npm audit returned an error report');
    }
    if (!report?.vulnerabilities || !report?.metadata?.vulnerabilities) {
      throw new Error('npm audit report is missing vulnerabilities or metadata');
    }
    return report;
  } catch (error) {
    const detail = (result.stderr || stdout || '').trim().split('\n').slice(-8).join('\n');
    throw new Error(`npm audit ${extraArgs.join(' ')} did not return a usable report (exit ${result.status ?? 'signal'}): ${error.message}\n${detail}`);
  }
};

const readBaseline = () => {
  if (!fs.existsSync(baselinePath)) {
    throw new Error(`missing ${path.relative(root, baselinePath)}; create it with npm run audit:update after review`);
  }
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  const problems = validateBaseline(baseline);
  if (problems.length) throw new Error(`invalid security/audit-baseline.json:\n- ${problems.join('\n- ')}`);
  return baseline;
};

const vercelVersion = () => {
  try {
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
    return lock.packages?.['node_modules/vercel']?.version || null;
  } catch {
    return null;
  }
};

const describe = summary => {
  const parts = ['critical', 'high', 'moderate', 'low']
    .map(level => [level, summary.bySeverity[level] || 0])
    .filter(([, count]) => count > 0)
    .map(([level, count]) => `${level} ${count}`);
  return `${summary.advisoryCount} advisories${parts.length ? ` (${parts.join(', ')})` : ''}`;
};

try {
  const productionReport = runAudit(['--omit=dev']);
  const devReport = runAudit([]);

  let baseline;
  if (writeBaseline) {
    const previous = fs.existsSync(baselinePath)
      ? JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
      : { schemaVersion: BASELINE_SCHEMA_VERSION, advisories: [] };
    baseline = baselineFromReport(devReport, previous, {
      reviewedAt: new Date().toISOString().slice(0, 10),
      toolVersion: vercelVersion(),
    });
    const problems = validateBaseline(baseline);
    if (problems.length) throw new Error(`refusing to write an invalid baseline:\n- ${problems.join('\n- ')}`);
    if (compareAudit({ productionReport, devReport, baseline }).production.advisoryCount > 0) {
      throw new Error('refusing to write a baseline while the production tree has advisories');
    }
    fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
    fs.writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
    console.log(`BASELINE WRITTEN — ${path.relative(root, baselinePath)}: ${describe(compareAudit({ productionReport, devReport, baseline }).dev)} for vercel@${vercelVersion() || 'unknown'}`);
  } else {
    baseline = readBaseline();
  }

  const result = compareAudit({ productionReport, devReport, baseline });
  result.baseline = {
    path: path.relative(root, baselinePath),
    reviewedAt: baseline.reviewedAt || null,
    vercelVersion: baseline.toolVersion || null,
  };

  if (jsonOutput) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.ok) {
    console.log(`AUDIT OK — production ${describe(result.production)}; dev ${describe(result.dev)} across ${result.dev.packageCount} packages, all matched by the ${baseline.reviewedAt} baseline (vercel@${baseline.toolVersion || 'unknown'})`);
    if (result.dev.bySeverity.critical) {
      console.warn(`AUDIT WARNING — the baseline still accepts ${result.dev.bySeverity.critical} critical dev advisory(ies); see the notes in ${path.relative(root, baselinePath)}`);
    }
  } else {
    console.error(`AUDIT FAILED — ${result.failures.length} problem(s)`);
    for (const failure of result.failures) console.error(`- ${failure}`);
    console.error(`\nBaseline: ${path.relative(root, baselinePath)} (reviewed ${baseline.reviewedAt || 'unknown'})`);
  }
  process.exitCode = result.ok ? 0 : 1;
} catch (error) {
  console.error(`AUDIT FAILED — ${error.message}`);
  process.exitCode = 2;
}
