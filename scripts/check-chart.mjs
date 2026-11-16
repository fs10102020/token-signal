import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
// A point is actionable only where scoring makes it the topmost hit target;
// neighbours can paint over a point's own centre, so pick the first
// hit-testable point instead of a possibly covered first-in-DOM one.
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

// The app groups points that sit within a few pixels of each other and shows a
// chooser for the group, so focus a point with no neighbour inside the cluster
// radius (falling back to the most isolated one) before naming the benchmark.
const focusIsolatedPoint=async p=>{
  const id=await p.evaluate(()=>{
    const pts=[...document.querySelectorAll('#scatter .point')];
    const centres=pts.map(el=>{const r=el.getBoundingClientRect();return{el,cx:r.x+r.width/2,cy:r.y+r.height/2};});
    let best=null,bestGap=-1;
    for(const a of centres){
      const gap=Math.min(...centres.filter(b=>b!==a).map(b=>Math.hypot(b.cx-a.cx,b.cy-a.cy)),Infinity);
      if(gap>16&&Number(a.el.dataset.overlap||1)<=1)return a.el.dataset.point;
      if(gap>bestGap){bestGap=gap;best=a.el.dataset.point;}
    }
    return best;
  });
  assert.ok(id,'a chart point must exist to focus');
  await p.locator(`.point[data-point="${id}"]`).focus();
  return id;
};
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
  await p.goto(base);await expect(p.locator('.point').first()).toBeVisible();
  assert.equal(await p.locator('#chart-labels').inputValue(),'off');
  await expect(p.locator('#chart-selection')).toContainText('Select a point to inspect');
  assert.equal(await p.locator('.chart-callout').count(),0);ok('Default chart begins with a fixed empty selection panel');
  const id=await tapTopmostPoint(p),point=p.locator(`.point[data-point="${id}"]`);
  const centerBefore=await point.evaluate(el=>[el.getAttribute('cx'),el.getAttribute('cy')]);const chartBefore=await p.locator('#scatter').boundingBox();
  await expect(p.locator('#chart-selection-detail')).toBeVisible();
  await expect(point).toHaveClass(/point-selected/);
  assert.deepEqual(await point.evaluate(el=>[el.getAttribute('cx'),el.getAttribute('cy')]),centerBefore);assert.equal((await p.locator('#scatter').boundingBox()).y,chartBefore.y);
  ok('Click selects a point without moving plot geometry');
  await p.mouse.move(10,10);await expect(point).toHaveClass(/point-selected/);ok('Pointer departure keeps selection and panel actions');
  await p.locator('#chart-selection-detail').click();await expect(p.locator('#modal')).toBeVisible();
  await p.keyboard.press('Escape');await expect(p.locator('#chart-selection-detail')).toBeFocused();ok('Details return focus to the fixed panel action');
  await p.locator('#clear-chart-focus').click();await expect(p.locator('#chart-selection')).toContainText('Select a point to inspect');
  await expect(p.locator('#chart-labels')).toBeFocused();ok('Clear selection restores a stable focus target');
  await tapTopmostPoint(p);await p.locator('#chart-selection-detail').focus();
  await p.keyboard.press('Escape');await expect(p.locator('#chart-labels')).toBeFocused();
  await expect(p.locator('#chart-selection')).toContainText('Select a point to inspect');
  ok('Escape from panel clears selection without losing keyboard focus');
  const focused=()=>p.locator('.point:focus').getAttribute('data-point');
  await tapTopmostPoint(p);
  await p.locator('.point').first().focus();const firstId=await focused();
  await p.keyboard.press('ArrowRight');const nextId=await focused();
  assert.notEqual(nextId,firstId);
  // A covered focus target opens its chooser first; Escape and steer to a
  // singleton near-group where Enter opens the detail dialog directly.
  await p.keyboard.press('Enter');
  try{await expect(p.locator('#modal')).toBeVisible({timeout:10000});}catch{}
  const directDetail=await p.locator('#modal-content .detail-grid').count()>0;
  if(!directDetail){
    if(await p.locator('#modal[open]').count())await p.keyboard.press('Escape');
    for(let i=0;i<40;i++){
      const single=await p.evaluate(()=>{const el=document.activeElement;if(!el?.dataset?.point)return false;
        const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;let cluster=0;
        for(const q of document.querySelectorAll('#scatter .point')){const b=q.getBoundingClientRect();if(Math.hypot(b.x+b.width/2-cx,b.y+b.height/2-cy)<14)cluster+=Number(q.dataset.overlap||1);}
        return String(cluster)===el.dataset.overlap;});
      if(single)break;
      await p.keyboard.press('ArrowRight');
    }
    await p.keyboard.press('Enter');await expect(p.locator('#modal-content .detail-grid')).toBeVisible({timeout:15000});await p.keyboard.press('Escape');
  } else {
    await p.keyboard.press('Escape');
  }
  assert.ok(await focused(),'focus returns to a chart point after the dialog');ok('Keyboard navigation, Enter and dialog focus restoration');
  await p.locator('#chart-labels').selectOption('frontier');assert.ok(await p.locator('.frontier-label').count()>0);
  await p.locator('#chart-labels').selectOption('off');assert.equal(await p.locator('.frontier-label').count(),0);ok('Static frontier labels and None mode');
  {
    await p.locator('#chart-labels').selectOption('floating');
    await expect(p.locator('#chart-labels')).toHaveValue('floating');
    const cv=await p.locator('#scatter').boundingBox();
    await p.mouse.move(cv.x+cv.width*.5,cv.y+cv.height*.5);
    await expect(p.locator('#plot-labels .model-chip')).toHaveCount(5);
    assert.equal(await p.locator('#plot-labels .label-line').count(),5);
    const pass=await p.evaluate(()=>{const chip=document.querySelector('#plot-labels .model-chip'),r=chip.getBoundingClientRect();const el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!el?.closest?.('#plot-labels');});
    assert.equal(pass,false,'chips must never intercept pointer input');
    const fs1=await p.locator('#plot-labels .model-chip').first().evaluate(el=>getComputedStyle(el).fontSize);
    await p.mouse.move(cv.x+cv.width*.62,cv.y+cv.height*.52);await p.waitForTimeout(120);
    const fs2=await p.locator('#plot-labels .model-chip').first().evaluate(el=>getComputedStyle(el).fontSize);
    assert.equal(fs1,fs2,'chip text must not resize while floating');
    const pt=await p.locator('.point').first().boundingBox();
    const hoverId=await p.locator('.point').first().getAttribute('data-point');
    await p.mouse.move(pt.x+pt.width/2+4,pt.y+pt.height/2);await p.waitForTimeout(500);
    const nearHit=await p.evaluate((hid)=>{
      const r=document.querySelector('#scatter').getBoundingClientRect();
      const q=document.querySelector(`.point[data-point="${hid}"]`).getBoundingClientRect();
      const x=q.x+q.width/2-r.x,y=q.y+q.height/2-r.y;
      return[...document.querySelectorAll('#plot-labels .model-chip')].some(c=>{const[a,b]=c.dataset.anchor.split(',').map(Number);return Math.hypot(a-x,b-y)<=6;});
    },hoverId);
    assert.ok(nearHit,'a chip must anchor to the point under the cursor');
    const labeled=await p.evaluate(()=>[...document.querySelectorAll('#scatter .point-labeled')].map(el=>el.getAttribute('data-point')));
    assert.ok(labeled.length>0,'labeled points must be outlined while chips show');
    const paintOrder=await p.evaluate(()=>{
      const pts=[...document.querySelectorAll('#scatter .point')];
      const idx=new Map(pts.map((el,i)=>[el.getAttribute('data-point'),i]));
      const lab=[...document.querySelectorAll('#scatter .point-labeled')].map(el=>el.getAttribute('data-point'));
      const unlabeled=pts.filter(el=>!el.classList.contains('point-labeled')).map(el=>el.getAttribute('data-point'));
      return{maxUnlabeled:Math.max(...unlabeled.map(id=>idx.get(id))),minLabeled:Math.min(...lab.map(id=>idx.get(id)))};
    });
    assert.ok(paintOrder.minLabeled>paintOrder.maxUnlabeled,'labeled points must paint above all others: '+JSON.stringify(paintOrder));
    await p.waitForTimeout(1400);
    const idleFx=await p.evaluate(async()=>{
      const root=document.querySelector('#plot-labels');let n=0;
      const observer=new MutationObserver(rs=>{n+=rs.length});
      observer.observe(root,{attributes:true,childList:true,subtree:true,characterData:true});
      await new Promise(res=>setTimeout(res,300));observer.disconnect();return n;
    });
    assert.equal(idleFx,0,'floating labels must stop mutating once settled');
    await p.mouse.move(10,10);await p.waitForTimeout(500);
    assert.equal(await p.locator('#plot-labels .model-chip').count(),0,'leaving the chart clears the cluster');
    await p.locator('#chart-labels').selectOption('off');
    ok('Floating labels: nearest five, anchored, never resize or intercept, settle quietly and clear on leave');
  }
  await p.goto(base+'?labels=nearby');await expect(p.locator('#chart-labels')).toHaveValue('off');
  await p.goto(base+'?labels=all');await expect(p.locator('#chart-labels')).toHaveValue('off');
  await p.goto(base+'?labels=floating');await expect(p.locator('#chart-labels')).toHaveValue('floating');await p.goto(base);ok('Legacy shared links migrate to None; the floating mode round-trips through URLs');
  await p.goto(base);const overlapping=p.locator('.point[data-overlap]:not([data-overlap="1"])').first();
  await overlapping.click();await expect(p.locator('#chart-selection-detail')).toHaveText('Choose option');
  await p.locator('#chart-selection-detail').click();await expect(p.locator('.overlap-list button').first()).toBeVisible();
  await p.locator('.overlap-list button').first().click();await expect(p.locator('.detail-grid')).toBeVisible();await p.keyboard.press('Escape');ok('Overlapping options use the existing chooser');
  const selected=await p.locator('.point-selected').getAttribute('data-point');
  await p.locator('#expand-chart').click();await expect(p.locator(`.point-selected[data-point="${selected}"]`)).toBeVisible();
  await p.setViewportSize({width:820,height:900});await expect(p.locator(`.point-selected[data-point="${selected}"]`)).toBeVisible();ok('Selection survives expansion and resize');
  await p.setViewportSize({width:1440,height:1000});
  await p.locator('#search').fill('nonexistent-token-signal-model');await expect(p.locator('#chart-selection')).toContainText('Select a point to inspect');ok('Filtering away the selected option clears stale content');
  await p.locator('#search').fill('');await p.locator('#show-api').check();await expect(p.locator('.point').first()).toBeVisible();
  await p.selectOption('#benchmark','aa-coding-1.5');await focusIsolatedPoint(p);await expect(p.locator('#chart-selection')).toContainText('Coding score');ok('API references and Coding benchmark remain selectable');
  for(const width of [320,390,760,820,950,1100,1250,1440,1920]){
    await p.setViewportSize({width,height:900});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow at '+width);
    assert.ok(await p.locator('#chart-selection').isVisible());
  }ok('Chart and fixed panel fit phone, tablet and desktop widths');
  await p.waitForTimeout(250);
  const idleChanges=await p.evaluate(async()=>{
    const root=document.querySelector('#scatter');let count=0;
    const observer=new MutationObserver(records=>{count+=records.length});
    observer.observe(root,{attributes:true,childList:true,subtree:true,characterData:true});
    await new Promise(resolve=>setTimeout(resolve,300));observer.disconnect();return count;
  });
  assert.equal(idleChanges,0,'chart continued mutating after input stopped');ok('Chart stays idle after pointer activity');
  // Zoom/pan release: buttons, wheel, drag, keyboard and reset. The view keeps
  // the local convention — cheapest cost stays at the left edge.
  {
    await p.setViewportSize({width:1440,height:1000});
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const spansX=()=>p.evaluate(()=>{const xs=[...document.querySelectorAll('#scatter .point')].map(e=>Number(e.getAttribute('cx')));return{min:Math.min(...xs),max:Math.max(...xs)};});
    const fit=await spansX();
    assert.equal(await p.locator('#zoom-out').isDisabled(),true,'zoom-out starts disabled at the fit view');
    assert.equal(await p.locator('#zoom-reset').isDisabled(),true,'reset starts disabled at the fit view');
    assert.equal(await p.locator('#zoom-in').isEnabled(),true,'zoom-in is available once the chart is drawn');
    const id=await tapTopmostPoint(p);
    await p.locator('#zoom-in').click();
    const zoomed=await spansX();
    const ratio=(zoomed.max-zoomed.min)/(fit.max-fit.min);
    assert.ok(ratio>1.3&&ratio<1.7,'one zoom-in step scales the plot by ~1.5: '+ratio.toFixed(3));
    assert.equal(await p.locator('#zoom-out').isDisabled(),false,'zoom-out enables when zoomed in');
    assert.equal(await p.locator('#zoom-reset').isDisabled(),false,'reset enables when zoomed in');
    assert.equal(await p.locator(`.point-selected[data-point="${id}"]`).count(),1,'zoom keeps the selected point');
    await expect(p.locator('#chart-selection-detail')).toBeVisible();
    await p.locator('#zoom-reset').click();
    const back=await spansX();
    assert.ok(Math.abs((back.max-back.min)-(fit.max-fit.min))<.5,'reset restores the fit projection');
    assert.equal(await p.locator('#zoom-reset').isDisabled(),true,'reset disables again at the fit view');
    ok('Zoom buttons rescale the plot, keep the selection, and reset restores the fit view');
  }
  {
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const id=await p.locator('.point').first().getAttribute('data-point');
    const cxOf=()=>p.locator(`.point[data-point="${id}"]`).evaluate(el=>Number(el.getAttribute('cx')));
    await p.locator('.point').first().focus();
    const fitCx=await cxOf();
    await p.keyboard.press('-');
    assert.ok(Math.abs(await cxOf()-fitCx)<.01,'zoom-out at the fit view is a no-op');
    await p.keyboard.press('+');await p.keyboard.press('+');
    const zoomCx=await cxOf();
    assert.ok(Math.abs(zoomCx-fitCx)>1,'keyboard + zooms in: '+fitCx+' -> '+zoomCx);
    await p.keyboard.press('0');
    assert.ok(Math.abs(await cxOf()-fitCx)<.01,'keyboard 0 resets to the fit view');
    assert.equal(await p.locator('#zoom-reset').isDisabled(),true);
    ok('Keyboard +/− zoom and 0 reset match the buttons');
  }
  {
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const spansX=()=>p.evaluate(()=>{const xs=[...document.querySelectorAll('#scatter .point')].map(e=>Number(e.getAttribute('cx')));return{min:Math.min(...xs),max:Math.max(...xs)};});
    const fit=await spansX();
    const box=await p.locator('#scatter').boundingBox();
    const scrollBefore=await p.evaluate(()=>scrollY);
    await p.mouse.move(box.x+box.width*.55,box.y+box.height*.45);
    await p.mouse.wheel(0,-240);await p.waitForTimeout(150);
    const zoomed=await spansX();
    const ratio=(zoomed.max-zoomed.min)/(fit.max-fit.min);
    assert.ok(ratio>1.25&&ratio<1.7,'wheel-up zooms in around the cursor: '+ratio.toFixed(3));
    assert.equal(await p.evaluate(()=>scrollY),scrollBefore,'the wheel zooms the chart without scrolling the page');
    await p.mouse.dblclick(box.x+box.width*.55,box.y+box.height*.45);await p.waitForTimeout(150);
    const back=await spansX();
    assert.ok(Math.abs((back.max-back.min)-(fit.max-fit.min))<.5,'double-click resets to the fit view');
    assert.equal(await p.locator('#zoom-reset').isDisabled(),true,'double-click reset re-disables the reset control');
    ok('Wheel zooms at the cursor without scrolling the page; double-click resets');
  }
  {
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const id=await tapTopmostPoint(p);
    await p.locator('#zoom-in').click();
    const cxBefore=await p.locator(`.point[data-point="${id}"]`).evaluate(el=>Number(el.getAttribute('cx')));
    const svg=await p.locator('#scatter>svg:first-of-type').boundingBox();
    const sx=svg.x+10,sy=svg.y+10;
    await p.mouse.move(sx,sy);await p.mouse.down();
    for(let i=1;i<=8;i++)await p.mouse.move(sx-i*12,sy+i*2);
    await p.mouse.up();await p.waitForTimeout(150);
    const cxAfter=await p.locator(`.point[data-point="${id}"]`).evaluate(el=>Number(el.getAttribute('cx')));
    assert.ok(cxAfter<cxBefore-40,`drag left pans the plot left: ${cxBefore} -> ${cxAfter}`);
    assert.equal(await p.locator(`.point-selected[data-point="${id}"]`).count(),1,'the pan gesture must not select or clear from its trailing click');
    assert.equal(await p.locator('#zoom-reset').isDisabled(),false,'panning leaves an arbitrary view that reset can restore');
    await p.locator('#zoom-reset').click();
    ok('Mouse drag pans the plot and its trailing click keeps the selection');
  }
  {
    // rAF coalescing contract: a high-rate mouse delivers several pointermoves
    // per frame, so one JS task of 40 moves must rebuild the SVG once, not 40
    // times. This is the measured fix behind Q7's 118 rebuilds / 120 moves.
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    await p.locator('#zoom-in').click();
    const box=await p.locator('#scatter').boundingBox();
    await p.mouse.move(box.x+box.width*.55,box.y+box.height*.45);
    await p.mouse.down();
    const rebuilds=await p.evaluate(async ({x,y})=>{
      const scatter=document.querySelector('#scatter');
      let svgs=0;
      const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeName?.toLowerCase()==='svg')svgs+=1;});
      observer.observe(scatter,{childList:true});
      for(let i=1;i<=40;i++)scatter.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:1,pointerType:'mouse',buttons:1,clientX:x-i*2,clientY:y+i*.5}));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      observer.disconnect();
      return svgs;
    },{x:box.x+box.width*.55,y:box.y+box.height*.45});
    await p.mouse.up();
    assert.ok(rebuilds<10,`40 same-task pointermoves rebuilt the plot ${rebuilds} times; expected rAF coalescing`);
    ok('Same-task pan pointermoves coalesce to one plot rebuild per frame');
  }
  {
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    await p.selectOption('#chart-labels','frontier');
    await expect(p.locator('.frontier-label').first()).toBeVisible();
    const lineBefore=await p.locator('#scatter .frontier-line').getAttribute('points');
    await p.locator('#zoom-in').click();
    const lineAfter=await p.locator('#scatter .frontier-line').getAttribute('points');
    assert.notEqual(lineBefore,lineAfter,'the frontier line re-projects under the zoom transform');
    assert.ok(await p.locator('.frontier-label').count()>0,'frontier labels survive the zoom transform');
    // No promotion is live at this snapshot, so there is no fence to survive the
    // transform; the absence is the assertion (fence geometry is unit-tested).
    assert.equal(await p.locator('#scatter .promo-fence').count(),0,'no live promotion means no fence under zoom');
    await p.locator('#zoom-reset').click();await p.selectOption('#chart-labels','off');
    ok('Frontier layer survives zoom transforms and no retired promotion is fenced');
  }
  // A zoomed/panned window extrapolates mark coordinates, so the data layer
  // (marks, overlap badges, frontier line) must be clipped to the plot rect:
  // hit testing honours the clip, so it reads the rendered truth. No mark,
  // badge or line may be reachable — or painted — in the margin bands.
  {
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const probeLeaks=()=>p.evaluate(()=>{
      const svg=document.querySelector('#scatter>svg'),glow=svg.querySelector('.chart-glow');
      if(!svg||!glow)return{count:-1,hits:[{error:'no chart'}]};
      const rect=glow.getBoundingClientRect(),box=svg.getBoundingClientRect(),hits=[];
      const top=Math.max(box.top+1,rect.top-70),left=Math.max(box.left+1,rect.left-70),right=Math.min(box.right-1,rect.right+70),bottom=Math.min(box.bottom-1,rect.bottom+70);
      const probe=(x,y)=>{
        const el=document.elementFromPoint(x,y);if(!el)return;
        const mark=el.closest?.('.plot-mark');
        if(mark)hits.push({x:Math.round(x),y:Math.round(y),id:mark.querySelector('.point')?.dataset.point||''});
        else if(el.classList?.contains('frontier-line'))hits.push({x:Math.round(x),y:Math.round(y),id:'frontier-line'});
      };
      for(let x=left;x<=right;x+=6)for(let y=top;y<=bottom;y+=6){
        if(x>rect.left+2&&x<rect.right-2&&y>rect.top+2&&y<rect.bottom-2)continue;
        if(x<rect.left-2||x>rect.right+2||y<rect.top-2||y>rect.bottom+2)probe(x,y);
      }
      return{count:hits.length,hits:hits.slice(0,6)};
    });
    const structural=()=>p.evaluate(()=>{
      const svg=document.querySelector('#scatter>svg'),glow=svg.querySelector('.chart-glow'),cp=svg.querySelector('clipPath'),group=svg.querySelector('g[clip-path]');
      const cr=cp?.querySelector('rect');
      const near=(a,b)=>a!=null&&b!=null&&Math.abs(a-b)<0.01;
      const clipMatches=!!cr&&near(Number(cr.getAttribute('x')),Number(glow.getAttribute('x')))&&near(Number(cr.getAttribute('y')),Number(glow.getAttribute('y')))&&near(Number(cr.getAttribute('width')),Number(glow.getAttribute('width')))&&near(Number(cr.getAttribute('height')),Number(glow.getAttribute('height')));
      const marks=[...svg.querySelectorAll('.plot-mark')],line=svg.querySelector('.frontier-line');
      return{clipMatches,group:!!group,marksClipped:marks.length>0&&marks.every(m=>!!m.closest('g[clip-path]')),lineClipped:line?!!line.closest('g[clip-path]'):true};
    });
    const states=[];
    states.push({name:'fit',leaks:await probeLeaks(),s:await structural()});
    await p.locator('#zoom-in').click();await p.waitForTimeout(80);
    states.push({name:'mid-zoom',leaks:await probeLeaks(),s:await structural()});
    {
      const box=await p.locator('#scatter').boundingBox();
      await p.mouse.move(box.x+box.width*.4,box.y+box.height*.35);
      for(let i=0;i<4;i++){await p.mouse.wheel(0,-240);await p.waitForTimeout(60);}
      await p.waitForTimeout(120);
      states.push({name:'deep-zoom',leaks:await probeLeaks(),s:await structural()});
    }
    {
      const svg=await p.locator('#scatter>svg:first-of-type').boundingBox();
      const sx=svg.x+12,sy=svg.y+12;
      await p.mouse.move(sx,sy);await p.mouse.down();
      await p.mouse.move(sx+120,sy+40);await p.mouse.move(sx+240,sy+70);
      await p.waitForTimeout(80);
      states.push({name:'mid-pan',leaks:await probeLeaks(),s:await structural()});
      await p.mouse.move(sx+300,sy+90);await p.mouse.up();await p.waitForTimeout(80);
      states.push({name:'after-pan',leaks:await probeLeaks(),s:await structural()});
    }
    const bad=states.filter(st=>st.leaks.count!==0||!st.s.clipMatches||!st.s.group||!st.s.marksClipped||!st.s.lineClipped).map(st=>({state:st.name,...st.leaks,structural:st.s}));
    assert.deepEqual(bad,[],'the data layer escaped the plot rect: '+JSON.stringify(bad));
    await p.locator('#zoom-reset').click();
    ok('Zoomed marks, overlap badges and the frontier line stay clipped inside the plot rect at fit, mid-zoom, deep-zoom, mid-pan and panned states');
  }
  {
    await p.setViewportSize({width:1100,height:1000});
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const spansX=()=>p.evaluate(()=>{const xs=[...document.querySelectorAll('#scatter .point')].map(e=>Number(e.getAttribute('cx')));return{min:Math.min(...xs),max:Math.max(...xs)};});
    const fit=await spansX();
    await p.locator('#zoom-in').click();
    await p.setViewportSize({width:900,height:1000});await p.waitForTimeout(400);
    assert.equal(await p.locator('#zoom-reset').isDisabled(),false,'the zoom view survives a resize re-render');
    await p.setViewportSize({width:1100,height:1000});await p.waitForTimeout(400);
    await p.locator('#zoom-reset').click();
    const back=await spansX();
    assert.ok(Math.abs((back.max-back.min)-(fit.max-fit.min))<.5,'reset re-fits the resized projection');
    await p.setViewportSize({width:1440,height:1000});
    ok('Zoom state survives resize re-renders and reset re-fits the new size');
  }
  const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const tp=await touch.newPage();tp.on('pageerror',e=>errors.push(e.message));
  await tp.goto(base);await expect(tp.locator('.point').first()).toBeVisible();
  const chartBox=await tp.locator('#scatter>svg:first-of-type').boundingBox(),touchSession=await touch.newCDPSession(tp);
  const x=Math.round(chartBox.x+chartBox.width*.5),start=Math.round(chartBox.y+chartBox.height*.6),scrollBefore=await tp.evaluate(()=>scrollY);
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start}]});
  for(let dy=20;dy<=100;dy+=20)await touchSession.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:start-dy}]});
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(()=>tp.evaluate(()=>scrollY)).toBeGreaterThan(scrollBefore);
  await expect(tp.locator('#chart-selection')).toContainText('Select a point to inspect');
  const tapId=await tp.evaluate(`${hitTestablePoint}('#scatter .point')?.dataset.point||null`);
  assert.ok(tapId,'a hit-testable chart point must exist on touch too');
  await tp.locator(`.point[data-point="${tapId}"]`).tap();await expect(tp.locator('#chart-selection-detail')).toBeVisible();
  await tp.locator('#chart-labels').selectOption('floating');
  await tp.locator('#scatter').scrollIntoViewIfNeeded();await tp.waitForTimeout(120);
  const cb=await tp.locator('#scatter>svg:first-of-type').boundingBox();
  const sx=Math.round(cb.x+cb.width*.5),sy=Math.round(cb.y+cb.height*.4);
  assert.ok(sy>8&&sy<800,'the drag must stay inside the viewport: '+JSON.stringify({cb,sx,sy}));
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy}]});
  for(let i=1;i<=6;i++)await touchSession.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx+i*12,y:sy}]});
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(tp.locator('.label-dot')).toBeVisible();
  const tc=await tp.locator('#plot-labels .model-chip').count();
  assert.ok(tc>0&&tc<=3,'narrow charts label at most three models: '+tc);
  const dotBefore=await tp.locator('.label-dot').evaluate(el=>el.style.transform);
  await expect(tp.locator('#label-lock')).toBeVisible();
  // Chromium can merge a synthetic tap fired within ~300ms of a touch drag into
  // the previous gesture window (pointer events, no click). Pace it like a real
  // user: wait out the window and re-tap if the first tap was swallowed.
  let lockEngaged=false;
  for(let attempt=0;attempt<3&&!lockEngaged;attempt++){
    await tp.waitForTimeout(attempt?350:420);
    await tp.locator('#label-lock').tap();
    try{await expect(tp.locator('#label-lock')).toHaveAttribute('aria-pressed','true',{timeout:900});lockEngaged=true;}catch{}
  }
  assert.ok(lockEngaged,'the lock tap must toggle aria-pressed');
  const sx2=sx+80;
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx2,y:sy}]});
  for(let i=1;i<=6;i++)await touchSession.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx2+i*12,y:sy}]});
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await tp.waitForTimeout(150);
  assert.equal(await tp.locator('.label-dot').evaluate(el=>el.style.transform),dotBefore,'a locked dot must not move');
  await tp.close();await touch.close();ok('Touch selects a point without a moving callout');
  assert.deepEqual(errors,[]);ok('No chart page errors or failed first-party assets');
  if(process.env.STANDALONE_PATH){const f=await context.newPage();f.on('pageerror',e=>errors.push(e.message));await f.goto('file://'+process.env.STANDALONE_PATH);await expect(f.locator('.point').first()).toBeVisible();
    const fid=await f.evaluate(`${hitTestablePoint}('#scatter .point')?.dataset.point||null`);
    assert.ok(fid,'the standalone chart must expose a hit-testable point');
    await f.locator(`.point[data-point="${fid}"]`).click();await expect(f.locator('#chart-selection-detail')).toBeVisible();await f.close();ok('Standalone chart selection works');}
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
