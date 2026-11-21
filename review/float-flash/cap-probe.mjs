// Probe 6: looping FULL Page.captureScreenshot — viewport stability + rate.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const uddir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffprobe-'));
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
await page.goto('http://127.0.0.1:3281/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => { const s = document.querySelector('#stats .stat strong'); return s && s.textContent && s.textContent !== '—'; }, null, { timeout: 20000 });
console.log('loaded; iw =', await page.evaluate(() => innerWidth));

const cdpA = await ctx.newCDPSession(page);
const cdpB = await ctx.newCDPSession(page);
let stop = false, nA = 0, nB = 0;
const times = [];
const loop = async (sess, which) => {
  while (!stop) {
    const t0 = Date.now();
    const r = await sess.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    if (which === 'A') { nA++; times.push(Date.now() - t0); } else nB++;
    const dt = 5 - (Date.now() - t0);
    if (dt > 0) await new Promise(r => setTimeout(r, dt));
  }
};
const lA = loop(cdpA, 'A');
const lB = loop(cdpB, 'B');
await page.waitForTimeout(3000);
stop = true;
await Promise.all([lA, lB]);
console.log(`3s with TWO concurrent full-capture loops: A=${nA} B=${nB} shotMs avg=${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1)} min=${Math.min(...times)} max=${Math.max(...times)}`);
console.log('after looping: iw =', await page.evaluate(() => innerWidth), 'wide =', await page.evaluate(() => matchMedia('(min-width: 761px) and (min-aspect-ratio: 4/3)').matches));
await browser.close(); proc.kill('SIGKILL');
process.exit(0);
