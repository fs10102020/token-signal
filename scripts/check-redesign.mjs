// Additional acceptance evidence for the fixed-panel redesign. No network refresh.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,tokens,allowanceOf,stateFromURL} from '../model.js';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-redesign';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const results=[],errors=[];
const ok=name=>{results.push(name);console.log('PASS',name)};
// Only the topmost marker at a point's own centre is clickable; pick the first
// hit-testable point rather than a possibly covered first-in-DOM one.
const hitTestablePoint=`(sel=>{const all=[...document.querySelectorAll(sel)];
  // Prefer a point the app itself does not treat as a cluster: clicking a
  // clustered coordinate opens the disambiguation list instead of selecting.
  const pools=[all.filter(el=>Number(el.dataset.overlap||1)<=1),all];
  for(const pts of pools){
    const hit=pts.find(el=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return false;
      const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return top===el;});
    if(hit)return hit;
  }
  return undefined;})`;
async function tapTopmostPoint(p,sel='#scatter .point'){
  const id=await p.evaluate(`${hitTestablePoint}('${sel}')?.dataset.point||null`);
  assert.ok(id,'a hit-testable chart point must exist');
  await p.locator(`.point[data-point="${id}"]`).click();
  return id;
}
try{
 const p=await browser.newPage({viewport:{width:1440,height:1000}});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))errors.push(r.status()+' '+r.url())});
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
  window.audit={pending:new Set(),calls:0};
  window.requestAnimationFrame=fn=>{let id=raf(t=>{audit.pending.delete(id);audit.calls++;fn(t)});audit.pending.add(id);return id};
  window.cancelAnimationFrame=id=>{audit.pending.delete(id);cancel(id)};
 });
 await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
 await expect(p.locator('footer')).toHaveCount(1);
 for(const selector of ['#theme-mode','#theme-accent','.site-nav']){
  assert.equal(await p.locator(selector).count(),await p.locator('footer '+selector).count());
 }
 const footer=await p.locator('footer').evaluate(el=>({position:getComputedStyle(el).position,groups:[el.querySelector('.brand'),el.querySelector('nav'),el.querySelector('.appearance'),el.querySelector('.footer-stamp')].map(e=>{const r=e.getBoundingClientRect();return r.y+r.height/2})}));
 assert.equal(footer.position,'static');assert.equal(footer.groups.length,4);assert.ok(Math.max(...footer.groups)-Math.min(...footer.groups)<=2,'Desktop footer groups share one row');
 // One pricing-source link, reached through the Data dialog: the eight footer
 // links collapsed into Methodology + Data + Device, and Data carries the one
 // upstream link.
 await p.locator('[data-open-data]').click();
 await expect(p.locator('#modal-content a[href="https://github.com/Fei2411/real-api-pricing"]')).toHaveCount(1);
 await p.keyboard.press('Escape');
 ok('One compact document footer with four inline groups, unique controls and one pricing-source link');
 // The Data dialog round-trip left the viewport on the footer; the plot has to
 // be scrolled back into view before a point can be hit-tested. Wait for the
 // first-paint intro animation to finish so Playwright's click stability check
 // does not retry and trigger a smooth scrollIntoView({block:'start'}).
 await p.locator('.scatter-panel').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>{const s=document.querySelector('#scatter');return s?.querySelector('.point')?.getBoundingClientRect().height>0&&!document.getAnimations().some(a=>(a.playState==='running'||a.playState==='pending')&&s.contains(a.effect?.target));},null,{timeout:15000});
 await tapTopmostPoint(p);
 const point=p.locator('.point-selected'),id=await point.getAttribute('data-point');
 const box=await point.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.waitForTimeout(100);
 await p.evaluate(()=>{audit.mutations=0;audit.observer=new MutationObserver(rs=>audit.mutations+=rs.length);audit.observer.observe(document.querySelector('.scatter-panel'),{subtree:true,childList:true,attributes:true,characterData:true})});
 for(let i=0;i<40;i++)await p.mouse.move(box.x+box.width/2+(i%2)*.2,box.y+box.height/2);
 await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>audit.mutations),0);await p.evaluate(()=>audit.observer.disconnect());
 await p.locator('#chart-selection-detail').hover();await expect(p.locator('.point-selected')).toHaveAttribute('data-point',id);
 ok('Same-hit pointer jitter produces zero DOM mutations; approaching actions keeps selection');
 const before=await p.locator('#scatter').boundingBox();await p.locator('.point-selected').click();await expect(p.locator('.point-selected')).toHaveAttribute('data-point',id);
 await p.locator('#scatter>svg:first-of-type').click({position:{x:8,y:8}});await expect(p.locator('.point-selected')).toHaveCount(0);
 const after=await p.locator('#scatter').boundingBox();assert.deepEqual(after,before);
 await p.locator('.point').first().focus();await p.keyboard.press('End');await expect(p.locator('.point').last()).toBeFocused();
 await p.keyboard.press('Home');await expect(p.locator('.point').first()).toBeFocused();await p.keyboard.press('Escape');
 await p.setViewportSize({width:1420,height:1000});await expect(p.locator('#chart-selection')).toContainText('Click a point for its numbers');
 await p.keyboard.press('Space');await expect(p.locator('#chart-selection-detail')).toBeVisible();
 // The unmatched disclosure sits between the plot and the fixed panel, so it
 // is the first focus stop; the next Tab reaches the panel action.
 await p.keyboard.press('Tab');await expect(p.locator('#unmatched-note>summary')).toBeFocused();
 await p.keyboard.press('Tab');await expect(p.locator('#chart-selection-detail')).toBeFocused();
 ok('Toggle-free selection, empty-space clear, stable plot bounds and Home/End/Space/Tab support');
 await p.locator('#chart-selection-detail').click();
 // Space may have selected a covered point, which opens the chooser; steer to a
 // singleton near-group so the detail dialog (with the focus fallback below) opens.
 await expect(p.locator('#modal')).toBeVisible();
 if(await p.locator('#modal-content .detail-grid').count()===0){
  if(await p.locator('#modal[open]').count())await p.keyboard.press('Escape');
  await p.locator('.point-selected').focus();
  for(let i=0;i<40;i++){
   const single=await p.evaluate(()=>{const el=document.activeElement;if(!el?.dataset?.point)return false;
     const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;let cluster=0;
     for(const q of document.querySelectorAll('#scatter .point')){const b=q.getBoundingClientRect();if(Math.hypot(b.x+b.width/2-cx,b.y+b.height/2-cy)<14)cluster+=Number(q.dataset.overlap||1);}
     return String(cluster)===el.dataset.overlap;});
   if(single)break;
   await p.keyboard.press('ArrowRight');
  }
  await p.locator('#chart-selection-detail').click();
 }
 await expect(p.locator('#modal-content .detail-grid')).toBeVisible({timeout:15000});
 // Simulate a background filter update while the modal owns focus.
 await p.evaluate(()=>{const input=document.querySelector('#search');input.value='no-matching-model';input.dispatchEvent(new Event('input',{bubbles:true}))});
 await expect(p.locator('.point')).toHaveCount(0);await p.keyboard.press('Escape');await expect(p.locator('#chart-labels-trigger')).toBeFocused();
 await p.locator('#search').fill('');await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
 ok('Dialog focus has a visible fallback when filtering removes its invoking option');
 await p.locator('#show-api').check();
 // The panel groups points by their TARGET geometry: chartGeometry() maps each
 // point's unrounded cx/cy through the svg's screen CTM, while the DOM only
 // exposes those coordinates rounded to 0.1px and the app caches the map per
 // render. A member sitting within a fraction of a pixel of the 14px boundary
 // can therefore land either side of a DOM-side recount, so this asserts plan
 // MEMBERSHIP rather than a knife-edge count: the panel must list exactly the
 // rows of the neighbourhood, every listed row must come from a circle in the
 // outer band, and every circle in the inner band must be represented. The
 // plan key is the id prefix and is read from each circle's own member list.
 await p.evaluate(()=>window.dispatchEvent(new Event('scroll')));
 const group=await p.evaluate(()=>{
  const svg=document.querySelector('#scatter>svg'),m=svg.getScreenCTM();
  const pts=[...svg.querySelectorAll('.point')].map(e=>{
    const cx=Number(e.getAttribute('cx')),cy=Number(e.getAttribute('cy'));
    return{el:e,n:Number(e.dataset.overlap),members:JSON.parse(e.dataset.members||'[]').map(q=>q.plan),x:m.a*cx+m.c*cy+m.e,y:m.b*cx+m.d*cy+m.f};
  });
  const uncovered=p=>document.elementFromPoint(p.x,p.y)===p.el;
  const origin=pts.find(p=>p.n>1&&uncovered(p))||pts.find(p=>p.n>1);
  const keysAt=radius=>[...new Set(pts.filter(p=>Math.hypot(p.x-origin.x,p.y-origin.y)<radius).flatMap(p=>p.members))].sort();
  return{id:origin.el.dataset.point,inner:keysAt(13.4),outer:keysAt(14.6)};
 });
 await p.locator(`.point[data-point="${group.id}"]`).click();
 // The click must land on the measured point, never on a mark covering it.
 assert.equal(await p.locator('.point-selected').getAttribute('data-point'),group.id,'the click selected a different mark');
 assert.ok(group.inner.length>1,`the measured neighbourhood is a real cluster: ${JSON.stringify(group)}`);
 const heading=await p.locator('#chart-selection h3').textContent();
 const shown=Number((heading.match(/^(\d+)/)||[])[1]);
 assert.ok(Number.isInteger(shown),`panel heading names a group size: ${heading}`);
 await p.locator('#chart-selection-detail').click();
 await expect(p.locator('.overlap-list button')).toHaveCount(shown);
 const listed=await p.locator('.overlap-list button').evaluateAll(els=>els.map(e=>e.getAttribute('data-detail').split('::')[0]));
 const listedKeys=[...new Set(listed)].sort();
 for(const key of listedKeys)assert.ok(group.outer.includes(key),`listed row from "${key}" is outside the 14px neighbourhood ${JSON.stringify(group.outer)}`);
 for(const key of group.inner)assert.ok(listedKeys.includes(key),`plan "${key}" sits inside the 14px neighbourhood but is not listed`);
 await p.keyboard.press('Escape');
 ok('Panel and chooser share the exact 14 CSS-pixel group including visible API references');
 await p.goto(base+'?labels=all&usage=50#landscape');
 // The select exists in HTML before the async pricing snapshot has loaded and bound its change handler.
 await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
 await expect(p.locator('#chart-labels')).toHaveValue('off');
 await p.locator('#chart-labels').selectOption('frontier');assert.equal(new URL(p.url()).searchParams.get('usage'),'50');assert.equal(new URL(p.url()).hash,'#landscape');
 await expect(p.locator('.frontier-label').first()).toBeVisible();
 ok('Legacy label migration preserves other parameters and hash');
 await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});await p.setViewportSize({width:1440,height:1000});
 const c=await p.context().newCDPSession(p);
 const cycle=async()=>{
  await p.locator('.point').first().click();await p.locator('#expand-chart').click();await p.setViewportSize({width:1250,height:1000});
  await p.locator('#clear-chart-focus').click();await p.locator('#expand-chart').click();await p.setViewportSize({width:1440,height:1000});
 };
 // Include one-time lazy decoding and native SVG instance caches in the baseline.
 await cycle();await p.waitForTimeout(300);await c.send('HeapProfiler.collectGarbage');const initial=await c.send('Memory.getDOMCounters'),connectedBefore=await p.locator('*').count();
 for(let i=0;i<20;i++)await cycle();
 await p.waitForTimeout(300);await c.send('HeapProfiler.collectGarbage');const final=await c.send('Memory.getDOMCounters');
 assert.ok(final.jsEventListeners<=initial.jsEventListeners,JSON.stringify({initial,final}));assert.ok(final.nodes<=initial.nodes+5,JSON.stringify({initial,final}));assert.equal(final.documents,initial.documents);
 const connectedAfter=await p.locator('*').count();assert.equal(connectedAfter,connectedBefore,'Connected nodes accumulated across 20 cycles');
 const idle=await p.evaluate(()=>({pending:audit.pending.size,calls:audit.calls}));await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>audit.calls),idle.calls);assert.equal(idle.pending,0);
 fs.writeFileSync(out+'/cleanup.json',JSON.stringify({initial,final,connectedBefore,connectedAfter,idle},null,2));ok('20 resize/expand/select/clear cycles retain no accumulated DOM nodes, handlers or recurring frames');
 let renders=0;
 for(const width of [320,390,760,820,950,1100,1250,1440,1920])for(const theme of ['dark','light'])for(const expanded of [false,true])for(const selected of [false,true]){
  await p.setViewportSize({width,height:1000});await p.goto(base+(expanded?'?expanded=1':''));await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
  // URL representation is owned by the application; toggle if necessary.
  if((await p.locator('#expand-chart').getAttribute('aria-pressed'))!==String(expanded))await p.locator('#expand-chart').click();
  await p.locator('#theme-mode').selectOption(theme);
  if(selected)await tapTopmostPoint(p);
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(80);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`overflow ${width} ${theme} ${expanded} ${selected}`);
  const centers=await p.evaluate(()=>{
   const center=el=>{const r=el.getBoundingClientRect();return(r.left+r.right)/2};
   const bars=document.querySelector('.efficiency-panel'),acts=document.querySelector('.bars-actions');
   const legend=document.querySelector('.value-legend'),heading=document.querySelector('.ranking-heading');
   const bar=document.querySelector('.app-bar').getBoundingClientRect();
   return{barsDelta:Math.abs(center(acts)-center(bars)),barH:bar.height,legendInHeader:!!legend.closest('.ranking-heading')&&legend.getBoundingClientRect().right<=heading.getBoundingClientRect().right+1};
  });
  assert.ok(centers.barsDelta<=2&&centers.legendInHeader&&Math.abs(centers.barH-52)<=0.6,JSON.stringify({width,expanded,centers}));
  const headers=await p.evaluate(()=>[...document.querySelectorAll('.scatter-panel .panel-header,.efficiency-panel .panel-header')].map(el=>{
    const r=el.getBoundingClientRect(),title=el.querySelector('h1,h2').getBoundingClientRect(),controls=el.querySelector('.chart-controls,.chart-tabs').getBoundingClientRect();
    return {inset:title.left-r.left,rightInset:r.right-controls.right,overlap:title.left<controls.right&&title.right>controls.left&&title.top<controls.bottom&&title.bottom>controls.top};
  }));
  assert.ok(headers.every(h=>h.inset>=-1&&h.inset<=17&&h.rightInset>=-1&&h.rightInset<=17&&!h.overlap),JSON.stringify({width,headers}));
  const ranking=await p.locator('.ranking-heading').evaluate(el=>{
   const rect=x=>x.getBoundingClientRect(),box=rect(el),title=rect(el.querySelector('h2')),controls=rect(el.querySelector('#sort')),menu=rect(el.querySelector('#view-menu>summary'));
   return{titleInset:title.left-box.left,controlsInset:box.right-menu.right,sameRow:Math.abs(title.top-controls.top)<12&&Math.abs(controls.top-menu.top)<12};
  });
  assert.ok(ranking.titleInset>=15&&ranking.titleInset<=22&&ranking.controlsInset>=15&&ranking.controlsInset<=22,JSON.stringify({width,ranking}));
  if(width>760)assert.ok(ranking.sameRow,JSON.stringify({width,ranking}));
  await p.screenshot({path:`${out}/${width}-${theme}-${expanded?'expanded':'compact'}-${selected?'selected':'empty'}.png`,fullPage:true});renders++;
 }
 ok(`${renders} labeled renders: all nine widths, both themes, both chart sizes and both selection states`);
 await p.setViewportSize({width:390,height:844});await p.goto(base);await p.locator('.compare-checkbox').first().check();await p.locator('#mobile-summary-toggle').click();
 for(const selector of ['#theme-mode','#theme-accent','.site-footer [data-open-data]']){
  await p.locator(selector).first().focus();await p.waitForTimeout(100);
  const bounds=await p.locator(selector).first().boundingBox(),overlay=await p.locator('#compare-tray').boundingBox();
  assert.ok(bounds.y>=0&&bounds.y+bounds.height<=overlay.y,JSON.stringify({selector,bounds,overlay}));
 }
 await p.screenshot({path:out+'/mobile-footer-overlays.png',fullPage:true});ok('Focused footer controls stay visible with expanded summary and comparison tray');
 await p.emulateMedia({reducedMotion:'reduce'});
 const geometryFailures=[],geometry=[];
 for(const width of [320,390,760,820,950,1100,1250,1440,1920])for(const factor of [1,2]){
   for(const option of ['value','intelligence','monthly','allowance']){
  await p.setViewportSize({width,height:1000});await p.goto(base+'?sort='+option);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
  // Sorting can put the first point behind an overlap; keyboard selection still reaches it.
  await p.locator('.point').first().focus();await p.keyboard.press('Space');
  await p.evaluate(factor=>{
   // Real text enlargement: snapshot computed sizes before changing any inheritance.
   const sizes=[...document.querySelectorAll('body *:not(svg):not(svg *)')].map(e=>[e,parseFloat(getComputedStyle(e).fontSize)]);
   for(const [e,size]of sizes)e.style.setProperty('font-size',size*factor+'px','important');
  },factor);
  if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))geometryFailures.push(`document overflow ${width} text ${factor}`);
  await expect(p.locator('#chart-selection-detail')).toBeVisible();
    const fit=await p.locator('#sort').evaluate(el=>{
      const st=getComputedStyle(el),measure=document.createElement('canvas').getContext('2d');measure.font=st.font;
      return {option:el.value,text:el.selectedOptions[0].textContent,width:measure.measureText(el.selectedOptions[0].textContent).width,available:el.clientWidth-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight)-24};
    });
    const bounds=await p.locator('.ranking-heading').evaluate(el=>{
      const rect=e=>{const r=e.getBoundingClientRect();return{x:r.left,y:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
      // The CSV export moved into the Data dialog, so the footer control this
      // geometry pins is the Data launcher: an intrinsic-width text button, held
      // to the 40px height floor and to the footer's own box.
      const panel=rect(el.closest('.ranking-panel')),foot=rect(document.querySelector('.site-footer')),title=rect(el.querySelector('h2')),sort=rect(el.querySelector('#sort')),menu=rect(el.querySelector('#view-menu>summary')),csv=rect(document.querySelector('[data-open-data]'));
      const intersects=(a,b)=>a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y;
      return{panel,foot,title,sort,menu,csv,titleOverlap:intersects(title,sort),controlsOverlap:intersects(sort,menu)||intersects(menu,csv)};
    });
    const row={width,factor,option,fit,...bounds};geometry.push(row);
    if(bounds.titleOverlap)geometryFailures.push('M1 title/sort intersect: '+JSON.stringify(row));
    if(bounds.controlsOverlap||[bounds.sort,bounds.menu].some(r=>r.x<bounds.panel.x||r.right>bounds.panel.right)||bounds.csv.x<bounds.foot.x||bounds.csv.right>bounds.foot.right||bounds.csv.width<24||bounds.csv.height<40)geometryFailures.push('M2 controls clipped/overlap: '+JSON.stringify(row));
    if(fit.width>fit.available)geometryFailures.push('sort text clipped: '+JSON.stringify(row));
  if(width<=760){
   const clipped=await p.locator('.ranking-table td').evaluateAll(cells=>cells.filter(e=>e.getBoundingClientRect().width&&e.scrollWidth>e.clientWidth+1).map(e=>({text:e.textContent,width:e.clientWidth,content:e.scrollWidth})));
   assert.deepEqual(clipped,[],'ranking content clipped at 200% text');
  }
   }
  await p.locator('.ranking-heading').screenshot({path:out+`/ranking-text-${factor*100}-${width}.png`});
  await p.screenshot({path:out+`/text-${factor*100}-${width}.png`,fullPage:true});
 }
 fs.writeFileSync(out+'/ranking-geometry.json',JSON.stringify({geometry,failures:geometryFailures},null,2));
 assert.deepEqual(geometryFailures,[]);
 ok('72 ranking width/text/sort combinations keep nonintersecting text and contained 40px CSV controls');
 ok('Normal/200% HTML text and reduced motion keep the fixed panel and page usable at all nine widths');
 const all=normalize(JSON.parse(fs.readFileSync(new URL('../data/points.json',import.meta.url))),JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url))));
 const allowanceEvidence=[];
 for(const width of [320,390,760,820,950,1250,1440])for(const query of ['', '?q=step&usage=40','?q=Muse Wonder','?provider=GLM&special=1&scenario=all&usage=40']){
  await p.setViewportSize({width,height:1000});await p.goto(base+query);await expect(p.locator('#ranking-body tr').first()).toBeVisible({timeout:30000});
  const state=stateFromURL(new URL(p.url()).search);
  const rows=await p.locator('#ranking-body tr').evaluateAll(els=>els.map(el=>({id:el.querySelector('[data-compare]').dataset.compare,value:el.querySelector('.allowance-text').textContent,cellDisplay:getComputedStyle(el.querySelector('.allowance-col')).display,labelDisplay:getComputedStyle(el.querySelector('.allowance-label')).display,label:el.querySelector('.allowance-label').textContent})));
  for(const row of rows){
   assert.equal(row.value,tokens(allowanceOf(all.find(p=>p.id===row.id),state)),JSON.stringify({width,query,row}));
   assert.notEqual(row.cellDisplay,'none');assert.equal(row.label,'Tokens');assert.equal(row.labelDisplay==='none',width>760);
  }
  allowanceEvidence.push({width,query,rows});
  if(width<=390||width===820)await p.locator('.ranking-panel').screenshot({path:out+`/allowance-${width}-${query.includes('SWE')?'unmetered':query.includes('step')?'shared':query.includes('GLM')?'restricted':'default'}.png`});
 }
 fs.writeFileSync(out+'/allowance.json',JSON.stringify(allowanceEvidence,null,2));
 ok('Mobile/tablet allowances match active-use model values for finite, shared-pool, restricted and unmetered offers');
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/results.json',JSON.stringify({checks:results,errors,renders},null,2));
 console.log(JSON.stringify({checks:results.length,renders,errors}));
}finally{await browser.close()}
