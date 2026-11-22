// Motion budget policy (review plan T5): the median+ceiling split must tolerate
// one contended throttled sample while still catching a systemic regression or
// a single pathological stall, and every deterministic morph duration must be
// held to the shipped MORPH_MS instead of a loose literal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  MOTION_BUDGETS,
  MOTION_BUDGET_JUSTIFICATION,
  median,
  summariseMotionSamples,
  evaluateMotionBudgets,
} from '../scripts/lib/motion-budgets.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

const sampleFor = (mode, overrides = {}) => ({
  settleWallMs: 400,
  p95FrameMs: 16.8,
  taskMs: mode === 'normal' ? 100 : 180,
  maxLongTaskMs: mode === 'normal' ? 150 : 620,
  morph: [{duration: 320, props: ['transform']}],
  idleFrameCount: 17,
  ...overrides,
});

const run = ({normal = [{}, {}, {}], throttled = [{}, {}, {}]} = {}) => ({
  normal: normal.map(overrides => sampleFor('normal', overrides)),
  throttled: throttled.map(overrides => sampleFor('throttled', overrides)),
});

test('median: middle value for odd counts, upper middle for even counts', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 3);
});

test('summariseMotionSamples: medians of every recorded metric', () => {
  const summary = summariseMotionSamples([
    sampleFor('throttled', {settleWallMs: 400, taskMs: 180, maxLongTaskMs: 619}),
    sampleFor('throttled', {settleWallMs: 380, taskMs: 211.3, maxLongTaskMs: 630}),
    sampleFor('throttled', {settleWallMs: 390, taskMs: 184.5, maxLongTaskMs: 628}),
  ]);
  assert.equal(summary.settleWallMs, 390);
  assert.equal(summary.taskMs, 184.5);
  assert.equal(summary.maxLongTaskMs, 628);
});

test('every budget has a non-empty justification and no orphan justification', () => {
  assert.deepEqual(Object.keys(MOTION_BUDGET_JUSTIFICATION).sort(), Object.keys(MOTION_BUDGETS).sort());
  for (const [key, note] of Object.entries(MOTION_BUDGET_JUSTIFICATION)) {
    assert.equal(typeof note, 'string', `${key} justification must be a string`);
    assert.ok(note.length > 40, `${key} justification must explain the number`);
  }
});

test('nominal run passes every budget', () => {
  assert.deepEqual(evaluateMotionBudgets(run()), []);
});

test('T5 regression case: one 211.3ms throttled sample no longer reds the run', () => {
  const samples = run({throttled: [{taskMs: 211.3}, {taskMs: 184.5}, {taskMs: 174.5}]});
  // The old per-sample rule failed any sample > 200ms.
  assert.deepEqual(evaluateMotionBudgets(samples), []);
});

test('a systemic throttled task regression fails the median budget', () => {
  const failures = evaluateMotionBudgets(run({throttled: [{taskMs: 241}, {taskMs: 250}, {taskMs: 180}]}));
  assert.deepEqual(failures, ['throttled: median main-thread work 241ms exceeds 240ms']);
});

test('a single pathological throttled task fails the per-sample ceiling', () => {
  const failures = evaluateMotionBudgets(run({throttled: [{taskMs: 301}, {taskMs: 180}, {taskMs: 180}]}));
  assert.deepEqual(failures, ['throttled sample 1: main-thread work 301ms exceeds ceiling 300ms']);
});

test('maxLongTaskMs is asserted per mode: recorded 629ms passes, 880ms ceiling fails', () => {
  assert.deepEqual(evaluateMotionBudgets(run({throttled: [{maxLongTaskMs: 619}, {maxLongTaskMs: 629}, {maxLongTaskMs: 630}]})), []);
  const failures = evaluateMotionBudgets(run({throttled: [{maxLongTaskMs: 881}, {maxLongTaskMs: 620}, {maxLongTaskMs: 620}]}));
  assert.deepEqual(failures, ['throttled sample 1: max long task 881ms exceeds ceiling 880ms']);
});

test('normal maxLongTaskMs has its own lower ceiling and median', () => {
  assert.deepEqual(evaluateMotionBudgets(run({normal: [{maxLongTaskMs: 301}, {maxLongTaskMs: 150}, {maxLongTaskMs: 150}]})), [
    'normal sample 1: max long task 301ms exceeds ceiling 300ms',
  ]);
  assert.deepEqual(evaluateMotionBudgets(run({normal: [{maxLongTaskMs: 251}, {maxLongTaskMs: 260}, {maxLongTaskMs: 255}]})), [
    'normal: median max long task 255ms exceeds 250ms',
  ]);
});

test('a broad throttled long-task regression fails the median before the ceiling', () => {
  const failures = evaluateMotionBudgets(run({throttled: [{maxLongTaskMs: 821}, {maxLongTaskMs: 830}, {maxLongTaskMs: 820}]}));
  assert.deepEqual(failures, ['throttled: median max long task 821ms exceeds 820ms']);
});

test('morph durations are held to the shipped 320ms, not the old 360ms literal', () => {
  assert.deepEqual(evaluateMotionBudgets(run({normal: [{morph: [{duration: 320, props: ['transform']}]}]})), []);
  const failures = evaluateMotionBudgets(run({normal: [{morph: [{duration: 321, props: ['transform']}]}]}));
  assert.deepEqual(failures, ['normal sample 1: morph animation 321ms exceeds 320ms']);
});

test('settle and frame budgets stay per-sample', () => {
  assert.match(evaluateMotionBudgets(run({normal: [{settleWallMs: 601}]}))[0], /dock settle 601ms exceeds 600ms/);
  assert.match(evaluateMotionBudgets(run({throttled: [{p95FrameMs: 50.1}]}))[0], /p95 frame 50.1ms exceeds 50ms/);
});

test('a mode with no samples fails instead of silently passing', () => {
  const failures = evaluateMotionBudgets({normal: [], throttled: [sampleFor('throttled')]});
  assert.deepEqual(failures, ['normal: no samples recorded']);
});

test('the committed baseline satisfies the budgets it declares', () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(root, 'review', 'motion-baseline.json'), 'utf8'));
  assert.deepEqual(evaluateMotionBudgets(baseline.samples), []);
  assert.deepEqual(baseline.budgets, MOTION_BUDGETS);
  assert.deepEqual(baseline.budgetJustification, MOTION_BUDGET_JUSTIFICATION);
});
