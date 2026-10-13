import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeProviders, exportProviders, importProviders, providerPoints } from '../providers.js';

test('sanitize drops junk and clamps numbers', () => {
  const out = sanitizeProviders([{ id:'a', name:'Relay', models:[{name:'Claude Opus 5.5', input:1, output:2}] }, null, {name:''}]);
  assert.equal(out.length, 1);
  assert.equal(out[0].models.length, 1);
});
test('export/import round-trips', () => {
  const src = [{ id:'a', name:'Relay', models:[{name:'Claude Opus 5.5', input:1, output:2, cache:0}] }];
  assert.deepEqual(importProviders(exportProviders(src)), src);
});
test('providerPoints produce metered points reusing known model identity', () => {
  const pts = providerPoints([{ id:'a', name:'Relay', models:[{name:'Claude Opus 5.5', input:1, output:2}] }]);
  assert.equal(pts[0].billing, 'metered');
  assert.ok(pts[0].id.startsWith('custom::'));
});
