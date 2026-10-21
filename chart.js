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

// ---- Floating hover labels: nearest-N selection and a tiny spring/repulsion solver ----
export function pickNearest(points,x,y,n){
  return points.map(p=>({p,d:Math.hypot(p.x-x,p.y-y)})).sort((a,b)=>a.d-b.d).slice(0,n).map(e=>e.p);
}
export function slotOffsets(count,w,h){
  const five=[[-w-26,-h-30],[26,-h-30],[-w-44,4],[44,4],[-w/2,h+22]];
  const three=[[-w-26,-h-30],[26,-h-30],[-w/2,h+26]];
  return (count<=3?three:five).slice(0,count);
}
// One fixed substep of the label solver. Cards are {x,y,vx,vy,w,h,tx,ty}.
// Targets spring, overlapping cards repel like same-pole magnets, and the
// return value is the largest remaining speed so the caller can stop its loop.
// Defaults are near-critically damped: labels glide to their slots with
// minimal overshoot instead of oscillating around the cursor.
export function stepLabelPhysics(cards,dt,{bounds,spring=90,damping=20,repel=600,gap=6,maxSpeed=1200}={}){
  for(const c of cards){
    c.vx+=(spring*(c.tx-c.x)-damping*c.vx)*dt;
    c.vy+=(spring*(c.ty-c.y)-damping*c.vy)*dt;
  }
  for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
    const a=cards[i],b=cards[j];
    const ax=a.x+a.w/2,ay=a.y+a.h/2,bx=b.x+b.w/2,by=b.y+b.h/2;
    const ox=(a.w+b.w)/2+gap-Math.abs(ax-bx);
    const oy=(a.h+b.h)/2+gap-Math.abs(ay-by);
    if(ox>0&&oy>0){
      const dx=(ax-bx)||0.01,dy=(ay-by)||0.01,d=Math.hypot(dx,dy)||1;
      const push=repel*Math.min(ox,oy)*dt;
      a.vx+=dx/d*push;a.vy+=dy/d*push;
      b.vx-=dx/d*push;b.vy-=dy/d*push;
    }
  }
  let maxV=0;
  for(const c of cards){
    const s=Math.hypot(c.vx,c.vy);
    if(s>maxSpeed){c.vx*=maxSpeed/s;c.vy*=maxSpeed/s;}
    c.x+=c.vx*dt;c.y+=c.vy*dt;
    if(bounds){
      const nx=Math.min(bounds.maxX-c.w,Math.max(bounds.minX,c.x)),ny=Math.min(bounds.maxY-c.h,Math.max(bounds.minY,c.y));
      if(nx!==c.x)c.vx=0;
      if(ny!==c.y)c.vy=0;
      c.x=nx;c.y=ny;
    }
    maxV=Math.max(maxV,Math.hypot(c.vx,c.vy));
  }
  return maxV;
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
