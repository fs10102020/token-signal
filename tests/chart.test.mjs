import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutLabels,directionalPoint} from '../chart.js';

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
