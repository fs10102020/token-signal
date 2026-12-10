// Regressions found in the final interaction and accessibility review.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[],failures=[];
const out=process.env.QA_OUTPUT;
if(out)fs.mkdirSync(out,{recursive:true});
// Only the topmost marker at a point's own centre is clickable; pick the first
// hit-testable point rather than a possibly covered first-in-DOM one.
async function tapTopmostPoint(p,sel='#scatter .point'){
  const id=await p.evaluate(`((sel)=>{const pts=[...document.querySelectorAll(sel)];
    const el=pts.find(el=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return false;
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el;});
    return el?.dataset.point||null;})('${sel}')`);
  assert.ok(id,'a hit-testable chart point must exist');
  await p.locator(`.point[data-point="${id}"]`).click();
  return id;
}
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  async function check(name,run,clock=false){
    const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
    try{if(clock){await p.clock.install({time:new Date('2026-10-01T12:00:00Z')});await p.clock.pauseAt(new Date('2026-10-01T12:00:01Z'));}await p.goto(base);await expect(p.locator('.bar-row')).toHaveCount(5);await run(p);checks.push(name);console.log('PASS',name);}
    catch(e){failures.push(name+': '+e.message);console.error('FAIL',name,e.message);}
    finally{await p.close();}
  }
  await check('Range errors mark each affected field, preserve descriptions and recover without moving focus',async p=>{
    await p.locator('#price-min').evaluate(el=>{el.setAttribute('aria-describedby','benchmark-hint')});
    await p.locator('#price-min').fill('100');await p.locator('#price-max').fill('20');
    const price='Monthly price: minimum must not exceed maximum.',score='Benchmark score: minimum must not exceed maximum.';
    for(const id of ['price-min','price-max']){
      await expect(p.locator('#'+id)).toHaveAttribute('aria-invalid','true');
      await expect(p.locator('#'+id)).toHaveAccessibleDescription(new RegExp(price.replaceAll('.','\\.')));
    }
    await expect(p.locator('#price-max')).toBeFocused();
    const cdp=await p.context().newCDPSession(p),doc=await cdp.send('DOM.getDocument'),node=await cdp.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#price-max'});
    const ax=await cdp.send('Accessibility.getPartialAXTree',{nodeId:node.nodeId});
    assert.equal(ax.nodes[0].properties.find(prop=>prop.name==='invalid')?.value.value,'true');
    if(out)fs.writeFileSync(out+'/range-accessibility-tree.json',JSON.stringify(ax,null,2));await cdp.detach();
    await p.locator('#score-min').fill('60');await p.locator('#score-max').fill('40');
    await expect(p.locator('#filter-validation')).toHaveText(price+' '+score);
    for(const id of ['score-min','score-max'])await expect(p.locator('#'+id)).toHaveAttribute('aria-invalid','true');
    await p.locator('#price-max').fill('100');
    for(const id of ['price-min','price-max'])await expect(p.locator('#'+id)).not.toHaveAttribute('aria-invalid','true');
    await expect(p.locator('#price-min')).toHaveAttribute('aria-describedby','benchmark-hint');
    await expect(p.locator('#score-min')).toHaveAccessibleDescription(score);
    await p.locator('#reset').click();
    for(const id of ['price-min','price-max','score-min','score-max']){
      await expect(p.locator('#'+id)).not.toHaveAttribute('aria-invalid','true');
      assert.ok(!(await p.locator('#'+id).getAttribute('aria-describedby')||'').split(/\s+/).includes('filter-validation'));
    }
    await expect(p.locator('#filter-validation')).toBeEmpty();
    await p.locator('#price-min').fill('-1');await expect(p.locator('#price-min')).toHaveAttribute('aria-invalid','true');
    await expect(p.locator('#price-max')).not.toHaveAttribute('aria-invalid','true');
    await expect(p.locator('#price-min')).toHaveAccessibleDescription(/Monthly price: enter a non-negative number\./);
    await p.locator('#price-min').fill('0');await expect(p.locator('#filter-validation')).toBeEmpty();
  });
  await check('Disabled unscored control explains range, frontier and combined exclusions without losing its choice',async p=>{
    const box=p.locator('#unscored');await expect(box).toBeChecked();
    await p.locator('#score-min').fill('40');await expect(box).toBeDisabled();
    await expect(box).toHaveAccessibleDescription('Unscored models are excluded by the score range.');
    await p.locator('#frontier').check();
    await expect(box).toHaveAccessibleDescription('Unscored models are excluded by the score range and frontier filter.');
    await p.locator('#score-min').fill('');
    await expect(box).toHaveAccessibleDescription('Unscored models are excluded by the frontier filter.');
    await p.locator('#frontier').uncheck();await expect(box).toBeEnabled();await expect(box).toBeChecked();
    await expect(box).toHaveAccessibleDescription('');await expect(p.locator('#unscored-hint')).toBeHidden();
    await box.uncheck();await p.locator('#frontier').check();await p.locator('#frontier').uncheck();await expect(box).not.toBeChecked();
    for(const width of [320,390]){
      await p.setViewportSize({width,height:844});if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      await p.locator('#score-min').fill('40');await p.locator('#frontier').check();
      await p.locator('#filter-form').evaluate(form=>{const sizes=[...form.querySelectorAll('*')].map(el=>[el,parseFloat(getComputedStyle(el).fontSize)]);for(const [el,size]of sizes)el.style.setProperty('font-size',size*2+'px','important');});
      const hint=p.locator('#unscored-hint');await expect(hint).toBeVisible();
      assert.ok(await hint.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Enlarged disabled hint must wrap');
      if(out)await p.locator('#filters').screenshot({path:out+`/unscored-hint-${width}.png`});
      await p.goto(base);await expect(p.locator('.bar-row')).toHaveCount(5);
    }
  });
  await check('Results status is initially silent and debounces rapid input to the latest result only',async p=>{
    const status=p.locator('#results-status');await expect(status).toHaveCount(1);
    await expect(status).toHaveAttribute('role','status');await expect(status).toHaveAttribute('aria-live','polite');await expect(status).toHaveAttribute('aria-atomic','true');
    await p.clock.runFor(500);await expect(status).toBeEmpty();
    await p.evaluate(()=>{window.summaries=[];new MutationObserver(()=>summaries.push(document.querySelector('#results-status').textContent)).observe(document.querySelector('#results-status'),{childList:true,subtree:true,characterData:true})});
    await p.locator('#search').fill('kimi');await p.clock.runFor(200);await expect(status).toBeEmpty();
    await p.locator('#search').fill('claude');await p.clock.runFor(299);await expect(status).toBeEmpty();await p.clock.runFor(1);
    const count=Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]);
    const message=`${count} matching options. Showing 1 to ${Math.min(12,count)}. Sorted by Value.`;
    await expect(status).toHaveText(message);assert.deepEqual(await p.evaluate(()=>summaries),[message]);
    await p.locator('#search').dispatchEvent('input');await p.clock.runFor(300);assert.deepEqual(await p.evaluate(()=>summaries),[message]);
  },true);
  await check('Results status covers sort, pages, budgets, presets, empty and single results, and cancels invalid edits',async p=>{
    const status=p.locator('#results-status');
    await p.locator('#sort').selectOption('monthly');await p.clock.runFor(1);await expect(status).toContainText('Sorted by Monthly fee.');
    await p.locator('#next').click();await p.clock.runFor(1);await expect(status).toContainText('Showing 13 to 24.');
    await p.locator('#prev').click();await p.clock.runFor(1);await expect(status).toContainText('Showing 1 to 12.');
    await p.locator('[data-budget="20"]').click();await p.clock.runFor(1);await expect(status).toContainText((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]+' matching options.');
    await p.locator('#views').click();await p.locator('[data-apply-builtin="all"]').click();await p.clock.runFor(1);await expect(status).toContainText('Sorted by Value.');
    await p.locator('#search').fill('no-matching-model');await p.clock.runFor(300);await expect(status).toHaveText('No matching options.');
    await p.locator('#search').fill('Muse Wonder');await p.clock.runFor(300);await expect(p.locator('#page-label')).toContainText('of 1 option');await expect(status).toHaveText('1 matching option. Showing 1 to 1. Sorted by Value.');
    await p.locator('#search').fill('claude');await p.locator('#price-min').fill('100');await p.locator('#price-max').fill('20');
    await expect(status).toBeEmpty();await p.clock.runFor(500);await expect(status).toBeEmpty();
    await p.locator('#reset').click();await p.clock.runFor(1);await expect(status).toContainText((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]+' matching options.');
    const reset=await status.textContent();await p.locator('#theme-mode').selectOption('light');await p.locator('#chart-labels').selectOption('frontier');await p.locator('.compare-checkbox').first().check();await p.setViewportSize({width:1250,height:1000});await p.clock.runFor(500);await expect(status).toHaveText(reset);
  },true);
  await check('Invalid ranges clear stale results status and recovery announces exactly once',async p=>{
    const status=p.locator('#results-status');await expect(status).toBeEmpty();
    await p.locator('[data-budget="20"]').click();await p.clock.runFor(1);await expect(status).toContainText('matching options.');
    await p.evaluate(()=>{window.statusMutations=[];new MutationObserver(()=>statusMutations.push(document.querySelector('#results-status').textContent)).observe(document.querySelector('#results-status'),{childList:true,subtree:true,characterData:true})});
    await p.locator('#price-min').fill('100');await expect(status).toBeEmpty();
    await p.clock.runFor(500);await expect(status).toBeEmpty();
    await p.locator('#price-min').fill('101');await p.clock.runFor(500);await expect(status).toBeEmpty();
    assert.deepEqual(await p.evaluate(()=>statusMutations),['']);
    await p.locator('#price-min').fill('');await p.clock.runFor(299);await expect(status).toBeEmpty();await p.clock.runFor(1);
    const message=await status.textContent();assert.match(message,/^\d+ matching options?\. Showing 1 to \d+\. Sorted by Value\.$/);
    assert.deepEqual(await p.evaluate(()=>statusMutations),['',message]);
    await p.clock.runFor(500);assert.deepEqual(await p.evaluate(()=>statusMutations),['',message]);
  },true);
  await check('Comparison selection retains keyboard focus and can be toggled twice',async p=>{
    const checkbox=p.locator('.compare-checkbox').first();
    await checkbox.focus();await checkbox.press('Space');await expect(checkbox).toBeFocused();await expect(checkbox).toBeChecked();
    await checkbox.press('Space');await expect(checkbox).toBeFocused();await expect(checkbox).not.toBeChecked();
    await p.locator('.model-link').first().click();await p.locator('[data-toggle-detail]').click();await p.keyboard.press('Escape');
    await expect(p.locator('.model-link').first()).toBeFocused();
  });
  await check('Dialogs have accessible names, including nested content changes',async p=>{
    await p.locator('[data-open-method]').first().click();
    await expect(p.locator('#modal')).toHaveAccessibleName(await p.locator('#modal-content h2').textContent());
    await p.locator('[data-open-pricing]').click();
    await expect(p.locator('#modal')).toHaveAccessibleName(await p.locator('#modal-content h2').textContent());
    await p.keyboard.press('Escape');await expect(p.locator('[data-open-method]').first()).toBeFocused();
  });
  await check('Closing chart details returns focus to the fixed panel action',async p=>{
    await tapTopmostPoint(p);
    const button=p.locator('#chart-selection-detail');await expect(button).toBeVisible();
    await button.click();await expect(p.locator('#modal')).toBeVisible();
    await p.keyboard.press('Escape');await expect(button).toBeFocused();
  });
  await check('Filter disclosure tracks visibility across desktop and mobile breakpoints',async p=>{
    await expect(p.locator('#mobile-filter')).toHaveAttribute('aria-expanded','true');
    await p.setViewportSize({width:390,height:900});
    await expect(p.locator('#filters')).toBeHidden();await expect(p.locator('#mobile-filter')).toHaveAttribute('aria-expanded','false');
    await p.locator('#mobile-filter').click();await expect(p.locator('#filters')).toBeVisible();
    await expect(p.locator('#mobile-filter')).toHaveAttribute('aria-expanded','true');
    await p.setViewportSize({width:1440,height:1000});await p.locator('#mobile-filter').click();
    await expect(p.locator('#filters')).toBeHidden();await expect(p.locator('#mobile-filter')).toHaveAttribute('aria-expanded','false');
  });
  await check('Rejected delayed refresh preserves edits, comparison and allowance expansion made while waiting',async p=>{
    let respond;
    const requested=new Promise(resolve=>{respond=resolve;});
    await p.route('https://api.github.com/**',route=>respond(route));
    await p.locator('#refresh').click();const route=await requested;
    await p.locator('#search').fill('kimi');await p.locator('.compare-checkbox').first().check();
    await p.locator('#bars-more').click();
    const url=p.url(),rows=await p.locator('#ranking-body').textContent();
    await route.abort();await expect(p.locator('#refresh')).toBeEnabled();await expect(p.locator('#toast')).toContainText('Could not refresh');
    await expect(p.locator('#search')).toHaveValue('kimi');assert.equal(p.url(),url);
    assert.equal(await p.locator('#ranking-body').textContent(),rows);await expect(p.locator('#compare-count')).toHaveText('1');
    await expect(p.locator('.bar-row')).toHaveCount(10);
  });
  if(out)fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors,failures},null,2));
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close();}
