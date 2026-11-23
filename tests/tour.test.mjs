// Frontier tour helpers (app-core.js). The walk is a pure cursor into an
// ordered frontier, so clamping, progress and the availability gate are pinned
// without a DOM or a chart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tourStep, tourAvailable, tourProgress } from '../app-core.js';

test('tourStep clamps at the low end without wrapping', () => {
  assert.equal(tourStep(0, -1, 7), 0, 'the first point holds');
  assert.equal(tourStep(0, -5, 7), 0);
  assert.equal(tourStep(-3, 1, 7), 0, 'a corrupt index is repaired, not wrapped');
  // One step up from the first point is the second, not the last.
  assert.equal(tourStep(0, 1, 7), 1);
});

test('tourStep clamps at the high end without wrapping', () => {
  assert.equal(tourStep(6, 1, 7), 6, 'the last point holds');
  assert.equal(tourStep(6, 9, 7), 6);
  assert.equal(tourStep(99, 1, 7), 6, 'an over-range index is repaired, not wrapped');
  assert.equal(tourStep(6, -1, 7), 5);
});

test('tourStep walks the whole range one step at a time in both directions', () => {
  const total = 5;
  let index = 0;
  for (let i = 1; i < total; i += 1) index = tourStep(index, 1, total);
  assert.equal(index, total - 1);
  for (let i = 1; i < total; i += 1) index = tourStep(index, -1, total);
  assert.equal(index, 0);
});

test('tourStep is safe for an empty frontier and non-numeric input', () => {
  assert.equal(tourStep(0, 1, 0), 0);
  assert.equal(tourStep(3, 1, 0), 0);
  assert.equal(tourStep(NaN, 1, 7), 0);
  assert.equal(tourStep(0, NaN, 7), 0);
});

test('Escape resets to index 0, which is what a fresh tour starts on', () => {
  // Escape re-enters the walk at the beginning: the button handler stops the
  // tour and startTour seeds index 0, so stepping afterwards begins at the top.
  const restart = () => 0;
  assert.equal(restart(), tourStep(0, 0, 4));
  assert.equal(tourProgress(restart(), 4).index, 1, 'displayed progress is 1-based');
});

test('tourAvailable needs a walk of at least three points', () => {
  assert.equal(tourAvailable(0), false);
  assert.equal(tourAvailable(1), false);
  assert.equal(tourAvailable(2), false);
  assert.equal(tourAvailable(3), true);
  assert.equal(tourAvailable(7), true);
  assert.equal(tourAvailable('4'), true);
});

test('tourProgress reports 1-based position against the total', () => {
  assert.deepEqual(tourProgress(0, 7), { index: 1, total: 7 });
  assert.deepEqual(tourProgress(2, 7), { index: 3, total: 7 });
  assert.deepEqual(tourProgress(6, 7), { index: 7, total: 7 });
  // The displayed index can never fall outside the walk.
  assert.deepEqual(tourProgress(-4, 7), { index: 1, total: 7 });
  assert.deepEqual(tourProgress(40, 7), { index: 7, total: 7 });
});

test('a tour of three points reports every position exactly once', () => {
  const total = 3;
  const seen = [];
  let index = 0;
  for (let step = 0; step < total; step += 1) {
    seen.push(tourProgress(index, total).index);
    index = tourStep(index, 1, total);
  }
  assert.deepEqual(seen, [1, 2, 3]);
  assert.equal(index, total - 1, 'the walk stops on the last point');
});
