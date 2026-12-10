// Detail-modal evidence folds, the unmatched per-point list, and the expanded
// methodology dialog. The evidence bundle is served from the pinned downloads
// pack (no live fetch); the standalone edition degrades without links.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {normalize,selectRows,scoreOf,costOf,defaults} from '../model.js';
import { UPSTREAM_ADOPTED_CSV } from './generate-downloads.mjs';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-evidence';
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/'))errors.push(`${r.status()} ${r.url()}`)});
  const data=await (await context.request.get(base+'/data/points.json')).json();
  const meta=await (await context.request.get(base+'/data/meta.json')).json();
  const all=normalize(data,meta);
  // Every adopted row carries at least one evidence link and every link is an
  // absolute https URL, so no fold can ever render a dead or scheme-less href.
  const bundle=await (await context.request.get(base+'/data/downloads/adopted.json')).json();
  const bundleEntries=Object.entries(bundle.entries);
  assert.equal(bundleEntries.length,410,'the evidence bundle carries every adopted row');
  for(const [id,entry] of bundleEntries){
    assert.ok(entry.evidence&&entry.evidence.length>=1,`${id} carries no evidence link`);
    for(const link of entry.evidence)assert.match(link.url,/^https:\/\//,`${id} has a scheme-less evidence link: ${link.url}`);
  }
  ok(`All ${bundleEntries.length} adopted rows carry an absolute https evidence link`);
  const unmatchedCount=state=>selectRows(all,state).rows.filter(p=>!(scoreOf(p,state)!=null&&costOf(p,state)>0)).length;
  await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});

  // 1. The detail modal shows the adopted decision note from the pinned bundle
  // with an evidence-link fold and an original-language fold; the fetched file
  // is the same bundled download, never a live upstream request.
  await p.locator('#search').fill('ChatGPT Plus');
  await p.locator('.model-link[data-detail="chatgpt_plus::gpt-5.6-sol"]').click();
  const evidenceBox=p.locator('#detail-evidence');
  await expect(evidenceBox).toContainText('Not workload-normalized: the sample has no token breakdown',{timeout:15000});
  await expect(evidenceBox).toContainText('Source: awesome-coding-plan, measured 2026-07-30');
  const folds=evidenceBox.locator('details.evidence-fold');
  const original=p.locator('#detail-evidence details.evidence-fold').last();
  await expect(original).not.toHaveAttribute('open','');
  await original.locator('summary').click();
  await expect(original).toContainText('未折算');
  // This row's own notes name no vendor page, so its fold carries the
  // commit-pinned upstream record it was adopted from instead of nothing.
  await expect(folds).toHaveCount(2);
  const adoptedFold=p.locator('#detail-evidence details.evidence-fold').first();
  await adoptedFold.locator('summary').click();
  const adoptedHrefs=await adoptedFold.locator('a').evaluateAll(els=>els.map(el=>el.getAttribute('href')));
  assert.deepEqual(adoptedHrefs,[`${UPSTREAM_ADOPTED_CSV}`],'the link-less row cites the pinned upstream record');
  ok('Detail evidence shows the English decision note with the original record folded away');

  await p.keyboard.press('Escape');
  await p.locator('#search').fill('Devin Pro');
  await p.locator('.model-link[data-detail="devin_pro::claude-opus-5.5"]').click();
  await expect(p.locator('#detail-evidence')).toContainText('Devin CLI',{timeout:15000});
  const links=p.locator('#detail-evidence details.evidence-fold').first();
  await links.locator('summary').click();
  await expect(links).toContainText('devin-pro-opus55-round1-2026-11-01.json');
  // A fold can cite more than one upstream surface (this row cites the vendor's
  // billing doc as well as the pinned dataset), so assert the pinned revision is
  // present somewhere in the fold instead of pinning the first link.
  const hrefs=await links.locator('a').evaluateAll(els=>els.map(el=>el.getAttribute('href')));
  assert.ok(hrefs.length>=1,'the evidence fold lists at least one link');
  const pinned=hrefs.filter(h=>/^https:\/\/github\.com\/[A-Za-z0-9]+\/real-api-pricing\/blob\/e525d84760f85eb3008184eb251a4663321d9f0a\/data\//.test(h));
  assert.ok(pinned.length>=1,`at least one evidence link is pinned to the upstream revision; got ${JSON.stringify(hrefs)}`);
  assert.equal(hrefs.filter(h=>!/^https:\/\//.test(String(h))).length,0,'every evidence link is an absolute https URL, never a scheme-less href');
  assert.equal(await links.locator('a[target="_blank"][rel="noopener noreferrer"]').count(),await links.locator('a').count(),'every evidence link is external-safe');
  await p.keyboard.press('Escape');
  ok('Evidence folds list per-point links pinned to the upstream revision');

  // 2. Unmatched points become a fold with per-point buttons instead of a bare
  // count line; the list populates lazily so rendering stays cheap on sparse
  // boards, and each button opens that point's details.
  await p.locator('#search').fill('');
  const expectedDefault=unmatchedCount(defaults);
  assert.ok(expectedDefault>0,'fixture precondition: the default board has unmatched points');
  const fold=p.locator('#unmatched-note');
  assert.equal(await fold.evaluate(el=>el.tagName),'DETAILS');
  await expect(p.locator('#unmatched-summary')).toContainText(`${expectedDefault} plans have no score on this benchmark`);
  assert.equal(await p.locator('#unmatched-list button').count(),0,'the list stays empty until the fold opens');
  await p.locator('#unmatched-summary').click();
  await expect(p.locator('#unmatched-list button')).toHaveCount(expectedDefault);
  const firstNames=await p.locator('#unmatched-list button').evaluateAll(els=>els.map(el=>el.querySelector('span')?.textContent.trim()??el.textContent.trim()));
  const expectedNames=selectRows(all,defaults).rows.filter(p=>!(scoreOf(p,defaults)!=null&&costOf(p,defaults)>0)).map(p=>p.display);
  assert.deepEqual(firstNames,expectedNames);
  await p.locator('#unmatched-list button').first().click();
  await expect(p.locator('#modal')).toBeVisible();
  const opened=await p.locator('#modal-content h2').textContent();
  assert.equal(opened,expectedNames[0],'the button opens that exact point');
  await p.keyboard.press('Escape');
  ok(`Unmatched fold lists all ${expectedDefault} points lazily and opens their details`);

  await p.locator('#search').fill('');
  await p.selectOption('#benchmark','board-terminal-bench-4');
  const tb4={...defaults,benchmark:'board-terminal-bench-4'};
  const expectedTb4=unmatchedCount(tb4);
  await expect(p.locator('#unmatched-summary')).toContainText(`${expectedTb4} plans have no score on this benchmark`);
  await expect(p.locator('#unmatched-list button')).toHaveCount(0);
  ok('Sparse boards update the fold count and re-populate on demand');

  // 3. The methodology dialog expands with the saturated-use floor rationale,
  // the Anthropic cache-write caveat, the source list and the archive note.
  await p.locator('.site-nav [data-open-method]').click();
  const method=p.locator('#modal-content');
  await expect(method).toContainText('Saturated-use floor');
  await expect(method).toContainText('cache writes');
  await expect(method).toContainText('five-minute cache writes');
  await expect(method).toContainText('Archived revisions');
  assert.ok(await method.locator('a[href="https://github.com/Fei2411/real-api-pricing"]').count()>=1,'upstream source link');
  assert.ok(await method.locator('a[href="https://artificialanalysis.ai/leaderboards/models"]').count()>=1,'AA source link');
  assert.equal(await method.locator('.method-box').count(),6,'one box per rule in the methodology grid');
  await p.keyboard.press('Escape');
  ok('Methodology explains the floor, the cache-write caveat, sources and archive handling');

  // 4. Standing unmetered offer (devin_pro::swe-2, promo_until: null) renders in the
  // chart fence and ranking row as ≈$0 without an expiry promo note. Dated expiring
  // promotions remain unit-tested in tests/model.test.mjs against an isolated payload.
  await p.goto(base);await expect(p.locator('.point').first()).toBeVisible({timeout:30000});
  assert.equal(await p.locator('#scatter .promo-fence').count(),1,'standing unmetered offer draws its chart fence');
  await expect(p.locator('#scatter .promo-fence')).toContainText('≈$0');
  await expect(p.locator('#scatter .promo-fence')).not.toContainText('promo until');
  await p.locator('#search').fill('SWE-2');
  await expect(p.locator('#page-label')).toContainText('1–1 of 1 option');
  await expect(p.locator('#ranking-body tr').first().locator('.effective-money')).toContainText('≈$0');
  assert.equal(await p.locator('#ranking-body .promo-note').count(),0,'a standing unmetered offer renders no dated promo expiry note');
  await p.locator('#search').fill('');
  ok('Standing unmetered offer draws chart fence and ≈$0 row without dated promo note');

  if(process.env.STANDALONE_PATH){
    const file=await context.newPage();file.on('pageerror',e=>errors.push(e.message));
    await file.goto('file://'+process.env.STANDALONE_PATH);await file.waitForSelector('.point');
    await file.locator('#search').fill('ChatGPT Plus');
    await file.locator('.model-link[data-detail="chatgpt_plus::gpt-5.6-sol"]').click();
    await expect(file.locator('#detail-evidence')).toContainText('not available in this edition',{timeout:15000});
    await expect(file.locator('#detail-evidence details.evidence-fold')).toHaveCount(0);
    await file.keyboard.press('Escape');await file.close();
    ok('Standalone file:// detail degrades without dead evidence links');
  }
  assert.deepEqual(errors,[]);ok('No page errors or failed first-party requests');
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors,expectedDefault,expectedTb4},null,2));
  console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
