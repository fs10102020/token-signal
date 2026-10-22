#!/usr/bin/env node
// S3 PoC: split i18n.js into a core+en module and one self-registering module
// per non-English locale. Run inside the scratch worktree only.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('usage: split-i18n.mjs <worktree>');
const source = fs.readFileSync(path.join(root, 'i18n.js'), 'utf8');
const lines = source.split('\n');
const starts = [];
for (let i = 0; i < lines.length; i += 1) {
  const match = /^  '?([A-Za-z-]+)'?: \{\s*$/.exec(lines[i]);
  if (match) starts.push({line: i, code: match[1]});
}
if (!starts.length) throw new Error('no locale blocks found');
const closeFor = index => {
  if (index + 1 < starts.length) return starts[index + 1].line; // includes the `  },`
  const close = lines.findIndex((line, i) => i > starts[index].line && line === '  },');
  if (close < 0) throw new Error('unterminated final locale block');
  return close + 1;
};
const blocks = new Map();
for (const [index, entry] of starts.entries()) {
  const blockLines = lines.slice(entry.line, closeFor(index));
  blocks.set(entry.code, blockLines);
}
const messagesLine = lines.findIndex(line => line === 'export const messages = {');
if (messagesLine < 0) throw new Error('messages declaration not found');
const enBlock = blocks.get('en');
if (!enBlock) throw new Error('en block missing');

const core = [
  ...lines.slice(0, messagesLine),
  'export const messages = {',
  ...enBlock,
  '};',
  '',
  '// PoC registry: published modules call registerLocale() at import time. The',
  '// standalone build concatenates every locale module after this core, so all',
  '// twelve locales are present before app.js executes and no import() runs.',
  'export function registerLocale(code, dict) {',
  '  if (!dict || typeof dict !== "object") return;',
  '  messages[code] = dict;',
  '}',
  'export const hasLocale = code => !!messages[code];',
  'const localeLoads = new Map();',
  'export async function ensureLocale(code) {',
  '  const target = validLang(code) || DEFAULT_LANG;',
  '  if (messages[target]) return target;',
  '  if (!localeLoads.has(target)) {',
  '    localeLoads.set(target, import(`./i18n/${target}.js`)',
  '      .then(() => (messages[target] ? target : DEFAULT_LANG))',
  '      .catch(() => DEFAULT_LANG)',
  '      .finally(() => localeLoads.delete(target)));',
  '  }',
  '  return localeLoads.get(target);',
  '}',
  '',
].join('\n');
fs.writeFileSync(path.join(root, 'i18n.js'), core);
fs.mkdirSync(path.join(root, 'i18n'), {recursive: true});
for (const [code, blockLines] of blocks) {
  if (code === 'en') continue;
  // Drop the opening `  code: {`, the closing `  },` and any blank line that
  // precedes the next locale entry.
  const inner = blockLines.slice(1);
  while (inner.length && (inner[inner.length - 1].trim() === '' || inner[inner.length - 1].trim() === '},')) inner.pop();
  const module = [
    `// Locale module: registers ${code} into the runtime dictionary registry.`,
    "import {registerLocale} from '../i18n.js';",
    `registerLocale('${code}', {`,
    ...inner,
    '});',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(root, 'i18n', `${code}.js`), module);
}
console.log(`core ${fs.statSync(path.join(root, 'i18n.js')).size} bytes; ${blocks.size - 1} locale modules`);
