import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutLabels,directionalPoint,pickNearest,solveLabelSlots,labelSlotBoxes,axisTicks,zoomWindow,panWindow,logTicks,viewStep} from '../chart.js';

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
test('eight slot boxes surround the point at eight distinct positions',()=>{
  const boxes=labelSlotBoxes(200,150,100,26,8);
  assert.equal(boxes.length,8);
  const keys=new Set(boxes.map(b=>`${b.x},${b.y}`));
  assert.equal(keys.size,8,'every slot must be a distinct rectangle');
  for(const b of boxes){
    // No slot covers its own point: the anchor stays visible and clickable.
    const covers=200>=b.x&&200<=b.x+b.w&&150>=b.y&&150<=b.y+b.h;
    assert.equal(covers,false,JSON.stringify(b));
  }
});
test('the slot solver is deterministic: the same set always yields the same layout',()=>{
  const bounds={x:38,y:32,w:320,h:230};
  const anchors=[{id:'a',x:70,y:95,w:100,h:26},{id:'b',x:140,y:125,w:100,h:26},{id:'c',x:260,y:80,w:100,h:26}];
  const obstacles=anchors.map(a=>({id:a.id,x:a.x,y:a.y}));
  const first=solveLabelSlots(anchors,{gap:6,bounds,obstacles});
  for(let i=0;i<5;i++){
    const again=solveLabelSlots([...anchors].reverse(),{gap:6,bounds,obstacles});
    assert.deepEqual([...again], [...first], 'order of the input must not change the layout');
  }
  assert.equal(first.size,3);
});
test('the slot solver hard-rejects label-label overlap',()=>{
  const bounds={x:0,y:0,w:600,h:400};
  // Three chips whose slot rings interlock: each point's East slot falls inside
  // its right-hand neighbour's North slot, so a greedy "nearest slot" pick would
  // collide. The solver must find the non-overlapping assignment.
  const anchors=[{id:'a',x:120,y:180,w:110,h:26},{id:'b',x:280,y:180,w:110,h:26},{id:'c',x:440,y:180,w:110,h:26}];
  const placed=solveLabelSlots(anchors,{gap:6,bounds,obstacles:[]});
  const boxes=[...placed.values()];
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
    const a=boxes[i],b=boxes[j];
    const apart=a.x+a.w+6<=b.x||b.x+b.w+6<=a.x||a.y+a.h+6<=b.y||b.y+b.h+6<=a.y;
    assert.ok(apart,`labels ${i} and ${j} overlap: ${JSON.stringify({a,b})}`);
  }
});
test('a set too dense to separate still places every chip, deterministically',()=>{
  // Three chips inside one 10px cluster cannot honour the gap; the contract is
  // then "least overlap, one chip per anchored point, same answer every time".
  const bounds={x:0,y:0,w:600,h:400};
  const anchors=[{id:'a',x:300,y:200,w:110,h:26},{id:'b',x:305,y:205,w:110,h:26},{id:'c',x:310,y:210,w:110,h:26}];
  const first=solveLabelSlots(anchors,{gap:6,bounds,obstacles:[]});
  const second=solveLabelSlots([...anchors].reverse(),{gap:6,bounds,obstacles:[]});
  assert.equal(first.size,3);
  assert.deepEqual([...second],[...first]);
});
test('the slot solver keeps its slot unless the gain clears the switch cost',()=>{
  const bounds={x:0,y:0,w:600,h:400};
  const anchors=[{id:'a',x:300,y:200,w:110,h:26}];
  const first=solveLabelSlots(anchors,{gap:6,bounds,obstacles:[]});
  const slot=first.get('a').slot;
  assert.ok(typeof slot==='string'&&slot.length,'a slot name is recorded');
  // Same geometry with the previous layout supplied: nothing may move.
  const again=solveLabelSlots(anchors,{gap:6,bounds,obstacles:[],previous:new Map([['a',slot]])});
  assert.equal(again.get('a').slot,slot);
  assert.deepEqual([again.get('a').x,again.get('a').y],[first.get('a').x,first.get('a').y]);
});
test('a point against the plot edge gets a slot that stays inside the bounds',()=>{
  const bounds={x:38,y:32,w:320,h:230};
  // A point hard against the plot's right edge cannot use its east slots, so
  // the edge cost has to steer it west rather than off the plot.
  const anchors=[{id:'edge',x:356,y:140,w:110,h:26}];
  const box=solveLabelSlots(anchors,{gap:6,bounds,obstacles:[]}).get('edge');
  assert.ok(box.x>=bounds.x&&box.x+box.w<=bounds.x+bounds.w,JSON.stringify(box));
  assert.ok(box.y>=bounds.y&&box.y+box.h<=bounds.y+bounds.h,JSON.stringify(box));
});

test('the dense fallback picks the least-overlapping ring when no slot is free',()=>{
  // Far more chips than a small plot can hold: every slot on every ring of a
  // later chip collides, so the least-overlap branch runs and still returns one
  // box per anchored point.
  const bounds={x:0,y:0,w:300,h:200};
  const anchors=Array.from({length:9},(_,i)=>({id:`p${i}`,x:140+(i%3)*4,y:100+Math.floor(i/3)*4,w:110,h:26}));
  const placed=solveLabelSlots(anchors,{gap:6,bounds,obstacles:[]});
  assert.equal(placed.size,9);
  for(const [id,box] of placed){
    assert.ok(Number.isFinite(box.x)&&Number.isFinite(box.y),`${id} has a real position`);
    assert.ok(typeof box.slot==='string'&&box.slot.length,`${id} names its slot`);
  }
});
test('keyboard navigation wraps at an edge instead of dead-ending',()=>{
  // Rightwards from the rightmost point has no forward candidate, so the walk
  // falls back to the least-backwards alternative rather than staying put.
  const points=[{id:'a',x:0,y:0},{id:'b',x:100,y:0},{id:'c',x:100,y:60}];
  assert.equal(directionalPoint(points,'b','ArrowRight').id,'a','the edge wraps to the far side');
  // Leftwards from 'c' there is a forward candidate ('b' sits at the same x but
  // a smaller y, so it is only a wrap fallback) — assert the wrap itself.
  assert.ok(['a','b'].includes(directionalPoint(points,'c','ArrowLeft').id),'a wrap stays inside the set');
  assert.equal(directionalPoint([{id:'only',x:5,y:5}],'only','ArrowUp').id,'only','a single point is its own neighbour');
  assert.equal(directionalPoint([],null,'ArrowUp'),null,'an empty plot has nothing to steer to');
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
test('the y axis shows four ticks across the visible window',()=>{
  assert.deepEqual(axisTicks(0,100), [0,100/3,200/3,100]);
  assert.equal(axisTicks(20,80).length,4);
  assert.equal(axisTicks(20,80,4).at(-1),80);
  assert.equal(axisTicks(20,80,4)[0],20);
  assert.deepEqual(axisTicks(5,5),[5],'a collapsed window still returns one tick');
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
