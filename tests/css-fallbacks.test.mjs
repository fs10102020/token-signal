import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// color-mix() is invalid-at-computed-value-time in engines that lack it, which
// turns a tinted chip fill or a mixed border colour into `transparent` — a
// disappearing control, not a slightly different shade. Every rule that uses
// color-mix() must therefore have a solid-token fallback inside the
// `@supports not (...)` block, and a new use without one fails this test.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

const fallbackStart = css.indexOf('@supports not (background: color-mix');
assert.ok(fallbackStart !== -1, 'styles.css has no @supports not (color-mix) fallback block');

function block(start) {
  let depth = 0;
  for (let i = start; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error('unbalanced block');
}

const fallback = block(fallbackStart);
const afterFallback = css.slice(fallbackStart + fallback.length);
const outside = css.slice(0, fallbackStart) + '\n' + afterFallback;

// Selectors of every declaration that uses color-mix(), ignoring the token
// definitions: --tint is covered by the :root rule in the fallback block.
const selectors = new Set();
const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
for (const match of outside.matchAll(rulePattern)) {
  const selector = match[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
  const body = match[2];
  if (!selector || !body.includes('color-mix(')) continue;
  for (const part of selector.split(',')) selectors.add(part.trim());
}

test('every color-mix() selector has a solid fallback', () => {
  assert.ok(selectors.size > 0, 'expected color-mix() rules to exist');
  const missing = [...selectors].filter(selector => {
    // Token definitions are served by the :root entry in the fallback block.
    if (selector === ':root' || selector === ':root[data-theme=light]') return false;
    return !fallback.includes(selector);
  });
  assert.deepEqual(missing, [], `color-mix() rules without a fallback: ${missing.join(', ')}`);
});

test('the @supports not fallback block is the final color-mix cascade layer', () => {
  assert.ok(!afterFallback.includes('color-mix('), 'color-mix() rule declared after @supports not fallback block');
});

test('the fallback block redefines the tint token for both themes', () => {
  assert.match(fallback, /:root, :root\[data-theme=light\] \{ --tint: var\(--surface-2\); \}/);
});
