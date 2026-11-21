// Firefox site probe: run the real hide (End key + drag) on the real site in
// Playwright Firefox and record whether #stats opacity RESTARTS from ~1 after
// the morph cleanup (the transition-restart the Chromium build never does).
// Sampler: rAF + 10ms interval (Firefox headless rAF starves when idle).
import { firefox } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = 'http://127.0.0.1:3281/';
const OUT = path.resolve('review/float-flash/runs');

const INSTALL = `(() => {
  window.__flash = { samples: [], mutations: [], animLog: [], stop: false, trigger: null };
  const $ = s => document.querySelector(s);
  const shell = $('#stats-shell');
  const short = s => String(s == null ? '' : s).slice(0, 120);
  const rec = o => { o.t = performance.now(); window.__flash.mutations.push(o); };
  new MutationObserver(list => { for (const m of list) {
    if (m.type === 'attributes') rec({ k: 'attr', tgt: (m.target.id || m.target.className || m.target.tagName), attr: m.attributeName, old: short(m.oldValue), now: short(m.target.getAttribute(m.attributeName)) });
  }}).observe(shell, { attributes: true, attributeFilter: ['class', 'style'], subtree: true, attributeOldValue: true });
  new MutationObserver(list => { for (const m of list) rec({ k: 'html', attr: m.attributeName, now: short(m.target.getAttribute(m.attributeName)) }); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-stats-docked', 'data-stats-ready'] });
  const card = $('#stats-card'), stats = $('#stats'), handle = $('#stats-handle'), dock = $('#stats-dock');
  const snap = src => {
    if (window.__flash.stop) return;
    const t = performance.now();
    try {
      const sc = getComputedStyle(stats), hc = getComputedStyle(handle), cc = getComputedStyle(card);
      let anims = [];
      try {
        const list = stats.getAnimations();
        anims = list.map(a => (a instanceof CSSTransition ? 'T:' + a.transitionProperty : 'A') + ':' + Math.round(a.currentTime || 0));
        // The moment the post-cleanup restart transitions appear, slow BOTH
        // (opacity AND the visibility flip that gates the paint window) so the
        // flash stretches and external screenshot polling can catch it.
        if (!window.__flash.slowedT) for (const a of list) {
          if (a instanceof CSSTransition && (a.transitionProperty === 'opacity' || a.transitionProperty === 'visibility') && a.currentTime < 40 && a.playState === 'running') {
            try { a.updatePlaybackRate(0.02); window.__flash.slowedT = (window.__flash.slowedT || 0) + 1; window.__flash.slowedAt = performance.now(); } catch (e) {}
          }
        }
        // After slowing, freeze both transitions mid-fade (pause) so a capture
        // taken later reflects a stationary half-faded state.
        if (window.__flash.slowedT && !window.__flash.pausedT && performance.now() - (window.__flash.slowedAt || 0) > 1200) {
          const sc = getComputedStyle(stats);
          const frozen = { op: sc.opacity, vis: sc.visibility };
          for (const a of list) {
            if (a instanceof CSSTransition && (a.transitionProperty === 'opacity' || a.transitionProperty === 'visibility')) {
              try { a.pause(); } catch (e) {}
            }
          }
          // Pin the frozen engine-held state as STATIC styles so the screenshot
          // pipeline (which bypasses running transitions) renders what the flash
          // frame paints: same computed opacity/visibility, no transition.
          try {
            stats.style.transition = 'none';
            stats.style.opacity = frozen.op;
            stats.style.visibility = frozen.vis;
            window.__flash.frozenState = frozen;
          } catch (e) {}
          window.__flash.pausedT = true;
        }
      } catch {}
      window.__flash.samples.push({ t, src, cw: cc.width, so: sc.opacity, sv: sc.visibility, ho: hc.opacity, hv: hc.visibility, a: anims });
    } catch (e) {}
  };
  const raf = () => { snap('r'); if (!window.__flash.stop) requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  window.__flash.iv = setInterval(() => snap('i'), 10);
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

async function oneRun(mode, dx) {
  const browser = await firefox.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => { const s = document.querySelector('#stats .stat strong'); return s && s.textContent && s.textContent !== '—'; }, null, { timeout: 20000 });
  await page.evaluate(INSTALL);
  // Slow the animation clock so the restart transition (0.1s) stretches to ~2s
  // and the slow page.screenshot polling can land inside the flash window.
  if (process.env.FF_RATE) await page.evaluate(r => { try { document.timeline.playbackRate = r; } catch (e) {} }, parseFloat(process.env.FF_RATE));
  await page.evaluate(() => { window.__flash.trigger = performance.now(); });

  // Screenshot polling (clip supported; unlike CDP clip it must not resize the viewport).
  const cb = await page.evaluate(() => { const b = document.querySelector('#stats-card').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  const shots = [];
  let stop = false;
  const cap = (async () => {
    while (!stop) {
      const t0 = Date.now();
      try { const b = await page.screenshot({ type: 'jpeg', quality: 80, animations: 'allow', clip: { x: Math.max(0, 1265 - 46 - 14), y: Math.max(0, cb.y - 14), width: 68, height: cb.h + 28 } }); shots.push({ t: t0, b }); } catch (e) { break; }
      const dt = 30 - (Date.now() - t0); if (dt > 0) await new Promise(r => setTimeout(r, dt));
    }
  })();

  if (mode === 'end') {
    await page.locator('#stats-handle').focus();
    await page.keyboard.press('End');
  } else {
    const hb = await page.locator('#stats-handle').boundingBox();
    const hx = hb.x + hb.width / 2, hy = hb.y + hb.height / 2;
    await page.mouse.move(hx, hy);
    await page.mouse.down();
    for (let i = 1; i <= 24; i++) { await page.mouse.move(hx + dx * i / 24, hy); await page.waitForTimeout(8); }
    await page.mouse.up();
  }
  const factor = process.env.FF_RATE ? parseFloat(process.env.FF_RATE) : 1;
  await page.waitForTimeout(process.env.FF_WAIT ? parseInt(process.env.FF_WAIT, 10) : Math.round(1600 / factor));
  stop = true; await cap;

  await page.evaluate(() => { window.__flash.stop = true; clearInterval(window.__flash.iv); });
  const flash = JSON.parse(await page.evaluate(() => JSON.stringify(window.__flash)));
  const rects = await page.evaluate(() => ({
    docked: document.documentElement.dataset.statsDocked || null,
    card: (() => { const b = document.querySelector('#stats-card').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()
  }));

  const tag = (mode === 'end' ? 'ff-end' : `ff-drag-${dx}`) + (process.env.FF_RATE ? '-slow' : '') + '-01';
  const dir = path.join(OUT, tag);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'pill'), { recursive: true });
  shots.forEach((s, i) => fs.writeFileSync(path.join(dir, 'pill', `s${String(i).padStart(4, '0')}.jpg`), s.b));
  fs.writeFileSync(path.join(dir, 'pill-index.json'), JSON.stringify(shots.map(s => s.t)));
  fs.writeFileSync(path.join(dir, 'samples.json'), JSON.stringify(flash.samples));
  fs.writeFileSync(path.join(dir, 'mutations.json'), JSON.stringify(flash.mutations));
  fs.writeFileSync(path.join(dir, 'animlog.json'), JSON.stringify(flash.animLog));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ scenario: tag, mode, dx, rects, shots: shots.length }));

  const mr = [...flash.mutations].reverse().find(m => m.k === 'attr' && m.attr === 'class' && String(m.old).indexOf('morphing') >= 0 && String(m.now).indexOf('morphing') < 0);
  const end = mr ? mr.t : null;
  console.log(`\n=== ${tag}: ${shots.length} shots, ${flash.samples.length} samples; docked=${rects.docked}; morphEnd=${end ? Math.round(end - flash.trigger) + 'ms after trigger' : 'NONE'}`);
  if (end != null) {
    for (const s of flash.samples.filter(s => s.t >= end - 60 && s.t <= end + 400))
      console.log(`  t${Math.round(s.t - end) >= 0 ? '+' : ''}${Math.round(s.t - end)}ms(${s.src}) cw=${s.cw} so=${s.so} sv=${s.sv} ho=${s.ho} a=[${s.a.join('|')}]`);
  }
  await browser.close();
}

if (process.env.FF_DRAG) { await oneRun('drag', 400); } else { await oneRun('end', 0); }
process.exit(0);
