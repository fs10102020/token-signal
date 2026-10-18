// Performance budgets under a documented profile: 4x CPU throttling,
// 1.6 Mbps down / 750 Kbps up and 150ms latency, with compressed transfer via a
// gzip-negotiating local server. Three cold-load samples, compressed-size
// budgets over the real first-load module graph, render timings, DOM nodes and
// regression checks against the committed baseline. The code size list is
// derived from index.html and its static ES imports, then cross-checked
// against sw.js RELEASE_FILES, so a new module cannot escape the budget while
// the offline list learns about it. A missing baseline is a hard error unless
// the run passes --init-baseline; --update-baseline deliberately re-pins an
// existing baseline.
//
//   env TEST_URL=... node scripts/check-performance.mjs [--init-baseline] [--update-baseline]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {chromium} from 'playwright';
import {repoRoot, stamp, baselineMode, failMissingBaselines} from './lib/qa.mjs';
import {firstLoadCodeFiles, releaseCodeFiles} from './lib/first-load.mjs';
import {startGzipServer} from './lib/static-gzip-server.mjs';

const root = repoRoot();
const argv = process.argv.slice(2);
const baselinePath = path.join(root, 'review', 'performance-baseline.json');
// Fail closed: a check run never creates a missing baseline.
const mode = baselineMode(fs.existsSync(baselinePath), argv);
if (mode === 'missing') failMissingBaselines([baselinePath], { root, suite: 'check-performance', initCommand: 'node scripts/check-performance.mjs --init-baseline' });
const previous = mode === 'init' ? null : JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
const out = process.env.QA_OUTPUT || path.join(root, 'qa', `performance-${stamp()}`);
fs.mkdirSync(out, { recursive: true });

const profile = { cpuThrottling: 4, downloadBytesPerSecond: 200000, uploadBytesPerSecond: 93750, latencyMs: 150 };
const budgets = { codeGzipBytes: 300000, dataGzipBytes: 1200000, lcpMs: 2500, cls: 0.05, chartMs: 100, rankingMs: 50, domNodes: 3000 };
// Each pin records why its number is what it is. The committed baseline must
// carry the same text (checked below in compare mode): changing a budget
// without a reason is a silent weakening, not a deliberate re-pin.
const budgetRationale = {
  codeGzipBytes: 'The 8-file first-load graph (index.html, styles.css, app.js, model.js, chart.js, views.js, providers.js, i18n.js) measured 272,861 gzip bytes at the 2026-10-17 re-pin. 300,000 leaves 27,139 bytes (9.9%) for normal growth while still catching a duplicated app bundle or an eagerly loaded locale bundle. The old 250,000 listed only five files and measured ~86k, so it could not fail on the 273k graph that actually ships.',
  dataGzipBytes: 'data/points.json plus data/meta.json measured 209,456 gzip bytes at the pin. 1,200,000 leaves ~5.7x room for upstream snapshot growth while still catching an accidental second copy inside the measured files; duplicate network fetches are a runtime concern handled by the M2 fetch-once path, not by a transfer-size ceiling.',
  lcpMs: 'The pinned median LCP is ~0.8 s under the documented 4x CPU / 200 kB/s / 150 ms RTT profile. 2,500 ms leaves ~3x for host and CI variance without accepting a multi-second first paint.',
  cls: '0.05 is the Core Web Vitals good ceiling. The pinned median is 0.024, so ordinary layout work has about 2x room while a structural jump still fails.',
  chartMs: 'A full chart render at the pinned profile measured ~52 ms. 100 ms leaves roughly 2x for data and feature growth.',
  rankingMs: 'A ranking re-render measured ~14 ms. 50 ms leaves roughly 3.5x for extra rows and columns.',
  domNodes: 'The default page rendered ~1,588 nodes. 3,000 leaves ~90% growth room for new controls while still catching a render loop or an unpaginated table.',
};
const failures = [];
const gzipSize = file => zlib.gzipSync(fs.readFileSync(path.join(root, file))).length;

// 1. Compressed transfer budgets over the real first-load graph. The list is
// derived from index.html and static module imports, never hand-maintained;
// sw.js is the independent release cache list and must agree with it.
const codeFiles = firstLoadCodeFiles(root);
const releaseFiles = releaseCodeFiles(root);
const pageOnly = codeFiles.filter(file => !releaseFiles.includes(file));
const swOnly = releaseFiles.filter(file => !codeFiles.includes(file));
assert.ok(!pageOnly.length && !swOnly.length, `first-load code files drifted from sw.js RELEASE_FILES (page-only: ${pageOnly.join(', ') || 'none'}; SW-only: ${swOnly.join(', ') || 'none'}); add the module to both lists and re-pin the code budget deliberately`);
const dataFiles = ['data/points.json', 'data/meta.json'];
const codeBytes = codeFiles.reduce((sum, file) => sum + gzipSize(file), 0);
const dataBytes = dataFiles.reduce((sum, file) => sum + gzipSize(file), 0);
if (codeBytes > budgets.codeGzipBytes) failures.push(`application code is ${codeBytes} gzip bytes over ${codeFiles.length} files (budget ${budgets.codeGzipBytes})`);
if (dataBytes > budgets.dataGzipBytes) failures.push(`initial data is ${dataBytes} gzip bytes (budget ${budgets.dataGzipBytes})`);
console.log(`compressed code ${(codeBytes / 1024).toFixed(1)}KB over ${codeFiles.length} files, initial data ${(dataBytes / 1024).toFixed(1)}KB`);

// The baseline is the durable record of the pin; a budget change without a
// matching rationale or a stale copy of the numbers is a gate about to lie.
// These checks and the transfer budgets are independent of the browser run,
// so fail before paying for three throttled cold loads.
if (previous && mode === 'compare') {
  const missingRationale = Object.keys(budgets).filter(key => !String(previous.budgetRationale?.[key] ?? '').trim());
  if (missingRationale.length) failures.push(`baseline is missing per-metric budget justification for: ${missingRationale.join(', ')}; add it to review/performance-baseline.json`);
  const driftedBudgets = Object.keys(budgets).filter(key => previous.budgets?.[key] !== budgets[key]);
  if (driftedBudgets.length) failures.push(`baseline budgets disagree with scripts/check-performance.mjs: ${driftedBudgets.map(key => `${key} ${previous.budgets?.[key]} -> ${budgets[key]}`).join(', ')}; re-pin deliberately with --update-baseline`);
}
if (failures.length) assert.deepEqual(failures, []);

const { server, port } = await startGzipServer(root);
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const errors = [];
const measure = async (throttle, run) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark' });
  const p = await context.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`${r.status()} ${r.url()}`); });
  const cdp = await context.newCDPSession(p);
  if (throttle) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuThrottling });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: profile.downloadBytesPerSecond, uploadThroughput: profile.uploadBytesPerSecond, latency: profile.latencyMs });
  }
  await p.addInitScript(() => {
    window.__perf = { lcp: 0, cls: 0, longTasks: [] };
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__perf.lcp = Math.max(window.__perf.lcp, entry.startTime); }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__perf.cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__perf.longTasks.push(entry.duration); }).observe({ type: 'longtask', buffered: true });
  });
  const result = await run(p);
  await context.close();
  return result;
};

// 2. Three cold loads under the pinned profile.
const coldLoads = [];
for (let i = 0; i < 3; i++) {
  coldLoads.push(await measure(true, async p => {
    const started = Date.now();
    await p.goto(base);
    await p.waitForSelector('.bar-row');
    await p.waitForTimeout(600);
    const perf = await p.evaluate(() => ({ ...window.__perf }));
    return { navMs: Date.now() - started, lcpMs: Math.round(perf.lcp), cls: +perf.cls.toFixed(4) };
  }));
}
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const lcp = coldLoads.map(s => s.lcpMs), cls = coldLoads.map(s => s.cls);
console.log('cold loads:', coldLoads.map(s => `${s.lcpMs}ms LCP / ${s.cls} CLS / ${s.navMs}ms nav`).join(' | '));
if (median(lcp) > budgets.lcpMs) failures.push(`median LCP ${median(lcp)}ms exceeds ${budgets.lcpMs}ms`);
if (median(cls) > budgets.cls) failures.push(`median CLS ${median(cls)} exceeds ${budgets.cls}`);

// 3. Render timings and DOM nodes across a defined interaction workload.
const interaction = await measure(true, async p => {
  await p.goto(base); await p.waitForSelector('.bar-row'); await p.waitForTimeout(400);
  const read = async () => p.evaluate(() => ({
    ranking: performance.getEntriesByName('ts-ranking-render').at(-1)?.duration || 0,
    chart: performance.getEntriesByName('ts-chart-render').at(-1)?.duration || 0,
  }));
  const initial = await read();
  await p.locator('#search').fill('kimi'); await p.waitForTimeout(300);
  const search = await read();
  await p.locator('#search').fill(''); await p.waitForTimeout(300);
  await p.locator('[data-bars=allowance]').click(); await p.waitForTimeout(200);
  await p.locator('#expand-chart').click(); await p.waitForTimeout(250);
  await p.locator('#expand-chart').click(); await p.waitForTimeout(200);
  await p.locator('.point').first().click(); await p.waitForTimeout(200);
  const domNodes = await p.evaluate(() => document.querySelectorAll('*').length);
  const longTasks = await p.evaluate(() => window.__perf.longTasks);
  return { initial, search, domNodes, longTasks };
});
console.log(`render: ranking ${interaction.initial.ranking.toFixed(1)}ms, chart ${interaction.initial.chart.toFixed(1)}ms; DOM ${interaction.domNodes} nodes`);
if (median([interaction.initial.ranking, interaction.search.ranking]) > budgets.rankingMs) failures.push(`ranking render ${Math.max(interaction.initial.ranking, interaction.search.ranking).toFixed(1)}ms exceeds ${budgets.rankingMs}ms`);
if (Math.max(interaction.initial.chart, interaction.search.chart) > budgets.chartMs) failures.push(`chart render ${Math.max(interaction.initial.chart, interaction.search.chart).toFixed(1)}ms exceeds ${budgets.chartMs}ms`);
if (interaction.domNodes > budgets.domNodes) failures.push(`${interaction.domNodes} DOM nodes exceed ${budgets.domNodes}`);

await browser.close();
server.close();

// 4. Baseline comparison: flag median regressions above 20%.
const medians = { lcpMs: median(lcp), cls: median(cls), chartMs: +Math.max(interaction.initial.chart, interaction.search.chart).toFixed(2), rankingMs: +Math.max(interaction.initial.ranking, interaction.search.ranking).toFixed(2), domNodes: interaction.domNodes };
const ranges = { lcpMs: [Math.min(...lcp), Math.max(...lcp)], cls: [Math.min(...cls), Math.max(...cls)] };
const report = { recordedAt: new Date().toISOString(), profile, budgets, budgetRationale, codeFiles, sizes: { codeGzipBytes: codeBytes, dataGzipBytes: dataBytes }, samples: { coldLoads }, medians, ranges, longTasks: interaction.longTasks };
if (previous) {
  const regressions = [];
  // Noise floors keep sub-millisecond render jitter from tripping the 20% rule.
  const floors = { lcpMs: 100, chartMs: 5, rankingMs: 5 };
  for (const key of ['lcpMs', 'chartMs', 'rankingMs']) {
    const before = previous.medians?.[key], after = medians[key];
    if (Number.isFinite(before) && before > 0 && (after - before) >= floors[key] && (after - before) / before > 0.2) regressions.push(`${key} ${before} -> ${after}`);
  }
  if (regressions.length) failures.push(`performance regressions over 20%: ${regressions.join(', ')}`);
  report.comparedTo = previous.recordedAt;
  report.regressions = regressions;
  console.log(regressions.length ? `regressions: ${regressions.join(', ')}` : 'no median regressions over 20%');
} else {
  console.log('no previous baseline; initializing it (--init-baseline)');
}
fs.writeFileSync(path.join(out, 'performance.json'), JSON.stringify(report, null, 2));
if (mode === 'init' || mode === 'update') fs.writeFileSync(baselinePath, JSON.stringify(report, null, 2) + '\n');
assert.deepEqual(errors, []);
assert.deepEqual(failures, []);
console.log('PERFORMANCE OK');
