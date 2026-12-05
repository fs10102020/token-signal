// Dry-run by default. --write adopts a pinned upstream snapshot after validation.
// New offers remain unreviewed until their terms are explicitly added to meta.json.
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {validatePayload,validateMeta,normalize,planKey,stableColor} from '../model.js';
import {snapshotCurrent} from './snapshot-data.mjs';
import {writeIntegrity} from './write-integrity.mjs';

const root=new URL('../',import.meta.url);
const args=process.argv.slice(2);
const at=args.indexOf('--commit');
const requested=at>=0?args[at+1]:'main';
if(!requested||requested!=='main'&&!/^[a-f0-9]{40}$/.test(requested))throw new Error('Use --commit with a full Git revision');
// Adoption must name the reviewed revision; `main` is only acceptable for a dry run.
if(args.includes('--write')&&!/^[a-f0-9]{40}$/.test(requested))throw new Error('Adoption requires an explicit 40-character --commit revision');
const get=async url=>{
  const r=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw new Error(`${r.status} fetching ${url}`);
  return r.text();
};
const commit=JSON.parse(await get(`https://api.github.com/repos/Fei2411/real-api-pricing/commits/${requested}`));
if(!/^[a-f0-9]{40}$/.test(commit.sha))throw new Error('Invalid upstream revision');
const raw=await get(`https://raw.githubusercontent.com/Fei2411/real-api-pricing/${commit.sha}/derived/points.json`);
const next=validatePayload(JSON.parse(raw));
const oldRaw=await fs.readFile(new URL('data/points.json',root),'utf8');
const oldMetaRaw=await fs.readFile(new URL('data/meta.json',root),'utf8');
const old=JSON.parse(oldRaw),meta=JSON.parse(oldMetaRaw),originMeta=JSON.parse(oldMetaRaw);
if(next.generatedAt<old.generatedAt)throw new Error('Refusing to replace a newer snapshot with an older one');
const codingVersion=next.boards.aa_coding_agent_index.name.match(/\bv(1\.[45]|2\.1)\b/)?.[1];
if(!codingVersion)throw new Error('Coding index changed; review its version before adoption');
const codingKey=codingVersion==='2.1'?'codingScoresV21':codingVersion==='1.5'?'codingScoresV15':'codingScores';
const before=new Map(old.points.map(p=>[p.id,p]));
const fields=['price_usd','monthly_yi','real_usd_per_mtok','confidence','vendor','plan','unmetered','promo_until'];
const removed=old.points.filter(p=>!next.points.some(q=>q.id===p.id)).map(p=>p.id);
const changes=next.points.flatMap(p=>{
  const prev=before.get(p.id);
  const changed=fields.filter(k=>prev?.[k]!==p[k]);
  return changed.length?[{id:p.id,changes:Object.fromEntries(changed.map(k=>[k,[prev?.[k]??null,p[k]]]))}]:[];
});
meta.commit=commit.sha;meta.pricingDate=next.generatedAt;meta.retrievedAt=new Date().toISOString();
meta.githubBoards=next.boards;meta.pricingPoints=next.points.length;
meta.offerTerms=Object.fromEntries(next.points.map(p=>[p.id,meta.offerTerms?.[p.id]||{classification:'unreviewed',eligibility:[]}]));
meta.archivedScores=Object.fromEntries(next.points.map(p=>[p.id,meta.archivedScores?.[p.id]||{intelligence:null,intelligenceVariant:null,coding:null,codingVariant:null}]));
meta[codingKey]=Object.fromEntries(next.points.map(p=>[p.id,{
  version:codingVersion,score:p.aa_coding_agent_index__score??null,variant:p.aa_coding_agent_index__variant??null,
  source:p.aa_coding_agent_index__source??null,estimated:!!p.aa_coding_agent_index__score_is_estimated,
  match:p.aa_coding_agent_index__mapping_kind||'unmatched',
  note:p.aa_coding_agent_index__mapping_note||'No verified Coding Agent configuration for this model.',
  harness:p.aa_coding_agent_index__agent_harness??null,effort:p.aa_coding_agent_index__reasoning_effort??null,
  selection:p.aa_coding_agent_index__selection??null,configurationId:p.aa_coding_agent_index__configuration_id??null
}]));
meta.benchmarks['aa-coding-'+codingVersion]={label:'AA Coding Agent v'+codingVersion,short:'Coding v'+codingVersion,version:codingVersion,kind:'coding',date:next.boards.aa_coding_agent_index.snapshot,sourceCommit:commit.sha};
meta.pricingAudit.historyStatus=`Pricing snapshot ${next.generatedAt}, pinned to ${commit.sha.slice(0,7)}. Pricing and allowance changes are reviewed against upstream evidence; this is not a complete per-plan price history.`;
const rows=normalize(next,validateMeta(meta));
const used=new Set(Object.values(meta.categoricalColors));
for(const key of new Set(rows.flatMap(p=>['company:'+p.company,'plan:'+planKey(p)]))){
  if(meta.categoricalColors[key])continue;
  let color,attempt=0;do{color=stableColor(key+':'+attempt++,'adopted');}while(used.has(color));
  meta.categoricalColors[key]=color;used.add(color);
}
meta.categoricalPaletteAudit={...meta.categoricalPaletteAudit,count:Object.keys(meta.categoricalColors).length,checkedAt:meta.retrievedAt.slice(0,10)};
const unreviewed=rows.filter(p=>p.offer.classification==='unreviewed').map(p=>p.id);
const added=next.points.filter(p=>!before.has(p.id)).map(p=>p.id);
// Benchmark transitions across every preserved mapping family.
const transitionKeys=['modelScoresV502','modelScoresV501','modelScoresV5','modelScoresV432','modelScoresV43','modelScores','codingScores','codingScoresV15','codingScoresV21'];
const transitions={changed:[],added:[],removed:[]};
for(const key of transitionKeys){
  const oldMap=originMeta[key]||{},newMap=meta[key]||{};
  for(const model of new Set([...Object.keys(oldMap),...Object.keys(newMap)])){
    const pack=m=>m?{score:m.score??null,variant:m.variant??null,match:m.match??null,date:m.date??null}:null;
    const from=pack(oldMap[model]),to=pack(newMap[model]);
    if(!from&&to)transitions.added.push({key,model,to});
    else if(from&&!to)transitions.removed.push({key,model,from});
    else if(JSON.stringify(from)!==JSON.stringify(to))transitions.changed.push({key,model,from,to});
  }
}
const unmatched=transitionKeys.flatMap(key=>Object.entries(meta[key]||{}).filter(([,m])=>m.match==='unmatched').map(([model])=>({key,model})));
const newlyUnmatched=transitionKeys.flatMap(key=>Object.entries(meta[key]||{}).filter(([model,m])=>m.match==='unmatched'&&(originMeta[key]?.[model]?.match)!=='unmatched').map(([model])=>({key,model})));
const economicsFields=new Set(['price_usd','monthly_yi','real_usd_per_mtok','unmetered']);
const report={
  commit:commit.sha,
  date:next.generatedAt,
  points:rows.length,
  added,
  removed,
  economics:changes.filter(c=>Object.keys(c.changes).some(f=>economicsFields.has(f))),
  provenance:changes.filter(c=>Object.keys(c.changes).some(f=>!economicsFields.has(f))),
  offerTerms:{newOffers:added,newlyUnreviewed:unreviewed.filter(id=>!Object.prototype.hasOwnProperty.call(originMeta.offerTerms||{},id)),unreviewed},
  benchmarkTransitions:transitions,
  unmatched:{total:unmatched.length,newly:newlyUnmatched},
};
console.log(JSON.stringify(report,null,2));
if(args.includes('--write')){
  if(unreviewed.length)throw new Error('Review new offer terms in data/meta.json before writing this snapshot');
  const rootPath=fileURLToPath(root);
  const snapshot=await snapshotCurrent(rootPath);
  console.log(`archived previous snapshot ${snapshot.label}; retained ${snapshot.kept.length} of ${snapshot.kept.length+snapshot.archived.length} (limit 6)`);
  meta.previousPricing={commit:originMeta.commit,pricingDate:originMeta.pricingDate};
  const nextMetaRaw=JSON.stringify(meta,null,2)+'\n';
  const pointsPath=new URL('data/points.json',root),metaPath=new URL('data/meta.json',root);
  try{
    await fs.writeFile(new URL('data/points.json.tmp',root),raw);
    await fs.writeFile(new URL('data/meta.json.tmp',root),nextMetaRaw);
    await fs.rename(new URL('data/points.json.tmp',root),pointsPath);
    await fs.rename(new URL('data/meta.json.tmp',root),metaPath);
  }catch(error){
    await fs.writeFile(pointsPath,oldRaw);await fs.writeFile(metaPath,oldMetaRaw);throw error;
  }finally{
    await fs.rm(new URL('data/points.json.tmp',root),{force:true});
    await fs.rm(new URL('data/meta.json.tmp',root),{force:true});
  }
  const integrity=writeIntegrity(rootPath);
  console.log(`Adopted validated pricing and coding references. Archived intelligence mappings preserved. Integrity manifest: ${Object.keys(integrity.files).length} files.`);
}
