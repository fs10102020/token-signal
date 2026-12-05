// Contract tests for the offline CLI (cli/token-signal.mjs): every row-set it
// prints must match what model.js computes for the same state, so the CLI can
// never drift from the app's ranking, filtering, formatting or CSV contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize, defaults, selectRows, costOf, expandConfigurations, scoreOf, csvFor, conditionsFor, BENCHMARK_ORDER } from '../model.js';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const cli = path.join(root, 'cli', 'token-signal.mjs');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/points.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8'));
const configs = JSON.parse(fs.readFileSync(path.join(root, 'data/board-configurations.json'), 'utf8'));
const all = normalize(data, meta);
const ASOF = '2026-10-13';
const asOf = () => new Date(ASOF);

const run = (args, options = {}) => spawnSync(process.execPath, [cli, ...args], { cwd: options.cwd || root, encoding: 'utf8' });
const jsonOut = res => { assert.equal(res.status, 0, res.stderr); return JSON.parse(res.stdout); };

test('bare invocation, help and --version are offline-safe and exit 0', () => {
  for (const args of [[], ['help'], ['--help']]) {
    const res = run(args);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /price/);
    assert.match(res.stdout, /allowance/);
    assert.match(res.stdout, /compare/);
    assert.match(res.stdout, /docs\/cli\.md/);
  }
  const version = run(['--version']);
  assert.equal(version.status, 0);
  assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('price matches selectRows, sorts by effective $/MTok and carries model.js grades', () => {
  const res = run(['price', '--format', 'json', '--limit', '25', '--as-of', ASOF]);
  const out = jsonOut(res);
  const s = { ...defaults };
  const sel = selectRows(all, s, asOf());
  assert.equal(out.schemaVersion, 1);
  assert.equal(out.command, 'price');
  assert.equal(out.usagePercent, 100);
  assert.equal(out.total, sel.rows.length);
  assert.deepEqual(out.rows.map(r => r.id), sel.rows.slice(0, 25).map(p => p.id));
  assert.equal(out.dataset.commit, meta.commit);
  assert.equal(out.dataset.pricingDate, meta.pricingDate);
  assert.equal(out.dataset.points, data.points.length);
  const first = sel.rows[0], row = out.rows[0];
  assert.equal(row.monthlyFeeUsd, first.price_usd);
  assert.ok(Math.abs(row.effectivePerMillionUsd - costOf(first, s)) < 1e-15);
  assert.equal(row.grade, sel.grades.get(first.id));
  const costs = out.rows.map(r => r.effectivePerMillionUsd);
  for (let i = 1; i < costs.length; i++) assert.ok(costs[i] >= costs[i - 1] - 1e-12, 'effective cost must not decrease');
});

test('--usage scales the effective token cost and --limit keeps sorted prefixes', () => {
  const full = jsonOut(run(['price', '--format=json', '--limit', '1', '--as-of', ASOF])).rows[0];
  const half = jsonOut(run(['price', '--format', 'json', '--limit', '1', '--usage', '50', '--as-of', ASOF])).rows[0];
  assert.equal(half.id, full.id);
  assert.ok(Math.abs(half.effectivePerMillionUsd - 2 * full.effectivePerMillionUsd) < 1e-12);
  assert.ok(Math.abs(half.usableTokens - full.usableTokens / 2) < 1);
  const allowed = jsonOut(run(['price', '--format', 'json', '--limit', '7', '--as-of', ASOF])).rows;
  assert.equal(allowed.length, 7);
});

test('filters (company, provider, model, fee band) match the same filtered selectRows rows', () => {
  const s = { ...defaults };
  const sel = selectRows(all, s, asOf());
  const company = jsonOut(run(['price', '--format', 'json', '--company', 'Anthropic', '--limit', '3', '--as-of', ASOF]));
  assert.deepEqual(company.rows.map(r => r.id), sel.rows.filter(p => p.company === 'Anthropic').slice(0, 3).map(p => p.id));
  assert.ok(company.rows.every(r => r.company === 'Anthropic'));
  const provider = selectRows(all, { ...s, provider: 'OpenCode' }, asOf());
  const viaCli = jsonOut(run(['price', '--format', 'json', '--provider', 'OpenCode', '--as-of', ASOF]));
  assert.deepEqual(viaCli.rows.map(r => r.id), provider.rows.map(p => p.id));
  assert.ok(viaCli.rows.every(r => r.provider === 'OpenCode'));
  const model = jsonOut(run(['price', '--format', 'json', '--model', 'claude-opus-5.5', '--as-of', ASOF]));
  assert.deepEqual(model.rows.map(r => r.id), sel.rows.filter(p => p.model === 'claude-opus-5.5').map(p => p.id));
  const band = jsonOut(run(['price', '--format', 'json', '--fee-band', '0-30', '--limit', '5', '--as-of', ASOF]));
  assert.deepEqual(band.rows.map(r => r.id), sel.rows.filter(p => p.price_usd <= 30).slice(0, 5).map(p => p.id));
  const band2 = jsonOut(run(['price', '--format', 'json', '--fee-band', '100-300', '--as-of', ASOF]));
  const expected = selectRows(all, s, asOf()).rows.filter(p => p.price_usd > 100 && p.price_usd <= 300);
  assert.deepEqual(band2.rows.map(r => r.id), expected.map(p => p.id));
});

test('--as-of keeps standing unmetered SWE-2 active and expires dated promos', () => {
  const standing = jsonOut(run(['price', '--format', 'json', '--as-of', '2026-12-02'])).rows;
  assert.ok(standing.some(r => r.id === 'devin_pro::swe-2' && r.unmetered === true && r.allowancePeriod === 'unmetered'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-cli-promo-'));
  try {
    const pts = JSON.parse(fs.readFileSync(path.join(root, 'data', 'points.json'), 'utf8'));
    const mt = JSON.parse(fs.readFileSync(path.join(root, 'data', 'meta.json'), 'utf8'));
    const swe = pts.points.find(p => p.id === 'devin_pro::swe-2');
    swe.promo_until = '2026-10-31';
    mt.offerTerms['devin_pro::swe-2'] = { ...mt.offerTerms['devin_pro::swe-2'], classification: 'promotion', endsOn: '2026-10-31' };
    fs.writeFileSync(path.join(tmp, 'points.json'), JSON.stringify(pts));
    fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify(mt));
    const active = jsonOut(run(['price', '--data', tmp, '--format', 'json', '--as-of', '2026-10-31'])).rows;
    assert.ok(active.some(r => r.id === 'devin_pro::swe-2' && r.unmetered === true && r.allowancePeriod === 'unmetered promotion'));
    const expired = jsonOut(run(['price', '--data', tmp, '--format', 'json', '--as-of', '2026-11-01'])).rows;
    assert.ok(!expired.some(r => r.id === 'devin_pro::swe-2'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('allowance ranks subscriptions with a finite allowance, largest usable tokens first', () => {
  const out = jsonOut(run(['allowance', '--format', 'json', '--limit', '10', '--as-of', ASOF]));
  const sel = selectRows(all, { ...defaults, sort: 'allowance' }, asOf());
  const expected = sel.rows.filter(p => p.allowance != null && !p.unmetered);
  assert.equal(out.command, 'allowance');
  assert.equal(out.total, expected.length);
  assert.deepEqual(out.rows.map(r => r.id), expected.slice(0, 10).map(p => p.id));
  const tokensOut = out.rows.map(r => r.usableTokens);
  for (let i = 1; i < tokensOut.length; i++) assert.ok(tokensOut[i] <= tokensOut[i - 1], 'allowance must not increase');
  assert.ok(out.rows.every(r => r.allowancePeriod !== 'unmetered' && r.allowancePeriod !== 'unmetered promotion'));
});

test('query supports --sort, --frontier, --scored and appends metered APIs with --api', () => {
  const sorted = jsonOut(run(['query', '--format', 'json', '--sort', 'monthly', '--limit', '4', '--as-of', ASOF]));
  const monthly = selectRows(all, { ...defaults, sort: 'monthly' }, asOf());
  assert.deepEqual(sorted.rows.map(r => r.id), monthly.rows.slice(0, 4).map(p => p.id));
  const frontier = jsonOut(run(['query', '--format', 'json', '--frontier', '--as-of', ASOF]));
  const frontierSel = selectRows(all, { ...defaults, frontier: true }, asOf());
  assert.deepEqual(frontier.rows.map(r => r.id), frontierSel.rows.map(p => p.id));
  const scored = jsonOut(run(['price', '--format', 'json', '--scored', '--as-of', ASOF]));
  assert.equal(scored.total, selectRows(all, { ...defaults, unscored: false }, asOf()).rows.length);
  const api = jsonOut(run(['price', '--format', 'json', '--api', '--as-of', ASOF]));
  const metered = api.rows.filter(r => r.billing === 'metered');
  assert.equal(metered.length, all.filter(p => p.billing === 'metered').length);
  assert.ok(api.rows.slice(0, api.rows.length - metered.length).every(r => r.billing === 'subscription'));
  const apiCosts = metered.map(r => r.effectivePerMillionUsd);
  for (let i = 1; i < apiCosts.length; i++) assert.ok(apiCosts[i] >= apiCosts[i - 1] - 1e-12, 'metered list prices must not decrease');
});

test('--configuration all expands board configurations exactly like expandConfigurations', () => {
  const out = jsonOut(run(['query', '--board', 'board-deepswe-1-1', '--configuration', 'all', '--format', 'json', '--limit', '40', '--as-of', ASOF]));
  const s = { ...defaults, benchmark: 'board-deepswe-1-1', configuration: 'all' };
  const sel = selectRows(all, s, asOf());
  const expanded = expandConfigurations(sel.rows, configs, s.benchmark);
  assert.ok(expanded.length > sel.rows.length, 'fixture must expand');
  assert.equal(out.total, expanded.length);
  assert.deepEqual(out.rows.map(r => r.id), expanded.slice(0, 40).map(p => p.id));
  assert.equal(out.benchmark.id, 'board-deepswe-1-1');
});

test('show prints one point with model.js conditions; unknown ids exit 1', () => {
  const p = all.find(q => q.id === 'devin_pro::swe-2');
  const out = jsonOut(run(['show', 'devin_pro::swe-2', '--format', 'json', '--as-of', ASOF]));
  assert.equal(out.command, 'show');
  assert.equal(out.point.id, 'devin_pro::swe-2');
  assert.equal(out.point.unmetered, true);
  assert.equal(out.point.monthlyFeeUsd, 20);
  assert.equal(out.point.effectivePerMillionUsd, null);
  assert.equal(out.point.usableTokens, null);
  assert.equal(out.point.allowanceTokens, null);
  assert.equal(out.point.allowancePeriod, 'unmetered');
  assert.deepEqual(out.point.conditions, conditionsFor(p, asOf()).map(c => c.label));
  assert.equal(out.dataset.commit, meta.commit);
  const table = run(['show', 'devin_pro::swe-2', '--as-of', ASOF]);
  assert.equal(table.status, 0, table.stderr);
  assert.match(table.stdout, /Unmetered/);
  const missing = run(['show', 'missing_plan::missing-model']);
  assert.equal(missing.status, 1);
  assert.ok(missing.stderr.trim().length > 0);
});

test('compare matches model.js rows in argument order and round-trips CSV through csvFor', () => {
  const ids = ['claude_max_5x::claude-opus-5.5', 'claude_team::claude-opus-5.5'];
  const out = jsonOut(run(['compare', ...ids, '--format', 'json', '--as-of', ASOF]));
  assert.equal(out.command, 'compare');
  assert.deepEqual(out.points.map(p => p.id), ids);
  const team = all.find(p => p.id === ids[1]);
  assert.equal(out.points[0].allowanceTokens, all.find(p => p.id === ids[0]).allowance);
  assert.equal(out.points[1].allowanceTokens, team.allowance);
  const csv = run(['compare', ...ids, '--format', 'csv', '--as-of', ASOF]);
  assert.equal(csv.status, 0, csv.stderr);
  assert.equal(csv.stdout, csvFor([all.find(p => p.id === ids[0]), team], { ...defaults }, meta) + '\n');
  const table = run(['compare', ...ids, '--as-of', ASOF]);
  assert.equal(table.status, 0, table.stderr);
  assert.match(table.stdout, /Effective \$ \/ 1M/);
  const one = run(['compare', ids[0]]);
  assert.equal(one.status, 2);
  const ghost = run(['compare', ids[0], 'ghost_plan::ghost-model']);
  assert.equal(ghost.status, 1);
});

test('list models/plans/companies/vendors/boards agrees with the bundled dataset', () => {
  const models = jsonOut(run(['list', 'models', '--format', 'json']));
  assert.equal(models.kind, 'models');
  const mrow = models.rows.find(r => r.model === 'claude-opus-5.5');
  const oracle = all.filter(p => p.model === 'claude-opus-5.5');
  assert.equal(mrow.points, oracle.length);
  assert.equal(mrow.subscriptions, oracle.filter(p => p.billing === 'subscription').length);
  assert.equal(mrow.metered, oracle.filter(p => p.billing === 'metered').length);
  assert.equal(jsonOut(run(['list', '--format', 'json'])).kind, 'models');
  assert.ok(jsonOut(run(['list', 'plans', '--format', 'json'])).rows.some(r => r.plan === 'claude_max_5x'));
  assert.ok(jsonOut(run(['list', 'companies', '--format', 'json'])).rows.some(r => r.company === 'Anthropic'));
  assert.ok(jsonOut(run(['list', 'vendors', '--format', 'json'])).rows.some(r => r.vendor === 'OpenCode'));
  const boards = jsonOut(run(['list', 'boards', '--format', 'json']));
  assert.deepEqual(boards.rows.map(r => r.id), BENCHMARK_ORDER);
  for (const board of boards.rows) assert.equal(board.scored, all.filter(p => scoreOf(p, { benchmark: board.id }) != null).length, board.id);
  const table = run(['list', 'plans']);
  assert.equal(table.status, 0, table.stderr);
  assert.match(table.stdout, /claude_max_5x/);
  assert.equal(run(['list', 'nonsense']).status, 2);
});

test('CSV export is byte-identical to model.js csvFor and empty results succeed', () => {
  const s = { ...defaults };
  const sel = selectRows(all, s, asOf());
  const res = run(['price', '--format', 'csv', '--limit', '2', '--as-of', ASOF]);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout, csvFor(sel.rows.slice(0, 2), s, meta) + '\n');
  const empty = jsonOut(run(['price', '--q', 'zzz-no-such-model', '--format', 'json', '--as-of', ASOF]));
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.total, 0);
  assert.equal(run(['price', '--q', 'zzz-no-such-model', '--as-of', ASOF]).status, 0);
});

test('runs from any cwd against bundled data, honors --data, and rejects bad data', () => {
  const first = jsonOut(run(['price', '--format', 'json', '--limit', '1', '--as-of', ASOF])).rows[0].id;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-cli-'));
  try {
    const outside = run(['price', '--format', 'json', '--limit', '1', '--as-of', ASOF], { cwd: tmp });
    assert.equal(outside.status, 0, outside.stderr);
    assert.equal(jsonOut(outside).rows[0].id, first);
    fs.copyFileSync(path.join(root, 'data', 'points.json'), path.join(tmp, 'points.json'));
    fs.copyFileSync(path.join(root, 'data', 'meta.json'), path.join(tmp, 'meta.json'));
    const viaDir = run(['price', '--data', tmp, '--format', 'json', '--limit', '1', '--as-of', ASOF], { cwd: tmp });
    assert.equal(viaDir.status, 0, viaDir.stderr);
    assert.equal(jsonOut(viaDir).rows[0].id, first);
    fs.writeFileSync(path.join(tmp, 'points.json'), JSON.stringify({ points: [] }));
    const bad = run(['price', '--data', tmp], { cwd: tmp });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /Unrecognized|Invalid|missing/i);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('usage errors exit 2 and never print partial JSON', () => {
  for (const args of [['price', '--nope'], ['price', '--usage', 'abc'], ['price', '--usage', '0'], ['price', '--usage', '101'], ['price', '--format', 'xml'], ['price', '--board', 'not-a-board'], ['price', '--limit', '0'], ['price', '--limit', 'x'], ['price', '--as-of', 'yesterday'], ['show'], ['show', 'a', 'b'], ['compare', 'only::one'], ['list', 'models', 'extra']]) {
    const res = run(args);
    assert.equal(res.status, 2, `${args.join(' ')} -> ${res.status} ${res.stderr}`);
  }
});
