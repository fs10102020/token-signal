// Usage simulator helpers (app-core.js). The spend is derived from numbers the
// app already holds, so the arithmetic, the unmetered case and the allowance
// boundary are pinned here without a dialog.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simSpend, simAllowance, simExceeds } from '../app-core.js';

test('simSpend is the fee plus the volume at the effective rate', () => {
  // $20 a month and $0.005 per million: 10M adds five cents.
  assert.equal(simSpend(20, 0.005, 10), 20.05);
  assert.equal(simSpend(20, 0.005, 1), 20.005);
  assert.equal(simSpend(0, 2, 10), 20);
});

test('simSpend charges the fee only at zero volume', () => {
  assert.equal(simSpend(20, 0.005, 0), 20);
  // A missing or negative volume is treated as zero rather than as a credit.
  assert.equal(simSpend(20, 0.005, -5), 20);
  assert.equal(simSpend(20, 0.005, null), 20);
  assert.equal(simSpend(20, 0.005, ''), 20);
  assert.equal(simSpend(20, 0.005, NaN), 20);
});

test('an unmetered option costs the fee regardless of volume', () => {
  // costOf returns 0 for an unmetered offer, so the volume term vanishes
  // without a special case in the arithmetic.
  for (const volume of [0, 1, 10, 1000]) assert.equal(simSpend(20, 0, volume), 20);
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
  const included = 10; // millions
  assert.equal(simExceeds(9.9, included), false);
  assert.equal(simExceeds(10, included), false, 'spending the allowance itself is covered');
  assert.equal(simExceeds(10.1, included), true, 'a tenth past it is not');
  assert.equal(simExceeds(11, included), true);
  // The epsilon absorbs floating-point noise at the boundary instead of letting
  // 10.000000000000002 read as "over".
  assert.equal(simExceeds(10 + 1e-12, included), false);
  assert.equal(simExceeds(10 + 1e-8, included), true);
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
  assert.ok(simSpend(20, 0.001, 0.1) >= 20);
  assert.ok(simSpend(20, 0.001, 1000) <= 21);
  assert.equal(simSpend(0, 0, 0), 0);
});
