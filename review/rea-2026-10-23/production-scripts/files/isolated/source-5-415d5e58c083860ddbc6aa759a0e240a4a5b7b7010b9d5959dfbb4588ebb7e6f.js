// Browser-local custom relay providers. The record is device-local
// (`ts-providers`); every read and write takes the storage object explicitly,
// mirroring views.js, so unit tests exercise the same path the browser uses.
import {t} from './i18n.js';

const KEY='ts-providers';
const VERSION=1;
// Imported files are untrusted data. IDs must be short slugs (they become
// point-id segments and DOM dataset values), duplicates would make edit/delete
// targets ambiguous, and rates must be finite non-negative USD per million
// tokens: `Number(x)||0` used to let negative, Infinity and 1e999 values
// through into prices and the chart.
const MAX_PROVIDER_ID=40;
const MAX_RATE=1000000;
const PROVIDER_ID=/^[A-Za-z0-9_-]+$/;
// Invalid or duplicate stored ids are repaired deterministically from the
// provider name, so editing/deleting keeps working across reloads (a random
// replacement would change on every load and the data-* lookup would miss).
function derivedId(name, used){
  const base=String(name).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,32)||'provider';
  let id=base,n=2;
  while(used.has(id))id=(base+'-'+n++).slice(0,MAX_PROVIDER_ID);
  return id;
}
function rate(value){
  const n=typeof value==='number'?value:typeof value==='string'&&value.trim()!==''?Number(value):NaN;
  return Number.isFinite(n)&&n>=0&&n<=MAX_RATE?n:0;
}
export function sanitizeProviders(list){
  if(!Array.isArray(list))return [];
  const used=new Set();
  return list.filter(p=>p&&typeof p.name==='string'&&p.name.trim()).map(p=>{
    let id=typeof p.id==='string'?p.id.trim():'';
    if(!PROVIDER_ID.test(id)||id.length>MAX_PROVIDER_ID||used.has(id))id=derivedId(p.name.trim(),used);
    used.add(id);
    return {
      id,
      name:p.name.trim().slice(0,80),
      models:(Array.isArray(p.models)?p.models:[]).filter(m=>m&&typeof m.name==='string'&&m.name.trim())
        .map(m=>({name:m.name.trim().slice(0,80),input:rate(m.input),output:rate(m.output),cache:rate(m.cache)})),
    };
  });
}

// An imported provider is usable only when it is an object, carries a name and
// keeps at least one named model. Each rejection is described in the active
// UI language so the dialog can name the row instead of showing nothing.
function entryIssue(p,index){
  if(!p||typeof p!=='object'||Array.isArray(p))return t('providers.errEntryShape',{index:index+1});
  if(typeof p.name!=='string'||!p.name.trim())return t('providers.errEntryName',{index:index+1});
  const models=Array.isArray(p.models)?p.models.filter(m=>m&&typeof m.name==='string'&&m.name.trim()):[];
  if(!models.length)return t('providers.errEntryModels',{index:index+1});
  return '';
}

// Validate an imported provider file before anything reaches storage. Structural
// failures throw a localized Error; per-entry failures are collected in
// `issues`, so a partly valid file can still import without hiding what was
// skipped. A file with no usable entries throws and carries the same issues.
export function parseProviders(text){
  let raw;
  try{raw=JSON.parse(text)}catch{throw new Error(t('providers.errJson'))}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error(t('providers.errBadFile'));
  if(raw.version!==VERSION)throw new Error(t('providers.errVersion',{version:String(raw.version??'?'),current:VERSION}));
  if(!Array.isArray(raw.providers))throw new Error(t('providers.errBadFile'));
  const providers=[],issues=[];
  raw.providers.forEach((p,index)=>{
    const issue=entryIssue(p,index);
    if(issue){issues.push(issue);return;}
    providers.push(...sanitizeProviders([p]));
  });
  if(!providers.length){
    const error=new Error(t('providers.errNoEntries'));
    error.issues=issues;
    throw error;
  }
  return {providers,dropped:issues.length,issues};
}

// Corrupt storage reads as an empty list (views.js does the same), while a
// refused write throws and the caller reports it.
export function loadProviders(storage){
  try{return sanitizeProviders(JSON.parse(storage?.getItem(KEY)))}catch{return[]}
}

export function saveProviders(storage,list){
  const clean=sanitizeProviders(list);
  storage.setItem(KEY,JSON.stringify(clean));
  return clean;
}

export function exportProviders(list){return JSON.stringify({version:VERSION,providers:sanitizeProviders(list)},null,2)}

export function providerPoints(list,meta){
  return sanitizeProviders(list).flatMap(p=>p.models.map(m=>({
    id:`custom::${p.id}::${m.name}`, model:m.name, model_display:m.name, plan:p.name,
    plan_en:p.name, vendor:'Custom', billing:'metered', unmetered:false,
    price_usd:null, real_usd_per_mtok:null, custom:{input:m.input,output:m.output,cache:m.cache},
    source:'local relay provider',
  })));
}
