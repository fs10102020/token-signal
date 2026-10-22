#!/usr/bin/env node
// S3 PoC probe: proves the split core+en module serves English without any
// locale request, loads a locale on demand, deep-links a non-English locale,
// falls back to English when a locale module is unreachable, and never
// prefetches the other ten dictionaries.
import fs from 'node:fs';
import {chromium} from 'playwright';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:3123';
const OUT = process.env.OUT || '/tmp/s3-poc-results.json';
const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const checks = [];
const failures = [];
const evidence = {};
function check(name, condition, detail = '') {
  if (condition) {
    checks.push({name, ok: true, detail});
    console.log('PASS', name, detail);
  } else {
    failures.push({name, detail});
    console.log('FAIL', name, detail);
  }
}
const i18nRequests = page => {
  const list = [];
  page.on('request', request => {
    const url = request.url();
    if (/\/i18n(\.js|\/)/.test(url)) list.push(url.replace(BASE, ''));
  });
  return list;
};
const waitReady = page => page.waitForSelector('.bar-row', {timeout: 30000});
const text = (page, selector) => page.locator(selector).innerText();
const resources = page => page.evaluate(() => performance.getEntriesByType('resource')
  .filter(entry => /\/i18n(\.js|\/)/.test(entry.name))
  .map(entry => ({name: new URL(entry.name).pathname, transfer: entry.transferSize, encoded: entry.encodedBodySize, decoded: entry.decodedBodySize})));

const browser = process.env.CDP_URL
  ? await chromium.connectOverCDP(process.env.CDP_URL, {timeout: 30000})
  : await chromium.launch({executablePath, headless: true, args: ['--disable-dev-shm-usage']});
try {
  // 1. English cold load: core only.
  {
    const context = await browser.newContext({viewport: {width: 1440, height: 1000}, colorScheme: 'dark'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const requests = i18nRequests(page);
    await page.goto(BASE + '/');
    await waitReady(page);
    await page.waitForTimeout(400);
    evidence.en = {
      title: await page.title(),
      heading: await text(page, 'h1[data-i18n="heading.title"]'),
      htmlLang: await page.evaluate(() => document.documentElement.lang),
      langSelect: await page.locator('#lang-mode').inputValue(),
      i18nRequests: requests,
      resources: await resources(page),
    };
    check('en: no per-locale module requested', requests.filter(url => url.startsWith('/i18n/')).length === 0, JSON.stringify(requests));
    check('en: only i18n.js core requested', requests.filter(url => url === '/i18n.js').length === 1, JSON.stringify(requests));
    check('en: English title rendered', evidence.en.title.startsWith('Token Signal — Intelligence'), evidence.en.title);
    check('en: html lang is en', evidence.en.htmlLang === 'en', evidence.en.htmlLang);
    check('en: no page errors', errors.length === 0, errors.join('; '));
    // No idle prefetch: wait past the SW registration/idle window.
    await page.waitForTimeout(4500);
    check('en: no idle prefetch of other locales', requests.filter(url => url.startsWith('/i18n/')).length === 0, JSON.stringify(requests));
    await context.close();
  }

  // 2. Runtime switch to zh-CN loads that one module.
  {
    const context = await browser.newContext({viewport: {width: 1440, height: 1000}, colorScheme: 'dark'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const requests = i18nRequests(page);
    await page.goto(BASE + '/');
    await waitReady(page);
    const response = page.waitForResponse(res => res.url().endsWith('/i18n/zh-CN.js'), {timeout: 15000});
    await page.selectOption('#lang-mode', 'zh-CN');
    const localeResponse = await response;
    await page.waitForFunction(() => document.querySelector('h1[data-i18n="heading.title"]')?.textContent.includes('订阅'), null, {timeout: 15000});
    evidence.zhSwitch = {
      status: localeResponse.status(),
      title: await page.title(),
      heading: await text(page, 'h1[data-i18n="heading.title"]'),
      htmlLang: await page.evaluate(() => document.documentElement.lang),
      dir: await page.evaluate(() => document.documentElement.dir),
      langSelect: await page.locator('#lang-mode').inputValue(),
      i18nRequests: requests,
      resources: await resources(page),
    };
    check('zh switch: locale module fetched once', requests.filter(url => url === '/i18n/zh-CN.js').length === 1, JSON.stringify(requests));
    check('zh switch: locale response 200', localeResponse.status() === 200, String(localeResponse.status()));
    check('zh switch: Chinese heading rendered', evidence.zhSwitch.heading.includes('订阅'), evidence.zhSwitch.heading);
    check('zh switch: html lang is zh-CN', evidence.zhSwitch.htmlLang === 'zh-CN', evidence.zhSwitch.htmlLang);
    check('zh switch: no other locale fetched', requests.filter(url => url.startsWith('/i18n/') && !url.endsWith('/zh-CN.js')).length === 0, JSON.stringify(requests));
    check('zh switch: no page errors', errors.length === 0, errors.join('; '));
    await context.close();
  }

  // 3. Deep link ?lang=ar: locale loads before the first render, RTL applies.
  {
    const context = await browser.newContext({viewport: {width: 1440, height: 1000}, colorScheme: 'dark'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const requests = i18nRequests(page);
    await page.goto(BASE + '/?lang=ar');
    await waitReady(page);
    evidence.ar = {
      title: await page.title(),
      heading: await text(page, 'h1[data-i18n="heading.title"]'),
      htmlLang: await page.evaluate(() => document.documentElement.lang),
      dir: await page.evaluate(() => document.documentElement.dir),
      langSelect: await page.locator('#lang-mode').inputValue(),
      i18nRequests: requests,
    };
    check('ar deep link: ar module requested', requests.includes('/i18n/ar.js'), JSON.stringify(requests));
    check('ar deep link: only ar requested', requests.filter(url => url.startsWith('/i18n/') && !url.endsWith('/ar.js')).length === 0, JSON.stringify(requests));
    check('ar deep link: html dir is rtl', evidence.ar.dir === 'rtl', evidence.ar.dir);
    check('ar deep link: html lang is ar', evidence.ar.htmlLang === 'ar', evidence.ar.htmlLang);
    check('ar deep link: Arabic heading rendered', /[\u0600-\u06ff]/.test(evidence.ar.heading), evidence.ar.heading);
    check('ar deep link: no page errors', errors.length === 0, errors.join('; '));
    await context.close();
  }

  // 4. A blocked locale module falls back to English instead of a broken page.
  {
    const context = await browser.newContext({viewport: {width: 1440, height: 1000}, colorScheme: 'dark'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/i18n/es.js', route => route.abort());
    await page.goto(BASE + '/?lang=es');
    await waitReady(page);
    await page.waitForTimeout(300);
    evidence.esBlocked = {
      title: await page.title(),
      htmlLang: await page.evaluate(() => document.documentElement.lang),
      langSelect: await page.locator('#lang-mode').inputValue(),
      // The failed load must not leave the page half-translated: title/h1/select agree on en.
      heading: await text(page, 'h1[data-i18n="heading.title"]'),
    };
    check('blocked es: falls back to English title', evidence.esBlocked.title.startsWith('Token Signal — Intelligence'), evidence.esBlocked.title);
    check('blocked es: html lang falls back to en', evidence.esBlocked.htmlLang === 'en', evidence.esBlocked.htmlLang);
    check('blocked es: picker reflects en', evidence.esBlocked.langSelect === 'en', evidence.esBlocked.langSelect);
    check('blocked es: no uncaught page error', errors.length === 0, errors.join('; '));
    await context.close();
  }
} finally {
  await browser.close();
}
const report = {base: BASE, generatedAt: new Date().toISOString(), checks, failures, evidence};
fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');
console.log(`\n${checks.length} passed, ${failures.length} failed -> ${OUT}`);
if (failures.length) process.exitCode = 1;
