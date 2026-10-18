// i18n tooling (scripts/i18n-tool.mjs): the DOM-free dictionary contract and
// the reviewed-JSON merge path. The browser-facing behavior stays in
// check-i18n; these tests pin the shape rules the merge trusts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { messages, LANGS } from '../i18n.js';
import {
  checkMessages,
  validateMerge,
  mergeDictionary,
  dictionaryBlocks,
  expectedKeys,
  placeholders,
  htmlTags,
} from '../scripts/i18n-tool.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const without = (dict, key) => {
  const copy = { ...dict };
  delete copy[key];
  return copy;
};

test('the shipped dictionaries pass every structural check', () => {
  const { errors, baseKeys, stats } = checkMessages(messages);
  assert.deepEqual(errors, []);
  assert.equal(baseKeys.length, 676);
  assert.equal(stats.length, 12);
  assert.equal(stats.find(entry => entry.locale === 'ru').keys, 691);
});

test('checkMessages reports missing, unknown, empty and raw-key values', () => {
  const dicts = clone(messages);
  dicts.es = without(dicts.es, 'doc.title');
  dicts.de = { ...dicts.de, 'not.a.real.key': 'x' };
  dicts.ja['doc.title'] = '';
  dicts.hi['skip.link'] = 'skip.link';
  const { errors } = checkMessages(dicts);
  assert.ok(errors.some(error => error === 'es: missing base keys: doc.title'));
  assert.ok(errors.some(error => error.startsWith('de: unknown base keys:')));
  assert.ok(errors.some(error => error === 'ja.doc.title: value must be a non-empty string'));
  assert.ok(errors.some(error => error === 'hi.skip.link: value still renders the raw key'));
});

test('checkMessages enforces placeholder and inline-HTML parity', () => {
  const dicts = clone(messages);
  dicts.es['chart.metricsCost'] = 'Cost: <strong>{amount} / 1M tokens</strong>';
  dicts.de['chart.metricsCost'] = 'Preis: {cost} / 1M <em>Token</em>';
  const { errors } = checkMessages(dicts);
  assert.ok(errors.some(error => error.startsWith('es.chart.metricsCost: placeholders differ from en')));
  assert.ok(errors.some(error => error.startsWith('de.chart.metricsCost: inline HTML differs from en')));
});

test('checkMessages requires the Russian Few family and rejects it elsewhere', () => {
  const dicts = clone(messages);
  dicts.ru = without(dicts.ru, 'chart.nearTitleFew');
  dicts.es['chart.nearTitleFew'] = 'extra';
  const { errors } = checkMessages(dicts);
  assert.ok(errors.some(error => error === 'ru: chart.nearTitleFew is required for chart.nearTitlePlural'));
  assert.ok(errors.some(error => error === 'es: carries ru-only Few keys: chart.nearTitleFew'));
});

test('checkMessages reports a locale with no dictionary', () => {
  const { errors } = checkMessages(clone(messages), [...LANGS, 'fr']);
  assert.deepEqual(errors, ['fr: dictionary is missing']);
});

test('placeholders and htmlTags compare multiplicities, not just membership', () => {
  assert.equal(placeholders('{count} of {count}'), 'count,count');
  assert.equal(placeholders('none'), '');
  assert.equal(htmlTags('<strong>{cost}</strong> <em>x</em>'), 'em,em,strong,strong');
  assert.notEqual(htmlTags('<strong>{cost}</strong>'), htmlTags('<strong>{cost}</strong> <em>x</em>'));
});

test('validateMerge accepts a complete reviewed dictionary', () => {
  for (const locale of LANGS.filter(code => code !== 'en')) {
    assert.deepEqual(validateMerge(locale, messages[locale]), [], locale);
  }
});

test('validateMerge refuses partial, unknown, empty and shape-changing values', () => {
  const es = clone(messages.es);
  delete es['doc.title'];
  assert.ok(validateMerge('es', es).some(error => error === 'es: missing key doc.title'));

  const unknown = { ...clone(messages.es), 'not.a.key': 'x' };
  assert.ok(validateMerge('es', unknown).some(error => error.startsWith('unknown key for es: not.a.key')));

  const empty = { ...clone(messages.es), 'doc.title': '' };
  assert.ok(validateMerge('es', empty).some(error => error === 'es.doc.title: value must be a non-empty string'));

  const placeholder = { ...clone(messages.es), 'chart.metricsCost': 'Cost: <strong>{amount} / 1M tokens</strong>' };
  assert.ok(validateMerge('es', placeholder).some(error => error.startsWith('es.chart.metricsCost: placeholders differ')));
});

test('dictionaryBlocks finds every locale exactly once', () => {
  const source = [
    'export const messages = {',
    '  en: {',
    "    'a': 'b',",
    '  },',
    "  'zh-CN': {",
    "    'a': '乙',",
    '  },',
    '};',
    '',
  ].join('\n');
  const { blocks } = dictionaryBlocks(source);
  assert.deepEqual(blocks.map(block => block.code), ['en', 'zh-CN']);
});

test('merging the current dictionaries is byte-identical for every non-English locale', () => {
  const source = fs.readFileSync(new URL('../i18n.js', import.meta.url), 'utf8');
  for (const locale of LANGS.filter(code => code !== 'en')) {
    assert.equal(mergeDictionary(source, locale, messages[locale]).source, source, locale);
  }
});

test('merge preserves blank lines and comments and escapes quotes', () => {
  const source = [
    'export const messages = {',
    '  en: {',
    "    'doc.title': 'Title',",
    "    'skip.link': 'Skip',",
    '  },',
    '  es: {',
    "    'doc.title': 'Viejo',",
    '',
    '    // keep me',
    "    'skip.link': 'Saltar',",
    '  },',
    '};',
    '',
  ].join('\n');
  const en = { 'doc.title': 'Title', 'skip.link': 'Skip', 'new.key': 'New' };
  const values = { 'doc.title': "Token Signal's title", 'skip.link': 'Saltar', 'new.key': 'Nuevo' };
  const { source: merged } = mergeDictionary(source, 'es', values, en);
  assert.match(merged, /'doc\.title': 'Token Signal\\'s title',/);
  assert.match(merged, /\n\n    \/\/ keep me\n    'skip\.link': 'Saltar',/);
  assert.match(merged, /'skip\.link': 'Saltar',\n    'new\.key': 'Nuevo',/);
  assert.equal(mergeDictionary(merged, 'es', values, en).source, merged);
  assert.throws(() => mergeDictionary(source, 'en', values, en), /en is canonical/);
});

test('expectedKeys puts ru Few forms after their Plural base', () => {
  const en = { 'a': 'A', 'bPlural': 'B', 'c': 'C' };
  assert.deepEqual(expectedKeys('en', en), ['a', 'bPlural', 'c']);
  assert.deepEqual(expectedKeys('ru', en), ['a', 'bPlural', 'bFew', 'c']);
});
