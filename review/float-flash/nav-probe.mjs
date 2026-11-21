// Probe 3: why does self-launched chrome not reach 'load' on 127.0.0.1:3281?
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
console.log('chrome up on port', port, 'proxy env:', JSON.stringify({ http: process.env.http_proxy, https: process.env.https_proxy, no: process.env.no_proxy }));
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const ctx = browser.contexts()[0];
const page = ctx.pages()[0] || await ctx.newPage();
page.on('requestfailed', r => console.log('FAILED:', r.url().slice(0, 100), r.failure() && r.failure().errorText));
try {
  await page.goto('http://127.0.0.1:3281/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  console.log('domcontentloaded ok');
  for (const wait of [1000, 3000, 6000]) {
    await page.waitForTimeout(wait === 1000 ? 1000 : wait - (wait === 3000 ? 1000 : 3000));
    console.log(`after ~${wait}ms: readyState=${await page.evaluate(() => document.readyState)}`);
  }
  const s = await page.evaluate(() => { const el = document.querySelector('#stats .stat strong'); return el ? el.textContent : null; });
  console.log('stats first value:', s);
} catch (e) { console.log('ERR', e.message); }
await browser.close(); proc.kill('SIGKILL');
process.exit(0);
