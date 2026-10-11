import { chromium } from '/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source/node_modules/playwright/index.mjs';
const BASE='http://127.0.0.1:3891';
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
for (const qs of ['/?page=2','/?page=999','/?q=test','/','/?page=999&q=test']) {
  const ctx=await b.newContext({viewport:{width:1440,height:900}});
  const p=await ctx.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
  await p.goto(BASE+qs);
  await p.waitForSelector('.bar-row',{timeout:15000}).catch(()=>{});
  await p.waitForTimeout(600);
  const s=await p.evaluate(()=>({
    url:location.href,
    rows:document.querySelectorAll('#ranking-body tr').length,
    status:document.querySelector('#results-status')?.textContent||'',
    pageLabel:document.querySelector('#page-label')?.textContent||'',
    pageNum:document.querySelector('#page-number')?.textContent||''
  }));
  console.log(qs,'=>',JSON.stringify(s),'errs:'+JSON.stringify(errs));
  await ctx.close();
}
await b.close();
