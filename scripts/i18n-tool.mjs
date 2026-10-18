#!/usr/bin/env node
// i18n dictionary tooling: shape checks, payload statistics and the safe merge
// path for reviewed locale JSON.
//
//   node scripts/i18n-tool.mjs check [--json]
//   node scripts/i18n-tool.mjs stats [--json]
//   node scripts/i18n-tool.mjs merge <locale> <file.json> [--write]
//
// `check` is the DOM-free half of scripts/check-i18n.mjs: identical base key
// sets, non-empty strings, matching {placeholders} and inline HTML tags, the
// Russian Few forms, and an autonym for every picker option. `stats` measures
// the shipped first-load graph and the dictionary share of it. `merge` takes a
// flat reviewed JSON object for one non-English locale, validates it against
// English, and rewrites only that locale block in i18n.js in English key order.
// English is canonical and must be edited by hand.
//
// The merge is deliberately strict: a partial dictionary, an unknown key, a
// changed placeholder or a changed HTML tag aborts before anything is written.
// Reviewed JSON fixes translation text; it does not get to reshape the key
// space.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { firstLoadCodeFiles } from './lib/first-load.mjs';
import { messages, LANGS, RTL_LANGS } from '../i18n.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

export const PICKER_CODE = code => (code === 'zh-CN' ? 'zh' : code);
const isFew = key => key.endsWith('Few');
const baseKeysOf = dict => Object.keys(dict).filter(key => !isFew(key)).sort();

export const placeholders = value =>
  [...String(value).matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join(',');

export const htmlTags = value =>
  [...String(value).matchAll(/<\/?([a-z]+)[^>]*>/gi)].map(match => match[1].toLowerCase()).sort().join(',');

const sample = list => {
  const shown = list.slice(0, 8).join(', ');
  return list.length > 8 ? `${shown}, … (${list.length} total)` : shown;
};

// Validate every dictionary against English. Returns {errors, baseKeys, stats}.
export function checkMessages(dicts, langs = LANGS) {
  const errors = [];
  const en = dicts.en;
  if (!en) return { errors: ['en dictionary is missing'], baseKeys: [], stats: [] };
  const baseKeys = baseKeysOf(en);
  const stats = [];

  for (const locale of langs) {
    const dict = dicts[locale];
    if (!dict) {
      errors.push(`${locale}: dictionary is missing`);
      continue;
    }
    const keys = Object.keys(dict);
    const localeBase = keys.filter(key => !isFew(key)).sort();
    const missing = baseKeys.filter(key => !Object.prototype.hasOwnProperty.call(dict, key));
    const extra = localeBase.filter(key => !Object.prototype.hasOwnProperty.call(en, key));
    if (missing.length) errors.push(`${locale}: missing base keys: ${sample(missing)}`);
    if (extra.length) errors.push(`${locale}: unknown base keys: ${sample(extra)}`);

    for (const key of baseKeys) {
      if (!Object.prototype.hasOwnProperty.call(dict, key)) continue;
      const value = dict[key];
      if (typeof value !== 'string' || !value.length) {
        errors.push(`${locale}.${key}: value must be a non-empty string`);
        continue;
      }
      if (value === key) errors.push(`${locale}.${key}: value still renders the raw key`);
      if (placeholders(value) !== placeholders(en[key])) {
        errors.push(`${locale}.${key}: placeholders differ from en (${placeholders(value) || 'none'} vs ${placeholders(en[key]) || 'none'})`);
      }
      if (htmlTags(value) !== htmlTags(en[key])) {
        errors.push(`${locale}.${key}: inline HTML differs from en (${htmlTags(value) || 'none'} vs ${htmlTags(en[key]) || 'none'})`);
      }
    }

    const autonym = `lang.${PICKER_CODE(locale)}`;
    if (!Object.prototype.hasOwnProperty.call(dict, autonym) || !dict[autonym]) {
      errors.push(`${locale}: picker autonym ${autonym} is missing or empty`);
    }

    if (locale === 'ru') {
      for (const key of Object.keys(en).filter(key => key.endsWith('Plural'))) {
        const few = key.slice(0, -'Plural'.length) + 'Few';
        if (!Object.prototype.hasOwnProperty.call(dict, few) || !dict[few]) {
          errors.push(`ru: ${few} is required for ${key}`);
          continue;
        }
        if (placeholders(dict[few]) !== placeholders(en[key])) {
          errors.push(`ru.${few}: placeholders differ from ${key}`);
        }
      }
      for (const key of keys.filter(isFew)) {
        const base = key.slice(0, -'Few'.length);
        if (!Object.prototype.hasOwnProperty.call(en, base)) errors.push(`ru.${key}: no matching en base key`);
        else if (placeholders(dict[key]) !== placeholders(en[base])) {
          errors.push(`ru.${key}: placeholders differ from ${base}`);
        }
      }
    } else {
      const few = keys.filter(isFew);
      if (few.length) errors.push(`${locale}: carries ru-only Few keys: ${sample(few.sort())}`);
    }

    stats.push({ locale, keys: keys.length, baseKeys: localeBase.length, raw: Buffer.byteLength(JSON.stringify(dict)) });
  }

  if (!RTL_LANGS.every(code => langs.includes(code))) {
    errors.push(`RTL_LANGS names a locale outside LANGS: ${RTL_LANGS.filter(code => !langs.includes(code)).join(', ')}`);
  }
  return { errors, baseKeys, stats };
}

// English key order is authoritative for newly introduced keys. Existing
// entries keep their position, so a no-op merge stays byte-identical.
export function expectedKeys(locale, en = messages.en) {
  const keys = [];
  for (const key of Object.keys(en)) {
    if (isFew(key)) continue;
    keys.push(key);
    if (locale === 'ru' && key.endsWith('Plural')) keys.push(key.slice(0, -'Plural'.length) + 'Few');
  }
  return keys;
}

function renderEntry(key, value) {
  return `    '${key}': ${quote(value)},`;
}

function quote(value) {
  return `'${String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')}'`;
}

export function dictionaryBlocks(source) {
  const lines = source.split('\n');
  const start = lines.indexOf('export const messages = {');
  if (start < 0) throw new Error('i18n.js: `export const messages = {` not found');
  const blocks = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const match = /^  (?:'([^']+)'|([A-Za-z][A-Za-z-]*)): \{$/.exec(lines[i]);
    if (!match) continue;
    const code = match[1] || match[2];
    let close = i + 1;
    while (close < lines.length && lines[close] !== '  },') close += 1;
    if (close >= lines.length) throw new Error(`i18n.js: ${code} block has no closing brace`);
    blocks.push({ code, header: i, close });
    i = close;
  }
  return { lines, blocks };
}

export function mergeDictionary(source, locale, values, en = messages.en) {
  if (locale === 'en') throw new Error('en is canonical: edit the en block by hand');
  const { lines, blocks } = dictionaryBlocks(source);
  const block = blocks.find(entry => entry.code === locale);
  if (!block) throw new Error(`i18n.js: ${locale} dictionary block not found`);
  const order = expectedKeys(locale, en);
  const seen = new Set();
  const body = [];
  for (let line = block.header + 1; line < block.close; line += 1) {
    const match = /^    '([^']+)': (.*),$/.exec(lines[line]);
    if (!match) {
      body.push(lines[line]);
      continue;
    }
    const key = match[1];
    if (!Object.prototype.hasOwnProperty.call(values, key)) throw new Error(`${locale}.${key}: missing from the reviewed JSON`);
    seen.add(key);
    body.push(renderEntry(key, values[key]));
  }
  for (const key of order) {
    if (seen.has(key)) continue;
    if (!Object.prototype.hasOwnProperty.call(values, key)) throw new Error(`${locale}.${key}: missing from the reviewed JSON`);
    body.push(renderEntry(key, values[key]));
  }
  const next = [...lines.slice(0, block.header + 1), ...body, ...lines.slice(block.close)];
  return { source: next.join('\n'), lines: order.length };
}

export function validateMerge(locale, values) {
  const errors = [];
  if (!values || typeof values !== 'object' || Array.isArray(values)) return ['JSON must be a flat object of key -> string'];
  const expected = baseKeysOf(messages.en);
  const allowed = new Set(expected);
  if (locale === 'ru') {
    for (const key of Object.keys(messages.en).filter(key => key.endsWith('Plural'))) {
      allowed.add(key.slice(0, -'Plural'.length) + 'Few');
    }
  }
  for (const [key, value] of Object.entries(values)) {
    if (!allowed.has(key)) errors.push(`unknown key for ${locale}: ${key}`);
    if (typeof value !== 'string' || !value.length) errors.push(`${locale}.${key}: value must be a non-empty string`);
  }
  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(values, key)) errors.push(`${locale}: missing key ${key}`);
  }
  if (errors.length) return errors;

  const en = messages.en;
  for (const key of expected) {
    const base = key.endsWith('Plural') && locale === 'ru' ? key.slice(0, -'Plural'.length) + 'Few' : key;
    if (placeholders(values[key]) !== placeholders(en[key])) {
      errors.push(`${locale}.${key}: placeholders differ from en`);
    }
    if (htmlTags(values[key]) !== htmlTags(en[key])) {
      errors.push(`${locale}.${key}: inline HTML differs from en`);
    }
    if (locale === 'ru' && key.endsWith('Plural')) {
      if (placeholders(values[base]) !== placeholders(en[key])) errors.push(`ru.${base}: placeholders differ from ${key}`);
    }
  }
  return errors;
}

function readStats(root) {
  const files = firstLoadCodeFiles(root).map(file => {
    const buffer = fs.readFileSync(path.join(root, file));
    return { file, raw: buffer.length, gzip: zlib.gzipSync(buffer).length };
  });
  const total = files.reduce((acc, file) => ({ raw: acc.raw + file.raw, gzip: acc.gzip + file.gzip }), { raw: 0, gzip: 0 });
  const i18n = files.find(file => file.file === 'i18n.js');
  const perLocale = LANGS.map(locale => {
    const dict = messages[locale];
    const raw = Buffer.byteLength(JSON.stringify(dict));
    return { locale, keys: Object.keys(dict).length, raw, gzip: zlib.gzipSync(Buffer.from(JSON.stringify(dict))).length };
  });
  return { files, total, i18n, perLocale };
}

const kb = value => `${(value / 1024).toFixed(1)} KB`;
const pct = (part, whole) => `${((part / whole) * 100).toFixed(1)}%`;

function usage() {
  console.error('usage: node scripts/i18n-tool.mjs check [--json]');
  console.error('       node scripts/i18n-tool.mjs stats [--json]');
  console.error('       node scripts/i18n-tool.mjs merge <locale> <file.json> [--write]');
}

function printErrors(errors) {
  for (const error of errors.slice(0, 20)) console.error(`- ${error}`);
  if (errors.length > 20) console.error(`… ${errors.length - 20} more`);
}

function main() {
  const argv = process.argv.slice(2);
  const command = argv.shift() || 'check';
  const json = argv.includes('--json');
  const write = argv.includes('--write');
  const args = argv.filter(arg => !arg.startsWith('--'));

  if (command === 'check') {
    const { errors, baseKeys, stats } = checkMessages(messages);
    if (json) {
      console.log(JSON.stringify({ ok: errors.length === 0, baseKeys: baseKeys.length, locales: stats, errors }, null, 2));
    } else if (errors.length) {
      console.error(`I18N CHECK FAILED — ${errors.length} error(s)`);
      printErrors(errors);
    } else {
      const ru = stats.find(entry => entry.locale === 'ru');
      console.log(`I18N OK — ${stats.length} locales × ${baseKeys.length} base keys${ru ? ` (+${ru.keys - ru.baseKeys} ru Few forms)` : ''}; placeholders and inline HTML match en`);
    }
    process.exitCode = errors.length ? 1 : 0;
    return;
  }

  if (command === 'stats') {
    const { files, total, i18n, perLocale } = readStats(DEFAULT_ROOT);
    if (json) {
      console.log(JSON.stringify({ firstLoad: files, total, i18n, locales: perLocale }, null, 2));
      return;
    }
    console.log('| file | raw | gzip |');
    console.log('| --- | ---: | ---: |');
    for (const file of files) console.log(`| ${file.file} | ${kb(file.raw)} | ${kb(file.gzip)} |`);
    console.log(`| **total** | **${kb(total.raw)}** | **${kb(total.gzip)}** |`);
    console.log('');
    console.log(`i18n.js: ${kb(i18n.raw)} raw / ${kb(i18n.gzip)} gzip — ${pct(i18n.gzip, total.gzip)} of the gzip first-load code.`);
    console.log('');
    console.log('| locale | keys | raw | gzip |');
    console.log('| --- | ---: | ---: | ---: |');
    for (const entry of perLocale) console.log(`| ${entry.locale} | ${entry.keys} | ${kb(entry.raw)} | ${kb(entry.gzip)} |`);
    return;
  }

  if (command === 'merge') {
    const [locale, file] = args;
    if (!locale || !file) {
      usage();
      process.exitCode = 2;
      return;
    }
    if (locale === 'en') {
      console.error('en is canonical: edit the en block by hand');
      process.exitCode = 1;
      return;
    }
    if (!LANGS.includes(locale)) {
      console.error(`unknown locale: ${locale} (known: ${LANGS.join(', ')})`);
      process.exitCode = 1;
      return;
    }
    let values;
    try {
      values = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
    } catch (error) {
      console.error(`cannot read ${file}: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    const errors = validateMerge(locale, values);
    if (errors.length) {
      console.error(`MERGE REFUSED — ${errors.length} error(s)`);
      printErrors(errors);
      process.exitCode = 1;
      return;
    }
    const target = path.join(DEFAULT_ROOT, 'i18n.js');
    const source = fs.readFileSync(target, 'utf8');
    const merged = mergeDictionary(source, locale, values);
    if (!write) {
      console.log(`${locale}: ${merged.lines} keys validated; would rewrite the ${locale} block in i18n.js (dry run — pass --write)`);
      return;
    }
    fs.writeFileSync(target, merged.source);
    console.log(`${locale}: rewrote ${merged.lines} keys in i18n.js`);
    return;
  }

  usage();
  process.exitCode = 2;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
