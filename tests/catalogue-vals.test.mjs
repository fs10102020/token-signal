// Offline fixture tests for scripts/catalogue-vals.py: extraction via Astro
// benchmarkViewUrl + accessibility labels, dry-run vs --write isolation,
// VALS_MODEL_MAP coverage/provenance, and fail-closed validation gates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'scripts', 'catalogue-vals.py');

const BOARDS = [
  { slug: 'vals_index', id: 'vals-index-2.2', mapKey: 'valsIndexV22', version: '2.2', updated: '2026-12-03', harness: 'vals-harness' },
  { slug: 'vibe-code-v1-1-1', id: 'vals-vibe-code-1.1.1', mapKey: 'valsVibeCodeV111', version: '1.1.1', updated: '2026-12-03', harness: null },
  { slug: 'terminal-bench-4', id: 'vals-terminal-bench-4', mapKey: 'valsTerminalBench4', version: '4.0', updated: '2026-12-02', harness: 'Mini-SWE-agent' },
];

function makeOverall(extra = {}) {
  const overall = {
    'anthropic/claude-fable-5-2': { accuracy: 70.06, stderr: 1.5, cost_per_test: 0.42, reasoning_effort: 'high' },
    'google/cobalt-c-high-1p00': { accuracy: 69.23, stderr: 1.2, cost_per_test: 0.31, compute_effort: 'high' },
    'alibaba/qwen3.8-max-internal': { accuracy: 60.5, stderr: 1.1 },
    'deepseek/deepseek-v4-pro-0813': { accuracy: 58.12, stderr: 1.4 },
    'deepseek/deepseek-v4-pro': { accuracy: 45.0, stderr: 1.4 },
    'google/gemini-4-argon': { accuracy: 55.4, stderr: 1.3 },
    'zai/glm-5.3': { accuracy: 54.0, stderr: 1.2 },
    'openai/gpt-6.2-astra': { accuracy: 66.36, stderr: 1.5 },
    'openai/gpt-6-astra': { accuracy: 61.0, stderr: 1.5 },
    'thinkingmachines/inkling-mini-1117': { accuracy: 48.0, stderr: 1.6 },
  };
  for (let i = 0; i < 12; i += 1) {
    overall[`synthetic/model-${i}`] = { accuracy: 30 + i, stderr: 0.5, cost_per_test: 0.1 };
  }
  return { ...overall, ...extra };
}

function writeValsInput(dir, overrides = {}) {
  fs.mkdirSync(dir, { recursive: true });
  for (const board of BOARDS) {
    const spec = { ...board, ...(overrides[board.slug] || {}) };
    const assetName = `benchmark_view_${spec.slug.replace(/-/g, '_')}_test.json`;
    const props = JSON.stringify({ benchmarkViewUrl: [0, `/assets/${assetName}`] }).replaceAll('"', '&quot;');
    const html = `<html><body><astro-island props="${props}"></astro-island>`
      + '<table id="benchmark-accessibility-table">'
      + '<a href="/models/anthropic_claude-fable-5-2">Claude Fable 5.2</a>'
      + '<a href="/models/google_gemini-4-neon">Gemini 4 Neon</a>'
      + '<a href="/models/alibaba_qwen3.8-max-0902">Qwen 3.8 Max 0902</a>'
      + '</table></body></html>\n';
    fs.writeFileSync(path.join(dir, `${spec.slug}.html`), html);
    const payload = spec.payload ?? {
      metadata: {
        slug: spec.metaSlug ?? spec.slug,
        version: spec.version,
        updated: spec.updated,
        ...(spec.harness ? { harness: spec.harness } : {}),
      },
      tasks: {
        overall: spec.overall ?? makeOverall(),
      },
    };
    fs.writeFileSync(path.join(dir, assetName), JSON.stringify(payload, null, 2));
  }
}

function runVals(args) {
  return spawnSync('python3', [script, ...args], { cwd: root, encoding: 'utf8' });
}

test('Vals parser defaults to dry-run and writes preview/receipt without touching out-dir', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-vals-dry-'));
  try {
    const inDir = path.join(tmp, 'in');
    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(outDir, { recursive: true });
    const metaCopy = fs.readFileSync(path.join(root, 'data', 'meta.json'), 'utf8');
    fs.writeFileSync(path.join(outDir, 'meta.json'), metaCopy);
    const previewPath = path.join(tmp, 'preview.json');
    const receiptPath = path.join(tmp, 'receipt.json');
    writeValsInput(inDir);

    const res = runVals([
      '--input-dir', inDir,
      '--out-dir', outDir,
      '--preview', previewPath,
      '--receipt', receiptPath,
      '--points', path.join(root, 'data', 'points.json'),
    ]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /\[DRY-RUN\]/);
    assert.equal(fs.existsSync(path.join(outDir, 'vals-catalogue.json')), false, 'dry-run must not write vals-catalogue.json');
    assert.equal(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'), metaCopy, 'dry-run must not modify meta.json');

    const preview = JSON.parse(fs.readFileSync(previewPath, 'utf8'));
    const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    assert.equal(preview.valsDate, '2026-12-03');
    assert.deepEqual(preview.uncoveredPointsModels, [], 'VALS_MODEL_MAP covers every model in points.json');
    assert.equal(receipt.written, false);
    assert.equal(receipt.sourceKind, 'offline');
    assert.equal(receipt.reviewedModels, 97);
    assert.equal(receipt.benchmarks['vals-terminal-bench-4'].totalModels, 22);
    assert.match(receipt.benchmarks['vals-index-2.2'].jsonUrl, /^https:\/\/www\.vals\.ai\/assets\/benchmark_view_/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Vals parser --write updates vals-catalogue.json and meta.json in isolated out-dir', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-vals-write-'));
  try {
    const inDir = path.join(tmp, 'in');
    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(outDir, { recursive: true });
    const beforeMeta = JSON.parse(fs.readFileSync(path.join(root, 'data', 'meta.json'), 'utf8'));
    delete beforeMeta.valsScores;
    fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(beforeMeta, null, 2) + '\n');
    const receiptPath = path.join(tmp, 'receipt.json');
    writeValsInput(inDir);

    const res = runVals([
      '--input-dir', inDir,
      '--out-dir', outDir,
      '--write',
      '--receipt', receiptPath,
      '--points', path.join(root, 'data', 'points.json'),
    ]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /\[WRITE\]/);

    const catalogue = JSON.parse(fs.readFileSync(path.join(outDir, 'vals-catalogue.json'), 'utf8'));
    const afterMeta = JSON.parse(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'));
    const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    assert.equal(receipt.written, true);
    assert.equal(catalogue.valsDate, '2026-12-03');
    assert.equal(afterMeta.valsDate, '2026-12-03');
    assert.deepEqual(afterMeta.modelScoresV502, beforeMeta.modelScoresV502, 'non-Vals maps remain untouched');
    // Exact, href-alias, dated-alias, and unmatched gap handling:
    const idx = afterMeta.valsScores.valsIndexV22;
    assert.equal(idx['claude-fable-5.2'].match, 'exact');
    assert.equal(idx['claude-fable-5.2'].name, 'Claude Fable 5.2');
    assert.equal(idx['claude-fable-5.2'].score, 70.06);
    assert.equal(idx['claude-fable-5.2'].effort, 'high');
    assert.equal(idx['claude-fable-5.2'].harness, 'vals-harness');
    assert.equal(idx['gemini-4-neon'].slug, 'google/cobalt-c-high-1p00');
    assert.equal(idx['gemini-4-neon'].name, 'Gemini 4 Neon', 'VALS_HREF_ALIASES resolves HTML label');
    assert.equal(idx['qwen3.8-max-0902'].name, 'Qwen 3.8 Max 0902');
    assert.equal(idx['deepseek-v4-pro'].slug, 'deepseek/deepseek-v4-pro-0813');
    assert.equal(idx['deepseek-v4-pro'].match, 'alias');
    assert.equal(idx['gemini-4-argon-contributor'].match, 'alias');
    assert.equal(idx['step-5'].score, null);
    assert.equal(idx['step-5'].match, 'unmatched');
    assert.equal(afterMeta.valsScores.valsTerminalBench4['claude-fable-5.2'].harness, 'Mini-SWE-agent');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Vals parser fails closed on <20 models, invalid date, out-of-range score, version or slug mismatch', () => {
  const cases = [
    ['fewer than 20 models', { vals_index: { overall: { 'anthropic/claude-fable-5-2': { accuracy: 70 } } } }, /at least 20 models/],
    ['invalid calendar date', { vals_index: { updated: '2026-02-31' } }, /invalid calendar date/],
    ['missing ISO date', { vals_index: { updated: '12/03/2026' } }, /missing or invalid YYYY-MM-DD/],
    ['score above 100', { vals_index: { overall: makeOverall({ 'synthetic/bad': { accuracy: 100.5 } }) } }, /invalid accuracy/],
    ['negative score', { vals_index: { overall: makeOverall({ 'synthetic/bad': { accuracy: -0.1 } }) } }, /invalid accuracy/],
    ['version mismatch', { vals_index: { version: '2.1' } }, /version mismatch/],
    ['slug mismatch', { vals_index: { metaSlug: 'wrong_slug' } }, /metadata\.slug mismatch/],
  ];
  for (const [label, overrides, pattern] of cases) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-vals-bad-'));
    try {
      const inDir = path.join(tmp, 'in');
      const outDir = path.join(tmp, 'out');
      fs.mkdirSync(outDir, { recursive: true });
      const metaRaw = fs.readFileSync(path.join(root, 'data', 'meta.json'), 'utf8');
      fs.writeFileSync(path.join(outDir, 'meta.json'), metaRaw);
      writeValsInput(inDir, overrides);
      const res = runVals(['--input-dir', inDir, '--out-dir', outDir, '--write']);
      assert.notEqual(res.status, 0, `${label}: expected non-zero exit`);
      assert.match(res.stderr, pattern, `${label}: stderr mismatch`);
      assert.equal(fs.existsSync(path.join(outDir, 'vals-catalogue.json')), false, `${label}: must not write catalogue`);
      assert.equal(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'), metaRaw, `${label}: must not modify meta.json`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  const badFlag = runVals(['--input-dir', root, '--save-dir', root]);
  assert.notEqual(badFlag.status, 0);
  assert.match(badFlag.stderr, /--save-dir can only be used with --live/);
});
