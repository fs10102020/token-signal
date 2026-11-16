// Ranking header sorting and the color-key legend filter: clicking a column
// header sorts by it and re-clicking flips the direction (reflected in
// aria-sort, the arrow glyph and the share URL), and clicking a legend entry
// scopes the ranking and chart to that company or plan with a clearable chip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,selectRows,defaults,stateFromURL,queryFor} from '../model.js';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: this box runs the desktop app
// that hosts the agent, so a 5s default turns contention into a crash. Assertions are
// unchanged; only how long they wait for the DOM to catch up.
const slowExpect=expect.configure({timeout:20000});
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-ranking';
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--disable-dev-shm-usage']});
try{
  assert.equal(stateFromURL('?dir=sideways').dir,'','an unknown direction resets to natural');
  assert.equal(stateFromURL(queryFor({...defaults,sort:'monthly',dir:'desc'})).dir,'desc');
  assert.ok(!queryFor({...defaults}).includes('dir'),'the default direction stays out of a plain URL');

  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/'))errors.push(`${r.status()} ${r.url()}`)});
  const data=await (await context.request.get(base+'/data/points.json')).json();
  const meta=await (await context.request.get(base+'/data/meta.json')).json();
  const all=normalize(data,meta);
  const expected=(patch)=>selectRows(all,{...defaults,...patch});
  const firstRowTitle=async()=>{
    const name=await p.locator('#ranking-body tr').first().locator('.model-name').textContent();
    const fee=await p.locator('#ranking-body tr').first().locator('td').nth(5).textContent();
    return {name,fee};
  };
  await p.goto(base);await slowExpect(p.locator('#ranking-body tr').first()).toBeVisible({timeout:30000});

  // 1. Clicking a column header sorts by it starting from its natural
  // direction; clicking the same header flips the direction; both the header
  // glyph/aria-sort and the row order follow, and the state stays shareable.
  assert.equal(await p.locator('#fee-th').getAttribute('aria-sort'),'none');
  await p.locator('#fee-th').click();
  await slowExpect(p.locator('#sort')).toHaveValue('monthly');
  assert.equal(await p.locator('#fee-th').getAttribute('aria-sort'),'ascending');
  assert.equal(await p.locator('[data-sort-arrow="fee"]').textContent(),'↑');
  assert.equal(await p.locator('[data-sort-arrow="fee"]').isVisible(),true);
  assert.equal(await p.locator('#cost-th').getAttribute('aria-sort'),'none');
  let rows=expected({sort:'monthly'}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display,'fee ascending puts the cheapest fee first');
  assert.match(p.url(),/sort=monthly/);

  await p.locator('#fee-th').click();
  await slowExpect(p.locator('#fee-th')).toHaveAttribute('aria-sort','descending');
  assert.equal(await p.locator('[data-sort-arrow="fee"]').textContent(),'↓');
  rows=expected({sort:'monthly',dir:'desc'}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display,'fee descending puts the priciest fee first');
  assert.match(p.url(),/dir=desc/);
  ok('Header clicks sort by column, re-clicks flip direction, aria-sort and arrows follow');

  // 2. A shared link restores the direction, the sort select reset returns to
  // the natural order, and the other columns keep their own natural sort.
  await p.goto(base+'?sort=allowance&dir=asc');
  await slowExpect(p.locator('#allowance-th')).toHaveAttribute('aria-sort','ascending');
  assert.equal(await p.locator('[data-sort-arrow="allowance"]').textContent(),'↑');
  rows=expected({sort:'allowance',dir:'asc'}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display,'ascending allowance starts with the smallest pool');
  await p.locator('#sort').selectOption('intelligence');
  await slowExpect(p.locator('#score-th')).toHaveAttribute('aria-sort','descending');
  assert.equal(await p.locator('[data-sort-arrow="score"]').textContent(),'↓');
  assert.ok(!/dir=/.test(p.url()),'choosing a sort mode through the select restores the natural direction');
  await p.goto(base);
  await p.locator('#cost-th').click();
  await slowExpect(p.locator('#sort')).toHaveValue('value');
  await slowExpect(p.locator('#cost-th')).toHaveAttribute('aria-sort','descending','clicking the active cost column flips it');
  assert.match(p.url(),/dir=desc/);
  await p.locator('#cost-th').click();
  await slowExpect(p.locator('#cost-th')).toHaveAttribute('aria-sort','ascending','a second click restores the natural direction');
  assert.ok(!/dir=/.test(p.url()));
  rows=expected({}).rows;
  assert.equal((await firstRowTitle()).name,rows[0].display);
  ok('Shared links, the sort select and fresh columns all land on the natural direction');

  // 3. The legend filters: clicking a channel scopes ranking and chart to it,
  // announces an active-filter chip (visible on phones; the desktop clears it
  // by clicking the entry again), and a second click restores the full view.
  await p.goto(base+'?chartColors=company');
  await slowExpect(p.locator('#color-key')).toBeVisible();
  await p.locator('#color-key summary').click();
  const firstItem=p.locator('#color-key-items [data-key-plan]').first();
  const planValue=await firstItem.getAttribute('data-key-plan');
  await firstItem.click();
  const scoped=all.filter(q=>q.id.split('::')[0]===planValue);
  const scopedExpected=selectRows(scoped,{...defaults,chartColors:'company'});
  await slowExpect(p.locator('#page-label')).toContainText(`of ${scopedExpected.rows.length} option`);
  const chip=p.locator('#active-filters [data-clear-legend]');
  await slowExpect(chip).toHaveCount(1);
  assert.equal(await p.locator(`#color-key-items [data-key-plan="${planValue}"]`).getAttribute('aria-pressed'),'true');
  const chartPlans=await p.locator('#scatter .point').evaluateAll(els=>[...new Set(els.map(el=>el.dataset.plan))]);
  assert.deepEqual(chartPlans.filter(v=>v!==planValue),[],'every plotted point belongs to the filtered plan');
  await p.locator(`#color-key-items [data-key-plan="${planValue}"]`).click();
  await slowExpect(chip).toHaveCount(0);
  await slowExpect(p.locator('#page-label')).toContainText(`of ${selectRows(all,{...defaults,chartColors:'company'}).rows.length} option`);
  await firstItem.click();
  await slowExpect(chip).toHaveCount(1);
  await p.setViewportSize({width:390,height:844});
  await slowExpect(chip).toBeVisible();
  await chip.click();
  await slowExpect(chip).toHaveCount(0);
  await p.setViewportSize({width:1440,height:1000});
  await slowExpect(p.locator('#page-label')).toContainText(`of ${selectRows(all,{...defaults,chartColors:'company'}).rows.length} option`);
  ok('Legend clicks scope the view to a plan and both clear paths restore it');

  // 4. Company entries filter the same way.
  await p.locator('#color-key').evaluate(el=>{el.open=true;});
  const companyItem=p.locator('#color-key-items [data-key-company]').first();
  const companyValue=await companyItem.getAttribute('data-key-company');
  await companyItem.click();
  const companyExpected=selectRows(all.filter(q=>q.company===companyValue),{...defaults,chartColors:'company'});
  await slowExpect(p.locator('#page-label')).toContainText(`of ${companyExpected.rows.length} option`);
  await slowExpect(p.locator('#active-filters [data-clear-legend]')).toContainText(`Only ${companyValue}`);
  await p.locator('#active-filters [data-clear-legend]').evaluate(el=>el.click());
  await slowExpect(p.locator('#active-filters [data-clear-legend]')).toHaveCount(0);
  ok('Company legend entries filter by company');

  assert.deepEqual(errors,[]);ok('No page errors or failed first-party requests');
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
