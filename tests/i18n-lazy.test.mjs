// Per-locale i18n loading (ADR-0010): the runtime contract of the locale
// registry that backs the lazy chunks.
//
// i18n.js ships the runtime plus the inline English dictionary, so the first
// paint never waits for a locale. The other eleven dictionaries live in
// i18n/<code>.js and register themselves when the runtime imports them. These
// tests pin the three behaviours the page depends on: an unloaded locale is
// not active, a loaded one is, and a chunk that cannot be fetched falls back
// to English instead of leaving the page untranslated or throwing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { messages, ensureLocale, hasLocale, registerLocale, LANGS, DEFAULT_LANG } from '../i18n.js';

test('the core ships the English dictionary inline and nothing else', () => {
  assert.deepEqual(Object.keys(messages), ['en']);
  assert.ok(messages.en['doc.title'].length, 'the inline English dictionary is complete');
});

test('ensureLocale resolves English without touching the loader', async () => {
  let calls = 0;
  const loaded = await ensureLocale('en', async () => { calls += 1; });
  assert.equal(loaded, 'en');
  assert.equal(calls, 0, 'English is inline, so it must never be fetched');
});

test('ensureLocale imports the chunk for a locale that is not loaded yet', async () => {
  assert.equal(hasLocale('ja'), false, 'the ja chunk is not loaded before the request');
  const loaded = await ensureLocale('ja');
  assert.equal(loaded, 'ja');
  assert.equal(hasLocale('ja'), true);
  assert.ok(messages.ja['doc.title'].length, 'the imported chunk carries the dictionary');
});

test('an unknown locale resolves to English', async () => {
  assert.equal(await ensureLocale('fr'), 'en');
  assert.equal(await ensureLocale(''), 'en');
  assert.equal(await ensureLocale(undefined), 'en');
});

test('a chunk that fails to load falls back to English instead of throwing', async () => {
  const failed = await ensureLocale('de', async () => { throw new Error('network down'); });
  assert.equal(failed, DEFAULT_LANG);
  assert.equal(hasLocale('de'), false, 'a failed chunk must not register a half dictionary');
});

test('a chunk that loads without registering a dictionary falls back to English', async () => {
  const loaded = await ensureLocale('es', async () => { /* resolved, but nothing registered */ });
  assert.equal(loaded, DEFAULT_LANG);
});

test('the registry refuses a dictionary that is not an object', () => {
  registerLocale('xx', null);
  registerLocale('xx', 'not a dictionary');
  assert.equal(hasLocale('xx'), false);
});

test('every shipped locale has a chunk file next to the core', async () => {
  const { readdirSync } = await import('node:fs');
  const chunks = new Set(readdirSync(new URL('../i18n/', import.meta.url)).filter(name => name.endsWith('.js')).map(name => name.replace(/\.js$/, '')));
  for (const locale of LANGS.filter(code => code !== 'en')) {
    assert.ok(chunks.has(locale), `the ${locale} chunk must exist`);
  }
  assert.equal(chunks.size, LANGS.length - 1, 'no stray locale chunk may ship');
});
