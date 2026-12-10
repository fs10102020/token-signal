// Floating selection-overview card: wide-viewport PiP behavior, edge docking and mobile parity.
// Run the local server first, then:
//   env TEST_URL=http://127.0.0.1:3000 node scripts/check-float-card.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-float-card';fs.mkdirSync(out,{recursive:true});
// Keep the real scrollbar so the right-edge gutter is observable.
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage'],ignoreDefaultArgs:['--hide-scrollbars']});
const checks=[],failures=[],errors=[];
const box=(p,sel)=>p.locator(sel).evaluate(el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}});
const pos=p=>box(p,'#stats-card');
const clientW=p=>p.evaluate(()=>document.documentElement.clientWidth);
const clientH=p=>p.evaluate(()=>document.documentElement.clientHeight);
const handleCenter=async p=>{const b=await p.locator('#stats-handle').boundingBox();return{x:b.x+b.width/2,y:b.y+b.height/2}};
async function drag(p,from,to,{steps=10,delay=0,hold=0}={}){
  await p.mouse.move(from.x,from.y);await p.mouse.down();
  for(let i=1;i<=steps;i++){await p.mouse.move(from.x+(to.x-from.x)*i/steps,from.y+(to.y-from.y)*i/steps);if(delay)await p.waitForTimeout(delay);}
  if(hold)await p.waitForTimeout(hold);
  await p.mouse.up();
}
async function dragIntoEdge(p,side,y){
  const from=await handleCenter(p);
  const target=side==='left'?-140:(await clientW(p))+140;
  await drag(p,from,{x:target,y},{steps:12,delay:12});
}
async function stable(p,timeout=2500){
  let last=await pos(p),same=0;
  const start=Date.now();
  while(Date.now()-start<timeout){
    await p.waitForTimeout(80);
    const now=await pos(p);
    if(Math.abs(now.x-last.x)<.1&&Math.abs(now.y-last.y)<.1){if(++same>=3)return now;}
    else same=0;
    last=now;
  }
  return last;
}
const dockState=p=>p.evaluate(()=>{
  const card=document.querySelector('#stats-card'),r=card.getBoundingClientRect();
  const dock=document.querySelector('#stats-dock'),stats=document.querySelector('#stats'),handle=document.querySelector('#stats-handle');
  return{left:r.left,top:r.top,width:r.width,height:r.height,right:r.right,bottom:r.bottom,docked:document.documentElement.dataset.statsDocked||null,aria:dock.getAttribute('aria-expanded'),animations:card.getAnimations().length,statsVisibility:getComputedStyle(stats).visibility,handleVisibility:getComputedStyle(handle).visibility,dockVisibility:getComputedStyle(dock).visibility,dockPointer:getComputedStyle(dock).pointerEvents,flip:getComputedStyle(dock.querySelector('.icon')).transform,clientW:document.documentElement.clientWidth,clientH:document.documentElement.clientHeight,stored:localStorage.getItem('ts-stats-card')};
});
async function scenario(name,{viewport={width:1440,height:1000},reducedMotion='no-preference',stored=null}={},run){
  const context=await browser.newContext({viewport,reducedMotion,colorScheme:'dark'});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
    window.audit={pending:new Set(),calls:0};
    window.requestAnimationFrame=fn=>{let id=raf(t=>{audit.pending.delete(id);audit.calls++;fn(t)});audit.pending.add(id);return id};
    window.cancelAnimationFrame=id=>{audit.pending.delete(id);cancel(id)};
  });
  if(stored)await p.addInitScript(value=>localStorage.setItem('ts-stats-card',value),JSON.stringify(stored));
  try{await p.goto(base);await p.waitForSelector('.bar-row');await run(p);checks.push(name);console.log('PASS',name);}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message);}
  finally{await context.close();}
}
try{
  await scenario('Wide viewports float the card with a scrollbar-safe gutter and click-through body',{},async p=>{
    assert.equal(await p.locator('#stats-shell').evaluate(el=>getComputedStyle(el).position),'fixed');
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.statsReady),'1');
    assert.ok(await p.getByRole('button',{name:'Move statistics card'}).isVisible());
    assert.equal(await p.locator('#stats .stat').count(),4);
    assert.equal(await p.locator('#stats').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    assert.equal(await p.locator('#stats-handle').evaluate(el=>getComputedStyle(el).pointerEvents),'auto');
    const handle=await box(p,'#stats-handle');
    assert.ok(handle.height>=40,`handle target ${handle.height}px`);
    const card=await pos(p),cw=await clientW(p);
    assert.ok(await p.evaluate(()=>innerWidth-document.documentElement.clientWidth)>8,'a real scrollbar is expected for this regression');
    assert.ok(card.x>=0&&card.y>=0&&card.right<=cw-11.5&&card.bottom<=1000,JSON.stringify({card,cw}));
    const pass=await p.evaluate(()=>{
      const r=document.querySelector('#stats-shell').getBoundingClientRect();
      const el=document.elementFromPoint(r.x+r.width/2,r.y+r.height*.8);
      return {inside:!!el?.closest?.('#stats-shell'),tag:el?.tagName};
    });
    assert.equal(pass.inside,false,JSON.stringify(pass));
    await p.setViewportSize({width:390,height:844});
    await expect(p.locator('#mobile-summary')).toBeVisible();
    await p.locator('#mobile-summary-toggle').click();
    await expect(p.locator('#mobile-summary-details .stat')).toHaveCount(4);
    assert.equal(await p.locator('#mobile-summary-details').textContent(),await p.locator('#stats').textContent());
    await p.setViewportSize({width:1440,height:1000});
    await p.screenshot({path:out+'/wide-card.png'});
  });
  await scenario('A slow drag settles exactly where it is dropped, away from the edges',{},async p=>{
    const start=await pos(p),from=await handleCenter(p);
    await drag(p,from,{x:from.x+(300-start.x),y:from.y+(300-start.y)},{steps:10,delay:25,hold:200});
    const settled=await stable(p);
    assert.ok(Math.abs(settled.x-300)<=1.5&&Math.abs(settled.y-300)<=1.5,JSON.stringify(settled));
    const cw=await clientW(p);
    const corners=[[12,12],[cw-settled.width-12,12],[12,1000-settled.height-12],[cw-settled.width-12,1000-settled.height-12]];
    assert.ok(Math.min(...corners.map(([x,y])=>Math.hypot(settled.x-x,settled.y-y)))>40,JSON.stringify({settled,corners,cw}));
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.statsDocked||null),null);
    const stored=JSON.parse(await p.evaluate(()=>localStorage.getItem('ts-stats-card')));
    assert.ok(Math.abs(stored.x-settled.x)<=1&&Math.abs(stored.y-settled.y)<=1&&!stored.docked,JSON.stringify({stored,settled}));
    await p.reload();await p.waitForSelector('.bar-row');
    const restored=await stable(p);
    assert.ok(Math.abs(restored.x-settled.x)<=1.5&&Math.abs(restored.y-settled.y)<=1.5,JSON.stringify({restored,settled}));
    await p.screenshot({path:out+'/wide-dropped-anywhere.png'});
  });
  await scenario('A quick throw carries past release, stops in bounds and leaves no recurring frames',{},async p=>{
    const start=await pos(p);
    // A throw only produces momentum when the velocity tracker sees movement between
    // pointer events. On a contended host a synthetic burst can sample as zero, which
    // is a gesture artefact rather than a card defect, so re-throw up to three times
    // and record each attempt; a card that never carries momentum still fails.
    let released,settled,moved=false;
    const attempts=[];
    for(let attempt=0;attempt<3&&!moved;attempt++){
      const from=await handleCenter(p);
      await drag(p,from,{x:from.x-40,y:from.y-240},{steps:attempt?6:4,delay:attempt?10:8,hold:0});
      released=await pos(p);
      settled=await stable(p);
      moved=settled.y<released.y-40;
      attempts.push({attempt:attempt+1,releasedY:Math.round(released.y),settledY:Math.round(settled.y),moved});
      if(!moved)await p.waitForTimeout(150);
    }
    if(attempts.length>1)console.log('throw attempts:',JSON.stringify(attempts));
    assert.ok(moved,`momentum missing: ${JSON.stringify({released,settled,attempts})}`);
    const cw=await clientW(p);
    assert.ok(settled.x>=12&&settled.right<=cw-11.5&&settled.y>=12&&settled.bottom<=988,JSON.stringify({settled,cw}));
    assert.ok(Math.abs(settled.x-start.x)>20||Math.abs(settled.y-start.y)>20,'throw did not move the card');
    await p.waitForTimeout(250);
    const idle=await p.evaluate(()=>({pending:audit.pending.size,calls:audit.calls}));
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>audit.calls),idle.calls,'animation keeps running after settling');
    assert.equal(idle.pending,0);
  });
  await scenario('Dragging into the left edge gives elasticity, then docks into a chevron tab',{},async p=>{
    const from=await handleCenter(p);
    await p.mouse.move(from.x,from.y);await p.mouse.down();
    for(let i=1;i<=8;i++){await p.mouse.move(from.x-i*220,from.y-i*14);await p.waitForTimeout(16);}
    const stretched=await pos(p);
    assert.ok(stretched.x<12,'no elastic give at the edge: '+JSON.stringify(stretched));
    assert.ok(stretched.x>-1440,'elastic give is unbounded: '+JSON.stringify(stretched));
    await p.waitForTimeout(120);await p.mouse.up();
    await p.waitForTimeout(60);
    const mid=await dockState(p);
    assert.equal(mid.docked,'left',JSON.stringify(mid));
    assert.ok(mid.animations>=1,'morph animation should be running: '+JSON.stringify(mid));
    await p.waitForTimeout(650);
    const d=await dockState(p);
    assert.equal(d.docked,'left');assert.equal(d.aria,'false');
    assert.ok(Math.abs(d.left)<=.5&&Math.abs(d.width-40)<=.5&&Math.abs(d.height-112)<=.5,JSON.stringify(d));
    assert.equal(d.statsVisibility,'hidden');assert.equal(d.handleVisibility,'hidden');assert.equal(d.dockVisibility,'visible');assert.equal(d.dockPointer,'auto');
    assert.equal(d.flip,'none');assert.equal(d.animations,0);
    const leftRadius=await p.locator('#stats-card').evaluate(el=>({actual:getComputedStyle(el).borderRadius,expected:getComputedStyle(document.documentElement).getPropertyValue('--radius-frame').trim()}));
    assert.equal(leftRadius.actual,leftRadius.expected,'docked-left card keeps rounded corners on every side: '+JSON.stringify(leftRadius));
    await p.screenshot({path:out+'/docked-left.png'});
    const beforeUndock=JSON.parse(d.stored);
    await p.locator('#stats-dock').click();
    await p.waitForTimeout(60);
    const umid=await dockState(p);
    assert.ok(umid.animations>=1,JSON.stringify(umid));
    await p.waitForTimeout(650);
    const u=await dockState(p);
    assert.equal(u.docked,null);assert.equal(u.aria,'true');
    assert.ok(Math.abs(u.width-640)<=1,JSON.stringify(u));
    assert.ok(Math.abs(u.left-beforeUndock.restore.x)<=2&&Math.abs(u.top-beforeUndock.restore.y)<=2,JSON.stringify({u,beforeUndock}));
    assert.equal(await p.evaluate(()=>document.activeElement.id),'stats-handle');
    assert.equal(u.animations,0);
  });
  await scenario('A dominant horizontal fling docks to the right with a flipped chevron and scrollbar gutter',{},async p=>{
    const cw=await clientW(p),from=await handleCenter(p);
    await drag(p,from,{x:cw+120,y:from.y-30},{steps:5,hold:0});
    await p.waitForTimeout(650);
    const d=await dockState(p);
    assert.equal(d.docked,'right',JSON.stringify(d));
    assert.ok(Math.abs(d.right-(cw-6))<=.5,JSON.stringify({d,cw}));
    assert.equal(d.flip,'matrix(-1, 0, 0, 1, 0, 0)',JSON.stringify(d));
    assert.equal(d.aria,'false');
    assert.ok(d.left>=0&&d.right<=cw,JSON.stringify(d));
    const rightRadius=await p.locator('#stats-card').evaluate(el=>({actual:getComputedStyle(el).borderRadius,expected:getComputedStyle(document.documentElement).getPropertyValue('--radius-frame').trim()}));
    assert.equal(rightRadius.actual,rightRadius.expected,'docked-right card keeps rounded corners on every side: '+JSON.stringify(rightRadius));
    await p.screenshot({path:out+'/docked-right.png'});
    await p.locator('#stats-dock').click();await p.waitForTimeout(650);
    assert.equal((await dockState(p)).docked,null);
  });
  await scenario('The docked state and vertical position restore on reload without an expanded flash',{},async p=>{
    await dragIntoEdge(p,'left',260);
    await p.waitForTimeout(650);
    const docked=await dockState(p);
    assert.equal(docked.docked,'left');
    // Record every frame's position through the reload: the pre-fix load handler
    // clamped a docked pill with un-docked bounds, snapping it to x=12 for a
    // frame before the resize observer re-pinned it. The final state alone
    // cannot see that snap; this per-frame trail can.
    await p.addInitScript(()=>{
      window.__dockTrail=[];
      const tick=()=>{
        const el=document.querySelector('#stats-card');
        if(el&&window.__dockTrail.length<900){const r=el.getBoundingClientRect();window.__dockTrail.push({x:+r.x.toFixed(2),docked:document.documentElement.dataset.statsDocked||null});}
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await p.reload();await p.waitForSelector('.bar-row');
    const restored=await dockState(p);
    assert.equal(restored.docked,'left',JSON.stringify(restored));
    assert.ok(Math.abs(restored.top-docked.top)<=1.5,JSON.stringify({docked,restored}));
    assert.ok(Math.abs(restored.left - docked.left) <= 1.5, JSON.stringify({docked, restored}));
    assert.ok(Math.abs(restored.width-40)<=.5&&Math.abs(restored.height-112)<=.5,JSON.stringify(restored));
    assert.equal(restored.animations,0,'restore must not animate');
    assert.equal(restored.handleVisibility,'hidden');
    await p.screenshot({path:out+'/docked-restored.png'});
    const dockTrail=await p.evaluate(()=>window.__dockTrail);
    const snapped=dockTrail.filter(f=>f.docked==='left'&&Math.abs(f.x)>1.5);
    assert.equal(snapped.length,0,'a docked-left frame deviated from the edge during reload: '+JSON.stringify(snapped.slice(0,5)));
  });
  await scenario('The right-docked pill keeps its gutter offset on reload',{},async p=>{
    await dragIntoEdge(p,'right',260);
    await p.waitForTimeout(650);
    const docked=await dockState(p);
    assert.equal(docked.docked,'right');
    await p.reload();await p.waitForSelector('.bar-row');
    const restored=await dockState(p);
    assert.equal(restored.docked,'right',JSON.stringify(restored));
    assert.ok(Math.abs(restored.top-docked.top)<=1.5,JSON.stringify({docked,restored}));
    assert.ok(Math.abs(restored.left - docked.left) <= 1.5, JSON.stringify({docked, restored}));
    assert.ok(Math.abs(restored.width-40)<=.5&&Math.abs(restored.height-112)<=.5,JSON.stringify(restored));
    assert.equal(restored.animations,0,'restore must not animate');
    assert.equal(restored.handleVisibility,'hidden');
    await p.screenshot({path:out+'/docked-restored-right.png'});
  });
  await scenario('Placement suppresses animation and docking still snaps instantly',{reducedMotion:'reduce'},async p=>{
    const from=await handleCenter(p);
    await drag(p,from,{x:from.x-500,y:from.y-250},{steps:4});
    const released=await pos(p);
    await p.waitForTimeout(400);
    const settled=await pos(p);
    assert.ok(Math.abs(settled.x-released.x)<1&&Math.abs(settled.y-released.y)<1,JSON.stringify({released,settled}));
    assert.ok(settled.x>=-1&&settled.y>=-1);
    await dragIntoEdge(p,'left',released.y);
    await p.waitForTimeout(30);
    const mid=await dockState(p);
    assert.equal(mid.docked,'left');assert.equal(mid.animations,0,JSON.stringify(mid));
    assert.ok(Math.abs(mid.left)<=.5&&Math.abs(mid.width-40)<=.5,JSON.stringify(mid));
    await p.locator('#stats-dock').click();
    await p.waitForTimeout(30);
    const u=await dockState(p);
    assert.equal(u.docked,null);assert.equal(u.animations,0);assert.ok(Math.abs(u.width-640)<=1,JSON.stringify(u));
  });
  await scenario('Keyboard users move the card in steps; Home undocks and resets it',{},async p=>{
    const handle=p.getByRole('button',{name:'Move statistics card'});
    await dragIntoEdge(p,'left',300);await p.waitForTimeout(650);
    assert.equal((await dockState(p)).docked,'left');
    await p.locator('#stats-dock').focus();
    await p.keyboard.press('Home');await p.waitForTimeout(650);
    const home=await dockState(p);
    assert.equal(home.docked,null,'Home must undock');
    const cw=await clientW(p),ch=await clientH(p);
    assert.ok(Math.abs(home.left-(cw-home.width-12))<=1&&Math.abs(home.top-(ch-home.height-10))<=1,JSON.stringify({home,cw,ch}));
    await p.locator('#stats-handle').focus();
    await p.keyboard.press('ArrowLeft');
    assert.equal(Math.round((await pos(p)).x),Math.round(home.left-32));
    await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowUp');
    assert.equal(Math.round((await pos(p)).y),Math.round(home.top-64));
    await p.keyboard.press('Shift+ArrowLeft');
    assert.equal(Math.round((await pos(p)).x),Math.round(home.left-32-96));
    await p.keyboard.press('Shift+ArrowRight');
    assert.equal(Math.round((await pos(p)).x),Math.round(home.left-32));
  });
  await scenario('Interrupted pointer capture ends the drag without docking and permits another gesture',{},async p=>{
    const handle=p.locator('#stats-handle');
    await handle.evaluate(el=>el.addEventListener('pointerdown',e=>window.auditPointerId=e.pointerId,{once:true}));
    const from=await handleCenter(p);
    await p.mouse.move(from.x,from.y);await p.mouse.down();
    await p.mouse.move(from.x-120,from.y-90);
    assert.equal(await p.locator('#stats-shell').evaluate(el=>el.classList.contains('dragging')),true);
    await handle.evaluate(el=>el.releasePointerCapture(window.auditPointerId));
    await p.mouse.move(100,100);
    assert.equal(await p.locator('#stats-shell').evaluate(el=>el.classList.contains('dragging')),false);
    const settled=await stable(p);
    const cw=await clientW(p);
    assert.ok(settled.x>=12&&settled.y>=12&&settled.right<=cw-11.5&&settled.bottom<=988,JSON.stringify(settled));
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.statsDocked||null),null);
    await p.mouse.up();
    const next=await handleCenter(p);
    await drag(p,next,{x:next.x-60,y:next.y-40},{steps:6,hold:200});
    const moved=await stable(p);
    assert.ok(moved.x<settled.x-40&&moved.y<settled.y-20,JSON.stringify({settled,moved}));
  });
  await scenario('The comparison tray claims the lower edge without covering the docked tab',{},async p=>{
    await dragIntoEdge(p,'left',700);await p.waitForTimeout(650);
    await p.locator('.compare-checkbox').first().check();
    await expect(p.locator('#compare-tray')).toBeVisible();
    await p.waitForTimeout(400);
    const settled=await dockState(p);
    const tray=await box(p,'#compare-tray');
    assert.ok(settled.bottom<=tray.y+1,JSON.stringify({settled,tray}));
    assert.equal(settled.docked,'left');
    await p.locator('#clear-compare').click();
    await expect(p.locator('#compare-tray')).toBeHidden();
  });
  await scenario('Mobile widths and portrait desktops keep the existing flow implementation',{viewport:{width:390,height:844}},async p=>{
    assert.equal(await p.locator('#stats').evaluate(el=>getComputedStyle(el).display),'none');
    assert.equal(await p.locator('#stats-handle').evaluate(el=>getComputedStyle(el).display),'none');
    assert.equal(await p.locator('#stats-shell').evaluate(el=>getComputedStyle(el).display),'contents');
    assert.ok(await p.locator('#mobile-summary').isVisible());
    await p.setViewportSize({width:700,height:400});
    assert.equal(await p.locator('#stats').evaluate(el=>getComputedStyle(el).display),'none');
    assert.ok(await p.locator('#mobile-summary').isVisible());
    await p.setViewportSize({width:800,height:1000});
    assert.notEqual(await p.locator('#stats').evaluate(el=>getComputedStyle(el).display),'none');
    assert.equal(await p.locator('#stats-shell').evaluate(el=>getComputedStyle(el).position),'static');
    assert.equal(await p.locator('#stats-handle').evaluate(el=>getComputedStyle(el).display),'none');
    assert.ok(await p.locator('#stats').evaluate(el=>el.getBoundingClientRect().width>=700));
  });
  await scenario('Exactly 4:3 floats; a portrait aspect stays in document flow',{viewport:{width:1024,height:768}},async p=>{
    assert.equal(await p.locator('#stats-shell').evaluate(el=>getComputedStyle(el).position),'fixed');
    await p.setViewportSize({width:1024,height:800});
    assert.equal(await p.locator('#stats-shell').evaluate(el=>getComputedStyle(el).position),'static');
    assert.equal(await p.locator('#stats-handle').evaluate(el=>getComputedStyle(el).display),'none');
  });
  await scenario('A mid-screen throw never docks and stops work when settled',{},async p=>{
    // A fast leftward throw released mid-screen: velocity alone must not dock.
    const from=await handleCenter(p);
    await drag(p,from,{x:from.x-330,y:from.y-40},{steps:4,hold:0});
    await p.waitForTimeout(1400);
    const thrown=await dockState(p);
    assert.equal(thrown.docked,null,JSON.stringify(thrown));
    assert.ok(thrown.left>=12&&thrown.right<=thrown.clientW-11.5,JSON.stringify(thrown));
    const idle=await p.evaluate(()=>({pending:audit.pending.size,calls:audit.calls}));
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>audit.calls),idle.calls,'animation keeps running after settling');
    assert.equal(idle.pending,0);
  });
  await scenario('A throw released inside the edge may glide to it but cannot dock',{},async p=>{
    // Place the card slowly at mid-screen so the release position is well inside.
    const from=await handleCenter(p);
    await drag(p,from,{x:from.x-400,y:from.y-380},{steps:12,delay:20,hold:250});
    const placed=await pos(p);
    assert.ok(placed.x>200&&placed.y>200,JSON.stringify(placed));
    const from2=await handleCenter(p);
    // Fast leftward throw released with the card still ~150px inside the edge.
    await drag(p,from2,{x:from2.x-(placed.x-150),y:from2.y-20},{steps:4,hold:0});
    const released=await pos(p);
    assert.ok(released.x>36,JSON.stringify({released,placed}));
    await p.waitForTimeout(1400);
    const slid=await dockState(p);
    assert.equal(slid.docked,null,JSON.stringify(slid));
    assert.ok(slid.left>=12&&slid.right<=slid.clientW-11.5,JSON.stringify(slid));
  });
  await scenario('A release with 24px of the card past an edge docks; dragging back inside cancels',{},async p=>{
    const b=await pos(p),from=await handleCenter(p);
    const offX=from.x-b.x;
    // Carry ~34px of the card past the left edge, hold so the frame applies, release.
    await drag(p,from,{x:-34+offX,y:from.y-6},{steps:12,delay:10,hold:120});
    await p.waitForTimeout(650);
    const d=await dockState(p);
    assert.equal(d.docked,'left',JSON.stringify(d));
    assert.ok(Math.abs(d.left)<=.5&&Math.abs(d.width-40)<=.5,JSON.stringify(d));
    await p.locator('#stats-dock').click();await p.waitForTimeout(650);
    assert.equal((await dockState(p)).docked,null);
    // Past the edge, then deliberately back inside before release: no docking.
    const b2=await pos(p),from2=await handleCenter(p);
    const offX2=from2.x-b2.x;
    const out=-34+offX2,inside=180+offX2;
    await p.mouse.move(from2.x,from2.y);await p.mouse.down();
    for(let i=1;i<=10;i++){await p.mouse.move(from2.x+(out-from2.x)*i/10,from2.y-6*i/10);await p.waitForTimeout(12);}
    await p.waitForTimeout(120);
    for(let i=1;i<=10;i++){await p.mouse.move(out+(inside-out)*i/10,from2.y-6);await p.waitForTimeout(12);}
    await p.waitForTimeout(120);await p.mouse.up();
    await p.waitForTimeout(650);
    const back=await dockState(p);
    assert.equal(back.docked,null,JSON.stringify(back));
    assert.ok(back.left>=12,JSON.stringify(back));
  });
  await scenario('Pointer cancellation past the edge settles safely without docking',{},async p=>{
    const handle=p.locator('#stats-handle');
    await handle.evaluate(el=>el.addEventListener('pointerdown',e=>window.auditPointerId=e.pointerId,{once:true}));
    const b=await pos(p),from=await handleCenter(p);
    const offX=from.x-b.x;
    await p.mouse.move(from.x,from.y);await p.mouse.down();
    for(let i=1;i<=10;i++){await p.mouse.move(from.x+(-34+offX-from.x)*i/10,from.y-8*i/10);await p.waitForTimeout(12);}
    await p.waitForTimeout(100);
    await handle.evaluate((el,id)=>el.dispatchEvent(new PointerEvent('pointercancel',{pointerId:id,bubbles:true,cancelable:true})),await p.evaluate(()=>window.auditPointerId));
    await p.waitForTimeout(80);
    const cancelled=await dockState(p);
    assert.equal(cancelled.docked,null,JSON.stringify(cancelled));
    assert.equal(await p.locator('#stats-shell').evaluate(el=>el.classList.contains('dragging')),false);
    assert.ok(cancelled.left>=12&&cancelled.right<=cancelled.clientW-11.5,JSON.stringify(cancelled));
    await p.mouse.up();
    const settled=await stable(p);
    assert.ok(settled.x>=12&&settled.right<=cancelled.clientW-11.5,JSON.stringify({settled,cancelled}));
  });
  await scenario('End docks to the nearest side; Enter and Space restore the tab',{},async p=>{
    const handle=p.getByRole('button',{name:'Move statistics card'});
    await handle.focus();
    const before=await pos(p),cw=await clientW(p);
    await p.keyboard.press('End');
    await p.waitForTimeout(60);
    const mid=await dockState(p);
    assert.ok(mid.docked==='left'||mid.docked==='right',JSON.stringify(mid));
    assert.ok(mid.animations>=1,'End should animate the dock: '+JSON.stringify(mid));
    await p.waitForTimeout(650);
    const d=await dockState(p);
    assert.equal(d.docked,before.x+before.width/2<cw/2?'left':'right',JSON.stringify({d,before,cw}));
    assert.equal(d.aria,'false');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'stats-dock','focus should follow the docked tab');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(650);
    const u=await dockState(p);
    assert.equal(u.docked,null);assert.equal(u.aria,'true');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'stats-handle');
    await p.keyboard.press('End');await p.waitForTimeout(650);
    assert.notEqual((await dockState(p)).docked,null);
    await p.locator('#stats-dock').focus();
    await p.keyboard.press(' ');
    await p.waitForTimeout(650);
    assert.equal((await dockState(p)).docked,null);
  });
  await scenario('The dock tuck slides and blurs without resizing content, and the tab pops in late',{},async p=>{
    const hint=await p.locator('#stats-handle-hint').textContent();
    assert.match(hint,/24 pixels/);
    assert.match(hint,/End/);
    assert.match(hint,/Enter or Space/);
    const before=await p.evaluate(()=>{const s=document.querySelector('#stats .stat strong');return{fs:getComputedStyle(s).fontSize,statW:document.querySelector('#stats').getBoundingClientRect().width};});
    const b=await pos(p),from=await handleCenter(p);
    const offX=from.x-b.x;
    await drag(p,from,{x:-40+offX,y:from.y-10},{steps:10,delay:10,hold:120});
    await p.waitForTimeout(200);
    const mid=await p.evaluate(()=>{
      const shell=document.querySelector('#stats-shell');
      const anims=document.getAnimations().filter(a=>{const t=a.effect&&a.effect.target;return t&&shell.contains(t);}).map(a=>{const t=a.effect.target;return{dur:a.effect.getTiming().duration,props:[...new Set(a.effect.getKeyframes().flatMap(k=>Object.keys(k)))],transforms:a.effect.getKeyframes().map(k=>String(k.transform||'')),inCard:!!(t.closest?.('#stats-card')&&!t.closest?.('#stats-dock'))}});
      const st=document.querySelector('#stats');
      return{anims,fs:getComputedStyle(document.querySelector('#stats .stat strong')).fontSize,statW:st.getBoundingClientRect().width,filter:getComputedStyle(st).filter};
    });
    assert.ok(mid.anims.length>=2,JSON.stringify(mid));
    for(const a of mid.anims){
      assert.equal(a.props.includes('width')||a.props.includes('height'),false,JSON.stringify(a));
      assert.ok(a.dur<=340,JSON.stringify(a));
      assert.ok(!a.transforms.some(t=>/scale\(|scaleX\(|scaleY\(|scale3d\(/.test(t))||!a.inCard,'the tuck must never scale card content (chevron pop excluded): '+JSON.stringify(a));
    }
    assert.ok(mid.anims.some(a=>a.props.some(pr=>/clip/i.test(pr))),'a clip animation drives the tuck: '+JSON.stringify(mid.anims));
    assert.equal(mid.fs,before.fs,'font size must not change during the tuck');
    assert.ok(Math.abs(mid.statW-before.statW)<=1,JSON.stringify({before,mid}));
    assert.match(mid.filter,/blur\(([1-9](\.\d+)?|10)px\)/,JSON.stringify(mid));
    await p.waitForTimeout(650);
    const d=await dockState(p);
    assert.equal(d.docked,'left');assert.equal(d.animations,0);
    assert.ok(Math.abs(d.left)<=.5&&Math.abs(d.width-40)<=.5&&Math.abs(d.height-112)<=.5,JSON.stringify(d));
    await p.locator('#stats-dock').click();await p.waitForTimeout(200);
    const uanim=await p.evaluate(()=>document.getAnimations().filter(a=>{const t=a.effect&&a.effect.target;return t&&document.querySelector('#stats-shell').contains(t);}).length);
    assert.ok(uanim>=1,'the untuck must animate too: '+uanim);
    await p.waitForTimeout(650);
    const u=await dockState(p);
    assert.equal(u.docked,null);assert.equal(u.animations,0);assert.ok(Math.abs(u.width-640)<=1,JSON.stringify(u));
  });
  await scenario('The dock morph starts where the drag released, with no frame jumps', {}, async p => {
    const from = await handleCenter(p);
    // Sample per frame, not with 50ms polls: the 8px bound is a per-frame
    // continuity bound, and a 0.15x-slowed frame moves ~2.4px (50ms of a real
    // morph moves ~15px even slowed, so polling could never be green). The
    // animations are pre-slowed on the release itself (bubble phase, same task
    // that creates them), so no full-rate frame can slip in first.
    await p.evaluate(() => {
      window.__morphTrail = [];
      const tick = () => {
        const el = document.querySelector('#stats-shell');
        if (el && window.__morphTrail.length < 400) { const r = el.getBoundingClientRect(); window.__morphTrail.push({t: performance.now(), x: r.x, y: r.y}); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      window.addEventListener('pointerup', () => { window.__releaseT = performance.now(); document.getAnimations().forEach(a => { try { a.playbackRate = 0.15; } catch { } }); }, {once: true});
    });
    await p.mouse.move(from.x, from.y); await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(from.x - i * 130, from.y - 2); await p.waitForTimeout(10); }
    const released = await pos(p);
    await p.mouse.up();
    await p.evaluate(() => { document.getAnimations().forEach(a => { try { a.playbackRate = 0.15; } catch { } }); });
    await p.waitForTimeout(400);
    const rects = await p.evaluate(() => window.__morphTrail.filter(f => f.t >= window.__releaseT - 4).slice(0, 8));
    assert.ok(Math.abs(rects[0].x - released.x) <= 2 && Math.abs(rects[0].y - released.y) <= 2, JSON.stringify({released, first: rects[0]}));
    for (let i = 1; i < rects.length; i++) {
      // The 8px bound is a per-frame continuity bound, so it has to scale with the
      // frame it measured: under host contention a sampling frame can take twice as
      // long, which doubles the distance without any jump in the morph. A teleport
      // still fails, because the allowance only grows with the elapsed time.
      const dt = Math.max(16.7, rects[i].t - rects[i - 1].t);
      const bound = 8 * Math.max(1, dt / 16.7);
      assert.ok(Math.abs(rects[i].x - rects[i - 1].x) <= bound && Math.abs(rects[i].y - rects[i - 1].y) <= bound, JSON.stringify({i, dt: Math.round(dt), bound: Math.round(bound), prev: rects[i - 1], cur: rects[i]}));
    }
    await p.waitForTimeout(2500);
    const d = await dockState(p);
    assert.equal(d.docked, 'left');
    assert.equal(d.animations, 0);
  });
  await scenario('A docked pill drags vertically along the edge without undocking', {}, async p => {
    await dragIntoEdge(p, 'left', 300); await p.waitForTimeout(650);
    const d0 = await dockState(p);
    assert.equal(d0.docked, 'left');
    const box = await p.locator('#stats-dock').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await p.mouse.move(cx, cy); await p.mouse.down();
    for (let i = 1; i <= 6; i++) { await p.mouse.move(cx, cy + i * 20); await p.waitForTimeout(16); }
    await p.mouse.up(); await p.waitForTimeout(300);
    const d = await dockState(p);
    assert.equal(d.docked, 'left', JSON.stringify(d));
    assert.ok(Math.abs(d.left - d0.left) <= 1, JSON.stringify({d, d0}));
    assert.ok(d.top - d0.top > 60, JSON.stringify({d, d0}));
    assert.equal(d.animations, 0);
    const stored = JSON.parse(d.stored);
    assert.ok(Math.abs(stored.y - d.top) <= 1.5, JSON.stringify({stored, d}));
    await p.reload(); await p.waitForSelector('.bar-row');
    const r = await dockState(p);
    assert.equal(r.docked, 'left');
    assert.ok(Math.abs(r.top - d.top) <= 1.5, JSON.stringify({r, d}));
    await p.locator('#stats-dock').click(); await p.waitForTimeout(650);
    assert.equal((await dockState(p)).docked, null, 'a clean tap must still undock');
  });
  await scenario('Arrow keys reposition the docked pill without undocking', {}, async p => {
    await dragIntoEdge(p, 'left', 300); await p.waitForTimeout(650);
    const d0 = await dockState(p);
    await p.locator('#stats-dock').focus();
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(120);
    const d = await dockState(p);
    assert.equal(d.docked, 'left');
    assert.equal(Math.round(d.top), Math.round(d0.top + 32));
    await p.keyboard.press('Shift+ArrowUp'); await p.waitForTimeout(120);
    const d2 = await dockState(p);
    assert.equal(d2.docked, 'left');
    assert.equal(Math.round(d2.top), Math.round(d.top - 96));
  });
  await scenario('Undock emerges from the repositioned pill, not its pre-dock home', {}, async p => {
    await dragIntoEdge(p, 'left', 300); await p.waitForTimeout(650);
    const d0 = await dockState(p);
    assert.equal(d0.docked, 'left');
    await p.locator('#stats-dock').focus();
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(60); }
    const d2 = await dockState(p);
    assert.ok(d2.top - d0.top >= 120, JSON.stringify({d0, d2}));
    const stored = JSON.parse(d2.stored);
    await p.locator('#stats-dock').click(); await p.waitForTimeout(650);
    const u = await dockState(p);
    assert.equal(u.docked, null); assert.equal(u.animations, 0);
    const pad = (u.height - 112) / 2;
    assert.ok(Math.abs(u.top - (d2.top - pad)) <= 2, JSON.stringify({u, d2, pad}));
    assert.ok(Math.abs(u.left - stored.restore.x) <= 2, JSON.stringify({u, stored}));
    assert.ok(Math.abs(u.top - stored.restore.y) > 60, 'restore.y must not be the target: ' + JSON.stringify({u, stored}));
  });
  await scenario('Undock after a reload still emerges from the repositioned pill', {}, async p => {
    await dragIntoEdge(p, 'left', 300); await p.waitForTimeout(650);
    const d0 = await dockState(p);
    assert.equal(d0.docked, 'left');
    await p.locator('#stats-dock').focus();
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(60); }
    const moved = await dockState(p);
    assert.ok(moved.top - d0.top >= 120, JSON.stringify({d0, moved}));
    await p.reload(); await p.waitForSelector('.bar-row');
    const d2 = await dockState(p);
    assert.equal(d2.docked, 'left');
    assert.ok(Math.abs(d2.top - moved.top) <= 1.5, JSON.stringify({moved, d2}));
    const stored = JSON.parse(d2.stored);
    await p.locator('#stats-dock').click(); await p.waitForTimeout(650);
    const u = await dockState(p);
    assert.equal(u.docked, null); assert.equal(u.animations, 0);
    const pad = (u.height - 112) / 2;
    assert.ok(Math.abs(u.top - (d2.top - pad)) <= 2, JSON.stringify({u, d2, pad}));
    assert.ok(Math.abs(u.left - stored.restore.x) <= 2, JSON.stringify({u, stored}));
    assert.ok(Math.abs(u.top - stored.restore.y) > 60, 'restore.y must not be the target: ' + JSON.stringify({u, stored}));
  });
  await scenario('Reduced motion: the undock lands on the repositioned pill, instantly', {reducedMotion:'reduce'}, async p => {
    await dragIntoEdge(p, 'left', 300); await p.waitForTimeout(650);
    const d0 = await dockState(p);
    assert.equal(d0.docked, 'left');
    await p.locator('#stats-dock').focus();
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(60); }
    const d2 = await dockState(p);
    assert.ok(d2.top - d0.top >= 120, JSON.stringify({d0, d2}));
    const stored = JSON.parse(d2.stored);
    await p.locator('#stats-dock').click();
    await p.waitForTimeout(30);
    const u = await dockState(p);
    assert.equal(u.docked, null); assert.equal(u.animations, 0);
    const pad = (u.height - 112) / 2;
    assert.ok(Math.abs(u.top - (d2.top - pad)) <= 2, JSON.stringify({u, d2, pad}));
    assert.ok(Math.abs(u.left - stored.restore.x) <= 2, JSON.stringify({u, stored}));
  });
  await scenario('The undock slide stays on the repositioned pill line with no frame jumps', {}, async p => {
    await dragIntoEdge(p, 'left', 300); await p.waitForTimeout(650);
    const d0 = await dockState(p);
    assert.equal(d0.docked, 'left');
    await p.locator('#stats-dock').focus();
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(60); }
    const d2 = await dockState(p);
    assert.ok(d2.top - d0.top >= 120, JSON.stringify({d0, d2}));
    // Per-frame trail, like the dock morph scenario above. The animations are
    // pre-slowed on the undock click itself: the window bubble listener runs
    // right after the dock's own click handler, in the same task that creates
    // them, so no full-rate frame can slip in first.
    await p.evaluate(() => {
      window.__morphTrail = [];
      const tick = () => {
        const el = document.querySelector('#stats-shell');
        if (el && window.__morphTrail.length < 400) { const r = el.getBoundingClientRect(); window.__morphTrail.push({t: performance.now(), x: r.x, y: r.y}); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      window.addEventListener('click', () => { window.__releaseT = performance.now(); document.getAnimations().forEach(a => { try { a.playbackRate = 0.15; } catch { } }); }, { once: true });
    });
    await p.locator('#stats-dock').click();
    await p.evaluate(() => { document.getAnimations().forEach(a => { try { a.playbackRate = 0.15; } catch { } }); });
    await p.waitForTimeout(2400);
    const rects = await p.evaluate(() => window.__morphTrail.filter(f => f.t >= window.__releaseT));
    const u = await dockState(p);
    assert.equal(u.docked, null); assert.equal(u.animations, 0);
    assert.ok(rects.length >= 20, 'trail too short: ' + rects.length);
    const pad = (u.height - 112) / 2;
    const yLine = d2.top - pad;
    // The morph's own start offset is clamped (fullH < pillH here), so the slide
    // begins on the pill-top line and eases onto the derived raw-pad line: pin both
    // endpoints (the settle drift stays inside the per-frame continuity bound below).
    const yStart = d2.top - Math.max(0, (u.height - 112) / 2);
    assert.ok(Math.abs(rects[0].y - yStart) <= 2, 'first frame must sit on the slide-start line: ' + JSON.stringify({first: rects[0], yStart, d2, pad}));
    assert.ok(Math.abs(rects[rects.length - 1].y - yLine) <= 2, 'last frame must reach the derived target: ' + JSON.stringify({last: rects[rects.length - 1], yLine, d2, pad}));
    for (let i = 1; i < rects.length; i++) {
      assert.ok(Math.abs(rects[i].y - rects[i - 1].y) <= 8, JSON.stringify({i, prev: rects[i - 1], cur: rects[i]}));
    }
  });
  // ---------------------------------------------------------------------------
  // Phase 3: live progressive tuck. The plan's crossing draft assumed the card
  // starts flush against the left edge; on a fresh load it rests bottom-right
  // (x≈773, verified by probe) and 180px of leftward drag can never reach any
  // edge, so parkAtLeftEdge restores the intended geometry — release stays
  // inside the 24px commit, no dock — and every crossing assertion below is
  // the draft's, verbatim.
  async function parkAtLeftEdge(p){
    const b=await pos(p),f=await handleCenter(p),offX=f.x-b.x;
    await drag(p,f,{x:12+offX+1,y:f.y},{steps:16,delay:12,hold:250});
    await stable(p);
    const parked=await pos(p);
    assert.ok(Math.abs(parked.x-13)<=1&&Math.abs(parked.y-b.y)<2,'park at the left edge failed: '+JSON.stringify(parked));
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.statsDocked||null),null,'parking must not dock');
  }
  const blurPx=s=>{const m=String(s).match(/blur\(([\d.]+)px\)/);return m?parseFloat(m[1]):NaN;};
  await scenario('Dragging past the edge tucks live, with no release seam', {}, async p => {
    await parkAtLeftEdge(p);
    const from = await handleCenter(p);
    await p.mouse.move(from.x, from.y); await p.mouse.down();
    for (let i = 1; i <= 6; i++) { await p.mouse.move(from.x - i * 30, from.y); await p.waitForTimeout(16); }
    // 180px past grab: overlap ≈ 180 - (startX margin) — assert live clip exists:
    const live = await p.evaluate(() => ({
      clip: document.querySelector('#stats-card').style.clipPath,
      filter: getComputedStyle(document.querySelector('#stats')).filter,
    }));
    assert.match(live.clip, /inset\(/, 'no live tuck during drag: ' + JSON.stringify(live));
    const m = live.clip.match(/inset\((-?[\d.]+)px/);
    assert.ok(m && Math.abs(parseFloat(m[1]) - (-64)) < 0.01, JSON.stringify(live));
    const trail = [];
    for (let i = 0; i < 4; i++) {
      trail.push(await p.evaluate(() => {
        const r = document.querySelector('#stats-shell').getBoundingClientRect();
        return {x: r.x, clip: document.querySelector('#stats-card').style.clipPath};
      }));
      await p.mouse.move(from.x - 180 - i * 10, from.y); await p.waitForTimeout(16);
    }
    const L = s => parseFloat(s.clip.split(' ').pop().replace('px)', ''));
    for (let i = 1; i < trail.length; i++) {
      assert.ok(Math.abs(L(trail[i]) - L(trail[i - 1])) <= 12, JSON.stringify({trail, i}));
    }
    await p.mouse.up(); await p.waitForTimeout(650);
    const d = await dockState(p);
    assert.equal(d.docked, 'left'); assert.equal(d.animations, 0);
  });
  await scenario('A sub-threshold edge brush tucks live and releases clean without docking', {}, async p => {
    await parkAtLeftEdge(p);
    const from=await handleCenter(p);
    await p.mouse.move(from.x,from.y); await p.mouse.down();
    // ~10px of the card past the left viewport edge: past the edge, under the 24px commit.
    for(let i=1;i<=5;i++){await p.mouse.move(from.x-24*i/5,from.y);await p.waitForTimeout(16);}
    await p.waitForTimeout(80);
    const brush=await p.evaluate(()=>{const card=document.querySelector('#stats-card');const r=card.getBoundingClientRect();return{clip:card.style.clipPath,x:r.x,tucking:document.querySelector('#stats-shell').classList.contains('tucking')};});
    assert.match(brush.clip,/inset\(/,'no live tuck on a sub-threshold brush: '+JSON.stringify(brush));
    const lm=brush.clip.match(/inset\(-?[\d.]+px -?[\d.]+px -?[\d.]+px (-?[\d.]+)px/);
    assert.ok(lm&&Math.abs(parseFloat(lm[1])-(-brush.x))<=1.5,JSON.stringify({brush,lm}));
    assert.ok(brush.x<=-4&&brush.x>-24,'the brush must sit past the edge but under the commit: '+JSON.stringify(brush));
    assert.equal(brush.tucking,true,'the brush must engage the transition-suppression class: '+JSON.stringify(brush));
    await p.mouse.up();
    // The non-dock release must drop the drag-time tuck at once: the spring
    // rebound only re-places the card, so a frozen clip would ride the whole
    // settle and the leftover trim would flash back into view as the card
    // returns. Asserts the very next task after pointerup, before any settle.
    const release=await p.evaluate(()=>({clip:document.querySelector('#stats-card').style.clipPath,tucking:document.querySelector('#stats-shell').classList.contains('tucking')}));
    assert.equal(release.clip,'','the non-dock release must clear the live tuck immediately: '+JSON.stringify(release));
    assert.equal(release.tucking,false,'the tucking class must clear on release: '+JSON.stringify(release));
    await p.waitForTimeout(1300);
    const fin=await dockState(p);
    assert.equal(fin.docked,null,'a sub-threshold brush must not dock: '+JSON.stringify(fin));
    const after=await p.evaluate(()=>({clip:document.querySelector('#stats-card').style.clipPath,tucking:document.querySelector('#stats-shell').classList.contains('tucking')}));
    assert.equal(after.clip,'','the drag-time tuck must clear once settled: '+JSON.stringify(after));
    assert.equal(after.tucking,false,'the tucking class must clear once settled');
    assert.equal(fin.animations,0);
  });
  await scenario('A double-cross docks on the release pose only and the tuck tracks live', {}, async p => {
    await parkAtLeftEdge(p);
    const from=await handleCenter(p);
    await p.mouse.move(from.x,from.y); await p.mouse.down();
    // Cross the 24px commit, come back inside, cross again: only the release pose may dock.
    await p.mouse.move(from.x-55,from.y); await p.waitForTimeout(120);
    await p.mouse.move(from.x+40,from.y); await p.waitForTimeout(120);
    const back=await p.evaluate(()=>({clip:document.querySelector('#stats-card').style.clipPath,x:document.querySelector('#stats-card').getBoundingClientRect().x}));
    assert.ok(back.x>=40,'the come-back move must land well inside: '+JSON.stringify(back));
    assert.equal(back.clip,'','the tuck must clear the moment the card is back inside: '+JSON.stringify(back));
    await p.mouse.move(from.x-55,from.y); await p.waitForTimeout(120);
    const crossed=await p.evaluate(()=>({clip:document.querySelector('#stats-card').style.clipPath,x:document.querySelector('#stats-card').getBoundingClientRect().x}));
    assert.ok(crossed.x<=-30,'the second crossing must pass the commit: '+JSON.stringify(crossed));
    assert.match(crossed.clip,/inset\(/,'crossing again must re-tuck live: '+JSON.stringify(crossed));
    await p.mouse.up(); await p.waitForTimeout(650);
    const d=await dockState(p);
    assert.equal(d.docked,'left','the release pose docks: '+JSON.stringify(d));
    assert.equal(d.animations,0);
  });
  await scenario('The dock morph promotes the live tuck (clip and content keyframes seeded)', {}, async p => {
    await parkAtLeftEdge(p);
    const from=await handleCenter(p);
    // Pre-slow on the docking pointerup itself (bubble phase, same task that
    // creates the morph), mirroring the dock-morph frame-trail scenario above.
    await p.evaluate(() => {
      window.__seed = null;
      window.addEventListener('pointerup', () => {
        const cardEl = document.querySelector('#stats-card');
        const st = document.querySelector('#stats');
        window.__seed = {clip: cardEl.style.clipPath, op: st.style.opacity, filter: st.style.filter, compOp: getComputedStyle(st).opacity, compFilter: getComputedStyle(st).filter};
        document.getAnimations().forEach(a => { try { a.playbackRate = 0.15; } catch { } });
      }, { once: true });
    });
    await p.mouse.move(from.x,from.y); await p.mouse.down();
    for (let i=1;i<=5;i++){await p.mouse.move(from.x-65*i/5,from.y);await p.waitForTimeout(16);}
    await p.waitForTimeout(80);
    // Transition suppression must make the inline write the computed value at once.
    const live=await p.evaluate(()=>{const st=document.querySelector('#stats');return{op:st.style.opacity,compOp:getComputedStyle(st).opacity,filter:st.style.filter,compFilter:getComputedStyle(st).filter};});
    assert.ok(Math.abs(parseFloat(live.compOp)-parseFloat(live.op))<=0.005,'computed must equal the live write under suppression: '+JSON.stringify(live));
    assert.ok(Math.abs(blurPx(live.compFilter)-blurPx(live.filter))<=0.05,JSON.stringify(live));
    await p.mouse.up();
    await p.evaluate(() => { document.getAnimations().forEach(a => { try { a.playbackRate = 0.15; } catch { } }); });
    const got=await p.evaluate(()=>{
      const nums=s=>(String(s).match(/-?\d+(\.\d+)?/g)||[]).map(Number);
      const card=document.querySelector('#stats-card'),st=document.querySelector('#stats');
      const all=document.getAnimations().map(a=>({target:a.effect&&a.effect.target,kf:a.effect?a.effect.getKeyframes():[]}));
      const clip=all.find(a=>a.target===card&&a.kf.length&&a.kf[0].clipPath!=null);
      const content=all.find(a=>a.target===st&&a.kf.length&&a.kf[0].opacity!=null);
      return{seed:window.__seed,kf0nums:clip?nums(clip.kf[0].clipPath):[],kfClip:clip?clip.kf[0].clipPath:null,op:content?content.kf[0].opacity:null,filter:content?content.kf[0].filter:null};
    });
    assert.ok(got.seed&&got.seed.clip,'no live tuck at release: '+JSON.stringify(got));
    assert.ok(got.kfClip,'no clip keyframes on the promote: '+JSON.stringify(got));
    const seedNums=(String(got.seed.clip).match(/-?\d+(\.\d+)?/g)||[]).map(Number);
    for(let i=0;i<Math.min(4,got.kf0nums.length,seedNums.length);i++)assert.ok(Math.abs(got.kf0nums[i]-seedNums[i])<=1,`clip inset #${i}: ${got.kf0nums[i]} vs ${seedNums[i]} `+JSON.stringify(got));
    assert.ok(Math.abs(parseFloat(got.op)-parseFloat(got.seed.op))<=0.05,'content opacity keyframe must seed from the live tuck: '+JSON.stringify(got));
    assert.ok(Math.abs(blurPx(String(got.filter))-blurPx(got.seed.filter))<=0.05,'content blur keyframe must seed from the live tuck: '+JSON.stringify(got));
    await p.evaluate(()=>{document.getAnimations().forEach(a=>{try{a.playbackRate=1;}catch{}});});
    await p.waitForTimeout(700);
    const d=await dockState(p);
    assert.equal(d.docked,'left');assert.equal(d.animations,0);
    // The promoted dock's inherited inline writes must not outlive the morph:
    // undocking afterwards must restore clean, fully-visible content (without
    // this, the seeded opacity/blur silently persist onto the undocked card —
    // a deep tuck left it fully invisible).
    await p.locator('#stats-dock').click();
    await p.waitForTimeout(800);
    const u=await p.evaluate(()=>{const st=document.querySelector('#stats'),shell=document.querySelector('#stats-shell');return{docked:document.documentElement.dataset.statsDocked||null,op:getComputedStyle(st).opacity,filter:getComputedStyle(st).filter,tucking:shell.classList.contains('tucking')};});
    assert.equal(u.docked,null);
    assert.ok(Math.abs(parseFloat(u.op)-1)<=0.02,'undocked content must be fully opaque after a promoted dock: '+JSON.stringify(u));
    assert.equal(u.filter,'none','undocked content must be unblurred after a promoted dock: '+JSON.stringify(u));
    assert.equal(u.tucking,false,'the tuck class must not outlive the morph: '+JSON.stringify(u));
  });
  await scenario('Reduced motion: the drag never tucks and the dock snaps from the release pose', {reducedMotion:'reduce'}, async p => {
    await parkAtLeftEdge(p);
    const from=await handleCenter(p);
    await p.mouse.move(from.x,from.y); await p.mouse.down();
    for(let i=1;i<=6;i++){await p.mouse.move(from.x-i*30,from.y);await p.waitForTimeout(16);}
    await p.waitForTimeout(80);
    const live=await p.evaluate(()=>{const card=document.querySelector('#stats-card');const st=document.querySelector('#stats');return{clip:card.style.clipPath,x:card.getBoundingClientRect().x,tucking:document.querySelector('#stats-shell').classList.contains('tucking'),op:st.style.opacity,filter:st.style.filter};});
    assert.ok(live.x<=-24,'the drag must be past the commit for this guard to mean anything: '+JSON.stringify(live));
    assert.equal(live.clip,'','reduced motion must never tuck: '+JSON.stringify(live));
    assert.equal(live.tucking,false,'reduced motion must not engage the tuck class: '+JSON.stringify(live));
    assert.equal(live.op,'');assert.equal(live.filter,'');
    await p.mouse.up(); await p.waitForTimeout(120);
    const d=await dockState(p);
    assert.equal(d.docked,'left','the release pose still docks: '+JSON.stringify(d));
    assert.equal(d.animations,0,'reduced motion docks without an animation: '+JSON.stringify(d));
    assert.ok(Math.abs(d.left)<=.5&&Math.abs(d.width-40)<=.5,JSON.stringify(d));
  });
  await scenario('The docked content hides discretely, so no engine can restart its fade',{},async p=>{
    // The morph parks the content's specified opacity at 1 and lets the WAAPI
    // fade carry the real value. If the docked state also declares an opacity
    // transition, an engine that reads the specified value when the animation
    // is cancelled restarts a fade from 1 — the one-frame flash of text at the
    // end of the hide. The docked state must therefore declare no opacity
    // transition at all; this asserts the mechanism, which is the part CI can
    // see, rather than the pixels, which it cannot.
    await p.locator('#stats-handle').focus();
    await p.keyboard.press('End');
    await p.waitForFunction(()=>!!document.documentElement.dataset.statsDocked,{timeout:5000});
    await p.waitForTimeout(700);
    const rule=await p.evaluate(()=>{const st=getComputedStyle(document.querySelector('#stats')),hd=getComputedStyle(document.querySelector('#stats-handle'));
      return{statsDur:st.transitionDuration,statsProp:st.transitionProperty,handleDur:hd.transitionDuration,opacity:st.opacity,visibility:st.visibility};});
    assert.equal(rule.statsDur.split(',')[0].trim(),'0s','docked content must not transition opacity: '+JSON.stringify(rule));
    assert.equal(rule.handleDur.split(',')[0].trim(),'0s','docked handle must not transition opacity: '+JSON.stringify(rule));
    assert.equal(rule.opacity,'0',JSON.stringify(rule));
    assert.equal(rule.visibility,'hidden',JSON.stringify(rule));
  });
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({checks:checks.length,failures:failures.length,errors:errors.length}));
}finally{await browser.close()}
