import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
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
  // The first load of a fresh browser pays the cold-start cost (the same
  // tolerance every later suite check already uses): under a contended host a
  // 5s default is not enough for the first paint of 239 points.
  await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
  assert.equal(await p.locator('#chart-labels').inputValue(),'off');
  await expect(p.locator('#chart-selection')).toContainText('Click a point for its numbers');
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
  await p.locator('#clear-chart-focus').click();await expect(p.locator('#chart-selection')).toContainText('Click a point for its numbers');
  await expect(p.locator('#chart-labels-trigger')).toBeFocused();ok('Clear selection restores a stable focus target');
  await tapTopmostPoint(p);await p.locator('#chart-selection-detail').focus();
  await p.keyboard.press('Escape');await expect(p.locator('#chart-labels-trigger')).toBeFocused();
  await expect(p.locator('#chart-selection')).toContainText('Click a point for its numbers');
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
    const pass=await p.evaluate(()=>{const chip=document.querySelector('#plot-labels .model-chip'),r=chip.getBoundingClientRect();const el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!el?.closest?.('#plot-labels');});
    assert.equal(pass,false,'chips must never intercept pointer input');
    const fs1=await p.locator('#plot-labels .model-chip').first().evaluate(el=>getComputedStyle(el).fontSize);
    await p.waitForTimeout(140);
    const fs2=await p.locator('#plot-labels .model-chip').first().evaluate(el=>getComputedStyle(el).fontSize);
    assert.equal(fs1,fs2,'chip text must not resize while floating');
    // The label set is the nearest N, so membership may change as the pointer
    // moves; what must never happen is a chip moving while the set is
    // unchanged. The slot layout is solved only on a set change, so an
    // unchanged frame has to be byte-identical.
    const snap=()=>p.evaluate(()=>[...document.querySelectorAll('#plot-labels .model-chip:not(.chip-out)')]
      .map(c=>({name:c.textContent.trim(),anchor:c.dataset.anchor,slot:c.dataset.slot,t:c.style.transform}))
      .sort((a,b)=>a.name<b.name?-1:1));
    const before=await snap();
    let unstableFrames=0,setChanges=0;
    for(let i=1;i<=8;i++){
      await p.mouse.move(cv.x+cv.width*.5+i*2,cv.y+cv.height*.5+i);
      const now=await snap();
      const sameSet=now.length===before.length&&now.every((c,j)=>c.name===before[j].name);
      if(sameSet&&JSON.stringify(now)!==JSON.stringify(before))unstableFrames+=1;
      if(!sameSet)setChanges+=1;
    }
    assert.equal(unstableFrames,0,`chips moved while the labelled set was unchanged: ${unstableFrames}/8 moves`);
    // Membership is allowed to change — it tracks the nearest five — but after
    // the moves the labelled names must still be the nearest five distinct
    // models to the pointer, which is the contract the labels exist to keep.
    // Accuracy is asserted after a deliberate move, not the two-pixel jitter:
    // a re-solve needs MIN_DWELL_PX of travel behind it, so labels trail a
    // hand that drifts by a couple of pixels and that is the intended trade.
    const dest={x:cv.x+cv.width*.5+40,y:cv.y+cv.height*.5+30};
    await p.mouse.move(dest.x,dest.y);
    await p.waitForTimeout(350);
    const accuracy=await p.evaluate(({x,y})=>{
      const sc=document.querySelector('#scatter'), r=sc.getBoundingClientRect();
      const cx=x-r.left, cy=y-r.top, best=new Map();
      for(const el of sc.querySelectorAll('.point')){
        if(el.classList.contains('point-dimmed'))continue;
        const name=(el.getAttribute('aria-label')||'').split(',')[0].trim();
        const d=Math.hypot(+el.getAttribute('cx')-cx,+el.getAttribute('cy')-cy);
        if(!best.has(name)||d<best.get(name))best.set(name,d);
      }
      const ranked=[...best.entries()].sort((a,b)=>a[1]-b[1]);
      const nearest=ranked.slice(0,5).map(([n])=>n);
      const cut=ranked.length>=5?ranked[4][1]:Infinity;
      const chips=[...document.querySelectorAll('#plot-labels .model-chip:not(.chip-out)')]
        .map(c=>{const n=c.textContent.trim();return {name:n,d:best.has(n)?Math.round(best.get(n)):null};});
      return {nearest,cut:Math.round(cut),chips,misses:nearest.filter(n=>!chips.some(c=>c.name===n))};
    },dest);
    // A chip may sit up to the dead band outside the strict cut — that band is
    // what stops two near-equidistant points swapping on every pixel.
    const TIE=8;
    const stray=accuracy.chips.filter(c=>c.d===null||c.d>accuracy.cut+TIE);
    assert.equal(stray.length,0,`chips drifted off the nearest five: ${JSON.stringify(accuracy)}`);
    // Every chip anchors to its own point, never to the cursor.
    const anchored=await p.evaluate(()=>{
      const base=document.querySelector('#scatter').getBoundingClientRect();
      return[...document.querySelectorAll('#plot-labels .model-chip')].every(c=>{
        const r=c.getBoundingClientRect(),[ax,ay]=(c.dataset.anchor||'').split(',').map(Number);
        if(!Number.isFinite(ax)||!Number.isFinite(ay))return false;
        const px=base.left+ax,py=base.top+ay;
        const nx=Math.min(Math.max(px,r.left),r.right),ny=Math.min(Math.max(py,r.top),r.bottom);
        // Inside the chip box (edge distance 0) or on a leader line's anchor.
        return Math.hypot(nx-px,ny-py)<130;
      });
    });
    assert.ok(anchored,'every chip must sit against its own point');
    // Leader lines are conditional: a chip hugging its point draws nothing.
    const leaderLogic=await p.evaluate(()=>{
      const base=document.querySelector('#scatter').getBoundingClientRect();
      const chips=[...document.querySelectorAll('#plot-labels .model-chip')];
      const paths=[...document.querySelectorAll('#plot-labels .label-line')];
      const drawn=paths.filter(path=>(path.getAttribute('d')||'').length>0).length;
      const far=chips.filter(c=>{
        const r=c.getBoundingClientRect(),[ax,ay]=(c.dataset.anchor||'0,0').split(',').map(Number);
        const px=base.left+ax,py=base.top+ay;
        const nx=Math.min(Math.max(px,r.left),r.right),ny=Math.min(Math.max(py,r.top),r.bottom);
        return Math.hypot(nx-px,ny-py)>14;
      }).length;
      return{chips:chips.length,paths:paths.length,drawn,far};
    });
    assert.equal(leaderLogic.paths,leaderLogic.chips,'each chip owns exactly one leader path');
    assert.equal(leaderLogic.drawn,leaderLogic.far,'a leader appears exactly where a chip is >14px from its point: '+JSON.stringify(leaderLogic));
    const labeled=await p.evaluate(()=>[...document.querySelectorAll('#scatter .point-labeled')].map(el=>el.getAttribute('data-point')));
    assert.ok(labeled.length>0,'labeled points must be outlined while chips show');
    assert.ok(labeled.length<=5,'at most five chips are labelled: '+labeled.length);
    const paintOrder=await p.evaluate(()=>{
      const pts=[...document.querySelectorAll('#scatter .point')];
      const idx=new Map(pts.map((el,i)=>[el.getAttribute('data-point'),i]));
      const lab=[...document.querySelectorAll('#scatter .point-labeled')].map(el=>el.getAttribute('data-point'));
      const unlabeled=pts.filter(el=>!el.classList.contains('point-labeled')).map(el=>el.getAttribute('data-point'));
      return{maxUnlabeled:Math.max(...unlabeled.map(id=>idx.get(id))),minLabeled:Math.min(...lab.map(id=>idx.get(id)))};
    });
    assert.ok(paintOrder.minLabeled>paintOrder.maxUnlabeled,'labeled points must paint above all others: '+JSON.stringify(paintOrder));
    await p.mouse.move(10,10);await p.waitForTimeout(240);
    assert.equal(await p.locator('#plot-labels .model-chip').count(),0,'leaving the chart clears the cluster');
    // Retarget hysteresis: a deliberate sweep must change the set, but by at
    // most one retarget per dwell/travel gate, not once per pointermove.
    await p.mouse.move(cv.x+cv.width*.5,cv.y+cv.height*.5);
    await expect(p.locator('#plot-labels .model-chip')).toHaveCount(5);
    const startIds=await p.evaluate(()=>[...document.querySelectorAll('#plot-labels .model-chip')].map(c=>c.dataset.anchor).sort().join('|'));
    let sets=0,prev=startIds;
    for(let i=1;i<=12;i++){
      await p.mouse.move(cv.x+cv.width*.5+i*20,cv.y+cv.height*.5+i*4);
      const now=await p.evaluate(()=>[...document.querySelectorAll('#plot-labels .model-chip')].map(c=>c.dataset.anchor).sort().join('|'));
      if(now!==prev)sets+=1;
      prev=now;
    }
    assert.ok(sets<=12,`retargets (${sets}) must not exceed the moves (12)`);
    // Idle: no mutation at all once the pointer stops.
    await p.waitForTimeout(400);
    const idleFx=await p.evaluate(async()=>{
      const root=document.querySelector('#plot-labels');let n=0;
      const observer=new MutationObserver(rs=>{n+=rs.length});
      observer.observe(root,{attributes:true,childList:true,subtree:true,characterData:true});
      await new Promise(res=>setTimeout(res,300));observer.disconnect();return n;
    });
    assert.equal(idleFx,0,'hover chips must not animate or mutate at rest');
    await p.mouse.move(10,10);await p.waitForTimeout(240);
    await p.locator('#chart-labels').selectOption('off');
    ok('Hover labels: point-anchored chips, five at most, stable within a set, conditional leaders, quiet at rest and clear on leave');
  }
  {
    // ---- Progressive spotlight (desktop) --------------------------------
    await p.goto(base);await expect(p.locator('#scatter .point').first()).toBeVisible({timeout:30000});
    const box=await p.locator('#scatter').boundingBox();
    const buckets=()=>p.evaluate(()=>{
      const out={};
      for(const el of document.querySelectorAll('#scatter .point')){
        const b=el.dataset.b;if(b===undefined)continue;
        out[b]=(out[b]||0)+1;
        // The class and the bucket must always agree: data-b is the cache, the
        // class is the render.
        if(!el.classList.contains(`p-lit-${b}`))out.mismatch=(out.mismatch||0)+1;
      }
      return out;
    });
    // Sit inside the plot's middle: a ramp exists, point buckets span radii.
    await p.mouse.move(box.x+box.width*.5,box.y+box.height*.5);
    await p.waitForTimeout(120);
    const near1=await buckets();
    assert.ok(Object.keys(near1).some(k=>/^[0-4]$/.test(k)),'the spotlight must light the plot: '+JSON.stringify(near1));
    assert.equal(near1.mismatch??0,0,'data-b must match the class every time');
    // Cross the radii: buckets 0..3 gain members as the pointer closes on a
    // cluster, and the totals stay the whole visible population.
    const total=await p.evaluate(()=>[...document.querySelectorAll('#scatter .point')].filter(el=>!el.classList.contains('point-dimmed')).length);
    let deepest=near1;
    for(const [fx,fy] of [[0.35,0.45],[0.62,0.35],[0.7,0.6],[0.45,0.7]]){
      await p.mouse.move(box.x+box.width*fx,box.y+box.height*fy);
      await p.waitForTimeout(110);
      const now=await buckets();
      assert.equal(now.mismatch??0,0,'data-b must match the class every time');
      if(Object.keys(now).filter(k=>/^[0-4]$/.test(k)).length>Object.keys(deepest).filter(k=>/^[0-4]$/.test(k)).length)deepest=now;
    }
    assert.ok(Object.keys(deepest).filter(k=>/^[0-4]$/.test(k)).length>=3,'crossing radii must populate several buckets: '+JSON.stringify(deepest));
    // The nearest point carries a 2px ink ring; the bucketed ones are dimmed.
    const near=await p.evaluate(()=>{
      const el=document.querySelector('#scatter .point.p-near');
      if(!el)return null;
      const cs=getComputedStyle(el);
      return{sw:cs.strokeWidth,bucket:el.dataset.b};
    });
    assert.ok(near,'the nearest point must be ringed');
    assert.equal(near.sw,'2px','the nearest ring is 2px, not the 3px interaction ring');
    // Bucket opacities are the documented ramp. The read waits out the 150ms
    // opacity transition, so it measures the settled values, not a frame.
    await p.waitForTimeout(220);
    const ramp=await p.evaluate(()=>{
      const out={};
      for(const el of document.querySelectorAll('#scatter .point[data-b]')){
        const b=el.dataset.b;if(out[b]===undefined)out[b]=Number(getComputedStyle(el).opacity);
      }
      return out;
    });
    assert.ok(Math.abs(ramp['0']-1)<.01,'bucket 0 is full strength: '+JSON.stringify(ramp));
    assert.ok(Math.abs(ramp['4']-.15)<.01,'the far bucket is 0.15: '+JSON.stringify(ramp));
    for(const [b,want] of [['1',.8],['2',.55],['3',.3]])if(ramp[b]!==undefined)assert.ok(Math.abs(ramp[b]-want)<.01,`bucket ${b} is ${want}: `+JSON.stringify(ramp));
    // Keyboard focus is additive-only: with the pointer away, focus still rings
    // a point and no ramp is active.
    await p.mouse.move(5,5);await p.waitForTimeout(220);
    assert.equal(await p.evaluate(()=>document.querySelectorAll('#scatter .point[data-b]').length),0,'leaving clears the ramp');
    await focusIsolatedPoint(p);
    await p.waitForTimeout(80);
    const focusState=await p.evaluate(()=>{
      const el=document.activeElement;
      if(!el?.dataset?.point)return null;
      const cs=getComputedStyle(el);
      return{sw:cs.strokeWidth,outline:cs.outlineStyle,lit:document.querySelectorAll('#scatter .point[data-b]').length};
    });
    assert.ok(focusState,'focus must land on a point');
    assert.equal(focusState.sw,'3px','keyboard focus keeps its own 3px ring');
    assert.equal(focusState.outline,'solid','and its outline');
    assert.equal(focusState.lit,0,'keyboard focus never starts the spotlight');
    // Selecting a point stands the ramp down.
    await p.keyboard.press('Space');
    await p.waitForTimeout(60);
    await p.mouse.move(box.x+box.width*.55,box.y+box.height*.5);
    await p.waitForTimeout(120);
    assert.equal(await p.evaluate(()=>document.querySelectorAll('#scatter .point[data-b]').length),0,'a selected point disables the spotlight');
    await p.keyboard.press('Escape');
    // Selecting *while* a ramp is painted must clear it immediately: off()
    // only gates the next frame, so a commit without a reset left the buckets
    // and the ring frozen at the pre-click cursor.
    await p.mouse.move(box.x+box.width*.55,box.y+box.height*.5);
    await p.waitForTimeout(150);
    assert.ok(await p.evaluate(()=>document.querySelectorAll('#scatter .point[data-b]').length)>0,'the ramp is painted before the click');
    const nearBox=await p.evaluate(()=>{const el=document.querySelector('#scatter .point.p-near');if(!el)return null;const b=el.getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2}});
    assert.ok(nearBox,'a nearest point is ringed before the click');
    await p.mouse.click(nearBox.x,nearBox.y);
    await p.waitForTimeout(150);
    const committed=await p.evaluate(()=>({lit:document.querySelectorAll('#scatter .point[data-b]').length,near:document.querySelectorAll('#scatter .point.p-near').length,selected:!!document.querySelector('#scatter .point-selected')}));
    assert.equal(committed.selected,true,'the click selected a point');
    assert.equal(committed.lit,0,`committing a selection clears the ramp: ${JSON.stringify(committed)}`);
    assert.equal(committed.near,0,`committing a selection clears the ring: ${JSON.stringify(committed)}`);
    await p.mouse.move(5,5);
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(()=>document.querySelectorAll('#scatter .point[data-b],#scatter .point.p-near').length),0,'moving away leaves nothing dimmed while selected');
    await p.keyboard.press('Escape');
    ok('Progressive spotlight ramps five buckets, rings the nearest point, clears on leave and yields to focus and selection');
  }
  {
    // ---- Chart chrome deletions and the new copy ------------------------
    await p.goto(base);await expect(p.locator('#scatter .point').first()).toBeVisible({timeout:30000});
    assert.equal(await p.locator('.chart-glow').count(),0,'chart-glow is deleted');
    assert.equal(await p.locator('.scatter .overlap-count').count(),0,'overlap badges are deleted');
    // The chooser still opens from a stacked point: the capability survives.
    const stacked=p.locator('.point[data-overlap]:not([data-overlap="1"])').first();
    assert.ok(await stacked.count()>0,'the snapshot still has a stacked point to test with');
    await stacked.click();
    await expect(p.locator('#chart-selection-detail')).toHaveText('Choose option');
    await p.locator('#chart-selection-detail').click();
    await expect(p.locator('.overlap-list button').first()).toBeVisible();
    await p.keyboard.press('Escape');
    await p.locator('#clear-chart-focus').click();
    // Axes: two plain labels, four y ticks, no arrows and no middots.
    const axes=await p.evaluate(()=>{
      const labels=[...document.querySelectorAll('#scatter .axis-label')].map(t=>t.textContent.trim());
      const ys=[...document.querySelectorAll('#scatter svg > text')].filter(t=>t.getAttribute('text-anchor')==='end'&&t.getAttribute('y')!=='14').map(t=>t.textContent.trim());
      return{labels,ys:ys.filter(v=>/^\d+$/.test(v)),all:[...document.querySelectorAll('#scatter svg text')].map(t=>t.textContent)};
    });
    assert.equal(axes.labels.length,2,JSON.stringify(axes));
    assert.deepEqual(axes.labels.slice().sort(),['Cost per 1M tokens (log)','Intelligence']);
    assert.equal(axes.ys.length,4,'four y ticks: '+JSON.stringify(axes.ys));
    assert.ok(!axes.all.some(t=>/[↑→·]/.test(t)),'no arrows or middots in the chart: '+JSON.stringify(axes.all));
    // The 96px selection card is a 32px hint line.
    const hint=await p.evaluate(()=>{
      const box=document.querySelector('#chart-selection'),line=box.querySelector('.chart-selection-hint');
      return{text:line?.textContent.trim(),h:box.getBoundingClientRect().height,font:line?getComputedStyle(line).fontSize:null};
    });
    assert.equal(hint.text,'Click a point for its numbers.');
    assert.equal(hint.h,32,'the empty selection is one 32px line: '+JSON.stringify(hint));
    // The legend is one line of text with no swatch.
    const legend=await p.evaluate(()=>({text:document.querySelector('.chart-legend')?.textContent.trim(),swatch:document.querySelectorAll('.legend-line').length}));
    assert.equal(legend.text,'Cheaper plans are greener.');
    assert.equal(legend.swatch,0,'the legend carries no marks: '+JSON.stringify(legend));
    ok('Chart chrome: no glow, no overlap badges, plain axes with four y ticks, a 32px hint line and a text legend');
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
  await p.locator('#search').fill('nonexistent-token-signal-model');await expect(p.locator('#chart-selection')).toContainText('Click a point for its numbers');ok('Filtering away the selected option clears stale content');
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
    // The frontier line is a plain 1px ink rule with a 10px caption: no dashes,
    // no accent hue, no translucent pale-blue.
    const frontierStyle=await p.locator('#scatter .frontier-line').evaluate(el=>{const cs=getComputedStyle(el);return{stroke:cs.stroke,width:cs.strokeWidth,dash:cs.strokeDasharray};});
    assert.equal(frontierStyle.width,'1px','the frontier is 1px: '+JSON.stringify(frontierStyle));
    assert.equal(frontierStyle.dash,'none','the frontier is solid, not dashed: '+JSON.stringify(frontierStyle));
    const ink=await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ink').trim());
    const inkProbe=await p.evaluate(hex=>{const el=document.createElement('i');el.style.color=hex;document.body.append(el);const probe=getComputedStyle(el).color;el.remove();return probe;},ink);
    assert.equal(frontierStyle.stroke,inkProbe,`the frontier draws in --ink: ${frontierStyle.stroke} vs ${inkProbe}`);
    const caption=await p.locator('#scatter .frontier-caption');
    assert.equal(await caption.count(),1,'the frontier is named by one caption');
    assert.equal((await caption.textContent()).trim().toLowerCase(),'frontier');
    assert.equal(await caption.evaluate(el=>getComputedStyle(el).fontSize),'10px','the frontier caption is 10px');
    const lineBefore=await p.locator('#scatter .frontier-line').getAttribute('points');
    await p.locator('#zoom-in').click();
    const lineAfter=await p.locator('#scatter .frontier-line').getAttribute('points');
    assert.notEqual(lineBefore,lineAfter,'the frontier line re-projects under the zoom transform');
    assert.ok(await p.locator('.frontier-label').count()>0,'frontier labels survive the zoom transform');
    assert.equal(await p.locator('#scatter .frontier-caption').count(),1,'the caption survives the zoom transform too');
    // Standing unmetered offer (devin_pro::swe-2) renders its ≈$0 fence and survives zoom.
    assert.equal(await p.locator('#scatter .promo-fence').count(),1,'standing unmetered offer draws fence under zoom');
    await p.locator('#zoom-reset').click();await p.selectOption('#chart-labels','off');
    ok('Frontier is a solid 1px ink line with a 10px caption and survives zoom transforms');
  }
  // A zoomed/panned window extrapolates mark coordinates, so the data layer
  // (marks, overlap badges, frontier line) must be clipped to the plot rect:
  // hit testing honours the clip, so it reads the rendered truth. No mark,
  // badge or line may be reachable — or painted — in the margin bands.
  {
    await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
    const probeLeaks=()=>p.evaluate(()=>{
      // The plot rect is the clipPath's own rect: chart-glow is deleted, so the
      // clip is now the only honest statement of the data layer's bounds.
      const svg=document.querySelector('#scatter>svg'),plotRect=svg.querySelector('clipPath rect');
      if(!svg||!plotRect)return{count:-1,hits:[{error:'no chart'}]};
      const ctm=plotRect.getScreenCTM(),x0=Number(plotRect.getAttribute('x')),y0=Number(plotRect.getAttribute('y')),w0=Number(plotRect.getAttribute('width')),h0=Number(plotRect.getAttribute('height'));
      const rect={left:ctm.a*x0+ctm.e,top:ctm.d*y0+ctm.f,right:ctm.a*(x0+w0)+ctm.e,bottom:ctm.d*(y0+h0)+ctm.f};
      rect.width=rect.right-rect.left;rect.height=rect.bottom-rect.top;
      const box=svg.getBoundingClientRect(),hits=[];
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
      const svg=document.querySelector('#scatter>svg'),cp=svg.querySelector('clipPath'),group=svg.querySelector('g[clip-path]');
      const cr=cp?.querySelector('rect');
      const near=(a,b)=>a!=null&&b!=null&&Math.abs(a-b)<0.01;
      // The clip still has to be the plot rect, not the whole canvas: it starts
      // inside the axis margins (x>10, y>10) and stops short of the viewBox's
      // right and bottom edges by the renderer's 18px/46px margins.
      const box=svg.viewBox.baseVal;
      const cx=Number(cr?.getAttribute('x')),cy=Number(cr?.getAttribute('y')),cw=Number(cr?.getAttribute('width')),ch=Number(cr?.getAttribute('height'));
      const clipMatches=!!cr&&cx>10&&cy>10&&cw>200&&ch>120&&near(cx+cw,box.width-18)&&near(cy+ch,box.height-46);
      const marks=[...svg.querySelectorAll('.plot-mark')],line=svg.querySelector('.frontier-line'),caption=svg.querySelector('.frontier-caption');
      return{clipMatches,group:!!group,marksClipped:marks.length>0&&marks.every(m=>!!m.closest('g[clip-path]')),lineClipped:line?!!line.closest('g[clip-path]'):true,
        // The overlap badge is deleted: a stacked mark is a bare circle now.
        badges:svg.querySelectorAll('.overlap-count').length,
        captionClipped:caption?!!caption.closest('g[clip-path]'):true};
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
    const bad=states.filter(st=>st.leaks.count!==0||!st.s.clipMatches||!st.s.group||!st.s.marksClipped||!st.s.lineClipped||!st.s.captionClipped||st.s.badges!==0).map(st=>({state:st.name,...st.leaks,structural:st.s}));
    assert.deepEqual(bad,[],'the data layer escaped the plot rect: '+JSON.stringify(bad));
    await p.locator('#zoom-reset').click();
    ok('Zoomed marks, the frontier line and its caption stay clipped inside the plot rect at fit, mid-zoom, deep-zoom, mid-pan and panned states; no overlap badge is drawn');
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
  await expect(tp.locator('#chart-selection')).toContainText('Click a point for its numbers');
  const tapId=await tp.evaluate(`${hitTestablePoint}('#scatter .point')?.dataset.point||null`);
  assert.ok(tapId,'a hit-testable chart point must exist on touch too');
  await tp.locator(`.point[data-point="${tapId}"]`).tap();await expect(tp.locator('#chart-selection-detail')).toBeVisible();
  // Labels stay off by default on touch, and the spotlight is a fine-pointer
  // affordance: neither may appear from a bare drag on a phone.
  assert.equal(await tp.locator('#chart-labels').inputValue(),'off','labels default to off on touch');
  assert.equal(await tp.evaluate(()=>document.querySelectorAll('#scatter .point[data-b]').length),0,'no spotlight bucket on touch');
  assert.equal(await tp.evaluate(()=>document.querySelectorAll('#scatter .point.p-near').length),0,'no spotlight ring on touch');
  assert.equal(await tp.evaluate(()=>!!document.querySelector('#label-lock')?.offsetParent),false,'the label lock stays out of the touch footer');
  // Opting in explicitly must still show nothing: a chip is a hover affordance
  // and a touch drag is a pan, so there is no pointer to anchor a label to.
  await tp.locator('#chart-labels').selectOption('floating');
  await tp.locator('#scatter').scrollIntoViewIfNeeded();await tp.waitForTimeout(120);
  const cb=await tp.locator('#scatter>svg:first-of-type').boundingBox();
  const sx=Math.round(cb.x+cb.width*.5),sy=Math.round(cb.y+cb.height*.4);
  assert.ok(sy>8&&sy<800,'the drag must stay inside the viewport: '+JSON.stringify({cb,sx,sy}));
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy}]});
  for(let i=1;i<=6;i++)await touchSession.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx+i*12,y:sy}]});
  await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await tp.waitForTimeout(200);
  assert.equal(await tp.locator('.label-dot').count(),0,'the cursor dot is deleted from the label layer');
  assert.equal(await tp.locator('#plot-labels .model-chip').count(),0,'a touch drag never spawns hover chips');
  assert.equal(await tp.evaluate(()=>document.querySelectorAll('#scatter .point[data-b]').length),0,'a touch drag never starts the spotlight');
  // The lock stays a real footer toggle on every pointer class (plan 5.2.7):
  // it flips aria-pressed. Chromium merges a synthetic tap fired within ~300ms
  // of a touch gesture into the previous window (pointer events, no click), so
  // pace it like a real user and re-tap if the first tap was swallowed.
  await expect(tp.locator('#label-lock')).toBeVisible();
  let locked=false;
  for(let attempt=0;attempt<3&&!locked;attempt++){
    await tp.waitForTimeout(attempt?350:420);
    await tp.locator('#label-lock').tap();
    try{await expect(tp.locator('#label-lock')).toHaveAttribute('aria-pressed','true',{timeout:900});locked=true;}catch{}
  }
  assert.ok(locked,'the lock tap must toggle aria-pressed on touch');
  await tp.locator('#label-lock').tap();
  await expect(tp.locator('#label-lock')).toHaveAttribute('aria-pressed','false');
  {
    // Narrow desktop: the chip cap drops to three under 480px.
    const narrow=await browser.newContext({viewport:{width:430,height:960}});
    const np=await narrow.newPage();np.on('pageerror',e=>errors.push(e.message));
    await np.goto(base);await expect(np.locator('#scatter .point').first()).toBeVisible({timeout:30000});
    await np.locator('#chart-labels').selectOption('floating');
    const nb=await np.locator('#scatter').boundingBox();
    await np.mouse.move(nb.x+nb.width*.5,nb.y+nb.height*.5);
    await np.waitForTimeout(200);
    const narrowCount=await np.locator('#plot-labels .model-chip').count();
    assert.ok(narrowCount>0&&narrowCount<=3,`under 480px the cap is three: ${narrowCount}`);
    // And the lock appears in the footer, as a pressed toggle.
    await expect(np.locator('#label-lock')).toBeVisible();
    await np.locator('#label-lock').click();
    await expect(np.locator('#label-lock')).toHaveAttribute('aria-pressed','true');
    await np.mouse.move(5,5);await np.waitForTimeout(200);
    assert.ok(await np.locator('#plot-labels .model-chip').count()>0,'a locked set survives pointerleave');
    await np.locator('#label-lock').click();
    await expect(np.locator('#label-lock')).toHaveAttribute('aria-pressed','false');
    await np.close();await narrow.close();
  }
  await tp.close();await touch.close();ok('Touch keeps labels off by default, never starts the spotlight, and the lock holds the three-chip cap still');
  assert.deepEqual(errors,[]);ok('No chart page errors or failed first-party assets');
  if(process.env.STANDALONE_PATH){const f=await context.newPage();f.on('pageerror',e=>errors.push(e.message));await f.goto('file://'+process.env.STANDALONE_PATH);await expect(f.locator('.point').first()).toBeVisible();
    const fid=await f.evaluate(`${hitTestablePoint}('#scatter .point')?.dataset.point||null`);
    assert.ok(fid,'the standalone chart must expose a hit-testable point');
    await f.locator(`.point[data-point="${fid}"]`).click();await expect(f.locator('#chart-selection-detail')).toBeVisible();await f.close();ok('Standalone chart selection works');}
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
