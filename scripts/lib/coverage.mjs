// Coverage ratchet: the recorded floors are deliberately explicit so a drop
// is a reviewed change, not a number that quietly follows whatever the last
// run happened to measure. Scope is the shipped runtime modules that the unit
// suite imports (`*.js` at the repository root); pipeline scripts and the CLI
// have their own tests and would otherwise dilute the runtime signal.
export const COVERAGE_FLOORS = Object.freeze({ lines: 99.46, branches: 85.90 });

export const COVERAGE_INCLUDE = '*.js';

export function coverageArgv(testPath = 'tests/') {
  return [
    '--test',
    '--experimental-test-coverage',
    `--test-coverage-include=${COVERAGE_INCLUDE}`,
    testPath,
  ];
}

// Node prints one `all files | line % | branch % | funcs %` row. Accept both
// the reporter's `ℹ ` prefix (stdout) and a bare row (copied reports/tests).
export function parseCoverageSummary(text) {
  const match = String(text).match(/all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|/);
  if (!match) return null;
  return { lines: Number(match[1]), branches: Number(match[2]) };
}

export function evaluateCoverage(summary, floors = COVERAGE_FLOORS) {
  const shortfalls = [];
  if (summary.lines < floors.lines) shortfalls.push(`line coverage ${summary.lines.toFixed(2)}% is below ${floors.lines.toFixed(2)}%`);
  if (summary.branches < floors.branches) shortfalls.push(`branch coverage ${summary.branches.toFixed(2)}% is below ${floors.branches.toFixed(2)}%`);
  return { ok: shortfalls.length === 0, shortfalls };
}

// The CLI decision, kept here so the advisory/strict split is unit-tested
// without running the suite: a breach is a warning under preflight's
// --advisory and a hard failure under `npm run test:coverage`.
export function coverageVerdict(summary, { advisory = false, floors = COVERAGE_FLOORS } = {}) {
  if (!summary) {
    return { code: 1, stream: 'stderr', message: 'COVERAGE FAILED — the coverage report has no "all files" row' };
  }
  const floorText = `${floors.lines.toFixed(2)}% lines / ${floors.branches.toFixed(2)}% branches`;
  const measured = `${summary.lines.toFixed(2)}% lines / ${summary.branches.toFixed(2)}% branches`;
  const verdict = evaluateCoverage(summary, floors);
  if (verdict.ok) {
    return { code: 0, stream: 'stdout', message: `COVERAGE OK — ${measured} (floors ${floorText})` };
  }
  const detail = verdict.shortfalls.join('; ');
  if (advisory) return { code: 0, stream: 'stdout', message: `COVERAGE ADVISORY — ${detail} (floors ${floorText})` };
  return { code: 1, stream: 'stderr', message: `COVERAGE FAILED — ${detail} (floors ${floorText})` };
}
