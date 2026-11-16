import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: this box runs the desktop app
// that hosts the agent, so a 5s default turns contention into a crash. Assertions are
// unchanged; only how long they wait for the DOM to catch up.
const slowExpect=expect.configure({timeout:20000});
const base=process.env.TEST_URL||'http://127.0.0.1:3001';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-topbar-presets';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[],geometry=[];
const floor=p=>p.evaluate(()=>matchMedia('(pointer: coarse)').matches||innerWidth<=760?44:40);
try{
  const p=await browser.newPage({viewport:{width:1524,height:900},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);
  await slowExpect(p.locator('.section-heading .quick-views')).toHaveCount(1);
  // Wide single row: presets right edge lands exactly on the graph panel's right edge.
  for(const width of [1393,1440,1524,1920])for(const hidden of [false,true]){
    await p.setViewportSize({width,height:900});
    if((await p.locator('#filters').isHidden())!==hidden)await p.locator('#mobile-filter').click();
    const row=await p.evaluate(()=>{
      const rect=el=>{const r=el.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,mid:r.top+r.height/2}};
      const chips=[...document.querySelectorAll('.quick-views button[data-preset]')];
      const qv=document.querySelector('.quick-views');qv.scrollLeft=qv.scrollWidth;
      return{title:rect(document.querySelector('.section-heading h1')),presets:rect(document.querySelector('.quick-views')),lastChip:rect(chips[chips.length-1]),scatter:rect(document.querySelector('.scatter-panel')),actions:rect(document.querySelector('.toolbar')),header:rect(document.querySelector('.section-heading'))};
    });
    assert.ok(Math.abs(row.lastChip.right-row.scatter.right)<=2,JSON.stringify({width,hidden,row}));
    assert.ok(Math.abs(row.title.left-row.header.left)<=17&&Math.abs(row.header.right-row.actions.right)<=17,JSON.stringify({width,hidden,row}));
    // Wide header is a single row at every width, including a collapsed sidebar; the toolbar never touches the presets.
    assert.ok(row.presets.top<row.title.bottom,JSON.stringify({width,hidden,row}));
    assert.ok(row.title.right<=row.presets.left,JSON.stringify({width,hidden,row}));
    assert.ok(row.header.bottom-row.header.top<=48,JSON.stringify({width,hidden,row}));
    assert.ok(row.actions.left-row.presets.right>=2,JSON.stringify({width,hidden,row}));
    assert.ok(row.lastChip.right<=row.actions.left-2,JSON.stringify({width,hidden,row}));
    geometry.push({width,hidden,...row});
  }
  console.log('PASS Presets share one compact desktop row, right edge aligned to the graph panel, under both filter states');checks.push('Desktop row');
  // Expanded chart: the toolbar joins the single header row, so its gap to the preset scroller must stay visible.
  for(const width of [1440,1524,1920]){
    await p.setViewportSize({width,height:900});await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);
    if((await p.locator('#expand-chart').getAttribute('aria-pressed'))!=='true')await p.locator('#expand-chart').click();
    const expanded=await p.evaluate(()=>{
      const r=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,bottom:b.bottom}};
      const qv=document.querySelector('.quick-views');qv.scrollLeft=qv.scrollWidth;
      return{qv:r(qv),toolbar:r(document.querySelector('.section-heading .toolbar')),header:r(document.querySelector('.section-heading'))};
    });
    assert.ok(expanded.toolbar.left-expanded.qv.right>=2,JSON.stringify({width,expanded}));
    assert.ok(expanded.header.bottom-expanded.header.top<=48,JSON.stringify({width,expanded}));
    if(width===1440)geometry.push({width,expandedGap:+(expanded.toolbar.left-expanded.qv.right).toFixed(1)});
  }
  console.log('PASS Expanded chart keeps a visible toolbar gap and a single header row');checks.push('Expanded row');
  // Responsive: no clipping, page overflow, overlap; every chip reachable, last chip still graph-aligned.
  for(const width of [320,390,760,820,950,1100,1250,1440,1524,1920])for(const enlarged of [false,true]){
    await p.setViewportSize({width,height:900});await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);
    if(enlarged)await p.evaluate(()=>{const style=document.createElement('style');style.textContent=[...document.querySelectorAll('.section-heading h1,.section-heading button')].map((el,i)=>{el.dataset.enlarge=i;return`[data-enlarge="${i}"]{font-size:${parseFloat(getComputedStyle(el).fontSize)*2}px!important}`}).join('\n');document.head.append(style)});
    const itemFloor=await floor(p);
    const layout=await p.locator('.section-heading').evaluate(el=>{
      const r=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height}};
      const info=e=>({text:e.textContent.trim(),...r(e),scroll:e.scrollWidth,client:e.clientWidth});
      const header=r(el);
      const actions=[...el.querySelectorAll('.toolbar button')].map(info);
      const qv=document.querySelector('.quick-views'),chipEls=[...qv.querySelectorAll('button[data-preset]')];
      const chips=chipEls.map(info),firstChip=r(chipEls[0]);
      qv.scrollLeft=qv.scrollWidth;
      const lastChip=r(chipEls[chipEls.length-1]),scatter=r(document.querySelector('.scatter-panel'));
      const groups=[...el.querySelectorAll(':scope>div')].map(r);
      const overlap=groups.some((a,i)=>groups.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
      return{header,actions,chips,firstChip,lastChip,scatter,overlap,overflow:document.documentElement.scrollWidth>innerWidth,lastChipDelta:+(lastChip.right-scatter.right).toFixed(1),scrollable:qv.scrollWidth>qv.clientWidth+1,reachesEnd:qv.scrollLeft+qv.clientWidth>=qv.scrollWidth-1};
    });
    assert.equal(layout.overflow,false,JSON.stringify({width,enlarged,layout}));assert.equal(layout.overlap,false,JSON.stringify({width,enlarged,layout}));
    assert.ok(layout.actions.every(i=>i.height>=itemFloor-0.5&&i.left>=layout.header.left-1&&i.right<=layout.header.right+1&&i.scroll<=i.client+2),JSON.stringify({width,enlarged,itemFloor,layout}));
    assert.ok(layout.chips.every(i=>i.height>=itemFloor-0.5&&i.scroll<=i.client+2),JSON.stringify({width,enlarged,itemFloor,layout}));
    assert.ok(layout.firstChip.left>=layout.header.left-1,JSON.stringify({width,enlarged,layout}));
    assert.ok(layout.reachesEnd,JSON.stringify({width,enlarged,layout}));
    if(!enlarged)assert.ok(Math.abs(layout.lastChipDelta)<=2,JSON.stringify({width,itemFloor,layout}));
    if(!enlarged&&[320,820,1524].includes(width)){
      if(await p.locator('#stats-handle').isVisible()){await p.locator('#stats-handle').focus();await p.locator('#stats-handle').press('Home');}
      await p.locator('.section-heading').screenshot({path:`${out}/header-${width}.png`});
    }
  }
  console.log('PASS All five presets and three actions fit 20 width/text cases without clipping or overlap');checks.push('Responsive row');
  // Desktop mouse users: with more presets than fit, the hidden-scrollbar strip
  // must pan with wheel and drag, then hand the page back. The five stock
  // presets now fit everywhere, so a spare chip recreates the crowded case.
  for(const width of [1420,1500]){
    await p.goto(base);await p.setViewportSize({width,height:800});await slowExpect(p.locator('.bar-row')).toHaveCount(5);
    await p.locator('.quick-views').evaluate(el=>{for(let i=0;i<6;i++)el.append(el.querySelector('button[data-preset]').cloneNode(true));});
    const qv=p.locator('.quick-views');
    await p.waitForFunction(()=>document.querySelector('.quick-views').scrollWidth>document.querySelector('.quick-views').clientWidth+1);
    assert.equal(await qv.evaluate(el=>el.scrollWidth>el.clientWidth+1),true,`presets should overflow at ${width}`);
    await p.waitForFunction(()=>document.querySelector('.quick-views').classList.contains('can-right'));
    assert.equal(await qv.evaluate(el=>el.classList.contains('can-right')),true,`overflow affordance missing at ${width}`);
    const box=await qv.boundingBox();
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await p.mouse.wheel(0,120);await p.waitForTimeout(80);
    const wheeled=await qv.evaluate(el=>({scrollLeft:el.scrollLeft,pageY:scrollY}));
    assert.ok(wheeled.scrollLeft>0,`wheel does not pan the presets at ${width}: ${JSON.stringify(wheeled)}`);
    assert.equal(wheeled.pageY,0,`wheel also scrolled the page at ${width}: ${JSON.stringify(wheeled)}`);
    await qv.evaluate(el=>{el.scrollLeft=0});
    const start=await qv.boundingBox();
    await p.mouse.move(start.x+start.width-30,start.y+start.height/2);
    await p.mouse.down();
    for(let i=1;i<=8;i++)await p.mouse.move(start.x+start.width-30-i*10,start.y+start.height/2);
    await p.mouse.up();await p.waitForTimeout(60);
    const dragged=await qv.evaluate(el=>({scrollLeft:el.scrollLeft,pageY:scrollY,dragging:el.classList.contains('dragging')}));
    assert.ok(dragged.scrollLeft>0,`drag does not pan the presets at ${width}: ${JSON.stringify(dragged)}`);
    assert.equal(dragged.pageY,0,`drag also scrolled the page at ${width}: ${JSON.stringify(dragged)}`);
    assert.equal(dragged.dragging,false,`drag state sticks at ${width}: ${JSON.stringify(dragged)}`);
  }
  // When the presets fit, the wheel stays with the page. Smooth scrolling
  // starts asynchronously, so poll briefly instead of sampling one frame.
  await p.goto(base);await p.setViewportSize({width:1440,height:800});await slowExpect(p.locator('.bar-row')).toHaveCount(5);
  const fit=p.locator('.quick-views');
  assert.equal(await fit.evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'presets should fit at 1440');
  const fitBox=await fit.boundingBox();
  await p.mouse.move(fitBox.x+fitBox.width/2,fitBox.y+fitBox.height/2);
  await p.mouse.wheel(0,240);
  await p.waitForFunction(()=>scrollY>0,null,{timeout:8000}).catch(()=>{});
  assert.ok(await p.evaluate(()=>scrollY)>0,'wheel over a fitting strip must still scroll the page');
  console.log('PASS Wheel and drag pan overflowing presets without hijacking the page, and pass through when they fit');checks.push('Mouse panning');
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);
  for(const preset of ['budget20','premium','intelligence','frontier','all']){
    const button=p.locator(`.section-heading [data-preset="${preset}"]`);await button.focus();await button.press('Enter');
    await slowExpect(button).toHaveAttribute('aria-pressed','true');await slowExpect(button).toBeFocused();
    if(preset==='all')await slowExpect(p.locator('#page-label')).toContainText('of 276 options');
  }
  assert.equal(await p.locator('.section-heading [data-preset=intro]').count(),0,'the introductory quick chip stays removed');
  await p.locator('#share').click();await slowExpect(p.locator('#toast:not([hidden]),dialog[open]').first()).toBeVisible();
  console.log('PASS Moved presets retain keyboard activation, pressed states and result filtering; actions remain usable');checks.push('Preset behavior');
  await p.keyboard.press('Escape');
  await p.setViewportSize({width:390,height:844});
  const toolbarH=await p.locator('.toolbar').evaluate(el=>el.getBoundingClientRect().height);
  await p.locator('#refresh').evaluate(el=>{el.disabled=true;el.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-refresh"/></svg><span>Refreshing…</span>';});
  assert.equal(await p.locator('.toolbar').evaluate(el=>el.getBoundingClientRect().height),toolbarH,'refreshing label must not grow the toolbar');
  assert.ok(await p.locator('.toolbar').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;}),'toolbar stays inside the viewport while refreshing');
  console.log('PASS Refreshing state keeps the toolbar on one row at the same height');checks.push('Refreshing toolbar');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors,geometry},null,2));
}finally{await browser.close()}
