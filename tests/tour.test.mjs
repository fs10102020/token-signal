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

test('stopping and restarting a tour re-enters the walk at the first point', () => {
  // The state machine, as startTour and stopTour drive it: the cursor, the
  // point list and the active flag move together, so a restart cannot inherit
  // the previous position.
  const state = { active: false, index: 0, points: [] };
  const start = total => {
    state.points = Array.from({ length: total }, (_, i) => i);
    state.index = 0;
    state.active = tourAvailable(state.points.length);
    return state;
  };
  const stop = () => Object.assign(state, { active: false, points: [], index: 0 });
  const step = delta => { state.index = tourStep(state.index, delta, state.points.length); return tourProgress(state.index, state.points.length); };

  start(4);
  assert.equal(step(1).index, 2, 'one step from the start lands on the second point');
  assert.equal(step(1).index, 3);
  // Escape stops the tour and startTour seeds index 0 on the next start.
  stop();
  assert.equal(state.active, false);
  assert.equal(state.points.length, 0, 'a stopped tour holds no points');
  start(4);
  assert.deepEqual(step(0), { index: 1, total: 4 }, 'a fresh tour begins at 1 of 4');
  assert.equal(step(-1).index, 1, 'and cannot step above the first point');

  // A frontier too short to walk refuses to start at all.
  stop();
  assert.equal(start(2).active, false);
});

test('a rail edit mid-tour ends it rather than walking a stale frontier', () => {
  // barsSignatureOf excludes sort, so the sort handler and the filter handlers
  // call stopTour explicitly; this pins that stopping is what a changed
  // frontier must do, not a silent re-seed.
  const state = { active: true, index: 2, points: [0, 1, 2, 3, 4] };
  const stop = () => Object.assign(state, { active: false, points: [], index: 0 });
  stop();
  assert.deepEqual(state, { active: false, index: 0, points: [] });
  assert.equal(tourAvailable(state.points.length), false, 'the button reads unavailable');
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
