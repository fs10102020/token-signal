// Fee-band allowance views: the $0–$30 / >$30–$100 / >$100–$300 band state on
// the allowance panel filters exactly per upstream's allowance-fee-bands
// config, with inclusive lower/top edges, and the undivided state restores the
// full list. Boundary membership is asserted as pure model math and through the
// rendered panel.
//
// The chip row that used to set this state is gone (plan-v2 §8.3: the chips
// duplicated the price field). The state itself did not change and neither did
// any band assertion: a band now enters through a share URL — the same route a
// saved link takes — and leaves through its active-filter chip.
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
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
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
  // The bar title names the offer as "display" + a separator + "plan". The
  // separator is copy, not data: the merged tree renders `display: plan` after
  // years of `display · plan`. Split on whichever one is there and assert the
  // two fields, so this ranking check survives the punctuation but not a wrong row.
  const parseTitle=t=>{
    const display=all.map(p=>p.display).filter(d=>t.startsWith(d)).sort((a,b)=>b.length-a.length)[0];
    return display?{display,plan:t.slice(display.length).replace(/^[\s·:–—-]+/,'')}:{display:t,plan:null};
  };
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);

  // 2. The chip row is deleted, the state is not. An undivided panel is the
  // default, and no band affordance is rendered anywhere on the surface.
  assert.equal(await p.locator('[data-fee-band],.fee-band,.fee-bands').count(),0,'the fee-band chips are gone; the state they set is not');
  assert.equal(new URL(p.url()).searchParams.has('feeBand'),false,'an undivided view stays out of the URL');
  assert.ok((await p.locator('#bar-note').textContent()).trim().length>0,'#bar-note carries the band scope text');
  assert.doesNotMatch(await p.locator('#bar-note').textContent(),/monthly fee/,`an undivided list names no band`);
  ok('The chip row is gone; the panel starts undivided and renders no band affordance');

  // 3. Every band still filters the allowance list to its inclusive fee range,
  // and the active-filter chip is the surface that names it and clears it.
  for(const band of ['0-30','30-100','100-300']){
    await p.goto(`${base}?feeBand=${band}`);
    const expected=expectedRows({...defaults,feeBand:band});
    await slowExpect(p.locator('.bar-row')).toHaveCount(Math.min(5,expected.length));
    const shown=await titles();
    assert.deepEqual(shown.map(parseTitle),expected.slice(0,5).map(x=>({display:x.display,plan:x.plan})),`${band} bars follow the band-filtered ranking`);
    // The same model appears once per plan, so the fee must be looked up on the
    // exact rendered label (the title carries the raw plan name), never on the
    // display alone; every row matching that label must sit inside the band.
    assert.ok(!shown.some(t=>{const {display,plan}=parseTitle(t);const hits=all.filter(x=>x.display===display&&x.plan===plan);return !hits.length||hits.some(x=>!inFeeBand(Number(x.price_usd),band))}),`${band} never shows a fee outside the band`);
    assert.match(await p.locator('#bar-note').textContent(),band==='0-30'?/\$0–\$30/:new RegExp(`>\\$${band.split('-')[0]}`),`${band} is named in the band note`);
    // The band is shareable, and the active-filter chip is what names it. The
    // strip is a phone-width surface (it has always been display:none above
    // 760px), so the chip is asserted for content here and clicked in step 4.
    assert.match(p.url(),new RegExp(`feeBand=${band}`),'the active band is shareable');
    const chip=p.locator('#active-filters [data-clear-filter="feeBand"]');
    await slowExpect(chip).toHaveCount(1);
    assert.match(await chip.textContent(),new RegExp(band==='0-30'?'\\$0–\\$30':`>\\$${band.split('-')[0]}`),'the active-filter chip names the band');
  }
  assert.match(await p.locator('#bar-note').textContent(),/\$300/,'the band note states that fees above $300 are unbanded');
  ok('Every band still filters the allowance list to its inclusive fee range and names itself');

  // 4. The band leaves through its own chip on a phone and through the rail
  // Clear on desktop, and a band with no matching offers explains itself
  // instead of showing a stale list.
  await p.setViewportSize({width:390,height:844});
  await p.goto(`${base}?feeBand=30-100`);
  await slowExpect(p.locator('#active-filters [data-clear-filter="feeBand"]')).toBeVisible();
  await p.locator('#active-filters [data-clear-filter="feeBand"]').click();
  const restored=expectedRows({...defaults,feeBand:'all'});
  await slowExpect(p.locator('.bar-row')).toHaveCount(Math.min(5,restored.length));
  assert.deepEqual((await titles()).map(parseTitle),restored.slice(0,5).map(x=>({display:x.display,plan:x.plan})));
  assert.equal(await p.locator('#active-filters [data-clear-filter="feeBand"]').count(),0,'the chip clears with the band');
  assert.equal(new URL(p.url()).searchParams.has('feeBand'),false,'clearing writes the default back out of the URL');
  // The rail's one Clear resets the band too, because the band is filter state.
  await p.setViewportSize({width:1440,height:1000});
  await p.goto(`${base}?feeBand=100-300`);
  await slowExpect(p.locator('#bar-note')).toContainText('>$100');
  await p.locator('#reset').click();
  await slowExpect(p.locator('.bar-row')).toHaveCount(Math.min(5,restored.length));
  assert.equal(new URL(p.url()).searchParams.has('feeBand'),false,'the rail Clear drops the band');
  await p.goto(base+'?feeBand=100-300&priceMax=30');
  await slowExpect(p.locator('#bars')).toContainText(FEE_BANDS.find(b=>b.id==='100-300').label);
  ok('The band clears through its chip and the rail Clear, and an empty band explains itself');

  // 5. A direct link with the band set lands on the filtered panel; the
  // allowance tab keeps the same band while switching measures.
  await p.goto(base+'?feeBand=0-30');
  await slowExpect(p.locator('.bar-row')).toHaveCount(Math.min(5,expectedRows({...defaults,feeBand:'0-30'}).length));
  await p.locator('[data-bars="allowance"]').click();
  assert.match(p.url(),/feeBand=0-30/,'the band survives a measure switch');
  assert.deepEqual((await titles()).map(parseTitle),expectedRows({...defaults,feeBand:'0-30',bars:'allowance'}).slice(0,5).map(x=>({display:x.display,plan:x.plan})));
  ok('Shared links and the allowance measure both keep the active band');

  // 6. The usage control and the bar list read as one column: they share the
  // panel's left content edge at desktop and phone widths, so the slider sits on
  // the same axis as the bars it governs.
  for (const w of [1440, 390]) {
    await p.setViewportSize({width: w, height: 900});
    await p.goto(base + '?bars=allowance&feeBand=0-30');
    await p.waitForSelector('.bar-row');
    const g = await p.evaluate(() => {
      const usage = document.querySelector('.efficiency-panel .usage-control').getBoundingClientRect();
      const bars = document.querySelector('.efficiency-panel #bars');
      const barsBox = bars.getBoundingClientRect();
      const barsLeft = barsBox.left + parseFloat(getComputedStyle(bars).paddingLeft);
      const barsRight = barsBox.right - parseFloat(getComputedStyle(bars).paddingRight);
      return {usageLeft: usage.left, usageRight: usage.right, barsLeft, barsRight};
    });
    assert.ok(Math.abs(g.usageLeft - g.barsLeft) <= 3, JSON.stringify({w, g}));
    assert.ok(Math.abs(g.usageRight - g.barsRight) <= 3, JSON.stringify({w, g}));
  }
  ok('The usage control and bar list share one content column at desktop and phone widths');

  assert.deepEqual(errors,[]);ok('No page errors or failed first-party requests');
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
