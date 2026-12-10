// Uses an existing Playwright installation; no app dependency is added.
// PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node scripts/check-browser.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,scoreOf,defaults} from '../model.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const {expect}=await import(process.env.PLAYWRIGHT_MODULE?new URL('test.mjs',pathToFileURL(process.env.PLAYWRIGHT_MODULE)).href:'playwright/test');
const base=process.env.TEST_URL||'http://localhost:3000';
// A remote host is a network hop plus a 3.4MB payload, and this box runs the
// suites under load: the localhost-tuned 20-30s waits are the reason the
// candidate suites failed intermittently while passing standalone.
const remoteHost=!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
const SLOW=remoteHost?90000:30000;

const out=process.env.QA_OUTPUT||'/tmp/token-signal-qa';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const errors=[],checks=[];
const ok=(name)=>{checks.push(name);console.log('PASS',name)};
// The rail hides four secondary filters behind one More disclosure; open it
// before driving them, exactly as a reader would.
const openMore=async p=>{const more=p.locator('#filter-more');if(!(await more.evaluate(el=>el.open))){await more.locator('> summary').click();await p.waitForTimeout(60);}};


// The app groups points that sit within a few pixels of each other and shows a
// chooser for the group, so focus a point with no neighbour inside the cluster
// radius (falling back to the most isolated one) before naming the benchmark.
const focusIsolatedPoint=async p=>{
  const id=await p.evaluate(()=>{
    const pts=[...document.querySelectorAll('#scatter .point')];
    const centres=pts.map(el=>{const r=el.getBoundingClientRect();return{el,cx:r.x+r.width/2,cy:r.y+r.height/2};});
    let best=null,bestGap=-1;
    for(const a of centres){
      const gap=Math.min(...centres.filter(b=>b!==a).map(b=>Math.hypot(b.cx-a.cx,b.cy-a.cy)),Infinity);
      if(gap>16&&Number(a.el.dataset.overlap||1)<=1)return a.el.dataset.point;
      if(gap>bestGap){bestGap=gap;best=a.el.dataset.point;}
    }
    return best;
  });
  assert.ok(id,'a chart point must exist to focus');
  await p.locator(`.point[data-point="${id}"]`).focus();
  return id;
};
try{
const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
const initialRequests=[];
p.on('request',r=>initialRequests.push(r.url()));
await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});await p.waitForTimeout(400);
// Catalogue downloads are deferred: the first view must not fetch them.
assert.equal(initialRequests.some(url=>/(aa-catalogue|vals-catalogue)/.test(url)),false,JSON.stringify(initialRequests.filter(u=>/(aa-catalogue|vals-catalogue)/.test(u))));
assert.ok(initialRequests.some(url=>/data\/points\.json/.test(url))&&initialRequests.some(url=>/data\/meta\.json/.test(url)),'initial data is fetched');
ok('Initial load defers benchmark catalogue downloads');
assert.equal(await p.locator('h1').count(),1);assert.equal(await p.locator('.bar-row').count(),5);
assert.equal(await p.locator('#benchmark').inputValue(),'aa-intelligence-5.0.2');
assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');ok('Initial v5.0.2, five allowance entries, device theme');
assert.equal((await p.locator('#stats .stat').nth(1).textContent()).includes('$0.00000'),false,'unmetered offer is shown as lowest finite token cost');
assert.doesNotMatch(await p.locator('#ranking-body tr').first().locator('.effective-money').textContent(),/Unmetered|≈\$0/);
await p.locator('#search').fill('SWE-2');
// SWE-2 is a standing unmetered offer on Devin Pro (promo_until: null), so it stays
// active as ≈$0 at the bottom of the finite ranking without a dated promo expiry note.
assert.match(await p.locator('#page-label').textContent(),/1–1 of 1 option/);
assert.match(await p.locator('#ranking-body tr').first().locator('.effective-money').textContent(),/≈\$0/);
assert.equal(await p.locator('#ranking-body .promo-note').count(),0);
await p.locator('#search').fill('');
ok('Standing unmetered offer displays as ≈$0 without displacing lowest finite cost');
// Model names keep the original value-grade colors; the effective cost stays plain text.
{
  const row=p.locator('#ranking-body tr').first();
  const nameClass=await row.locator('.model-name').evaluate(el=>el.className);
  assert.match(nameClass,/value-(great|okay|poor)/,nameClass);
  assert.equal(await row.locator('.effective-money').evaluate(el=>el.className),'money effective-money');
  assert.match(await row.locator('.sr-only').first().textContent(),/value in this selection/);
  const grade=await p.evaluate(()=>{
    const name=document.querySelector('.model-name');
    const cls=[...name.classList].find(c=>c.startsWith('value-'))||'value-okay';
    const token=cls==='value-great'?'--ok':cls==='value-poor'?'--bad':'--warn';
    const probe=document.createElement('i');probe.style.color=`var(${token})`;document.body.append(probe);
    const expected=getComputedStyle(probe).color;probe.remove();
    const accent=document.createElement('i');accent.style.color='var(--accent)';document.body.append(accent);
    const accentColor=getComputedStyle(accent).color;accent.remove();
    return{cls,expected,accentColor,actual:getComputedStyle(name).color};
  });
  assert.equal(grade.actual,grade.expected,`model name does not use ${grade.cls}: ${JSON.stringify(grade)}`);
  assert.notEqual(grade.actual,grade.accentColor,`model name must not use the accent: ${JSON.stringify(grade)}`);
  ok('Model names keep the value-grade colors; the effective cost stays plain');
}
// The bar's inner row carries the page gutter (4%), matching main's inset, so
// alignments are measured against that row's content box.
const toolbar=await p.locator('.app-bar .section-heading').evaluate(el=>{
  const buttons=[...el.querySelectorAll('.toolbar .button')].map(b=>{
    const cs=getComputedStyle(b),r=b.getBoundingClientRect(),span=b.querySelector('span').getBoundingClientRect(),icon=b.querySelector('.icon').getBoundingClientRect();
    const content=span.width+icon.width+parseFloat(cs.gap)+parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight)+parseFloat(cs.borderLeftWidth)+parseFloat(cs.borderRightWidth);
    return {text:b.textContent.trim(),width:r.width,height:r.height,content,padding:cs.padding,radius:cs.borderRadius};
  });
  const cs=getComputedStyle(el),box=el.getBoundingClientRect();
  const contentRight=box.right-parseFloat(cs.paddingRight)-parseFloat(cs.borderRightWidth);
  return {buttons,rightInset:contentRight-el.querySelector('.toolbar').getBoundingClientRect().right};
});
assert.equal(toolbar.buttons.length,5,JSON.stringify(toolbar));
assert.ok(toolbar.buttons.every(b=>b.height===40),`toolbar chips keep the 40px desktop floor: ${JSON.stringify(toolbar)}`);
assert.ok(toolbar.buttons.every(b=>Math.abs(b.width-b.content)<=3),`toolbar chips are intrinsically sized: ${JSON.stringify(toolbar)}`);
assert.ok(new Set(toolbar.buttons.map(b=>Math.round(b.width))).size>1,`toolbar chips no longer share stretched 1fr tracks: ${JSON.stringify(toolbar)}`);
assert.ok(toolbar.buttons.every(b=>b.padding==='2px 8px'&&b.radius==='2px'),JSON.stringify(toolbar));
assert.ok(toolbar.rightInset<=17,JSON.stringify(toolbar));
ok('Toolbar chips are intrinsic, chip-scale and keep the 40px desktop floor');
// Footer groups form centered rows; navigation and appearance stay reachable.
for(const width of [320,390,760,820,950,1100,1250,1440,1920]){
  await p.setViewportSize({width,height:1000});
  const m=await p.evaluate(()=>{
    const footer=document.querySelector('.site-footer').getBoundingClientRect();
    const groups=[...document.querySelectorAll('.site-footer>.brand,.site-nav,.site-footer>.appearance,.footer-stamp')].map(e=>e.getBoundingClientRect());
    return{mid:(Math.min(...groups.map(r=>r.left))+Math.max(...groups.map(r=>r.right)))/2,footerMid:(footer.left+footer.right)/2,visible:groups.every(r=>r.width>0)};
  });
  assert.ok(m.visible&&Math.abs(m.mid-m.footerMid)<=2,`footer content centered at ${width}px`);
  assert.ok(await p.locator('.site-footer [data-open-method]').first().isVisible());
}
await p.setViewportSize({width:1440,height:1000});
await p.goto(base+'#landscape');await p.waitForSelector('.bar-row');
await expect(p.locator('#landscape')).toBeVisible();
await expect(p.locator('.site-nav a[href^="#"]')).toHaveCount(0);
await p.goto(base+'#explorer');await expect(p.locator('#explorer')).toBeVisible();
await p.goBack();assert.match(p.url(),/#landscape$/);
await p.locator('#usage').fill('40');assert.match(p.url(),/#landscape$/);
await p.locator('.site-nav [data-open-method]').click();await p.keyboard.press('Escape');
assert.match(p.url(),/#landscape$/);
ok('Compact footer, preserved section anchors and hash state across widths');
for(const selector of ['.app-bar .app-brand','.scatter-panel .panel-header h2','.efficiency-panel .panel-header h2']){
  const m=await p.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect(),header=el.closest('.panel-header,.section-heading'),b=header.getBoundingClientRect(),cs=getComputedStyle(header);return{inset:r.left-(b.left+parseFloat(cs.paddingLeft)+parseFloat(cs.borderLeftWidth))}});
  assert.ok(m.inset>=0&&m.inset<=17,`${selector} is not left-aligned: ${JSON.stringify(m)}`);
}
ok('Section and panel titles follow the compact left-aligned header pattern');
for(const width of [761,950,1440]){
  await p.setViewportSize({width,height:1000});
  const m=await p.locator('.ranking-heading').evaluate(el=>{
   const box=x=>x.getBoundingClientRect(),heading=box(el.querySelector('h2')),legend=box(el.querySelector('.value-legend')),sort=box(el.querySelector('#sort')),menu=box(el.querySelector('#view-menu>summary')),panel=box(el);
   return {sameRow:Math.abs(heading.top-sort.top)<12&&Math.abs(sort.top-menu.top)<12,legendBeforeSort:legend.right<=sort.left+1,legendAfterTitle:legend.left>heading.right,menuAfterSort:menu.left>=sort.right-1&&menu.left-sort.right<=12,sortInset:panel.right-menu.right,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.ok(m.sameRow,`Ranking header wraps at ${width}px`);
  assert.ok(m.legendBeforeSort&&m.legendAfterTitle,`Ranking legend is not in the right group at ${width}px: ${JSON.stringify(m)}`);
  assert.ok(m.menuAfterSort,`Ranking view trigger is not next to the sort at ${width}px: ${JSON.stringify(m)}`);
  assert.ok(m.sortInset<=22,`Ranking controls are not right-aligned at ${width}px: ${JSON.stringify(m)}`);
  assert.equal(m.overflow,false,`Horizontal overflow at ${width}px`);
}
// Phone widths: the title, sort and view trigger share the title line (sort stacks at <=360px), the legend takes its own flush row.
await p.setViewportSize({width:390,height:844});
const phone=await p.locator('.ranking-heading').evaluate(el=>{
  const box=x=>x.getBoundingClientRect(),heading=box(el.querySelector('h2')),legend=box(el.querySelector('.value-legend')),sort=box(el.querySelector('#sort')),menu=box(el.querySelector('#view-menu>summary')),panel=box(el);
  const cross=r=>(r.top+r.bottom)/2;
  return {sortOnTitle:sort.left>=heading.right-1&&Math.abs(cross(sort)-cross(heading))<=6,menuAfterSort:menu.left>=sort.right-1&&menu.left-sort.right<=12&&Math.abs(cross(menu)-cross(sort))<=6,legendOwnRow:legend.top>=heading.bottom-2,legendInset:panel.right-legend.right,overflow:document.documentElement.scrollWidth>innerWidth};
});
assert.ok(phone.sortOnTitle,`Ranking sort is not on the title line at 390px: ${JSON.stringify(phone)}`);
assert.ok(phone.menuAfterSort,`Ranking view trigger is not next to the sort at 390px: ${JSON.stringify(phone)}`);
assert.ok(phone.legendOwnRow,`Ranking legend is not on its own row at 390px: ${JSON.stringify(phone)}`);
assert.ok(phone.legendInset<=22,`Ranking legend is not right-aligned at 390px: ${JSON.stringify(phone)}`);
assert.equal(phone.overflow,false,'Horizontal overflow at 390px');
await p.setViewportSize({width:1440,height:1000});
ok('Ranking title, sort and view trigger share the title line, legend on its own row on phones');
// Filter checkboxes: explicit columns, real gap, 44px rows and single-toggle labels.
await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
const boxes=await p.locator('.checks .check-label').evaluateAll(els=>els.map(l=>{
  const input=l.querySelector('input').getBoundingClientRect();
  const span=l.querySelector('span').getBoundingClientRect();
  const row=l.getBoundingClientRect(),cs=getComputedStyle(l);
  return{display:cs.display,columns:cs.gridTemplateColumns,gap:cs.columnGap,actual:+(span.left-(input.left+input.width)).toFixed(1),height:row.height,spanLeft:Math.round(span.left)};
}));
assert.ok(boxes.every(b=>b.display==='grid'&&/^18px/.test(b.columns)),JSON.stringify(boxes));
assert.ok(boxes.every(b=>Math.abs(b.actual-12)<1),'not a 12px gap: '+JSON.stringify(boxes));
assert.ok(boxes.every(b=>b.height>=40),'row under 40px: '+JSON.stringify(boxes));
assert.equal(new Set(boxes.map(b=>b.spanLeft)).size,1,'wrapped text leaves its column');
const unscoredBefore=await p.locator('#unscored').isChecked();
await p.locator('.checks .check-label',{hasText:'Include unscored models'}).click();
assert.equal(await p.locator('#unscored').isChecked(),!unscoredBefore,'label text did not toggle exactly once');
await p.locator('.checks .check-label',{hasText:'Include unscored models'}).click();
ok('Filter checkboxes: grid rows, actual 12px gap, 40px desktop targets, aligned wrapped text, single toggle');
// Every filter field keeps a visible label; the four groups carry their own
// legend, so a reader can name the group and the field separately.
{
  const names=await p.evaluate(()=>{
    const label=sel=>{const el=document.querySelector(sel);return el.labels[0]?el.labels[0].textContent.trim():null;};
    const priceField=document.querySelector('#price-min').closest('.field');
    return{
      role:priceField.getAttribute('role'),aria:priceField.getAttribute('aria-label'),
      priceMin:label('#price-min'),priceMax:label('#price-max'),provider:document.querySelector('#provider-options')?.getAttribute('aria-label'),confidence:label('#confidence'),
      providerLabel:document.querySelector('.provider-field .field-label')?.textContent.trim()||null,
      groups:[...document.querySelectorAll('#filter-form .filter-group')].map(g=>({key:g.dataset.filterGroup,legend:(g.querySelector('legend')?.textContent||'').trim()})),
      // A legend names the fieldset; the Clear action sits outside it so the
      // accessible name is the group name and not "Budget Clear".
      legendHasButton:[...document.querySelectorAll('#filter-form legend')].some(l=>l.querySelector('button')),
    };
  });
  assert.equal(names.role,'group',JSON.stringify(names));
  assert.equal(names.aria,'Monthly subscription, USD',JSON.stringify(names));
  assert.equal(names.priceMin,'Min USD/mo',JSON.stringify(names));assert.equal(names.priceMax,'Max USD/mo',JSON.stringify(names));
  assert.equal(names.provider,'Subscription providers',JSON.stringify(names));assert.equal(names.confidence,'Allowance confidence',JSON.stringify(names));
  assert.equal(names.providerLabel,'Subscription providers',JSON.stringify(names));
  assert.deepEqual(names.groups.map(g=>g.key),['budget','models','scores','more'],JSON.stringify(names));
  assert.deepEqual(names.groups.map(g=>g.legend),['Budget','Models','Scores','More'],JSON.stringify(names));
  assert.equal(names.legendHasButton,false,'a group legend must not contain its Clear button');
  ok('Four named groups; every field keeps a visible label and an accessible name');
}
{
  // Fields group like with like: Budget first, then Models, Scores, and the
  // More disclosure; the allowance slider is no longer a filter at all.
  const order=await p.evaluate(()=>{
    const groupOf=sel=>document.querySelector(sel)?.closest('.filter-group')?.dataset.filterGroup||null;
    const fields=[...document.querySelectorAll('#filter-form .filter-group')];
    const idx=key=>fields.findIndex(g=>g.dataset.filterGroup===key);
    return{search:groupOf('#search'),benchmark:groupOf('#benchmark'),price:groupOf('#price-min'),provider:groupOf('#provider-picker'),confidence:groupOf('#confidence'),scenario:groupOf('#scenario'),
      order:fields.map(g=>g.dataset.filterGroup),priceBeforeSearch:idx('budget')<idx('models'),
      usageInRail:!!document.querySelector('#filters #usage'),usageInForm:!!document.querySelector('#filter-form #usage')};
  });
  assert.deepEqual(order.order,['budget','models','scores','more'],JSON.stringify(order));
  assert.equal(order.search,'models',JSON.stringify(order));
  assert.equal(order.price,'budget',JSON.stringify(order));
  assert.equal(order.provider,'models',JSON.stringify(order));
  assert.equal(order.benchmark,'scores',JSON.stringify(order));
  assert.equal(order.confidence,'more',JSON.stringify(order));
  assert.equal(order.scenario,'more',JSON.stringify(order));
  assert.equal(order.priceBeforeSearch,true,JSON.stringify(order));
  assert.equal(order.usageInRail,false,'the allowance slider left the rail');
  assert.equal(order.usageInForm,false,'the allowance slider is not a filter-form control');
  ok('Groups read Budget, Models, Scores, More; the allowance slider is not a rail filter');
}
await p.screenshot({path:out+'/desktop-dark.png',fullPage:true});
await p.locator('#bars-more').click();assert.equal(await p.locator('.bar-row').count(),10);
await p.locator('#bars-more').click();assert.equal(await p.locator('.bar-row').count(),15);
await p.locator('#bars-less').click();assert.equal(await p.locator('.bar-row').count(),10);
await p.locator('#bars-collapse').click();assert.equal(await p.locator('.bar-row').count(),5);assert.equal(await p.evaluate(()=>document.activeElement.id),'bars-more');
while(await p.locator('#bars-more').isVisible())await p.locator('#bars-more').click();
// SWE-2 is a standing unmetered offer on the default view, so one unmetered row is omitted
// from the finite allowance bar chart and the note reports that omission.
const total=Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]);const finiteTotal=total-1;
assert.equal(await p.locator('.bar-row').count(),finiteTotal);
assert.match(await p.locator('#bar-note').textContent(),/unmetered offers omitted/i);
assert.equal(await p.evaluate(()=>document.activeElement.id),'bars-less');
await p.locator('#bars-less').click();assert.equal(await p.locator('.bar-row').count(),Math.ceil(finiteTotal/5)*5-5);
await p.locator('[data-bars=allowance]').click();assert.equal(await p.locator('.bar-row').count(),5);ok('Five-step expansion to total, fewer, collapse, focus and metric reset');
// The header chips are gone: the same filter sets now live in the Views dialog
// as built-in views, so every one of these paths is driven from there.
const applyBuiltin=async(name)=>{
  await p.locator('#views').click();
  await expect(p.locator('#modal')).toBeVisible();
  await p.locator(`[data-apply-builtin="${name}"]`).click();
  await expect(p.locator('#modal')).toBeHidden();
};
await applyBuiltin('budget20');assert.equal(await p.locator('#price-max').inputValue(),'20');
assert.ok(Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1])>0);
await applyBuiltin('premium');assert.equal(await p.locator('#price-min').inputValue(),'100');assert.equal(await p.locator('#price-max').inputValue(),'');
await applyBuiltin('all');
await openMore(p);await p.locator('#intro').check();await expect(p.locator('#page-label')).toContainText('0 matching options');assert.match(await p.locator('#empty-text').textContent(),/No verified introductory/);
await p.locator('#intro').uncheck();ok('Inclusive budget/premium built-in views and the sidebar introductory empty state');
// The Current-offers view must report inactive whenever a filter it would reset is off-default.
const builtinPressed=async(name)=>{await p.locator('#views').click();await expect(p.locator('#modal')).toBeVisible();return p.locator(`[data-apply-builtin="${name}"]`).getAttribute('aria-pressed');};
await openMore(p);await p.locator('#special').check();assert.equal(await builtinPressed('all'),'false');
await p.keyboard.press('Escape');
await p.locator('#special').uncheck();assert.equal(await builtinPressed('all'),'true');
await p.keyboard.press('Escape');
await p.locator('#sort').selectOption('monthly');assert.equal(await builtinPressed('all'),'false');
await p.keyboard.press('Escape');
await p.locator('#sort').selectOption('value');ok('Current-offers view tracks every control it would reset');
{
  // Configuration is one of the filters the view resets: with
  // ?configuration=all the All view is not the default view and must not
  // claim to be pressed.
  await p.goto(base+'?v=1&configuration=all');await p.waitForSelector('.bar-row');
  await p.waitForFunction(()=>!/Loading/.test(document.querySelector('#page-label')?.textContent||''));
  assert.equal(await p.locator('#configuration').inputValue(),'all','the all-configurations view is active');
  assert.equal(await builtinPressed('all'),'false','Current offers is not pressed under configuration=all');
  await p.keyboard.press('Escape');
  await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
  await p.waitForFunction(()=>!/Loading/.test(document.querySelector('#page-label')?.textContent||''));
  assert.equal(await builtinPressed('all'),'true','Current offers is pressed on the default view');
  await p.keyboard.press('Escape');
  ok('Current offers never reports pressed outside its own configuration');
}
{
  // Arena boards have no high-score threshold; the view must not mint an
  // invalid "null" score floor, and threshold boards must keep applying it.
  await p.goto(base+'?benchmark=board-code-arena');await p.waitForSelector('.bar-row');
  const before=Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]);
  await applyBuiltin('intelligence');
  assert.equal(/scoreMin=/.test(new URL(p.url()).search),false,`URL must not carry a null score floor: ${p.url()}`);
  await expect(p.locator('#filter-validation')).toBeEmpty();
  const label=await p.locator('#page-label').textContent();
  assert.ok(/of \d+ options/.test(label),`ranking still lists options (${label})`);
  assert.equal(Number(label.match(/of (\d+) options/)[1]),before,'ranking unchanged on arena boards');
  assert.equal(await builtinPressed('intelligence'),'false','view stays inactive without a threshold');
  await p.keyboard.press('Escape');
  await p.goto(base+'?benchmark=aa-intelligence-4.3.2');await p.waitForSelector('.bar-row');
  await applyBuiltin('intelligence');
  assert.equal(await p.locator('#score-min').inputValue(),'45','threshold boards still fill the score floor');
  assert.equal(await builtinPressed('intelligence'),'true','view active with a threshold');
  await p.keyboard.press('Escape');
  await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
  ok('High-score view skips boards without a threshold and keeps working on reviewed benchmarks');
}
await p.locator('#price-min').fill('100');await p.locator('#price-max').fill('5');
await expect(p.locator('#page-label')).toContainText('0 matching options');
assert.match(await p.locator('#empty-text').textContent(),/minimum must not exceed maximum/);
await p.locator('#price-min').fill('');await p.locator('#price-max').fill('');
assert.ok(Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1])>0);ok('Invalid ranges explain the empty result and recover');
await p.locator('#chart-colors').selectOption('company');await p.locator('#color-key summary').click();
const colors=await p.locator('.key-item i').evaluateAll(els=>els.map(e=>e.style.background));assert.equal(new Set(colors).size,colors.length);
await p.locator(".key-item").first().focus();assert.ok(await p.locator(".point-dimmed").count()>0);
await p.locator('.key-item').first().press('Enter');assert.equal(await p.locator('.key-item').first().getAttribute('aria-pressed'),'true');
await p.locator('#chart-labels').focus();
assert.equal(await p.locator('.key-item').first().getAttribute('aria-pressed'),'true','the pressed entry survives focus leaving the key');
assert.equal(await p.locator('#active-filters [data-clear-legend]').count(),1,'the legend filter persists until cleared');
assert.equal(await p.locator('#ranking-body tr').first().locator('.model-sub').count(),1);
const pressed=await p.locator('.key-item').first().evaluate(el=>el.dataset.keyPlan?{attr:'plan',value:el.dataset.keyPlan}:{attr:'company',value:el.dataset.keyCompany});
if(pressed.attr==='plan'){
  assert.ok((await p.locator('#ranking-body tr').first().locator('.model-link').getAttribute('data-detail')).startsWith(pressed.value),'rows stay scoped to the pressed plan');
}else{
  const plotted=await p.locator('#scatter .point').evaluateAll(els=>els.map(el=>el.dataset.company));
  assert.ok(plotted.length>0&&plotted.every(v=>v===pressed.value),'the chart stays scoped to the pressed company');
}
await p.locator('#active-filters [data-clear-legend]').evaluate(el=>el.click());
assert.equal(await p.locator('#active-filters [data-clear-legend]').count(),0);
ok('Distinct color key, keyboard isolation and a persistent click filter');
const overlap=p.locator('.point').filter({has:p.locator('title')});
const pt=p.locator('.point[data-overlap]:not([data-overlap="1"])').first();await pt.focus();await pt.press('Enter');
assert.match(await p.locator('#modal-content h2').textContent(),/overlapping/);assert.ok(await p.locator('.overlap-list button').count()>1);
await p.locator('.overlap-list button').first().click();assert.ok(await p.locator('.detail-grid').isVisible());await p.keyboard.press('Escape');ok('Keyboard overlap list and detail selection');
await p.locator('#search').fill('contributor');await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();await p.locator('#open-compare').click();assert.match(await p.locator('.compare-table').textContent(),/Data sharing required/);await p.keyboard.press('Escape');await p.locator('#clear-compare').click();ok('Comparison retains data-sharing conditions');
{
  // Comparison zero/one states plus CSV export; glossary terms open definitions.
  await p.locator('#search').fill('');
  assert.equal(await p.locator('#open-compare').isDisabled(),true);
  await p.locator('.compare-checkbox').first().check();
  assert.equal(await p.locator('#open-compare').isDisabled(),false);
  await p.locator('#open-compare').click();
  await expect(p.locator('#modal-content')).toContainText('One option selected');
  const [one]=await Promise.all([p.waitForEvent('download'),p.locator('#compare-export').click()]);
  const oneCsv=fs.readFileSync(await one.path(),'utf8');
  assert.equal(oneCsv.trim().split('\r\n').length,2,oneCsv);
  assert.match(oneCsv,/Monthly USD/);
  await p.keyboard.press('Escape');
  await p.locator('.compare-checkbox').nth(1).check();
  await p.locator('#open-compare').click();
  await expect(p.locator('.compare-table')).toBeVisible();
  const [two]=await Promise.all([p.waitForEvent('download'),p.locator('#compare-export').click()]);
  assert.equal(fs.readFileSync(await two.path(),'utf8').trim().split('\r\n').length,3);
  await p.keyboard.press('Escape');await p.locator('#clear-compare').click();
  // One glossary: the footer link is the only entry point left, and it carries
  // every term the round '?' badges and the old term popup used to open.
  await p.locator('footer [data-open-glossary]').click();
  await expect(p.locator('#modal-content h2')).toHaveText('Glossary');
  await expect(p.locator('#modal-content .method-box')).toHaveCount(6);
  for(const term of ['Effective cost','Intelligence or coding score','Monthly allowance','Frontier option','Allowance confidence','Workload basis'])
    await expect(p.locator('#modal-content .method-box h3',{hasText:term}).first()).toBeVisible();
  // The duplicate entries went with the duplicate surfaces: Data no longer
  // lists a Glossary row, and the glossary does not open a second glossary.
  await p.keyboard.press('Escape');
  await p.locator('[data-open-data]').click();
  assert.equal(await p.locator('#modal-content [data-open-glossary]').count(),0,'the Data panel carries no second glossary entry');
  await p.keyboard.press('Escape');
  await p.locator('footer [data-open-glossary]').click();
  assert.equal(await p.locator('#modal-content [data-open-glossary]').count(),0,'the glossary is not nested in itself');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.ranking-heading .term,.ranking-table .term').count(),0,'no round term badge survives in the ranking');
  ok('Comparison states export CSV and the glossary opens every definition');
  {
    // Eight dialog surfaces, down from twelve (plan v2 §8). Every entry point is
    // walked and the set of surfaces it lands on must be exactly these eight;
    // merging is content merging, so each former dialog still has to be
    // reachable from the page's own controls.
    const EXPECTED=['compare','data','detail','device','glossary','methodology','share','views'];
    const surfaces=new Map(),sectionJumps=[];
    const enter=async(label,open,land)=>{
      await open();
      await p.waitForFunction(()=>document.querySelector('#modal').open);
      const name=await p.locator('#modal').getAttribute('data-dialog');
      surfaces.set(name,(surfaces.get(name)||0)+1);
      assert.ok(EXPECTED.includes(name),`${label} landed on unknown surface ${name}`);
      // One element serves the eight content surfaces. The command palette is a
      // launcher, not a content surface, so it owns a second dialog — but a
      // third would be sprawl, and that is what this guard is for.
      const dialogs=await p.evaluate(()=>[...document.querySelectorAll('dialog')].map(d=>d.id));
      assert.deepEqual(dialogs.filter(id=>id!=='palette'),['modal'],'one dialog element serves every content surface: '+dialogs.join(','));
      assert.ok(dialogs.length<=2,'a third dialog is sprawl: '+dialogs.join(','));
      const dupes=await p.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return ids.filter((id,i)=>ids.indexOf(id)!==i);});
      assert.deepEqual(dupes,[],`duplicate ids inside ${name}`);
      for(const landing of [].concat(land))assert.equal(await p.locator(landing).count()>0,true,`${label} lost ${landing}`);
      await p.keyboard.press('Escape');
      await p.waitForFunction(()=>!document.querySelector('#modal').open);
    };
    // Footer: Methodology (with eligibility), Data (downloads, coverage, sources,
    // CSV) and Glossary. Device: offline data and my providers in one panel.
    await enter('methodology',()=>p.locator('footer [data-open-method]').click(),['.method-grid','#method-pricing']);
    await enter('data',()=>p.locator('footer [data-open-data]').click(),['#data-downloads','#data-coverage','#data-sources','#export']);
    await enter('glossary',()=>p.locator('footer [data-open-glossary]').click(),['.method-box[data-term]']);
    await p.locator('#footer-device>summary').click();
    await enter('device/offline',()=>p.locator('#footer-device [data-open-offline]').click(),['#offline-status','#add-provider']);
    await p.locator('#footer-device>summary').click();
    await enter('device/providers',()=>p.locator('#footer-device [data-open-providers]').click(),['#add-provider','#export-providers']);
    await enter('views',()=>p.locator('#views').click(),['#budget-form','[data-apply-builtin]','#export-views']);
    await enter('detail',()=>p.locator('#ranking-body .model-link').first().click(),['.detail-grid']);
    await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();
    await enter('compare',()=>p.locator('#open-compare').click(),['.compare-table']);
    await p.locator('#clear-compare').click();
    // Share is a fourth tool that only opens when a link or a watchlist needs
    // explaining; drive it through the clipboard-denied fallback.
    await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new Error('Denied')}});
    await enter('share',()=>p.locator('#share').click(),['#share-url']);
    assert.deepEqual([...surfaces.keys()].sort(),EXPECTED,'the eight surfaces are exactly the eight dialogs');
    // Section jumps inside a merged panel must not spawn a second surface.
    for(const [name,selector] of [['downloads','footer [data-open-data]'],['coverage','footer [data-open-data]']]){
      await p.locator(selector).click();
      await p.locator(`#modal [data-open-${name}]`).click();
      sectionJumps.push(await p.locator('#modal').getAttribute('data-dialog'));
      await p.keyboard.press('Escape');
      await p.waitForFunction(()=>!document.querySelector('#modal').open);
    }
    await p.locator('footer [data-open-method]').click();
    await p.locator('#modal [data-open-pricing]').click();
    sectionJumps.push(await p.locator('#modal').getAttribute('data-dialog'));
    await p.keyboard.press('Escape');
    assert.deepEqual(sectionJumps,['data','data','methodology'],'a section jump stays in its own panel');
    ok('Twelve dialogs are eight surfaces, every former function still reachable, no duplicate ids');
  }
{
  // Print output is a first-class light-paper surface: dark-theme tokens must
  // reset to ink on paper, @page must carry margins, and paper width must not
  // turn the ranking into phone cards. A real page.pdf() run proves the whole
  // engine path without adding a PDF library at runtime or test time.
  const viewport=p.viewportSize();
  await p.setViewportSize({width:700,height:1000});
  await p.emulateMedia({media:'print'});
  const print=await p.evaluate(()=>{
    const root=getComputedStyle(document.documentElement),body=getComputedStyle(document.body);
    const table=document.querySelector('.ranking-table'),head=table.querySelector('thead'),row=table.querySelector('tbody tr');
    const rgb=v=>(String(v).match(/[\d.]+/g)||[]).slice(0,3).map(Number);
    const lum=v=>rgb(v).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
    const pageRule=[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch{return []}}).find(r=>r.constructor.name==='CSSPageRule');
    return{bodyBg:body.backgroundColor,bodyInk:lum(body.color),panelBg:getComputedStyle(document.querySelector('.ranking-panel')).backgroundColor,
      tableDisplay:getComputedStyle(table).display,theadDisplay:getComputedStyle(head).display,rowDisplay:getComputedStyle(row).display,
      theadHeight:head.getBoundingClientRect().height,chartDisplay:getComputedStyle(document.querySelector('.chart-grid')).display,
      pageMargin:pageRule?pageRule.style.margin:'',colorScheme:root.colorScheme,adjust:root.printColorAdjust||root.webkitPrintColorAdjust,
      overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.equal(print.bodyBg,'rgb(255, 255, 255)',JSON.stringify(print));
  assert.ok(print.bodyInk<0.2,`print ink stays dark on paper: ${JSON.stringify(print)}`);
  assert.equal(print.panelBg,'rgb(255, 255, 255)',JSON.stringify(print));
  assert.equal(print.tableDisplay,'table',JSON.stringify(print));
  assert.equal(print.theadDisplay,'table-header-group',JSON.stringify(print));
  assert.equal(print.rowDisplay,'table-row',JSON.stringify(print));
  assert.ok(print.theadHeight>0,'print keeps the ranking header');
  assert.equal(print.chartDisplay,'block',JSON.stringify(print));
  assert.match(print.pageMargin,/12mm/,JSON.stringify(print));
  assert.equal(print.colorScheme,'light',JSON.stringify(print));
  assert.equal(print.adjust,'exact',JSON.stringify(print));
  assert.equal(print.overflow,false,JSON.stringify(print));
  assert.equal(await p.locator('.toolbar').first().isVisible(),false);
   assert.equal(await p.locator('.stats-shell').isVisible(),false);
  assert.equal(await p.locator('.site-footer').isVisible(),false);
  assert.equal(await p.locator('.filters').isVisible(),false);
  assert.ok(await p.locator('.ranking-table').isVisible());
  const pdfPath=out+'/print-probe.pdf';
  const pdf=await p.pdf({path:pdfPath,format:'A4',printBackground:true,preferCSSPageSize:true});
  assert.equal(pdf.subarray(0,5).toString('latin1'),'%PDF-');
  assert.ok(pdf.length>20000,`print PDF is unexpectedly small: ${pdf.length}`);
  const raw=pdf.toString('latin1');
  assert.ok((raw.match(/\/Type\s*\/Page\b/g)||[]).length>0,'print PDF contains pages');
  const box=raw.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  assert.ok(box,'print PDF records a page box');
  assert.ok(Math.abs(Number(box[1])-595.92)<2&&Math.abs(Number(box[2])-842.88)<2,`print PDF is A4: ${box[0]}`);
  await p.emulateMedia({media:'screen'});
  await p.setViewportSize(viewport);
  ok('Print resets dark tokens to ink-safe paper, keeps table semantics at paper width and produces an A4 PDF');
}
}
await p.locator('#search').fill('');await openMore(p);await p.locator('#scenario').selectOption('peak');assert.match(p.url(),/scenario=peak/);
await p.locator('#scenario').selectOption('all');assert.match(p.url(),/scenario=all/);
await p.goto(base+'?benchmark=current&scenario=all');await p.waitForSelector('.bar-row');assert.equal(await p.locator('#benchmark').inputValue(),'aa-intelligence-4.2');ok('Legacy URL version and scenario URL compatibility');
// Dark theme keeps one accent shade: text, fills, inks and boundaries follow it.
{
  const dark=await p.evaluate(()=>{
    const probe=decl=>{const e=document.createElement('i');e.style.color=decl;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;};
    return{accent:probe('var(--accent)'),fill:probe('var(--accent-fill)'),ink:probe('var(--accent-ink)'),fillInk:probe('var(--accent-fill-ink)'),boundary:probe('var(--accent-boundary)')};
  });
  assert.equal(dark.fill,dark.accent,JSON.stringify(dark));assert.equal(dark.fillInk,dark.ink,JSON.stringify(dark));
  assert.equal(dark.boundary,dark.accent,JSON.stringify(dark));
  ok('Dark theme keeps a single accent shade for fills and boundaries');
}
await p.locator('#theme-mode').selectOption('light');
await p.locator('.compare-checkbox').first().check();
for(const accent of ['blue','lime','teal','violet','amber']){
 await p.locator('#theme-accent').selectOption(accent);
 assert.equal(await p.locator('html').getAttribute('data-accent'),accent);
 const contrast=await p.evaluate(()=>{
  const root=getComputedStyle(document.documentElement);const rgb=x=>{x=x.trim();if(x.startsWith('color(srgb '))return x.match(/[\d.]+/g).slice(0,3).map(Number);return(x.length===4?'#'+[...x.slice(1)].map(c=>c+c).join(''):x).match(/[\da-f]{2}/gi).map(v=>parseInt(v,16)/255)};const lum=c=>rgb(c).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);const pair=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  const panel=root.getPropertyValue('--surface').trim(),selected=getComputedStyle(document.querySelector('.ranking-table tr.selected')).backgroundColor;
  return Math.min(...['--ink','--ink-muted','--accent','--ok','--warn','--bad'].map(name=>pair(root.getPropertyValue(name),panel)),...['--accent','--ok','--warn','--bad'].map(name=>pair(root.getPropertyValue(name),selected)));
 });assert.ok(contrast>=4.5,`${accent}: contrast ${contrast}`);
 // Vivid fills carry readable ink and, where they cannot reach 3:1 against a
 // surface, a darker boundary does. Rendered fills must use the fill token.
 const ui=await p.evaluate(()=>{
   const root=getComputedStyle(document.documentElement);
   const norm=v=>{v=String(v).trim();
     if(v.startsWith('#')){const h=(v.length===4?[...v.slice(1)].map(c=>c+c).join(''):v.slice(1)).match(/[\da-f]{2}/gi);return h?h.map(x=>parseInt(x,16)/255):[0,0,0];}
     if(v.startsWith('rgb')){const m=v.match(/[\d.]+/g);return m.slice(0,3).map(Number).map(x=>x/255);}
     if(v.startsWith('color(srgb')){return v.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x>1?x/255:x);}
     return[0,0,0];};
   const lum=c=>norm(c).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
   const pair=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
   const probe=decl=>{const e=document.createElement('i');e.style.color=decl;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;};
   const v=n=>root.getPropertyValue(n).trim();
   const sel=document.querySelector('.ranking-table tr.selected')||document.querySelector('.ranking-table tr');
   return{accentPanel:pair(v('--accent'),v('--surface')),accentTint:pair(v('--accent'),getComputedStyle(sel).backgroundColor),accentPanel2:pair(v('--accent'),v('--surface-2')),
     inkOnFill:pair(v('--accent-fill-ink'),v('--accent-fill')),
     fillPanel:pair(v('--accent-fill'),v('--surface')),
     fillTrack:pair(v('--accent-fill'),getComputedStyle(document.querySelector('.bar-track')).backgroundColor),
     boundaryTrack:pair(v('--accent-boundary'),getComputedStyle(document.querySelector('.bar-track')).backgroundColor),
     brand:probe('var(--accent-fill)'),brandBg:getComputedStyle(document.querySelector('.brand-mark')).backgroundColor,
     bar:getComputedStyle(document.querySelector('.bar-fill')).backgroundColor,
     primaryBg:getComputedStyle(document.querySelector('.button.primary')).backgroundColor,primary:probe('var(--accent-fill)'),
     primaryBorder:getComputedStyle(document.querySelector('.button.primary')).borderTopColor,boundary:probe('var(--accent-boundary)')};
 });
 assert.ok(ui.accentPanel>=4.5&&ui.accentTint>=4.5&&ui.accentPanel2>=4.5,`${accent}: accent text contrast ${JSON.stringify(ui)}`);
 assert.ok(ui.inkOnFill>=4.5,`${accent}: ink on vivid fill ${JSON.stringify(ui)}`);
 assert.ok(ui.fillPanel>=3||ui.boundaryTrack>=3,`${accent}: fill boundary vs panel ${JSON.stringify(ui)}`);
 assert.ok(ui.fillTrack>=3||ui.boundaryTrack>=3,`${accent}: fill boundary vs bar track ${JSON.stringify(ui)}`);
 assert.equal(ui.brandBg,ui.brand,JSON.stringify(ui));assert.equal(ui.bar,ui.brand,JSON.stringify(ui));
 assert.equal(ui.primaryBg,ui.primary,JSON.stringify(ui));assert.equal(ui.primaryBorder,ui.boundary,JSON.stringify(ui));
}
await p.locator('.compare-checkbox').first().uncheck();
await p.locator('#theme-accent').selectOption('blue');await p.reload({timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});assert.equal(await p.locator('html').getAttribute('data-theme'),'light');assert.ok(!/theme|accent/.test(new URL(p.url()).search));ok('Five light palettes keep 4.5:1 text contrast, vivid fills with readable ink and boundaries; appearance persists outside URL');
for(const width of [320,390,760,768,1024,1250,1251,1440]){
 await p.setViewportSize({width,height:900});await p.waitForTimeout(250);
 assert.ok(await p.locator('#theme-mode').isVisible());
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false,'overflow at '+width);
 const chips=await p.locator('.app-bar .section-heading').evaluate(el=>{
  const toolbar=el.querySelector('.toolbar'),tr=toolbar.getBoundingClientRect(),cs=getComputedStyle(el),box=el.getBoundingClientRect();
  const contentRight=box.right-parseFloat(cs.paddingRight)-parseFloat(cs.borderRightWidth);
  return {rightInset:contentRight-tr.right,buttons:[...toolbar.querySelectorAll('.button')].map(b=>{
   const cs=getComputedStyle(b),r=b.getBoundingClientRect(),span=b.querySelector('span').getBoundingClientRect(),icon=b.querySelector('.icon').getBoundingClientRect();
   return {w:r.width,h:r.height,content:span.width+icon.width+parseFloat(cs.gap)+parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight)+parseFloat(cs.borderLeftWidth)+parseFloat(cs.borderRightWidth)};
  })};
 });
 assert.ok(chips.buttons.every(x=>x.h>=(width<=760?44:40)),`${width}px toolbar chips below the control floor: ${JSON.stringify({width,chips})}`);
 // Above 760px the five actions are intrinsic labelled chips; at and below
 // that they are square icon-only buttons whose label is the accessible name,
 // so intrinsic width only applies to the labelled variant.
 if(width>760)assert.ok(chips.buttons.every(x=>Math.abs(x.w-x.content)<=3),`${width}px toolbar chips are not intrinsically sized: ${JSON.stringify({width,chips})}`);
 else assert.ok(chips.buttons.every(x=>Math.round(x.w)===Math.round(x.h)&&x.w>=40),`${width}px toolbar is not square icon-only ${JSON.stringify({width,chips})}`);
 assert.ok(chips.rightInset<=17,`${width}px toolbar no longer right-aligns to the header: ${JSON.stringify({width,chips})}`);
 assert.ok(await p.locator('.site-nav').isVisible(),'footer navigation at '+width);
 if(width===768){const layout=await p.evaluate(()=>{const c=document.querySelector('.scatter-panel').getBoundingClientRect(),b=document.querySelector('.efficiency-panel').getBoundingClientRect();return{chartWidth:c.width,barsBelow:b.top>=c.bottom}});assert.ok(layout.chartWidth>650&&layout.barsBelow,'tablet chart should use full width');}
 await p.screenshot({path:out+`/light-${width}.png`,fullPage:true});
 if(width<760){
  await p.locator('#mobile-filter').click();assert.ok(await p.locator('#filters').isVisible());await p.locator('#mobile-filter').click();assert.ok(!await p.locator('#filters').isVisible());
 }
}ok('320–1440px: no page overflow, visible appearance, chip-scale toolbar, nav breakpoint, filter disclosure');
await p.setViewportSize({width:720,height:500});await p.evaluate(()=>document.documentElement.style.fontSize='200%');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:out+'/zoom-text.png',fullPage:true});await p.evaluate(()=>document.documentElement.style.fontSize='');ok('200% text setting and zoom-equivalent narrow viewport');
// Catalogue and mapping downloads live in the Data panel's Score coverage
// section and must stay reachable at every breakpoint. Scoped to the section:
// the merged panel also carries the four-file download pack in that DOM.
for(const width of [390,768,1024,1440]){
  await p.setViewportSize({width,height:900});await p.waitForTimeout(150);
  await p.locator('[data-open-data]').click();await p.locator('#modal [data-dialog-section="coverage"]').scrollIntoViewIfNeeded();
  const links=p.locator('#modal [data-dialog-section="coverage"] a[download]');
  // Seven catalogue extracts (AA v5.0.2, v5.0.1, v5.0, v4.3.2, v4.3, v4.2, Vals.ai) plus the mapping CSV.
  assert.equal(await links.count(),8,'coverage downloads missing at '+width+'px');
  for(let i=0;i<7;i++)assert.ok(await links.nth(i).isVisible(),`coverage download ${i} hidden at ${width}px`);
  await p.keyboard.press('Escape');await p.locator('#modal').waitFor({state:'hidden'});
}
ok('Catalogue and mapping downloads reachable from Score coverage at 390–1440px');
await p.setViewportSize({width:1440,height:1000});await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
await p.locator('#bars-more').click();const snapshot=await p.locator('#ranking-body').textContent(),url=p.url();
await p.route('https://api.github.com/**',route=>route.abort());await p.locator('#refresh').click();await p.waitForFunction(()=>!document.querySelector('#refresh').disabled);assert.equal(await p.locator('#ranking-body').textContent(),snapshot);assert.equal(p.url(),url);assert.equal(await p.locator('.bar-row').count(),10);assert.match(await p.locator('#toast').textContent(),/Could not refresh/);await p.unroute('https://api.github.com/**');ok('Network refresh failure preserves data, URL and allowance depth');
await p.route('https://api.github.com/**',route=>route.fulfill({json:{sha:'a'.repeat(40)}}));
await p.route('https://raw.githubusercontent.com/**',route=>route.fulfill({json:{generatedAt:'2026-09-08',points:[]}}));await p.locator('#refresh').click();await p.waitForFunction(()=>!document.querySelector('#refresh').disabled);assert.equal(await p.locator('#ranking-body').textContent(),snapshot);ok('Malformed refresh is rejected without replacing loaded data');
await p.unroute('https://api.github.com/**');await p.unroute('https://raw.githubusercontent.com/**');
const bundledData=await (await context.request.get(base+'/data/points.json')).json();
const bundledMeta=await (await context.request.get(base+'/data/meta.json')).json();
const bundledFamilies=[...new Map(normalize(bundledData,bundledMeta).map(row=>[row.model,row])).values()];
{
  // Confidence column vs filter: on upstream boards the cell shows the
  // score-mapping confidence; † marks a value that differs from the allowance
  // confidence that the "High only" filter applies (glossary documents the mark).
  const points=normalize(bundledData,bundledMeta),byId=new Map(points.map(r=>[r.id,r]));
  await p.goto(base+'?benchmark=board-terminal-bench-4&confidence=high');await p.waitForSelector('#ranking-body tr');
  const cells=await p.evaluate(()=>[...document.querySelectorAll('#ranking-body tr')].map(tr=>({id:tr.querySelector('.compare-checkbox').dataset.compare,cell:tr.querySelector('.confidence-col').textContent.trim()})));
  assert.ok(cells.length>0,JSON.stringify(cells));
  let marked=0;
  for(const {id,cell} of cells){
    const pt=byId.get(id);assert.ok(pt,`row ${id} resolves`);
    assert.equal(pt.confidence,'high','filtered rows keep allowance-high confidence');
    const mapping=pt.tb4Confidence||'',allowance=pt.confidence||'';
    const value=mapping||allowance,expected=value+(value!==allowance?'†':'');
    assert.equal(cell,expected,`row ${id}: confidence cell`);
    if(value!==allowance)marked++;
  }
  assert.ok(marked>0,`the pinned fixture must include mapping/allowance disagreements (${marked})`);
  // The † mark is documented in the one glossary, reached from the footer.
  await p.locator('footer [data-open-glossary]').click();
  await expect(p.locator('#modal-content')).toContainText('score-mapping confidence');
  await expect(p.locator('#modal-content')).toContainText('†');
  await p.keyboard.press('Escape');
  await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
  ok('Confidence cell shows board-mapping confidence and marks filter disagreements with a glossary-backed dagger');
}
// The coverage dialog reports the *active* benchmark, and this block never
// leaves the default view — so the expected count is derived from
// `defaults.benchmark` rather than a literal that silently asserts the wrong
// index version after a default change (ADR-0013).
let expectedCoverage=`${bundledFamilies.filter(row=>scoreOf(row,{benchmark:defaults.benchmark})!=null).length} / ${bundledFamilies.length}`;
if(process.env.LIVE_REFRESH==='1'){
 const refreshed=p.waitForResponse(r=>r.url().startsWith('https://raw.githubusercontent.com/Fei2411/real-api-pricing/')&&r.url().endsWith('/derived/points.json'));
 await p.locator('#refresh').click();await p.waitForFunction(()=>!document.querySelector('#refresh').disabled,{},{timeout:40000});assert.match(await p.locator('#toast').textContent(),/Pricing checked/);
 const payload=await (await refreshed).json(),metadata=await (await context.request.get(base+'/data/meta.json')).json();
 const families=[...new Map(normalize(payload,metadata).map(row=>[row.model,row])).values()];
 expectedCoverage=`${families.filter(row=>scoreOf(row,{benchmark:defaults.benchmark})!=null).length} / ${families.length}`;
 console.log('Live snapshot:',payload.generatedAt,'entries:',payload.points.length,'coverage:',expectedCoverage);
 ok('Live upstream refresh succeeds');
}
// Prices & eligibility is a section of Methodology, and Score coverage is a
// section of Data: one surface each, reached without a second dialog.
await p.locator('[data-open-method]').first().click();assert.ok(await p.locator('.method-grid').isVisible());
await p.locator('#modal [data-open-pricing]').click();
assert.match(await p.locator('#modal [data-dialog-section="pricing"]').textContent(),/97%/);
assert.equal(await p.locator('#modal').getAttribute('data-dialog'),'methodology','the pricing jump stays in Methodology');
await p.keyboard.press('Escape');
await p.locator('[data-open-data]').click();
assert.match(await p.locator('#modal [data-dialog-section="coverage"] h3').textContent(),new RegExp(expectedCoverage.replace(' / ',' / ')+' model families matched'));
assert.equal(await p.locator('#modal').getAttribute('data-dialog'),'data','coverage stays in Data');
await p.keyboard.press('Escape');
ok('Methodology holds eligibility and Data holds coverage, one surface each');
// Selection panel names the active benchmark without moving cards.
await p.selectOption('#benchmark','aa-coding-1.5');
await focusIsolatedPoint(p);
assert.match(await p.locator('#chart-selection').textContent(),/Coding score/);
assert.doesNotMatch(await p.locator('#chart-selection').textContent(),/Intelligence/);
await p.selectOption('#benchmark','aa-intelligence-4.3.2');
ok('Fixed chart selection panel follows the active benchmark');
await p.locator('#search').fill('kimi');await p.waitForTimeout(200);assert.equal(await p.locator('.provider-mark img').count(),await p.locator('.model-cell').count());
// Logos decode after the row markup exists; asserting completeness without waiting
// failed once per few loaded runs while every image arrived a moment later.
await p.waitForFunction(()=>[...document.querySelectorAll('.provider-mark img')].every(i=>i.complete&&i.naturalWidth>0),{timeout:15000});
assert.ok(await p.locator('.provider-mark img').evaluateAll(imgs=>imgs.every(i=>i.complete&&i.naturalWidth>0)));ok('Kimi images load locally');
{
  // #ranking-body/#scatter carry aria-busy while the snapshot loads and clear
  // it after the first render.
  // Fresh context: the shared context's service worker would serve the bundle
  // from cache and bypass the points.json route gate below, letting the first
  // render clear the busy flags before the asserts run.
  const holderCtx=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
  const holder=await holderCtx.newPage();holder.on('pageerror',e=>errors.push(e.message));
  let release;const gate=new Promise(resolve=>{release=resolve});
  await holder.route('**/data/points.json',async route=>{await gate;route.continue();});
  const nav=holder.goto(base);
  await holder.waitForSelector('#ranking-body[aria-busy="true"]',{state:'attached'});
  await holder.waitForSelector('#scatter[aria-busy="true"]',{state:'attached'});
  assert.equal(await holder.locator('#ranking-body').getAttribute('aria-busy'),'true','ranking is busy while loading');
  assert.equal(await holder.locator('#scatter').getAttribute('aria-busy'),'true','chart is busy while loading');
  release();await nav;
  await holder.waitForSelector('.bar-row');
  assert.equal(await holder.locator('#ranking-body').getAttribute('aria-busy'),null,'ranking busy state clears after render');
  assert.equal(await holder.locator('#scatter').getAttribute('aria-busy'),null,'chart busy state clears after render');
  await holder.close();await holderCtx.close();
  ok('Ranking and chart report aria-busy while the snapshot loads and clear it after render');
}
assert.deepEqual(errors,[]);ok('No browser errors or failed local assets');
if(process.env.STANDALONE_PATH){
 const file=await context.newPage();file.on('pageerror',e=>errors.push(e.message));await file.goto('file://'+process.env.STANDALONE_PATH);await file.waitForSelector('.bar-row');assert.equal(await file.locator('.bar-row').count(),5);await file.locator('#views').click();await file.locator('[data-apply-builtin="budget20"]').click();assert.ok(Number((await file.locator('#page-label').textContent()).match(/of (\d+) options/)[1])>0);await file.locator('#theme-mode').selectOption('dark');await file.locator('[data-open-data]').click();await file.locator('#modal-content [data-open-coverage]').click();assert.match(await file.locator('#modal-content [data-dialog-section="coverage"] h3').textContent(),new RegExp(expectedCoverage.replace(' / ',' \\/ ')));assert.deepEqual(errors,[]);ok('Standalone file opens with embedded snapshots, controls, appearance and coverage');
}
if(process.env.STANDALONE_PATH){
 const file=await context.newPage();file.on('pageerror',e=>errors.push(e.message));await file.goto('file://'+process.env.STANDALONE_PATH);await expect(file.locator('.bar-row')).toHaveCount(5);
 await file.locator('#price-min').fill('100');await file.locator('#price-max').fill('20');
 await expect(file.locator('#price-max')).toHaveAttribute('aria-invalid','true');await expect(file.locator('#price-max')).toHaveAccessibleDescription('Monthly price: minimum must not exceed maximum.');
 await file.locator('#reset').click();await expect(file.locator('#results-status')).toContainText('matching options.');
 await file.setViewportSize({width:390,height:844});await expect(file.locator('.allowance-label').first()).toBeVisible();
 await file.locator('.ranking-panel').screenshot({path:out+'/standalone-ranking.png'});await file.close();ok('Rebuilt standalone includes range associations, result announcements and visible mobile allowance');
}
fs.writeFileSync(out+'/results.json',JSON.stringify({base,checks,errors},null,2));
}finally{await browser.close()}
