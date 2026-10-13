import test from 'node:test';
import assert from 'node:assert/strict';
import { axisFor } from '../chart.js';

test('0-100 intelligence axis stays 0..60 style', () => {
  const a = axisFor([16.9, 57.6]);
  assert.ok(a.ymin <= 16.9 && a.ymax >= 57.6);
  assert.ok(a.ymax < 100);
});
test('arena-score scale does not clip at 100', () => {
  const a = axisFor([900, 1400]);
  assert.ok(a.ymax >= 1400, `ymax=${a.ymax}`);
  assert.ok(a.step >= 50);
});
test('net-improvement percent axis', () => {
  const a = axisFor([-5, 30]);
  assert.ok(a.ymin <= -5 && a.ymax >= 30);
});
