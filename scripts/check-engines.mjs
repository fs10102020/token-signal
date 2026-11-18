// Cross-engine verification: Chromium and Firefox across 390/820/1440, both
// themes and both chart sizes, with geometry, overflow, content and keyboard
// checks. WebKit is attempted and reported as an unverified gap when the host
// lacks its system libraries (no CI fallback is claimed).
//
//   env TEST_URL=http://127.0.0.1:3000 node scripts/check-engines.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-engines';fs.mkdirSync(out,{recursive:true});
const results=[],errors=[];
const chromiumPath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);

async function verifyEngine(name,launch){
  const context=await launch();
  const browser=context.browser;
  const version=browser.version();
  const p=await context.page;
  for(const width of [390,820,1440]){
    await p.setViewportSize({width,height:1000});
    await p.goto(base);await p.waitForSelector('.bar-row');
    for(const theme of ['dark','light']){
      await p.locator('#theme-mode').selectOption(theme);
      await p.waitForTimeout(120);
      const m=await p.evaluate(()=>{
        const rect=s=>document.querySelector(s)?.getBoundingClientRect();
        const header=rect('.app-bar');
        const points=[...document.querySelectorAll('.point')];
        return{
          overflow:document.documentElement.scrollWidth>innerWidth,
          bars:document.querySelectorAll('.bar-row').length,
          rows:document.querySelectorAll('#ranking-body tr').length,
          points:points.length,
          headerHeight:header?Math.round(header.height):null,
          filtersVisible:getComputedStyle(document.querySelector('#filters')).display!=='none'
        };
      });
      assert.equal(m.overflow,false,`${name} ${width} ${theme}: horizontal overflow`);
      assert.ok(m.bars>=1&&m.rows>=1&&m.points>=1,`${name} ${width} ${theme}: content missing ${JSON.stringify(m)}`);
      if(width===1440)assert.ok(Math.abs(m.headerHeight-52)<=0.6,`${name} ${theme}: app bar is not the 52px single row (${m.headerHeight}px)`);
      if(width===390){
        await p.locator('#mobile-filter').click();await p.waitForTimeout(120);
        assert.equal(await p.locator('#filters').isVisible(),true,`${name}: filters open`);
        await p.locator('#mobile-filter').click();await p.waitForTimeout(120);
        assert.equal(await p.locator('#filters').isVisible(),false,`${name}: filters close`);
      }
    }
    // Panel header centerlines when side by side and single-row.
    if(width===1440){
      const centers=await p.evaluate(()=>{
        const r=s=>document.querySelector(s).getBoundingClientRect();
        const sT=r('.scatter-panel .panel-header h2'),eT=r('.efficiency-panel .panel-header h2');
        const exp=r('#expand-chart'),tabs=r('.efficiency-panel .chart-tabs');
        const single=Math.abs(sT.top-exp.top)<2&&Math.abs(eT.top-tabs.top)<2;
        return{single,d:Math.abs((sT.top+sT.height/2)-(eT.top+eT.height/2))};
      });
      if(centers.single)assert.ok(centers.d<=0.5,`${name}: panel centerlines differ by ${centers.d}`);
    }
    // Expanded chart must stay usable and in one column.
    await p.locator('#expand-chart').click();await p.waitForTimeout(200);
    const expanded=await p.evaluate(()=>{
      const grid=document.querySelector('.chart-grid'),rect=grid.getBoundingClientRect();
      const panels=[...grid.querySelectorAll('.panel')].map(el=>el.getBoundingClientRect());
      return{overflow:document.documentElement.scrollWidth>innerWidth,stacked:panels.length===2&&panels[1].top>=panels[0].bottom-1,width:rect.width};
    });
    assert.equal(expanded.overflow,false,`${name} ${width}: expanded overflow`);
    assert.equal(expanded.stacked,true,`${name} ${width}: expanded chart is not stacked`);
    await p.locator('#expand-chart').click();await p.waitForTimeout(120);
    // Keyboard chart navigation works in this engine.
    await p.goto(base);await p.waitForSelector('.point');
    await p.locator('.point').first().focus();
    const before=await p.evaluate(()=>document.activeElement.getAttribute('aria-label'));
    await p.keyboard.press('ArrowRight');
    const after=await p.evaluate(()=>document.activeElement.getAttribute('aria-label'));
    assert.notEqual(after,before,`${name}: ArrowRight does not move chart focus`);
  }
  const grade=await p.evaluate(()=>{const name=document.querySelector('.model-name');const cls=[...name.classList].find(c=>c.startsWith('value-'))||'value-okay';const token=cls==='value-great'?'--ok':cls==='value-poor'?'--bad':cls==='value-unmetered'?'--ink':'--warn';const probe=document.createElement('i');probe.style.color=`var(${token})`;document.body.append(probe);const expected=getComputedStyle(probe).color;probe.remove();return{cls,expected,actual:getComputedStyle(name).color};});
  assert.equal(grade.actual,grade.expected,`${name}: model name does not use ${grade.cls} (${JSON.stringify(grade)})`);
  await browser.close();
  results.push({engine:name,version,verified:true});
  console.log('PASS',`engines: ${name} ${version} across 390/820/1440, both themes and chart sizes`);
}

const makeContext=async(type,options={})=>{
  const browser=await type.launch({headless:true,...options});
  const browserContext=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
  const page=await browserContext.newPage();
  return{browser,page,errors};
};

for(const [name,launch] of [['chromium',()=>makeContext(chromium,{executablePath:chromiumPath,args:['--disable-dev-shm-usage','--no-sandbox']})],['firefox',()=>makeContext(firefox)]]){
  const context=await launch();
  context.page.on('pageerror',e=>context.errors.push(`${name}: ${e.message}`));
  context.page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))context.errors.push(`${name}: ${r.status()} ${r.url()}`)});
  try{await verifyEngine(name,async()=>context);}
  catch(e){errors.push(`${name}: ${e.message}`);console.error('FAIL',`engines: ${name}`,e.message);results.push({engine:name,verified:false,error:e.message});}
  finally{if(context.browser.isConnected())await context.browser.close();}
}

// WebKit: attempt and record the gap instead of claiming coverage.
try{
  const context=await makeContext(webkit);
  try{await verifyEngine('webkit',async()=>context);}
  catch(e){results.push({engine:'webkit',verified:false,error:e.message});console.error('FAIL',`engines: webkit`,e.message);}
  finally{if(context.browser.isConnected())await context.browser.close();}
}catch(e){
  const reason=String(e.message).split('\n')[0].slice(0,200);
  results.push({engine:'webkit',verified:false,gap:reason});
  console.log('SKIP',`engines: webkit unavailable on this host - ${reason}`);
}

fs.writeFileSync(out+'/results.json',JSON.stringify({base,results,errors},null,2));
const failed=results.filter(r=>r.verified===false&&!r.gap);
if(errors.length)console.error('ERRORS:',errors);
assert.deepEqual(errors,[]);
assert.deepEqual(failed.map(f=>f.engine),[]);
console.log(JSON.stringify({verified:results.filter(r=>r.verified).map(r=>r.engine),gaps:results.filter(r=>r.gap).map(r=>r.engine)}));
