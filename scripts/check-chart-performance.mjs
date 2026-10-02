// Repeatable diagnostic, deliberately separate from functional CI assertions.
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-performance';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
const sourceHashes={};
for(const file of ['index.html','styles.css','app.js','chart.js','model.js','data/points.json','data/meta.json']){const r=await fetch(base+'/'+file);if(!r.ok)throw new Error('Cannot snapshot '+file);sourceHashes[file]=createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex')}
const results=[];
try{
for(const expanded of [false,true])for(const colors of ['value','company'])for(const rate of [1,4]){
for(let run=0;run<3;run++){
  const p=await browser.newPage({viewport:{width:1440,height:1000},colorScheme:'dark'});
  await p.addInitScript(()=>{
    const native=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
    window.probe={times:[],pending:new Set(),mutations:0,long:[],frames:[],record:false,native};
    window.requestAnimationFrame=cb=>{let id=native(t=>{probe.pending.delete(id);const start=performance.now();try{cb(t)}finally{if(probe.record)probe.times.push(performance.now()-start)}});probe.pending.add(id);return id};
    window.cancelAnimationFrame=id=>{probe.pending.delete(id);cancel(id)};
  });
  await p.goto(base);await p.locator('.point').first().waitFor();
  await p.selectOption('#chart-colors',colors);
  if(expanded)await p.locator('#expand-chart').click();
  await p.locator('#scatter').scrollIntoViewIfNeeded();
  await p.waitForTimeout(200);
  const path=await p.evaluate(()=>{
    const svg=document.querySelector('#scatter svg'),rect=svg.getBoundingClientRect();
    const points=[...svg.querySelectorAll('.point')].map(e=>{const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
    const dense=points.map(p=>({...p,count:points.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)<70).length})).sort((a,b)=>b.count-a.count)[0];
    return Array.from({length:300},(_,i)=>({x:Math.max(rect.x+50,Math.min(rect.right-20,dense.x+75*Math.sin(i/299*Math.PI*8))),y:Math.max(rect.y+35,Math.min(rect.bottom-50,dense.y+65*Math.sin(i/299*Math.PI*6)))}));
  });
  const c=await p.context().newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate});await c.send('Performance.enable');
  await p.evaluate(()=>{
    probe.observer=new MutationObserver(rs=>{if(probe.record)probe.mutations+=rs.length});probe.observer.observe(document.querySelector('#scatter'),{childList:true,attributes:true,subtree:true});
    probe.longObserver=new PerformanceObserver(l=>{if(probe.record)probe.long.push(...l.getEntries().map(e=>e.duration))});probe.longObserver.observe({entryTypes:['longtask']});
    probe.record=true;let last=null;const frame=t=>{if(!probe.record)return;if(last!=null)probe.frames.push(t-last);last=t;probe.native(frame)};probe.native(frame);
  });
  const initial=await c.send('Performance.getMetrics'),start=performance.now();
  for(let i=0;i<path.length;i++){const wait=start+i*10000/299-performance.now();if(wait>0)await new Promise(r=>setTimeout(r,wait));await p.mouse.move(path[i].x,path[i].y);}
  const elapsed=performance.now()-start,final=await c.send('Performance.getMetrics');
  const data=await p.evaluate(()=>{probe.record=false;return{times:probe.times,frames:probe.frames,long:probe.long,mutations:probe.mutations}});
  await p.waitForTimeout(500);
  const idle=await p.evaluate(()=>({pending:probe.pending.size}));
  const value=(r,k)=>r.metrics.find(v=>v.name===k)?.value||0;
  const percentile=(a,n)=>a.length?[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*n)]:0;
  const result={expanded,colors,rate,run,elapsedMs:elapsed,scriptMs:1000*(value(final,'ScriptDuration')-value(initial,'ScriptDuration')),layoutMs:1000*(value(final,'LayoutDuration')-value(initial,'LayoutDuration')),callbackP95:percentile(data.times,.95),frameP95:percentile(data.frames,.95),longTasks:data.long.length,maxLongTask:Math.max(0,...data.long),mutations:data.mutations,idlePending:idle.pending};
  results.push(result);fs.writeFileSync(out+'/performance.json',JSON.stringify({base,sourceHashes,browser:browser.version(),workload:'300 pointer events over 10 seconds; densest region; 1440x1000',results},null,2));
  if(run===0)await p.screenshot({path:`${out}/${expanded?'expanded':'compact'}-${colors}-${rate}x.png`,fullPage:true});
  await p.close();
}
console.log('DONE',JSON.stringify({expanded,colors,rate,runs:3}));
}
}finally{await browser.close()}
