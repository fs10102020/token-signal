import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
// Locator waits measure the host as much as the page: the first paint after a
// cold navigation can take seconds on a loaded box, and every check below pays
// that gate. Assertions are unchanged; only how long they wait for the DOM.
const slowExpect=expect.configure({timeout:90000});
const base=process.env.TEST_URL||'http://127.0.0.1:3001';
// A remote host is a network hop plus a 3.4MB payload, and this box runs the
// suites under load: the localhost-tuned 20-30s waits are the reason the
// candidate suites failed intermittently while passing standalone.
const remoteHost=!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
const SLOW=remoteHost?90000:30000;

const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-compact';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],failures=[],errors=[];
async function check(name,run){
  const p=await browser.newPage({viewport:{width:1920,height:1000},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
  try{await p.goto(base,{timeout:SLOW});await slowExpect(p.locator('.bar-row')).toHaveCount(5,{timeout:SLOW});await run(p);checks.push(name);console.log('PASS',name)}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message)}
  finally{await p.close()}
}
try{
  await check('Wide headers share a row, title left and controls right',async p=>{
    // Chromium occasionally fails the very first capture right after launch;
    // retry briefly instead of failing the suite on a harness transient.
    for(let s=0;;s++){try{await p.screenshot({path:out+'/desktop.png',fullPage:true});break;}catch(e){if(s>=2)throw e;await p.waitForTimeout(500);}}
    for(const [header,title,controls] of [['.scatter-panel .panel-header','h2','.chart-controls'],['.efficiency-panel .panel-header','h2','.chart-tabs'],['.ranking-heading','h2','#view-menu>summary'],['.filter-heading','h2','#reset']]){
      const geometry=await p.locator(header).evaluate((el,{title,controls})=>{
        const r=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,bottom:b.bottom,mid:b.top+b.height/2}};
        return{header:r(el),title:r(el.querySelector(title)),controls:r(el.querySelector(controls))};
      },{title,controls});
      assert.ok(Math.abs(geometry.title.mid-geometry.controls.mid)<=2,JSON.stringify({header,geometry}));
      assert.ok(geometry.title.right<=geometry.controls.left,JSON.stringify({header,geometry}));
      assert.ok(geometry.title.left-geometry.header.left<=17&&geometry.header.right-geometry.controls.right<=17,JSON.stringify({header,geometry}));
    }
  });
  await check('Toolbar actions keep the chip-scale face, intrinsic width and control floors',async p=>{
    for(const width of [320,390,760,820,1100,1250,1440,1920]){
      await p.setViewportSize({width,height:1000});
      const m=await p.evaluate(()=>{
        const el=document.querySelector('.section-heading'),toolbar=el.querySelector('.toolbar'),hr=el.getBoundingClientRect(),tr=toolbar.getBoundingClientRect();
        const buttons=[...toolbar.querySelectorAll('.button')].map(b=>{
          const cs=getComputedStyle(b),r=b.getBoundingClientRect(),span=b.querySelector('span'),icon=b.querySelector('.icon').getBoundingClientRect();
          const content=span.getBoundingClientRect().width+icon.width+parseFloat(cs.gap)+parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight)+parseFloat(cs.borderLeftWidth)+parseFloat(cs.borderRightWidth);
          return {text:b.textContent.trim(),w:r.width,h:r.height,top:r.top,font:cs.fontSize,radius:cs.borderRadius,content,clip:span.scrollWidth>span.clientWidth+1};
        });
        const cs=getComputedStyle(el),contentRight=hr.right-parseFloat(cs.paddingRight)-parseFloat(cs.borderRightWidth);
        return {buttons,rightInset:contentRight-tr.right};
      });
      const floor=40;
      // The bar's four actions hold the 40px floor at every width. Above 760px
      // they are intrinsic labelled chips; at and below 760px they are 40x40
      // icon-only buttons whose label is clipped to the accessible name, so the
      // intrinsic-width assertion applies to the labelled variant only.
      assert.ok(m.buttons.every(b=>b.h>=floor-0.5),`${width}px toolbar below the control floor ${JSON.stringify({width,m})}`);
      assert.ok(m.buttons.every(b=>b.radius==='2px'&&b.font==='11px'),`${width}px toolbar is not chip-scale ${JSON.stringify({width,m})}`);
      assert.ok(m.rightInset<=17,`${width}px toolbar no longer right-aligns to the header ${JSON.stringify({width,m})}`);
      if(width>760){
        assert.ok(m.buttons.every(b=>Math.abs(b.w-b.content)<=3),`${width}px toolbar is not intrinsic ${JSON.stringify({width,m})}`);
        assert.ok(m.buttons.every(b=>!b.clip),`${width}px toolbar label clips ${JSON.stringify({width,m})}`);
        assert.ok(new Set(m.buttons.map(b=>Math.round(b.w))).size>1,`${width}px toolbar still uses equal tracks ${JSON.stringify({width,m})}`);
        assert.ok(m.buttons.every(b=>Math.abs(b.top-m.buttons[0].top)<=1),`${width}px toolbar chips wrap with room to spare ${JSON.stringify({width,m})}`);
      }else{
        assert.ok(m.buttons.every(b=>Math.round(b.w)===Math.round(b.h)&&b.w>=40),`${width}px toolbar is not a square icon-only button ${JSON.stringify({width,m})}`);
      }
    }
    await p.setViewportSize({width:1440,height:1000});
    await p.locator('.toolbar .button').first().hover();
    const hover=await p.locator('.toolbar .button').first().evaluate(el=>{
      const cs=getComputedStyle(el),probe=document.createElement('i');
      probe.style.color='var(--accent)';document.body.append(probe);const accent=getComputedStyle(probe).color;probe.remove();
      // Interactive boundaries read --control-line; --rule stays for
      // decorative rules, so probe the token the control actually uses.
      const line=document.createElement('i');line.style.color='var(--control-line)';document.body.append(line);const lineColor=getComputedStyle(line).color;line.remove();
      return {color:cs.color,background:cs.backgroundColor,border:cs.borderTopColor,accent,line:lineColor};
    });
    assert.equal(hover.color,hover.accent,`toolbar hover should use accent text: ${JSON.stringify(hover)}`);
    assert.equal(hover.background,'rgba(0, 0, 0, 0)',`toolbar hover should not add a fill: ${JSON.stringify(hover)}`);
    assert.equal(hover.border,hover.line,`toolbar hover should keep the resting control border: ${JSON.stringify(hover)}`);
  });
  await check('Allowance rows keep a compact natural rhythm beside either chart size',async p=>{
    for(const expanded of [false,true]){
      if(expanded)await p.locator('#expand-chart').click();
      await expect(p.locator('#expand-chart')).toHaveAttribute('aria-label',expanded?'Compact chart':'Expand chart');
      await expect(p.locator('#expand-chart use')).toHaveAttribute('href',expanded?'#i-compact':'#i-expand');
      const gaps=await p.locator('.bar-row').evaluateAll(els=>els.slice(1).map((el,i)=>el.getBoundingClientRect().top-els[i].getBoundingClientRect().bottom));
      assert.ok(gaps.every(g=>g>=8&&g<=20),JSON.stringify({expanded,gaps}));
      // The panel now owns the usage slider (it moved out of the rail), and the
      // fee-band chip row is gone: 494.5px measured at 1440 with five rows. The
      // cap stays tight around that, so a sixth row or a second added control
      // still fails.
      const height=await p.locator('.efficiency-panel').evaluate(el=>el.getBoundingClientRect().height);
      assert.ok(height<=520,JSON.stringify({expanded,height}));
      for(const selector of ['#bars-more','#bars-less','#bars-collapse'])if(await p.locator(selector).isVisible())assert.ok((await p.locator(selector).boundingBox()).height>=40);
    }
    await p.locator('#bars-more').click();await expect(p.locator('.bar-row')).toHaveCount(10);
    await p.locator('#bars-collapse').click();await expect(p.locator('.bar-row')).toHaveCount(5);
  });
  await check('Floating grip spans the control strip and focus outlines the complete card',async p=>{
    await p.locator('#stats-handle').focus();
    const style=await p.locator('#stats-card').evaluate(el=>{
      const cs=getComputedStyle(el),handle=el.querySelector('button'),hs=getComputedStyle(handle),grip=getComputedStyle(handle,'::before'),r=el.getBoundingClientRect(),h=handle.getBoundingClientRect();
      return{outline:cs.outlineStyle,outlineWidth:parseFloat(cs.outlineWidth),outlineColor:cs.outlineColor,accent:cs.getPropertyValue('--accent').trim(),border:cs.borderTopColor,handleOutline:hs.outlineStyle,gripWidth:parseFloat(grip.width),height:h.height,inset:h.left-r.left,rightInset:r.right-h.right,background:hs.backgroundColor,dockBorder:getComputedStyle(el).borderTopColor};
    });
    assert.equal(style.outline,'solid',JSON.stringify(style));assert.ok(style.outlineWidth>=2,JSON.stringify(style));
    assert.equal(style.handleOutline,'none',JSON.stringify(style));assert.ok(style.gripWidth>=112,JSON.stringify(style));
    assert.ok(style.inset<=2&&style.rightInset<=2&&style.height>=40,JSON.stringify(style));
    assert.notEqual(style.background,'rgba(0, 0, 0, 0)',JSON.stringify(style));
    for(const theme of ['dark','light'])for(const accent of ['blue','lime','teal','violet','amber']){
      await p.locator('#theme-mode').selectOption(theme);await p.locator('#theme-accent').selectOption(accent);await p.locator('#stats-handle').focus();
      const colors=await p.locator('#stats-card').evaluate(el=>{const cs=getComputedStyle(el),probe=document.createElement('i');probe.style.color='var(--accent)';el.append(probe);const accent=getComputedStyle(probe).color;probe.remove();return{accent,outline:cs.outlineColor,border:cs.borderTopColor}});
      assert.equal(colors.outline,colors.accent,JSON.stringify({theme,accent,colors}));assert.equal(colors.border,colors.accent,JSON.stringify({theme,accent,colors}));
    }
    const b=await p.locator('#stats-shell').boundingBox();
    await p.screenshot({path:out+'/floating-focused.png',clip:{x:b.x-6,y:b.y-6,width:b.width+12,height:b.height+12}});
  });
  await check('Filter sidebar is compact and the tablet grid keeps single gaps',async p=>{
    for(const width of [1524,900]){
      await p.setViewportSize({width,height:1000});await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
      if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      const m=await p.evaluate(()=>{
        const panel=document.querySelector('.filters'),form=document.querySelector('#filter-form');
        // Rhythm is measured inside a group: the four fieldsets are separated by
        // the group rule and its heading, which is structure, not a stray gap.
        const gaps=[];
        for(const group of form.querySelectorAll('.filter-group')){
          const fields=[...group.querySelectorAll(':scope>.field')];
          for(const a of fields){const ra=a.getBoundingClientRect();let best=Infinity;for(const b of fields){if(a===b)continue;const rb=b.getBoundingClientRect();if(Math.abs(ra.left-rb.left)<2&&rb.top>=ra.bottom-1)best=Math.min(best,rb.top-ra.bottom);}if(Number.isFinite(best))gaps.push(+best.toFixed(1));}
        }
        return {height:+panel.getBoundingClientRect().height.toFixed(1),formDisplay:getComputedStyle(form).display,gaps,groups:form.querySelectorAll('.filter-group').length};
      });
      assert.equal(m.groups,4,JSON.stringify({width,m}));
      assert.ok(m.gaps.every(g=>g<=14),JSON.stringify({width,m}));
      // Grouping adds four headings and their rules: 813.5px measured at 1524px.
      // The cap stays tight around it so a fifth group or an extra control fails.
      if(width===1524)assert.ok(m.height<=860,JSON.stringify({width,m}));
      const floor=await p.evaluate(()=>matchMedia('(pointer: coarse)').matches||innerWidth<=760?44:40);
      const control=await p.locator('#filter-form select').first().evaluate(el=>el.getBoundingClientRect().height);
      assert.ok(control>=floor,JSON.stringify({width,control,floor}));
    }
  });
  await check('Compact headers fit all widths, enlarged text and both themes',async p=>{
    for(const width of [320,390,760,820,950,1100,1250,1440,1920])for(const theme of ['dark','light'])for(const enlarged of [false,true]){
      await p.setViewportSize({width,height:1000});await p.locator('#theme-mode').selectOption(theme);
      await p.evaluate(on=>{document.querySelector('#compact-text')?.remove();if(on){const s=document.createElement('style');s.id='compact-text';s.textContent='body *:not(svg):not(svg *) { font-size:200% !important; }';document.head.append(s)}},false);
      // Double each rendered font independently, avoiding compounded inherited percentages.
      if(enlarged)await p.evaluate(()=>{const s=document.createElement('style');s.id='compact-text';s.textContent=[...document.querySelectorAll('h1,h2,.toolbar button,.chart-controls label,.chart-controls select,.chart-controls button,.chart-tabs button,.ranking-heading #sort,.pagination .view-menu>summary')].map((el,i)=>{el.dataset.compactText=i;return`[data-compact-text="${i}"]{font-size:${parseFloat(getComputedStyle(el).fontSize)*2}px!important}`}).join('\n');document.head.append(s)});
      const layout=await p.evaluate(()=>{
        const rect=el=>{const b=el.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,bottom:b.bottom}};
        const bad=[];
        for(const el of document.querySelectorAll('.app-bar .app-title,.toolbar button,.panel-header h2,.chart-controls label,.chart-controls button,.chart-tabs button,.ranking-heading #sort')){
          const r=rect(el),parent=rect(el.closest('.section-heading,.panel-header'));
          const inScroller=!!el.closest('.value-legend');
          if((!inScroller&&(r.left<parent.left-1||r.right>parent.right+1))||el.scrollWidth>el.clientWidth+2)bad.push({text:el.textContent.trim(),r,parent,scroll:el.scrollWidth,client:el.clientWidth});
        }
        const headerOverlaps=[...document.querySelectorAll('.section-heading,.panel-header')].filter(el=>{const title=el.querySelector('h1,h2'),controls=el.querySelector('.toolbar,.chart-controls,.chart-tabs,.table-controls,#sort');if(!title||!controls)return false;const a=rect(title),b=rect(controls);return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top}).map(el=>el.className);
        return{overflow:document.documentElement.scrollWidth>innerWidth,bad,headerOverlaps};
      });
      assert.equal(layout.overflow,false,JSON.stringify({width,theme,enlarged,layout}));assert.deepEqual(layout.bad,[],JSON.stringify({width,theme,enlarged,layout}));assert.deepEqual(layout.headerOverlaps,[],JSON.stringify({width,theme,enlarged,layout}));
      if([320,820,1440,1920].includes(width)&&!enlarged)await p.screenshot({path:`${out}/${width}-${theme}.png`,fullPage:true});
    }
  });
  await check('Filter icon glyphs centre on the field text and never overlap it',async p=>{
    // The phone container overrides input padding; the glyph must stay clear of
    // the value text AND sit on the text's centre line at every width. Fixed
    // pixel tops drift the moment an input's rendered height changes.
    for(const width of [390,430,760,1440]){
      await p.setViewportSize({width,height:844});await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
      if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      const m=await p.evaluate(()=>{
        const px=v=>parseFloat(v)||0;
        const box=e=>{const b=e.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,b:b.bottom,cy:(b.top+b.bottom)/2}};
        const search=box(document.querySelector('#search'));
        const icon=box(document.querySelector('.search-field>.icon'));
        const price=box(document.querySelector('#price-min'));
        const pre=box(document.querySelector('.currency-input>span'));
        return{search,icon,price,pre,
          searchPad:px(getComputedStyle(document.querySelector('#search')).paddingLeft),
          pricePad:px(getComputedStyle(document.querySelector('#price-min')).paddingLeft)};
      });
      // Clear of the text horizontally.
      assert.ok(m.icon.r<=m.search.l+m.searchPad+2,'search icon overlaps text '+JSON.stringify({width,m}));
      assert.ok(m.searchPad>=26,`search control text starts too close to the icon: ${m.searchPad}px`);
      assert.ok(m.pre.r<=m.price.l+m.pricePad+2,'currency prefix overlaps text '+JSON.stringify({width,m}));
      // The prefix is a flex sibling now, not an overlaid glyph with a 20px
      // gutter, so the clearance is measured from the prefix's right edge.
      assert.ok(m.price.l-m.pre.r>=2,`price control prefix sits too close to the text: ${(m.price.l-m.pre.r).toFixed(1)}px`);
      // Centred on the text line vertically.
      assert.ok(Math.abs(m.icon.cy-m.search.cy)<=1,'search glyph sits off-centre '+JSON.stringify({width,dy:m.icon.cy-m.search.cy}));
      assert.ok(Math.abs(m.pre.cy-m.price.cy)<=1,'currency glyph sits off-centre '+JSON.stringify({width,dy:m.pre.cy-m.price.cy}));
    }
  });
  await check('Phone charts and ranking compress onto the title line',async p=>{
    for(const width of [390,320]){
      await p.setViewportSize({width,height:844});
      const m=await p.evaluate(()=>{
        const rect=el=>{const r=el.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,mid:r.top+r.height/2}};
        const h=document.querySelector('.scatter-panel .panel-header'),h2=h.querySelector('h2'),controls=h.querySelector('.chart-controls');
        const labels=[...controls.querySelectorAll('label')].map(l=>{const sel=l.querySelector('select');const caption=[...l.childNodes].find(n=>n.nodeType===3&&n.textContent.trim())||[...l.querySelectorAll('span')].find(s=>s.dataset.i18n);const range=document.createRange();range.selectNodeContents(caption);const cap=range.getBoundingClientRect();const cx=r=>r.left+r.width/2;return{select:rect(sel),label:rect(l),direction:getComputedStyle(l).flexDirection,captionCx:cx(cap),selectCx:cx(sel.getBoundingClientRect())};});
        const rank=document.querySelector('.ranking-heading'),rh2=rank.querySelector('h2'),legend=rank.querySelector('.value-legend');
        const sort=rank.querySelector('#sort'),menu=document.querySelector('#view-menu>summary');
        return {header:rect(h),title:rect(h2),controls:rect(controls),expand:rect(controls.querySelector('#expand-chart')),labels,rank:{header:rect(rank),title:rect(rh2),legend:rect(legend),sort:rect(sort),menu:rect(menu)},overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.equal(m.overflow,false,JSON.stringify({width,m}));
      // The two chart options hold the 44px coarse floor, with the caption
      // stacked under them — the same shape as before, at the tap size the
      // phone needs. Width stays pinned to the 4.3em box that keeps both
      // options and the expand button on the title line.
      assert.ok(m.labels.every(l=>l.select.width<=66&&l.select.height>=44&&l.select.height<=48&&l.label.height>=l.select.height+6&&l.direction==='column-reverse'),JSON.stringify({width,m}));
      assert.ok(m.labels.every(l=>l.label.left>=m.header.left-1&&l.label.right<=m.header.right+1),JSON.stringify({width,m}));
      assert.ok(m.labels.every(l=>Math.abs(l.captionCx-l.selectCx)<=2),'captions centered under selects: '+JSON.stringify({width,captions:m.labels.map(l=>({captionCx:+l.captionCx.toFixed(1),selectCx:+l.selectCx.toFixed(1)}))}));
      assert.ok(m.rank.legend.right<=m.rank.header.right+1,JSON.stringify({width,m}));
      assert.ok(m.rank.menu.top>=m.rank.header.top-1&&m.rank.menu.bottom<=m.rank.header.bottom+1,'view trigger lives in the header: '+JSON.stringify({width,menu:m.rank.menu,header:m.rank.header}));
      await expect(p.locator('#stats-dock')).toBeHidden();
      if(width>=360){
        assert.ok(m.header.height<=72,JSON.stringify({width,m}));
        assert.ok(m.labels.every(l=>Math.abs(l.select.top-m.title.mid)<40),'option boxes share the title line: '+JSON.stringify({width,m}));
        assert.ok(Math.abs(m.expand.top-m.labels[0].select.top)<=1&&Math.abs(m.expand.height-m.labels[0].select.height)<=1,'option boxes and expand button share one line: '+JSON.stringify({width,m}));
        assert.ok(Math.abs(m.rank.sort.mid-m.rank.title.mid)<=6,'sort shares the title line: '+JSON.stringify({width,sort:m.rank.sort,title:m.rank.title}));
        assert.ok(m.rank.sort.left>=m.rank.title.right-1,JSON.stringify({width,m}));
        assert.ok(m.rank.menu.left>=m.rank.sort.right-1&&m.rank.menu.left-m.rank.sort.right<=12,'view trigger sits next to the sort: '+JSON.stringify({width,menu:m.rank.menu,sort:m.rank.sort}));
        assert.ok(m.rank.legend.top>=m.rank.title.bottom-2,'legend sits on its own flush row: '+JSON.stringify({width,legend:m.rank.legend,title:m.rank.title}));
      }else{
        assert.ok(m.rank.sort.top>=m.rank.title.bottom-2,'sort stacks below the title: '+JSON.stringify({width,sort:m.rank.sort,title:m.rank.title}));
        assert.ok(m.rank.sort.right>=m.rank.header.right-17,'stacked sort spans the row: '+JSON.stringify({width,sort:m.rank.sort,header:m.rank.header}));
        assert.ok(m.rank.legend.top>=m.rank.sort.bottom-2,'legend sits below the stacked sort: '+JSON.stringify({width,legend:m.rank.legend,sort:m.rank.sort}));
      }
    }
  });
  await check('Phone filter search and presets stay inside the panel gutters at dense size',async p=>{
    for(const width of [390,320]){
      await p.setViewportSize({width,height:844});await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
      if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      const m=await p.evaluate(()=>{
        const f=document.querySelector('.filters').getBoundingClientRect();
        const r=s=>document.querySelector(s).getBoundingClientRect();
        const controls=[...document.querySelectorAll('#filter-form select,#filter-form input:not([type=checkbox]):not([type=range]),.budget-presets button,.provider-picker>summary')].map(el=>({h:el.getBoundingClientRect().height,what:el.id||el.className||el.tagName}));
        return {f,s:r('.search-field'),b:r('.budget-presets'),controls,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.equal(m.overflow,false,JSON.stringify({width,overflow:m.overflow}));
      assert.ok(m.s.left>=m.f.left+8&&m.s.right<=m.f.right-8,JSON.stringify({width,s:m.s,f:m.f}));
      assert.ok(m.b.left>=m.f.left+8&&m.b.right<=m.f.right-8,JSON.stringify({width,b:m.b,f:m.f}));
      assert.ok(m.controls.every(c=>c.h>=44&&c.h<=48),JSON.stringify({width,controls:m.controls}));
    }
  });
  await check('Edit presets is centered under the price presets at every width',async p=>{
    for(const width of [390,760,1440]){
      await p.setViewportSize({width,height:1000});
      await p.goto(base);
      await p.waitForFunction(()=>!/Loading/.test(document.querySelector('#page-label')?.textContent||''));
      if(await p.locator('#filters').isHidden())await p.locator('#mobile-filter').click();
      const m=await p.evaluate(()=>{
        const tools=document.querySelector('.budget-tools'),field=tools.closest('.field');
        const f=field.getBoundingClientRect();
        const kids=[...tools.children].filter(el=>el.offsetParent!==null);
        const first=kids[0].getBoundingClientRect(),last=kids[kids.length-1].getBoundingClientRect();
        return{kids:kids.length,groupCx:(first.left+last.right)/2,fieldCx:(f.left+f.right)/2};
      });
      assert.ok(Math.abs(m.groupCx-m.fieldCx)<=1.5,JSON.stringify({width,m}));
    }
  });
  await check('The label lock is a footer toggle beside the legend, not plot chrome',async p=>{
    for(const width of [390,430,760,1440]){
      await p.setViewportSize({width,height:844});
      await p.goto(base);await p.waitForSelector('.point');
      // Hidden until hover labels are on: the lock only governs that mode.
      assert.equal(await p.evaluate(()=>!!document.querySelector('#label-lock')?.offsetParent),false,`lock hidden with labels off at ${width}`);
      await p.locator('#chart-labels').selectOption('floating');
      await expect(p.locator('#scatter.floating-labels')).toBeVisible();
      await expect(p.locator('#label-lock')).toBeVisible();
      const m=await p.evaluate(()=>{
        const r=e=>{const b=e.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}};
        const lock=r(document.querySelector('#label-lock'));
        const footer=r(document.querySelector('#scatter').closest('.scatter-panel').querySelector('.chart-footer'));
        const legend=r(document.querySelector('.chart-legend'));
        const plot=r(document.querySelector('#scatter>svg'));
        const cs=getComputedStyle(document.querySelector('#label-lock'));
        // DOM order is the wrap-independent half of "beside the legend".
        const kids=[...document.querySelector('#scatter').closest('.scatter-panel').querySelector('.chart-footer').children];
        const lockAfterLegend=kids.indexOf(document.querySelector('#label-lock'))>kids.indexOf(document.querySelector('.chart-legend'));
        return{lock,footer,legend,plot,lockAfterLegend,radius:cs.borderTopLeftRadius,borderStyle:cs.borderTopStyle,bg:cs.backgroundColor};
      });
      // In the footer row, beside the legend — never over the plot.
      assert.ok(m.lock.t>=m.footer.t-1&&m.lock.b<=m.footer.b+1,`lock sits on the footer row at ${width}: ${JSON.stringify({width,lock:m.lock,footer:m.footer})}`);
      // The footer is normal flow below the plot, so the test is disjointness,
      // not "above the plot's bottom edge" (which would only hold on desktop).
      const overlaps=m.lock.l<m.plot.r&&m.lock.r>m.plot.l&&m.lock.t<m.plot.b&&m.lock.b>m.plot.t;
      assert.equal(overlaps,false,`lock never occludes the plot at ${width}: ${JSON.stringify({width,lock:m.lock,plot:m.plot})}`);
      // The footer wraps on phones, so the contract is DOM order after the
      // legend plus "on the same row as the legend" only where it fits.
      assert.equal(m.lockAfterLegend,true,`lock follows the legend in the footer at ${width}`);
      if(width>=760)assert.ok(m.lock.l>=m.legend.r-1,`lock sits after the legend on one row at ${width}: ${JSON.stringify(m)}`);
      if(width>=760)assert.ok(Math.abs(m.lock.t-m.legend.t)<=22,`lock shares the legend's row at ${width}`);
      // Clear chrome on the control radius, with a solid rule.
      assert.equal(m.bg,'rgba(0, 0, 0, 0)',JSON.stringify({width,bg:m.bg}));
      assert.equal(m.borderStyle,'solid',JSON.stringify({width,borderStyle:m.borderStyle}));
      assert.equal(m.radius,'2px','lock chrome keeps the control radius '+JSON.stringify({width,m}));
      // Still a comfortable target.
      assert.ok(m.lock.h>=32,JSON.stringify({width,h:m.lock.h}));
      // And a real toggle.
      await p.locator('#label-lock').click();
      await expect(p.locator('#label-lock')).toHaveAttribute('aria-pressed','true');
      await p.locator('#label-lock').click();
      await expect(p.locator('#label-lock')).toHaveAttribute('aria-pressed','false');
    }
  });
  await check('Token allowance tabs stay beside the title on one row in the longest locales',async p=>{
    // English is the shortest realistic title; Spanish ("Asignación de
    // tokens" + "Por $1"/"Asignación") and German/Russian stress the row at
    // the narrow widths where the English-only guard used to false-pass. The
    // html lang attribute is asserted so a dropped ?lang cannot silently turn
    // this back into an English-only test.
    for(const lang of ['en','es','de','ru']){
      await p.setViewportSize({width:390,height:844});
      await p.goto(base+'/?lang='+encodeURIComponent(lang));await p.waitForSelector('.bar-row');
      assert.equal(await p.evaluate(()=>document.documentElement.lang),lang,'locale did not apply');
      for(const width of [360,390,430,760]){
        await p.setViewportSize({width,height:844});
        const m=await p.evaluate(()=>{
          const h=document.querySelector('.efficiency-panel .panel-header');
          const t=h.querySelector('.chart-tabs'),title=h.querySelector('h2');
          const r=e=>{const b=e.getBoundingClientRect();return{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height,mid:b.top+b.height/2}};
          return{header:r(h),tab:r(t),title:r(title),buttons:[...t.querySelectorAll('button')].map(r),dir:getComputedStyle(h).direction};
        });
        // Direct same-row guard: the title and switch must overlap vertically.
        // A wrapped switch can still start to the right of the title's right
        // edge while sitting entirely on the next line — the silent-wrap band
        // the legacy horizontal/height/width trio passed.
        assert.ok(m.title.top<m.tab.bottom&&m.tab.top<m.title.bottom,'tabs occupy a second row '+JSON.stringify({lang,width,m}));
        // Same row: title and switch share a vertical centre. A header that
        // wraps drops the switch a row lower even when its left edge happens
        // to line up past the title (the es false pass this guard missed).
        assert.ok(Math.abs(m.title.mid-m.tab.mid)<=2,'tabs leave the title row '+JSON.stringify({lang,width,m}));
        // Beside each other along the inline axis in either writing direction:
        // the title ends where the switch starts (logical, not physical left).
        const titleEnd=m.dir==='rtl'?m.title.left:m.title.right;
        const tabStart=m.dir==='rtl'?m.tab.right:m.tab.left;
        assert.ok(m.dir==='rtl'?titleEnd>=tabStart-1:titleEnd<=tabStart+1,'switch leaves the title flow '+JSON.stringify({lang,width,m}));
        // One line of switch buttons: a wrapped tab group can still centre on
        // the title while its own second line hides the alternative measure.
        assert.ok(m.buttons.every(b=>Math.abs(b.mid-m.buttons[0].mid)<=1),'tab buttons wrap inside the switch '+JSON.stringify({lang,width,m}));
        // The header stays a single compact row: its height is one control row
        // plus the 8px block padding, never a second wrapped line.
        assert.ok(m.header.height<=Math.max(m.title.height,m.tab.height)+17,JSON.stringify({lang,width,m}));
        // The switch stays a minority of the header so the title keeps its space.
        assert.ok(m.tab.width<m.header.width*.6,JSON.stringify({lang,width,m}));
      }
    }
  });
  await check('Phone card layout hides the density option that cannot apply',async p=>{
    // Density does nothing to card-layout rows, so the option is not shown.
    await p.setViewportSize({width:390,height:844});
    await p.goto(base,{timeout:SLOW});await p.waitForSelector('.bar-row',{timeout:SLOW});
    await p.locator('#view-menu>summary').scrollIntoViewIfNeeded();
    await p.locator('#view-menu>summary').click();
    await expect(p.locator('.view-menu-panel')).toBeVisible();
    await expect(p.locator('.view-menu-density')).toHaveCount(1);
    await expect(p.locator('input[name="rank-density"]').first()).toBeHidden();
  });
  await check('Footer omits crossed-out jump links and keeps the remaining controls',async p=>{
    await expect(p.locator('.site-nav a[href="#explorer"],.site-nav a[href="#landscape"]')).toHaveCount(0);
    await p.locator('.site-nav [data-open-method]').click();await expect(p.locator('#modal')).toBeVisible();await p.keyboard.press('Escape');
    for(const selector of ['#theme-mode','#theme-accent','footer [data-open-data]'])await expect(p.locator(selector).first()).toBeVisible();
  });
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
}finally{await browser.close()}
