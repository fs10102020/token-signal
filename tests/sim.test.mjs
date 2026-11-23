// Usage simulator helpers (app-core.js). The spend is derived from numbers the
// app already holds, so the arithmetic and the allowance boundary are pinned
// here without a dialog.
//
// costOf is the AVERAGE effective rate (fee / included tokens), not a marginal
// one, so charging it from the first token double-counts the fee at the
// boundary. These tests pin the boundary itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simSpend, simAllowance, simExceeds } from '../app-core.js';

const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} != ${expected}`);

test('inside the allowance the spend is the fee alone', () => {
  // A $20 plan with a 10M allowance must read $20 at 10M, not $40.
  assert.equal(simSpend(20, 0.002, 10, 10), 20);
  assert.equal(simSpend(20, 0.002, 1, 10), 20);
  assert.equal(simSpend(20, 0.002, 0, 10), 20);
});

test('the spend at the allowance boundary is exactly the fee', () => {
  const fee = 20, allowance = 10, rate = fee / allowance;
  assert.equal(simSpend(fee, rate, allowance, allowance), fee);
  assert.equal(simSpend(fee, rate, allowance - 0.1, allowance), fee);
  near(simSpend(fee, rate, allowance + 0.1, allowance), fee + 0.1 * rate, 'one step past');
});

test('beyond the allowance only the excess is priced', () => {
  // 20M against a 10M allowance: 10M of overage at $2/M plus the fee.
  near(simSpend(20, 2, 20, 10), 40, 'double the allowance');
  near(simSpend(20, 2, 110, 10), 220, 'a hundred past');
  near(simSpend(20, 2, 30, 10) - simSpend(20, 2, 20, 10), 20, 'linear in overage');
});

test('a metered API has no included volume, so every token is billed', () => {
  assert.equal(simSpend(0, 2, 10, 0), 20);
  assert.equal(simSpend(0, 0.5, 1, 0), 0.5);
  assert.equal(simSpend(0, 2, 0, 0), 0);
});

test('a missing or negative volume is treated as zero rather than a credit', () => {
  for (const volume of [-5, null, '', NaN]) assert.equal(simSpend(20, 0.005, volume, 10), 20, String(volume));
});

test('an unmetered option costs the fee regardless of volume', () => {
  // costOf returns 0 for an unmetered offer, so the excess term vanishes.
  for (const volume of [0, 1, 10, 1000]) assert.equal(simSpend(20, 0, volume, null), 20);
  assert.deepEqual(simAllowance(null), { millions: null, finite: false });
  assert.deepEqual(simAllowance(Infinity), { millions: null, finite: false });
  assert.equal(simExceeds(1000, null), false, 'no boundary means nothing can exceed it');
});

test('simAllowance reports the included volume in millions', () => {
  assert.deepEqual(simAllowance(10e6), { millions: 10, finite: true });
  assert.deepEqual(simAllowance(1.5e9), { millions: 1500, finite: true });
  assert.deepEqual(simAllowance(0), { millions: 0, finite: true });
});

test('simExceeds flips exactly at the allowance boundary', () => {
  const included = 10;
  assert.equal(simExceeds(9.9, included), false);
  assert.equal(simExceeds(10, included), false, 'spending the allowance itself is covered');
  assert.equal(simExceeds(10.1, included), true, 'a tenth past it is not');
  assert.equal(simExceeds(11, included), true);
  // The epsilon absorbs floating-point noise at the boundary instead of letting
  // 10.000000000000002 read as "over".
  assert.equal(simExceeds(10 + 1e-12, included), false);
  assert.equal(simExceeds(10 + 1e-8, included), true);
});

test('the spend is continuous and monotone across the boundary', () => {
  const fee = 20, allowance = 10, rate = 2;
  let previous = -Infinity;
  for (const volume of [0, 5, 9.9, 10, 10.1, 11, 20, 100]) {
    const spend = simSpend(fee, rate, volume, allowance);
    assert.ok(spend >= previous, `spend fell at ${volume}`);
    previous = spend;
  }
  // No jump at the boundary: the values either side differ by the step only.
  const below = simSpend(fee, rate, allowance - 1e-9, allowance);
  const above = simSpend(fee, rate, allowance + 1e-9, allowance);
  assert.ok(Math.abs(above - below) < 1e-6, `${below} -> ${above}`);
});

test('simExceeds is monotone in the volume', () => {
  const included = 5;
  let seen = false;
  for (const volume of [0.1, 1, 4.9, 5, 5.1, 50, 1000]) {
    const over = simExceeds(volume, included);
    assert.equal(over, volume > included, `volume ${volume}`);
    if (seen) assert.equal(over, true, 'once over, always over');
    if (over) seen = true;
  }
});

test('the readout numbers stay round-trip safe at the documented bounds', () => {
  // min 0.1, max 1000 millions per the dialog's number field.
  assert.ok(simSpend(20, 0.001, 0.1, 10) >= 20);
  assert.ok(simSpend(20, 0.001, 1000, 10) <= 22);
  assert.equal(simSpend(0, 0, 0, 0), 0);
});
