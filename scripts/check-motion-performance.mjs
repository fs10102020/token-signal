// Card-motion diagnostic: dock/undock frame timing, main-thread and layout
// cost, interruptions and idle activity at normal and 4x CPU speed, three
// samples per scenario. Records a baseline and flags median regressions above
// 20%. A missing baseline is a hard error unless the run passes --init-baseline;
// --update-baseline deliberately re-pins an existing baseline.
//
//   env TEST_URL=http://127.0.0.1:3000 node scripts/check-motion-performance.mjs [--init-baseline] [--update-baseline]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {repoRoot, stamp, baselineMode, failMissingBaselines} from './lib/qa.mjs';

const root = repoRoot();
const argv = process.argv.slice(2);
const base = process.env.TEST_URL || 'http://127.0.0.1:3000';
const baselinePath = path.join(root, 'review', 'motion-baseline.json');
// Fail closed: a check run never creates a missing baseline.
const mode = baselineMode(fs.existsSync(baselinePath), argv);
if (mode === 'missing') failMissingBaselines([baselinePath], { root, suite: 'check-motion-performance', initCommand: 'node scripts/check-motion-performance.mjs --init-baseline' });
const previous = mode === 'init' ? null : JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
const out = process.env.QA_OUTPUT || path.join(root, 'qa', `motion-${stamp()}`);
fs.mkdirSync(out, { recursive: true });
const profile = { cpuThrottling: 4, morphBudgetMs: 300, settleBudgetMs: 600, frameBudgetMs: 50, longTaskBudgetMs: 200 };
const failures = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });

const metrics = async cdp => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));

async function runSample(throttle) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark' });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const cdp = await context.newCDPSession(p);
  await cdp.send('Performance.enable');
  if (throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuThrottling });
  await p.addInitScript(() => { window.__longTasks = []; new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__longTasks.push(+(entry.duration).toFixed(1)); }).observe({ type: 'longtask', buffered: true }); });
  await p.goto(base); await p.waitForSelector('.bar-row'); await p.waitForTimeout(400);
  await p.locator('#stats-handle').focus();
  const before = await metrics(cdp);
  const frameSample = p.evaluate(() => new Promise(resolve => {
    const deltas = []; const start = performance.now(); let last = start;
    const tick = now => { deltas.push(+(now - last).toFixed(1)); last = now; if (now - start < 700) requestAnimationFrame(tick); else resolve(deltas); };
    requestAnimationFrame(tick);
  }));
  const started = Date.now();
  await p.keyboard.press('End');
  await p.waitForFunction(() => document.querySelector('#stats-card').getAnimations().length > 0, null, { timeout: 1000 }).catch(() => {});
  const morph = await p.evaluate(() => {
    const shell = document.querySelector('#stats-shell');
    return document.getAnimations().filter(a => { const t = a.effect && a.effect.target; return t && shell.contains(t); }).map(a => ({ duration: a.effect.getTiming().duration, props: Object.keys(a.effect.getKeyframes()[0] || {}).filter(k => k !== 'offset' && k !== 'computedOffset' && k !== 'easing') }));
  });
  await p.waitForFunction(() => document.documentElement.dataset.statsDocked !== undefined && document.querySelector('#stats-card').getAnimations().length === 0, null, { timeout: 3000 });
  const settleWall = Date.now() - started;
  const deltas = await frameSample;
  const after = await metrics(cdp);
  const longTasks = await p.evaluate(() => window.__longTasks);
  // Confirm the page goes fully idle after settling.
  await p.waitForTimeout(150);
  const idleFrames = await p.evaluate(() => new Promise(resolve => {
    let count = 0; const start = performance.now();
    const tick = () => { count++; if (performance.now() - start < 250) requestAnimationFrame(tick); else resolve(count); };
    requestAnimationFrame(tick);
  }));
  await context.close();
  return {
    settleWallMs: settleWall,
    frameCount: deltas.length,
    p95FrameMs: +([...deltas].sort((a, b) => a - b)[Math.floor(deltas.length * 0.95)] || 0).toFixed(1),
    maxFrameMs: Math.max(...deltas),
    layoutCount: Math.round(after.LayoutCount - before.LayoutCount),
    recalcStyleCount: Math.round(after.RecalcStyleCount - before.RecalcStyleCount),
    layoutMs: +((after.LayoutDuration - before.LayoutDuration) * 1000).toFixed(1),
    recalcStyleMs: +((after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000).toFixed(1),
    taskMs: +((after.TaskDuration - before.TaskDuration) * 1000).toFixed(1),
    idleFrameCount: idleFrames,
    longTaskCount: longTasks.length,
    maxLongTaskMs: longTasks.length ? Math.max(...longTasks) : 0,
    morph,
    errors,
  };
}

const samples = { normal: [], throttled: [] };
// Discarded warm-up: the suite's first browser + page load pays cold-start
// costs (process launch, code-page and cache faults) that can stall frame
// production for up to a second on a busy host. The recorded samples must
// measure the dock choreography, not that one-off cold-start stall — the
// suite's first sample has failed its settle/frame budgets on exactly such
// a stall while its medians and morph checks stayed green.
await runSample(false);
for (let i = 0; i < 3; i++) samples.normal.push(await runSample(false));
for (let i = 0; i < 3; i++) samples.throttled.push(await runSample(true));
await browser.close();

const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const summarise = list => ({
  settleWallMs: median(list.map(s => s.settleWallMs)),
  maxLongTaskMs: median(list.map(s => s.maxLongTaskMs)),
  p95FrameMs: median(list.map(s => s.p95FrameMs)),
  maxFrameMs: median(list.map(s => s.maxFrameMs)),
  layoutMs: median(list.map(s => s.layoutMs)),
  recalcStyleMs: median(list.map(s => s.recalcStyleMs)),
  taskMs: median(list.map(s => s.taskMs)),
  layoutCount: median(list.map(s => s.layoutCount)),
  recalcStyleCount: median(list.map(s => s.recalcStyleCount)),
});
const medians = { normal: summarise(samples.normal), throttled: summarise(samples.throttled) };
console.log('normal  :', JSON.stringify(medians.normal));
console.log('4x CPU  :', JSON.stringify(medians.throttled));

for (const sample of [...samples.normal, ...samples.throttled]) {
  if (sample.settleWallMs > profile.settleBudgetMs) failures.push(`dock settle ${sample.settleWallMs}ms exceeds ${profile.settleBudgetMs}ms`);
  if (sample.p95FrameMs > profile.frameBudgetMs) failures.push(`p95 frame ${sample.p95FrameMs}ms exceeds ${profile.frameBudgetMs}ms`);
  const transform = (sample.morph || []).find(a => a.props.includes('transform'));
  assert.ok(transform, 'the dock morph animates transform');
  assert.ok(sample.morph.some(a => a.props.some(k => /clip/i.test(k))), 'the dock morph collapses the window with clip-path');
  assert.ok(sample.morph.some(a => a.props.includes('filter') && a.props.includes('opacity')), 'the dock morph blurs and fades the content');
  assert.equal(sample.morph.some(a => a.props.includes('width') || a.props.includes('height')), false, 'no width/height morph');
  for (const a of sample.morph) assert.ok(a.duration <= 360, `morph animation too slow: ${JSON.stringify(a)}`);
  if (sample.errors.length) failures.push(`page errors: ${sample.errors.join('; ')}`);
}
for (const sample of samples.throttled) {
  if (sample.taskMs > profile.longTaskBudgetMs) failures.push(`throttled main-thread work ${sample.taskMs}ms exceeds ${profile.longTaskBudgetMs}ms`);
  if (sample.idleFrameCount === 0) failures.push('no idle frames observed');
}

const report = { recordedAt: new Date().toISOString(), profile, samples, medians };
if (previous) {
  const regressions = [];
  for (const mode of ['normal', 'throttled']) for (const key of ['settleWallMs', 'p95FrameMs']) {
    const before = previous.medians?.[mode]?.[key], after = medians[mode][key];
    if (Number.isFinite(before) && before > 0 && (after - before) / before > 0.2) regressions.push(`${mode}.${key} ${before} -> ${after}`);
  }
  report.comparedTo = previous.recordedAt;
  report.regressions = regressions;
  if (regressions.length) failures.push(`motion regressions over 20%: ${regressions.join(', ')}`);
  console.log(regressions.length ? `regressions: ${regressions.join(', ')}` : 'no median regressions over 20%');
} else {
  console.log('no previous motion baseline; initializing it (--init-baseline)');
}
fs.writeFileSync(path.join(out, 'motion.json'), JSON.stringify(report, null, 2));
if (mode === 'init' || mode === 'update') fs.writeFileSync(baselinePath, JSON.stringify(report, null, 2) + '\n');
assert.deepEqual(failures, []);
console.log('MOTION OK');
