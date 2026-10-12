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
const hitTestablePoint=`(sel=>{const pts=[...document.querySelectorAll(sel)];
  return pts.find(el=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return false;
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el;});})`;
async function tapTopmostPoint(p,sel='#scatter .point'){
  const id=await p.evaluate(`${hitTestablePoint}('${sel}')?.dataset.point||null`);
  assert.ok(id,'a hit-testable chart point must exist');
  await p.locator(`.point[data-point="${id}"]`).click();
  return id;
}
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
  await p.locator('.point').first().click();await p.locator('#chart-selection-detail').focus();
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
  await p.selectOption('#benchmark','aa-coding-1.5');await p.locator('.point').first().focus();await expect(p.locator('#chart-selection')).toContainText('Coding score');ok('API references and Coding benchmark remain selectable');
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
