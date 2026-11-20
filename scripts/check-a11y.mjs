// Accessibility verification: axe-core across the state matrix, keyboard
// journeys, ARIA snapshots, token contrast, forced colors, increased contrast
// and reflow. Serious/critical axe findings fail the suite; lesser findings are
// recorded for review.
//
//   env TEST_URL=http://127.0.0.1:3000 node scripts/check-a11y.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const axeSource=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-a11y';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],failures=[],errors=[],axeFindings=[];
const AXE_TAGS=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
const ok=name=>{checks.push(name);console.log('PASS',name)};
async function check(name,run){
  const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(`${name}: ${e.message}`));
  p.on('console',m=>{if(m.type()==='error')errors.push(`${name}: console ${m.text()}`)});
  try{await p.goto(base);await p.waitForSelector('.bar-row');await run(p);ok(name);}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message);}
  finally{await context.close();}
}
async function axeRun(p,label){
  await p.addScriptTag({content:axeSource});
  const result=await p.evaluate(async tags=>await axe.run(document,{runOnly:{type:'tag',values:tags},resultTypes:['violations']}),AXE_TAGS);
  for(const violation of result.violations){
    axeFindings.push({label,id:violation.id,impact:violation.impact,help:violation.help,nodes:violation.nodes.slice(0,6).map(n=>({target:n.target,summary:n.failureSummary}))});
  }
  const blocking=result.violations.filter(v=>v.impact==='serious'||v.impact==='critical');
  assert.deepEqual(blocking.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length})),[],`${label}: axe serious/critical findings`);
}
// A point is actionable (click/tap) only where scoring makes it the topmost hit
// target; neighbouring markers can paint over a point's own centre, so tests pick
// the first hit-testable point instead of a possibly covered first-in-DOM one.
async function tapTopmostPoint(p,sel='#scatter .point'){
  const id=await p.evaluate(`((sel)=>{const pts=[...document.querySelectorAll(sel)];
    const el=pts.find(el=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return false;
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el;});
    return el?.dataset.point||null;})('${sel}')`);
  assert.ok(id,'a hit-testable chart point must exist');
  await p.locator(`.point[data-point="${id}"]`).click();
  return id;
}
// Keyboard flow: arrow until the focused point is a rendered singleton (its own
// marker is the whole 14 CSS-pixel near-group), where Enter opens the full
// detail dialog instead of the chooser.
async function focusSingleton(p){
  const isSingleton=id=>p.evaluate(sid=>{
    const el=document.querySelector(`.point[data-point="${sid}"]`);if(!el)return false;
    const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
    let cluster=0;
    for(const q of document.querySelectorAll('#scatter .point')){
      const b=q.getBoundingClientRect();
      if(Math.hypot(b.x+b.width/2-cx,b.y+b.height/2-cy)<14)cluster+=Number(q.dataset.overlap||1);
    }
    return String(cluster)===el.dataset.overlap;
  },id);
  for(let i=0;i<40;i++){
    const id=await p.evaluate(()=>document.activeElement?.dataset?.point||null);
    if(id&&await isSingleton(id))return id;
    await p.keyboard.press('ArrowRight');
  }
  throw new Error('no singleton chart point reachable by ArrowRight');
}
try{
  // 1. Full state matrix in both themes and all five accents.
  await check('axe: both themes and all five accents have no serious or critical findings',async p=>{
    for(const theme of ['dark','light'])for(const accent of ['blue','lime','teal','violet','amber']){
      await p.locator('#theme-mode').selectOption(theme);
      await p.locator('#theme-accent').selectOption(accent);
      await p.waitForTimeout(120);
      await axeRun(p,`${theme}/${accent}`);
    }
  });

  // 2. Dialogs.
  await check('axe: detail, comparison, methodology, coverage and pricing dialogs',async p=>{
    await p.locator('.row-arrow').first().click();
    await p.waitForSelector('#modal-content .detail-grid');await axeRun(p,'detail');await p.keyboard.press('Escape');
    await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();
    await p.locator('#open-compare').click();await p.waitForSelector('.compare-table');await axeRun(p,'comparison');await p.keyboard.press('Escape');
    await p.locator('[data-open-method]').first().click();await p.waitForSelector('.method-grid');await axeRun(p,'methodology');
    await p.locator('[data-open-pricing]').click();await p.waitForSelector('#modal-content h2');await axeRun(p,'pricing');await p.keyboard.press('Escape');
    await p.locator('[data-open-data]').click();await p.locator('#modal-content [data-open-coverage]').click();await p.waitForSelector('.coverage-list');await axeRun(p,'coverage');await p.keyboard.press('Escape');
    await p.locator('#clear-compare').click();
  });

  // 3. Responsive states: mobile filters, expanded chart, selected point.
  await check('axe: mobile filters, expanded chart and selected point',async p=>{
    await p.setViewportSize({width:390,height:844});
    await p.locator('#mobile-filter').click();
    await p.waitForTimeout(200);
    await axeRun(p,'mobile filters');
    // The active-filter strip is one named group once it holds a chip, so its
    // controls are announced together; the name comes from the dictionary.
    await p.locator('[data-budget="20"]').click();
    await p.waitForSelector('#active-filters .filter-chip');
    assert.equal(await p.getByRole('group',{name:'Active filters'}).count(),1,'the active-filter strip is a named group');
    await p.locator('#active-filters [data-clear-filter="priceMax"]').click();
    assert.equal(await p.locator('#active-filters .filter-chip').count(),0,'the probe chip clears');
    await p.setViewportSize({width:1440,height:1000});
    await p.locator('#expand-chart').click();await p.waitForTimeout(250);await axeRun(p,'expanded chart');
    await p.locator('#expand-chart').click();await p.waitForTimeout(150);
    await tapTopmostPoint(p,'#scatter .point:not(.point-dimmed)');await p.waitForTimeout(150);await axeRun(p,'selected point');
  });

  // 4. High-contrast and forced-colors environments.
  await check('axe: forced colors and increased contrast',async p=>{
    await axeRun(p,'default');
  });
  for(const [name,options] of [['forced-colors',{forcedColors:'active'}],['increased-contrast',{contrast:'more'}]]){
    const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark',...options});
    const p=await context.newPage();
    await p.goto(base);await p.waitForSelector('.bar-row');
    await axeRun(p,name);
    const blank=await p.evaluate(()=>{const body=document.body.getBoundingClientRect();return body.width<100||body.height<100;});
    assert.equal(blank,false,`${name}: page rendered`);
    await context.close();
  }
  ok('axe: forced colors and increased contrast render without serious findings');

  // 5. Keyboard journey: names, visibility and focus indicators.
  await check('keyboard: complete tab journey keeps named, visible focus with a ring',async p=>{
    const seen=new Set(),problems=[];
    for(let i=0;i<90;i++){
      await p.keyboard.press('Tab');
      const state=await p.evaluate(()=>{
        const el=document.activeElement;
        if(!el)return null;
        const style=getComputedStyle(el),rect=el.getBoundingClientRect();
        const name=el.getAttribute('aria-label')||el.labels?.[0]?.textContent?.trim()||el.textContent?.trim().replace(/\s+/g,' ').slice(0,60)||el.getAttribute('title')||el.getAttribute('alt')||'';
        let ring=style.outlineStyle!=='none'||style.boxShadow!=='none'||style.filter!=='none';
        // The floating card documents whole-card focus: the handle itself has no
        // outline; the card draws it on :has(.stats-handle:focus-visible).
        if(el.id==='stats-handle'){const card=el.closest('.stats-card');if(card){const cs=getComputedStyle(card);ring=cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth||'0')>=1;}}
        return{tag:el.tagName,id:el.id,cls:String(el.className||'').slice(0,40),name,ring,visible:rect.width>1&&rect.height>1,body:el===document.body,x:Math.round(rect.x),y:Math.round(rect.y)};
      });
      if(!state)break;
      if(state.body)break;
      const key=[state.tag,state.id,state.cls,state.name,state.x,state.y].join('|');
      seen.add(key);
      if(!state.name||state.name.length<2)problems.push({step:i,type:'name',...state});
      if(!state.visible)problems.push({step:i,type:'visible',...state});
      if(!state.ring)problems.push({step:i,type:'ring',...state});
    }
    assert.ok(seen.size>=25,`tab journey reached only ${seen.size} unique stops`);
    assert.deepEqual(problems,[],JSON.stringify(problems.slice(0,8)));
  });

  // 6. Chart keyboard journey.
  await check('keyboard: chart arrows select, Enter opens details, Escape restores focus',async p=>{
    const first=p.locator('.point').first();
    await first.focus();
    const firstLabel=await first.getAttribute('aria-label');
    const focused=()=>p.evaluate(()=>({id:document.activeElement?.dataset?.point||null,label:document.activeElement?.getAttribute('aria-label')||''}));
    await p.keyboard.press('ArrowRight');
    const moved=await focused();
    assert.ok(moved.id&&moved.label!==firstLabel,'ArrowRight moves chart focus');
    assert.equal(await p.locator(`.point-selected[data-point="${moved.id}"]`).count(),1,'the focused point is the selected one');
    // A singleton near-group opens the detail dialog directly; ArrowRight again if needed.
    await focusSingleton(p);
    await p.keyboard.press('Enter');
    await p.waitForSelector('#modal-content .detail-grid');
    await p.keyboard.press('Escape');
    assert.match(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')||''),/.+,.+,/,'focus returns to the chart point');
    await p.keyboard.press(' ');
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-pressed')),'true');
    await p.keyboard.press('Escape');
    assert.match(await p.locator('#chart-focus-status').textContent(),/selection cleared/i);
  });

  // 6b. The open dialog keeps keyboard focus inside itself.
  await check('keyboard: modal traps Tab focus inside the dialog',async p=>{
    await p.locator('[data-open-method]').first().click();
    await p.waitForSelector('#modal[open]');
    assert.equal(await p.locator('#modal').getAttribute('role'),'dialog','the modal is a dialog');
    assert.equal(await p.locator('#modal').getAttribute('aria-modal'),'true','the modal is marked modal');
    for(let i=0;i<15;i++){
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(()=>document.querySelector('#modal').contains(document.activeElement)),true,`focus escaped the dialog after ${i+1} tabs`);
    }
    await p.keyboard.down('Shift');await p.keyboard.press('Tab');await p.keyboard.up('Shift');
    assert.equal(await p.evaluate(()=>document.querySelector('#modal').contains(document.activeElement)),true,'shift+tab wraps inside the dialog');
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!document.querySelector('#modal').open);
  });

  // 7. ARIA snapshots for the critical regions.
  await check('ARIA snapshots expose the header, chart, ranking, tray and dialogs',async p=>{
    const snapshots={
      header:await p.locator('.app-bar').ariaSnapshot(),
      chart:await p.locator('.scatter-panel').ariaSnapshot(),
      ranking:await p.locator('.ranking-panel').ariaSnapshot(),
    };
    await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();
    snapshots.tray=await p.locator('#compare-tray').ariaSnapshot();
    await p.locator('#open-compare').click();
    snapshots.compareDialog=await p.locator('#modal').ariaSnapshot();
    await p.keyboard.press('Escape');
    await p.locator('#clear-compare').click();
    fs.writeFileSync(path.join(out,'aria-snapshots.json'),JSON.stringify(snapshots,null,2));
    assert.match(snapshots.header,/- button "Filters"/);
    assert.match(snapshots.header,/- button "Views"/);
    assert.equal(/- group "Quick views"/.test(snapshots.header),false,'the preset strip left the bar');
    assert.match(snapshots.chart,/Interactive scatter plot/);
    assert.match(snapshots.chart,/Selected chart option/);
    assert.match(snapshots.ranking,/- table/);
    assert.match(snapshots.ranking,/button "Details for /);
    // Sort direction is carried by aria-sort; the ↑/↓ glyphs must never leak
    // into a column header's accessible name.
    assert.equal(await p.getByRole('columnheader',{name:/[↑↓]/}).count(),0,'column headers must not announce an arrow');
    assert.equal(await p.locator('#cost-th').getAttribute('aria-sort'),'ascending','default value sort is ascending on cost');
    assert.equal(await p.locator('#score-th').getAttribute('aria-sort'),'none','unsorted columns are not sorted');
    assert.equal(await p.locator('[data-sort-arrow="cost"]').getAttribute('aria-hidden'),'true','sort arrows stay decorative');
    assert.match(snapshots.tray,/button "Remove /);
    assert.match(snapshots.compareDialog,/- heading "Compare options"/);
  });

  // 8. Focus restoration across dialogs, comparison removal and docking.
  await check('focus: dialog close, comparison removal and card docking restore focus',async p=>{
    const method=p.locator('[data-open-method]').first();
    await method.focus();await p.keyboard.press('Enter');
    await p.waitForSelector('.method-grid');await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement?.hasAttribute('data-open-method')),true,'methodology returns focus');
    await p.locator('.compare-checkbox').nth(0).check();await p.locator('.compare-checkbox').nth(1).check();
    await p.locator('.compare-chip button').first().focus();
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement?.matches('.compare-chip button,.compare-checkbox,#sort')),true,'removal moves focus to a sensible target');
    await p.locator('#clear-compare').click();
    await p.locator('#stats-handle').focus();await p.keyboard.press('End');await p.waitForTimeout(650);
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.statsDocked!==undefined),true);
    assert.equal(await p.evaluate(()=>document.activeElement?.id),'stats-dock');
    await p.keyboard.press('Enter');await p.waitForTimeout(650);
    assert.equal(await p.evaluate(()=>document.activeElement?.id),'stats-handle');
  });

  // 9. No programmatic focus may land on the inert native select carrier: a
  //    listbox replaces each <select> with a visible trigger, and the carrier
  //    stays in the DOM at opacity 0 / clip-path inset(50%). This walks the
  //    paths that used to focus it by id.
  await check('focus lands on the visible listbox trigger, never the clipped native select',async p=>{
    const focused=()=>p.evaluate(()=>{
      const el=document.activeElement;if(!el)return {none:true};
      const cs=getComputedStyle(el);
      return{id:el.id,opacity:cs.opacity,clip:cs.clipPath,visible:el.getClientRects().length>0,
        native:el.matches('select.listbox-native')||!!el.closest('.listbox-native')};
    });
    const assertVisible=async(label)=>{
      const f=await focused();
      assert.equal(f.native??false,false,`${label}: focus must not land on the native carrier ${JSON.stringify(f)}`);
      assert.notEqual(f.opacity,'0',`${label}: focus target must not be transparent ${JSON.stringify(f)}`);
      assert.notEqual(f.clip,'inset(50%)',`${label}: focus target must not be clipped ${JSON.stringify(f)}`);
      assert.equal(f.visible,true,`${label}: focus target must have a box ${JSON.stringify(f)}`);
      return f;
    };
    // a) the chart panel's Clear button
    await p.locator('.point').first().focus();
    await p.keyboard.press(' ');
    await p.locator('#clear-chart-focus').click();
    assert.equal((await assertVisible('chart Clear')).id,'chart-labels-trigger','chart Clear returns to the labels trigger');
    // b) Escape while focus sits inside the selection panel
    await p.locator('.point').first().focus();
    await p.keyboard.press(' ');
    await p.locator('#chart-selection .button').first().focus();
    await p.keyboard.press('Escape');
    assert.equal((await assertVisible('chart Escape')).id,'chart-labels-trigger','Escape returns to the labels trigger');
    // c) a label[for] on a listboxed field forwards to the trigger
    await p.evaluate(()=>document.querySelector('label[for="benchmark"]').click());
    assert.equal((await assertVisible('label[for=benchmark]')).id,'benchmark-trigger','the field label focuses the visible trigger');
    // d) the comparison-removal fallback. Remove the last chip: with the tray
    //    empty and no checkbox focus left, focus must land on a visible target
    //    rather than the clipped #sort carrier.
    await p.locator('.compare-checkbox').nth(0).check();
    await p.locator('.compare-chip button').first().focus();
    await p.keyboard.press('Enter');
    await assertVisible('comparison removal');
  });

  // 10. Rendered token contrast for both themes and all accents, plus focus rings.
  await check('contrast: text, fills and boundaries hold in both themes and all five accents',async p=>{
    for(const theme of ['dark','light'])for(const accent of ['blue','lime','teal','violet','amber']){
      await p.locator('#theme-mode').selectOption(theme);
      await p.locator('#theme-accent').selectOption(accent);
      await p.waitForTimeout(100);
      const result=await p.evaluate(()=>{
        const root=getComputedStyle(document.documentElement);
        const norm=v=>{v=String(v).trim();
          if(v.startsWith('#')){const h=(v.length===4?[...v.slice(1)].map(c=>c+c).join(''):v.slice(1)).match(/[\da-f]{2}/gi);return h?h.map(x=>parseInt(x,16)/255):[0,0,0];}
          if(v.startsWith('rgb'))return v.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255);
          if(v.startsWith('color(srgb'))return v.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x>1?x/255:x);
          return[0,0,0];};
        const lum=c=>norm(c).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
        const pair=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
        const probe=decl=>{const e=document.createElement('i');e.style.color=decl;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;};
        const v=n=>probe(`var(${n})`);
        const surfaces={surface:v('--surface'),surface2:v('--surface-2'),tint:v('--tint'),ground:v('--ground')};
        const text={ink:v('--ink'),muted:v('--ink-muted'),accent:v('--accent'),ok:v('--ok'),warn:v('--warn'),bad:v('--bad')};
        const failures=[];
        for(const [tn,tv] of Object.entries(text))for(const [sn,sv] of Object.entries(surfaces)){
          if(tn==='ink'||tn==='muted'){if(pair(tv,sv)<4.5)failures.push(`${tn} on ${sn}`);}
          else if(sn!=='ground'&&pair(tv,sv)<4.5)failures.push(`${tn} on ${sn}`);
        }
        if(pair(v('--accent-fill-ink'),v('--accent-fill'))<4.5)failures.push('fill ink');
        const ring=probe('var(--accent)');
        for(const [sn,sv] of Object.entries(surfaces))if(pair(ring,sv)<3)failures.push(`focus ring on ${sn}`);
        return{failures};
      });
      assert.deepEqual(result.failures,[],`${theme}/${accent}: ${JSON.stringify(result.failures)}`);
    }
  });

  // 10. Control boundaries and the non-color grade channel: WCAG 1.4.11 wants a
  // 3:1 boundary on interactive controls, and 1.4.1 forbids colour-only meaning.
  await check('contrast: control boundaries reach 3:1 and grade carries weight, not only colour',async p=>{
    for(const theme of ['dark','light']){
      await p.locator('#theme-mode').selectOption(theme);
      await p.waitForTimeout(120);
      const result=await p.evaluate(()=>{
        const norm=v=>{v=String(v).trim();
          if(v.startsWith('#')){const h=(v.length===4?[...v.slice(1)].map(c=>c+c).join(''):v.slice(1)).match(/[\da-f]{2}/gi);return h?h.map(x=>parseInt(x,16)/255):[0,0,0];}
          if(v.startsWith('rgb'))return v.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255);
          if(v.startsWith('color(srgb'))return v.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x>1?x/255:x);
          return[0,0,0];};
        const lum=c=>norm(c).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
        const pair=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
        const bgOf=el=>{let n=el;while(n){const c=getComputedStyle(n).backgroundColor;if(c&&c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c;n=n.parentElement;}return '#ffffff';};
        const failures=[];
        for(const sel of ['input#search','select#benchmark','.button','.chip:not(.active)','.fee-band:not(.active)','.icon-button']){
          const el=document.querySelector(sel);if(!el)continue;
          const s=getComputedStyle(el);
          // A zero-width border is as invisible as a transparent one, so it is a
          // failure rather than a skip: skipping let a regression that deleted a
          // control's boundary pass this check vacuously.
          if(parseFloat(s.borderTopWidth)===0){failures.push(`${sel} has no boundary width (a zero-width border is not a visible boundary)`);continue;}
          // A selected chip may drop its boundary because the tinted fill is the
          // boundary; an unselected control must keep a visible one.
          if(s.borderTopColor==='rgba(0, 0, 0, 0)'){failures.push(`${sel} has no visible boundary`);continue;}
          // A boundary must be distinguishable from what it sits on and from the
          // fill it encloses; the weaker of the two ratios is the real one.
          const ratio=Math.min(pair(s.borderTopColor,bgOf(el)),pair(s.borderTopColor,bgOf(el.parentElement||el)));
          if(ratio<3)failures.push(`${sel} boundary ${ratio.toFixed(2)}:1`);
        }
        const activeFee=document.querySelector('.fee-band.active');
        if(activeFee){const s=getComputedStyle(activeFee);if(s.backgroundColor==='rgba(0, 0, 0, 0)')failures.push('the selected fee band has neither boundary nor fill');}
        // The grade is colour PLUS font weight: weight is the channel that
        // survives colour blindness and greyscale, so shape-dots are gone and
        // the three weights must stay distinct. A single view renders one grade
        // (grade is relative to the current selection), so probe the three
        // classes directly instead of reading one row.
        const dots=document.querySelectorAll('.grade-mark,.green-dot,.yellow-dot,.red-dot,.term').length;
        const gradedNames=[...document.querySelectorAll('#ranking-body .model-name')].filter(n=>/value-(great|okay|poor)/.test(n.className));
        const graded=gradedNames.length;
        // Each graded row restates its grade as text, so the weight channel is
        // never the only thing a screen reader has to infer.
        const srGrade=gradedNames.filter(n=>{
          const text=(n.closest('tr')?.querySelector('.sr-only')?.textContent||'').trim().toLowerCase();
          return /^(great|okay|poor) value in this selection$/.test(text);
        }).length;
        const probe=document.createElement('div');probe.style.display='none';document.body.append(probe);
        const treatments=new Set();
        for(const g of ['great','okay','poor']){
          const s=document.createElement('span');s.className=`value-${g}`;probe.append(s);
          const c=getComputedStyle(s);treatments.add(`${c.fontWeight}|${c.color}`);
        }
        probe.remove();
        return{failures,dots,graded,srGrade,shapes:treatments.size};
      });
      assert.deepEqual(result.failures,[],`${theme}: ${JSON.stringify(result.failures)}`);
      assert.ok(result.graded>0,'fixture precondition: graded rows are rendered');
      assert.equal(result.dots,0,'no status dot or round term badge may survive the ranking');
      assert.equal(result.srGrade,result.graded,'every graded row names its grade in text for screen readers');
      assert.equal(result.shapes,3,`the three grades differ in weight and colour, got ${result.shapes} distinct treatments`);
    }
  });

  // 11. Reflow at 320px and 200% text.
  await check('reflow: 320px and 200% text keep five landmarks without horizontal scrolling',async p=>{
    for(const [width,zoom] of [[320,1],[720,1]]){
      await p.setViewportSize({width,height:900});
      if(zoom!==1)await p.evaluate(z=>document.documentElement.style.fontSize=z+'%',zoom*100);
      await p.waitForTimeout(200);
      const m=await p.evaluate(()=>{
        const landmarks=['#explorer','.site-footer','#filters','.scatter-panel','.ranking-panel'];
        return{overflow:document.documentElement.scrollWidth>innerWidth,
          present:landmarks.filter(s=>document.querySelector(s)).length,
          scrollContainers:[...document.querySelectorAll('.table-scroll,.value-legend,.color-key>div')].every(el=>getComputedStyle(el).overflowX!=='visible')};
      });
      assert.equal(m.overflow,false,`horizontal overflow at ${width}px`);
      assert.equal(m.present,5);
      assert.equal(m.scrollContainers,true);
    }
    await p.evaluate(()=>document.documentElement.style.fontSize='200%');
    await p.setViewportSize({width:720,height:900});await p.waitForTimeout(200);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no overflow at 200% text');
  });

  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({base,checks,failures,errors,axeFindings},null,2));
  assert.deepEqual(failures,[]);
  const serious=axeFindings.filter(f=>f.impact==='serious'||f.impact==='critical').length;
  console.log(JSON.stringify({checks:checks.length,failures:failures.length,errors:errors.length,axeFindings:axeFindings.length,axeSerious:serious}));
}finally{await browser.close()}
