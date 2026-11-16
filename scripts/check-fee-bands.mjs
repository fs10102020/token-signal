// Fee-band allowance views: the $0–$30 / >$30–$100 / >$100–$300 selector on
// the allowance panel filters exactly per upstream's allowance-fee-bands
// config, with inclusive lower/top edges, and the undivided view restores the
// full list. Boundary membership is asserted both as pure model math and
// through the rendered panel.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,selectRows,costOf,allowanceOf,inFeeBand,FEE_BANDS,defaults,stateFromURL,queryFor} from '../model.js';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: this box runs the desktop app
// that hosts the agent, so a 5s default turns contention into a crash. Assertions are
// unchanged; only how long they wait for the DOM to catch up.
const slowExpect=expect.configure({timeout:20000});
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-fee-bands';
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
try{
  // 1. Boundaries per the upstream config: $30 closes the first band, $100 the
  // second, $300 the third; fees outside every band belong to no band.
  assert.deepEqual(FEE_BANDS.map(b=>[b.id,b.min,b.max,b.minInclusive,b.maxInclusive]),[
    ['0-30',0,30,true,true],
    ['30-100',30,100,false,true],
    ['100-300',100,300,false,true],
  ]);
  for(const [fee,id] of [[0,'0-30'],[29.99,'0-30'],[30,'0-30'],[30.0001,'30-100'],[99.99,'30-100'],[100,'30-100'],[100.0001,'100-300'],[299.99,'100-300'],[300,'100-300']]){
    for(const band of FEE_BANDS)assert.equal(inFeeBand(fee,band.id),band.id===id,`$${fee} in ${band.id}`);
  }
  assert.equal(inFeeBand(300.01,'100-300'),false);
  assert.equal(inFeeBand(300.01,'all'),true);
  assert.equal(inFeeBand(30,'all'),true);
  assert.equal(inFeeBand(null,'0-30'),false);
  assert.equal(stateFromURL('?feeBand=wrong').feeBand,'all');
  assert.equal(stateFromURL('?feeBand=100-300').feeBand,'100-300');
  assert.deepEqual(stateFromURL(queryFor({...defaults,feeBand:'30-100'})).feeBand,'30-100');
  assert.ok(!queryFor({...defaults}).includes('feeBand'),'the default band stays out of share URLs');
  ok('Band membership is inclusive at $30/$100/$300 and the state round-trips through URLs');

  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/'))errors.push(`${r.status()} ${r.url()}`)});
  const data=await (await context.request.get(base+'/data/points.json')).json();
  const meta=await (await context.request.get(base+'/data/meta.json')).json();
  const all=normalize(data,meta);
  const expectedRows=s=>{
    const metric=p=>s.bars==='allowance'?allowanceOf(p,s):1e6/costOf(p,s);
    return selectRows(all,s).rows
      .filter(p=>inFeeBand(p.price_usd,s.feeBand))
      .filter(p=>Number.isFinite(metric(p))&&metric(p)>0)
      .sort((a,b)=>metric(b)-metric(a)||a.price_usd-b.price_usd||a.id.localeCompare(b.id));
  };
  const titles=async()=>(await p.locator('.bar-row').evaluateAll(els=>els.map(el=>el.title)));
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);

  // 2. The selector renders beside the allowance panel with Undivided selected
  // by default and every band press re-rendering the list from the data.
  const bands=p.locator('[data-fee-band]');
  assert.equal(await bands.count(),4,'four band options: undivided plus three fee bands');
  assert.equal(await p.locator('[data-fee-band="all"]').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('[data-fee-band]').first().textContent(),'All fees');
  for(const band of ['0-30','30-100','100-300']){
    const spec=FEE_BANDS.find(b=>b.id===band);
    const chip=(await p.locator(`[data-fee-band="${band}"]`).textContent()).trim();
    assert.equal(chip,spec.label,`${band} chip label`);
    assert.equal(chip.startsWith('>'),band!=='0-30',`${band} keeps the > prefix on open-low bands only`);
  }
  // The band note is the accessible description of every chip, so a screen
  // reader announces the band scope (including the unbanded >$300 tail) when a
  // chip takes focus. The U1 decision made this the fee-vocabulary mechanism.
  for(const band of ['all','0-30','30-100','100-300']){
    assert.equal(await p.locator(`[data-fee-band="${band}"]`).getAttribute('aria-describedby'),'bar-note',`${band} chip is described by the band note`);
  }
  assert.ok((await p.locator('#bar-note').textContent()).trim().length>0,'#bar-note exists and carries text to describe the chips');
  ok('Selector renders four options with the undivided view active by default');

  for(const band of ['0-30','30-100','100-300']){
    await p.locator(`[data-fee-band="${band}"]`).click();
    await slowExpect(p.locator(`[data-fee-band="${band}"]`)).toHaveAttribute('aria-pressed','true');
    await slowExpect(p.locator('[data-fee-band="all"]')).toHaveAttribute('aria-pressed','false');
    const expected=expectedRows({...defaults,feeBand:band});
    const shown=await titles();
    assert.equal(shown.length,Math.min(5,expected.length),`${band} bar count`);
    assert.deepEqual(shown,expected.slice(0,5).map(x=>`${x.display} · ${x.plan}`),`${band} bars follow the band-filtered ranking`);
    assert.ok(!shown.some(t=>{const fee=Number((all.find(x=>`${x.display} · ${x.plan}`===t)||{}).price_usd);return !inFeeBand(fee,band)}),`${band} never shows a fee outside the band`);
    await slowExpect(p.locator('#bar-note')).toContainText(band==='0-30'?'$0–$30':`>$${band.split('-')[0]}`);
    assert.match(p.url(),new RegExp(`feeBand=${band}`),'the active band is shareable');
  }
  assert.match(await p.locator('#bar-note').textContent(),/\$300/,'the band note states that fees above $300 are unbanded');
  ok('Every band filters the allowance list to its inclusive fee range and notes it');

  // 3. The undivided option restores the full ranking, and a band with no
  // matching offers explains itself instead of showing a stale list.
  await p.locator('[data-fee-band="all"]').click();
  const restored=expectedRows({...defaults,feeBand:'all'});
  assert.deepEqual(await titles(),restored.slice(0,5).map(x=>`${x.display} · ${x.plan}`));
  assert.ok(await p.locator('[data-fee-band="all"]').getAttribute('aria-pressed')==='true');
  await p.goto(base+'?feeBand=100-300&priceMax=30');
  await slowExpect(p.locator('[data-fee-band="100-300"]')).toHaveAttribute('aria-pressed','true');
  await slowExpect(p.locator('#bars')).toContainText(FEE_BANDS.find(b=>b.id==='100-300').label);
  ok('Undivided restores the full list and an empty band explains itself');

  // 4. A direct link with the band set lands on the filtered panel; the
  // allowance tab keeps the same band while switching measures.
  await p.goto(base+'?feeBand=0-30');
  await slowExpect(p.locator('.bar-row')).toHaveCount(Math.min(5,expectedRows({...defaults,feeBand:'0-30'}).length));
  await p.locator('[data-bars="allowance"]').click();
  await slowExpect(p.locator('[data-fee-band="0-30"]')).toHaveAttribute('aria-pressed','true');
  assert.deepEqual(await titles(),expectedRows({...defaults,feeBand:'0-30',bars:'allowance'}).slice(0,5).map(x=>`${x.display} · ${x.plan}`));
  ok('Shared links and the allowance measure both keep the active band');

  // 5. Fee chips right-align to the panel edge at desktop and phone widths:
  // the trailing chip's right edge lands on the header's content edge (the
  // same 16px inset the header reserves via its own padding, where the tabs
  // end). The row container spans margin-to-margin, so the chip edge is the
  // geometry an alignment declaration actually moves.
  for (const w of [1440, 390]) {
    await p.setViewportSize({width: w, height: 900});
    await p.goto(base + '?bars=allowance');
    await p.waitForSelector('.bar-row');
    const g = await p.evaluate(() => {
      const chips = [...document.querySelectorAll('.efficiency-panel .fee-bands .fee-band')].map(c => c.getBoundingClientRect().right);
      const head = document.querySelector('.efficiency-panel .panel-header');
      return {dr: Math.max(...chips), hr: head.getBoundingClientRect().right - parseFloat(getComputedStyle(head).paddingRight)};
    });
    assert.ok(Math.abs(g.dr - g.hr) <= 2, JSON.stringify({w, g}));
  }
  ok('Fee chips right-align to the panel edge at desktop and phone widths');

  assert.deepEqual(errors,[]);ok('No page errors or failed first-party requests');
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
