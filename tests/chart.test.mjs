import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutLabels,directionalPoint,pickNearest,slotOffsets,stepLabelPhysics,zoomWindow,panWindow,logTicks,viewStep} from '../chart.js';

test('static frontier annotations stay inside the plot without overlap',()=>{
  const bounds={x:38,y:32,w:320,h:230};
  const points=[{id:'a',x:70,y:95},{id:'b',x:140,y:125},{id:'c',x:260,y:80}];
  const labels=layoutLabels(points,bounds,{width:118,height:26,gap:6});
  assert.equal(labels.length,3);
  for(const a of labels){
    assert.ok(a.x>=bounds.x&&a.y>=bounds.y&&a.x+a.w<=bounds.x+bounds.w&&a.y+a.h<=bounds.y+bounds.h);
    for(const b of labels)if(a!==b)assert.ok(a.x+a.w+6<=b.x||b.x+b.w+6<=a.x||a.y+a.h+6<=b.y||b.y+b.h+6<=a.y);
  }
});
test('directional keyboard navigation chooses the closest point in its direction',()=>{
  const points=[{id:'a',x:0,y:0},{id:'b',x:40,y:0},{id:'c',x:0,y:40}];
  assert.equal(directionalPoint(points,'a','ArrowRight').id,'b');
  assert.equal(directionalPoint(points,'a','ArrowDown').id,'c');
  assert.equal(directionalPoint(points,'b','Home').id,'a');
});
test('nearest labels pick the closest points and respect the count',()=>{
  const pts=[{id:'a',x:0,y:0},{id:'b',x:10,y:0},{id:'c',x:100,y:0},{id:'d',x:5,y:0}];
  assert.deepEqual(pickNearest(pts,8,0,2).map(p=>p.id),['b','d']);
  assert.equal(pickNearest(pts,8,0,9).length,4);
});
test('slot offsets shrink to three on narrow charts and keep clear of the cursor',()=>{
  assert.equal(slotOffsets(3,100,26).length,3);
  assert.equal(slotOffsets(5,100,26).length,5);
  assert.equal(slotOffsets(9,100,26).length,5);
  for(const [dx,dy] of slotOffsets(5,100,26))assert.ok(Math.abs(dx)>20||Math.abs(dy)>20,`${dx},${dy}`);
});
test('label physics settles on target without unbounded speed',()=>{
  const cards=[{x:0,y:0,vx:0,vy:0,w:100,h:26,tx:220,ty:140}];
  const bounds={minX:-1000,maxX:1000,minY:-1000,maxY:1000};
  for(let i=0;i<600;i++)stepLabelPhysics(cards,1/120,{bounds});
  assert.ok(Math.hypot(cards[0].x-220,cards[0].y-140)<2,JSON.stringify(cards[0]));
  assert.ok(Math.hypot(cards[0].vx,cards[0].vy)<2,JSON.stringify(cards[0]));
  const fast=[{x:0,y:0,vx:1e9,vy:0,w:10,h:10,tx:0,ty:0}];
  stepLabelPhysics(fast,1/30,{bounds:{minX:-1e9,maxX:1e9,minY:-1e9,maxY:1e9}});
  assert.ok(Math.hypot(fast[0].vx,fast[0].vy)<=2400+1e-9);
});
test('calm label physics barely overshoots its target',()=>{
  const cards=[{x:0,y:0,vx:0,vy:0,w:100,h:26,tx:220,ty:0}];
  const bounds={minX:-1000,maxX:1000,minY:-1000,maxY:1000};
  let maxX=0;
  for(let i=0;i<600;i++){stepLabelPhysics(cards,1/120,{bounds});maxX=Math.max(maxX,cards[0].x);}
  assert.ok(Math.hypot(cards[0].x-220,cards[0].y)<2,JSON.stringify(cards[0]));
  assert.ok(maxX-220<11,'labels must glide, not oscillate past the slot: '+maxX);
});
test('overlapping labels push apart like same-pole magnets',()=>{
  const cards=[{x:0,y:0,vx:0,vy:0,w:110,h:26,tx:0,ty:0},{x:14,y:6,vx:0,vy:0,w:110,h:26,tx:0,ty:0}];
  const bounds={minX:-400,maxX:400,minY:-400,maxY:400};
  for(let i=0;i<400;i++)stepLabelPhysics(cards,1/120,{bounds});
  const dx=Math.abs(cards[0].x-cards[1].x),dy=Math.abs(cards[0].y-cards[1].y);
  assert.ok(dx>=100||dy>=26,JSON.stringify({dx,dy,cards}));
});

// ---- Zoom/pan view math (chart.js) ----
test('zoom window keeps its span, anchors the pointer fraction and clamps to the domain',()=>{
  const mid=zoomWindow(-1,3,-1,3,.5,1/2,0.15);
  assert.ok(Math.abs(mid.hi-mid.lo-2)<1e-9&&Math.abs(mid.lo-0)<1e-9,JSON.stringify(mid));
  const right=zoomWindow(-1,3,-1,3,1,1/2,0.15);
  assert.ok(Math.abs(right.hi-3)<1e-9,'the pinned edge stays put: '+JSON.stringify(right));
  const out=zoomWindow(0,2,-1,3,.5,4,0.15);
  assert.deepEqual([out.lo,out.hi],[-1,3],'zoom-out clamps at the fit domain');
  let deep={lo:-1,hi:3};
  for(let i=0;i<60;i++)deep=zoomWindow(deep.lo,deep.hi,-1,3,.5,1/2,0.15);
  assert.ok(Math.abs(deep.hi-deep.lo-0.15)<1e-9,'deep zoom stops at the minimum span: '+JSON.stringify(deep));
  const dom={lo:5,hi:5.05};
  const tiny=zoomWindow(5,5.05,5,5.05,.5,1/2,0.15);
  assert.ok(Math.abs(tiny.hi-tiny.lo-0.05)<1e-9,'a domain narrower than the floor never grows: '+JSON.stringify(tiny));
});
test('pan window shifts within the domain and stops at both edges',()=>{
  const right=panWindow(0,2,-1,3,10);assert.deepEqual([right.lo,right.hi],[1,3]);
  const left=panWindow(0,2,-1,3,-10);assert.deepEqual([left.lo,left.hi],[-1,1]);
  const shift=panWindow(0,2,-1,3,.5);assert.deepEqual([shift.lo,shift.hi],[.5,2.5]);
  const fit=panWindow(-1,3,-1,3,2);assert.deepEqual([fit.lo,fit.hi],[-1,3],'a fit view cannot pan');
});
test('cost-axis ticks keep every decade labelled and add a usable grid inside a zoomed window',()=>{
  const decade=logTicks(-1,3,{decadesOnly:true});
  assert.deepEqual(decade.map(t=>t.value),[0.1,1,10,100,1000]);
  assert.ok(decade.every(t=>t.label));
  const zoomed=logTicks(1.2,1.6);
  assert.ok(zoomed.length>=3,'zoomed window keeps a usable grid: '+zoomed.length);
  assert.ok(zoomed.every(t=>t.value>=10**1.2&&t.value<=10**1.6));
  assert.ok(zoomed.some(t=>t.label));
  const deeper=logTicks(2.0,2.35);
  assert.ok(deeper.length>=3,'sub-decade window still grids: '+deeper.length);
  const tiny=logTicks(2.0,2.18);
  assert.ok(tiny.length>=3,'near-minimum window still grids: '+tiny.length);
  assert.ok(tiny.every(t=>t.value>=10**2&&t.value<=10**2.18));
});
test('visible-score step keeps the y grid readable at every zoom span',()=>{
  assert.equal(viewStep(500),100);
  assert.equal(viewStep(200),50);
  assert.equal(viewStep(100),20);
  assert.equal(viewStep(50),10);
  assert.equal(viewStep(30),5);
  assert.equal(viewStep(14),2);
  assert.equal(viewStep(6),1);
});
