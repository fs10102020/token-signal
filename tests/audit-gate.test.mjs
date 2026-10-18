// Dependency audit gate (scripts/lib/audit.mjs): advisory extraction from the
// `npm audit --json` shape, exact baseline matching, and the fail-closed paths
// for new dev advisories, severity escalation and stale exceptions. The live
// registry call lives in scripts/audit-gate.mjs and is exercised by `npm run audit`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BASELINE_SCHEMA_VERSION,
  DEFAULT_REASON,
  baselineFromReport,
  collectAdvisories,
  compareAudit,
  validateBaseline,
} from '../scripts/lib/audit.mjs';

const baselineFile = fileURLToPath(new URL('../security/audit-baseline.json', import.meta.url));

function advisory(pkg, id, severity, title = `${pkg} issue`) {
  return {
    source: 1,
    name: pkg,
    dependency: pkg,
    title,
    url: `https://github.com/advisories/${id}`,
    severity,
    range: '*',
  };
}

function report(vulnerabilities = {}) {
  return { auditReportVersion: 2, vulnerabilities, metadata: {} };
}

function vulnerable(severity, via) {
  return { name: 'aggregate', severity, isDirect: false, via, effects: [], range: '*', nodes: [] };
}

function entry(pkg, id, severity, reason = DEFAULT_REASON) {
  return { id, package: pkg, severity, reason };
}

const clean = report();

test('collectAdvisories follows via objects, ignores package references and deduplicates', () => {
  const devReport = report({
    aggregate: vulnerable('critical', [
      'leaf-package',
      advisory('tar', 'GHSA-aaaa-bbbb-cccc', 'moderate'),
      advisory('tar', 'GHSA-aaaa-bbbb-cccc', 'critical'),
      advisory('undici', 'GHSA-dddd-eeee-ffff', 'high'),
    ]),
    'leaf-package': vulnerable('high', ['aggregate']),
  });
  const advisories = collectAdvisories(devReport);
  assert.equal(advisories.length, 2);
  assert.deepEqual(advisories.map(a => `${a.package}|${a.id}|${a.severity}`), [
    'tar|GHSA-aaaa-bbbb-cccc|critical',
    'undici|GHSA-dddd-eeee-ffff|high',
  ]);
});

test('collectAdvisories keeps an advisory without a GHSA url instead of dropping it', () => {
  const advisories = collectAdvisories(report({
    aggregate: vulnerable('high', [{ source: 12345, dependency: 'tar', title: 'synthetic advisory', severity: 'high' }]),
  }));
  assert.equal(advisories.length, 1);
  assert.equal(advisories[0].id, 'npm-12345');
  assert.equal(advisories[0].package, 'tar');
});

test('baselineFromReport preserves reviewed reasons and sorts entries', () => {
  const previous = { advisories: [entry('undici', 'GHSA-dddd-eeee-ffff', 'high', 'kept reason')] };
  const next = baselineFromReport(
    report({ aggregate: vulnerable('high', [advisory('undici', 'GHSA-dddd-eeee-ffff', 'high'), advisory('tar', 'GHSA-aaaa-bbbb-cccc', 'critical')]) }),
    previous,
    { reviewedAt: '2026-10-18', toolVersion: '59.26.0' },
  );
  assert.equal(next.schemaVersion, BASELINE_SCHEMA_VERSION);
  assert.equal(next.reviewedAt, '2026-10-18');
  assert.equal(next.toolVersion, '59.26.0');
  assert.deepEqual(next.advisories.map(a => a.package), ['tar', 'undici']);
  assert.equal(next.advisories[1].reason, 'kept reason');
  assert.equal(next.advisories[0].reason, DEFAULT_REASON);
  assert.deepEqual(validateBaseline(next), []);
});

test('validateBaseline rejects an unknown schema, duplicate keys, missing fields and unknown severity', () => {
  assert.match(validateBaseline({ schemaVersion: 2, advisories: [] })[0], /schemaVersion/);
  assert.match(validateBaseline({ schemaVersion: 1, advisories: [entry('tar', 'GHSA-aaaa-bbbb-cccc', 'critical'), entry('tar', 'GHSA-aaaa-bbbb-cccc', 'critical')] }).join('\n'), /duplicate/);
  assert.match(validateBaseline({ schemaVersion: 1, advisories: [{ id: 'x', package: 'tar', severity: 'high' }] }).join('\n'), /reason/);
  assert.match(validateBaseline({ schemaVersion: 1, advisories: [entry('tar', 'x', 'severe')] }).join('\n'), /severity/);
});

test('compareAudit passes only when production is empty and every dev advisory is baselined', () => {
  const dev = report({ aggregate: vulnerable('high', [advisory('undici', 'GHSA-dddd-eeee-ffff', 'high')]) });
  const result = compareAudit({
    productionReport: clean,
    devReport: dev,
    baseline: { advisories: [entry('undici', 'GHSA-dddd-eeee-ffff', 'high')] },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.failures, []);
  assert.equal(result.production.advisoryCount, 0);
  assert.equal(result.dev.advisoryCount, 1);
  assert.equal(result.dev.packageCount, 1);
  assert.equal(result.accepted, 1);
});

test('compareAudit fails on a production advisory even when the same advisory is baselined for dev', () => {
  const item = advisory('tar', 'GHSA-aaaa-bbbb-cccc', 'critical');
  const result = compareAudit({
    productionReport: report({ tar: vulnerable('critical', [item]) }),
    devReport: clean,
    baseline: { advisories: [entry('tar', 'GHSA-aaaa-bbbb-cccc', 'critical')] },
  });
  assert.equal(result.ok, false);
  assert.match(result.failures.join('\n'), /production critical: tar GHSA-aaaa-bbbb-cccc/);
});

test('compareAudit fails on a new dev advisory and names the baseline path in the remedy', () => {
  const dev = report({ aggregate: vulnerable('high', [advisory('undici', 'GHSA-dddd-eeee-ffff', 'high')]) });
  const result = compareAudit({ productionReport: clean, devReport: dev, baseline: { advisories: [] } });
  assert.equal(result.ok, false);
  assert.match(result.failures.join('\n'), /unreviewed dev advisory: high undici GHSA-dddd-eeee-ffff/);
  assert.match(result.failures.join('\n'), /security\/audit-baseline\.json/);
});

test('compareAudit fails when a baselined advisory escalates in severity', () => {
  const dev = report({ aggregate: vulnerable('critical', [advisory('tar', 'GHSA-aaaa-bbbb-cccc', 'critical')]) });
  const result = compareAudit({
    productionReport: clean,
    devReport: dev,
    baseline: { advisories: [entry('tar', 'GHSA-aaaa-bbbb-cccc', 'high')] },
  });
  assert.equal(result.ok, false);
  assert.match(result.failures.join('\n'), /severity increased: tar GHSA-aaaa-bbbb-cccc high -> critical/);
});

test('compareAudit fails on a stale baseline entry so exceptions cannot outlive their advisory', () => {
  const result = compareAudit({
    productionReport: clean,
    devReport: clean,
    baseline: { advisories: [entry('tar', 'GHSA-aaaa-bbbb-cccc', 'critical')] },
  });
  assert.equal(result.ok, false);
  assert.match(result.failures.join('\n'), /stale baseline entry: critical tar GHSA-aaaa-bbbb-cccc/);
});

test('the checked-in baseline is valid, sorted and unique', () => {
  const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
  assert.deepEqual(validateBaseline(baseline), []);
  const keys = baseline.advisories.map(a => `${a.package}|${a.id}`);
  assert.deepEqual(keys, [...keys].sort((a, b) => a.localeCompare(b)));
  assert.equal(new Set(keys).size, keys.length);
  assert.match(baseline.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
});
