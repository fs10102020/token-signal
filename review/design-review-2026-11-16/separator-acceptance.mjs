// The acceptance test: every named surface, text nodes counted, hits asserted
// zero. Data-sourced values are scanned but reported separately with their
// provenance, so the report states exactly what remains and where it comes from.
//
// Run: TEST_URL=http://127.0.0.1:3211 CHROMIUM_PATH=<chromium> \
//        node review/design-review-2026-11-16/separator-acceptance.mjs
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:3211';
const MIDDOT = /\u00b7/, ARROW = /\u2192/, EMDASH = /\s\u2014\s/;
const BAD = /[\u00b7\u2192]|\s\u2014\s/;

const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--disable-dev-shm-usage']});
const ctx = await browser.newContext({viewport: {width: 1440, height: 1000}, colorScheme: 'dark'});
const p = await ctx.newPage();
const pageErrors = [];
p.on('pageerror', e => pageErrors.push(e.message));

const results = [];
const nodesIn = sel => p.evaluate(s => {
  const roots = [...document.querySelectorAll(s)];
  if (!roots.length) return null;
  const out = [];
  for (const root of roots) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const v = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (v) out.push(v);
    }
  }
  return out;
}, sel);

const scan = async (surface, sel, {dataSourced = () => false} = {}) => {
  const list = await nodesIn(sel);
  const missing = list === null;
  const all = list || [];
  const bad = all.filter(t => BAD.test(t));
  const data = bad.filter(t => dataSourced(t));
  const chrome = bad.filter(t => !dataSourced(t));
  results.push({surface, nodes: all.length, chrome: chrome.length, data: data.length, missing,
    chromeHits: chrome.map(t => t.slice(0, 140)), dataHits: data.map(t => t.slice(0, 140)),
    kinds: [...new Set(bad.flatMap(t => [MIDDOT.test(t) && 'middot', ARROW.test(t) && 'arrow', EMDASH.test(t) && 'spaced-emdash'].filter(Boolean)))]});
  const tag = missing ? 'MISS' : (chrome.length ? 'FAIL' : data.length ? 'PASS*' : 'PASS');
  console.log(`${tag.padEnd(5)} ${surface.padEnd(38)} ${String(all.length).padStart(4)} nodes  chrome=${chrome.length} data=${data.length}`);
  return results[results.length - 1];
};

await p.goto(BASE, {waitUntil: 'domcontentloaded'});
await p.waitForSelector('.bar-row', {timeout: 30000});
await p.waitForTimeout(900);

// 1 RANKING TABLE — every row, incl. the plan sub-label
await scan('ranking table (all rows)', '#ranking-body');
await scan('ranking plan sub-labels', '#ranking-body .model-sub');
await scan('ranking header', '.ranking-table thead');
await scan('ranking panel header + legend', '.ranking-heading');
await scan('ranking active filters', '#active-filters');

// 2 CHART — title, subtitle, axis labels, frontier caption, legend
await scan('chart title', '#chart-title');
await scan('chart panel header', '.scatter-panel .panel-header');
await scan('chart axis labels', '#scatter .axis-label');
await scan('chart frontier caption', '#frontier');
await scan('chart legend', '.scatter-panel .chart-legend');
await scan('chart footer', '.scatter-panel .chart-footer');
await scan('chart svg text (all)', '#scatter text');
await scan('chart colour key', '#color-key');
await scan('chart unmatched fold', '#unmatched-note');

// chart subtitle: focus a point with no neighbour so the single-row subtitle paints
const solo = await p.evaluate(() => {
  const pts = [...document.querySelectorAll('#scatter .point')];
  const point = pts.find(e => Number(e.dataset.overlap || 1) <= 1) || pts[0];
  if (!point) return null;
  point.focus();
  return point.dataset.point;
});
await p.waitForTimeout(350);
const subtitle = await scan('chart subtitle (selection panel)', '#chart-selection');
if (!solo) console.log('     (no chart point available for the subtitle)');

// 3 DETAIL MODAL
await p.evaluate(() => document.querySelector('#ranking-body .model-link').click());
await p.waitForTimeout(1800);
// Evidence is fetched asynchronously and carries payload research notes, so
// it is scanned as its own surface and its hits are attributed to data/.
await scan('detail modal', '#modal-content');
await scan('detail modal evidence (data notes)', '#detail-evidence', {dataSourced: () => true});
await scan('detail modal eyebrow', '#modal-eyebrow');
await p.evaluate(() => document.querySelector('#modal').close());
await p.waitForTimeout(200);

// 4 COMPARE — tick two rows first
await p.evaluate(() => {
  [...document.querySelectorAll('#ranking-body .compare-checkbox')].slice(0, 2)
    .forEach(b => { b.checked = true; b.dispatchEvent(new Event('change', {bubbles: true})); });
});
await p.waitForTimeout(400);
await scan('compare tray chips', '#compare-tray');
await p.evaluate(() => document.querySelector('#open-compare').click());
await p.waitForTimeout(600);
await scan('compare dialog', '#modal-content');
await p.evaluate(() => document.querySelector('#modal').close());
await p.waitForTimeout(200);

// 5 DATA DIALOG (+ coverage: catalogue download links)
await p.evaluate(() => document.querySelector('[data-open-data]').click());
await p.waitForTimeout(600);
await scan('data dialog', '#modal-content');
await p.waitForTimeout(400);
await scan('coverage download links', '.coverage-links');
await p.evaluate(() => document.querySelector('#modal').close());
await p.waitForTimeout(200);

// 6 METHODOLOGY (holds the sources list)
await p.evaluate(() => document.querySelector('[data-open-method]').click());
await p.waitForTimeout(600);
await scan('methodology dialog', '#modal-content');
await scan('methodology sources list', '.source-links');
await p.evaluate(() => document.querySelector('#modal').close());
await p.waitForTimeout(200);

// 7 GLOSSARY
await p.evaluate(() => document.querySelector('[data-open-glossary]').click());
await p.waitForTimeout(600);
await scan('glossary dialog', '#modal-content');
await p.evaluate(() => document.querySelector('#modal').close());
await p.waitForTimeout(200);

// 8 TOKENS PANEL + BOTH STATS PRESENTATIONS
await scan('tokens panel (efficiency)', '.efficiency-panel');
await scan('tokens bars', '#bars');
await scan('tokens bar note', '#bar-note');
await scan('stats inline', '#stats');
await p.evaluate(() => document.querySelector('#stats-handle')?.dispatchEvent(new KeyboardEvent('keydown', {key: 'End', bubbles: true})));
await p.waitForTimeout(500);
await scan('stats float card (docked)', '#stats-shell');
await scan('mobile summary line', '#mobile-summary-line');

// 9 PROVIDER ROWS inside the Device dialog (bare-array storage format)
await p.evaluate(() => {
  localStorage.setItem('ts-providers', JSON.stringify([
    {id: 'qa1', name: 'QA Relay', models: [{name: 'model-a', input: 1.5, output: 6, cache: 0.3}, {name: 'model-b', input: 2, output: 8, cache: 0.5}]},
    {id: 'qa2', name: 'QA Relay Two', models: [{name: 'model-c', input: 3, output: 9, cache: 0}]},
  ]));
});
await p.reload({waitUntil: 'domcontentloaded'});
await p.waitForSelector('.bar-row', {timeout: 30000});
await p.waitForTimeout(800);
await p.evaluate(() => { document.querySelector('#footer-device').open = true; });
await p.waitForTimeout(150);
await p.evaluate(() => document.querySelector('[data-open-providers]').click());
await p.waitForTimeout(700);
await scan('device provider rows', '#device-providers .view-summary');
await scan('device dialog', '#modal-content');
await p.evaluate(() => document.querySelector('#modal').close());
await p.waitForTimeout(200);

// 10 SAVED VIEWS summary (app-core viewSummaryOf)
await p.evaluate(() => {
  // sanitizeStore wants the versioned record, not a bare array.
  localStorage.setItem('ts-views', JSON.stringify({version: 2, watching: [], views: [
    {id: 'v1', name: 'QA view', filters: {q: 'Step', priceMax: '50', frontier: true, confidence: 'high', usage: 40}},
    {id: 'v2', name: 'QA view 2', filters: {priceMin: '10', scoreMin: '30', unscored: false}},
    {id: 'v3', name: 'QA view 3', filters: {q: 'Max', provider: 'Anthropic', usage: 20}},
  ]}));
});
await p.reload({waitUntil: 'domcontentloaded'});
await p.waitForSelector('.bar-row', {timeout: 30000});
await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('#views').click());
await p.waitForTimeout(600);
await scan('saved views summary', '#modal-content .view-summary');
await p.evaluate(() => document.querySelector('#modal')?.close());

// 11 EVERY BOARD BENCHMARK LABEL SURFACE
for (const b of ['board-code-arena', 'board-agent-arena', 'board-open-design-arena']) {
  await p.goto(`${BASE}?benchmark=${b}`, {waitUntil: 'domcontentloaded'});
  await p.waitForSelector('.bar-row', {timeout: 30000});
  await p.waitForTimeout(600);
  await scan(`${b} · hint`, '#benchmark-hint');
  await scan(`${b} · active chip`, '#active-filters');
}
await p.goto(`${BASE}?benchmark=board-code-arena`, {waitUntil: 'domcontentloaded'});
await p.waitForSelector('.bar-row', {timeout: 30000});
await p.evaluate(() => document.querySelector('[data-open-data]').click());
await p.waitForTimeout(700);
await scan('board coverage blurb', '#data-coverage > p');

// 12 ALL TWELVE LOCALES — the page chrome, plus the chart legend
for (const lang of ['en', 'zh-CN', 'es', 'hi', 'ar', 'bn', 'pt-BR', 'ru', 'ur', 'id', 'de', 'ja']) {
  await p.goto(`${BASE}?lang=${lang}`, {waitUntil: 'domcontentloaded'});
  await p.waitForSelector('.bar-row', {timeout: 30000});
  await p.waitForTimeout(700);
  await scan(`locale ${lang} · page chrome`, '.explorer-layout');
  await scan(`locale ${lang} · chart legend`, '.chart-legend');
}

const chrome = results.filter(r => r.chrome > 0);
const withData = results.filter(r => r.data > 0);
const summary = {
  at: new Date().toISOString(),
  base: BASE,
  surfaces: results.length,
  nodes: results.reduce((n, r) => n + r.nodes, 0),
  chromeHits: chrome.reduce((n, r) => n + r.chrome, 0),
  dataHits: withData.reduce((n, r) => n + r.data, 0),
  missing: results.filter(r => r.missing).map(r => r.surface),
  chromeFailing: chrome.map(r => ({surface: r.surface, hits: r.chromeHits, kinds: r.kinds})),
  dataSurfaces: withData.map(r => ({surface: r.surface, hits: r.data, kinds: r.kinds, samples: r.dataHits})),
  pageErrors,
  results,
};
const receipt = process.env.QA_OUTPUT || 'qa/separator-acceptance.json';
fs.mkdirSync(path.dirname(receipt), {recursive: true});
fs.writeFileSync(receipt, JSON.stringify(summary, null, 2));
console.log(`receipt: ${receipt}`);

console.log('\n================ ACCEPTANCE SUMMARY ================');
console.log(`surfaces          ${summary.surfaces}`);
console.log(`text nodes        ${summary.nodes}`);
console.log(`chrome hits       ${summary.chromeHits}  (target 0)`);
console.log(`data-sourced hits ${summary.dataHits}  (exempt per plan-v2 §13)`);
console.log(`missing surfaces  ${summary.missing.length ? summary.missing.join(', ') : 'none'}`);
console.log(`page errors       ${pageErrors.length}`);
if (withData.length) {
  console.log('\ndata-sourced exemptions:');
  for (const d of summary.dataSurfaces) console.log(`  ${d.surface}: ${d.hits} [${d.kinds.join('+')}]`);
}
await browser.close();
process.exit(summary.chromeHits || summary.missing.length || pageErrors.length ? 1 : 0);
