// i18n core: locale key parity, interpolation, URL/storage validation, the CN
// plan-name map and the yi-unit token formatting. These run DOM-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LANGS,DEFAULT_LANG,LANG_KEY,validLang,t,setLang,getLang,tokensFor,planZh,interpolate} from '../i18n.js';
import {RTL_LANGS} from '../i18n.js';
import {messages} from '../i18n.js';
import {escapeHTML as esc} from '../model.js';

// The shipped locale set. Every locale must carry the identical key set with
// non-empty strings, the same {placeholder} names and the same inline HTML
// tags as en (the suites interpolate and inject these values directly).
const SHIPPED_LANGS = ['en','zh-CN','es','hi','ar','bn','pt-BR','ru','ur','id','de','ja'];
const placeholders = value => [...String(value).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
const htmlTags = value => [...String(value).matchAll(/<\/?([a-z]+)[^>]*>/gi)].map(m => m[1].toLowerCase()).sort().join(',');

test('LANGS ships exactly the twelve supported locales', () => {
  assert.deepEqual(LANGS, SHIPPED_LANGS);
});

test('ar and ur are the right-to-left locales', () => {
  assert.deepEqual(RTL_LANGS, ['ar', 'ur']);
  for (const code of RTL_LANGS) assert.ok(LANGS.includes(code), `${code} is a shipped locale`);
});

test('every locale carries the same key set, non-empty strings, placeholders and inline HTML', () => {
  const en = Object.keys(messages.en).sort();
  for (const locale of SHIPPED_LANGS) {
    const dict = messages[locale];
    assert.ok(dict, `${locale} dictionary is missing`);
    assert.deepEqual(Object.keys(dict).sort(), en, `${locale} keys must match en keys`);
    for (const key of en) {
      assert.ok(typeof dict[key] === 'string' && dict[key].length, `${locale}.${key} is empty`);
      assert.equal(placeholders(dict[key]), placeholders(messages.en[key]), `${locale}.${key} placeholders differ from en`);
      assert.equal(htmlTags(dict[key]), htmlTags(messages.en[key]), `${locale}.${key} inline HTML differs from en`);
    }
  }
});

test('pricing dialog copy is esc()-clean: plain-text heading, fixed escaped glmBody variables', () => {
  for (const locale of SHIPPED_LANGS) {
    const heading = messages[locale]['pricing.heading'];
    assert.ok(!/&(?:amp|lt|gt|quot|apos|#\d+);/.test(heading), `${locale}.pricing.heading must be plain text: the call site escapes it`);
  }
  assert.equal(messages.en['pricing.heading'], 'Prices & eligibility');
  for (const locale of SHIPPED_LANGS) {
    assert.equal(placeholders(messages[locale]['pricing.glmBody']), 'global,legacy', `${locale}.pricing.glmBody variables must stay fixed so the call site escapes each one`);
  }
  setLang('en');
  // The call site renders esc(t('pricing.heading')) and esc()'d variables inside
  // the glmBody anchor template: entities in the source would double-encode, and
  // an unescaped variable could break out of the href attribute.
  assert.equal(esc(t('pricing.heading')), 'Prices &amp; eligibility');
  const fragment = t('pricing.glmBody', {legacy: esc('https://docs.z.ai/x" onmouseover="alert(1)'), global: esc('https://docs.z.ai/devpack/overview')});
  assert.match(fragment, /href="https:\/\/docs\.z\.ai\/x&quot; onmouseover=&quot;alert\(1\)"/, 'escaped sources cannot break out of the href attribute');
});

test('t() interpolates {name} values, falls back to en, and returns the key for unknowns', () => {
  setLang('zh-CN');
  assert.equal(interpolate('{n} of {m}', {n: 3, m: 9}), '3 of 9');
  assert.equal(t('announce.resultsPlural', {count: 12, from: 1, to: 12, sort: '最佳价值'}), '12 个匹配选项。第 1–12 项。按“最佳价值”排序。');
  assert.equal(t('missing.key.nonexistent'), 'missing.key.nonexistent');
  setLang('en');
  assert.equal(t('announce.resultsPlural', {count: 12, from: 1, to: 12, sort: 'Best value'}), '12 matching options. Showing 1 to 12. Sorted by Best value.');
});

test('setLang accepts only supported locales and normalizes aliases', () => {
  assert.equal(validLang('en'), 'en');
  assert.equal(validLang('zh-CN'), 'zh-CN');
  assert.equal(validLang('zh'), 'zh-CN');
  assert.equal(validLang('zh-cn'), 'zh-CN');
  assert.equal(validLang('zh-hans'), 'zh-CN');
  assert.equal(validLang('fr'), null);
  assert.equal(validLang(''), null);
  for (const code of ['es', 'hi', 'ar', 'bn', 'ru', 'ur', 'id', 'de', 'ja']) assert.equal(validLang(code), code, `${code} is a supported locale`);
  assert.equal(validLang('pt'), 'pt-BR');
  assert.equal(validLang('pt-br'), 'pt-BR');
  assert.equal(validLang('PT-BR'), 'pt-BR');
  setLang('fr');
  assert.equal(getLang(), DEFAULT_LANG);
  setLang('zh');
  assert.equal(getLang(), 'zh-CN');
  setLang('en');
  assert.equal(LANG_KEY, 'ts-lang');
});

test('tokensFor formats token counts in yi/wan units for zh and keeps the en units', () => {
  assert.equal(tokensFor(18334000000, 'zh-CN'), '183.34亿');
  assert.equal(tokensFor(305000000, 'zh-CN'), '3.05亿');
  assert.equal(tokensFor(10300000, 'zh-CN'), '1030万');
  assert.equal(tokensFor(9500, 'zh-CN'), '9,500');
  assert.equal(tokensFor(18334000000, 'en'), '18.33B');
  assert.equal(tokensFor(305000000, 'en'), '305M');
  assert.equal(tokensFor(null, 'zh-CN'), '—');
  assert.equal(tokensFor(Infinity, 'zh-CN'), '不限量');
  assert.equal(tokensFor(Infinity, 'en'), 'Unmetered');
});

test('planZh maps the structural English plan suffixes to Chinese and keeps native names', () => {
  assert.equal(planZh('ChatGPT Plus'), 'ChatGPT Plus');
  assert.equal(planZh('Claude Max 20x (9/14+)'), 'Claude Max 20x（9/14 起）');
  assert.equal(planZh('MiniMax M Plan Go (CN Annual)'), 'MiniMax M Plan Go（中国·年付）');
  assert.equal(planZh('MiniMax M Plan Go (CN)'), 'MiniMax M Plan Go（中国）');
  assert.equal(planZh('MiniMax Token Plan Max (Global)'), 'MiniMax Token Plan Max（全球）');
  assert.equal(planZh('Cursor Pro (Standard)'), 'Cursor Pro（标准）');
  assert.equal(planZh('Cursor Ultra (Fast)'), 'Cursor Ultra（快速）');
  assert.equal(planZh('Cursor Ultra (Other Models)'), 'Cursor Ultra（其他模型）');
  assert.equal(planZh('Cursor Pro (Composer Fast)'), 'Cursor Pro（Composer 快速）');
  assert.equal(planZh('Alibaba Cloud Coding Plan Pro'), '阿里云百炼 Coding Plan Pro');
  assert.equal(planZh('GLM Coding Lite (老客 ¥49) 忙时'), 'GLM Coding Lite (老客 ¥49) 忙时');
  assert.equal(planZh('Devin Pro (促销至 10/31)'), 'Devin Pro (促销至 10/31)');
});
