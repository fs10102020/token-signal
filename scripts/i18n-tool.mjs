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
// Russian Few forms, an autonym for every picker option, and the per-locale
// file layout itself (scripts/split-i18n.mjs). `stats` measures the shipped
// first-load graph, the lazy locale chunks and the dictionary share of it.
// `merge` takes a flat reviewed JSON object for one non-English locale,
// validates it against English, and rewrites only that locale module in
// i18n/<locale>.js in English key order. English is canonical and must be
// edited by hand in i18n.js.
//
// The merge is deliberately strict: a partial dictionary, an unknown key, a
// changed placeholder or a changed HTML tag aborts before anything is written.
// Reviewed JSON fixes translation text; it does not get to reshape the key
// space.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { firstLoadCodeFiles, lazyCodeFiles } from './lib/first-load.mjs';
import { ENTRY_LINE, LOCALE_DIR, expectedKeys, parseLocaleModule, verifyLayout } from './split-i18n.mjs';
import { messages, LANGS, RTL_LANGS } from '../i18n-all.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

export { expectedKeys };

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
// (expectedKeys lives in scripts/split-i18n.mjs: the split tool and the merge
// tool must agree on the key space.)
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

// Rewrite one locale module with a reviewed dictionary. The module body keeps
// the position of every key it already has (comments and blank lines survive),
// and keys that English gained since the last merge are appended in English
// key order. A key that is missing from the reviewed JSON aborts the merge.
export function mergeLocaleModule(source, locale, values, en = messages.en) {
  if (locale === 'en') throw new Error('en is canonical: edit the en block in i18n.js by hand');
  const module = parseLocaleModule(source);
  if (!module.code) throw new Error('i18n module: no registerLocale() call found');
  if (module.code !== locale) throw new Error(`i18n module: registers ${module.code}, expected ${locale}`);
  const order = expectedKeys(locale, en);
  const seen = new Set();
  const body = [];
  for (const line of module.body) {
    const match = ENTRY_LINE.exec(line);
    if (!match) {
      body.push(line);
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
  const lines = [...module.lines.slice(0, module.openIndex + 1), ...body, ...module.lines.slice(module.closeIndex)];
  return { source: lines.join('\n'), lines: order.length };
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
  // The non-English dictionaries ship as lazy chunks: they are fetched when a
  // visitor opens that language, so they are measured separately.
  const chunks = lazyCodeFiles(root).map(file => {
    const buffer = fs.readFileSync(path.join(root, file));
    return { file, locale: file.replace(/^i18n\//, '').replace(/\.js$/, ''), raw: buffer.length, gzip: zlib.gzipSync(buffer).length };
  });
  const chunkTotal = chunks.reduce((acc, chunk) => ({ raw: acc.raw + chunk.raw, gzip: acc.gzip + chunk.gzip }), { raw: 0, gzip: 0 });
  const perLocale = LANGS.map(locale => {
    const dict = messages[locale];
    const raw = Buffer.byteLength(JSON.stringify(dict));
    const chunk = chunks.find(entry => entry.locale === locale);
    return { locale, keys: Object.keys(dict).length, raw, gzip: zlib.gzipSync(Buffer.from(JSON.stringify(dict))).length, chunk: chunk ? chunk.file : 'inline (en)' };
  });
  return { files, total, i18n, chunks, chunkTotal, perLocale };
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
    // The layout check extends the dictionary contract to the new file
    // structure: every locale must have exactly one module, and the modules
    // must carry the English key space in English key order.
    const layout = verifyLayout(DEFAULT_ROOT);
    const allErrors = [...errors, ...layout.errors];
    if (json) {
      console.log(JSON.stringify({ ok: allErrors.length === 0, baseKeys: baseKeys.length, locales: stats, layout: layout.errors, errors: allErrors }, null, 2));
    } else if (allErrors.length) {
      console.error(`I18N CHECK FAILED — ${allErrors.length} error(s)`);
      printErrors(allErrors);
    } else {
      const ru = stats.find(entry => entry.locale === 'ru');
      console.log(`I18N OK — ${stats.length} locales × ${baseKeys.length} base keys${ru ? ` (+${ru.keys - ru.baseKeys} ru Few forms)` : ''}; placeholders and inline HTML match en; ${LANGS.length - 1} locale modules match the canonical split`);
    }
    process.exitCode = allErrors.length ? 1 : 0;
    return;
  }

  if (command === 'stats') {
    const { files, total, i18n, chunks, chunkTotal, perLocale } = readStats(DEFAULT_ROOT);
    if (json) {
      console.log(JSON.stringify({ firstLoad: files, total, i18n, chunks, chunkTotal, locales: perLocale }, null, 2));
      return;
    }
    console.log('| file | raw | gzip |');
    console.log('| --- | ---: | ---: |');
    for (const file of files) console.log(`| ${file.file} | ${kb(file.raw)} | ${kb(file.gzip)} |`);
    console.log(`| **total** | **${kb(total.raw)}** | **${kb(total.gzip)}** |`);
    console.log('');
    console.log(`i18n.js: ${kb(i18n.raw)} raw / ${kb(i18n.gzip)} gzip — ${pct(i18n.gzip, total.gzip)} of the gzip first-load code.`);
    console.log('');
    console.log('| locale chunk | raw | gzip |');
    console.log('| --- | ---: | ---: |');
    for (const chunk of chunks) console.log(`| ${chunk.file} | ${kb(chunk.raw)} | ${kb(chunk.gzip)} |`);
    console.log(`| **total** | **${kb(chunkTotal.raw)}** | **${kb(chunkTotal.gzip)}** |`);
    console.log('');
    console.log('| locale | keys | raw | gzip | chunk |');
    console.log('| --- | ---: | ---: | ---: | --- |');
    for (const entry of perLocale) console.log(`| ${entry.locale} | ${entry.keys} | ${kb(entry.raw)} | ${kb(entry.gzip)} | ${entry.chunk} |`);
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
      console.error('en is canonical: edit the en block in i18n.js by hand');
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
    const target = path.join(DEFAULT_ROOT, LOCALE_DIR, `${locale}.js`);
    const source = fs.readFileSync(target, 'utf8');
    const merged = mergeLocaleModule(source, locale, values);
    if (!write) {
      console.log(`${locale}: ${merged.lines} keys validated; would rewrite ${LOCALE_DIR}/${locale}.js (dry run — pass --write)`);
      return;
    }
    fs.writeFileSync(target, merged.source);
    console.log(`${locale}: rewrote ${merged.lines} keys in ${LOCALE_DIR}/${locale}.js`);
    return;
  }

  usage();
  process.exitCode = 2;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
