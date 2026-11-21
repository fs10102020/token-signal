// Probe 2: get a continuous CDP screencast stream out of headless chrome.
// Tries flag sets + capture params against a constantly-changing page.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const HTML = `<!doctype html><html><body style="margin:0"><div id=a style="width:300px;height:300px;background:#f00;font:40px sans-serif"></div>
<script>let i=0;const d=document.getElementById('a');(function loop(){i++;d.style.background=(i%2)?'#0f0':'#f00';d.textContent='tick '+i;requestAnimationFrame(loop);})();</script></body></html>`;
const URL_ = 'data:text/html;base64,' + Buffer.from(HTML).toString('base64');

async function run(label, extraFlags, castOpts) {
  const uddir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffprobe-'));
  const args = ['--headless=new', '--remote-debugging-port=0', '--no-sandbox', `--user-data-dir=${uddir}`, '--window-size=1280,960', ...extraFlags, 'about:blank'];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let port = null;
  await new Promise(res => {
    const onData = b => { const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(b.toString()); if (m) { port = m[1]; proc.stderr.off('data', onData); res(); } };
    proc.stderr.on('data', onData); proc.stdout.on('data', onData);
  });
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.goto(URL_);
  const cdp = await ctx.newCDPSession(page);
  let frames = 0, stamps = [];
  cdp.on('Page.screencastFrame', ev => {
    frames++; stamps.push(ev.metadata && ev.metadata.timestamp);
    cdp.send('Page.screencastFrameAck', { frameNumber: ev.frameNumber }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', Object.assign({ format: 'jpeg', quality: 80, everyNthFrame: 1 }, castOpts || {}));
  await page.waitForTimeout(2000);
  await cdp.send('Page.stopScreencast');
  const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * 1000));
  console.log(`${label}: frames=${frames} gaps(ms)=${gaps.slice(0, 20).join(',')}`);
  await browser.close(); proc.kill('SIGKILL');
}

const THROTTLE = ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion,IntensiveWakeUpThrottling'];
await run('C no-vsync flags', [...THROTTLE, '--disable-gpu-vsync', '--disable-frame-rate-limit'], null);
await run('D + swiftshader', [...THROTTLE, '--disable-gpu-vsync', '--disable-frame-rate-limit', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], null);
await run('E small frames', [...THROTTLE, '--disable-gpu-vsync', '--disable-frame-rate-limit'], { maxWidth: 480, maxHeight: 360 });
process.exit(0);
