import { chromium } from '/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source/node_modules/playwright/index.mjs';
const BASE='http://127.0.0.1:3891';
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'/');
await p.waitForSelector('.bar-row');
for (const trigger of ['#views','[data-open-method]']) {
  await p.locator(trigger).first().click();
  await p.waitForTimeout(300);
  const seq=[];
  for(let i=0;i<8;i++){
    await p.keyboard.press('Tab');
    const a=await p.evaluate(()=>{const el=document.activeElement;return el===document.body?'BODY':(el.id||el.className?.toString?.()||el.tagName);});
    seq.push(a);
  }
  const attrs=await p.evaluate(()=>{const d=document.getElementById('modal');return {open:d.open,role:d.getAttribute('role'),ariaModal:d.getAttribute('aria-modal'),labelledby:d.getAttribute('aria-labelledby')};});
  console.log('FOCUS',trigger,JSON.stringify(seq),'dialog',JSON.stringify(attrs));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
}
await p.goto(BASE+'/?page=999&q=test');
await p.waitForTimeout(800);
console.log('PAGE999', JSON.stringify(await p.evaluate(()=>({
  url:location.href,
  rows:document.querySelectorAll('#ranking-body tr').length,
  status:document.querySelector('#results-status')?.textContent,
  pageLabel:document.querySelector('#page-label')?.textContent
}))));
await p.goto(BASE+'/?page=2');
await p.waitForTimeout(600);
console.log('PAGE2', JSON.stringify(await p.evaluate(()=>({rows:document.querySelectorAll('#ranking-body tr').length,pageLabel:document.querySelector('#page-label')?.textContent}))));
await p.goto(BASE+'/');
await p.waitForTimeout(600);
console.log('TABS', JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('[role=tab], .tab, .subtab, label')].map(e=>e.textContent.trim().slice(0,60)).filter(t=>/allowance/i.test(t)).slice(0,10))));
console.log('SUMMARY', JSON.stringify(await p.evaluate(()=>{const s=document.getElementById('mobile-summary');const r=s.getBoundingClientRect();const cs=getComputedStyle(s);return{display:cs.display,vis:cs.visibility,h:r.height,w:r.width,top:r.top,left:r.left};})));
console.log('pageerrors',JSON.stringify(errs));
await b.close();
