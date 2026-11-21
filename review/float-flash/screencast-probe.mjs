// Probe: does CDP Page.startScreencast deliver frames in this environment?
// Variant A: playwright-managed launch. Variant B: self-launched chrome via
// --remote-debugging-port + connectOverCDP. Page: rAF color toggler.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const HTML = `<!doctype html><html><body style="margin:0"><div id=a style="width:200px;height:200px;background:#f00"></div>
<script>let i=0;const d=document.getElementById('a');(function loop(){i++;d.style.background=(i%2)?'#0f0':'#f00';d.textContent='tick '+i;requestAnimationFrame(loop);})();</script></body></html>`;
const URL_ = 'data:text/html;base64,' + Buffer.from(HTML).toString('base64');

async function probe(label, getPage) {
  let frames = 0, first = null, last = 0;
  const { page, cleanup } = await getPage();
  await page.goto(URL_);
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', ev => {
    frames++; last = Date.now(); if (!first) first = last;
    cdp.send('Page.screencastFrameAck', { frameNumber: ev.frameNumber }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
  await page.waitForTimeout(2500);
  await cdp.send('Page.stopScreencast');
  console.log(`${label}: frames=${frames} span=${first ? last - first : '-'}ms`);
  await cleanup();
}

await probe('A playwright-launch', async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 } });
  return { page: await ctx.newPage(), cleanup: () => browser.close() };
});

await probe('B self-launch connectOverCDP', async () => {
  const uddir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffprobe-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--no-sandbox', `--user-data-dir=${uddir}`, '--window-size=1280,960', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let port = null;
  await new Promise(res => {
    const onData = b => {
      const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(b.toString());
      if (m) { port = m[1]; proc.stderr.off('data', onData); res(); }
    };
    proc.stderr.on('data', onData);
    proc.stdout.on('data', onData);
  });
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0] || await browser.newContext({ viewport: { width: 1280, height: 960 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 960 });
  return { page, cleanup: async () => { await browser.close(); proc.kill('SIGKILL'); } };
});
process.exit(0);
