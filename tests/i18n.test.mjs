// i18n core: locale key parity, interpolation, URL/storage validation, the CN
// plan-name map and the yi-unit token formatting. These run DOM-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LANGS,DEFAULT_LANG,LANG_KEY,validLang,storedLangValue,t,tCount,countForm,setLang,getLang,tokensFor,planZh,interpolate,displayNumber,axisTickLabel,DECIMAL_COMMA_LANGS,applyTranslations} from '../i18n-all.js';
import {RTL_LANGS} from '../i18n-all.js';
import {messages} from '../i18n-all.js';
import {escapeHTML as esc, confidenceLevelLabel} from '../model.js';

// The shipped locale set. Every locale must carry the identical base key set
// with non-empty strings, the same {placeholder} names and the same inline HTML
// tags as en (the suites interpolate and inject these values directly). The ru
// dictionary additionally carries the `*Few` form of every `*Plural` family;
// count-aware lookups select it for 2-4 and 22-24.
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

test('every locale carries the same base key set, non-empty strings, placeholders and inline HTML', () => {
  const isFew = key => key.endsWith('Few');
  const en = Object.keys(messages.en).filter(key => !isFew(key)).sort();
  for (const locale of SHIPPED_LANGS) {
    const dict = messages[locale];
    assert.ok(dict, `${locale} dictionary is missing`);
    assert.deepEqual(Object.keys(dict).filter(key => !isFew(key)).sort(), en, `${locale} keys must match en keys`);
    const fewKeys = Object.keys(dict).filter(isFew);
    if (locale === 'ru') {
      for (const key of fewKeys) {
        const base = key.slice(0, -3);
        assert.ok(Object.prototype.hasOwnProperty.call(messages.en, base), `ru.${key} has no en base key`);
        assert.equal(placeholders(dict[key]), placeholders(messages.en[base]), `ru.${key} placeholders differ from ${base}`);
      }
    } else {
      assert.deepEqual(fewKeys, [], `${locale} carries no ru-only Few keys`);
    }
    for (const key of en) {
      assert.ok(typeof dict[key] === 'string' && dict[key].length, `${locale}.${key} is empty`);
      assert.equal(placeholders(dict[key]), placeholders(messages.en[key]), `${locale}.${key} placeholders differ from en`);
      assert.equal(htmlTags(dict[key]), htmlTags(messages.en[key]), `${locale}.${key} inline HTML differs from en`);
    }
  }
  // Every plural family has a Russian few-form: 2-4 and 22-24 cannot reuse the
  // many-form string without reading as broken grammar.
  for (const key of Object.keys(messages.en).filter(key => key.endsWith('Plural'))) {
    const few = key.slice(0, -'Plural'.length) + 'Few';
    assert.ok(messages.ru[few], `ru.${few} is required for ${key}`);
  }
});

test('countForm applies the Russian one/few/many categories and en singular/plural', () => {
  const ru = {0:'Plural',1:'',2:'Few',4:'Few',5:'Plural',11:'Plural',12:'Plural',14:'Plural',21:'',22:'Few',24:'Few',25:'Plural',31:'',101:'',111:'Plural'};
  for (const [n, suffix] of Object.entries(ru)) assert.equal(countForm(Number(n), 'ru'), suffix, `ru form for ${n}`);
  assert.equal(countForm(1, 'en'), '');
  assert.equal(countForm(0, 'en'), 'Plural');
  assert.equal(countForm(21, 'en'), 'Plural');
});

test('tCount selects ru one/few/many forms and interpolates every count string', () => {
  setLang('ru');
  assert.equal(tCount('summary.count', 1), 'вариант');
  assert.equal(tCount('summary.count', 2), 'варианта');
  assert.equal(tCount('summary.count', 5), 'вариантов');
  assert.equal(tCount('summary.count', 21), 'вариант');
  assert.equal(tCount('summary.count', 22), 'варианта');
  assert.equal(tCount('filter.providers', 2, {count: 2}), '2 провайдера');
  assert.equal(tCount('filter.providers', 21, {count: 21}), '21 провайдер');
  assert.equal(tCount('announce.results', 3, {count: 3, from: 1, to: 3, sort: 'x'}), '3 подходящих варианта. Показаны с 1 по 3. Сортировка: x.');
  assert.equal(tCount('chart.nearTitle', 22, {count: 22}), '22 варианта рядом с этой точкой');
  assert.equal(tCount('watch.note', 21, {count: 21}), '21 отслеживаемое предложение больше не входит в снимок цен.');
  assert.equal(tCount('toast.exportsDropped', 2, {count: 2}), '; пропущено 2 нечитаемые записи');
  setLang('en');
  assert.equal(tCount('summary.count', 1), 'option');
  assert.equal(tCount('summary.count', 2), 'options');
  assert.equal(tCount('summary.count', 21), 'options');
  assert.equal(tCount('chart.nearTitle', 2, {count: 2}), '2 options near this point');
});

test('confidence level labels stay raw lowercase tokens in en and translate elsewhere', () => {
  const LEVELS = ['high', 'medium', 'low'];
  for (const level of LEVELS) {
    assert.equal(messages.en['confidence.level.' + level], level, `en.confidence.level.${level} is a frozen raw token`);
  }
  for (const locale of SHIPPED_LANGS.filter(code => code !== 'en')) {
    for (const level of LEVELS) {
      const key = 'confidence.level.' + level;
      assert.ok(messages[locale][key].length, `${locale}.${key} is empty`);
      assert.notEqual(messages[locale][key], messages.en[key], `${locale}.${key} must be translated`);
    }
  }
});

test('confidenceLevelLabel localizes known levels and falls back to imported-view raw values', () => {
  setLang('en');
  assert.equal(confidenceLevelLabel('high'), 'high');
  assert.equal(confidenceLevelLabel('medium'), 'medium');
  assert.equal(confidenceLevelLabel('low'), 'low');
  assert.equal(confidenceLevelLabel('legacy-import'), 'legacy-import');
  assert.equal(confidenceLevelLabel(''), '');
  assert.equal(confidenceLevelLabel(null), '');
  setLang('zh-CN');
  assert.equal(confidenceLevelLabel('high'), messages['zh-CN']['confidence.level.high']);
  assert.equal(confidenceLevelLabel('legacy-import'), 'legacy-import');
  setLang('en');
});

test('phone card labels resolve from data-card-label, never CSS literals', () => {
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /content: attr\(data-card-label\)/, 'the phone card :before rules read data-card-label');
  for (const literal of ['Intelligence', 'Confidence', 'Monthly', '$/1M']) {
    assert.ok(!css.split('\n').some(line => line.includes(`content: "${literal}"`)), `styles.css must not hardcode ${literal}`);
  }
  assert.ok(!/html\[lang="zh-CN"\][^\n]*td:nth-child\([4-7]\):before/.test(css), 'no per-locale phone label overrides remain');
});

test('no runtime code upper-cases a user-visible label', () => {
  // plan-v2 §9 bans all-caps labels, and the CSS-only audit cannot see a
  // transform performed in JS. Every visible name is the dictionary's own
  // sentence-case value; emphasis comes from weight and colour.
  for (const file of ['app.js', 'app-core.js', 'app-detail.js', 'model.js', 'views.js', 'providers.js', 'chart.js']) {
    const src = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const hits = [...src.matchAll(/\.toUpperCase\(\)/g)].map(m => m.index);
    assert.deepEqual(hits, [], `${file} still upper-cases a runtime label`);
  }
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // The static thead and card-label fallbacks render before hydration, so they
  // are sentence case too — a stale caps literal would survive the first paint.
  for (const literal of ['MODEL / SUBSCRIPTION', 'CONFIDENCE<', 'MONTHLY FEE', 'COST $/1M', 'TOKENS / MONTH']) {
    assert.equal(html.includes(literal), false, `index.html carries a caps fallback: ${literal}`);
  }
});

test('first-paint shell copy is dictionary-backed, including the active-filter group name', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const tag = id => {
    const match = html.match(new RegExp(`<[^>]+\\bid="${id}"[^>]*>`));
    assert.ok(match, `#${id} is present in the static shell`);
    return match[0];
  };
  const attr = (markup, name) => {
    const match = markup.match(new RegExp(`(?:^|\\s)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}="([^"]*)"`));
    return match ? match[1] : null;
  };
  // The ranking group is named for assistive tech from the dictionary, not a
  // hard-coded English label.
  const active = tag('active-filters');
  assert.equal(attr(active, 'data-i18n-aria-label'), 'filter.activeAria');
  assert.equal(attr(active, 'aria-label'), messages.en['filter.activeAria']);
  // Both loading placeholders that paint before render are hooked, so a stored
  // non-English locale translates them during init/module boot.
  for (const [id, key] of [['page-label', 'load.loading'], ['mobile-summary-line', 'summary.loading']]) {
    const markup = tag(id);
    assert.equal(attr(markup, 'data-i18n'), key, `#${id} must carry its dictionary hook`);
    assert.equal(attr(markup, 'aria-label'), null, `#${id} label comes from its text, not an aria-label`);
  }
  assert.equal(html.match(/<span id="page-label"[^>]*>([^<]*)<\/span>/)?.[1], 'Loading…');
  assert.equal(html.match(/<span id="mobile-summary-line"[^>]*>([^<]*)<\/span>/)?.[1], 'Loading…');
  // Every shipped locale translates both shell strings.
  for (const locale of SHIPPED_LANGS) {
    for (const key of ['filter.activeAria', 'summary.loading']) {
      assert.ok(messages[locale][key].length, `${locale}.${key} is empty`);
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

test('a JSON-quoted legacy stored language still resolves instead of being dropped', () => {
  // An earlier build wrote the stored value through JSON.stringify, so a
  // returning visitor's `ts-lang` can read `"de"` (quotes included). The
  // production capture on 2026-10-23 found exactly that shape; validLang alone
  // rejects it and the visitor silently falls back to English.
  assert.equal(storedLangValue('"de"'), 'de');
  assert.equal(storedLangValue('de'), 'de');
  assert.equal(storedLangValue('zh'), 'zh-CN');
  assert.equal(storedLangValue('"pt"'), 'pt-BR');
  assert.equal(storedLangValue('"fr"'), null);
  assert.equal(storedLangValue(''), null);
  assert.equal(storedLangValue(null), null);
  assert.equal(storedLangValue(undefined), null);
});

test('tokensFor formats token counts in yi/wan units for zh and keeps the en units', () => {
  assert.equal(tokensFor(18334000000, 'zh-CN'), '183.34亿');
  assert.equal(tokensFor(305000000, 'zh-CN'), '3.05亿');
  assert.equal(tokensFor(10300000, 'zh-CN'), '1030万');
  assert.equal(tokensFor(9500, 'zh-CN'), '9,500');
  assert.equal(tokensFor(18334000000, 'en'), '18.33B');
  assert.equal(tokensFor(305000000, 'en'), '305M');
  assert.equal(tokensFor(4200, 'en'), '4K', 'the thousands step keeps its own unit');
  assert.equal(tokensFor(950, 'en'), '950', 'below a thousand the count stays plain');
  assert.equal(tokensFor(null, 'zh-CN'), '—');
  assert.equal(tokensFor(Infinity, 'zh-CN'), '不限量');
  assert.equal(tokensFor(Infinity, 'en'), 'Unmetered');
});

test('applyTranslations fills every hook attribute and ignores a root without one', () => {
  // The DOM-free contract of the shell painter: each hook attribute carries a
  // key, and the key resolves through the active dictionary.
  const element = {
    dataset: {
      i18n: 'doc.title',
      i18nAriaLabel: 'filter.activeAria',
      i18nTitle: 'chart.expand',
      i18nPlaceholder: 'placeholder.search',
      i18nLabel: 'benchmark.aaGroup',
      i18nContent: 'doc.description',
    },
    textContent: '',
    title: '',
    placeholder: '',
    label: '',
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
  };
  const root = {
    querySelectorAll(selector) {
      // The shell painter asks for one hook family per call; the fake element
      // answers all six.
      return selector.startsWith('[data-i18n') ? [element] : [];
    },
  };
  try {
    setLang('en');
    applyTranslations(root);
    assert.equal(element.textContent, messages.en['doc.title']);
    assert.equal(element.attributes['aria-label'], messages.en['filter.activeAria']);
    assert.equal(element.title, messages.en['chart.expand']);
    assert.equal(element.placeholder, messages.en['placeholder.search']);
    assert.equal(element.label, messages.en['benchmark.aaGroup']);
    assert.equal(element.attributes.content, messages.en['doc.description']);
    // A root without the hook API is a no-op, not a crash.
    applyTranslations(null);
    applyTranslations({});
  } finally {
    setLang('en');
  }
});

test('display numbers follow the decimal-comma locales and keep en-US byte-identical', () => {
  try {
    setLang('en');
    assert.equal(displayNumber(1234.5), '1,234.5');
    assert.equal(displayNumber(1234.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), '1,234.50');
    assert.equal(axisTickLabel(1234), '$1,234');
    assert.equal(axisTickLabel(0.5), '$0.5');
    assert.equal(displayNumber(null), '—');
    assert.equal(displayNumber(NaN), '—');
    assert.equal(tokensFor(18330000000, 'en'), '18.33B');
    setLang('de');
    assert.equal(displayNumber(1234.5), '1.234,5');
    assert.equal(displayNumber(1234.5, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), '1.234,50');
    assert.equal(axisTickLabel(0.5), '$0,5');
    assert.equal(tokensFor(18330000000, 'de'), '18,33B');
    setLang('ru');
    assert.equal(displayNumber(1234.5), '1\u00A0234,5', 'ru groups with a non-breaking space');
    setLang('zh-CN');
    assert.equal(displayNumber(1234.5), '1,234.5', 'zh-CN keeps the canonical en-US shape');
    setLang('ja');
    assert.equal(displayNumber(1234.5), '1,234.5');
  } finally {
    setLang('en');
  }
  assert.deepEqual(DECIMAL_COMMA_LANGS, ['de', 'es', 'id', 'pt-BR', 'ru']);
  // A formatter cache keeps repeated renders cheap; same input, same output.
  for (let i = 0; i < 500; i += 1) assert.equal(displayNumber(1234.5, {}, 'pt-BR'), '1.234,5');
});

test('planZh maps the structural English plan suffixes to Chinese and keeps native names', () => {
  assert.equal(planZh('ChatGPT Plus'), 'ChatGPT Plus');
  assert.equal(planZh('Claude Max 20x (9/14+)'), 'Claude Max 20x（9/14 起）');
  assert.equal(planZh('MiniMax M Plan Go (CN Annual)'), 'MiniMax M Plan Go（中国，年付）');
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
