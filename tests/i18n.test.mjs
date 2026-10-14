// i18n core: locale key parity, interpolation, URL/storage validation, the CN
// plan-name map and the yi-unit token formatting. These run DOM-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LANGS,DEFAULT_LANG,LANG_KEY,validLang,t,setLang,getLang,tokensFor,planZh,interpolate} from '../i18n.js';
import {messages} from '../i18n.js';

test('both locales carry exactly the same key set and non-empty strings', () => {
  const en = Object.keys(messages.en).sort();
  const zh = Object.keys(messages['zh-CN']).sort();
  assert.deepEqual(zh, en, 'zh-CN keys must match en keys');
  for (const key of en) {
    assert.ok(typeof messages.en[key] === 'string' && messages.en[key].length, `en.${key} is empty`);
    assert.ok(typeof messages['zh-CN'][key] === 'string' && messages['zh-CN'][key].length, `zh-CN.${key} is empty`);
  }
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
  assert.equal(validLang('fr'), null);
  assert.equal(validLang(''), null);
  setLang('fr');
  assert.equal(getLang(), DEFAULT_LANG);
  setLang('zh');
  assert.equal(getLang(), 'zh-CN');
  setLang('en');
  assert.deepEqual(LANGS, ['en', 'zh-CN']);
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
