// Plot geometry uses CSS pixels so labels remain readable at every viewport size.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const intersects=(a,b,gap=0)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;

// Bounded static frontier annotations, placed only when the chart is drawn.
export function layoutLabels(points,bounds,{width=164,height=58,gap=8}={}){
  const placed=[],w=Math.min(width,bounds.w),h=height;
  const fits=box=>!placed.some(b=>intersects(box,b,gap))
    &&!points.some(q=>intersects(box,{x:q.x-8,y:q.y-8,w:16,h:16}));
  for(const p of points){
    const xs=[p.x+16,p.x-w-16,p.x-w/2,bounds.x,bounds.x+bounds.w-w];
    const ys=[p.y-h/2,p.y-h-16,p.y+16];
    for(let i=1;i<=3;i++)ys.push(p.y+16+i*(h+gap),p.y-h-16-i*(h+gap));
    const candidates=[];
    for(const x of xs)for(const y of ys){
      const box={x:clamp(x,bounds.x,bounds.x+bounds.w-w),y:clamp(y,bounds.y,bounds.y+bounds.h-h),w,h};
      if(!fits(box))continue;
      const anchorX=clamp(p.x,box.x,box.x+w),anchorY=clamp(p.y,box.y,box.y+h);
      const cost=Math.hypot(anchorX-p.x,anchorY-p.y);
      candidates.push({...box,anchorX,anchorY,cost});
    }
    candidates.sort((a,b)=>a.cost-b.cost||a.y-b.y||a.x-b.x);
    if(candidates[0])placed.push({...p,...candidates[0]});
  }
  return placed;
}

export function directionalPoint(points,currentId,key){
  if(!points.length)return null;
  if(key==='Home')return points[0];
  if(key==='End')return points.at(-1);
  const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[key];
  if(!direction)return null;
  const origin=points.find(p=>p.id===currentId)||points[0];
  const [dx,dy]=direction;
  const choices=points.filter(p=>p.id!==origin.id).map(p=>{
    const x=p.x-origin.x,y=p.y-origin.y;
    return{point:p,forward:x*dx+y*dy,lateral:Math.abs(x*dy-y*dx)};
  });
  const forward=choices.filter(p=>p.forward>.5).sort((a,b)=>a.forward+2*a.lateral-b.forward-2*b.lateral);
  if(forward.length)return forward[0].point;
  // At an edge, wrap to the opposite side, favoring the same row/column.
  return choices.sort((a,b)=>a.forward-b.forward||a.lateral-b.lateral)[0]?.point||origin;
}

// ---- Hover labels: nearest-N selection and a deterministic eight-slot solver ----
export function pickNearest(points,x,y,n){
  return points.map(p=>({p,d:Math.hypot(p.x-x,p.y-y)})).sort((a,b)=>a.d-b.d).slice(0,n).map(e=>e.p);
}
// Eight candidate chip boxes around one point, in canonical order. Cardinally
// adjacent slots clear the mark by `gap`; the diagonals sit at 0.7·gap on both
// axes so every slot is a distinct rectangle rather than a near-duplicate.
export const LABEL_SLOTS=['N','NE','E','SE','S','SW','W','NW'];
export function labelSlotBoxes(px,py,w,h,gap=8){
  const d=Math.round(gap*.7);
  const box=(x,y)=>({x,y,w,h});
  return [
    box(px-w/2,py-gap-h),
    box(px+d,py-d-h),
    box(px+gap,py-h/2),
    box(px+d,py+d),
    box(px-w/2,py+gap),
    box(px-d-w,py+d),
    box(px-gap-w,py-h/2),
    box(px-d-w,py-d-h),
  ];
}
// Weights are part of the contract: a slot that covers another point costs a
// lot, one pixel outside the box costs a little, and switching slot since the
// last solve costs enough to stop a set from reshuffling for a hair's gain.
const SLOT_SWITCH_COST=60, POINT_COVER_COST=250, EDGE_COST=40;
// A chip that cannot fit on the near ring steps out one ring at a time instead
// of stacking onto its neighbour. Ring 0 sits `gap` off the mark; each further
// ring adds RING_STEP, which is what puts a leader line (>14px) on the plot in a
// dense cluster — otherwise every chip would hug its point and never need one.
export const LABEL_RINGS=3, RING_STEP=34;
export function labelRingBoxes(px,py,w,h,gap=8){
  const boxes=[];
  for(let r=0;r<LABEL_RINGS;r++)boxes.push(...labelSlotBoxes(px,py,w,h,gap+r*RING_STEP));
  return boxes;
}
// Deterministic placement for a labelled set. Chips are solved in id order, so
// the same set always produces the same layout regardless of pointer history.
// Label-label overlap is a hard reject; point-label overlap, box overflow and
// distance from the chip's own point are soft costs; a changed slot costs extra.
export function solveLabelSlots(anchors,{gap=8,bounds,obstacles=[],previous=null}={}){
  const placed=[],out=new Map();
  const overlapArea=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  const softCost=(a,box)=>{
    let score=0;
    for(const p of obstacles){
      if(p.id===a.id)continue;
      if(p.x>=box.x&&p.x<=box.x+box.w&&p.y>=box.y&&p.y<=box.y+box.h)score+=POINT_COVER_COST;
    }
    if(bounds)score+=EDGE_COST*(Math.max(0,bounds.x-box.x)+Math.max(0,box.x+box.w-(bounds.x+bounds.w))+Math.max(0,bounds.y-box.y)+Math.max(0,box.y+box.h-(bounds.y+bounds.h)));
    const ax=clamp(a.x,box.x,box.x+box.w),ay=clamp(a.y,box.y,box.y+box.h);
    return score+Math.hypot(ax-a.x,ay-a.y);
  };
  // Deterministic solve order: by id, so a set always lays out identically.
  const order=[...anchors].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  for(const a of order){
    const boxes=labelRingBoxes(a.x,a.y,a.w,a.h,gap);
    let best=null;
    for(let i=0;i<boxes.length;i++){
      const box=boxes[i];
      // Label-label overlap is a hard reject, with the same gap the slot boxes
      // already keep from their own point (matches layoutLabels' contract).
      if(placed.some(o=>intersects(box,o,gap)))continue;
      let score=softCost(a,box);
      const slot=LABEL_SLOTS[i%LABEL_SLOTS.length];
      if(previous&&previous.get(a.id)&&previous.get(a.id)!==slot)score+=SLOT_SWITCH_COST;
      if(!best||score<best.score)best={box,slot,score};
    }
    if(!best){
      // Every slot collides (a genuinely dense cluster): take the one with the
      // least overlap rather than blindly stacking North. Still deterministic,
      // and the same set still yields the same layout.
      for(let i=0;i<boxes.length;i++){
        const box=boxes[i];
        const score=placed.reduce((sum,o)=>sum+overlapArea(box,o),0)*100+softCost(a,box);
        if(!best||score<best.score)best={box,slot:LABEL_SLOTS[i%LABEL_SLOTS.length],score};
      }
    }
    placed.push(best.box);
    out.set(a.id,{...best.box,slot:best.slot});
  }
  return out;
}
// Exactly four y ticks for the visible score window — the two edges plus two
// interior divisions. The count is a fixed reading aid rather than a
// by-product of the zoom ladder, so a zoomed window keeps the same four rows.
// Positions are exact; the renderer rounds the printed label to a whole number.
export function axisTicks(lo,hi,count=4){
  if(!(hi>lo)||count<2)return [lo];
  const out=[];
  for(let i=0;i<count;i++)out.push(lo+(hi-lo)*i/(count-1));
  return out;
}
// One score-step ladder serves both the fitted axis (which floors at 5 so a
// narrow domain still gets a readable grid) and the zoomed view (which keeps
// the 2/1 tiers for very tight windows).
const scoreStep=span=>span>400?100:span>160?50:span>80?20:span>40?10:span>20?5:span>10?2:1;
export function axisFor(scores){
  const lo=Math.min(...scores), hi=Math.max(...scores);
  const span=Math.max(1, hi-lo);
  const step=Math.max(5,scoreStep(span));
  let ymin=Math.floor((lo-span*0.08)/step)*step;
  let ymax=Math.ceil((hi+span*0.08)/step)*step;
  if(ymin===ymax)ymax+=step;
  return {ymin, ymax, step};
}

// ---- Zoom/pan: one-dimensional view windows over a fixed data domain ----
// Windows are [lo,hi] spans in the axis' own units (log10 cost, score). The
// fit view equals the domain; zooming keeps the anchor fraction of the window
// fixed, panning shifts the window; both clamp so the view never leaves the
// domain and never shrinks past minSpan (itself never below the domain span).
export function zoomWindow(lo,hi,domLo,domHi,fraction,factor,minSpan){
  const domSpan=domHi-domLo;
  const floorSpan=Math.min(Math.max(minSpan,1e-9),domSpan);
  const f=Math.min(1,Math.max(0,fraction));
  const anchor=lo+f*(hi-lo);
  const span=Math.min(Math.max((hi-lo)*factor,floorSpan),domSpan);
  let nlo=anchor-f*span;
  nlo=Math.min(Math.max(nlo,domLo),domHi-span);
  return {lo:nlo,hi:nlo+span};
}
export function panWindow(lo,hi,domLo,domHi,delta){
  const span=hi-lo;
  const nlo=Math.min(Math.max(lo+delta,domLo),domHi-span);
  return {lo:nlo,hi:nlo+span};
}
// Ticks for the visible log-cost window. Fit views keep the historical
// decade-only grid; once the view is zoomed, 1-2-5 (and denser) multipliers
// keep a usable grid inside sub-decade windows.
export function logTicks(lo,hi,{decadesOnly=false}={}){
  const span=Math.max(1e-9,hi-lo);
  if(!decadesOnly&&span<=0.25){
    const stride=span/4,out=[];
    for(let l=Math.ceil((lo-1e-9)/stride)*stride;l<=hi+1e-9;l+=stride)out.push({value:10**l,log:l,label:true});
    return out;
  }
  const mults=decadesOnly||span>2.5?[1]:span>1?[1,2,5]:span>0.5?[1,1.5,2,2.5,3,4,5,6,7,8]:[1,1.25,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,9.5];
  const out=[];
  for(let i=Math.floor(lo)-1;i<=Math.ceil(hi)+1;i++)for(const m of mults){
    const l=i+Math.log10(m);
    if(l<lo-1e-9||l>hi+1e-9)continue;
    out.push({value:m*10**i,log:l,label:decadesOnly||m===1||span<=2.5});
  }
  out.sort((a,b)=>a.log-b.log);
  return out;
}
// Y-axis step for the visible score span; the shared ladder extends below
// axisFor's floor so a zoomed grid stays readable.
export function viewStep(span){ return scoreStep(span); }
