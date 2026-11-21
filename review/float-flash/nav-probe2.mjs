// Probe 4: navigate by startup arg + via context.newPage() in self-launched chrome.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const uddir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffprobe-'));
const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--no-sandbox', `--user-data-dir=${uddir}`, '--window-size=1280,960', 'http://127.0.0.1:3281/'], { stdio: ['ignore', 'pipe', 'pipe'] });
let port = null;
await new Promise(res => {
  const onData = b => { const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(b.toString()); if (m) { port = m[1]; proc.stderr.off('data', onData); res(); } };
  proc.stderr.on('data', onData); proc.stdout.on('data', onData);
});
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const ctx = browser.contexts()[0];
console.log('initial pages:', ctx.pages().length);
for (const [i, p] of ctx.pages().entries()) {
  try { console.log(`page${i} url=${p.url()} readyState=`, await p.evaluate(() => document.readyState)); }
  catch (e) { console.log(`page${i} url=${p.url()} ERR ${e.message.split('\n')[0]}`); }
}
const page = await ctx.newPage();
try {
  await page.goto('http://127.0.0.1:3281/', { waitUntil: 'domcontentloaded', timeout: 15000 });
  console.log('newPage goto ok, readyState=', await page.evaluate(() => document.readyState));
} catch (e) { console.log('newPage goto ERR', e.message.split('\n')[0]); }
await browser.close(); proc.kill('SIGKILL');
process.exit(0);
