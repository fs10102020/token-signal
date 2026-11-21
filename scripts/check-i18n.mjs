// i18n regressions: the language picker flips the document language (persisted
// through localStorage and the ?lang= URL state), all twelve shipped locales
// are present with an identical base key set (ru additionally carries the
// `*Few` plural forms), every data-i18n hook on the page
// resolves to a key that exists in EVERY locale, zh mode renders Chinese on
// every surface (incl. 亿/万 token units and CN plan names), ar/ur flip the
// document to RTL and keep their Tier-1 mirrored geometry (glyph gutters,
// chevrons, menus, direction-aware strip panning, the ltr-pinned plot), and
// all twelve locales keep their dictionary-driven phone card labels and
// geometry at 390px (including a de coding-board probe).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {messages, LANGS} from '../i18n-all.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-i18n';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[],failures=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
// The shipped locale set: every entry must exist in the dictionary with an
// identical base key set (plus the ru-only `*Few` plural forms), and LANGS must
// carry exactly these locales.
const REQUIRED_LANGS=['en','zh-CN','es','hi','ar','bn','pt-BR','ru','ur','id','de','ja'];
const enKeys=Object.keys(messages.en);
const baseKeys=enKeys.filter(key=>!key.endsWith('Few'));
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
// The per-locale chunks: an English first paint must not download any of them,
// a switch must fetch exactly the one it needs, and a chunk that cannot be
// fetched must fall back to English instead of leaving the page untranslated.
// The service worker is blocked here so the chunk request is the page's own:
// the SW path is covered by tests/sw.test.mjs.
async function lazyCheck(name,run,{block=[]}={}){
  const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark',serviceWorkers:'block'});
  const p=await context.newPage();
  const requested=[],consoleErrors=[];
  p.on('request',r=>{const u=new URL(r.url());if(u.origin===new URL(base).origin&&/^\/i18n\/[^/]+\.js$/.test(u.pathname))requested.push(u.pathname);});
  p.on('pageerror',e=>errors.push(`${name}: ${e.message}`));
  p.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
  if(block.length)await p.route(u=>block.includes(new URL(u).pathname),route=>route.abort('failed'));
  try{await run(p,requested,consoleErrors);ok(name);}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message);}
  finally{await context.close();}
}
// The four phone-card labels a ranking row must carry for a locale. Every one
// is the dictionary's own label in sentence case — no uppercase transform, and
// no English-only short strings.
const cardLabel=(locale,n)=>{
  const dict=messages[locale];
  if(n===4)return dict['scoreLabel.intelligence'];
  if(n===5)return dict['th.confidence'];
  if(n===6)return dict['th.fee'];
  return dict['th.cost'];
};

try{
  // 1. Dictionary integrity + every hook on the page resolves in every locale.
  await check('all twelve locales carry identical key sets and every page hook resolves',async p=>{
    assert.deepEqual([...LANGS].sort(),[...REQUIRED_LANGS].sort(),'LANGS carries exactly the shipped locale set');
    for(const locale of REQUIRED_LANGS){
      assert.ok(messages[locale],`${locale} dictionary is missing`);
      const localeKeys=Object.keys(messages[locale]);
      assert.deepEqual(localeKeys.filter(key=>!key.endsWith('Few')).sort(),[...baseKeys].sort(),`${locale} key parity`);
      if(locale==='ru')for(const key of enKeys.filter(key=>key.endsWith('Plural')))assert.ok(messages.ru[key.slice(0,-'Plural'.length)+'Few'],`ru ${key} needs a Few form`);
      else assert.deepEqual(localeKeys.filter(key=>key.endsWith('Few')),[],`${locale} carries no ru-only Few keys`);
      for(const key of baseKeys)assert.ok(messages[locale][key].length,`${locale}.${key} is empty`);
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
    // The active-filter group and both pre-render loading placeholders are
    // dictionary-backed, so a stored non-English locale localizes them during
    // boot instead of leaving first-paint English behind.
    const shell=await p.evaluate(()=>({
      activeLabel:document.querySelector('#active-filters')?.getAttribute('aria-label'),
      activeHook:document.querySelector('#active-filters')?.getAttribute('data-i18n-aria-label'),
      pageHook:document.querySelector('#page-label')?.getAttribute('data-i18n'),
      mobileHook:document.querySelector('#mobile-summary-line')?.getAttribute('data-i18n')
    }));
    assert.equal(shell.activeHook,'filter.activeAria','the active-filter group name has a dictionary hook');
    assert.equal(shell.activeLabel,messages.en['filter.activeAria'],'the active-filter group is named in en');
    assert.equal(shell.pageHook,'load.loading','the pagination loading label has a dictionary hook');
    assert.equal(shell.mobileHook,'summary.loading','the mobile summary loading label has a dictionary hook');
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
    assert.equal(await p.locator('.ranking-heading h2').textContent(),'排行');
    assert.equal(await p.locator('.efficiency-panel h2').textContent(),messages['zh-CN']['allowance.title']);
    assert.ok((await p.locator('#chart-title').textContent()).includes('与成本'),'chart title zh');
    // The fee-band chip row is gone; the usage control is the panel's new zh
    // surface, and the group legends are the rail's.
    assert.equal(await p.locator('.usage-head>label').textContent(),'额度使用比例');
    assert.deepEqual(await p.locator('#filter-form legend.filter-group-head').allTextContents(),['预算','模型','分数']);
    assert.ok(hasCJK(await p.locator('.site-footer').textContent()),'footer zh');
    // Two filter groups carry `.checks` now (Models and More); each must be zh.
    const checkGroups=await p.locator('.checks').allTextContents();
    assert.ok(checkGroups.length>=2,`expected the split filter groups, got ${checkGroups.length}`);
    for(const group of checkGroups)assert.ok(hasCJK(group),'filter checks zh');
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
    await p.locator('footer [data-open-glossary]').click();
    await p.locator('#modal').waitFor({state:'visible'});
    assert.ok(hasCJK(await p.locator('#modal-content h2').textContent()),'glossary dialog zh');
    assert.ok(hasCJK(await p.locator('#modal-content .method-box h3').first().textContent()),'glossary terms zh');
    await p.keyboard.press('Escape');
    // Empty state follows the locale.
    await p.goto(`${base}?lang=zh-CN&priceMin=59999`);await p.waitForSelector('#empty-state:not([hidden])');
    assert.match(await p.locator('#empty-text').textContent(),/[\u4e00-\u9fff]/,'empty-state copy zh');
    assert.equal(await p.locator('#active-filters').getAttribute('aria-label'),messages['zh-CN']['filter.activeAria'],'active-filter group name zh');
    // Announcement region speaks the locale (it stays silent until an interaction by design).
    await p.goto(`${base}?lang=zh-CN`);await p.waitForSelector('.bar-row');
    await p.locator('#sort').selectOption('monthly');
    await p.waitForFunction(()=>/[\u4e00-\u9fff]/.test(document.querySelector('#results-status').textContent));
    assert.ok(/[\u4e00-\u9fff]/.test(await p.locator('#page-label').textContent()),'page label zh');
  });

  // 4. Phone cards at 390px: every shipped locale renders its own four :before
  //    labels with no horizontal breakage, and switching locales restores the
  //    English labels. (zh at 760px keeps the old tablet-edge guarantee.)
  await check('all twelve locales keep the 390px phone card labels and geometry',async p=>{
    await p.setViewportSize({width:390,height:844});
    for(const locale of REQUIRED_LANGS){
      await p.locator('#lang-mode').selectOption(locale);
      await p.waitForFunction(l=>document.documentElement.lang===l,locale);
      await p.waitForSelector('#ranking-body tr');
      assert.equal(await p.locator('.ranking-heading h2').isVisible(),true,`${locale}: ranking heading visible at 390px`);
      assert.equal(await p.locator('#ranking-body tr').first().isVisible(),true,`${locale}: first ranking row visible at 390px`);
      const view=await p.evaluate(()=>{
        const row=document.querySelector('#ranking-body tr');
        return{
          doc:document.documentElement.scrollWidth,vw:innerWidth,
          cells:[4,5,6,7].map(n=>{
            const td=row.querySelector(`td:nth-child(${n})`),r=td.getBoundingClientRect();
            return{n,label:getComputedStyle(td,'::before').content,left:r.left,right:r.right,scroll:td.scrollWidth,client:td.clientWidth};
          })
        };
      });
      assert.ok(view.doc<=view.vw+1,`${locale}: horizontal overflow at 390px: ${JSON.stringify(view)}`);
      assert.equal(view.cells.length,4,`${locale}: four phone card labels`);
      for(const cell of view.cells){
        const want=cardLabel(locale,cell.n);
        assert.ok(cell.label.includes(want),`${locale} td${cell.n} label "${cell.label}" must be "${want}"`);
        assert.ok(cell.left>=-0.5&&cell.right<=view.vw+0.5,`${locale} td${cell.n} stays inside the viewport: ${JSON.stringify(cell)}`);
        assert.ok(cell.scroll<=cell.client+1,`${locale} td${cell.n} content fits its cell: ${JSON.stringify(cell)}`);
      }
    }
    await p.locator('#lang-mode').selectOption('zh-CN');
    await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    await p.setViewportSize({width:760,height:844});
    const zhView=await p.evaluate(()=>({doc:document.documentElement.scrollWidth,vw:innerWidth,label:getComputedStyle(document.querySelector('#ranking-body tr td:nth-child(4)'),'::before').content}));
    assert.ok(zhView.doc<=zhView.vw+1,`zh 760px overflow: ${JSON.stringify(zhView)}`);
    assert.ok(zhView.label.includes(cardLabel('zh-CN',4)),`zh 760px score label: ${zhView.label}`);
    await p.setViewportSize({width:390,height:844});
    await p.locator('#lang-mode').scrollIntoViewIfNeeded();
    await p.locator('#lang-mode').selectOption('en');
    await p.waitForFunction(()=>document.documentElement.lang==='en');
    const enLabel=await p.evaluate(()=>getComputedStyle(document.querySelector('#ranking-body tr td:nth-child(4)'),'::before').content);
    assert.ok(enLabel.includes(cardLabel('en',4)),`en label restored: ${enLabel}`);
  });

  // 4b. The de coding board probe: a non-default score kind in a non-English
  //     locale keeps its own dictionary label and still fits the phone card.
  await check('de coding board labels its phone card from the German dictionary',async p=>{
    await p.goto(`${base}?lang=de&benchmark=board-aa-coding-agent`);
    await p.waitForFunction(()=>document.documentElement.lang==='de');
    await p.waitForSelector('#ranking-body tr');
    await p.setViewportSize({width:390,height:844});
    const probe=await p.evaluate(()=>{
      const row=document.querySelector('#ranking-body tr'),td=row.querySelector('td:nth-child(4)'),r=td.getBoundingClientRect();
      return{attr:td.getAttribute('data-card-label'),label:getComputedStyle(td,'::before').content,doc:document.documentElement.scrollWidth,vw:innerWidth,left:r.left,right:r.right,scroll:td.scrollWidth,client:td.clientWidth,header:document.querySelector('#score-column').textContent};
    });
    const want=messages.de['scoreLabel.coding'];
    assert.equal(probe.attr,want,`de coding board data-card-label: ${JSON.stringify(probe)}`);
    assert.ok(probe.label.includes(want),`de coding board :before label: ${JSON.stringify(probe)}`);
    assert.equal(probe.header,messages.de['th.scoreCoding'],'de coding board desktop header');
    assert.ok(probe.doc<=probe.vw+1,`de coding board horizontal overflow: ${JSON.stringify(probe)}`);
    assert.ok(probe.left>=-0.5&&probe.right<=probe.vw+0.5,`de coding board label cell stays inside the viewport: ${JSON.stringify(probe)}`);
    assert.ok(probe.scroll<=probe.client+1,`de coding board label fits its cell: ${JSON.stringify(probe)}`);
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

  // 6. ar/ur mirror the Tier-1 chrome: glyph gutters ride the inline-start edge,
  //    pagination chevrons flip, the view-menu opens fully on-screen, the hero
  //    toolbar keeps clear of the rtl-start title, and the phone card mirrors
  //    its compare box to the inline-start half.
  await check('ar/ur mirror glyph gutters, chevrons, view-menu and heading chrome',async p=>{
    const glyphSide=()=>p.evaluate(()=>{const i=document.querySelector('.search-field>.icon').getBoundingClientRect(),s=document.querySelector('#search').getBoundingClientRect();return i.x+i.width/2<s.x+s.width/2?'left':'right';});
    assert.equal(await glyphSide(),'left','en places the search glyph on the inline-start (left) edge');
    for(const code of ['ar','ur']){
      await p.goto(`${base}?lang=${code}`);await p.waitForSelector('.bar-row');
      await p.waitForFunction(c=>document.documentElement.lang===c,code);
      assert.equal(await p.locator('html').getAttribute('dir'),'rtl',`${code} flips the document to rtl`);
      assert.equal(await glyphSide(),'right',`${code} search glyph rides the inline-start (right) edge`);
      const chev=await p.evaluate(()=>{const t=id=>getComputedStyle(document.querySelector(id+' .icon')).transform,x=id=>document.querySelector(id).getBoundingClientRect().x;return{prevT:t('#prev'),nextT:t('#next'),prevX:x('#prev'),nextX:x('#next')};});
      assert.equal(chev.prevT,'none',`${code} #prev chevron unflips for rtl: ${chev.prevT}`);
      assert.notEqual(chev.nextT,'none',`${code} #next chevron flips for rtl: ${chev.nextT}`);
      assert.ok(chev.prevX>chev.nextX,`${code} pagination order mirrors (prev inline-start of next): ${JSON.stringify(chev)}`);
      await p.locator('#view-menu summary').click();
      await p.waitForSelector('#view-menu[open]');
      const vm=await p.evaluate(()=>{const r=document.querySelector('.view-menu-panel').getBoundingClientRect();return{x:+r.x.toFixed(1),right:+r.right.toFixed(1),vw:innerWidth};});
      assert.ok(vm.x>=-0.5&&vm.right<=vm.vw+0.5,`${code} view-menu panel opens fully on-screen: ${JSON.stringify(vm)}`);
      await p.locator('#view-menu summary').click();
      await p.waitForFunction(()=>!document.querySelector('#view-menu').open);
      const head=await p.evaluate(()=>{const h=document.querySelector('.app-bar .app-brand')?.getBoundingClientRect(),t=document.querySelector('.app-bar .toolbar')?.getBoundingClientRect();if(!h||!t)return null;return{overlap:!(h.right<=t.left||t.right<=h.left||h.bottom<=t.top||t.bottom<=h.top)};});
      assert.notEqual(head,null,`${code} hero brand and toolbar render at 1440`);
      assert.ok(!head.overlap,`${code} hero toolbar stays clear of the title: ${JSON.stringify(head)}`);
      await p.setViewportSize({width:390,height:844});
      const phone=await p.evaluate(()=>{const row=document.querySelector('#ranking-body tr').getBoundingClientRect(),box=document.querySelector('#ranking-body td:nth-child(1)').getBoundingClientRect();return{doc:document.documentElement.scrollWidth,vw:innerWidth,boxMid:box.x+box.width/2,rowMid:row.x+row.width/2};});
      assert.ok(phone.doc<=phone.vw+1,`${code} no horizontal overflow at 390: ${JSON.stringify(phone)}`);
      assert.ok(phone.boxMid<phone.rowMid,`${code} phone card compare box mirrors to the inline-start half: ${JSON.stringify(phone)}`);
      await p.setViewportSize({width:1440,height:1000});
    }
  });

  // 7. Strip panning is direction-aware: the wheel advances toward the
  //    inline-end from either edge state, the edge masks track the inline
  //    edges, and a drag keeps the strip under the pointer in rtl like ltr.
  await check('ar/ur strip panning is direction-aware with matching edge masks',async p=>{
    for(const code of ['ar','ur']){
      // The value legend is the remaining hidden-scrollbar panner that is always
      // populated (the header preset strip retired with the chips, and the
      // active-filter strip only renders on phones with filters set). It
      // overflows at 390, which is the width a panner has to serve.
      await p.setViewportSize({width:390,height:900});
      await p.goto(`${base}?lang=${code}`);await p.waitForSelector('.bar-row');
      const pan=await p.evaluate(async ()=>{
        const raf=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const qv=document.querySelector('.value-legend');
        if(qv.scrollWidth<=qv.clientWidth+2){const f=qv.children[0];for(let i=0;i<16;i++)qv.append(f.cloneNode(true));}
        await raf();
        const max=qv.scrollWidth-qv.clientWidth;
        const fire=d=>qv.dispatchEvent(new WheelEvent('wheel',{deltaY:d,bubbles:true,cancelable:true}));
        const classes=()=>({left:qv.classList.contains('can-left'),right:qv.classList.contains('can-right')});
        qv.scrollLeft=0;await raf();
        const atStart=classes();
        const prevented=fire(150)===false;await raf();
        const afterDown={sl:+qv.scrollLeft.toFixed(1),moved:qv.scrollLeft<=-149};
        const mid=classes();
        qv.scrollLeft=-max;await raf();
        const atEnd=classes();
        const preventedAtEnd=fire(150)===false;await raf();
        const endHeld=qv.scrollLeft<=-(max-1);
        qv.scrollLeft=0;await raf();
        return {max,atStart,prevented,afterDown,mid,atEnd,preventedAtEnd,endHeld};
      });
      assert.ok(pan.max>150,`${code} strip overflows for the pan probe: ${JSON.stringify(pan)}`);
      assert.equal(pan.atStart.left,true,`${code} start fades toward the inline-end (more content lies there): ${JSON.stringify(pan)}`);
      assert.equal(pan.atStart.right,false,`${code} start keeps the reached edge clean: ${JSON.stringify(pan)}`);
      assert.ok(pan.afterDown.moved,`${code} wheel-down pans toward the inline-end: ${JSON.stringify(pan)}`);
      assert.equal(pan.prevented,true,`${code} the wheel is consumed while the strip moves: ${JSON.stringify(pan)}`);
      assert.equal(pan.mid.left,true,`${code} mid-scroll keeps the inline-end fade: ${JSON.stringify(pan)}`);
      assert.equal(pan.mid.right,true,`${code} mid-scroll fades the start edge too: ${JSON.stringify(pan)}`);
      assert.equal(pan.atEnd.left,false,`${code} the inline-end fade clears at the end: ${JSON.stringify(pan)}`);
      assert.equal(pan.atEnd.right,true,`${code} the start-edge fade stays at the end: ${JSON.stringify(pan)}`);
      assert.equal(pan.preventedAtEnd,false,`${code} wheel at the end falls through to the page: ${JSON.stringify(pan)}`);
      assert.ok(pan.endHeld,`${code} wheel at the end does not jump the strip: ${JSON.stringify(pan)}`);
      await p.locator('.value-legend').scrollIntoViewIfNeeded();
      await p.evaluate(()=>{document.querySelector('.value-legend').scrollLeft=-100;});
      const box=await p.locator('.value-legend').boundingBox();
      assert.ok(box&&box.x>=0&&box.y>=0&&box.y+box.height<=900,`${code} drag probe starts inside the viewport: ${JSON.stringify(box)}`);
      const cx=box.x+box.width/2,cy=box.y+box.height/2;
      await p.mouse.move(cx,cy);await p.mouse.down();
      await p.mouse.move(cx+40,cy,{steps:8});
      const dragged=await p.evaluate(()=>document.querySelector('.value-legend').scrollLeft);
      await p.mouse.up();
      assert.ok(dragged<=-138&&dragged>=-142,`${code} drag pulls the strip with the pointer (want -140): ${dragged}`);
    }
  });

  // 8. The plot stays LTR-pinned: its SVG text anchors keep the ltr geometry
  //    (en control included) instead of inheriting the rtl base direction.
  await check('ar/ur keep the ltr-pinned plot with stable svg text geometry',async p=>{
    const plotGeom=()=>p.evaluate(()=>{
      const svg=document.querySelector('#scatter>svg');
      const sc=document.querySelector('#scatter').getBoundingClientRect(),sr=svg.getBoundingClientRect();
      const devs=[...svg.querySelectorAll('text')].map(t=>{const b=t.getBoundingClientRect(),xa=parseFloat(t.getAttribute('x')),a=t.getAttribute('text-anchor')||'start';const dev=(a==='start'?b.x:a==='end'?b.x+b.width:b.x+b.width/2)-sr.x-xa;return{txt:t.textContent.slice(0,22),a,dev:+dev.toFixed(1),outLeft:b.x<sc.x-1,outRight:b.x+b.width>sc.x+sc.width+1};});
      return{scatterDir:getComputedStyle(document.querySelector('#scatter')).direction,svgDir:getComputedStyle(svg).direction,devs};
    });
    const verify=async code=>{const g=await plotGeom();assert.equal(g.scatterDir,'ltr',`${code} scatter region stays ltr: ${g.scatterDir}`);assert.equal(g.svgDir,'ltr',`${code} plot svg stays ltr: ${g.svgDir}`);for(const d of g.devs){assert.ok(Math.abs(d.dev)<=2,`${code} svg text anchor holds (${d.txt} [${d.a}] dev ${d.dev})`);assert.ok(!d.outLeft&&!d.outRight,`${code} svg text stays inside the scatter (${d.txt})`);}};
    await p.waitForFunction(()=>document.querySelectorAll('#scatter>svg text').length>3);
    await verify('en');
    for(const code of ['ar','ur']){
      await p.goto(`${base}?lang=${code}`);await p.waitForSelector('.bar-row');
      await p.waitForFunction(()=>document.querySelectorAll('#scatter>svg text').length>3);
      await verify(code);
    }
  });

  // 9. The active-filter group name follows every shipped dictionary, and
  //    routine filter interactions never rewrite html lang/dir (the document
  //    attributes change once per locale switch, not once per interaction).
  await check('active-filter label follows all twelve locales without doc-lang churn',async p=>{
    assert.equal(await p.locator('#active-filters').getAttribute('aria-label'),messages.en['filter.activeAria'],'en active-filter label');
    for(const locale of REQUIRED_LANGS){
      await p.locator('#lang-mode').selectOption(locale);
      await p.waitForFunction(code=>document.documentElement.lang===code,locale);
      assert.equal(await p.locator('#active-filters').getAttribute('aria-label'),messages[locale]['filter.activeAria'],`${locale} active-filter label`);
    }
    await p.locator('#lang-mode').selectOption('en');
    await p.waitForFunction(()=>document.documentElement.lang==='en');
    const mutations=await p.evaluate(async()=>{
      const root=document.documentElement;
      let records=0;
      const observer=new MutationObserver(rs=>{records+=rs.length;});
      observer.observe(root,{attributes:true,attributeFilter:['lang','dir']});
      document.querySelector('[data-budget="20"]').click();
      await new Promise(resolve=>setTimeout(resolve,60));
      observer.disconnect();
      return records;
    });
    assert.equal(mutations,0,'a filter interaction must not rewrite html lang/dir');
  });

  // 9b. Every per-field clear carries a translated sentence, never a raw key.
  //     filters.clearField was referenced but defined in no dictionary, so the
  //     button announced "Benchmark: filters.clearField".
  await check('per-field clear names its field and its action in every locale',async p=>{
    for(const locale of REQUIRED_LANGS){
      await p.locator('#lang-mode').selectOption(locale);
      await p.waitForFunction(code=>document.documentElement.lang===code,locale);
      await p.locator('#benchmark-trigger').click();
      await p.locator('#benchmark-popup .listbox-option').nth(3).click();
      await p.waitForFunction(()=>!document.querySelector('#filter-form .listbox-clear')?.hidden);
      const info=await p.evaluate(()=>{
        const clear=document.querySelector('#filter-form .listbox-clear:not([hidden])');
        const label=document.querySelector('label[for="benchmark"]');
        return{aria:clear.getAttribute('aria-label'),field:label.textContent.trim()};
      });
      const action=messages[locale]['filters.clearField'];
      assert.ok(action&&action.length,`${locale}: filters.clearField is missing`);
      assert.equal(info.aria,`${info.field}: ${action}`,`${locale}: clear accessible name`);
      // The action half must be a sentence, not a dotted key or an English copy.
      assert.equal(/^[a-zA-Z]+\.[a-zA-Z]+$/.test(info.aria.split(': ').pop()),false,`${locale}: clear names a raw key: ${info.aria}`);
      await p.locator('#benchmark-trigger').click();
      await p.locator('#benchmark-popup .listbox-option').nth(2).click();
    }
    await p.locator('#lang-mode').selectOption('en');
    await p.waitForFunction(()=>document.documentElement.lang==='en');
  });

  // 10. Per-locale lazy loading: the English first paint must not download a
  //     locale chunk, a switch must fetch exactly the chunk it needs, and a
  //     chunk that cannot be fetched must fall back to English with the page
  //     still fully translated and no uncaught error.
  await lazyCheck('the English first paint downloads no locale chunk',async(p,requested,consoleErrors)=>{
    await p.goto(base);
    await p.waitForSelector('.bar-row');
    assert.deepEqual(requested,[],`an English visit must not fetch a locale chunk: ${requested.join(', ')}`);
    assert.equal(await p.locator('html').getAttribute('lang'),'en');
    assert.deepEqual(consoleErrors,[],`the English first paint must be error free: ${consoleErrors.join(' | ')}`);
  });

  await lazyCheck('switching language fetches exactly the one chunk it needs',async(p,requested,consoleErrors)=>{
    await p.goto(base);await p.waitForSelector('.bar-row');
    await p.locator('#lang-mode').selectOption('zh-CN');
    await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    assert.deepEqual(requested,['/i18n/zh-CN.js'],`expected exactly the zh-CN chunk: ${requested.join(', ')}`);
    assert.equal(await p.locator('.toolbar .button').first().textContent(),'筛选');
    await p.locator('#lang-mode').selectOption('ar');
    await p.waitForFunction(()=>document.documentElement.lang==='ar');
    assert.deepEqual(requested,['/i18n/zh-CN.js','/i18n/ar.js'],`expected the ar chunk as well: ${requested.join(', ')}`);
    assert.equal(await p.locator('html').getAttribute('dir'),'rtl','the RTL locale still flips the document');
    assert.deepEqual(consoleErrors,[],`a locale switch must not log errors: ${consoleErrors.join(' | ')}`);
  });

  await lazyCheck('a locale chunk that cannot be fetched falls back to English',async(p,requested,consoleErrors)=>{
    await p.goto(base);await p.waitForSelector('.bar-row');
    await p.locator('#lang-mode').selectOption('de');
    // The toast is announced through its text: it may be rendered off-screen,
    // so visibility is not a reliable signal here.
    await p.waitForFunction(()=>{const toast=document.querySelector('#toast');return !!toast&&!toast.hidden&&/could not be loaded/i.test(toast.textContent);});
    assert.deepEqual(requested,['/i18n/de.js'],`the failed locale must still be requested: ${requested.join(', ')}`);
    assert.equal(await p.locator('html').getAttribute('lang'),'en','the document stays in English');
    assert.equal(await p.locator('#lang-mode').inputValue(),'en','the picker falls back to English');
    assert.equal(await p.locator('.toolbar .button').first().textContent(),'Filters','the shell stays translated');
    const leaked=await p.evaluate(()=>[...document.querySelectorAll('[data-i18n]')].filter(el=>el.textContent===el.dataset.i18n).map(el=>el.dataset.i18n));
    assert.deepEqual(leaked,[],'a failed locale must not leave raw keys on the page');
    assert.match(await p.locator('#toast').textContent(),/could not be loaded/i,'the failure is explained to the visitor');
    assert.ok(consoleErrors.every(text=>/failed to load (module|resource)|error loading/i.test(text)),`only the module load may fail: ${consoleErrors.join(' | ')}`);
  },{block:['/i18n/de.js']});

  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({base,checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({checks:checks.length,failures:failures.length,errors:errors.length}));
}finally{await browser.close()}
