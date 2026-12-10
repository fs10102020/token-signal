import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {normalize,defaults,selectRows} from '../model.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-data-refresh-check';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name);};
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(`${r.status()} ${r.url()}`);});
  const data=await (await context.request.get(base+'/data/points.json')).json();
  const meta=await (await context.request.get(base+'/data/meta.json')).json();
  const all=normalize(data,meta);
  const goto=async query=>{await p.goto(base+query);await p.locator('.bar-row').first().waitFor();};
  const detail=async id=>{await p.locator(`.model-link[data-detail="${id}"]`).click();await p.locator('#modal[open]').waitFor();return p.locator('#modal-content').textContent();};
  await goto('');
  assert.equal(data.points.length,410);assert.equal(meta.commit,'e525d84760f85eb3008184eb251a4663321d9f0a');
  assert.equal(Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]),selectRows(all,defaults).rows.length);
  await p.locator('[data-open-data]').click();await p.locator('#modal-content [data-open-coverage]').click();assert.match(await p.locator('#modal-content').textContent(),/45 \/ 97 model families/);await p.keyboard.press('Escape');
  ok('Published snapshot has 410 entries and 45/97 reviewed model-family coverage on the default v5.0.2');
  await goto('?provider=Factory');await p.waitForFunction(()=>!/Loading/.test(document.querySelector('#page-label').textContent));assert.equal(Number((await p.locator('#page-label').textContent()).match(/of (\d+) options/)[1]),28);
  const factoryText=await detail('droid_max::gpt-6-luna');
  assert.match(factoryText,/not a direct measurement/);assert.match(factoryText,/Anthropic workload/);
  assert.match(factoryText,/30-day rolling/);assert.match(factoryText,/cannot be added/);
  await p.keyboard.press('Escape');
  ok('Factory filter and details distinguish the shared seller pool from model developers');
  await goto('?provider=Factory&q=Mistral');
  const img=p.locator('.provider-mark img');await img.waitFor();
  const decoded=await img.evaluate(i=>new Promise(resolve=>{const done=()=>resolve(i.isConnected&&i.complete&&i.naturalWidth>0);if(i.complete){done();return;}i.addEventListener('load',done,{once:true});i.addEventListener('error',done,{once:true});}));
  assert.ok(decoded,'provider mark image should decode over the network');
  assert.match(await detail('droid_max::mistral-medium-3.5'),/Mistral Medium 3.5/);
  await p.keyboard.press('Escape');
  ok('New Mistral artwork decodes and its exact AA configuration is reachable');
  await goto('?provider=OpenAI&q=6.1');
  const solText=await detail('chatgpt_plus::gpt-6.1-sol');
  assert.match(solText,/870 million/);assert.match(solText,/cause is unresolved/);assert.match(solText,/GPT-6.1 Sol \(Max\)/);
  await p.keyboard.press('Escape');
  ok('GPT-6.1 Sol details carry reviewed score, normalized allowance and source caveat');
  await goto('?provider=MiniMax&q=MiniMax%20M%20Plan%20Go');
  const annualId='minimax_m_plan_go_cn_annual::minimax-m3.1-flash-preview';
  assert.match(await p.locator(`.model-link[data-detail="${annualId}"]`).textContent(),/Annual prepayment/);
  const annualText=await detail(annualId);
  assert.match(annualText,/CNY 490 upfront/);assert.match(annualText,/Monthly equivalent/);
  assert.match(annualText,/not workload-normalized/);assert.match(annualText,/Provisional China/);
  assert.match(annualText,/No exact reviewed AA Intelligence configuration/);await p.keyboard.press('Escape');
  await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();
  await p.locator('#open-compare').click();
  const comparison=await p.locator('#modal-content').textContent();
  assert.match(comparison,/CNY 490 upfront; annual price \/ 12/);assert.match(comparison,/Workload basis/);assert.match(comparison,/Evidence date/);
  await p.keyboard.press('Escape');
  await p.locator('[data-open-data]').click();
  const event=p.waitForEvent('download');await p.locator('#export').click();
  await p.keyboard.press('Escape');
  const csv=await fs.readFile(await (await event).path(),'utf8');
  assert.match(csv,/Annual prepayment/);assert.match(csv,/not workload-normalized/);assert.match(csv,/[",]490[",]/);
  assert.ok(csv.includes(meta.commit)&&csv.includes('Allowance evidence date')&&csv.includes('Model developer'));
  ok('Annual billing, raw estimates and evidence survive ranking, details, comparison and CSV');
  const added=all.filter(x=>meta.pricingUpdateNotes.addedIds.includes(x.id));
  assert.equal(added.length,13);
  for(const row of added){
    await goto('?'+new URLSearchParams({provider:row.vendor,q:row.display,special:'1',scenario:'all'}));
    const text=await detail(row.id);
    assert.ok(text.includes(row.display),row.id);assert.ok(text.includes(row.data_date),row.id+' evidence date');
    assert.doesNotMatch(text,/Eligibility not yet reviewed|NaN|Infinity/);await p.keyboard.press('Escape');
  }
  ok(`All ${added.length} added offer details retain evidence dates and valid values`);
  for(const [id,query,checksFor] of [
    ['opendesign_go::deepseek-v4.1-flash','?provider=OpenDesign&q=DeepSeek%20V4.1%20Flash',['OpenDesign','OpenDesign Go','monthly pool','Standard workload: 97% cached input, 2.5% fresh input, 0.5% output.','2026-11-23']],
    ['aliyun_token_lite_cn::qwen4-max','?provider=Alibaba&q=Qwen4%20Max',['Alibaba','Alibaba Cloud Bailian Token Plan Lite','monthly pool','China plan','Standard workload: 97% cached input, 2.5% fresh input, 0.5% output.','2026-11-16']],
    ['google_ai_pro_us::gemini-4-neon','?provider=Google&q=Gemini%204%20Neon',['Google','Google AI Pro','four weeks','Gemini workload: 90% cache reads, 9.5% fresh input, 0.5% output.','2026-11-20']],
  ]){
    await goto(query);
    await detail(id);
    const fullModal=await p.locator('#modal').textContent();
    for(const needle of checksFor)assert.ok(fullModal.includes(needle),`${id} missing ${needle}`);
    assert.doesNotMatch(fullModal,/Eligibility not yet reviewed|NaN|Infinity/);
    await p.keyboard.press('Escape');
  }
  ok('e525d84 OpenDesign Go, Alibaba Bailian Token Plan and gemini workload details display expected provider, period and basis');
  for(const width of [320,390,820,1440])for(const theme of ['light','dark']){
    await p.setViewportSize({width,height:width<761?844:1000});
    await goto('?provider=MiniMax&q=MiniMax%20M%20Plan%20Go');
    await p.locator('#theme-mode').selectOption(theme);
    await detail(annualId);
    assert.ok(await p.locator('#close-modal').isVisible());
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await p.locator('#modal-content').evaluate(e=>e.scrollWidth<=e.clientWidth));
    await p.screenshot({path:path.join(out,`annual-${width}-${theme}.png`),fullPage:true});
    await p.keyboard.press('Escape');
  }
  ok('Annual details fit phone, tablet and desktop in both themes with reachable Close');
  await p.setViewportSize({width:1440,height:1000});await goto('?q=deepseek&api=1');
  const apiId='deepseek_v41_flash_offpeak::deepseek-v4.1-flash';
  await p.locator(`.point[data-point="${apiId}"]`).focus();await p.keyboard.press('Enter');
  await p.locator('#modal[open]').waitFor();
  if(await p.locator('.overlap-list').isVisible())await p.locator(`.overlap-list [data-detail="${apiId}"]`).click();
  const apiText=await p.locator('#modal-content').textContent();
  assert.match(apiText,/Metered API reference/);assert.match(apiText,/Source evidence: 2026-09-10 \(official\)/);
  assert.doesNotMatch(apiText,/Allowance evidence:/);await p.keyboard.press('Escape');
  ok('API evidence dates describe the pricing source rather than a measured allowance');
  await goto('');
  await p.locator('[data-open-method]').first().click();
  assert.match(await p.locator('#modal-content').textContent(),/SHA-256 verified at load/);
  await p.keyboard.press('Escape');
  ok('Methodology reports the SHA-256-verified bundled revision');
  // A tampered manifest must block first render with the specific failure message.
  {
    const tampered=await browser.newContext({viewport:{width:1440,height:1000}});
    const tp=await tampered.newPage();tp.on('pageerror',()=>{});
    await tp.route('**/data/integrity.json',route=>route.fulfill({json:{generatedAt:'x',algorithm:'sha256',files:{'data/points.json':'0'.repeat(64),'data/meta.json':'0'.repeat(64)}}}));
    await tp.goto(base);
    await tp.locator('#load-status').waitFor({state:'visible'});
    assert.match(await tp.locator('#load-status').textContent(),/did not match its integrity manifest/);
    assert.equal(await tp.locator('#ranking-body tr').count(),0);
    await tampered.close();
  }
  ok('Tampered bundled data fails integrity verification with a useful message and no ranking');
  // A transient failure must offer an in-place retry that recovers the page.
  {
    const flaky=await browser.newContext({viewport:{width:1440,height:1000}});
    const fp=await flaky.newPage();fp.on('pageerror',()=>{});
    let first=true;
    await fp.route('**/data/points.json',route=>{if(first){first=false;route.abort();}else route.continue();});
    await fp.goto(base);
    const retry=fp.locator('#load-retry');await retry.waitFor({timeout:15000});
    assert.equal(await retry.isVisible(),true,'retry button is visible');
    assert.equal(await fp.locator('#load-status').isVisible(),true,'the alert region shows the failure');
    await retry.click();
    await fp.locator('.bar-row').first().waitFor({timeout:20000});
    assert.ok(await fp.locator('#ranking-body tr').count()>0,'ranking recovered after retry');
    await flaky.close();
  }
  ok('A transient data failure offers an in-place retry that recovers the ranking');
  // M2 regression: the integrity hash must cover the bytes that render, so each
  // bundled data file is fetched exactly once per cold load (hash the buffer).
  {
    const cold=await browser.newContext({viewport:{width:1440,height:1000}});
    const cp=await cold.newPage();cp.on('pageerror',()=>{});
    const counts={points:0,meta:0};
    cp.on('request',r=>{
      const pathname=new URL(r.url()).pathname;
      if(pathname==='/data/points.json')counts.points++;
      if(pathname==='/data/meta.json')counts.meta++;
    });
    await cp.goto(base);
    await cp.locator('.bar-row').first().waitFor({timeout:30000});
    assert.equal(counts.points,1,`points.json fetched ${counts.points} times per cold load (want 1)`);
    assert.equal(counts.meta,1,`meta.json fetched ${counts.meta} times per cold load (want 1)`);
    await cold.close();
  }
  ok('Bundled points and meta are fetched exactly once per cold load');
  assert.deepEqual(errors,[]);ok('No page errors or failed first-party assets');
  await fs.writeFile(path.join(out,'results.json'),JSON.stringify({base,checks,errors,detailCases:added.length,responsiveCases:8},null,2));
}finally{await browser.close();}
