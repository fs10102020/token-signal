#!/usr/bin/env node
// S3 measurement: how much of the first-load code payload is i18n, and what a
// per-locale split would change. Reads the shipped files only; writes nothing
// except the JSON/Markdown it is asked to produce.
//
//   node review/s3-i18n-lazy-load/measure.mjs
//
// gzip level 9 mirrors scripts/check-performance.mjs (zlib.gzipSync default is
// level 6; the gate uses the default, so both are reported). Brotli quality 11
// approximates Vercel's static brotli output for relative comparisons.
import fs from 'node:fs';
import {execSync} from 'node:child_process';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {firstLoadCodeFiles} from '../../scripts/lib/first-load.mjs';

const root = process.env.TS_ROOT ? path.resolve(process.env.TS_ROOT) : path.dirname(fileURLToPath(new URL('../../package.json', import.meta.url)));
const read = file => fs.readFileSync(path.join(root, file));
const gzip = buf => zlib.gzipSync(buf).length;
const gzip9 = buf => zlib.gzipSync(buf, {level: 9}).length;
const brotli = buf => zlib.brotliCompressSync(buf, {params: {[zlib.constants.BROTLI_PARAM_QUALITY]: 11}}).length;

const firstLoad = firstLoadCodeFiles(root);
const files = firstLoad.map(file => {
  const buf = read(file);
  return {file, raw: buf.length, gzip: gzip(buf), gzip9: gzip9(buf), brotli: brotli(buf)};
});
const total = files.reduce((acc, f) => ({raw: acc.raw + f.raw, gzip: acc.gzip + f.gzip, gzip9: acc.gzip9 + f.gzip9, brotli: acc.brotli + f.brotli}), {raw: 0, gzip: 0, gzip9: 0, brotli: 0});

// Split i18n.js at its top-level locale entries. Every value is a one-line
// string, so a locale block runs from its `  key: {` line to the matching
// `  },` line directly before the next locale (or the final `};`).
const source = read('i18n.js').toString('utf8');
const lines = source.split('\n');
const starts = [];
for (let i = 0; i < lines.length; i += 1) {
  const match = /^  '?([A-Za-z-]+)'?: \{\s*$/.exec(lines[i]);
  if (match) starts.push({line: i, code: match[1]});
}
const locales = starts.map((entry, index) => {
  const end = index + 1 < starts.length ? starts[index + 1].line : lines.length;
  // The last block closes with `  },` then `};`; keep the entry body only.
  let blockLines = lines.slice(entry.line, end);
  if (index + 1 === starts.length) {
    const close = blockLines.findIndex(line => line === '  },');
    if (close >= 0) blockLines = blockLines.slice(0, close + 1);
  }
  const block = blockLines.join('\n');
  const keys = blockLines.filter(line => /^    '[^']+':/.test(line)).length;
  const buf = Buffer.from(block);
  return {code: entry.code, startLine: entry.line + 1, endLine: entry.line + blockLines.length, raw: buf.length, gzip: gzip(buf), gzip9: gzip9(buf), brotli: brotli(buf), keys};
});
const localeTotals = locales.reduce((acc, l) => ({raw: acc.raw + l.raw, gzip: acc.gzip + l.gzip, gzip9: acc.gzip9 + l.gzip9, brotli: acc.brotli + l.brotli}), {raw: 0, gzip: 0, gzip9: 0, brotli: 0});
// Reconstruct the core file rather than subtracting independently compressed
// blocks: gzip/brotli are context-sensitive, so differences of totals lie.
const drop = new Set();
for (const [index, entry] of starts.entries()) {
  let stop;
  if (index + 1 < starts.length) stop = starts[index + 1].line;
  else {
    const close = lines.findIndex((line, i) => i > entry.line && line === '  },');
    stop = close < 0 ? lines.length : close + 1;
  }
  for (let i = entry.line; i < stop; i += 1) drop.add(i);
}
const coreSource = lines.filter((_, index) => !drop.has(index)).join('\n');
const core = {raw: Buffer.byteLength(coreSource), gzip: gzip(Buffer.from(coreSource)), brotli: brotli(Buffer.from(coreSource))};
const i18n = files.find(f => f.file === 'i18n.js');
const en = locales.find(l => l.code === 'en');
const enOnly = {
  raw: core.raw + en.raw,
  gzip: core.gzip + en.gzip,
  brotli: core.brotli + en.brotli,
};
const pct = (part, whole) => Number((part / whole * 100).toFixed(1));
const report = {
  generatedAt: new Date().toISOString(),
  revision: {
    head: (() => { try { return execSync('git rev-parse --short HEAD', {cwd: root, encoding: 'utf8'}).trim(); } catch { return null; } })(),
    i18nBytes: Buffer.byteLength(source),
  },
  firstLoad: files,
  firstLoadTotal: total,
  i18n: {
    file: 'i18n.js',
    ...i18n,
    shareOfFirstLoad: {
      rawPct: pct(i18n.raw, total.raw),
      gzipPct: pct(i18n.gzip, total.gzip),
      brotliPct: pct(i18n.brotli, total.brotli),
    },
    core,
    locales,
    localeTotals,
    enOnly,
    enOnlyShareOfFirstLoad: {
      rawPct: pct(enOnly.raw, total.raw),
      gzipPct: pct(enOnly.gzip, total.gzip),
      brotliPct: pct(enOnly.brotli, total.brotli),
    },
    savingsIfEnOnly: {
      raw: i18n.raw - enOnly.raw,
      gzip: i18n.gzip - enOnly.gzip,
      brotli: i18n.brotli - enOnly.brotli,
    },
    // For a non-English first visit the browser still needs core+en (the
    // fallback table) plus that locale's block. English is the fallback and is
    // never removable without changing t()'s contract.
    perLocaleFirstVisit: locales.map(l => ({code: l.code, raw: core.raw + en.raw + (l.code === 'en' ? 0 : l.raw), gzip: core.gzip + en.gzip + (l.code === 'en' ? 0 : l.gzip), brotli: core.brotli + en.brotli + (l.code === 'en' ? 0 : l.brotli)})),
  },
};
const outDir = path.dirname(fileURLToPath(import.meta.url));
fs.writeFileSync(path.join(outDir, 'measurement.json'), JSON.stringify(report, null, 2) + '\n');

const kb = n => (n / 1024).toFixed(1) + ' KB';
const table = [
  '| file | raw | gzip | gzip -9 | brotli |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...files.map(f => `| ${f.file} | ${kb(f.raw)} | ${kb(f.gzip)} | ${kb(f.gzip9)} | ${kb(f.brotli)} |`),
  `| **total** | **${kb(total.raw)}** | **${kb(total.gzip)}** | **${kb(total.gzip9)}** | **${kb(total.brotli)}** |`,
  '',
  `i18n.js is ${kb(i18n.raw)} raw (${report.i18n.shareOfFirstLoad.rawPct}% of first-load code), ${kb(i18n.gzip)} gzip (${report.i18n.shareOfFirstLoad.gzipPct}%), ${kb(i18n.brotli)} brotli (${report.i18n.shareOfFirstLoad.brotliPct}%).`,
  `Core (everything outside the twelve dictionary blocks) is ${kb(core.raw)} raw / ${kb(core.gzip)} gzip; the en dictionary is ${kb(en.raw)} raw / ${kb(en.gzip)} gzip.`,
  `Shipping core+en only would be ${kb(enOnly.raw)} raw / ${kb(enOnly.gzip)} gzip / ${kb(enOnly.brotli)} brotli, a saving of ${kb(i18n.raw - enOnly.raw)} raw / ${kb(i18n.gzip - enOnly.gzip)} gzip / ${kb(i18n.brotli - enOnly.brotli)} brotli.`,
  '',
  '| locale | keys | raw | gzip | brotli | first visit core+en+locale (gzip) |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',
  ...locales.map(l => {
    const visit = report.i18n.perLocaleFirstVisit.find(p => p.code === l.code);
    return `| ${l.code} | ${l.keys} | ${kb(l.raw)} | ${kb(l.gzip)} | ${kb(l.brotli)} | ${kb(visit.gzip)} |`;
  }),
];
fs.writeFileSync(path.join(outDir, 'measurement.md'), table.join('\n') + '\n');
console.log(table.join('\n'));
