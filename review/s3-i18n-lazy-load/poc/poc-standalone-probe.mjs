import fs from 'node:fs';
import {chromium} from 'playwright';
const browser = await chromium.connectOverCDP(process.env.CDP_URL || 'http://127.0.0.1:9333', {timeout: 30000});
const html = process.env.STANDALONE || '/tmp/s3-standalone-poc.html';
const results = {};
const failures = [];
const check = (name, ok, detail = '') => {
  console.log(ok ? 'PASS' : 'FAIL', name, detail);
  if (!ok) failures.push({name, detail});
};
for (const [label, query, expect] of [
  ['en', '', {lang: 'en', title: 'Token Signal — Intelligence', dir: 'ltr'}],
  ['zh', '?lang=zh-CN', {lang: 'zh-CN', title: 'Token Signal — 智能', dir: 'ltr'}],
  ['ja', '?lang=ja', {lang: 'ja', title: 'Token Signal — インテリジェンス', dir: 'ltr'}],
  ['ar', '?lang=ar', {lang: 'ar', title: 'Token Signal — الذكاء', dir: 'rtl'}],
]) {
  const context = await browser.newContext({viewport: {width: 1440, height: 1000}, colorScheme: 'dark'});
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
  page.on('request', request => { if (request.url().includes('/i18n')) requests.push(request.url()); });
  await page.goto('file://' + html + query, {waitUntil: 'load', timeout: 60000});
  await page.waitForSelector('.bar-row', {timeout: 60000});
  await page.waitForTimeout(500);
  const state = {
    title: await page.title(),
    heading: await page.locator('h1').first().textContent(),
    htmlLang: await page.evaluate(() => document.documentElement.lang),
    dir: await page.evaluate(() => document.documentElement.dir),
    langSelect: await page.locator('#lang-mode').inputValue(),
    rows: await page.locator('.bar-row').count(),
    localeRequests: requests,
    errors,
  };
  results[label] = state;
  check(`${label}: title matches`, state.title.startsWith(expect.title), state.title);
  check(`${label}: html lang`, state.htmlLang === expect.lang, state.htmlLang);
  check(`${label}: dir`, state.dir === expect.dir, state.dir);
  check(`${label}: picker follows locale`, state.langSelect === expect.lang, state.langSelect);
  check(`${label}: rows rendered`, state.rows > 0, String(state.rows));
  check(`${label}: no locale fetch on file://`, requests.length === 0, JSON.stringify(requests));
  check(`${label}: no console/page errors`, errors.length === 0, errors.join('; '));
  await context.close();
}
fs.writeFileSync(process.env.OUT || '/tmp/s3-standalone-results.json', JSON.stringify({html, results, failures}, null, 2) + '\n');
await browser.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nall standalone checks passed');
if (failures.length) process.exitCode = 1;
