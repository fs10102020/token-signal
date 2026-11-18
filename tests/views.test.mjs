import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyStore,sanitizeFilters,sanitizeStore,loadStore,saveStore,addView,removeView,toggleWatch,exportStore,parseImport,setBudgets,BUDGET_DEFAULTS,BUILTIN_VIEWS,VIEWS_KEY,VIEWS_VERSION} from '../views.js';
import {defaults,queryFor} from '../model.js';

const fakeStorage=()=>{const map=new Map();return{getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};};

test('sanitizeFilters keeps known typed keys and drops everything else',()=>{
  const clean=sanitizeFilters({q:'Step',priceMax:'50',usage:'40',frontier:1,unscored:'0',evil:'x',provider:{},scoreMin:12});
  assert.deepEqual(clean,{q:'Step',priceMax:'50',usage:40,frontier:true,unscored:false,scoreMin:'12'});
  assert.equal('evil' in clean,false);
  assert.deepEqual(sanitizeFilters(null),{});
  assert.deepEqual(sanitizeFilters([1,2]),{});
});

test('sanitizeStore rejects unknown versions, migrates version 1 and repairs records',()=>{
  const rejected=sanitizeStore({version:99,views:[{name:'x'}],watching:['a']});
  assert.equal(rejected.version,VIEWS_VERSION);assert.deepEqual(rejected.views,[]);assert.deepEqual(rejected.watching,[]);
  assert.deepEqual(sanitizeStore(null).views,[]);
  const migrated=sanitizeStore({version:1,views:[{id:'v1',name:'Old',filters:{q:'a'}}],watching:['a'],budgets:[5,6,7]});
  assert.equal(migrated.version,VIEWS_VERSION);
  assert.equal(migrated.views.length,1);
  assert.equal(migrated.views[0].name,'Old');
  assert.deepEqual(migrated.watching,['a']);
  assert.deepEqual(migrated.budgets,[5,6,7]);
  const repaired=sanitizeStore({version:VIEWS_VERSION,views:[{id:'BAD ID!',name:'  Keep  ',filters:{q:'a'}},{name:'  '},'nope'],watching:['a','a','b',42]});
  assert.equal(repaired.views.length,1);
  assert.equal(repaired.views[0].name,'Keep');
  assert.match(repaired.views[0].id,/^[a-z0-9]+$/i);
  assert.deepEqual(repaired.watching,['a','b']);
});

test('addView rejects empty and duplicate names and removeView deletes by id',()=>{
  let store=emptyStore();
  store=addView(store,'Alpha',{q:'a'});
  assert.equal(store.views.length,1);
  assert.equal(store.views[0].filters.q,'a');
  assert.throws(()=>addView(store,'   ',{}),/Enter a name/);
  assert.throws(()=>addView(store,'alpha',{}),/already uses that name/);
  const id=store.views[0].id;
  assert.equal(removeView(store,id).views.length,0);
});

test('toggleWatch adds, removes and never duplicates ids',()=>{
  let store=emptyStore();
  store=toggleWatch(store,'a');store=toggleWatch(store,'b');store=toggleWatch(store,'a');
  assert.deepEqual(store.watching,['b']);
});

test('toggleWatch caps the watchlist at 200 ids and ignores the overflow',()=>{
  const watching=Array.from({length:200},(_,i)=>'id-'+i);
  const full={...emptyStore(),watching};
  const capped=toggleWatch(full,'id-200');
  assert.equal(capped.watching.length,200);
  assert.deepEqual(capped.watching,watching);
  assert.equal(capped.watching.includes('id-200'),false);
  const almost={...full,watching:watching.slice(0,199)};
  const grown=toggleWatch(almost,'id-199');
  assert.equal(grown.watching.length,200);
  assert.equal(grown.watching.at(-1),'id-199');
});

test('saveStore and loadStore round-trip through storage and ignore corruption',()=>{
  const storage=fakeStorage();
  // Timestamps are millisecond-dependent; compare stored content, not the stamp.
  const content=store=>{const {updatedAt,...rest}=store;return rest};
  assert.deepEqual(content(loadStore(storage)),content(emptyStore()));
  const saved=saveStore(storage,addView(emptyStore(),'One',{q:'x'}));
  assert.equal(saved.views.length,1);
  assert.equal(JSON.parse(storage.getItem(VIEWS_KEY)).views[0].name,'One');
  // A version-1 record already on disk is read through the migration.
  storage.setItem(VIEWS_KEY, JSON.stringify({version:1,views:[{id:'legacy',name:'Legacy',filters:{q:'a'}}],watching:['old'],budgets:[5,6,7]}));
  const legacy=loadStore(storage);
  assert.equal(legacy.version,VIEWS_VERSION);
  assert.equal(legacy.views[0].name,'Legacy');
  assert.deepEqual(legacy.watching,['old']);
  assert.deepEqual(legacy.budgets,[5,6,7]);
  storage.setItem(VIEWS_KEY,'{oops');
  assert.deepEqual(content(loadStore(storage)),content(emptyStore()));
});

test('parseImport validates version, shape and content before replacing',()=>{
  assert.throws(()=>parseImport('{oops'),/not valid JSON/);
  assert.throws(()=>parseImport('[]'),/not a Token Signal view file/);
  assert.throws(()=>parseImport(JSON.stringify({version:9,views:[],watching:[]})),/Unsupported view-file version 9/);
  assert.throws(()=>parseImport(JSON.stringify({version:3,views:[{name:'x'}]})),/Unsupported view-file version 3/);
  assert.throws(()=>parseImport(JSON.stringify({version:1,views:[],watching:[]})),/no views or watched offers/);
  const {store,dropped,migrated}=parseImport(JSON.stringify({version:1,views:[{name:'Kept',filters:{q:'a',evil:1}},{filters:{}}],watching:['a']}));
  assert.equal(store.version,VIEWS_VERSION);
  assert.equal(store.views.length,1);
  assert.equal(dropped,1);
  assert.equal(migrated,true);
  assert.equal('evil' in store.views[0].filters,false);
  assert.deepEqual(store.watching,['a']);
  assert.equal(parseImport(exportStore(store)).migrated,false);
});

test('exportStore output round-trips through parseImport',()=>{
  let store=emptyStore();
  store=addView(store,'Round',{q:'Step',usage:40});
  store=toggleWatch(store,'model::plan');
  const {store:imported,dropped}=parseImport(exportStore(store));
  assert.equal(imported.version,VIEWS_VERSION);
  assert.equal(imported.views.length,1);
  assert.equal(imported.views[0].name,'Round');
  assert.equal(imported.views[0].filters.usage,40);
  assert.deepEqual(imported.watching,['model::plan']);
  assert.equal(dropped,0);
});

test('budget presets are validated and stored with the record',()=>{
  assert.deepEqual(emptyStore().budgets,BUDGET_DEFAULTS);
  assert.deepEqual(setBudgets(emptyStore(),[15,40,99]).budgets,[15,40,99]);
  assert.deepEqual(setBudgets(emptyStore(),[0,40,99]).budgets,BUDGET_DEFAULTS);
  assert.deepEqual(setBudgets(emptyStore(),[15,40]).budgets,BUDGET_DEFAULTS);
  assert.deepEqual(sanitizeStore({version:1,views:[],watching:[],budgets:[5,6,7]}).budgets,[5,6,7]);
});

test('stored and imported view filters go through the model.js enum migration',()=>{
  const long='x'.repeat(500);
  const clean=sanitizeFilters({labels:'nearby',benchmark:'current',chartColors:'neon',sort:'bogus',q:long});
  assert.equal(clean.labels,'off');
  assert.equal(clean.benchmark,'aa-intelligence-4.2');
  assert.equal(clean.chartColors,'value');
  assert.equal(clean.sort,'value');
  assert.equal(clean.q.length,200);
  const legacy=sanitizeStore({version:1,views:[{name:'Stored',filters:{labels:'all',benchmark:'current'}}],watching:[]});
  assert.deepEqual(legacy.views[0].filters,{labels:'off',benchmark:'aa-intelligence-4.2'});
  const {store}=parseImport(JSON.stringify({version:1,views:[{name:'Imported',filters:{labels:'nearby'}}],watching:[]}));
  assert.equal(store.views[0].filters.labels,'off');
  // ADR-0007: language is a device preference, never part of a saved view.
  assert.equal(Object.prototype.hasOwnProperty.call(sanitizeFilters({lang:'de',usage:50}),'lang'),false);
  const withLang=sanitizeStore({version:2,views:[{name:'Langy',filters:{usage:50,lang:'de'}}],watching:[]});
  assert.equal(withLang.views[0].filters.lang,undefined,'stored views lose the stale lang key');
  const imported=parseImport(JSON.stringify({version:1,views:[{name:'Imported',filters:{lang:'ar'}}],watching:[]})).store;
  assert.equal(imported.views[0].filters.lang,undefined,'imported views lose the stale lang key');
  assert.equal(addView(emptyStore(),'NoLang',{usage:60,lang:'ja'}).views[0].filters.lang,undefined,'addView never stores lang');
  const applied={...defaults,...sanitizeFilters({labels:'nearby'})};
  assert.equal(applied.labels,'off');
  assert.equal(new URLSearchParams(queryFor(applied)).has('labels'),false,'the stale label mode must not be written back to the URL');
});

test('built-in views are a fixed, documented set that patches only data filters',()=>{
  // The five header chips plus the watchlist became built-ins; ids are stable
  // because the dialog and the suites address them by id.
  assert.deepEqual(BUILTIN_VIEWS.map(v=>v.id),['watching','all','budget20','premium','intelligence','frontier']);
  assert.deepEqual(BUILTIN_VIEWS.filter(v=>v.watching).map(v=>v.id),['watching'],'only the watchlist view toggles the watch scope');
  assert.equal(BUILTIN_VIEWS.filter(v=>v.threshold).length,1,'exactly one view resolves its floor from the benchmark');
  for(const view of BUILTIN_VIEWS){
    for(const key of Object.keys(view.patch||{})) assert.ok(key in defaults,`${view.id} patches a real filter key: ${key}`);
    if(view.labelKey) assert.ok(typeof view.labelKey==='string');
    if(view.label) assert.equal(typeof view.label,'string');
  }
  assert.deepEqual(BUILTIN_VIEWS.find(v=>v.id==='budget20').patch,{priceMin:'',priceMax:'20'});
  assert.deepEqual(BUILTIN_VIEWS.find(v=>v.id==='premium').patch,{priceMin:'100',priceMax:''});
  assert.deepEqual(BUILTIN_VIEWS.find(v=>v.id==='all').patch,{},'Current offers resets every data filter');
});
