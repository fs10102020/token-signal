// Uses an existing Playwright installation; no app dependency is added.
// PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/check-browser.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://localhost:3000';
const out=process.env.QA_OUTPUT||'/tmp/token-signal-qa';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
const errors=[],checks=[];
const ok=(name)=>{checks.push(name);console.log('PASS',name)};
try{
const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
await p.goto(base);await p.waitForSelector('.bar-row');
assert.equal(await p.locator('h1').count(),1);assert.equal(await p.locator('.bar-row').count(),5);
assert.equal(await p.locator('#benchmark').inputValue(),'aa-intelligence-4.3');
assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');ok('Initial v4.3, five allowance entries, device theme');
const dims=await p.locator('.toolbar .button').evaluateAll(els=>els.map(e=>[e.getBoundingClientRect().width,e.getBoundingClientRect().height]));
assert.deepEqual(dims[0],dims[1]);assert.deepEqual(dims[1],dims[2]);assert.equal(dims[0][1],44);ok('Equal 44px toolbar buttons');
await p.screenshot({path:out+'/desktop-dark.png',fullPage:true});
await p.locator('#bars-more').click();assert.equal(await p.locator('.bar-row').count(),10);
await p.locator('#bars-more').click();assert.equal(await p.locator('.bar-row').count(),15);
await p.locator('#bars-less').click();assert.equal(await p.locator('.bar-row').count(),10);
await p.locator('#bars-collapse').click();assert.equal(await p.locator('.bar-row').count(),5);assert.equal(await p.evaluate(()=>document.activeElement.id),'bars-more');
while(await p.locator('#bars-more').isVisible())await p.locator('#bars-more').click();
const total=Number(await p.locator('#result-count').textContent());assert.equal(await p.locator('.bar-row').count(),total);
assert.equal(await p.evaluate(()=>document.activeElement.id),'bars-less');
await p.locator('#bars-less').click();assert.equal(await p.locator('.bar-row').count(),Math.ceil(total/5)*5-5);
await p.locator('[data-bars=allowance]').click();assert.equal(await p.locator('.bar-row').count(),5);ok('Five-step expansion to total, fewer, collapse, focus and metric reset');
await p.locator('[data-preset=budget20]').click();assert.equal(await p.locator('#price-max').inputValue(),'20');
assert.ok(Number(await p.locator('#result-count').textContent())>0);
await p.locator('[data-preset=premium]').click();assert.equal(await p.locator('#price-min').inputValue(),'100');assert.equal(await p.locator('#price-max').inputValue(),'');
await p.locator('[data-preset=intro]').click();assert.equal(await p.locator('#result-count').textContent(),'0');assert.match(await p.locator('#empty-text').textContent(),/No verified introductory/);
await p.locator('[data-preset=all]').click();ok('Inclusive budget/premium presets and useful introductory empty state');
await p.locator('#chart-colors').selectOption('company');await p.locator('#color-key summary').click();
const colors=await p.locator('.key-item i').evaluateAll(els=>els.map(e=>e.style.background));assert.equal(new Set(colors).size,colors.length);
await p.locator('.key-item').first().focus();assert.ok(await p.locator('.point-dimmed').count()>0);
await p.locator('.key-item').first().press('Enter');assert.equal(await p.locator('.key-item').first().getAttribute('aria-pressed'),'true');
await p.locator('#chart-labels').focus();assert.ok(await p.locator('.point-dimmed').count()>0);ok('Distinct color key, keyboard and persistent highlight');
const overlap=p.locator('.point').filter({has:p.locator('title')});
const pt=p.locator('.point[data-overlap]:not([data-overlap="1"])').first();await pt.focus();await pt.press('Enter');
assert.match(await p.locator('#modal-content h2').textContent(),/overlapping/);assert.ok(await p.locator('.overlap-list button').count()>1);
await p.locator('.overlap-list button').first().click();assert.ok(await p.locator('.detail-grid').isVisible());await p.keyboard.press('Escape');ok('Keyboard overlap list and detail selection');
await p.locator('#search').fill('contributor');await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();await p.locator('#open-compare').click();assert.match(await p.locator('.compare-table').textContent(),/Data sharing required/);await p.keyboard.press('Escape');await p.locator('#clear-compare').click();ok('Comparison retains data-sharing conditions');
await p.locator('#search').fill('');await p.locator('#scenario').selectOption('peak');assert.match(p.url(),/scenario=peak/);
await p.locator('#scenario').selectOption('all');assert.match(p.url(),/scenario=all/);
await p.goto(base+'?benchmark=current&scenario=all');await p.waitForSelector('.bar-row');assert.equal(await p.locator('#benchmark').inputValue(),'aa-intelligence-4.2');ok('Legacy URL version and scenario URL compatibility');
await p.locator('#theme-mode').selectOption('light');
for(const accent of ['blue','lime','teal','violet','amber']){
 await p.locator('#theme-accent').selectOption(accent);
 assert.equal(await p.locator('html').getAttribute('data-accent'),accent);
 const contrast=await p.evaluate(()=>{
  const root=getComputedStyle(document.documentElement);const rgb=x=>(x.length===4?'#'+[...x.slice(1)].map(c=>c+c).join(''):x).match(/[\da-f]{2}/gi).map(x=>parseInt(x,16)/255);const lum=c=>rgb(c).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);const pair=(a,b)=>{const x=lum(root.getPropertyValue(a).trim()),y=lum(root.getPropertyValue(b).trim());return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  return Math.min(pair('--text','--panel'),pair('--muted','--panel'),pair('--accent','--panel'),pair('--ok','--panel'),pair('--warn','--panel'),pair('--bad','--panel'));
 });assert.ok(contrast>=4.5,`${accent}: contrast ${contrast}`);
}
await p.locator('#theme-accent').selectOption('blue');await p.reload();await p.waitForSelector('.bar-row');assert.equal(await p.locator('html').getAttribute('data-theme'),'light');assert.ok(!/theme|accent/.test(new URL(p.url()).search));ok('Five light palettes meet 4.5:1 text contrast; appearance persists outside URL');
for(const width of [320,390,768,1440]){
 await p.setViewportSize({width,height:900});await p.waitForTimeout(250);
 assert.ok(await p.locator('#theme-mode').isVisible());
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false,'overflow at '+width);
 const dims=await p.locator('.toolbar .button').evaluateAll(els=>els.map(e=>[e.getBoundingClientRect().width,e.getBoundingClientRect().height]));assert.ok(Math.max(...dims.map(x=>x[0]))-Math.min(...dims.map(x=>x[0]))<1);assert.ok(dims.every(x=>x[1]>=44));
 await p.screenshot({path:out+`/light-${width}.png`,fullPage:true});
 if(width<760){
  await p.locator('#mobile-filter').click();assert.ok(await p.locator('#filters').isVisible());await p.locator('#mobile-filter').click();assert.ok(!await p.locator('#filters').isVisible());
 }
}ok('320/390/tablet/desktop: no page overflow, visible appearance, equal controls, filter disclosure');
await p.setViewportSize({width:720,height:500});await p.evaluate(()=>document.documentElement.style.fontSize='200%');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:out+'/zoom-text.png',fullPage:true});await p.evaluate(()=>document.documentElement.style.fontSize='');ok('200% text setting and zoom-equivalent narrow viewport');
await p.setViewportSize({width:1440,height:1000});await p.goto(base);await p.waitForSelector('.bar-row');
await p.locator('#bars-more').click();const snapshot=await p.locator('#ranking-body').textContent(),url=p.url();
await p.route('https://api.github.com/**',route=>route.abort());await p.locator('#refresh').click();await p.waitForFunction(()=>!document.querySelector('#refresh').disabled);assert.equal(await p.locator('#ranking-body').textContent(),snapshot);assert.equal(p.url(),url);assert.equal(await p.locator('.bar-row').count(),10);assert.match(await p.locator('#toast').textContent(),/Could not refresh/);await p.unroute('https://api.github.com/**');ok('Network refresh failure preserves data, URL and allowance depth');
await p.route('https://api.github.com/**',route=>route.fulfill({json:{sha:'a'.repeat(40)}}));
await p.route('https://raw.githubusercontent.com/**',route=>route.fulfill({json:{generatedAt:'2026-09-08',points:[]}}));await p.locator('#refresh').click();await p.waitForFunction(()=>!document.querySelector('#refresh').disabled);assert.equal(await p.locator('#ranking-body').textContent(),snapshot);ok('Malformed refresh is rejected without replacing loaded data');
await p.unroute('https://api.github.com/**');await p.unroute('https://raw.githubusercontent.com/**');
if(process.env.LIVE_REFRESH==='1'){
 await p.locator('#refresh').click();await p.waitForFunction(()=>!document.querySelector('#refresh').disabled,{},{timeout:40000});assert.match(await p.locator('#toast').textContent(),/Pricing checked/);ok('Live upstream refresh succeeds');
}
await p.locator('[data-open-method]').first().click();assert.ok(await p.locator('.method-grid').isVisible());await p.keyboard.press('Escape');
await p.locator('[data-open-coverage]').click();assert.match(await p.locator('#modal-content h2').textContent(),/47 \/ 51/);await p.keyboard.press('Escape');
await p.locator('[data-open-pricing]').click();assert.match(await p.locator('#modal-content').textContent(),/97.5%/);await p.keyboard.press('Escape');ok('Methodology, coverage and eligibility dialogs');
await p.locator('#search').fill('kimi');await p.waitForTimeout(200);assert.equal(await p.locator('.provider-mark img').count(),await p.locator('.model-cell').count());assert.ok(await p.locator('.provider-mark img').evaluateAll(imgs=>imgs.every(i=>i.complete&&i.naturalWidth>0)));ok('Kimi images load locally');
assert.deepEqual(errors,[]);ok('No browser errors or failed local assets');
if(process.env.STANDALONE_PATH){
 const file=await context.newPage();file.on('pageerror',e=>errors.push(e.message));await file.goto('file://'+process.env.STANDALONE_PATH);await file.waitForSelector('.bar-row');assert.equal(await file.locator('.bar-row').count(),5);await file.locator('[data-preset=budget20]').click();assert.ok(Number(await file.locator('#result-count').textContent())>0);await file.locator('#theme-mode').selectOption('dark');await file.locator('[data-open-coverage]').click();assert.match(await file.locator('#modal-content h2').textContent(),/47 \/ 51/);assert.deepEqual(errors,[]);ok('Standalone file opens with embedded snapshots, controls, appearance and coverage');
}
fs.writeFileSync(out+'/results.json',JSON.stringify({base,checks,errors},null,2));
}finally{await browser.close()}
