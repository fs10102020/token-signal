// i18n regressions: the language picker flips the document language (persisted
// through localStorage and the ?lang= URL state), all twelve shipped locales
// are present with an identical key set, every data-i18n hook on the page
// resolves to a key that exists in EVERY locale, zh mode renders Chinese on
// every surface (incl. 亿/万 token units and CN plan names), ar/ur flip the
// document to RTL, and nothing breaks the phone layout at 390px.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {messages, LANGS} from '../i18n.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-i18n';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[],failures=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
// The shipped locale set: every entry must exist in the dictionary with an
// identical key set, and LANGS must carry exactly these locales.
const REQUIRED_LANGS=['en','zh-CN','es','hi','ar','bn','pt-BR','ru','ur','id','de','ja'];
const enKeys=Object.keys(messages.en);
async function check(name,run){
  const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(`${name}: ${e.message}`));
  p.on('console',m=>{if(m.type()==='error')errors.push(`${name}: console ${m.text()}`)});
  try{await p.goto(base);await p.waitForSelector('.bar-row');await run(p);ok(name);}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message);}
  finally{await context.close();}
}
const zh=p=>p.locator('#lang-mode').selectOption('zh-CN');
const hasCJK=s=>/[\u4e00-\u9fff]/.test(s||'');

try{
  // 1. Dictionary integrity + every hook on the page resolves in every locale.
  await check('all twelve locales carry identical key sets and every page hook resolves',async p=>{
    assert.deepEqual([...LANGS].sort(),[...REQUIRED_LANGS].sort(),'LANGS carries exactly the shipped locale set');
    for(const locale of REQUIRED_LANGS){
      assert.ok(messages[locale],`${locale} dictionary is missing`);
      assert.deepEqual(Object.keys(messages[locale]).sort(),[...enKeys].sort(),`${locale} key parity`);
      for(const key of enKeys)assert.ok(messages[locale][key].length,`${locale}.${key} is empty`);
    }
    const hooks=await p.evaluate(()=>{
      const out=[];
      for(const el of document.querySelectorAll('[data-i18n],[data-i18n-aria-label],[data-i18n-title],[data-i18n-placeholder],[data-i18n-label],[data-i18n-content]')){
        for(const attr of ['data-i18n','data-i18n-aria-label','data-i18n-title','data-i18n-placeholder','data-i18n-label','data-i18n-content'])if(el.hasAttribute(attr))out.push(el.getAttribute(attr));
      }
      return out;
    });
    assert.ok(hooks.length>60,`expected the static shell to carry every hook, got ${hooks.length}`);
    const unknown=hooks.filter(key=>!Object.prototype.hasOwnProperty.call(messages.en,key));
    assert.deepEqual(unknown,[],'hooks must map to real keys');
    // No hook may still render its own key text (a missing translation).
    const leaked=await p.evaluate(()=>[...document.querySelectorAll('[data-i18n]')].filter(el=>el.textContent===el.dataset.i18n).map(el=>el.dataset.i18n));
    assert.deepEqual(leaked,[],'no element may render its raw i18n key');
  });

  // 2. Toggle flips htmlLang + document title, persists to localStorage and the URL, and round-trips.
  await check('toggle flips html lang, persists and round-trips through ?lang=',async p=>{
    assert.equal(await p.locator('html').getAttribute('lang'),'en','default locale is en');
    assert.equal(await p.evaluate(()=>localStorage.getItem('ts-lang')),'en','resolved default is persisted');
    assert.equal(await p.locator('.toolbar .button').first().textContent(),'Filters');
    await zh(p);
    await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    assert.equal(await p.locator('html').getAttribute('lang'),'zh-CN');
    assert.match(await p.title(),/明码标价/,'document title follows the locale');
    assert.equal(await p.evaluate(()=>localStorage.getItem('ts-lang')),'zh-CN');
    assert.match(p.url(),/[?&]lang=zh-CN/,'the share URL carries the locale');
    assert.equal(await p.locator('.toolbar .button').first().textContent(),'筛选');
    await p.reload();await p.waitForSelector('.bar-row');
    assert.equal(await p.locator('html').getAttribute('lang'),'zh-CN','reload keeps the persisted locale');
    await p.goto(`${base}?lang=zh-CN&priceMax=20`);await p.waitForSelector('.bar-row');
    assert.equal(await p.locator('html').getAttribute('lang'),'zh-CN','shared view URL applies zh');
    assert.match(await p.locator('#page-number').textContent(),/^1 \/ \d+$/,'pagination survives the shared zh view');
    // A bare URL without ?lang= falls back to the stored preference.
    await p.goto(base);await p.waitForSelector('.bar-row');
    assert.equal(await p.locator('html').getAttribute('lang'),'zh-CN','stored preference survives a bare URL');
    // Unknown locales are rejected like other URL state.
    await p.goto(`${base}?lang=fr`);await p.waitForSelector('.bar-row');
    assert.equal(await p.locator('html').getAttribute('lang'),'en','unknown locale falls back to en');
    // Toggling back cleans the URL and the stored value.
    await zh(p);await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    await p.locator('#lang-mode').selectOption('en');await p.waitForFunction(()=>document.documentElement.lang==='en');
    assert.ok(!/[?&]lang=/.test(p.url()),'en drops the lang parameter');
    assert.equal(await p.evaluate(()=>localStorage.getItem('ts-lang')),'en');
    assert.equal(await p.locator('.toolbar .button').first().textContent(),'Filters');
  });

  // 3. zh mode translates every surface incl. yi/wan token units and CN plan names.
  await check('zh mode renders Chinese on every surface with 亿/万 token units',async p=>{
    await zh(p);await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    assert.equal(await p.locator('.ranking-heading h2').textContent(),'价值排行');
    assert.equal(await p.locator('.efficiency-panel h2').textContent(),'Token 额度');
    assert.ok((await p.locator('#chart-title').textContent()).includes('与成本'),'chart title zh');
    assert.equal(await p.locator('.fee-band').first().textContent(),'全部费用');
    assert.ok(hasCJK(await p.locator('.site-footer').textContent()),'footer zh');
    assert.ok(hasCJK(await p.locator('.checks').textContent()),'filter checks zh');
    assert.ok(hasCJK(await p.locator('#sort').locator('option').first().textContent()),'sort options zh');
    assert.ok(hasCJK(await p.locator('#benchmark option').first().textContent()),'benchmark options zh');
    // Token counts use the upstream yi/wan units; CN plan names stay native.
    const allowanceTokens=await p.locator('#ranking-body .allowance-text').first().textContent();
    assert.ok(/[\d.]+(亿|万)/.test(allowanceTokens),`zh allowance uses 亿/万, got "${allowanceTokens}"`);
    // CN plan names keep their native text (e.g. the Kimi membership tiers).
    await p.locator('#search').fill('Kimi');
    try{
      await p.waitForFunction(()=>document.querySelectorAll('#ranking-body tr').length>0&&/Kimi/.test(document.querySelector('#ranking-body').textContent),null,{timeout:8000});
    }catch{
      const diag=await p.evaluate(()=>({url:location.href,lang:document.documentElement.lang,rows:document.querySelectorAll('#ranking-body tr').length,q:document.querySelector('#search')?.value,body:document.querySelector('#ranking-body')?.textContent.slice(0,120)}));
      throw new Error(`Kimi search did not land: ${JSON.stringify(diag)}`);
    }
    const zhPlans=await p.locator('#ranking-body .model-sub').allTextContents();
    assert.ok(zhPlans.some(s=>s.includes('会员')),`CN plan names render natively: ${zhPlans.slice(0,4).join(' | ')}`);
    await p.locator('#search').fill('');
    await p.waitForSelector('.bar-row');
    // Dialogs follow the locale.
    await p.locator('[data-open-method]').first().click();
    await p.locator('#modal').waitFor({state:'visible'});
    assert.ok(hasCJK(await p.locator('#modal-content h2').textContent()),'methodology dialog zh');
    await p.keyboard.press('Escape');
    await p.locator('[data-open-glossary]').first().click();
    await p.locator('#modal').waitFor({state:'visible'});
    assert.equal(await p.locator('#modal-content h2').textContent(),'术语表');
    await p.keyboard.press('Escape');
    // Empty state follows the locale.
    await p.goto(`${base}?lang=zh-CN&priceMin=59999`);await p.waitForSelector('#empty-state:not([hidden])');
    assert.match(await p.locator('#empty-text').textContent(),/[\u4e00-\u9fff]/,'empty-state copy zh');
    // Announcement region speaks the locale (it stays silent until an interaction by design).
    await p.goto(`${base}?lang=zh-CN`);await p.waitForSelector('.bar-row');
    await p.locator('#sort').selectOption('monthly');
    await p.waitForFunction(()=>/[\u4e00-\u9fff]/.test(document.querySelector('#results-status').textContent));
    assert.ok(/[\u4e00-\u9fff]/.test(await p.locator('#page-label').textContent()),'page label zh');
  });

  // 4. Phone layout in zh mode: no horizontal breakage, all regions live at 390px.
  await check('zh mode keeps the 390px layout intact',async p=>{
    await zh(p);await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    for(const width of [390,760]){
      await p.setViewportSize({width,height:844});
      const overflow=await p.evaluate(()=>({doc:document.documentElement.scrollWidth,view:innerWidth}));
      assert.ok(overflow.doc<=overflow.view+1,`horizontal overflow at ${width}px: ${JSON.stringify(overflow)}`);
      assert.equal(await p.locator('.ranking-heading h2').isVisible(),true);
      assert.equal(await p.locator('#ranking-body tr').first().isVisible(),true);
      const label=await p.locator('#ranking-body tr').first().locator('td:nth-child(4)').evaluate(el=>getComputedStyle(el,'::before').content);
      assert.ok(/智能指数|编程得分|智能体得分|竞技场得分/.test(label),`mobile score label zh: ${label}`);
    }
    await p.setViewportSize({width:390,height:844});
    const lang=await p.locator('#lang-mode');
    await lang.scrollIntoViewIfNeeded();
    await lang.selectOption('en');
    await p.waitForFunction(()=>document.documentElement.lang==='en');
    const label=await p.locator('#ranking-body tr').first().locator('td:nth-child(4)').evaluate(el=>getComputedStyle(el,'::before').content);
    assert.ok(label.includes('INTELLIGENCE'),`en label restored: ${label}`);
  });

  // 5. RTL locales flip the document direction; an LTR locale does not stay rtl.
  await check('ar and ur flip the document to rtl and LTR locales stay ltr',async p=>{
    assert.equal(await p.locator('#lang-mode option[value="ar"]').count(),1,'the ar picker option exists');
    assert.equal(await p.locator('#lang-mode option[value="ur"]').count(),1,'the ur picker option exists');
    for(const code of ['ar','ur']){
      await p.locator('#lang-mode').selectOption(code);
      await p.waitForFunction(c=>document.documentElement.lang===c,code);
      assert.equal(await p.locator('html').getAttribute('dir'),'rtl',`${code} sets dir=rtl`);
      assert.ok(/[\u0600-\u06ff]/.test(await p.locator('.site-footer').textContent()),`${code} renders its own script`);
    }
    await p.locator('#lang-mode').selectOption('de');
    await p.waitForFunction(()=>document.documentElement.lang==='de');
    assert.notEqual(await p.locator('html').getAttribute('dir'),'rtl','an LTR locale must not render rtl');
    assert.match(await p.locator('#lang-mode option:checked').textContent(),/Deutsch/,'picker shows the endonym');
  });

  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({base,checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({checks:checks.length,failures:failures.length,errors:errors.length}));
}finally{await browser.close()}
