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
