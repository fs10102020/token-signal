// Saved views and watchlist: device-local records, watching view, dialog
// actions, import/export validation and honest persistence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3001';
// A remote host is a network hop plus a 3.4MB payload, and this box runs the
// suites under load: the localhost-tuned 20-30s waits are the reason the
// candidate suites failed intermittently while passing standalone.
const remoteHost=!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
const SLOW=remoteHost?90000:30000;

const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-views';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],failures=[],errors=[];
async function check(name,run){
  const p=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
  try{await p.goto(base,{timeout:SLOW});await expect(p.locator('.bar-row')).toHaveCount(5,{timeout:SLOW});await run(p);checks.push(name);console.log('PASS',name)}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message)}
  finally{await p.close()}
}
const store=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ts-views')));
// The watchlist chip left the page header: it is the first built-in view inside
// the Views dialog now, so every probe opens the dialog, reads its state and
// clicks through it.
const openViews=async p=>{await p.locator('#views').click();await expect(p.locator('#modal')).toBeVisible();};
const closeViews=async p=>{await p.keyboard.press('Escape');await expect(p.locator('#modal')).toBeHidden();};
const watchCount=async p=>{await openViews(p);const n=await p.locator('#modal #watch-count').textContent();return n;};
const toggleWatching=async p=>{await openViews(p);await p.locator('[data-apply-builtin="watching"]').click();await expect(p.locator('#modal')).toBeHidden();};
// The rail hides four secondary filters behind one More disclosure; open it
// before driving them, exactly as a reader would.
const openMore=async p=>{const more=p.locator('#filter-more');if(!(await more.evaluate(el=>el.open))){await more.locator('> summary').click();await p.waitForTimeout(60);}};
const watchState=async p=>{await openViews(p);const s=await p.locator('[data-apply-builtin="watching"]').getAttribute('aria-pressed');return s;};
try{
  await check('Watchlist stars persist on the device with pressed state and no URL leakage',async p=>{
    // No watchlist yet: the built-in Watchlist view is not offered at all.
    await openViews(p);
    assert.equal(await p.locator('[data-apply-builtin="watching"]').count(),0,'watching view hidden while the list is empty');
    await closeViews(p);
    const first=p.locator('#ranking-body .watch-toggle').first();
    await expect(first).toHaveAttribute('aria-pressed','false');
    assert.match(await first.getAttribute('aria-label'),/watchlist/);
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed','true');
    assert.equal(await watchCount(p),'1');
    await closeViews(p);
    assert.equal(/watch|views/i.test(new URL(p.url()).search),false,p.url());
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    assert.equal(await watchCount(p),'1');
    await closeViews(p);
    await expect(p.locator('#ranking-body .watch-toggle').first()).toHaveAttribute('aria-pressed','true');
    const saved=await store(p);
    assert.equal(saved.version,2);assert.equal(saved.watching.length,1);
    // Device-local: a separate context starts empty.
    const other=await browser.newContext({viewport:{width:1440,height:1000}});
    const q=await other.newPage();
    await q.goto(base,{timeout:SLOW});await q.waitForSelector('.bar-row',{timeout:SLOW});
    await openViews(q);
    assert.equal(await q.locator('[data-apply-builtin="watching"]').count(),0,'a fresh context has no watchlist view');
    await q.keyboard.press('Escape');
    await expect(q.locator('#ranking-body .watch-toggle').first()).toHaveAttribute('aria-pressed','false');
    await other.close();
  });
  await check('Watching filters ranking, stats and bars, and un-starring updates in place',async p=>{
    const stars=p.locator('#ranking-body .watch-toggle');
    const total=await p.locator('#ranking-body tr').count();
    await stars.nth(0).click();await stars.nth(1).click();
    assert.equal(await watchCount(p),'2');
    await closeViews(p);
    await toggleWatching(p);
    await expect(p.locator('#ranking-body tr')).toHaveCount(2);
    await expect(p.locator('#page-label')).toContainText('of 2 options');
    await expect(p.locator('#stats .stat').first().locator('strong')).toHaveText('2');
    await expect(p.locator('.bar-row')).toHaveCount(2);
    await expect(p.locator('#watch-note')).toBeHidden();
    // Un-star while watching: the table and count shrink without leaving the view.
    await p.locator('#ranking-body .watch-toggle').first().click();
    await expect(p.locator('#ranking-body tr')).toHaveCount(1);
    assert.equal(await watchCount(p),'1');
    await closeViews(p);
    await toggleWatching(p);
    await expect(p.locator('#ranking-body tr')).toHaveCount(total);
    assert.equal((await p.locator('#page-label').textContent()).includes('of 1 '),false);
  });
  await check('Watched offers missing from the snapshot get an explanation',async p=>{
    await p.locator('#ranking-body .watch-toggle').first().click();
    await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ts-views'));s.watching.push('ghost-offer-xyz');localStorage.setItem('ts-views',JSON.stringify(s));});
    await p.reload({timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
    assert.equal(await watchCount(p),'2');
    await closeViews(p);
    await toggleWatching(p);
    await expect(p.locator('#watch-note')).toBeVisible();
    await expect(p.locator('#watch-note')).toContainText('1 watched offer is no longer');
    await expect(p.locator('#page-label')).toContainText('of 1 option');
    await toggleWatching(p);
    await expect(p.locator('#watch-note')).toBeHidden();
  });
  await check('Empty-state and toolbar resets leave the watching view instead of dead-ending it',async p=>{
    await p.locator('#ranking-body .watch-toggle').first().click();
    await toggleWatching(p);
    assert.equal(await watchState(p),'true');
    await closeViews(p);
    await p.locator('#search').fill('zzz-no-such-offer');
    await expect(p.locator('#empty-state')).toBeVisible();
    await p.locator('#empty-reset').click();
    assert.equal(await watchState(p),'false');
    await closeViews(p);
    await expect(p.locator('#empty-state')).toBeHidden();
    await expect(p.locator('#search')).toHaveValue('');
    const label=await p.locator('#page-label').textContent();
    const m=label.match(/of (\d+) options/);
    assert.ok(m,`ranking lists the full set again (${label})`);
    assert.ok(Number(m[1])>1,`more than the single watched offer (${label})`);
    // The toolbar reset must also return to the full ranking from the watch view.
    await toggleWatching(p);
    assert.equal(await watchState(p),'true');
    await closeViews(p);
    await p.locator('#reset').click();
    assert.equal(await watchState(p),'false');
    await closeViews(p);
    const label2=await p.locator('#page-label').textContent();
    assert.ok(Number(label2.match(/of (\d+) options/)[1])>1,`toolbar reset returns the full set (${label2})`);
  });
  await check('Saved views capture filters, apply exactly and survive reload',async p=>{
    await p.locator('#search').fill('Step');
    await p.locator('input[name="priceMax"]').fill('50');
    await p.locator('#sort').selectOption('monthly');
    await p.locator('#views').click();await expect(p.locator('#modal')).toBeVisible();
    await expect(p.locator('.muted-note')).toBeVisible();
    await p.locator('#view-name').fill('Under fifty');
    await p.locator('#save-view-form button[type=submit]').click();
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toContainText('Under fifty');
    await expect(p.locator('.view-summary')).toContainText('“Step”');
    await expect(p.locator('.view-summary')).toContainText('≤$50');
    await p.locator('[data-apply-view]').click();
    await expect(p.locator('#modal')).toBeHidden();
    await expect(p.locator('#toast')).toContainText('Applied');
    await expect(p.locator('#search')).toHaveValue('Step');
    await expect(p.locator('input[name="priceMax"]')).toHaveValue('50');
    await expect(p.locator('#sort')).toHaveValue('monthly');
    assert.match(decodeURIComponent(p.url()),/q=Step/);
    // Change everything, then re-apply the saved view.
    await p.locator('#search').fill('zzz-no-such-offer');
    await p.locator('input[name="priceMax"]').fill('');
    await p.locator('#views').click();await p.locator('[data-apply-view]').click();
    await expect(p.locator('#search')).toHaveValue('Step');
    await p.reload({timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
    await p.locator('#views').click();
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toContainText('Under fifty');
    await p.keyboard.press('Escape');
  });
  await check('Duplicate names are rejected and views can be deleted',async p=>{
    await p.locator('#views').click();
    await p.locator('#view-name').fill('Same name');
    await p.locator('#save-view-form button[type=submit]').click();
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    await p.locator('#view-name').fill('Same name');
    await p.locator('#save-view-form button[type=submit]').click();
    await expect(p.locator('#view-status')).toContainText('already uses that name');
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    await p.locator('#view-name').fill('');
    await p.locator('#save-view-form button[type=submit]').click();
    await expect(p.locator('#view-status')).toContainText('Enter a name');
    await p.locator('[data-delete-view]').click();
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(0);
    await expect(p.locator('.muted-note')).toBeVisible();
  });
  await check('Export, confirmed clear-all and a validated import round-trip',async p=>{
    await p.locator('#ranking-body .watch-toggle').first().click();
    await p.locator('#views').click();
    await p.locator('#view-name').fill('Round trip');
    await p.locator('#save-view-form button[type=submit]').click();
    const file=out+'/views-export.json';
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#export-views').click()]);
    await download.saveAs(file);
    const parsed=JSON.parse(fs.readFileSync(file,'utf8'));
    assert.equal(parsed.version,2);assert.equal(parsed.views.length,1);assert.equal(parsed.watching.length,1);
    assert.equal(parsed.views[0].filters.provider,'all');
    // Unknown keys in a file are dropped by validation.
    parsed.views[0].filters.evil='payload';fs.writeFileSync(file,JSON.stringify(parsed));
    await p.locator('#clear-views').click();
    await expect(p.locator('#clear-views')).toHaveText('Click again to confirm');
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    await p.locator('#clear-views').click();
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(0);
    assert.equal(await p.locator('#modal #watch-count').count(),0,'clearing views drops the watchlist view');
    await p.locator('#import-views').setInputFiles(file);
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    await expect(p.locator('#modal #watch-count')).toHaveText('1');
    const saved=await store(p);
    assert.equal(saved.views.length,1);assert.equal(saved.watching.length,1);
    assert.equal('evil' in saved.views[0].filters,false);
  });
  await check('Invalid imports are rejected without replacing stored records',async p=>{
    await p.locator('#ranking-body .watch-toggle').first().click();
    await p.locator('#views').click();
    await p.locator('#view-name').fill('Keep me');
    await p.locator('#save-view-form button[type=submit]').click();
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
    const badJson=out+'/bad-json.json',badVersion=out+'/bad-version.json',badEmpty=out+'/bad-empty.json';
    fs.writeFileSync(badJson,'{not json');
    await p.locator('#import-views').setInputFiles(badJson);
    await expect(p.locator('#view-status')).toContainText('not valid JSON');
    fs.writeFileSync(badVersion,JSON.stringify({version:99,views:[{name:'x'}],watching:[]}));
    await p.locator('#import-views').setInputFiles(badVersion);
    await expect(p.locator('#view-status')).toContainText('Unsupported view-file version 99');
    fs.writeFileSync(badEmpty,JSON.stringify({version:1,views:[],watching:[]}));
    await p.locator('#import-views').setInputFiles(badEmpty);
    await expect(p.locator('#view-status')).toContainText('no views or watched offers');
    const saved=await store(p);
    assert.equal(saved.views.length,1);assert.equal(saved.views[0].name,'Keep me');
    await expect(p.locator('.view-list:not(.view-list-builtin) .view-row')).toHaveCount(1);
  });
  await check("The ranking star is the watchlist's only add/remove control",async p=>{
    // One watchlist (plan v2 §8.8): the header chip and the detail-dialog button
    // that duplicated the row star are gone, so adding only ever happens in the
    // row and removing un-stars the same row from the Views list.
    await p.locator('#ranking-body .model-link').first().click();
    await expect(p.locator('#modal')).toBeVisible();
    assert.equal(await p.locator('#modal-content [data-watch]').count(),0,'the detail dialog carries no second watch control');
    await p.keyboard.press('Escape');
    const star=p.locator('#ranking-body .watch-toggle').first();
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed','true');
    await openViews(p);
    await expect(p.locator('#modal #watch-count')).toHaveText('1');
    assert.equal(await p.locator('[data-apply-builtin="watching"]').count(),1);
    await closeViews(p);
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed','false');
    await openViews(p);
    assert.equal(await p.locator('[data-apply-builtin="watching"]').count(),0,'the watchlist view disappears with the last star');
    await closeViews(p);
  });
  await check('Budget presets are editable, validated and persisted per device',async p=>{
    await expect(p.locator('[data-budget]').first()).toHaveAttribute('data-budget','20');
    await p.locator('#edit-budgets').click();await expect(p.locator('#modal')).toBeVisible();
    await p.locator('#budget-form [name="budget0"]').fill('15');await p.locator('#budget-form [name="budget1"]').fill('45');
    await p.locator('#budget-form button[type=submit]').click();
    await expect(p.locator('#modal-status')).toContainText('Budget presets saved');
    await p.keyboard.press('Escape');
    await expect(p.locator('[data-budget]').first()).toHaveAttribute('data-budget','15');
    await expect(p.locator('[data-budget]').nth(1)).toHaveAttribute('data-budget','45');
    await p.locator('[data-budget]').first().click();
    await expect(p.locator('input[name="priceMax"]')).toHaveValue('15');
    await p.locator('#edit-budgets').click();
    await p.locator('#budget-form [name="budget0"]').fill('0');
    await p.locator('#budget-form button[type=submit]').click();
    await expect(p.locator('#budget-status')).toContainText('positive numbers');
    await expect(p.locator('#budget-form [name="budget0"]')).toHaveValue('0');
    await p.locator('#reset-budgets').click();
    await expect(p.locator('#modal-status')).toContainText('reset to defaults');
    await p.keyboard.press('Escape');
    await expect(p.locator('[data-budget]').first()).toHaveAttribute('data-budget','20');
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    await expect(p.locator('[data-budget]').first()).toHaveAttribute('data-budget','20');
  });
  await check('Mobile active-filter chips and per-group clears restore defaults',async p=>{
    await p.setViewportSize({width:390,height:844});
    await p.locator('#mobile-filter').click();await expect(p.locator('#filters')).toBeVisible();
    await p.locator('#search').fill('Step');await p.locator('input[name="priceMax"]').fill('50');
    await openMore(p);
    await p.locator('#provider-picker').evaluate(el=>el.open=true);
    await p.locator('[data-provider="StepFun"]').check({force:true});
    await p.locator('#scenario').selectOption('all');
    await expect(p.locator('#active-filters')).toBeVisible();
    await expect(p.locator('#active-filters .filter-chip')).toHaveCount(4);
    await p.locator('[data-clear-filter="q"]').click();
    await expect(p.locator('#search')).toHaveValue('');
    await expect(p.locator('#active-filters .filter-chip')).toHaveCount(3);
    // The Models group's own Clear replaces the old per-section provider Reset.
    await p.locator('[data-clear-group="models"]').click();
    await expect(p.locator('#provider')).toHaveText('All providers');
    await expect(p.locator('#active-filters .filter-chip')).toHaveCount(2);
    // The More group's Clear replaces the old scenario Reset.
    await p.locator('[data-clear-group="more"]').click();
    await expect(p.locator('#scenario')).toHaveValue('midpoint');
    await expect(p.locator('#active-filters .filter-chip')).toHaveCount(1);
    await expect(p.locator('#active-filters .filter-chip')).toContainText('≤ $50 / mo');
    await p.locator('[data-clear-filter="priceMax"]').click();
    await expect(p.locator('#active-filters .filter-chip')).toHaveCount(0);
    await expect(p.locator('#active-filters')).toBeHidden();
  });
  // Sole owner of the confidence-column toggle and density-state interactions.
  // Remote receipts may claim those paths only when this suite is in the run
  // set; TARGETED_REMOTE_SUITES includes it for that reason.
  await check('Ranking view menu hides columns, changes density, sticks headers and copies rows',async p=>{
    await p.addInitScript(()=>{window.__copied=[];const c=navigator.clipboard;if(c&&c.writeText)try{c.writeText=async t=>{window.__copied.push(t);};}catch{}});
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    const table=p.locator('.ranking-table');
    const openMenu=async()=>{if(!(await p.locator('#view-menu').evaluate(el=>el.open)))await p.locator('#view-menu>summary').click();};
    await expect(table.locator('thead th').nth(3)).toBeVisible();
    await openMenu();
    await p.locator('[data-column="score"]').uncheck();
    await expect(table.locator('thead th').nth(3)).toBeHidden();
    await expect(p.locator('#ranking-body tr').first().locator('td').nth(3)).toBeHidden();
    await expect(p.locator('#ranking-body tr').first().locator('td').nth(5)).toBeVisible();
    await p.locator('[data-open-data]').click();
    const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#export').click()]);
    await p.keyboard.press('Escape');
    const header=fs.readFileSync(await dl.path(),'utf8').split('\r\n')[0];
    assert.match(header,/Benchmark score/);assert.match(header,/Monthly USD/);
    await openMenu();
    await p.locator('[data-column="score"]').check();
    await expect(table.locator('thead th').nth(3)).toBeVisible();
    const compactHeight=(await p.locator('#ranking-body tr').first().boundingBox()).height;
    await openMenu();
    await p.locator('input[name="rank-density"][value="comfortable"]').check();
    const comfyHeight=(await p.locator('#ranking-body tr').first().boundingBox()).height;
    assert.ok(comfyHeight>compactHeight+6,`density ${compactHeight} -> ${comfyHeight}`);
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    await openMenu();
    await expect(p.locator('input[name="rank-density"][value="comfortable"]')).toBeChecked();
    // Rendered-only: a hidden density group must not satisfy every() vacuously.
    const density=await p.evaluate(()=>[...document.querySelectorAll('.view-menu-panel input[name="rank-density"]')].filter(el=>el.getClientRects().length).map(el=>{const r=el.getBoundingClientRect(),t=el.closest('.check-label').querySelector('span').getBoundingClientRect();return{dy:(r.top+r.height/2)-((t.top+t.bottom)/2),h:r.height};}));
    assert.ok(density.length>=2,'both rendered density radios measured: '+JSON.stringify(density));
    assert.ok(density.every(d=>Math.abs(d.dy)<=3&&d.h>0&&d.h<=24),'density radios centered on their labels: '+JSON.stringify(density));
    assert.ok((await p.locator('#ranking-body tr').first().boundingBox()).height>compactHeight+6);
    assert.equal(await table.locator('thead th').first().evaluate(el=>getComputedStyle(el).position),'sticky');
    await p.locator('#view-menu>summary').click();
    await p.locator('#ranking-body .row-copy').first().click();
    await expect(p.locator('#toast')).toContainText('Row copied');
    const copied=await p.evaluate(()=>window.__copied||[]);
    assert.equal(copied.length,1,JSON.stringify(copied));
    assert.match(copied[0],/ \| /);assert.match(copied[0],/\/mo/);
    await openMenu();await p.locator('input[name="rank-density"][value="compact"]').check();
    await openMenu();
    await p.locator('[data-column="confidence"]').uncheck();
    await expect(table.locator('thead th').nth(4)).toBeHidden();
    await expect(p.locator('#ranking-body tr').first().locator('td').nth(4)).toBeHidden();
    await openMenu();
    await p.locator('[data-column="confidence"]').check();
    await expect(table.locator('thead th').nth(4)).toBeVisible();
    // Fee, cost and tokens each own one column: their toggles must hide and
    // restore exactly that column, not a neighbour.
    for(const [column,index] of [['fee',5],['cost',6],['tokens',7]]){
      await openMenu();
      await p.locator(`[data-column="${column}"]`).uncheck();
      await expect(table.locator('thead th').nth(index)).toBeHidden();
      await expect(p.locator('#ranking-body tr').first().locator('td').nth(index)).toBeHidden();
      await openMenu();
      await p.locator(`[data-column="${column}"]`).check();
      await expect(table.locator('thead th').nth(index)).toBeVisible();
      await expect(p.locator('#ranking-body tr').first().locator('td').nth(index)).toBeVisible();
    }
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    await openMenu();
    await expect(p.locator('[data-column="confidence"]')).toBeChecked();
    // Old payloads without the key must ride the default (visible). Score hidden
    // proves the seed took effect:
    await p.evaluate(()=>localStorage.setItem('ts-ranking-view',JSON.stringify({columns:{score:false},density:'compact'})));
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    await openMenu();
    await expect(table.locator('thead th').nth(3)).toBeHidden();
    await expect(p.locator('[data-column="confidence"]')).toBeChecked();
    await expect(table.locator('thead th').nth(4)).toBeVisible();
  });
  await check('Sharing stays honest about watchlists and oversized links',async p=>{
    await p.locator('#ranking-body .watch-toggle').first().click();
    await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
    await p.evaluate(()=>{window.__copied=[];const c=navigator.clipboard;if(c&&c.writeText)try{c.writeText=async t=>{window.__copied.push(t);};}catch{}});
    await p.locator('#share').click();
    await expect(p.locator('#modal-content')).toContainText('watchlist and saved views stay on this device');
    await expect(p.locator('#modal-content')).toContainText('filters-only');
    await p.locator('#share-filters').click();
    await expect(p.locator('#share-status')).toContainText('Link copied');
    const copied=await p.evaluate(()=>window.__copied);
    assert.equal(copied.length,1,JSON.stringify(copied));
    assert.equal(copied[0],p.url());
    assert.doesNotMatch(copied[0],/watch/i);
    const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#share-watchlist').click()]);
    const exported=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
    assert.equal(exported.version,2);assert.equal(exported.watching.length,1);
    await p.keyboard.press('Escape');
    const longUrl=base+'?q='+encodeURIComponent('x'.repeat(8100));
    await p.goto(longUrl);await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-loading'));
    await p.locator('#share').click();
    await expect(p.locator('#modal-content')).toContainText('too large for a link');
    const [dl2]=await Promise.all([p.waitForEvent('download'),p.locator('#share-export').click()]);
    assert.equal(JSON.parse(fs.readFileSync(await dl2.path(),'utf8')).version,2);
    await p.keyboard.press('Escape');
  });
  await check('Ranking view menu opens inside the card below its header trigger',async p=>{
    for(const width of [390,320]){
      await p.setViewportSize({width,height:844});await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
      await p.locator('#view-menu>summary').scrollIntoViewIfNeeded();
      if(!(await p.locator('#view-menu').evaluate(el=>el.open)))await p.locator('#view-menu>summary').click();
      await expect(p.locator('.view-menu-panel')).toBeVisible();
      const m=await p.evaluate(()=>{
        const card=document.querySelector('.ranking-panel').getBoundingClientRect();
        const panel=document.querySelector('.view-menu-panel').getBoundingClientRect();
        const trigger=document.querySelector('#view-menu>summary').getBoundingClientRect();
        // Hidden density options on phones render zero rects: measure only
        // rendered labels; all five column labels must render at every width.
        const labels=[...document.querySelectorAll('.view-menu-panel .check-label span')].filter(el=>el.getClientRects().length).map(el=>el.getBoundingClientRect());
        return {card,panel,trigger,labelLefts:labels.map(r=>r.left)};
      });
      assert.ok(m.panel.left>=m.card.left-1&&m.panel.right<=m.card.right+1,JSON.stringify({width,panel:m.panel,card:m.card}));
      assert.ok(m.labelLefts.length>=5,'menu keeps its five rendered labels: '+JSON.stringify({width,labelLefts:m.labelLefts}));
      assert.ok(m.labelLefts.every(x=>x>=m.panel.left+8),JSON.stringify({width,labelLefts:m.labelLefts,panel:m.panel}));
      assert.ok(m.panel.top>=m.trigger.bottom-1,'menu opens below its header trigger: '+JSON.stringify({width,panel:m.panel,trigger:m.trigger}));
      await p.keyboard.press('Escape');
    }
  });
  await check('Opening Views does not shift the page sideways',async p=>{
    await p.setViewportSize({width:1440,height:1000});
    assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).scrollbarGutter),'stable');
    const before=await p.locator('.app-bar .app-brand').evaluate(el=>el.getBoundingClientRect().left);
    await p.locator('#views').click();
    await expect(p.locator('#modal')).toBeVisible();
    const during=await p.locator('.app-bar .app-brand').evaluate(el=>el.getBoundingClientRect().left);
    assert.ok(Math.abs(during-before)<=1,JSON.stringify({before,during}));
    await p.keyboard.press('Escape');
    await expect(p.locator('#modal')).toBeHidden();
  });
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
}finally{await browser.close()}
