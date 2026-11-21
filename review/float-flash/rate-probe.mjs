// Probe 8: does document.timeline.playbackRate slow CSS transitions and WAAPI here?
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
const out = await page.evaluate(async () => {
  const results = {};
  results.timelinePR_set_get = (() => { try { document.timeline.playbackRate = 0.05; return document.timeline.playbackRate; } catch (e) { return 'ERR ' + e.message; } })();
  // WAAPI: 300ms animation at 0.05x should take ~6s
  const el = document.createElement('div');
  document.body.appendChild(el);
  let t0 = performance.now();
  const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' });
  await a.finished;
  results.waapi_300ms_wall = Math.round(performance.now() - t0);
  // CSS transition: 200ms at 0.05x should take ~4s
  el.style.transition = 'opacity 200ms linear';
  t0 = performance.now();
  el.style.opacity = '0.5';
  const done = await new Promise(res => { el.addEventListener('transitionend', res, { once: true }); setTimeout(res, 20000); });
  results.css_200ms_wall = Math.round(performance.now() - t0) + (done ? '' : ' (timeout)');
  document.timeline.playbackRate = 1;
  return results;
});
console.log(JSON.stringify(out, null, 2));
await browser.close(); proc.kill('SIGKILL');
process.exit(0);
