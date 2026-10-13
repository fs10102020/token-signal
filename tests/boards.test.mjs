import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalize, BENCHMARKS, BENCHMARK_ORDER, BOARD_BENCHMARKS, scoreOf, selfReportedOf, scoreRangeOf } from '../model.js';

const data = JSON.parse(fs.readFileSync(new URL('../data/points.json', import.meta.url)));
const meta = JSON.parse(fs.readFileSync(new URL('../data/meta.json', import.meta.url)));
const all = normalize(data, meta);

test('all 8 upstream boards are registered and ordered', () => {
  assert.equal(Object.keys(BOARD_BENCHMARKS).length, 8);
  for (const k of Object.keys(BOARD_BENCHMARKS)) assert.ok(BENCHMARK_ORDER.includes(k), k);
});

test('board scores normalize from <board>__score columns', () => {
  const byId = new Map(all.map(p => [p.id, p]));
  const claude = all.find(p => p.model === 'claude-opus-5.5');
  assert.ok(claude, 'claude-opus-5.5 must exist');
  const s = scoreOf(claude, { benchmark: 'board-aa-intelligence' });
  assert.equal(s, 57.6224);
});

test('self-reported flag is exposed', () => {
  const row = all.find(p => p['deepsweSelfReported'] === true);
  assert.ok(row, 'at least one deepswe self-report row');
  assert.equal(selfReportedOf(row, { benchmark: 'board-deepswe-1-1' }), true);
});

test('interval only exists for boards that carry low/high', () => {
  const row = all.find(p => scoreOf(p, { benchmark: 'board-terminal-bench-4' }) != null);
  const r = scoreRangeOf(row, { benchmark: 'board-terminal-bench-4' });
  assert.ok(Array.isArray(r) && r.length === 2);
  const arena = all.find(p => scoreOf(p, { benchmark: 'board-aa-intelligence' }) != null);
  assert.equal(scoreRangeOf(arena, { benchmark: 'board-aa-intelligence' }), null);
});
