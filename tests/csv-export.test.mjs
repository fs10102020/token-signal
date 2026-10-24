// Contract tests for the shared CSV cell guard (model.js csvCell): plain
// numbers stay numbers, while every OWASP formula lead is still apostrophised.
// The same guard feeds the site export (csvFor), the CLI (price/list/show) and
// the generated downloads pack (toCSV), so one test file pins all four surfaces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvCell, csvFor, defaults, normalize } from '../model.js';
import { buildDownloads, toCSV } from '../scripts/generate-downloads.mjs';
import { parseCsv } from './csv-parse.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/points.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8'));
const run = args => spawnSync(process.execPath, [path.join(root, 'cli/token-signal.mjs'), ...args], { cwd: root, encoding: 'utf8' });

const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

test('csvCell leaves plain numbers unguarded, including signs and exponents', () => {
  for (const value of ['-1.09', '+1.09', '-0.3900000000000001', '-1.09e-7', '+2E+3', '-7', '+0.5', '0.00', '-1.']) {
    assert.equal(csvCell(value), `"${value}"`, value);
  }
  assert.equal(csvCell(-1.09), '"-1.09"', 'numeric input keeps its sign without an apostrophe');
  assert.equal(csvCell(0), '"0"');
});

test('csvCell still guards every OWASP formula lead', () => {
  const guarded = ['=SUM(A1:A2)', '+cmd|\' /C calc\'!A0', '-cmd|\' /C calc\'!A0', '@SUM(A1:A2)', '\t=1+1', '\r=1+1', '-1+2', '--1.09', '-1.09 USD'];
  for (const value of guarded) assert.equal(csvCell(value), `"'${value}"`, JSON.stringify(value));
  assert.equal(csvCell('=HYPERLINK("evil")'), '"\'=HYPERLINK(""evil"")"');
});

test('csvCell quotes and escapes ordinary text and empty values', () => {
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell('plain text'), '"plain text"');
  assert.equal(csvCell(''), '""');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(undefined), '""');
  assert.deepEqual(parseCsv(csvCell('line\nbreak')), [['line\nbreak']]);
});

test('csvFor stops guarding negative scores but keeps guarding negative intervals', () => {
  const parsed = parseCsv(csvFor(normalize(data, meta), { ...defaults, benchmark: 'board-agent-arena' }, meta));
  const header = parsed.shift();
  const scoreAt = header.indexOf('Benchmark score');
  const intervalAt = header.indexOf('Score interval');
  assert.ok(scoreAt >= 0 && intervalAt >= 0);

  // Frozen bundle: 67 Agent-Arena score cells are plain negative numbers and
  // are now numeric. The 78 score intervals that begin with a negative bound
  // (`-1.79--0.39`) are not numeric literals and stay guarded.
  const scored = parsed.filter(row => row[scoreAt] !== '');
  assert.equal(scored.filter(row => row[scoreAt].startsWith('-')).length, 67);
  assert.ok(scored.some(row => row[scoreAt] === '-1.09'));
  assert.equal(parsed.flat().filter(cell => cell.startsWith("'")).length, 78);

  for (const row of parsed) {
    for (const cell of row) assert.ok(!(cell.startsWith("'") && PLAIN_NUMBER.test(cell.slice(1))), `guarded plain number: ${cell}`);
  }
  const interval = scored.find(row => row[intervalAt].startsWith("'"));
  assert.ok(interval, 'negative score intervals keep the apostrophe');
});

test('csvFor pins offer conditions to the asOf it is given, not the wall clock', () => {
  // The bundled dataset carries no live promo window, so the dependency is
  // latent there; a synthetic introductory offer makes it observable. Before
  // the asOf parameter existed both calls read the clock and the in-window
  // assertion failed.
  const base = normalize(data, meta)[0];
  const synthetic = {
    ...base,
    offer: {
      classification: 'introductory',
      eligibility: ['individual'],
      promoPrice: 1,
      renewalPrice: 10,
      source: 'https://example.com/promo',
      startsOn: '2026-11-01',
      endsOn: '2026-11-30',
    },
  };
  const conditionsAt = asOf => {
    const parsed = parseCsv(csvFor([synthetic], defaults, meta, asOf));
    const header = parsed.shift();
    const at = header.indexOf('Offer conditions');
    assert.ok(at >= 0, 'the export carries an Offer conditions column');
    return parsed[0][at];
  };
  const inside = conditionsAt(new Date('2026-11-15T12:00:00Z'));
  const outside = conditionsAt(new Date('2026-12-15T12:00:00Z'));
  assert.match(inside, /introductory/i, 'the offer reads as introductory inside its window');
  assert.doesNotMatch(outside, /introductory/i, 'the offer stops being introductory after its window');
});

test('toCSV shares the model.js guard byte-for-byte', () => {
  const csv = toCSV([['-1.09', '+1.09', '-1.09e-7', '=1+1', '-1+2', 'a"b']]);
  assert.equal(csv, '\ufeff"-1.09","+1.09","-1.09e-7","\'=1+1","\'-1+2","a""b"\n');
  const [row] = parseCsv(csv);
  assert.deepEqual(row.slice(0, 3), ['-1.09', '+1.09', '-1.09e-7']);
  assert.equal(row[3], "'=1+1");
  assert.equal(row[4], "'-1+2");
  assert.equal(row[5], 'a"b');
});

test('generated downloads no longer apostrophe-prefix negative numbers', () => {
  const { files } = buildDownloads();
  const mapping = parseCsv(files.get('data/downloads/benchmark-points.csv'));
  const configurations = parseCsv(files.get('data/downloads/benchmark-configurations.csv'));
  const minus = rows => rows.flat().filter(cell => /^-\d/.test(cell)).length;
  assert.equal(minus(mapping), 189);
  assert.equal(minus(configurations), 46);
  for (const rows of [mapping, configurations]) {
    for (const row of rows) {
      for (const cell of row) assert.ok(!/^'[+-]?\d/.test(cell), `guarded number in downloads: ${cell}`);
    }
  }
});

test('CLI price, show and list all use the numeric-safe cell guard', () => {
  const show = run(['show', 'chatgpt_plus::gpt-5.6-luna', '--board', 'board-agent-arena', '--format', 'csv']);
  assert.equal(show.status, 0, show.stderr);
  const showRows = parseCsv(show.stdout);
  assert.deepEqual(showRows.find(([key]) => key === 'score'), ['score', '-1.09']);

  const price = run(['price', '--board', 'board-agent-arena', '--format', 'csv', '--as-of', '2026-10-13']);
  assert.equal(price.status, 0, price.stderr);
  const priceRows = parseCsv(price.stdout);
  const priceHeader = priceRows.shift();
  const scoreAt = priceHeader.indexOf('Benchmark score');
  for (const row of priceRows) assert.ok(!(row[scoreAt].startsWith("'") && PLAIN_NUMBER.test(row[scoreAt].slice(1))));

  // list carries no negative numbers in the real dataset, so inject one plain
  // number and one formula into a temporary bundle to pin the list CSV path.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-csv-list-'));
  try {
    const points = JSON.parse(fs.readFileSync(path.join(root, 'data/points.json'), 'utf8'));
    points.points[0] = { ...points.points[0], model: '-1.09', model_display: '=HYPERLINK("evil")' };
    fs.writeFileSync(path.join(tmp, 'points.json'), JSON.stringify(points));
    fs.copyFileSync(path.join(root, 'data/meta.json'), path.join(tmp, 'meta.json'));
    const list = run(['list', 'models', '--data', tmp, '--format', 'csv']);
    assert.equal(list.status, 0, list.stderr);
    const listRows = parseCsv(list.stdout);
    const listHeader = listRows.shift();
    const row = listRows.find(cells => cells[listHeader.indexOf('model')] === '-1.09');
    assert.ok(row, 'synthetic numeric model row is present');
    assert.equal(row[listHeader.indexOf('display')], '\'=HYPERLINK("evil")');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
