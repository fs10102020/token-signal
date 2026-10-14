import fs from 'node:fs';
const COMMIT = process.env.PRICING_COMMIT || '5262576201a2d5b02c3cec79845ed85aecf97401';
// Row count of derived/benchmark-configurations.json at the pinned revision.
// A different count means the upstream payload was revised; review before regenerating.
const EXPECTED_ROWS = 525;
const url = `https://raw.githubusercontent.com/Fei2411/real-api-pricing/${COMMIT}/derived/benchmark-configurations.json`;
const response = await fetch(url);
if (!response.ok) throw new Error(`${response.status} fetching ${url}`);
const rows = await response.json();
if (rows.length !== EXPECTED_ROWS) throw new Error(`Upstream benchmark configurations at ${COMMIT} have ${rows.length} rows; expected ${EXPECTED_ROWS}. Review the revision before regenerating.`);
const out = { generatedAt: new Date().toISOString().slice(0,10), boards: {} };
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
fs.writeFileSync(new URL('../data/board-configurations.json', import.meta.url), JSON.stringify(out));
console.log('boards', Object.keys(out.boards).length, 'models', Object.values(out.boards).reduce((n,b)=>n+Object.keys(b).length,0), 'configs', total);
