import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Canonical upstream owner (the former FeiZhuLulu path redirects here).
export const UPSTREAM_OWNER = 'Fei2411';
// Follow the adopted snapshot instead of a second literal: a pricing adoption
// moves data/meta.json's commit, and a stale default here would rebuild the
// board table from the revision the site no longer pins.
const PINNED = JSON.parse(fs.readFileSync(new URL('../data/meta.json', import.meta.url), 'utf8')).commit;
export const COMMIT = process.env.PRICING_COMMIT || PINNED;
// Row count of derived/benchmark-configurations.json at the pinned revision.
// A different count means the upstream payload was revised; review before regenerating.
export const EXPECTED_ROWS = 525;
export const TIMEOUT_MS = Number(process.env.PRICING_TIMEOUT_MS || 30_000);

export const configurationsUrl = (commit = COMMIT) =>
  `https://raw.githubusercontent.com/${UPSTREAM_OWNER}/real-api-pricing/${commit}/derived/benchmark-configurations.json`;

export async function fetchConfigurations(url, { timeoutMs = TIMEOUT_MS } = {}) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new Error(`Timed out after ${timeoutMs} ms fetching ${url}`);
    }
    throw error;
  }
  if (!response.ok) throw new Error(`${response.status} fetching ${url}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error(`Expected an array of benchmark configurations from ${url}`);
  return rows;
}

export function groupRows(rows) {
  const out = { generatedAt: new Date().toISOString().slice(0, 10), boards: {} };
  for (const r of rows) {
    const b = out.boards[r.board] ??= {};
    (b[r.model] ??= []).push({
      configuration_id: r.configuration_id, variant: r.variant,
      agent_harness: r.agent_harness, reasoning_effort: r.reasoning_effort, service_mode: r.service_mode,
      score: r.score, score_low: r.score_low, score_high: r.score_high,
      estimated: !!r.score_is_estimated, self_reported: !!r.score_is_self_reported,
      mean_cost_usd_per_task: r.mean_cost_usd_per_task, median_cost_usd_per_task: r.median_cost_usd_per_task,
      source: r.source, checked_at: r.checked_at, archive: r.archive,
    });
  }
  const total = Object.values(out.boards).reduce((n, b) => n + Object.values(b).reduce((m, list) => m + list.length, 0), 0);
  if (total !== rows.length) throw new Error(`Grouped ${total} configurations from ${rows.length} rows; refusing to write a lossy table.`);
  return out;
}

export async function main({ commit = COMMIT, expectedRows = EXPECTED_ROWS, timeoutMs = TIMEOUT_MS } = {}) {
  const url = configurationsUrl(commit);
  const rows = await fetchConfigurations(url, { timeoutMs });
  if (rows.length !== expectedRows) {
    throw new Error(`Upstream benchmark configurations at ${commit} have ${rows.length} rows; expected ${expectedRows}. Review the revision before regenerating.`);
  }
  const out = groupRows(rows);
  fs.writeFileSync(new URL('../data/board-configurations.json', import.meta.url), JSON.stringify(out));
  console.log('boards', Object.keys(out.boards).length, 'models', Object.values(out.boards).reduce((n, b) => n + Object.keys(b).length, 0), 'configs', rows.length);
}

const isDirect = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isDirect) await main();
