// Phase A regressions: the score column is kind-aware everywhere the active
// benchmark names it — ranking header, chart title/axis, point labels, detail
// modal and the mobile :before label — the round '?' term badge is gone from
// the ranking header, the sparse-board coverage hint reflects the board's
// scored count, and the header sort indicators never announce a stale
// direction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-score-labels';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const checks=[],errors=[],failures=[];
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
try{
  // A1: every kind names the score column, on every surface.
  await check('score labels follow the benchmark kind on header, chart, point labels, detail modal and mobile',async p=>{
    const cases=[
      // [benchmark, header label, kind noun, chart title, point-label fragment]
      ['aa-intelligence-5.0.2','Intelligence','Intelligence','Intelligence vs. cost','intelligence'],
      ['aa-intelligence-4.3.2','Intelligence','Intelligence','Intelligence vs. cost','intelligence'],
      ['aa-coding-2.1','Coding score','Coding','Coding score vs. cost','coding score'],
      ['vals-index-2.2','Intelligence','Intelligence','Intelligence vs. cost','intelligence'],
      ['vals-vibe-code-1.1.1','Coding score','Coding','Coding score vs. cost','coding score'],
      ['vals-terminal-bench-4','Agentic score','Agentic','Agentic score vs. cost','agentic score'],
      ['board-aa-coding-agent','Coding score','Coding','Coding score vs. cost','coding score'],
      ['board-terminal-bench-4','Agentic score','Agentic','Agentic score vs. cost','agentic score'],
      ['board-deepswe-1-1','Agentic score','Agentic','Agentic score vs. cost','agentic score'],
      ['board-code-arena','Arena score','Arena','Arena score vs. cost','arena score'],
      ['board-agent-arena','Arena score','Arena','Arena score vs. cost','arena score'],
      ['board-open-design-arena','Arena score','Arena','Arena score vs. cost','arena score'],
    ];
    for(const [benchmark,header,title,chartTitle,labelFragment] of cases){
      // The ranking header, the chart axis, the detail stat and the phone-card
      // :before all read the dictionary as written — sentence case, never caps.
      const upper=header;
      await p.goto(`${base}?benchmark=${benchmark}`);await p.waitForSelector('.bar-row');
      assert.equal(await p.locator('#score-column').textContent(),header,`${benchmark}: ranking header`);
      assert.equal(await p.locator('#chart-title').textContent(),chartTitle,`${benchmark}: chart title`);
      // The round '?' term badge is gone; the column header itself names the
      // score, and no term button may remain in the ranking header.
      assert.equal(await p.locator('.ranking-heading .term,.ranking-table thead .term').count(),0,`${benchmark}: no round term badge in the ranking header`);
      assert.equal(await p.getByRole('button',{name:`What is the ${title.toLowerCase()} score?`}).count(),0,`${benchmark}: no score term button`);
      // The y axis reads as a plain noun phrase and names the same measure as
      // the ranking header: no arrow, no middot, no shorthand.
      const axis=(await p.locator('#scatter .axis-label').first().textContent()).trim();
      assert.equal(axis,header,`${benchmark}: chart axis "${axis}"`);
      assert.ok(!/[↑→·]/.test(axis),`${benchmark}: the axis carries no arrow or middot: "${axis}"`);
      const pointLabel=await p.locator('.point').first().getAttribute('aria-label');
      assert.ok(pointLabel.includes(labelFragment),`${benchmark}: point label "${pointLabel}"`);
      await p.locator('#ranking-body .model-link').first().click();
      await p.waitForSelector('#modal-content .detail-grid');
      const statLabel=await p.locator('#modal-content .detail-grid .detail-stat').nth(2).locator('span').first().textContent();
      assert.equal(statLabel,upper,`${benchmark}: detail modal stat`);
      await p.keyboard.press('Escape');
      await p.waitForFunction(()=>!document.querySelector('#modal').open);
      await p.setViewportSize({width:360,height:844});
      const before=await p.locator('#ranking-body tr').first().locator('td:nth-child(4)').evaluate(el=>getComputedStyle(el,'::before').content);
      assert.ok(before.includes(upper),`${benchmark}: mobile :before "${before}"`);
      await p.setViewportSize({width:1440,height:1000});
    }
  });

  // A2: sparse boards surface their scored counts next to the unmatched note.
  await check('sparse-board hint shows the scored count for upstream boards and stays hidden otherwise',async p=>{
    const points=await (await p.context().request.get(base+'/data/points.json')).json();
    const meta=await (await p.context().request.get(base+'/data/meta.json')).json();
    const tb4=meta.benchmarks['board-terminal-bench-4'];
    await p.goto(`${base}?benchmark=board-terminal-bench-4`);await p.waitForSelector('.bar-row');
    const note=p.locator('#sparse-note');
    assert.equal(await note.textContent(),`${tb4.count} of ${points.points.length} options scored on ${tb4.label}.`,'TB4 sparse hint');
    assert.equal(await note.isVisible(),true,'TB4 sparse hint is visible');
    assert.equal(await note.getAttribute('role'),'status','TB4 sparse hint status role');
    await p.goto(`${base}?benchmark=aa-intelligence-4.3.2`);await p.waitForSelector('.bar-row');
    assert.equal(await p.locator('#sparse-note').textContent(),'','reviewed benchmark has no sparse hint');
    assert.equal(await p.locator('#sparse-note').isVisible(),false,'reviewed benchmark hint stays hidden');
  });

  // A3: sort indicators are reflective, decorative and mirrored by aria-sort.
  await check('sort arrows reflect the active sort, stay hidden from accessible names and pair with aria-sort',async p=>{
    await p.goto(base);await p.waitForSelector('#ranking-body tr');
    assert.equal(await p.getByRole('columnheader',{name:/[↑↓]/}).count(),0,'no column header may announce an arrow');
    for(const arrow of await p.locator('.sort-arrow').all())assert.equal(await arrow.getAttribute('aria-hidden'),'true','arrows are decorative');
    const states=[['value','ascending','cost','↑'],['intelligence','descending','score','↓'],['monthly','ascending','fee','↑'],['allowance','descending','allowance','↓']];
    for(const [sort,ariaSort,column,arrow] of states){
      await p.locator('#sort').selectOption(sort);
      for(const [id,col] of [['score-th','score'],['fee-th','fee'],['cost-th','cost'],['allowance-th','allowance']])
        assert.equal(await p.locator(`#${id}`).getAttribute('aria-sort'),col===column?ariaSort:'none',`${sort}: ${id} aria-sort`);
      const active=p.locator(`[data-sort-arrow="${column}"]`);
      assert.equal(await active.textContent(),arrow,`${sort}: active arrow glyph`);
      assert.equal(await active.isVisible(),true,`${sort}: active arrow visible`);
      for(const other of await p.locator('.sort-arrow').all())
        if(await other.getAttribute('data-sort-arrow')!==column)assert.equal(await other.isVisible(),false,`${sort}: inactive arrows hidden`);
    }
  });
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({base,checks,failures,errors},null,2));
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({checks:checks.length,failures:failures.length,errors:errors.length}));
}finally{await browser.close()}
