// Ranking header sorting, the value-grade encoding and the color-key legend
// filter: clicking a column header sorts by it and re-clicking flips the
// direction (reflected in aria-sort, the arrow glyph and the share URL), the
// grade rides colour AND weight on the model name with a text legend and no
// status dots anywhere, and clicking a color-key entry scopes the ranking and
// chart to that company or plan with a clearable chip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,selectRows,defaults,stateFromURL,queryFor} from '../model.js';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: this box runs the desktop app
// that hosts the agent, so a 5s default turns contention into a crash. Assertions are
// unchanged; only how long they wait for the DOM to catch up.
const slowExpect=expect.configure({timeout:20000});
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-ranking';
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
try{
  assert.equal(stateFromURL('?dir=sideways').dir,'','an unknown direction resets to natural');
  assert.equal(stateFromURL(queryFor({...defaults,sort:'monthly',dir:'desc'})).dir,'desc');
  assert.ok(!queryFor({...defaults}).includes('dir'),'the default direction stays out of a plain URL');

  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/'))errors.push(`${r.status()} ${r.url()}`)});
  const data=await (await context.request.get(base+'/data/points.json')).json();
  const meta=await (await context.request.get(base+'/data/meta.json')).json();
  const all=normalize(data,meta);
  const expected=(patch)=>selectRows(all,{...defaults,...patch});
  const firstRowTitle=async()=>{
    const name=await p.locator('#ranking-body tr').first().locator('.model-name').textContent();
    const fee=await p.locator('#ranking-body tr').first().locator('td').nth(5).textContent();
    return {name,fee};
  };
  await p.goto(base);await slowExpect(p.locator('#ranking-body tr').first()).toBeVisible({timeout:30000});

  // 1. Clicking a column header sorts by it starting from its natural
  // direction; clicking the same header flips the direction; both the header
  // glyph/aria-sort and the row order follow, and the state stays shareable.
  assert.equal(await p.locator('#fee-th').getAttribute('aria-sort'),'none');
  await p.locator('#fee-th').click();
  await slowExpect(p.locator('#sort')).toHaveValue('monthly');
  assert.equal(await p.locator('#fee-th').getAttribute('aria-sort'),'ascending');
  assert.equal(await p.locator('[data-sort-arrow="fee"]').textContent(),'↑');
  assert.equal(await p.locator('[data-sort-arrow="fee"]').isVisible(),true);
  assert.equal(await p.locator('#cost-th').getAttribute('aria-sort'),'none');
  let rows=expected({sort:'monthly'}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display,'fee ascending puts the cheapest fee first');
  assert.match(p.url(),/sort=monthly/);

  await p.locator('#fee-th').click();
  await slowExpect(p.locator('#fee-th')).toHaveAttribute('aria-sort','descending');
  assert.equal(await p.locator('[data-sort-arrow="fee"]').textContent(),'↓');
  rows=expected({sort:'monthly',dir:'desc'}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display,'fee descending puts the priciest fee first');
  assert.match(p.url(),/dir=desc/);
  ok('Header clicks sort by column, re-clicks flip direction, aria-sort and arrows follow');

  // 2. A shared link restores the direction, the sort select reset returns to
  // the natural order, and the other columns keep their own natural sort.
  await p.goto(base+'?sort=allowance&dir=asc');
  await slowExpect(p.locator('#allowance-th')).toHaveAttribute('aria-sort','ascending');
  assert.equal(await p.locator('[data-sort-arrow="allowance"]').textContent(),'↑');
  rows=expected({sort:'allowance',dir:'asc'}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display,'ascending allowance starts with the smallest pool');
  await p.locator('#sort').selectOption('intelligence');
  await slowExpect(p.locator('#score-th')).toHaveAttribute('aria-sort','descending');
  assert.equal(await p.locator('[data-sort-arrow="score"]').textContent(),'↓');
  assert.ok(!/dir=/.test(p.url()),'choosing a sort mode through the select restores the natural direction');
  await p.goto(base);
  await p.locator('#cost-th').click();
  await slowExpect(p.locator('#sort')).toHaveValue('value');
  await slowExpect(p.locator('#cost-th')).toHaveAttribute('aria-sort','descending','clicking the active cost column flips it');
  assert.match(p.url(),/dir=desc/);
  await p.locator('#cost-th').click();
  await slowExpect(p.locator('#cost-th')).toHaveAttribute('aria-sort','ascending','a second click restores the natural direction');
  assert.ok(!/dir=/.test(p.url()));
  rows=expected({}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display);
  ok('Shared links, the sort select and fresh columns all land on the natural direction');

  // 3. The legend filters: clicking a channel scopes ranking and chart to it,
  // announces an active-filter chip (visible on phones; the desktop clears it
  // by clicking the entry again), and a second click restores the full view.
  await p.goto(base+'?chartColors=company');
  await slowExpect(p.locator('#color-key')).toBeVisible();
  await p.locator('#color-key summary').click();
  const firstItem=p.locator('#color-key-items [data-key-plan]').first();
  const planValue=await firstItem.getAttribute('data-key-plan');
  await firstItem.click();
  const scoped=all.filter(q=>q.id.split('::')[0]===planValue);
  const scopedExpected=selectRows(scoped,{...defaults,chartColors:'company'});
  await slowExpect(p.locator('#page-label')).toContainText(`of ${scopedExpected.rows.length} option`);
  const chip=p.locator('#active-filters [data-clear-legend]');
  await slowExpect(chip).toHaveCount(1);
  assert.equal(await p.locator(`#color-key-items [data-key-plan="${planValue}"]`).getAttribute('aria-pressed'),'true');
  const chartPlans=await p.locator('#scatter .point').evaluateAll(els=>[...new Set(els.map(el=>el.dataset.plan))]);
  assert.deepEqual(chartPlans.filter(v=>v!==planValue),[],'every plotted point belongs to the filtered plan');
  await p.locator(`#color-key-items [data-key-plan="${planValue}"]`).click();
  await slowExpect(chip).toHaveCount(0);
  await slowExpect(p.locator('#page-label')).toContainText(`of ${selectRows(all,{...defaults,chartColors:'company'}).rows.length} option`);
  await firstItem.click();
  await slowExpect(chip).toHaveCount(1);
  await p.setViewportSize({width:390,height:844});
  await slowExpect(chip).toBeVisible();
  await chip.click();
  await slowExpect(chip).toHaveCount(0);
  await p.setViewportSize({width:1440,height:1000});
  await slowExpect(p.locator('#page-label')).toContainText(`of ${selectRows(all,{...defaults,chartColors:'company'}).rows.length} option`);
  ok('Legend clicks scope the view to a plan and both clear paths restore it');

  // 4. Company entries filter the same way.
  await p.locator('#color-key').evaluate(el=>{el.open=true;});
  const companyItem=p.locator('#color-key-items [data-key-company]').first();
  const companyValue=await companyItem.getAttribute('data-key-company');
  await companyItem.click();
  const companyExpected=selectRows(all.filter(q=>q.company===companyValue),{...defaults,chartColors:'company'});
  await slowExpect(p.locator('#page-label')).toContainText(`of ${companyExpected.rows.length} option`);
  await slowExpect(p.locator('#active-filters [data-clear-legend]')).toContainText(`Only ${companyValue}`);
  await p.locator('#active-filters [data-clear-legend]').evaluate(el=>el.click());
  await slowExpect(p.locator('#active-filters [data-clear-legend]')).toHaveCount(0);
  ok('Company legend entries filter by company');

  // 5. The value grade is colour plus weight on the model name: no dot, no
  // round badge, three distinct weights and three distinct grade colours, a
  // three-word text legend in those same colours, and a 44px row.
  await p.goto(base);await slowExpect(p.locator('#ranking-body tr').first()).toBeVisible();
  {
    const grade=await p.evaluate(()=>{
      const px=decl=>{const e=document.createElement('i');e.style.color=decl;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c};
      const tokens={great:px('var(--ok)'),okay:px('var(--warn)'),poor:px('var(--bad)')};
      const legend=[...document.querySelectorAll('.value-legend .legend-grade')].map(el=>({text:el.textContent.trim(),cls:[...el.classList].find(c=>c.startsWith('value-')),weight:getComputedStyle(el).fontWeight,color:getComputedStyle(el).color}));
      const rows=[...document.querySelectorAll('#ranking-body tr')];
      const names=rows.map(tr=>tr.querySelector('.model-name')).filter(Boolean);
      const seen=new Map();
      for(const n of names){const g=[...n.classList].find(c=>c.startsWith('value-'));const s=getComputedStyle(n);if(!seen.has(g))seen.set(g,{weight:s.fontWeight,color:s.color});}
      const styles={};for(const g of ['great','okay','poor']){const e=document.createElement('span');e.className=`value-${g}`;e.style.display='none';document.body.append(e);const s=getComputedStyle(e);styles[g]={weight:s.fontWeight,color:s.color};e.remove();}
      const chars=c=>(String(c).match(/[\d.]+/g)||[]).slice(0,3).map(Number);
      const lumOf=arr=>arr.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
      const ratio=(a,b)=>{const x=lumOf(chars(a)),y=lumOf(chars(b));return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
      // Grade text must hold 4.5:1 on every surface a row can sit on.
      const surfaces=['--ground','--surface','--surface-2'].map(name=>{
        const e=document.createElement('i');e.style.color=`var(${name})`;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;
      });
      const distances=[];
      for(const n of names){
        const g=[...n.classList].find(c=>c.startsWith('value-'));
        const fg=getComputedStyle(n).color;
        distances.push({g,contrast:Math.min(...surfaces.map(bg=>ratio(fg,bg))),weight:getComputedStyle(n).fontWeight});
      }
      return{dots:document.querySelectorAll('.grade-mark,.green-dot,.yellow-dot,.red-dot,.term').length,
        round:document.querySelectorAll('.value-legend i,.value-legend svg,.value-legend img').length,
        legendTitle:document.querySelector('.value-legend .legend-title')?.textContent.trim(),
        legend,tokens,styles,seen:[...seen.entries()],rowHeights:rows.map(tr=>Math.round(tr.getBoundingClientRect().height)),
        worstContrast:Math.min(...distances.map(d=>d.contrast)),weights:[...new Set(distances.map(d=>d.weight))].length,
        overflow:document.documentElement.scrollWidth>innerWidth, graded:distances.length};
    });
    assert.equal(grade.dots,0,'no status dot and no round term badge may survive the ranking');
    assert.equal(grade.round,0,'the legend carries no mark of any shape: three words only');
    assert.equal(grade.graded>0,true,'fixture precondition: graded rows are rendered');
    // The legend teaches the encoding: three words, in grade order and colour.
    assert.deepEqual(grade.legend.map(l=>l.text),['Great','Good','Poor']);
    assert.deepEqual(grade.legend.map(l=>l.cls),['value-great','value-okay','value-poor']);
    for(const entry of grade.legend){
      const g=entry.cls.replace('value-','');
      assert.equal(entry.color,grade.tokens[g],`legend "${entry.text}" is in its grade colour`);
      assert.equal(entry.weight,grade.styles[g].weight,`legend "${entry.text}" is in its grade weight`);
    }
    assert.equal(grade.legendTitle.replace(/:$/,''),'Value','a muted Value label introduces the legend');
    // Three distinct weights on the names themselves, matching the stylesheet.
    assert.deepEqual(grade.styles,{great:{weight:'600',color:grade.tokens.great},okay:{weight:'540',color:grade.tokens.okay},poor:{weight:'480',color:grade.tokens.poor}});
    assert.deepEqual([...new Set(Object.values(grade.styles).map(s=>s.weight))].length,3,'the three grades carry three distinct weights');
    assert.deepEqual([...new Set(Object.values(grade.styles).map(s=>s.color))].length,3,'the three grades carry three distinct colours');
    for(const [cls,style] of grade.seen)assert.deepEqual(style,grade.styles[cls.replace('value-','')],`${cls} resolves to its grade treatment`);
    // A grade is relative to the current selection, so one view can be all
    // "great". Walk the sorts until every grade has rendered and prove each
    // one's weight on a real row, not just in the stylesheet.
    const rendered=new Map();
    for(const sort of ['value','monthly','allowance','intelligence']){
      await p.locator('#sort').selectOption(sort);
      await p.waitForTimeout(120);
      for(const [cls,style] of await p.evaluate(()=>{
        const seen=new Map();
        for(const n of document.querySelectorAll('#ranking-body .model-name')){
          const g=[...n.classList].find(c=>c.startsWith('value-'));if(!g)continue;
          const st=getComputedStyle(n);seen.set(g,{weight:st.fontWeight,color:st.color});
        }
        return[...seen.entries()];
      }))rendered.set(cls,style);
      if(rendered.size===3)break;
    }
    assert.equal(rendered.size,3,`all three grades render across the sorts, got ${JSON.stringify([...rendered.keys()])}`);
    for(const [cls,style] of rendered)assert.deepEqual(style,grade.styles[cls.replace('value-','')],`${cls} renders in its grade treatment`);
    assert.equal(new Set([...rendered.values()].map(v=>v.weight)).size,3,`the rendered grades carry three distinct weights (${JSON.stringify([...rendered])})`);
    assert.equal(new Set([...rendered.values()].map(v=>v.color)).size,3,`the rendered grades carry three distinct colours (${JSON.stringify([...rendered])})`);
    await p.locator('#sort').selectOption('value');
    assert.ok(grade.worstContrast>=4.5,`grade text keeps 4.5:1 against its row (${grade.worstContrast.toFixed(2)}:1)`);
    // 44px row anatomy on the table layout.
    assert.deepEqual([...new Set(grade.rowHeights)],[44],`every ranking row is 44px tall, got ${JSON.stringify(grade.rowHeights)}`);
    assert.equal(grade.overflow,false,'the ranking never overflows horizontally');
    // The numeric columns right-align under tabular figures; rank stays start.
    const align=await p.evaluate(()=>{
      const td=i=>getComputedStyle(document.querySelector(`#ranking-body tr td:nth-child(${i})`)).textAlign;
      return{align:[2,4,5,6,7,8].map(i=>[i,td(i)]),figures:[...document.querySelectorAll('#ranking-body .money,#ranking-body .allowance-text')].every(el=>getComputedStyle(el).fontVariantNumeric.includes('tabular-nums'))};
    });
    assert.deepEqual(align.align,[[2,'start'],[4,'end'],[5,'start'],[6,'end'],[7,'end'],[8,'end']],`numeric columns right-align, rank and confidence start: ${JSON.stringify(align.align)}`);
    assert.equal(align.figures,true,'money and allowance figures are tabular');
    // Colour is never the only channel: every graded row names its grade.
    const sr=await p.evaluate(()=>[...document.querySelectorAll('#ranking-body tr')].map(tr=>(tr.querySelector('.sr-only')?.textContent||'').trim()).filter(Boolean));
    assert.ok(sr.every(t=>/^(Great|Okay|Poor) value in this selection$|^No finite/.test(t)),`every row states its grade in text: ${JSON.stringify(sr.slice(0,3))}`);
  }
  ok('Grade rides colour and weight, the legend is three coloured words and no dot survives');

  // Pagination is a programmatic scroll on phones. Under reduced motion it must
  // jump: `behavior:'smooth'` ignores both prefers-reduced-motion and the
  // stylesheet's scroll-behavior:auto, which is why scrollMode() decides in JS.
  {
    for(const reduce of [true,false]){
      const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      const rp=await ctx.newPage();
      rp.on('pageerror',e=>errors.push(e.message));
      const cdp=await ctx.newCDPSession(rp);
      await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduce?'reduce':'no-preference'}]});
      await rp.goto(base);await slowExpect(rp.locator('.bar-row')).toHaveCount(5);
      await rp.waitForFunction(()=>!/Loading/.test(document.querySelector('#page-label')?.textContent||''));
      assert.equal(await rp.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),reduce,`emulated reduced-motion=${reduce}`);
      await rp.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      await rp.waitForTimeout(200);
      await rp.locator('#next').click();
      const samples=[];
      for(let i=0;i<5;i++){await rp.waitForTimeout(40);samples.push(await rp.evaluate(()=>Math.round(scrollY)));}
      const frames=new Set(samples).size;
      if(reduce)assert.equal(frames,1,`reduced motion must jump, not animate: ${JSON.stringify(samples)}`);
      else assert.ok(frames>1,`without the preference the scroll still animates: ${JSON.stringify(samples)}`);
      await ctx.close();
    }
    ok('Pagination scroll honours prefers-reduced-motion');
  }

  assert.deepEqual(errors,[]);ok('No page errors or failed first-party requests');
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
