// Screenshot-request regressions and edge cases found in the September 28 review.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: the cold first paint of
// 239 points can take seconds on a loaded box, and every check below pays that
// gate. Assertions are unchanged; only how long they wait for the DOM. The
// comparison-limit check also scrolls a long dialog to reveal its status line,
// so it polls to the same budget instead of the 5s default.
const slowExpect=expect.configure({timeout:90000});
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
// A remote host is a network hop plus a 3.4MB payload, and this box runs the
// suites under load: the localhost-tuned 20-30s waits are the reason the
// candidate suites failed intermittently while passing standalone.
const remoteHost=!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
const SLOW=remoteHost?90000:30000;

const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-polish-20260928';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],failures=[],errors=[];
// A CDP capture can fail with "Unable to capture screenshot" under compositor
// pressure (large full-page frames on a loaded host). The capture is evidence,
// not an assertion, so one delayed retry keeps a protocol hiccup from reading
// as a layout regression; a real render failure fails both attempts.
async function capture(p,opts){
  try{return await p.screenshot(opts);}
  catch(error){
    if(!/Unable to capture screenshot|Page\.captureScreenshot/.test(error.message||''))throw error;
    await p.waitForTimeout(250);
    return p.screenshot(opts);
  }
}
async function check(name,run){
  const p=await browser.newPage({viewport:{width:1920,height:1000},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  try{await p.goto(base,{timeout:SLOW});await slowExpect(p.locator('.bar-row')).toHaveCount(5,{timeout:SLOW});await run(p);checks.push(name);console.log('PASS',name);}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message);}
  finally{await p.close();}
}
try{
  await check('App bar stays 52px with the title left and actions right at every width',async p=>{
    await capture(p,{path:out+'/desktop.png',fullPage:true});
    for(const width of [1920,1440,1250,1100,820,390,320]){
      await p.setViewportSize({width,height:1000});
      for(let toggle=0;toggle<2;toggle++){
        const m=await p.evaluate(()=>{
          const R=s=>document.querySelector(s).getBoundingClientRect();
          const bar=R('.app-bar'),row=R('.app-bar .section-heading'),a=R('.app-bar .toolbar');
          const cs=getComputedStyle(document.querySelector('.app-bar .section-heading'));
          const contentLeft=row.left+parseFloat(cs.paddingLeft)+parseFloat(cs.borderLeftWidth);
          const contentRight=row.right-parseFloat(cs.paddingRight)-parseFloat(cs.borderRightWidth);
          const brand=R('.app-bar .app-brand');
          return{barH:bar.height,rowH:row.height,brandInset:brand.left-contentLeft,actionInset:contentRight-a.right,brandClearsActions:brand.right<=a.left+1};
        });
        assert.ok(Math.abs(m.barH-52)<=0.6,JSON.stringify({width,m}));
        // The row fills the bar's content box (52px minus the 1px bottom rule).
        assert.ok(m.rowH>50&&m.rowH<=52,JSON.stringify({width,m}));
        assert.ok(m.brandInset>=0&&m.brandInset<=1,JSON.stringify({width,m}));
        assert.ok(m.actionInset>=0&&m.actionInset<=17,JSON.stringify({width,m}));
        assert.ok(m.brandClearsActions,JSON.stringify({width,m}));
        await p.locator('#mobile-filter').click();
      }
    }
  });
  await check('Side-by-side panel headers share one height with aligned title and control centerlines',async p=>{
    for(const width of [1920,1440,1251]){
      await p.setViewportSize({width,height:1000});
      const m=await p.evaluate(()=>{
        const R=s=>document.querySelector(s).getBoundingClientRect();
        const sT=R('.scatter-panel .panel-header h2'),eT=R('.efficiency-panel .panel-header h2');
        const exp=R('#expand-chart'),tabs=R('.efficiency-panel .chart-tabs');
        const control=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control'));
        return{min:parseFloat(getComputedStyle(document.querySelector('.scatter-panel .panel-header')).minHeight),control,
          sH:R('.scatter-panel .panel-header').height,eH:R('.efficiency-panel .panel-header').height,
          sC:sT.top+sT.height/2,eC:eT.top+eT.height/2,expC:exp.top+exp.height/2,tabsC:tabs.top+tabs.height/2,
          singleRow:Math.abs(sT.top-exp.top)<2&&Math.abs(eT.top-tabs.top)<2};
      });
      assert.ok(Math.abs(m.min-(m.control+22))<.51,JSON.stringify({width,m}));
      assert.ok(m.sH>=m.control+21.5&&m.eH>=m.control+21.5,JSON.stringify({width,m}));
      if(m.singleRow){
        assert.ok(Math.abs(m.sC-m.eC)<=.5,JSON.stringify({width,m}));
        assert.ok(Math.abs(m.expC-m.tabsC)<=.5,JSON.stringify({width,m}));
      }
    }
    // Stacked layouts and the expanded chart keep their natural header height.
    await p.setViewportSize({width:1250,height:1000});
    const stacked=await p.evaluate(()=>({min:parseFloat(getComputedStyle(document.querySelector('.scatter-panel .panel-header')).minHeight)}));
    assert.equal(stacked.min,0,JSON.stringify(stacked));
    await p.setViewportSize({width:1440,height:1000});
    await p.locator('#expand-chart').click();
    const expanded=await p.evaluate(()=>({min:parseFloat(getComputedStyle(document.querySelector('.scatter-panel .panel-header')).minHeight)}));
    assert.equal(expanded.min,0,JSON.stringify(expanded));
    await p.locator('#expand-chart').click();
  });
  await check('Corner radius tokens apply consistently across surfaces and controls',async p=>{
    const radius=await p.evaluate(()=>{
      const root=getComputedStyle(document.documentElement);
      const token=n=>root.getPropertyValue(n).trim();
      const probe=(tag,cls)=>{const el=document.createElement(tag);el.className=cls||'';el.style.cssText='position:absolute;left:-9999px;top:0';document.body.append(el);const r=getComputedStyle(el).borderRadius;el.remove();return r;};
      const present=sel=>{const el=document.querySelector(sel);return el?getComputedStyle(el).borderRadius:null;};
      return{
        frame:token('--radius-frame'),control:token('--radius-control'),
        panel:present('.panel'),filters:present('.filters'),dialog:probe('dialog'),
        button:probe('button','button'),input:probe('input'),select:probe('select'),chip:probe('span','chip'),brand:present('.brand-mark'),provider:present('.provider-mark'),
        tray:probe('span','compare-tray'),formula:probe('span','formula'),methodBox:probe('span','method-box'),detailStat:probe('span','detail-stat'),toast:probe('span','toast'),chartSelection:probe('span','chart-selection'),
        scorePill:present('.score-pill'),badge:probe('span','badge'),tabButton:present('.chart-tabs button'),toolbarButton:present('.toolbar .button'),keyItem:probe('span','key-item'),
        micro:probe('span','micro-badge'),flag:probe('span','row-flag'),barTrack:present('.bar-track'),barFill:present('.bar-fill'),
        budgetTabs:present('.budget-presets'),budgetButton:present('.budget-presets button'),
      };
    });
    // Two radii, one system: frames take --radius-frame, everything you can
    // press or type into takes --radius-control.
    for(const key of ['panel','filters','dialog','tray'])assert.equal(radius[key],radius.frame,key);
    for(const key of ['button','input','select','chip','brand','provider','formula','methodBox','detailStat','toast','chartSelection',
                      'scorePill','badge','keyItem','budgetTabs','tabButton','toolbarButton','micro','flag','budgetButton',
                      'barTrack','barFill'])assert.equal(radius[key],radius.control,key);
    assert.equal(radius.frame,'6px',JSON.stringify(radius));
    assert.equal(radius.control,'2px',JSON.stringify(radius));
    const css=fs.readFileSync(new URL('../styles.css',import.meta.url),'utf8');
    // A raw px radius is a third radius in everything but name; circles (50%)
    // are a shape, not a corner treatment.
    const raw=[...css.matchAll(/border-radius:[^;}]*/g)].map(m=>m[0]).filter(r=>/[0-9]+px/.test(r));
    assert.deepEqual(raw,[],'raw pixel radii remain: '+raw.join(', '));
  });
  await check('Ranking header keeps the sort beside the title and the value legend right-aligned',async p=>{
    for(const width of [320,390,820,1440]){
      await p.setViewportSize({width,height:1000});
      const m=await p.locator('.ranking-heading').evaluate(el=>{
        const box=x=>x.getBoundingClientRect(),heading=box(el.querySelector('h2')),legend=box(el.querySelector('.value-legend')),sort=box(el.querySelector('#sort')),panel=box(el);
        const mid=r=>(r.top+r.bottom)/2;
        return {legendText:el.querySelector('.value-legend').textContent.trim().replace(/\s+/g,' '),legendFlush:panel.right-legend.right,sortOnTitle:Math.abs(mid(sort)-mid(heading))<=6,sortAfterTitle:sort.left>=heading.right-1,sortContained:sort.left>=panel.left-1&&sort.right<=panel.right+1,sortBelowTitle:sort.top>=heading.bottom-2,legendBelowSort:legend.top>=sort.bottom-2,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.equal(m.legendText,'Value:GreatGoodPoor',JSON.stringify({width,m}));
      assert.equal(m.overflow,false,JSON.stringify({width,m}));
      assert.ok(m.sortContained,JSON.stringify({width,m}));
      if(width<=360){
        assert.ok(m.sortBelowTitle,JSON.stringify({width,m}));
        assert.ok(m.legendBelowSort,JSON.stringify({width,m}));
      }else{
        assert.ok(m.sortOnTitle&&m.sortAfterTitle,JSON.stringify({width,m}));
      }
      if(width<600){
        assert.ok(m.legendFlush<=22,JSON.stringify({width,m}));
      }else{
        assert.ok(m.legendFlush>100,JSON.stringify({width,m}));
      }
    }
  });
  await check('Interactive controls share the documented families and size floors',async p=>{
    for(const width of [1920,390]){
      await p.setViewportSize({width,height:1000});
      const audit=await p.evaluate(()=>{
        // Two radii plus circles: 6px frames, 2px controls, 50% marks, and 0px
        // for the resets that intentionally square off an inline element.
        const radius=new Set(['0px','2px','6px','50%']);
        // The 11/12/13/15/17/21/28/34 scale. Controls sit at 11-17px.
        const fonts=new Set(['11px','12px','13px','15px','17px','21px','28px']);
        return [...document.querySelectorAll('main button,main summary,main select,footer button,footer summary,footer select')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility==='visible'}).map(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {where:(el.id||String(el.className)||el.tagName).slice(0,48),h:Math.round(r.height),font:s.fontSize,radius:s.borderRadius,inline:el.classList.contains('model-link'),drag:el.classList.contains('stats-handle'),okRadius:radius.has(s.borderRadius),okFont:fonts.has(s.fontSize)};});
      });
      assert.deepEqual(audit.filter(r=>!r.okRadius&&!r.drag).map(r=>({width,where:r.where,radius:r.radius})),[],`non-token radius at ${width}px`);
      assert.deepEqual(audit.filter(r=>!r.okFont&&!r.drag).map(r=>({width,where:r.where,font:r.font})),[],`stray font size at ${width}px`);
      // The round '?' term badges that used to be exempt here are gone, so the
      // exemption went with them: nothing may sit under the 32px dense floor.
      assert.deepEqual(audit.filter(r=>r.h<32&&!r.inline&&!r.drag).map(r=>({width,where:r.where,h:r.h})),[],`target below the dense floor at ${width}px`);
    }
    const shared={};
    for(const width of [1440,390]){
      await p.setViewportSize({width,height:1000});
      shared[width]=await p.evaluate(()=>{const style=sel=>{const s=getComputedStyle(document.querySelector(sel));return {padding:s.padding,minHeight:s.minHeight,radius:s.borderRadius,font:s.fontSize}};return {chart:style('#chart-colors'),footer:style('#theme-mode')}});
    }
    assert.deepEqual(shared[1440].chart,shared[1440].footer,`desktop selects share one style ${JSON.stringify(shared[1440])}`);
    // On phones the chart-header selects are the compact variant of the same family:
    // same shape (padding and radius), smaller than the footer controls' tap floor.
    assert.deepEqual({padding:shared[390].chart.padding,radius:shared[390].chart.radius},{padding:shared[390].footer.padding,radius:shared[390].footer.radius},`mobile selects share one shape ${JSON.stringify(shared[390])}`);
    assert.ok(parseFloat(shared[390].chart.minHeight)<=parseFloat(shared[390].footer.minHeight),`chart selects stay compact ${JSON.stringify(shared[390])}`);
    assert.ok(parseFloat(shared[390].chart.font)<=parseFloat(shared[390].footer.font),`chart select type stays at or below the footer size ${JSON.stringify(shared[390])}`);
  });
  await check('Desktop footer has one line; every link and selector remains usable on phones',async p=>{
    for(const width of [1920,1440,1250,820,390,320]){
      await p.setViewportSize({width,height:1000});
      await p.locator('footer').scrollIntoViewIfNeeded();
      const layout=await p.locator('footer').evaluate(el=>{
        const painted=e=>{const d=e.closest('details');return !d||d.open||e===d.querySelector('summary')};
        const items=[...el.querySelectorAll('a,button,select,summary,time')].filter(painted).map(e=>{const r=e.getBoundingClientRect();return{text:e.textContent.trim(),control:e.tagName!=='TIME',x:r.x,y:r.y,w:r.width,h:r.height,mid:r.y+r.height/2}});
        return {items,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.equal(layout.overflow,false,JSON.stringify({width,layout}));
      assert.ok(layout.items.every(i=>i.w>0),JSON.stringify({width,layout}));
      // Controls keep the 40px tap floor; the Updated stamp is text, not a control.
      assert.ok(layout.items.every(i=>i.control?i.h>=40:i.h>=14),JSON.stringify({width,layout}));
      if(width>=1440)assert.ok(Math.max(...layout.items.map(i=>i.mid))-Math.min(...layout.items.map(i=>i.mid))<=2,JSON.stringify({width,layout}));
    }
  });
  await check('Footer appearance values render unclipped in every locale',async p=>{
    // .listbox-value ellipsises, so a trigger sized one font-metric short of its
    // longest option silently eats the final glyph ("System" lost its "m").
    // Both widths, every locale, every option — the value must fit its box.
    const LOCALES=['en','zh-CN','ja','ar','ur','hi','bn','ru','es','pt-BR','id','de'];
    for(const width of [1440,390]){
      await p.setViewportSize({width,height:1000});
      for(const locale of LOCALES){
        await p.locator('#lang-mode').selectOption(locale);
        await p.waitForFunction(code=>document.documentElement.lang===code,locale);
        const clipped=await p.evaluate(()=>{
          const out=[];
          for(const sel of ['#theme-mode','#theme-accent','#lang-mode']){
            const wrap=document.querySelector(sel).closest('.listbox');
            const v=wrap.querySelector('.listbox-value');
            if(v.scrollWidth>v.clientWidth+1)out.push({sel,text:v.textContent,need:v.scrollWidth,got:v.clientWidth});
          }
          return out;
        });
        assert.deepEqual(clipped,[],`${locale}@${width}: appearance values clip ${JSON.stringify(clipped)}`);
      }
      await p.locator('#lang-mode').selectOption('en');
      await p.waitForFunction(()=>document.documentElement.lang==='en');
    }
  });
  await check('Empty and unscored-only selections report a missing best score explicitly',async p=>{
    await p.locator('#search').fill('no-such-offer-xyz');
    await expect(p.locator('#page-label')).toContainText('0 matching options');
    await expect(p.locator('#stats .stat').nth(2).locator('strong')).toHaveText('—');
    // MiMo V2.6 is scored on both reviewed intelligence versions (v4.3.2 and
    // the v5.0.2 default); Composer remains a real unscored result.
    await p.locator('#search').fill('Composer 2.5');
    await expect(p.locator('#page-label')).not.toContainText('0 matching options');
    await expect(p.locator('#stats .stat').nth(2).locator('strong')).toHaveText('—');
  });
  await check('Rejected fourth comparison does not claim the option was added',async p=>{
    for(let i=0;i<3;i++)await p.locator('.compare-checkbox').nth(i).check();
    await p.locator('.model-link').nth(3).click();
    await p.locator('[data-toggle-detail]').click();
    await expect(p.locator('#compare-count')).toHaveText('3');
    await expect(p.locator('[data-toggle-detail]')).toHaveText('Add to comparison');
    await p.keyboard.press('Escape');
    await expect(p.locator('.compare-checkbox').nth(3)).not.toBeChecked();
  });
  await check('Standing unmetered offer stays excluded from the finite allowance chart',async p=>{
    // SWE-2 is a standing unmetered inclusion on Devin Pro (promo_until: null):
    // it appears in matching options at ≈$0, while the finite allowance chart omits it.
    await p.locator('#search').fill('SWE-2');
    await expect(p.locator('#page-label')).toContainText('1–1 of 1 option');
    await expect(p.locator('#bars')).toContainText('Unmetered offers have no finite token allowance.');
  });
  await check('Pressed state is exposed for allowance modes and quick-view presets',async p=>{
    await expect(p.locator('[data-bars="efficiency"]')).toHaveAttribute('aria-pressed','true');
    await p.locator('[data-bars="allowance"]').click();
    await expect(p.locator('[data-bars="efficiency"]')).toHaveAttribute('aria-pressed','false');
    await expect(p.locator('[data-bars="allowance"]')).toHaveAttribute('aria-pressed','true');
    // The measure switch uses the same short labels at every width now: the
    // old .short/.long viewport swap died with the unboxed restyle.
    await expect(p.locator('[data-bars="efficiency"]')).toHaveText('Per dollar');
    await expect(p.locator('[data-bars="allowance"]')).toHaveText('Total');
    await p.setViewportSize({width:390,height:844});
    await expect(p.locator('[data-bars="efficiency"]')).toHaveText('Per dollar');
    await expect(p.locator('[data-bars="allowance"]')).toHaveText('Total');
    await p.setViewportSize({width:1920,height:1000});
    await p.locator('#views').click();
    await p.locator('[data-apply-builtin="budget20"]').click();
    await expect(p.locator('#modal')).toBeHidden();
    await p.locator('#views').click();
    await expect(p.locator('[data-apply-builtin="budget20"]')).toHaveAttribute('aria-pressed','true');
    await expect(p.locator('[data-apply-builtin="all"]')).toHaveAttribute('aria-pressed','false');
    await p.keyboard.press('Escape');
  });
  await check('Measure switch is unboxed and uses short labels at every width',async p=>{
    // Measure switch shares the fee-chip visual language: no boxed container,
    // short labels at every width. A transparent, borderless, shadowless
    // container is the whole contract — pin every side, not just top.
    for(const width of [1440,390]){
      await p.setViewportSize({width,height:900});
      await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
      const tabs=await p.locator('.efficiency-panel .chart-tabs').evaluate(el=>{
        const s=getComputedStyle(el);
        return{borders:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],background:s.backgroundColor,shadow:s.boxShadow};
      });
      assert.deepEqual(tabs.borders,['0px','0px','0px','0px'],`chart-tabs container must be unboxed at ${width}px: ${JSON.stringify(tabs)}`);
      assert.equal(tabs.background,'rgba(0, 0, 0, 0)',`chart-tabs container must stay transparent at ${width}px: ${JSON.stringify(tabs)}`);
      assert.equal(tabs.shadow,'none',`chart-tabs container must have no shadow at ${width}px: ${JSON.stringify(tabs)}`);
      await expect(p.locator('.efficiency-panel [data-bars="efficiency"]')).toHaveText('Per dollar');
      await expect(p.locator('.efficiency-panel [data-bars="allowance"]')).toHaveText('Total');
    }
  });
  await check('Keyboard focus in ranking stays above both mobile overlays',async p=>{
    await p.setViewportSize({width:390,height:844});
    await p.locator('.compare-checkbox').first().check();
    await p.locator('#mobile-summary-toggle').click();
    const target=p.locator('.model-link').nth(3);
    await target.evaluate(e=>window.scrollTo({top:scrollY+e.getBoundingClientRect().bottom-innerHeight+12,behavior:'instant'}));
    await target.focus();
    await expect.poll(async()=>{
      const t=await target.boundingBox(),overlay=await p.locator('#compare-tray').boundingBox();
      return t.y+t.height-overlay.y;
    }).toBeLessThanOrEqual(-8);
    await expect(target).toBeFocused();
    await target.press('Enter');await expect(p.locator('#modal')).toBeVisible();
    await p.keyboard.press('Escape');await expect(target).toBeFocused();
  });
  await check('Every benchmark label fits the desktop sidebar and mobile filter panel',async p=>{
    const measure=async width=>p.locator('#benchmark').evaluate(el=>{
      const s=getComputedStyle(el),c=document.createElement('canvas').getContext('2d');c.font=s.font;
      const available=el.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-20;
      return [...el.options].map(o=>({text:o.textContent,width:c.measureText(o.textContent).width,available}));
    });
    for(const width of [1920,1250,1100,760,390,320]){
      await p.setViewportSize({width,height:1000});
      if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      const labels=await measure();
      assert.ok(labels.every(l=>l.width<=l.available),JSON.stringify({width,labels}));
    }
    // zh-CN option labels are re-measured with the same canvas metrics; the
    // toggle must actually swap them, and they must fit at every width too.
    await p.locator('#lang-mode').selectOption('zh-CN');
    await p.waitForFunction(()=>document.documentElement.lang==='zh-CN');
    for(const width of [1920,1250,1100,760,390,320]){
      await p.setViewportSize({width,height:1000});
      if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      const labels=await measure();
      assert.ok(labels.some(l=>/[\u4e00-\u9fff]/.test(l.text)),`zh labels render at ${width}px: ${JSON.stringify(labels)}`);
      assert.ok(labels.every(l=>l.width<=l.available),JSON.stringify({width,locale:'zh-CN',labels}));
    }
  });
  await check('Theme changes paint controls in the new palette without an intermediate transition',async p=>{
    const result=await p.evaluate(()=>{
      const select=document.querySelector('#theme-mode'),chip=document.querySelector('#frontier').closest('.check-label'),toolbar=document.querySelector('#share');
      select.value='light';select.dispatchEvent(new Event('change',{bubbles:true}));
      select.value='dark';select.dispatchEvent(new Event('change',{bubbles:true}));
      // A panel-filled surface (:root[data-theme=dark] --surface) is the repaint
      // probe; the bar buttons are transparent by design on every theme.
      const panel=document.querySelector('.scatter-panel');
      return {background:getComputedStyle(panel).backgroundColor,chipText:getComputedStyle(chip).color,toolbarBackground:getComputedStyle(toolbar).backgroundColor,animations:chip.getAnimations().length+toolbar.getAnimations().length};
    });
    // The bar buttons are transparent by design; sample a panel surface for the
    // theme repaint and pin the toolbar's transparent resting face.
    assert.equal(result.background,'rgb(26, 26, 23)');
    assert.equal(result.toolbarBackground,'rgba(0, 0, 0, 0)');
    assert.equal(result.animations,0);
  });
  await check('Comparison limit feedback is visible inside the open detail dialog',async p=>{
    for(let i=0;i<3;i++)await p.locator('.compare-checkbox').nth(i).check();
    await p.locator('.model-link').nth(3).click();
    await p.locator('[data-toggle-detail]').click();
    // The status line is a transient toast inside the dialog: it appears with the
    // rejected click and clears itself 4.5s later. Sampling it with a locator
    // assertion raced that window — the text proof and the visibility proof were
    // two round-trips, and on a loaded host the dialog's own scroll could outlive
    // the toast, so a correct dialog read as a broken one. Capture the whole
    // proof in one frame, polling for the moment it is painted and still shown.
    const feedback=await (async()=>{
      for(let attempt=0;attempt<3;attempt++){
        // Re-fire the rejected click each attempt: it is idempotent while the set
        // is full, and it restarts the 4.5s toast so the sample can never land
        // after the clear on a host that stalled between click and evaluate.
        if(attempt)await p.locator('[data-toggle-detail]').click();
        try{
          return await p.waitForFunction(()=>{
            const s=document.querySelector('#modal [role="status"]');
            if(!s||s.hidden||!/Compare up to 3 options/.test(s.textContent))return false;
            const r=s.getBoundingClientRect(),m=document.querySelector('#modal').getBoundingClientRect();
            return {found:true,hidden:s.hidden,text:s.textContent.trim(),
              inDialog:r.top>=m.top-1&&r.bottom<=m.bottom+1,
              inViewport:r.top>=0&&r.bottom<=innerHeight&&r.width>0&&r.height>0};
          },null,{timeout:4000}).then(h=>h.jsonValue());
        }catch(error){
          if(attempt===2)throw error;
        }
      }
    })();
    assert.equal(feedback.found,true,'the dialog carries a status region');
    assert.match(feedback.text,/Compare up to 3 options/,'the limit names its own rule');
    assert.equal(feedback.hidden,false,'the feedback is not suppressed');
    assert.equal(feedback.inViewport,true,`the feedback is inside the visible viewport: ${JSON.stringify(feedback)}`);
    assert.equal(feedback.inDialog,true,`the feedback is inside the dialog box: ${JSON.stringify(feedback)}`);
  });
  await check('Comparison checkbox padding is clickable and removal targets are large enough',async p=>{
    for(const width of [1920,390]){
      await p.setViewportSize({width,height:1000});
      const checkbox=p.locator('.compare-checkbox').first();
      await checkbox.scrollIntoViewIfNeeded();
      const box=await checkbox.boundingBox();
      await p.mouse.click(box.x-8,box.y+box.height/2);
      await expect(checkbox).toBeChecked();
      const remove=p.locator('#compare-chips button').first(),target=await remove.boundingBox();
      assert.ok(target.width>=24&&target.height>=24,JSON.stringify(target));
      await remove.click();await expect(checkbox).not.toBeChecked();
      await expect(p.locator('#compare-tray')).toBeHidden();
    }
  });
  await check('Long mobile dialogs keep Close visible without covering status feedback',async p=>{
    await p.setViewportSize({width:390,height:844});
    await p.locator('[data-open-method]').first().click();
    await p.locator('#modal').evaluate(e=>e.scrollTop=e.scrollHeight);
    await expect(p.getByRole('button',{name:'Close dialog'})).toBeInViewport();
    await p.getByRole('button',{name:'Close dialog'}).click();
    await expect(p.locator('#modal')).toBeHidden();
    for(let i=0;i<3;i++)await p.locator('.compare-checkbox').nth(i).check();
    await p.locator('.model-link').nth(3).click();await p.locator('[data-toggle-detail]').click();
    await p.locator('#modal').evaluate(e=>e.scrollTop=e.scrollHeight);
    const close=await p.locator('#close-modal').boundingBox(),status=await p.locator('#modal-status').boundingBox();
    assert.ok(close.y>=0&&close.y+close.height<=status.y,JSON.stringify({close,status}));
    await p.getByRole('button',{name:'Close dialog'}).click();await expect(p.locator('#modal')).toBeHidden();
  });
  await check('Scrolled dialog header covers content at desktop and phone widths',async p=>{
    for(const viewport of [{width:1100,height:600},{width:390,height:844}]){
      await p.setViewportSize(viewport);
      // The floating stats card rests bottom-right over the footer at some
      // widths; dock it with its own keyboard affordance so the footer
      // methodology button is clickable, as a user would.
      await p.locator('#stats-handle').focus();
      await p.keyboard.press('End');
      await p.waitForFunction(() => document.documentElement.dataset.statsDocked !== undefined, null, {timeout: 5000}).catch(() => {});
      await p.locator('[data-open-method]').first().click();
      await p.locator('#modal').evaluate(e=>e.scrollTop=e.scrollHeight/2);
      const edge=await p.locator('#modal').evaluate(dialog=>{
        const r=dialog.getBoundingClientRect();
        return document.elementFromPoint(r.left+r.width/2,r.top+5)?.closest('.modal-top')===dialog.querySelector('.modal-top');
      });
      assert.ok(edge,`Methodology content visible above sticky header at ${viewport.width}px`);
      await expect(p.getByRole('button',{name:'Close dialog'})).toBeInViewport();
      await p.getByRole('button',{name:'Close dialog'}).click();
    }
  });
  await check('Text-spacing and RTL stress preserve ranking values, controls and local scrolling',async p=>{
    const evidence=[];
    for(const width of [320,390,820,1440])for(const theme of ['dark','light']){
      await p.setViewportSize({width,height:1000});await p.goto(base+'?special=1&scenario=all');await slowExpect(p.locator('.bar-row')).toHaveCount(5);await p.locator('#theme-mode').selectOption(theme);
      await p.addStyleTag({content:'body *:not(svg):not(svg *) { line-height:1.5!important; letter-spacing:0.12em!important; word-spacing:0.16em!important; } p { margin-bottom:2em!important; }'});
      for(const option of ['value','intelligence','monthly','allowance']){
        await p.locator('#sort').selectOption(option);
        const layout=await p.locator('.ranking-panel').evaluate(el=>{
          const box=el.getBoundingClientRect(),sort=el.querySelector('#sort').getBoundingClientRect(),foot=document.querySelector('.site-footer').getBoundingClientRect(),csv=document.querySelector('#export')?.getBoundingClientRect()??document.querySelector('[data-open-data]').getBoundingClientRect(),title=el.querySelector('h2').getBoundingClientRect();
          const clipped=[...el.querySelectorAll('td')].filter(e=>e.getBoundingClientRect().width&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent);
          return {overflow:document.documentElement.scrollWidth>innerWidth,contained:sort.left>=box.left&&sort.right<=box.right&&csv.left>=foot.left&&csv.right<=foot.right,titleAlign:getComputedStyle(el.querySelector('h2')).textAlign,titleOverlap:title.left<sort.right&&title.right>sort.left&&title.top<sort.bottom&&title.bottom>sort.top,clipped};
        });
        assert.equal(layout.overflow,false,JSON.stringify({width,theme,option,layout}));assert.ok(layout.contained);assert.equal(layout.titleAlign,'start');assert.equal(layout.titleOverlap,false,JSON.stringify({width,theme,option,layout}));assert.deepEqual(layout.clipped,[]);evidence.push({width,theme,option,layout});
      }
      await p.locator('.ranking-heading').screenshot({path:out+`/spacing-header-${width}-${theme}.png`});
      await p.evaluate(()=>document.documentElement.dir='rtl');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'RTL overflow '+width);
      await p.locator('[data-open-data]').click();await expect(p.locator('#export')).toBeVisible();await p.keyboard.press('Escape');await expect(p.locator('.allowance-text').first()).toBeVisible();
    }
    fs.writeFileSync(out+'/text-spacing.json',JSON.stringify(evidence,null,2));
  });
  await check('Reading paragraphs stay compact while method, eligibility, detail and comparison dialogs remain usable',async p=>{
    const evidence=[];
    for(const width of [320,390,1440])for(const theme of ['dark','light']){
      await p.setViewportSize({width,height:844});await p.locator('#theme-mode').selectOption(theme);
      for(const kind of ['method','eligibility','detail','comparison']){
        if(kind==='method'||kind==='eligibility'){await p.locator('[data-open-method]').first().click();if(kind==='eligibility')await p.locator('[data-open-pricing]').click();}
        else if(kind==='detail')await p.locator('.model-link').first().click();
        else{await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();await p.locator('#open-compare').click();}
        const layout=await p.locator('#modal').evaluate(el=>({width:el.clientWidth,content:el.scrollWidth,paragraphs:[...el.querySelectorAll('#modal-content>p,.detail-note p')].map(p=>({width:p.getBoundingClientRect().width,cap:getComputedStyle(p).maxInlineSize})),grid:el.querySelector('.method-grid,.detail-grid,.compare-table')?.getBoundingClientRect().width}));
        assert.ok(layout.content<=layout.width+1,JSON.stringify({width,theme,kind,layout}));
        for(const para of layout.paragraphs)assert.ok(para.width<=parseFloat(para.cap)+1);
        if(width===1440&&kind==='method')assert.ok(layout.grid>Math.max(...layout.paragraphs.map(p=>p.width)),'Reading cap must not narrow method grid');
        await p.locator('#modal').evaluate(el=>el.scrollTop=el.scrollHeight);
        await expect(p.locator('#close-modal')).toBeInViewport();
        await capture(p,{path:out+`/dialog-${width}-${theme}-${kind}.png`});await p.keyboard.press('Escape');
        evidence.push({width,theme,kind,layout});
      }
    }
    fs.writeFileSync(out+'/dialog-measure.json',JSON.stringify(evidence,null,2));
  });
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,failures,errors},null,2));
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
}finally{await browser.close();}
