// v2 — Deterministic hunt for the one-frame text flash when the floating stats
// card finishes hiding (drag-to-edge / End-key dock morph completion).
// Diagnosis only: this script never edits the site's source files.
//
// Why no Page.startScreencast: in this environment (playwright-managed launch
// AND self-launched --headless=new chrome, with/without vsync+throttle flags)
// the screencast stream delivers 0-3 frames then stalls the frame pipeline
// (see screencast-probe.mjs / screencast-probe2.mjs results). Instead: dense
// Page.captureScreenshot polling of two hot regions (pill area, pre-hide card
// band) + slow-motion via CDP Animations.setPlaybackRate, which stretches the
// completion window (morph 320ms -> 6.4s; post-cleanup transition 100ms -> 2s)
// so a one-frame flash becomes a multi-second, multi-capture event.
//
// In-page instruments (runtime only, fresh profile per run):
//  - MutationObserver: every class/style/attr change on the shell subtree + <html>
//    data-stats-docked/ready, with performance.now().
//  - rAF sampler: computed styles (card box, #stats, handle, dock) + the CSS
//    transitions running on them, every animation frame.
//  - Element.prototype.animate patch: logs WAAPI creation/finished/cancel times.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const URL = 'http://127.0.0.1:3281/';
const OUT = path.resolve('review/float-flash/runs');

const SCENARIOS = {
  'end-normal':        { mode: 'end',  waitMs: 1700, reps: 3 },
  'drag-deep-normal':  { mode: 'drag', dx: 400, waitMs: 1700, reps: 3 },
  'drag-shallow-normal':{ mode: 'drag', dx: 60, waitMs: 1700, reps: 3 },
  'end-slow':          { mode: 'end',  rate: 0.05, waitMs: 10000, reps: 2 },
  'drag-deep-slow':    { mode: 'drag', dx: 400, rate: 0.05, waitMs: 10000, reps: 2 },
  'drag-shallow-slow': { mode: 'drag', dx: 60,  rate: 0.05, waitMs: 10000, reps: 2 },
  // press End, then press End again mid-morph: second setDocked(same side) takes
  // the non-animated path via stopMorph() — cancels the morph mid-flight.
  'end-double':        { mode: 'end',  doubleAfterMs: 120, waitMs: 1700, reps: 3 },
  'end-throttle':      { mode: 'end',  throttle: 8, waitMs: 5200, reps: 2 },
  'drag-deep-throttle':{ mode: 'drag', dx: 400, throttle: 8, waitMs: 5200, reps: 2 },
  // real GL compositing via SwiftShader: compositor-driven transform/opacity
  // animations, where the finished-uncancelled window behaves differently
  'end-gpu':           { mode: 'end',  gpu: true, waitMs: 1700, reps: 3 },
  'drag-deep-gpu':     { mode: 'drag', dx: 400, gpu: true, waitMs: 1700, reps: 3 },
  // dock, shrink to narrow (deactivate: stats reflow inline at opacity 1), then
  // widen again: activate() restores the pill by setting data-stats-docked +
  // data-stats-ready in ONE task -> predicted opacity 1->0 transition restart
  // inside the pill, on every engine.
  'resize-cycle':      { mode: 'resize-cycle', waitMs: 2600, reps: 3 },
  // heavy jank: drop the morph's final frames so the last style recalc lands
  // mid-fade; the cleanup recalc then sees before-change > 0 -> partial restart
  'end-jank':          { mode: 'end', throttle: 20, waitMs: 8000, reps: 2 },
  // THE divergence repro: real compositor (SwiftShader) + a renderer-main-thread
  // busy-wait during the morph. The shell slide is compositor-driven; the
  // card clip-path and the content fade (carries filter:blur) are main-thread.
  // Janking the main thread lets the compositor park the card while the clip
  // and the fade are stale -> full-size readable text at the parked spot,
  // exactly at hide completion. This matches the owner's report.
  'end-diverge':       { mode: 'end',  gpu: true, jank: 14, waitMs: 2600, reps: 3 },
  'drag-deep-diverge': { mode: 'drag', dx: 400, gpu: true, jank: 14, waitMs: 2600, reps: 3 },
};

const INSTALL = `(() => {
  window.__flash = { samples: [], mutations: [], animLog: [], t0: performance.now(), date0: Date.now(), trigger: null, stop: false, cardBefore: null, pillRect: null };
  const $ = s => document.querySelector(s);
  const shell = $('#stats-shell');
  const short = s => String(s == null ? '' : s).slice(0, 220);
  const rec = o => { o.t = performance.now(); window.__flash.mutations.push(o); };
  new MutationObserver(list => { for (const m of list) {
    if (m.type === 'attributes') rec({ k: 'attr', tgt: (m.target.id || m.target.className || m.target.tagName), attr: m.attributeName, old: short(m.oldValue), now: short(m.target.getAttribute(m.attributeName)) });
    else rec({ k: 'tree', tgt: (m.target.id || m.target.className || m.target.tagName), now: m.addedNodes.length + 'a/' + m.removedNodes.length + 'r' });
  }}).observe(shell, { attributes: true, attributeFilter: ['class','style','aria-expanded','hidden'], attributeOldValue: true, subtree: true, childList: true });
  new MutationObserver(list => { for (const m of list) rec({ k: 'html', attr: m.attributeName, old: short(m.oldValue), now: short(m.target.getAttribute(m.attributeName)) }); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-stats-docked','data-stats-ready'], attributeOldValue: true });
  const card = $('#stats-card'), stats = $('#stats'), handle = $('#stats-handle'), dock = $('#stats-dock');
  const sam = () => {
    if (window.__flash.stop) return;
    const t = performance.now();
    try {
      const cc = getComputedStyle(card), sc = getComputedStyle(stats), hc = getComputedStyle(handle), dc = getComputedStyle(dock);
      let anims = [];
      try {
        anims = stats.getAnimations().concat(card.getAnimations(), handle.getAnimations(), dock.getAnimations())
          .map(a => ({ k: (typeof CSSTransition !== 'undefined' && a instanceof CSSTransition) ? ('T:' + a.transitionProperty) : 'A', cur: Math.round(a.currentTime || 0), st: a.playState }));
      } catch {}
      window.__flash.samples.push({
        t, d: Date.now() - window.__flash.date0,
        iw: innerWidth, ih: innerHeight, cwDoc: document.documentElement.clientWidth,
        cw: cc.width, ch: cc.height, cp: short(cc.clipPath), co: cc.opacity,
        o: short(cc.outlineStyle + '|' + cc.outlineWidth + '|' + cc.outlineColor + '|' + cc.borderColor),
        fv: handle.matches(':focus-visible') ? 1 : 0,
        so: sc.opacity, sv: sc.visibility, sf: short(sc.filter),
        ho: hc.opacity, hv: hc.visibility,
        do: dc.opacity, dv: dc.visibility,
        a: anims
      });
    } catch (e) {}
    requestAnimationFrame(sam);
  };
  requestAnimationFrame(sam);
  const origAnimate = Element.prototype.animate;
  Element.prototype.animate = function (frames, opts) {
    const a = origAnimate.call(this, frames, opts);
    if (this.closest && this.closest('#stats-shell')) {
      const name = this.id || this.className;
      window.__flash.animLog.push({ t: performance.now(), ev: 'created', tgt: name });
      a.finished.then(() => window.__flash.animLog.push({ t: performance.now(), ev: 'finished', tgt: name }))
        .catch(() => window.__flash.animLog.push({ t: performance.now(), ev: 'rejected', tgt: name }));
      const oc = a.cancel.bind(a);
      a.cancel = () => { window.__flash.animLog.push({ t: performance.now(), ev: 'cancel', tgt: name }); oc(); };
    }
    return a;
  };
})()`;

async function launchChrome(extra = []) {
  const uddir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffrun-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--no-sandbox', `--user-data-dir=${uddir}`, '--window-size=1280,960', ...extra, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let port = null;
  await new Promise(res => {
    const onData = b => { const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(b.toString()); if (m) { port = m[1]; proc.stderr.off('data', onData); res(); } };
    proc.stderr.on('data', onData); proc.stdout.on('data', onData);
  });
  return { proc, connect: () => chromium.connectOverCDP(`http://127.0.0.1:${port}`) };
}

async function oneRun(launch, scen, name, tag) {
  const browser = await launch.connect();
  const ctx = browser.contexts()[0];
  try { if (ctx.pages()[0]) await ctx.pages()[0].close(); } catch {}
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 960 });
  // Renderer-main-thread busy-wait harness: while __jank > 0, each rAF callback
  // burns that many ms. The GPU-process compositor keeps presenting.
  if (scen.jank) await page.addInitScript(`
    window.__jank = 0;
    (function jankLoop() {
      const t0 = performance.now();
      while (performance.now() - t0 < (window.__jank || 0)) {}
      requestAnimationFrame(jankLoop);
    })();`);
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => {
    const s = document.querySelector('#stats .stat strong');
    return s && s.textContent && s.textContent !== '—';
  }, null, { timeout: 20000 });

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Page.enable');
  await page.evaluate(INSTALL);
  // CDP Animations.setPlaybackRate is gone in this build; document.timeline
  // playbackRate is the same clock (WAAPI + CSS transitions/animations).
  if (scen.rate) await page.evaluate(r => { document.timeline.playbackRate = r; }, scen.rate);
  if (scen.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: scen.throttle });

  // Pre-compute hot regions: pre-hide card rect and the pill dock target
  // (right dock: x = view.w - 40 - 6; y = card.y for both end and drag paths).
  const geo = await page.evaluate(() => {
    const b = document.querySelector('#stats-card').getBoundingClientRect();
    const cb = { x: b.x, y: b.y, w: b.width, h: b.height };
    const pr = { x: document.documentElement.clientWidth - 40 - 6, y: b.y, w: 40, h: 112 };
    window.__flash.cardBefore = cb; window.__flash.pillRect = pr; window.__flash.trigger = performance.now();
    if (window.__jank !== undefined) window.__jank = window.__jankLevel || 0;
    return { cb, pr };
  });
  if (scen.jank) await page.evaluate(l => { window.__jankLevel = l; window.__jank = l; }, scen.jank);
  const clipPill = { x: Math.max(0, geo.pr.x - 14), y: Math.max(0, geo.pr.y - 14), width: geo.pr.w + 34, height: geo.pr.h + 34, scale: 1 };
  const clipBand = { x: Math.max(0, geo.cb.x - 10), y: Math.max(0, geo.cb.y - 12), width: geo.cb.w + 20, height: geo.cb.h + 24, scale: 1 };

  // Capture: full-frame Page.captureScreenshot only. clip captures RESIZE the
  // emulated viewport on this build (probe: innerWidth collapses to the clip
  // width) which flips the wide media query and kills the morph via
  // deactivate(); with a per-session setDeviceMetricsOverride clips are safe
  // but no faster (~48-66ms per shot either way). Full frames are cropped to
  // pill/band regions afterwards, so nothing is lost.
  const cdpA = await ctx.newCDPSession(page);
  const cdpB = await ctx.newCDPSession(page);
  const shots = { full: [] };
  let stop = false;
  const shoot = async sess => {
    const t0 = Date.now();
    const r = await sess.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    shots.full.push({ t: t0, ms: Date.now() - t0, b: Buffer.from(r.data, 'base64') });
  };
  const loopA = (async () => { while (!stop) { try { await shoot(cdpA); } catch { break; } const dt = 5 - (Date.now() - shots.full[shots.full.length - 1].t); if (dt > 0) await new Promise(r => setTimeout(r, dt)); } })();
  const loopB = (async () => { while (!stop) { try { await shoot(cdpB); } catch { break; } const dt = 25 - (Date.now() - shots.full[shots.full.length - 1].t); if (dt > 0) await new Promise(r => setTimeout(r, dt)); } })();

  if (scen.mode === 'end') {
    await page.locator('#stats-handle').focus();
    await page.keyboard.press('End');
    if (scen.doubleAfterMs) { await page.waitForTimeout(scen.doubleAfterMs); await page.keyboard.press('End'); }
  } else if (scen.mode === 'resize-cycle') {
    await page.locator('#stats-handle').focus();
    await page.keyboard.press('End');
    await page.waitForTimeout(700);
    await page.setViewportSize({ width: 700, height: 960 });   // narrow: deactivate(), stats reflow inline
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: 1280, height: 960 });  // wide: activate() restores the docked pill
  } else {
    const hb = await page.locator('#stats-handle').boundingBox();
    const hx = hb.x + hb.width / 2, hy = hb.y + hb.height / 2;
    await page.mouse.move(hx, hy);
    await page.mouse.down();
    const steps = 24;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(hx + scen.dx * i / steps, hy);
      await page.waitForTimeout(8);
    }
    await page.mouse.up();
  }

  await page.waitForTimeout(scen.waitMs);
  stop = true;
  await Promise.all([loopA, loopB]);
  if (scen.jank) await page.evaluate(() => { window.__jank = 0; });

  await page.evaluate(() => { window.__flash.stop = true; });
  const flash = JSON.parse(await page.evaluate(() => JSON.stringify(window.__flash)));
  const rects = await page.evaluate(() => {
    const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
    return { card: r(document.querySelector('#stats-card')), dock: r(document.querySelector('#stats-dock')),
             docked: document.documentElement.dataset.statsDocked || null, key: localStorage.getItem('ts-stats-card') };
  });

  const dir = path.join(OUT, `${name}-${tag}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'full'), { recursive: true });
  shots.full.forEach((s, i) => fs.writeFileSync(path.join(dir, 'full', `s${String(i).padStart(4, '0')}.jpg`), s.b));
  fs.writeFileSync(path.join(dir, 'full-index.json'), JSON.stringify(shots.full.map(s => ({ t: s.t, ms: s.ms }))));
  fs.writeFileSync(path.join(dir, 'samples.json'), JSON.stringify(flash.samples));
  fs.writeFileSync(path.join(dir, 'mutations.json'), JSON.stringify(flash.mutations));
  fs.writeFileSync(path.join(dir, 'animlog.json'), JSON.stringify(flash.animLog));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({
    scenario: name, mode: scen.mode, dx: scen.dx || null, rate: scen.rate || 1, throttle: scen.throttle || 1,
    doubleAfterMs: scen.doubleAfterMs || null,
    t0: flash.t0, date0: flash.date0, trigger: flash.trigger, cardBefore: flash.cardBefore, pillRect: flash.pillRect,
    rects, fullCount: shots.full.length,
    sampleCount: flash.samples.length, mutationCount: flash.mutations.length
  }, null, 2));

  const morphEnd = [...flash.mutations].reverse().find(m => m.k === 'attr' && m.attr === 'class' && String(m.old).indexOf('morphing') >= 0 && String(m.now).indexOf('morphing') < 0);
  const endT = morphEnd ? morphEnd.t : null;
  console.log(`\n=== ${name}-${tag}: full=${shots.full.length} samples=${flash.samples.length} muts=${flash.mutations.length}`);
  if (endT != null) {
    console.log(`morphing removed at trigger+${Math.round(endT - flash.trigger)}ms`);
    for (const s of flash.samples.filter(s => s.t >= endT - 60 && s.t <= endT + 400))
      console.log(`  t+${Math.round(s.t - endT)}ms cw=${s.cw} so=${(+s.so).toFixed(3)} sv=${s.sv} ho=${(+s.ho).toFixed(3)} do=${(+s.do).toFixed(3)} a=[${s.a.map(x => x.k + ':' + x.st).join('|')}]`);
  } else console.log('NO morphing removal found');
  await browser.close(); launch.proc.kill('SIGKILL');
}

const [name] = process.argv.slice(2);
const scen = SCENARIOS[name];
if (!scen) { console.error('scenarios:', Object.keys(SCENARIOS).join(', ')); process.exit(1); }
for (let i = 1; i <= (scen.reps || 1); i++) {
  const launch = await launchChrome(scen.gpu ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []);
  await oneRun(launch, scen, name, String(i).padStart(2, '0'));
}
process.exit(0);
