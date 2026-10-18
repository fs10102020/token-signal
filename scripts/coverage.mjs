// Unit-test coverage with a recorded ratchet. `npm run test:coverage` runs the
// suite under Node's built-in coverage and fails when line or branch coverage
// falls below scripts/lib/coverage.mjs. `--advisory` keeps the same
// measurement but only warns on a breach: preflight uses it so a coverage dip
// is visible on every push without blocking unrelated work.
import { spawnSync } from 'node:child_process';
import { coverageArgv, coverageVerdict, parseCoverageSummary } from './lib/coverage.mjs';
import { repoRoot } from './lib/qa.mjs';

const advisory = process.argv.includes('--advisory');
const root = repoRoot();
const run = spawnSync(process.execPath, coverageArgv(), {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
process.stdout.write(run.stdout || '');
process.stderr.write(run.stderr || '');

// A failing unit test is always fatal; coverage never masks a red suite.
if (run.status !== 0) {
  process.exitCode = run.status ?? 1;
} else {
  const verdict = coverageVerdict(
    parseCoverageSummary(`${run.stdout || ''}\n${run.stderr || ''}`),
    { advisory },
  );
  (verdict.stream === 'stderr' ? console.error : console.log)(verdict.message);
  process.exitCode = verdict.code;
}
