// All-configurations rows mint "<base>::<configuration_id>" ids that never
// enter the normalized snapshot. Detail, copy, watchlist, comparison and
// value grades must resolve them against the base offer instead of silently
// no-oping or falling back to 'okay'.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalize,selectRows,expandConfigurations,defaults} from '../model.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-expanded-actions';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[],failures=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
async function check(name,run){
  const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark',permissions:['clipboard-read','clipboard-write']});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(`${name}: ${e.message}`));
  p.on('console',m=>{if(m.type()==='error')errors.push(`${name}: console ${m.text()}`)});
  try{await run(p);ok(name);}
  catch(e){failures.push({name,error:e.message});console.error('FAIL',name,e.message);}
  finally{await context.close();}
}
const canonical=id=>String(id).slice(0,id.lastIndexOf('::'));
try{
  // Expected state comes from the same model pipeline the app uses.
  const data=JSON.parse(fs.readFileSync('data/points.json','utf8'));
  const meta=JSON.parse(fs.readFileSync('data/meta.json','utf8'));
  const cfg=JSON.parse(fs.readFileSync('data/board-configurations.json','utf8'));
  const view={...defaults,benchmark:'board-terminal-bench-4',q:'luna'};
  const norm=normalize(data,meta);
  const baseIds=new Set(norm.map(p=>p.id));
  const sel=selectRows(norm,view);
  const expandedList=expandConfigurations(sel.rows.map(r=>r),cfg,view.benchmark);
  const pageOne=expandedList.slice(0,12);
  const expectedGrade=new Map(pageOne.map(p=>[p.id,sel.grades.get(canonical(p.id))||'okay']));
  const expandedPage=pageOne.filter(p=>!baseIds.has(p.id));
  assert.ok(expandedPage.length>=4,`fixture must expose expanded rows (${expandedPage.length})`);
  assert.ok(new Set(expandedPage.map(p=>expectedGrade.get(p.id))).size>1,'fixture must grade expanded rows differently');
  const url=`${base}?benchmark=board-terminal-bench-4&configuration=all&q=luna`;

  await check('expanded rows open detail, copy, watch, compare and grade against their base offer',async p=>{
    await p.goto(url);
    await p.waitForSelector('#ranking-body tr');
    await p.waitForFunction(ids=>{const known=new Set(ids);return[...document.querySelectorAll('#ranking-body .model-link')].some(el=>!known.has(el.dataset.detail));},[...baseIds]);
    const rows=await p.evaluate(()=>[...document.querySelectorAll('#ranking-body tr')].map(tr=>{
      const link=tr.querySelector('.model-link');
      return{detail:link?.dataset.detail||null,compare:tr.querySelector('.compare-checkbox')?.dataset.compare||null,display:link?.querySelector('.model-name')?.textContent||''};
    }));
    const expanded=rows.filter(r=>r.detail&&!baseIds.has(r.detail));
    assert.ok(expanded.length>=4,`expanded configuration rows must render (${expanded.length} of ${rows.length})`);

    // Detail: the dialog opens for the expanded row and names its model.
    const first=expanded[0];
    await p.locator(`.model-link[data-detail="${first.detail}"]`).click();
    await p.waitForSelector('#modal-content .detail-grid');
    assert.equal((await p.locator('#modal-content h2').textContent()).trim(),first.display,'detail dialog names the expanded row');
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!document.querySelector('#modal').open);

    // Copy: the row button writes the row to the clipboard.
    await p.locator(`.row-copy[data-copy-row="${first.detail}"]`).click();
    await p.waitForFunction(()=>!document.querySelector('#toast').hidden);
    assert.equal((await p.locator('#toast').textContent()).trim(),'Row copied.');
    const clip=await p.evaluate(()=>navigator.clipboard.readText());
    assert.ok(clip.includes(first.display)&&clip.includes(' | '),`clipboard carries the row (${clip})`);

    // Watchlist: toggling an expanded row stores the base offer id.
    const star=p.locator(`tr:has(.model-link[data-detail="${first.detail}"]) .watch-toggle`);
    await star.click();
    assert.equal(await star.getAttribute('aria-pressed'),'true','star reflects the base watch state');
    const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('ts-views')||'{}'));
    const watching=stored.watching||[];
    assert.equal(watching.length,1,JSON.stringify(watching));
    assert.equal(watching[0],canonical(first.detail),'watchlist stores the base offer id');
    assert.ok(baseIds.has(watching[0]),'stored watch id exists in the snapshot');

    // Comparison: two expanded rows from distinct offers reach the tray.
    const picks=[],seen=new Set();
    for(const r of expanded){if(r.compare&&!seen.has(r.compare)){seen.add(r.compare);picks.push(r);}if(picks.length===2)break;}
    assert.equal(picks.length,2,'two expanded rows with distinct offers');
    for(const r of picks)await p.locator(`tr:has(.model-link[data-detail="${r.detail}"]) .compare-checkbox`).check();
    assert.equal((await p.locator('#compare-count').textContent()).trim(),'2','compare tray counts both offers');
    await p.locator('#open-compare').click();
    await p.waitForSelector('.compare-table');
    const headers=await p.locator('.compare-table thead').textContent();
    for(const r of picks)assert.ok(headers.includes(r.display),`comparison names ${r.display}`);
    await p.keyboard.press('Escape');
    await p.locator('#clear-compare').click();

    // Grades: every expanded row wears its base offer's value grade.
    const classes=await p.evaluate(()=>[...document.querySelectorAll('#ranking-body tr')].map(tr=>{
      const link=tr.querySelector('.model-link');if(!link)return null;
      return{detail:link.dataset.detail,cls:[...link.querySelector('.model-name').classList].find(c=>c.startsWith('value-'))||null};
    }));
    const shown=classes.filter(c=>c&&!baseIds.has(c.detail));
    assert.equal(shown.length,expanded.length,'all expanded rows graded');
    for(const c of shown)assert.equal(c.cls,`value-${expectedGrade.get(c.detail)}`,`expanded row ${c.detail}: ${c.cls}`);
  });
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({base,checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({checks:checks.length,failures:failures.length,errors:errors.length}));
}finally{await browser.close()}
