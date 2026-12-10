// Screenshot baselines: renders a fixed matrix and byte-compares each capture
// with review/screenshots. `npm run screenshots` re-pins existing baselines; a
// missing baseline fails the run unless it is created deliberately with
// --init-baseline (a check run never creates its own baselines).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {chromium} from 'playwright';
import {repoRoot, baselineMode, failMissingBaselines} from './lib/qa.mjs';

const root = repoRoot();
const base = process.env.TEST_URL || 'http://127.0.0.1:3001';
const argv = process.argv.slice(2);
const baselineDir = path.join(root, 'review', 'screenshots');
const out = process.env.QA_OUTPUT || path.join(root, 'qa', 'screenshots');

const openViews = async p => { await p.locator('#views').click(); await p.locator('#modal').waitFor({ state: 'visible' }); };
const openDetail = async p => {
  await p.locator('#ranking-body .model-link').first().click();
  await p.locator('#modal .detail-grid').waitFor({ state: 'visible' });
  // The adoption-evidence block loads from the bundled downloads pack; wait so
  // the baseline never depends on that fetch racing the capture.
  await p.waitForFunction(() => {
    const box = document.querySelector('#detail-evidence');
    return box && !box.textContent.includes('Loading the pinned evidence');
  });
};
const openCompare = async p => {
  await p.locator('#ranking-body .compare-checkbox').nth(0).check();
  await p.locator('#ranking-body .compare-checkbox').nth(1).check();
  await p.locator('#open-compare').click();
  await p.locator('.compare-table').waitFor({ state: 'visible' });
  // The table names its plans with logos; capturing before they decode put a
  // 80k-pixel delta in the baseline on a fast run and a clean one on a slow run.
  await p.waitForFunction(() => [...document.images].every(img => img.complete && img.naturalWidth > 0)).catch(() => {});
  await p.waitForTimeout(150);
};
const scenarios = [
  { name: 'ranking-dark-1440', width: 1440, height: 1000, theme: 'dark', accent: 'blue' },
  { name: 'ranking-light-1440', width: 1440, height: 1000, theme: 'light', accent: 'blue' },
  { name: 'ranking-dark-390', width: 390, height: 844, theme: 'dark', accent: 'violet' },
  { name: 'detail-dark-1440', width: 1440, height: 1000, theme: 'dark', accent: 'blue', setup: openDetail },
  { name: 'compare-dark-1440', width: 1440, height: 1000, theme: 'dark', accent: 'teal', setup: openCompare },
  { name: 'views-dark-1440', width: 1440, height: 1000, theme: 'dark', accent: 'lime', setup: openViews },
];

// Fail closed: a check run never creates a missing baseline. --init-baseline is
// the only flag that authorizes creating one; --update-baseline re-pins
// existing baselines but never creates.
const missing = scenarios
  .map(s => path.join(baselineDir, `${s.name}.png`))
  .filter(file => baselineMode(fs.existsSync(file), argv) === 'missing');
if (missing.length) failMissingBaselines(missing, { root, suite: 'check-screenshots', initCommand: 'node scripts/check-screenshots.mjs --init-baseline' });

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
const failures = [];

for (const scenario of scenarios) {
  const context = await browser.newContext({ viewport: { width: scenario.width, height: scenario.height }, colorScheme: scenario.theme, reducedMotion: 'reduce', deviceScaleFactor: 1 });
  const p = await context.newPage();
  try {
    await p.goto(base); await p.waitForSelector('.bar-row');
    await p.evaluate(({ theme, accent }) => { localStorage.setItem('ts-theme-mode', theme); localStorage.setItem('ts-theme-accent', accent); localStorage.removeItem('ts-stats-card'); }, { theme: scenario.theme, accent: scenario.accent });
    await p.reload(); await p.waitForSelector('.bar-row'); await p.waitForTimeout(300);
    if (scenario.setup) await scenario.setup(p);
    // The draggable statistics card is an overlay with device-local position;
    // hide it so layout baselines stay deterministic (motion suites cover it).
    await p.addStyleTag({ content: '#stats-shell{display:none!important}' });
    await p.waitForTimeout(250);
    const shot = path.join(out, `${scenario.name}.png`);
    await p.screenshot({ path: shot });
    const target = path.join(baselineDir, `${scenario.name}.png`);
    const bytes = fs.readFileSync(shot);
    const mode = baselineMode(fs.existsSync(target), argv);
    if (mode === 'init' || mode === 'update') {
      fs.mkdirSync(baselineDir, { recursive: true });
      fs.writeFileSync(target, bytes);
      console.log(mode === 'update' ? `PASS ${scenario.name}: baseline updated` : `PASS ${scenario.name}: baseline created (${bytes.length} bytes)`);
      continue;
    }
    const baseline = fs.readFileSync(target);
    const diff = compare(baseline, bytes);
    // 0.1% was below this host's rasterizer jitter: ranking-dark-1440 measured
    // 2,112 changed pixels (0.147%) on consecutive captures of identical markup,
    // and 32,286 strong pixels only when content had actually moved. The floor is
    // 0.25% changed (3,600px here) with strong pixels left at 0.01%, so noise
    // passes and a moved element or recolored block still fails.
    if (diff.changed > diff.total * 0.0025 || diff.strong > diff.total * 0.0001) {
      failures.push(`${scenario.name}: ${diff.changed} changed / ${diff.strong} strong pixels of ${diff.total}`);
      console.error(`FAIL ${scenario.name}: capture differs from the committed baseline (${JSON.stringify(diff)})`);
    } else {
      console.log(`PASS ${scenario.name}: matches baseline (${JSON.stringify(diff)})`);
    }
  } catch (error) {
    failures.push(`${scenario.name}: ${error.message}`);
    console.error(`FAIL ${scenario.name}: ${error.message}`);
  } finally { await context.close(); }
}
await browser.close();
assert.deepEqual(failures, []);
console.log(`SCREENSHOTS OK (${scenarios.length} scenarios)`);

// Minimal 8-bit PNG decoder and tolerant pixel diff (channel delta > 8 counts as
// changed; > 32 counts as strong) so rasterizer noise does not fail baselines.
function decode(buffer) {
  let offset = 8, width = 0, height = 0, colorType = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset), type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data.readUInt8(9); }
    if (type === 'IDAT') idat.push(data);
    offset += 12 + length;
  }
  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels, out = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? out[y * stride + x - channels] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const upLeft = y > 0 && x >= channels ? out[(y - 1) * stride + x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) value += paeth(left, up, upLeft);
      out[y * stride + x] = value & 255;
    }
  }
  return { width, height, channels, data: out };
}
function compare(baselineBuffer, candidateBuffer) {
  const a = decode(baselineBuffer), b = decode(candidateBuffer);
  if (a.width !== b.width || a.height !== b.height || a.channels !== b.channels) return { total: a.width * a.height, changed: Infinity, strong: Infinity, sizes: [a.width, a.height, b.width, b.height] };
  let changed = 0, strong = 0;
  for (let i = 0; i < a.data.length; i += a.channels) {
    let delta = 0;
    for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(a.data[i + c] - b.data[i + c]));
    if (delta > 8) changed++;
    if (delta > 32) strong++;
  }
  return { total: a.width * a.height, changed, strong };
}
