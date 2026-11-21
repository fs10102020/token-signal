// Probe 5: which step collapses the viewport in self-launched headless chrome?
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
const state = async label => {
  const p = await page.evaluate(() => `${innerWidth}x${innerHeight} cw=${document.documentElement.clientWidth} wide=${matchMedia('(min-width: 761px) and (min-aspect-ratio: 4/3)').matches}`);
  console.log(`${label}: ${p}`);
};
try { if (ctx.pages()[0]) await ctx.pages()[0].close(); } catch {}
const page = await ctx.newPage();
await state('after newPage');
await page.setViewportSize({ width: 1280, height: 960 });
await state('after setViewportSize');
await page.goto('http://127.0.0.1:3281/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await state('after goto');
await page.waitForTimeout(300);
await state('after 300ms');
const cdpA = await ctx.newCDPSession(page);
await state('after newCDPSession A');
const r1 = await cdpA.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 1200, y: 800, width: 74, height: 160, scale: 1 } });
await state(`after clip capture (${r1.data.length} b)`);
const cdpB = await ctx.newCDPSession(page);
await state('after newCDPSession B');
const r2 = await cdpB.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
await state(`after FULL capture (${r2.data.length} b)`);
await page.waitForTimeout(400);
await state('after 400ms');
await page.locator('#stats-handle').focus().catch(e => console.log('focus err', e.message.split('\n')[0]));
await state('after focus');
await page.keyboard.press('End');
await page.waitForTimeout(600);
await state('after End + 600ms');
console.log('docked =', await page.evaluate(() => document.documentElement.dataset.statsDocked || null));
await browser.close(); proc.kill('SIGKILL');
process.exit(0);
