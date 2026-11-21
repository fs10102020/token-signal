// Engine probe v2: does cancelling a fill:forwards WAAPI animation while
// flipping classes in the same microtask restart a CSS opacity transition
// from the underlying value? (Exact hide-completion pattern of app-pip.js.)
// v2 fixes: docked must be an ATTRIBUTE (site: data-stats-docked), and a
// spinner keeps rAF ticking on idle headless pages so samples actually record.
import { chromium, firefox, webkit } from 'playwright';

const PAGE = `<!doctype html><style>
  html { font: 16px sans-serif; }
  #spin { position: fixed; left: 8px; top: 8px; width: 20px; height: 20px; background: red; animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(1turn); } }
  #box { position: fixed; right: 0; top: 100px; width: 640px; height: 110px; border: 1px solid #888; overflow: hidden; background: #fff; }
  #content { font-size: 21px; padding: 8px; }
  html[docked] #box { width: 40px; height: 112px; }
  html[docked] #content { opacity: 0; visibility: hidden; transition: opacity .1s ease, visibility 0s linear .1s; }
  html.morphing #content { opacity: 1; visibility: visible; }
  html.morphing #content { transition: none !important; }
</style><div id="spin"></div><div id="box"><div id="content">1,849 options · $0.32 lowest cost · 74 highest score · $5 lowest fee</div></div>
<script>
  window.__probe = { log: [], maxAfter: 0, transitionSeen: false, cancelAt: null };
  const content = document.getElementById('content');
  document.documentElement.setAttribute('docked', 'right');
  document.documentElement.classList.add('morphing');
  const a = content.animate([{ opacity: 1 }, { opacity: 0.5, offset: 0.55 }, { opacity: 0 }], { duration: 300, fill: 'forwards', easing: 'ease-in' });
  a.finished.then(() => {
    const t0 = performance.now();
    window.__probe.cancelAt = t0;
    a.cancel();                                            // finishMorph cancels anims
    document.documentElement.classList.remove('morphing'); // morphCleanup removes the class
    const sam = () => {
      const c = getComputedStyle(content);
      window.__probe.log.push({ t: Math.round(performance.now() - t0), op: c.opacity, vis: c.visibility });
      const op = parseFloat(c.opacity);
      if (performance.now() - t0 > 25 && op > window.__probe.maxAfter) window.__probe.maxAfter = op;
      try { if (content.getAnimations().some(x => x instanceof CSSTransition && x.transitionProperty === 'opacity')) window.__probe.transitionSeen = true; } catch {}
      if (performance.now() - t0 < 800) requestAnimationFrame(sam);
    };
    requestAnimationFrame(sam);
  });
</script>`;

async function probe(name, launch) {
  let browser;
  try { browser = await launch(); } catch (e) { console.log(`${name}: LAUNCH FAILED ${e.message.split('\n')[0]}`); return; }
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
  await page.goto('data:text/html;base64,' + Buffer.from(PAGE).toString('base64'));
  await page.waitForTimeout(1300);
  const r = await page.evaluate(() => window.__probe);
  const after = r.log.filter(l => l.t > 25);
  console.log(`${name}: cancelAt=${r.cancelAt ? 'fired' : 'NOT FIRED'} maxOpacityAfterCancel=${r.maxAfter} transitionSeen=${r.transitionSeen}`);
  console.log(`  after-cancel: ${after.slice(0, 14).map(l => `${l.t}:${l.op}/${l.vis[0]}`).join('  ')}`);
  await browser.close();
}

await probe('chromium-1243', () => chromium.launch({ executablePath: '/home/frontstreet/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome', headless: true }));
await probe('firefox-1543', () => firefox.launch({ headless: true }));
try { await probe('webkit-2359', () => webkit.launch({ headless: true })); } catch (e) { console.log('webkit probe crashed:', e.message.split('\n')[0]); }
process.exit(0);
