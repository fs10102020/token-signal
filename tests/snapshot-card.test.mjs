// Snapshot card helpers (app-core.js): the text summary is pure, so its
// determinism, ordering and copy rules are pinned here rather than through the
// canvas. The separator ban is a house rule, not taste, so it is asserted on
// every string the builder can emit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotRows, filterLine, clipToWidth, snapshotText, dateStamp } from '../app-core.js';

// Separators the house rules forbid anywhere in chrome or copy.
const BANNED = ['·', '—', '–', '→'];

const row = (n, extra = {}) => ({
  id: `plan_${n}::model-${n}`,
  display: `Model ${n}`,
  plan: `Plan ${n}`,
  vendor: `Vendor ${n}`,
  score: String(50 - n),
  fee: `$${20 + n}`,
  color: '#123456',
  ...extra,
});

test('dateStamp formats a calendar date in UTC from its own parts, deterministically', () => {
  // Same input, same output, whatever the host timezone: the parts are read
  // with UTC getters, so no viewer can see a shifted day (ADR-0007).
  assert.equal(dateStamp('2026-11-10'), '10 Nov 2026');
  assert.equal(dateStamp('2026-11-10T23:30:00Z'), '10 Nov 2026');
  assert.equal(dateStamp('2026-01-01'), '1 Jan 2026');
  for (let i = 0; i < 5; i += 1) assert.equal(dateStamp('2026-11-10'), dateStamp('2026-11-10'));
  assert.equal(dateStamp('not-a-date'), '');
  assert.equal(dateStamp(null), '');
});

test('snapshotRows keeps the incoming sort order and stops at three', () => {
  const rows = [row(1), row(2), row(3), row(4), row(5)];
  const top = snapshotRows(rows);
  assert.deepEqual(top.map(r => r.id), [row(1).id, row(2).id, row(3).id]);
  // The card's printed fields survive the mapping untouched.
  assert.deepEqual(Object.keys(top[0]).sort(), ['color', 'display', 'fee', 'id', 'plan', 'score', 'scored', 'vendor']);
  assert.equal(top[1].display, 'Model 2');
  // Fewer than three rows is not padded.
  assert.equal(snapshotRows([row(9)]).length, 1);
  assert.equal(snapshotRows([]).length, 0);
});

test('snapshotRows honours an explicit limit', () => {
  assert.equal(snapshotRows([row(1), row(2), row(3)], 1).length, 1);
  assert.equal(snapshotRows([row(1), row(2), row(3)], 8).length, 3);
});

test('filterLine joins plain labels with a comma and drops empties', () => {
  assert.equal(filterLine(['Budget $40', 'High score']), 'Budget $40, High score');
  assert.equal(filterLine([]), '');
  assert.equal(filterLine(['', '  ', 'Only']), 'Only');
  assert.equal(filterLine([' padded ']), 'padded');
  for (const glyph of BANNED) assert.equal(filterLine(['a', 'b']).includes(glyph), false);
});

test('clipToWidth trims to one line with an ellipsis and never splits a multibyte glyph', () => {
  // A fixed 10px-per-character measure keeps the assertion readable.
  const measure = text => [...text].length * 10;
  assert.equal(clipToWidth('short', measure, 200), 'short');
  const clipped = clipToWidth('a much longer line of words', measure, 100);
  assert.ok(clipped.endsWith('…'), clipped);
  assert.ok(measure(clipped) <= 100, `${clipped} measures ${measure(clipped)}`);
  assert.equal([...clipToWidth('宽字符标题很长', measure, 40)].every(ch => ch !== '\uFFFD'), true);
  assert.equal(clipToWidth('', measure, 10), '');
  assert.equal(clipToWidth('abc', measure, 0), '…');
});

test('snapshotText lays the card out in the documented order', () => {
  const text = snapshotText({
    date: '10 Nov 2026',
    filterLine: 'Budget $40, High score',
    rows: snapshotRows([row(1), row(2), row(3), row(4)]),
    total: 4,
  });
  const lines = text.split('\n');
  assert.equal(lines[0], 'Token Signal, 10 Nov 2026');
  assert.equal(lines[1], 'Budget $40, High score');
  assert.equal(lines[2], '1. Model 1 (Plan 1, Vendor 1) $21, 49');
  assert.equal(lines[3], '2. Model 2 (Plan 2, Vendor 2) $22, 48');
  assert.equal(lines[4], '3. Model 3 (Plan 3, Vendor 3) $23, 47');
  // The footer repeats the date and names the full option count, not the three
  // rows the card prints.
  assert.equal(lines.at(-1), '4 options, updated 10 Nov 2026');
  assert.equal(lines.length, 6, 'three rows plus the header, the filter line and the footer');
});

test('snapshotText is deterministic for the same input', () => {
  const input = { date: '10 Nov 2026', filterLine: 'Budget $40', rows: snapshotRows([row(1), row(2), row(3)]), total: 3 };
  const first = snapshotText(input);
  for (let i = 0; i < 5; i += 1) assert.equal(snapshotText(input), first);
  // A different order in produces a different order out: the builder never sorts.
  const reversed = snapshotText({ ...input, rows: snapshotRows([row(3), row(2), row(1)]) });
  assert.notEqual(reversed, first);
  assert.equal(reversed.split('\n')[2], '1. Model 3 (Plan 3, Vendor 3) $23, 47');
});

test('snapshotText carries no middot, dash or arrow separator', () => {
  const text = snapshotText({
    date: '10 Nov 2026',
    filterLine: filterLine(['Budget $40', 'High score', 'Coding']),
    rows: snapshotRows([row(1, { plan: 'Plan A, annual' }), row(2), row(3)]),
    total: 3,
  });
  for (const glyph of BANNED) assert.equal(text.includes(glyph), false, `snapshot text carries ${glyph}`);
  // No markdown and no emoji: the clipboard version is plain words.
  for (const marker of ['**', '_', '`', '#', '•']) assert.equal(text.includes(marker), false, `snapshot text carries ${marker}`);
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), false, 'snapshot text carries an emoji');
});

test('snapshotText omits an empty filter line instead of printing a blank row', () => {
  const text = snapshotText({ date: '10 Nov 2026', filterLine: '', rows: snapshotRows([row(1)]), total: 1 });
  assert.equal(text.split('\n')[1], '1. Model 1 (Plan 1, Vendor 1) $21, 49');
});

test('a row with no score prints its price alone, never a dangling label', () => {
  // The same defect the filter line had: "Intelligence" with a placeholder
  // after it. The score column simply drops out of that row.
  const text = snapshotText({
    date: '10 Nov 2026',
    filterLine: 'All plans',
    scoreLabel: 'Intelligence',
    rows: snapshotRows([row(1, { scored: false, score: '—' })]),
    total: 1,
  });
  const line = text.split('\n')[2];
  assert.equal(line, '1. Model 1 (Plan 1, Vendor 1) $21');
  for (const glyph of BANNED) assert.equal(text.includes(glyph), false, `unscored row carries ${glyph}`);
  assert.equal(text.includes('Intelligence'), false, 'the label is not printed without a value');
});
