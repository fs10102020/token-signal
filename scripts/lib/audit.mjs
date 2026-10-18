// npm audit classification and baseline comparison.
//
// The static site ships no production dependencies, so the production tree must
// stay empty. The Vercel CLI is a devDependency; its transitive advisories are
// accepted only when they match `security/audit-baseline.json`. Keeping the
// comparison pure lets the unit suite cover new-advisory, severity-escalation
// and stale-exception paths without touching the registry.
export const SEVERITY_LEVELS = Object.freeze(['info', 'low', 'moderate', 'high', 'critical']);
export const BASELINE_SCHEMA_VERSION = 1;
export const DEFAULT_REASON = 'dev-only transitive of the pinned Vercel CLI; not shipped and not reachable by the static site';

export function severityRank(severity) {
  const rank = SEVERITY_LEVELS.indexOf(String(severity || '').toLowerCase());
  return rank === -1 ? 0 : rank;
}

function advisoryId(url) {
  const text = String(url || '').replace(/\/+$/, '');
  return text.split('/').pop() || text;
}

export function advisoryKey(advisory) {
  return `${advisory.id}|${advisory.package}`;
}

// `npm audit --json` nests leaf advisories inside each vulnerable package's
// `via` array; string entries are references to another vulnerable package and
// carry no advisory of their own. Deduplicate because one advisory can surface
// through several aggregate packages.
export function collectAdvisories(report) {
  const found = new Map();
  for (const vulnerability of Object.values(report?.vulnerabilities || {})) {
    for (const via of vulnerability?.via || []) {
      if (typeof via === 'string' || !via?.dependency) continue;
      const advisory = {
        id: via.url ? advisoryId(via.url) : `npm-${via.source ?? 'unknown'}`,
        package: via.dependency,
        severity: String(via.severity || 'info').toLowerCase(),
        title: via.title || '',
        url: via.url || '',
      };
      const key = advisoryKey(advisory);
      const previous = found.get(key);
      if (!previous || severityRank(advisory.severity) > severityRank(previous.severity)) {
        found.set(key, advisory);
      }
    }
  }
  return [...found.values()].sort((a, b) =>
    a.package.localeCompare(b.package) || a.id.localeCompare(b.id));
}

function countBySeverity(advisories) {
  const counts = Object.fromEntries(SEVERITY_LEVELS.map(level => [level, 0]));
  for (const advisory of advisories) counts[advisory.severity] = (counts[advisory.severity] || 0) + 1;
  return counts;
}

export function validateBaseline(baseline) {
  const problems = [];
  if (!baseline || typeof baseline !== 'object') return ['baseline is not an object'];
  if (baseline.schemaVersion !== BASELINE_SCHEMA_VERSION) {
    problems.push(`schemaVersion must be ${BASELINE_SCHEMA_VERSION}`);
  }
  if (!Array.isArray(baseline.advisories)) return [...problems, 'advisories must be an array'];
  const seen = new Set();
  for (const [index, advisory] of baseline.advisories.entries()) {
    for (const field of ['id', 'package', 'severity', 'reason']) {
      if (typeof advisory?.[field] !== 'string' || !advisory[field].trim()) {
        problems.push(`advisories[${index}].${field} must be a non-empty string`);
      }
    }
    if (advisory?.severity && severityRank(advisory.severity) === 0 && advisory.severity !== 'info') {
      problems.push(`advisories[${index}].severity is not a known level: ${advisory.severity}`);
    }
    if (!advisory?.id || !advisory?.package) continue;
    const key = advisoryKey(advisory);
    if (seen.has(key)) problems.push(`duplicate baseline entry: ${key}`);
    seen.add(key);
  }
  return problems;
}

// Rebuild the baseline from a live report. Reasons for entries that persist are
// preserved so an update does not silently erase the review rationale.
export function baselineFromReport(report, previous = { advisories: [] }, { reviewedAt, toolVersion } = {}) {
  const reasons = new Map((previous.advisories || []).map(advisory => [advisoryKey(advisory), advisory.reason]));
  const advisories = collectAdvisories(report).map(advisory => ({
    ...advisory,
    reason: reasons.get(advisoryKey(advisory)) || DEFAULT_REASON,
  }));
  return {
    schemaVersion: BASELINE_SCHEMA_VERSION,
    reviewedAt: reviewedAt || new Date().toISOString().slice(0, 10),
    tool: 'vercel',
    toolVersion: toolVersion || null,
    ...(previous.notes ? { notes: previous.notes } : {}),
    advisories: advisories.sort((a, b) =>
      a.package.localeCompare(b.package) || a.id.localeCompare(b.id)),
  };
}

export function compareAudit({ productionReport, devReport, baseline }) {
  const failures = [];
  const production = collectAdvisories(productionReport);
  const dev = collectAdvisories(devReport);
  const baselineAdvisories = baseline?.advisories || [];
  const reviewed = new Map(baselineAdvisories.map(advisory => [advisoryKey(advisory), advisory]));

  for (const advisory of production) {
    failures.push(
      `production ${advisory.severity}: ${advisory.package} ${advisory.id} — the production tree must have zero advisories`,
    );
  }
  for (const advisory of dev) {
    const exception = reviewed.get(advisoryKey(advisory));
    if (!exception) {
      failures.push(
        `unreviewed dev advisory: ${advisory.severity} ${advisory.package} ${advisory.id} — review it, then add it to security/audit-baseline.json`,
      );
    } else if (severityRank(advisory.severity) > severityRank(exception.severity)) {
      failures.push(
        `dev severity increased: ${advisory.package} ${advisory.id} ${exception.severity} -> ${advisory.severity} — re-review the baseline entry`,
      );
    }
  }
  const current = new Set(dev.map(advisoryKey));
  for (const exception of baselineAdvisories) {
    if (!current.has(advisoryKey(exception))) {
      failures.push(
        `stale baseline entry: ${exception.severity} ${exception.package} ${exception.id} — no longer reported; run npm run audit:update after review`,
      );
    }
  }

  return {
    ok: failures.length === 0,
    failures,
    production: { advisoryCount: production.length, bySeverity: countBySeverity(production) },
    dev: {
      advisoryCount: dev.length,
      packageCount: Object.keys(devReport?.vulnerabilities || {}).length,
      bySeverity: countBySeverity(dev),
    },
    accepted: dev.filter(advisory => reviewed.has(advisoryKey(advisory))).length,
  };
}
