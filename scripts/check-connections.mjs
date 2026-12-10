// Focused browser checks for the site's data and export connections.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,selectRows,defaults} from '../model.js';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: the cold first paint can
// take seconds on a loaded box and every navigation below pays that gate.
// Assertions are unchanged; only how long they wait for the DOM.
const slowExpect=expect.configure({timeout:20000});
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
// The rail hides four secondary filters behind one More disclosure; open it
// before driving them, exactly as a reader would.
const openMore=async p=>{const more=p.locator('#filter-more');if(!(await more.evaluate(el=>el.open))){await more.locator('> summary').click();await p.waitForTimeout(60);}};

try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/'))errors.push(`${r.status()} ${r.url()}`)});
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);
  const data=await (await context.request.get(base+'/data/points.json')).json();
  const meta=await (await context.request.get(base+'/data/meta.json')).json();
  const all=normalize(data,meta);
  const providers=await p.locator('#provider-options [data-provider]').evaluateAll(els=>els.map(e=>e.getAttribute('data-provider')));
  const pickProvider=async name=>{await p.locator('#provider-picker').evaluate(el=>el.open=true);const boxes=p.locator('#provider-options [data-provider]');const n=await boxes.count();for(let i=0;i<n;i++){const b=boxes.nth(i);if((await b.getAttribute('data-provider'))===name){if(!(await b.isChecked()))await b.check({force:true});}else if(await b.isChecked())await b.uncheck({force:true});}};
  for(const provider of providers){
    await pickProvider(provider);
    await expect(p.locator('#page-label')).toContainText(`of ${selectRows(all,{...defaults,provider}).rows.length} options`);
  }
  ok(`All ${providers.length} provider filters match the normalized data`);
  // Repeated provider parameters are OR-ed; a legacy single value stays valid.
  const [first,second]=providers.slice(0,2);
  await p.goto(base+`?provider=${encodeURIComponent(first)}&provider=${encodeURIComponent(second)}`);
  await expect(p.locator('#page-label')).toContainText(`of ${selectRows(all,{...defaults,provider:`${first},${second}`}).rows.length} options`);
  assert.deepEqual(await p.evaluate(()=>[...new URL(location.href).searchParams.getAll('provider')]),[first,second]);
  ok('Repeated provider parameters select the union and a single value stays compatible');
  for(const logo of new Set(all.map(p=>p.logo).filter(Boolean))){
    assert.equal((await context.request.get(base+'/assets/'+logo)).status(),200,logo);
  }
  for(const path of ['app.js','model.js','chart.js','styles.css','favicon.svg','data/aa-catalogue.json','data/aa-catalogue-v5.0.1.json','data/aa-catalogue-v5.0.json','data/aa-catalogue-v4.3.2.json','data/aa-catalogue-v4.3.json','data/aa-catalogue-v4.2.json','data/vals-catalogue.json'])assert.equal((await context.request.get(base+'/'+path)).status(),200,path);
  ok('Every referenced logo, runtime module and catalogue is reachable');
  await pickProvider('OpenAI');await p.locator('#search').fill('astra');
  await p.locator('#benchmark').selectOption('aa-coding-1.5');
  await p.locator('.model-link[data-detail="chatgpt_pro_20x::gpt-6-astra"]').click();
  await expect(p.locator('#modal-content')).toContainText('Codex - GPT-6 Astra');
  await expect(p.locator('#modal-content')).toContainText('3.812 billion');
  await expect(p.locator('#modal-content')).toContainText('Coding v1.5');
  await p.keyboard.press('Escape');
  // The CSV export lives in the Data dialog since the footer's eight links
  // collapsed into Methodology + Data + Device.
  await p.locator('[data-open-data]').click();
  const downloadEvent=p.waitForEvent('download');await p.locator('#export').click();const csvDownload=await downloadEvent;
  await p.keyboard.press('Escape');
  const csv=await fs.readFile(await csvDownload.path(),'utf8');
  assert.match(csv,/AA Coding Agent v1.5/);assert.match(csv,/61.645/);assert.ok(csv.includes(meta.commit));
  assert.equal(csv.split('\r\n').length,selectRows(all,{...defaults,provider:'OpenAI',q:'astra',benchmark:'aa-coding-1.5'}).rows.length+1);
  ok('Coding v1.5 details and downloaded CSV carry current configuration and provenance');
  await p.locator('#share').click();await expect(p.locator('#toast')).toContainText('View link copied');
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),p.url());
  await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new Error('Denied')}});
  await p.locator('#share').click();await expect(p.locator('#share-url')).toHaveValue(p.url());await p.keyboard.press('Escape');
  ok('Share copies the active view and offers a usable fallback when clipboard access fails');
  await p.locator('[data-open-data]').click();await p.locator('#modal-content [data-open-coverage]').click();
  const v502Event=p.waitForEvent('download');await p.getByRole('link',{name:'Download v5.0.2 catalogue'}).click();
  const v502=JSON.parse(await fs.readFile(await (await v502Event).path(),'utf8'));
  assert.equal(v502.version,'5.0.2');assert.equal(v502.models.length,meta.aaCatalogueV502Count);
  const catalogueEvent=p.waitForEvent('download');await p.getByRole('link',{name:'Download v4.3.2 catalogue'}).click();
  const catalogue=JSON.parse(await fs.readFile(await (await catalogueEvent).path(),'utf8'));
  assert.equal(catalogue.version,'4.3.2');assert.equal(catalogue.models.length,meta.aaCatalogueV432Count);
  const archiveEvent=p.waitForEvent('download');await p.getByRole('link',{name:'Download v4.3 catalogue',exact:true}).click();
  const archive=JSON.parse(await fs.readFile(await (await archiveEvent).path(),'utf8'));
  assert.equal(archive.version,'4.3');assert.equal(archive.models.length,meta.aaCatalogueV43Count);
  const valsEvent=p.waitForEvent('download');await p.getByRole('link',{name:'Download Vals.ai catalogue'}).click();
  const valsCat=JSON.parse(await fs.readFile(await (await valsEvent).path(),'utf8'));
  assert.equal(valsCat.benchmarks['vals-index-2.2'].models.length,meta.valsCatalogueCounts.valsIndexV22);await p.keyboard.press('Escape');
  ok('Catalogue download contains the selected published snapshot');
  await p.goto(base+'?provider=StepFun&q=step%203.7');await slowExpect(p.locator('.bar-row')).toHaveCount(3);
  await p.locator('.model-link[data-detail="stepfun_plus_cn::step-3.7-flash"]').click();
  await expect(p.locator('#modal-content')).toContainText('85% cached input');
  await expect(p.locator('#modal-content')).toContainText('monthly pool');await p.keyboard.press('Escape');
  ok('Step Plan displays the updated workload and monthly allowance period');
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);
  await pickProvider('Xiaomi');
  const daytime=selectRows(all,{...defaults,provider:'Xiaomi'}).rows.length;
  await expect(p.locator('#page-label')).toContainText(`of ${daytime} options`);
  await openMore(p);await p.locator('#special').check();
  const allWindows=selectRows(all,{...defaults,provider:'Xiaomi',special:true}).rows.length;
  assert.equal(allWindows-daytime,16);
  await expect(p.locator('#page-label')).toContainText(`of ${allWindows} options`);
  await p.locator('#search').fill('MiMo V2.6 Pro');
  await p.locator('.model-link[data-detail="mimo_token_lite_night::mimo-v2.6-pro"]').click();
  await expect(p.locator('#modal-content')).toContainText('00:00 to 08:00 Beijing');
  await expect(p.locator('#modal-content')).toContainText('monthly pool');await p.keyboard.press('Escape');
  ok('MiMo daytime is the default; all 16 Beijing night estimates are opt-in and explained');
  await p.goto(base);await slowExpect(p.locator('.bar-row')).toHaveCount(5);await p.locator('#bars-more').click();
  const snapshot=await p.locator('#ranking-body').textContent();const url=p.url();
  await p.route('https://api.github.com/**',route=>route.fulfill({json:{sha:'a'.repeat(40)}}));
  const changed=structuredClone(data);changed.boards.aa_coding_agent_index.name='Coding Agent Index v9.0';
  for(const candidate of [{...data,generatedAt:'2026-09-01'},changed]){
    await p.route('https://raw.githubusercontent.com/**',route=>route.fulfill({json:candidate}));
    await p.locator('#refresh').click();await expect(p.locator('#refresh')).toBeEnabled();
    await expect(p.locator('#toast')).toContainText('Could not refresh');
    assert.equal(await p.locator('#ranking-body').textContent(),snapshot);assert.equal(p.url(),url);
    await expect(p.locator('.bar-row')).toHaveCount(10);await p.unroute('https://raw.githubusercontent.com/**');
  }
  ok('Older snapshots and unknown benchmark versions preserve the loaded data and view');
  assert.deepEqual(errors,[]);ok('No page errors or failed first-party requests');
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
