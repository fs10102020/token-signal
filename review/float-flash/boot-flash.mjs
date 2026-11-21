// Boot-flash probe: load the page with a docked card already saved (ts-stats-card),
// with the style sampler installed BEFORE app.js runs (addInitScript), and
// record what the docked pill paints in the first second.
// Prediction: activate() sets data-stats-docked + data-stats-ready in one task;
// the first recalc then sees #stats opacity 1 -> 0 and STARTS the rule-1201
// transition (opacity .1s ease) with visibility lingering (0s linear .1s) —
// a ~100ms text fade inside the pill on every load-while-docked.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:3281/';
const OUT = path.resolve('review/float-flash/runs');

const SEED = `(() => {
  localStorage.setItem('ts-stats-card', JSON.stringify({ x: 1234, y: 838, docked: 'right', restore: { x: 628, y: 840 } }));
  window.__flash = { samples: [], mutations: [], stop: false };
  const rec = o => { o.t = performance.now(); window.__flash.mutations.push(o); };
  // documentElement may not exist yet at document-start: retry until it does.
  const startObs = () => {
    try {
      new MutationObserver(list => { for (const m of list) rec({ k: 'html', attr: m.attributeName, now: String(m.target.getAttribute(m.attributeName)).slice(0, 40) }); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-stats-docked', 'data-stats-ready'] });
      return true;
    } catch (e) { return false; }
  };
  if (!startObs()) { const iv = setInterval(() => { if (document.documentElement && startObs()) clearInterval(iv); }, 3); }
  const sam = () => {
    if (window.__flash.stop) return;
    const t = performance.now();
    try {
      const $ = s => document.querySelector(s);
      const stats = $('#stats'), card = $('#stats-card'), handle = $('#stats-handle'), dock = $('#stats-dock');
      if (stats && card) {
        const sc = getComputedStyle(stats), cc = getComputedStyle(card), hc = getComputedStyle(handle), dc = getComputedStyle(dock);
        let anims = [];
        try { anims = stats.getAnimations().map(a => (a instanceof CSSTransition ? 'T:' + a.transitionProperty : 'A') + ':' + a.playState + ':' + Math.round(a.currentTime || 0)); } catch {}
        window.__flash.samples.push({ t, cw: cc.width, so: sc.opacity, sv: sc.visibility, ho: hc.opacity, hv: hc.visibility, do: dc.opacity, dv: dc.visibility, a: anims });
      }
    } catch (e) {}
    requestAnimationFrame(sam);
  };
  requestAnimationFrame(sam);
})()`;

const uddir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffboot-'));
const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--no-sandbox', `--user-data-dir=${uddir}`, '--window-size=1280,960', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
let port = null;
await new Promise(res => {
  const onData = b => { const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(b.toString()); if (m) { port = m[1]; proc.stderr.off('data', onData); res(); } };
  proc.stderr.on('data', onData); proc.stdout.on('data', onData);
});
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const ctx = browser.contexts()[0];
try { if (ctx.pages()[0]) await ctx.pages()[0].close(); } catch {}
const page = await ctx.newPage();
await page.setViewportSize({ width: 1280, height: 960 });
await page.addInitScript(SEED);

console.log('navigating...');
await page.goto(URL, { waitUntil: 'commit', timeout: 30000 });
// Captures must start immediately: the docked-attr flip happens at module init,
// before DOMContentLoaded and long before the data renders.
const shots = [];
let stop = false;
const cdpA = await ctx.newCDPSession(page);
const cdpB = await ctx.newCDPSession(page);
const loop = async sess => { while (!stop) { try { const t0 = Date.now(); const r = await sess.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); shots.push({ t: t0, b: Buffer.from(r.data, 'base64') }); } catch { break; } const dt = 10 - (Date.now() - shots[shots.length - 1].t); if (dt > 0) await new Promise(r => setTimeout(r, dt)); } };
const lA = loop(cdpA), lB = loop(cdpB);
await page.waitForFunction(() => { const s = document.querySelector('#stats .stat strong'); return s && s.textContent && s.textContent !== '—'; }, null, { timeout: 20000 });
console.log('stats populated; capturing');
await page.waitForTimeout(1400);
stop = true;
await Promise.all([lA, lB]);

await page.evaluate(() => { window.__flash.stop = true; });
const flash = JSON.parse(await page.evaluate(() => JSON.stringify(window.__flash)));
const dir = path.join(OUT, 'boot-docked-01');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(path.join(dir, 'full'), { recursive: true });
shots.forEach((s, i) => fs.writeFileSync(path.join(dir, 'full', `s${String(i).padStart(4, '0')}.jpg`), s.b));
fs.writeFileSync(path.join(dir, 'full-index.json'), JSON.stringify(shots.map(s => s.t)));
fs.writeFileSync(path.join(dir, 'samples.json'), JSON.stringify(flash.samples));
fs.writeFileSync(path.join(dir, 'mutations.json'), JSON.stringify(flash.mutations));
fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ scenario: 'boot-docked', pillRect: { x: 1265 - 46, y: 838, w: 40, h: 112 } }));

console.log(`boot-docked: ${shots.length} shots, ${flash.samples.length} samples, ${flash.mutations.length} muts`);
console.log('first 30 samples:');
for (const s of flash.samples.slice(0, 30))
  console.log(`  t=${Math.round(s.t)} cw=${s.cw} so=${(+s.so).toFixed(3)} sv=${s.sv} ho=${(+s.ho).toFixed(3)} do=${(+s.do).toFixed(3)} a=[${s.a.join('|')}]`);
await browser.close(); proc.kill('SIGKILL');
process.exit(0);
