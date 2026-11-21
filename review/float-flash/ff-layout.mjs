// Layout probe: what does #stats look like inside the docked pill in Firefox
// (pinned flash state), and what is under the pointer at the pill centre?
import { firefox } from 'playwright';

const URL = 'http://127.0.0.1:3281/';
const browser = await firefox.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 }, reducedMotion: 'no-preference' });
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => { const s = document.querySelector('#stats .stat strong'); return s && s.textContent && s.textContent !== '—'; }, null, { timeout: 20000 });
await page.locator('#stats-handle').focus();
await page.keyboard.press('End');
await page.waitForTimeout(700);

const info = await page.evaluate(() => {
  const R = el => { const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
  const card = document.querySelector('#stats-card'), stats = document.querySelector('#stats');
  const cells = [...document.querySelectorAll('#stats .stat')].map(R);
  const labels = [...document.querySelectorAll('#stats .stat .stat-label')].map(R);
  const strongs = [...document.querySelectorAll('#stats .stat strong')].map(R);
  const cs = getComputedStyle(stats);
  const cRect = R(card);
  const pts = [
    { x: cRect.x + cRect.w / 2, y: cRect.y + cRect.h / 2 },
    { x: cRect.x + 10, y: cRect.y + 20 },
    { x: cRect.x + 20, y: cRect.y + 56 },
    { x: cRect.x + 30, y: cRect.y + 90 }
  ].map(p => { const el = document.elementFromPoint(p.x, p.y); return { pt: p, tag: el ? (el.id || el.className || el.tagName) : 'none' }; });
  return {
    card: cRect, stats: R(stats), cw: getComputedStyle(card).width, so: cs.opacity, sv: cs.visibility,
    display: cs.display, cols: cs.gridTemplateColumns,
    cells, labels: labels.slice(0, 2), strongs: strongs.slice(0, 2),
    clientW: document.documentElement.clientWidth, hit: pts
  };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
process.exit(0);
