import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { expandConfigurations, scoreOf, BOARD_BENCHMARKS } from '../model.js';

const cfg = JSON.parse(fs.readFileSync(new URL('../data/board-configurations.json', import.meta.url)));

test('configuration table covers all 8 boards', () => {
  assert.equal(Object.keys(cfg.boards).length, 8);
});

test('expandConfigurations returns enriched point clones per config', () => {
  const board = BOARD_BENCHMARKS['board-aa-intelligence'];
  const model = 'claude-opus-5.5';
  const list = cfg.boards[board.board][model];
  assert.ok(list && list.length > 1, 'fixture model must have multiple configs');
  const point = {
    id: 'x', model, display: 'Claude Opus 5.5', plan: 'P', vendor: 'V',
    [board.field + 'Score']: -1, [board.field + 'Match']: 'exact',
    [board.field + 'ConfigId']: 'best-id',
  };
  const snapshot = { ...point };
  const rows = expandConfigurations([point], cfg, 'board-aa-intelligence');
  assert.equal(rows.length, list.length);
  // Unique ids suffixed with configuration_id.
  const ids = rows.map(r => r.id);
  assert.equal(new Set(ids).size, rows.length);
  assert.ok(ids.every(id => id.startsWith('x::')), ids.join(','));
  assert.deepEqual(ids, list.map(c => `x::${c.configuration_id}`));
  // Scores/variant/costs overridden from the config entries; downstream helpers work.
  rows.forEach((r, i) => {
    assert.equal(r[board.field + 'Score'], list[i].score);
    assert.equal(scoreOf(r, { benchmark: 'board-aa-intelligence' }), list[i].score);
    assert.equal(r[board.field + 'Variant'], list[i].variant);
    assert.equal(r[board.field + 'ConfigId'], list[i].configuration_id);
    assert.equal(r[board.field + 'Harness'], list[i].agent_harness);
    assert.equal(r[board.field + 'Effort'], list[i].reasoning_effort);
    assert.equal(r[board.field + 'MeanCost'], list[i].mean_cost_usd_per_task);
    assert.equal(r[board.field + 'MedianCost'], list[i].median_cost_usd_per_task);
    // Untouched clone passthrough: display/plan/vendor preserved, match preserved.
    assert.equal(r.display, 'Claude Opus 5.5');
    assert.equal(r.plan, 'P');
    assert.equal(r.model, model);
    assert.equal(r[board.field + 'Match'], 'exact');
  });
  // Original point untouched (no mutation).
  assert.deepEqual(point, snapshot);
});

test('points without configs and non-board benchmarks pass through untouched', () => {
  const ghost = { id: 'g', model: '__no_such_model__', display: 'Ghost' };
  const out = expandConfigurations([ghost], cfg, 'board-aa-intelligence');
  assert.equal(out.length, 1);
  assert.equal(out[0], ghost);
  const p = { id: 'y', model: 'claude-opus-5.5', display: 'Y' };
  const arr = [p];
  assert.equal(expandConfigurations(arr, cfg, 'aa-intelligence-4.3'), arr);
});
