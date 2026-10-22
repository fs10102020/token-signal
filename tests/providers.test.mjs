import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeProviders, loadProviders, saveProviders, exportProviders, parseProviders, providerPoints } from '../providers.js';
import { setLang } from '../i18n-all.js';

const fakeStorage=()=>{const map=new Map();return{getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};};
const src=[{ id:'a', name:'Relay', models:[{name:'Claude Opus 5.5', input:1, output:2, cache:0}] }];

test('sanitize drops junk and clamps numbers', () => {
  const out = sanitizeProviders([{ id:'a', name:'Relay', models:[{name:'Claude Opus 5.5', input:1, output:2}] }, null, {name:''}]);
  assert.equal(out.length, 1);
  assert.equal(out[0].models.length, 1);
});

test('export/parse round-trips without dropping or reporting', () => {
  const parsed=parseProviders(exportProviders(src));
  assert.deepEqual(parsed.providers, src);
  assert.equal(parsed.dropped, 0);
  assert.deepEqual(parsed.issues, []);
});

test('parse rejects malformed files with localized errors', () => {
  assert.throws(()=>parseProviders('{oops'), /not valid JSON/);
  assert.throws(()=>parseProviders('[]'), /not a Token Signal provider file/);
  assert.throws(()=>parseProviders(JSON.stringify({version:1})), /not a Token Signal provider file/);
  assert.throws(()=>parseProviders(JSON.stringify({version:2,providers:src})), /Unsupported provider-file version 2/);
  assert.throws(()=>parseProviders(JSON.stringify({version:1,providers:[]})), /no usable providers/);
});

test('parse reports every unusable entry and imports the valid ones', () => {
  const parsed=parseProviders(JSON.stringify({version:1,providers:[src[0],{name:''},{name:'No models',models:[]},null]}));
  assert.equal(parsed.providers.length, 1);
  assert.equal(parsed.providers[0].id, 'a');
  assert.equal(parsed.dropped, 3);
  assert.deepEqual(parsed.issues, [
    'Provider 2 has no name.',
    'Provider 3 has no usable models.',
    'Entry 4 is not a provider record.',
  ]);
});

test('a file with no usable entries throws and carries the per-entry issues', () => {
  let error;
  try { parseProviders(JSON.stringify({version:1,providers:[{name:''},{name:'Empty',models:[{name:'  '}]}]})); }
  catch (err) { error = err; }
  assert.ok(error);
  assert.match(error.message, /no usable providers/);
  assert.deepEqual(error.issues, ['Provider 1 has no name.','Provider 2 has no usable models.']);
});

test('parse messages follow the active locale', () => {
  setLang('zh-CN');
  try {
    assert.throws(()=>parseProviders('{oops'), /不是有效的 JSON/);
    assert.throws(()=>parseProviders(JSON.stringify({version:1,providers:[{name:''}]})), /没有可用的服务商/);
  } finally { setLang('en'); }
  assert.throws(()=>parseProviders('{oops'), /not valid JSON/);
});

test('loadProviders and saveProviders use the injected storage', () => {
  const storage=fakeStorage();
  assert.deepEqual(loadProviders(storage), []);
  assert.deepEqual(saveProviders(storage, src), src);
  assert.deepEqual(loadProviders(storage), src);
  assert.deepEqual(JSON.parse(storage.getItem('ts-providers')), src);
  storage.setItem('ts-providers', '{oops');
  assert.deepEqual(loadProviders(storage), []);
  // No browser global is required: the default reads as empty when absent.
  assert.deepEqual(loadProviders(), []);
  assert.throws(()=>saveProviders({setItem(){throw new Error('storage denied')}}, src), /storage denied/);
});

test('providerPoints produce metered points reusing known model identity', () => {
  const pts = providerPoints([{ id:'a', name:'Relay', models:[{name:'Claude Opus 5.5', input:1, output:2}] }]);
  assert.equal(pts[0].billing, 'metered');
  assert.ok(pts[0].id.startsWith('custom::'));
});
test('provider ids are constrained to unique short slugs', () => {
  const out = sanitizeProviders([
    { id:'bad id!', name:'Space' },
    { id:'x'.repeat(41), name:'Long' },
    { id:'dup', name:'First' },
    { id:'dup', name:'Second' },
    { id:42, name:'Numeric' },
  ]);
  assert.equal(out.length, 5);
  for (const p of out) assert.match(p.id, /^[A-Za-z0-9_-]{1,40}$/);
  assert.equal(new Set(out.map(p => p.id)).size, 5);
  assert.equal(out[2].id, 'dup');
  assert.notEqual(out[3].id, 'dup');
  assert.deepEqual(sanitizeProviders([
    { id:'bad id!', name:'Space' },
    { id:'x'.repeat(41), name:'Long' },
    { id:'dup', name:'First' },
    { id:'dup', name:'Second' },
    { id:42, name:'Numeric' },
  ]), out, 'repaired ids stay stable across loads so edit/delete lookups keep working');
});
test('provider rates keep only finite non-negative in-range numbers', () => {
  const [p] = sanitizeProviders([{ id:'r', name:'Relay', models:[
    { name:'Negative', input:-1, output:Infinity, cache:1e999 },
    { name:'Strings', input:'2.5', output:'', cache:'0' },
    { name:'Over', input:1000001, output:1000000, cache:0 },
    { name:'Booleans', input:true, output:null, cache:false },
  ] }]);
  assert.deepEqual(p.models.map(m => [m.input, m.output, m.cache]), [
    [0, 0, 0],
    [2.5, 0, 0],
    [0, 1000000, 0],
    [0, 0, 0],
  ]);
  const pts = providerPoints([{ id:'r', name:'Relay', models:[{ name:'Negative', input:-5, output:Infinity }] }]);
  assert.deepEqual(pts[0].custom, { input:0, output:0, cache:0 });
});
