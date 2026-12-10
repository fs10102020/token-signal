// PWA offline release: manifest and icons, cached reloads, update/clear
// controls, disabled upstream refresh offline, and a manifest-free standalone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath||'playwright');
const {expect}=await import(modulePath?new URL('test.mjs',pathToFileURL(modulePath)).href:'playwright/test');
const base=process.env.TEST_URL||'http://127.0.0.1:3001';
const out=process.env.QA_OUTPUT||'/var/tmp/token-signal-offline';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--disable-dev-shm-usage']});
const errors=[],checks=[];
const ok=name=>{checks.push(name);console.log('PASS',name)};
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url())});
  await p.goto(base);await expect(p.locator('.bar-row')).toHaveCount(5);
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});
  const manifestResponse=await context.request.get(base+'/manifest.webmanifest');
  assert.equal(manifestResponse.status(),200);
  const manifest=await manifestResponse.json();
  assert.equal(manifest.name,'Token Signal');assert.ok(manifest.icons.length>=2);
  for(const icon of manifest.icons)assert.equal((await context.request.get(base+icon.src)).status(),200,icon.src);
  assert.equal((await context.request.get(base+'/sw.js')).status(),200);
  // The release cache holds the verified files, keyed by the data hashes.
  const cachesBefore=await p.evaluate(()=>caches.keys());
  assert.ok(cachesBefore.some(key=>key.startsWith('token-signal-')),JSON.stringify(cachesBefore));
  ok('Service worker controls the page; manifest, icons and release cache are present');
  await context.setOffline(true);
  await p.reload();await expect(p.locator('.bar-row')).toHaveCount(5);
  await expect(p.locator('#refresh')).toBeDisabled();
  await p.locator('#footer-device>summary').click();await p.locator('[data-open-offline]').click();
  await expect(p.locator('#offline-note')).toContainText('offline');
  await p.screenshot({path:out+'/offline.png'});
  await p.keyboard.press('Escape');
  await context.setOffline(false);
  ok('Offline reload renders the cached release and disables upstream refresh');
  await p.locator('#footer-device>summary').click();await p.locator('[data-open-offline]').click();
  await expect(p.locator('#sw-update')).toBeVisible();
  await p.locator('#sw-update').click();
  // The build revision answers "which release is this tab running?" — it must
  // name the commit the data bundle was published from, not a stale cached shell.
  const buildText=await p.locator('#offline-build').textContent();
  const expectedCommit=JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url))).commit.slice(0,7);
  assert.match(buildText||'',new RegExp(expectedCommit),`the offline dialog must name the build revision ${expectedCommit}; got ${buildText}`);
  await expect(p.locator('#offline-note')).toContainText('current');
  await p.locator('#sw-clear').click();
  await expect(p.locator('#offline-note')).toContainText('cleared');
  const cachesAfter=await p.evaluate(()=>caches.keys());
  assert.equal(cachesAfter.filter(key=>key.startsWith('token-signal-')).length,0,JSON.stringify(cachesAfter));
  await p.keyboard.press('Escape');
  ok('Update check and confirmed clear-offline-data controls work');
  if(process.env.STANDALONE_PATH){
    const file=await context.newPage();
    file.on('pageerror',e=>errors.push(e.message));
    await file.goto('file://'+process.env.STANDALONE_PATH);await file.waitForSelector('.bar-row');
    assert.equal(await file.evaluate(()=>!!navigator.serviceWorker?.controller),false);
    assert.equal(await file.locator('link[rel="manifest"]').count(),0);
    assert.equal(await file.locator('#footer-device [data-open-offline]').count(),1);
    await file.locator('#views').click();await expect(file.locator('#modal')).toBeVisible();
    await expect(file.locator('#modal-content')).toContainText('Saved views');
    await file.keyboard.press('Escape');
    await file.close();
    ok('Standalone edition never registers a service worker or manifest link');
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));
}finally{await browser.close()}
