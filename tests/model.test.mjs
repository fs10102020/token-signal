import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalize,defaults,costOf,selectRows,scoreOf,scoreRangeOf,confidenceOf,isFrontier,rangeError,stateFromURL,queryFor,csvFor,parseBooleanParam,validatePayload,validateMeta,pricingAuditFor,conditionsFor,rowFlags,workloadBasis,scenarioOf,benchmarkLabel,variantOf,stableColor,normalizeBenchmark,isFutureActive,isIntroductory,benchmarkInfo,planKey,precise,usdLabel,money,normalizeFilterValues,dateOnly,timeHTML,BENCHMARKS,BENCHMARK_ORDER,BOARD_BENCHMARKS} from '../model.js';
import {setLang} from '../i18n-all.js';

import {data,meta,all,atSnapshot} from './support/dataset.mjs';

// Contract/behavior tests: assert rules that hold for any reviewed snapshot.
// Exact revision values (commit, counts, allowances, scores) live in
// snapshot.test.mjs so a data adoption re-pins one file, not this one.
test('range issues identify fields, retain precedence and keep the string contract',async()=>{
  const {rangeIssues}=await import('../model.js');
  assert.equal(typeof rangeIssues,'function');
  for(const patch of [{},{priceMin:'0',priceMax:'0',scoreMin:'50',scoreMax:'50'}])assert.deepEqual(rangeIssues({...defaults,...patch}),[]);
  const price={fields:['priceMin','priceMax'],message:'Monthly price: minimum must not exceed maximum.'};
  const score={fields:['scoreMin','scoreMax'],message:'Benchmark score: minimum must not exceed maximum.'};
  const s={...defaults,priceMin:'100',priceMax:'20',scoreMin:'60',scoreMax:'40'};
  assert.deepEqual(rangeIssues(s),[price,score]);assert.equal(rangeError(s),price.message);
  assert.deepEqual(rangeIssues({...s,priceMax:'100'}),[score]);
  for(const value of ['-1','NaN','Infinity']){
    const invalid={...defaults,priceMin:value,scoreMax:value};
    const issues=rangeIssues(invalid);
    assert.deepEqual(issues,[{fields:['priceMin'],message:'Monthly price: enter a non-negative number.'},{fields:['scoreMax'],message:'Benchmark score: enter a non-negative number.'}]);
    assert.equal(rangeError(invalid),issues[0].message);
  }
  assert.deepEqual(rangeIssues({...defaults,priceMin:'-1',priceMax:'-2'}),[price]);
  assert.deepEqual(rangeIssues({...defaults,scoreMin:'-2',scoreMax:'-1'}),[{fields:['scoreMin','scoreMax'],message:'Benchmark score: enter a non-negative number.'}]);
  assert.deepEqual(rangeIssues({...defaults,scoreMax:'101'}),[{fields:['scoreMax'],message:'Benchmark score: enter a valid score for this benchmark.'}]);
  assert.deepEqual(rangeIssues({...defaults,benchmark:'board-code-arena',scoreMin:'1400',scoreMax:'1750'}),[]);
  assert.deepEqual(rangeIssues({...defaults,benchmark:'board-agent-arena',scoreMin:'-10',scoreMax:'5'}),[]);
  assert.deepEqual(rangeIssues({...defaults,benchmark:'board-agent-arena',scoreMin:'NaN'}),[{fields:['scoreMin'],message:'Benchmark score: enter a valid score for this benchmark.'}]);
});
test('board-agent-arena negative scores always sort ahead of unscored rows in both directions',()=>{
  const desc=selectRows(all,{...defaults,benchmark:'board-agent-arena',sort:'intelligence',dir:'',unscored:true},atSnapshot()).rows;
  const firstNullDesc=desc.findIndex(p=>scoreOf(p,{benchmark:'board-agent-arena'})==null);
  assert.ok(firstNullDesc>0);
  assert.ok(desc.slice(0,firstNullDesc).some(p=>scoreOf(p,{benchmark:'board-agent-arena'})<0));
  assert.ok(desc.slice(firstNullDesc).every(p=>scoreOf(p,{benchmark:'board-agent-arena'})==null));
  const asc=selectRows(all,{...defaults,benchmark:'board-agent-arena',sort:'intelligence',dir:'asc',unscored:true},atSnapshot()).rows;
  const firstNullAsc=asc.findIndex(p=>scoreOf(p,{benchmark:'board-agent-arena'})==null);
  assert.equal(firstNullAsc,firstNullDesc);
  assert.ok(asc.slice(firstNullAsc).every(p=>scoreOf(p,{benchmark:'board-agent-arena'})==null));
  assert.ok(scoreOf(asc[0],{benchmark:'board-agent-arena'})<0);
});
test('adopted rows keep the subscription seller distinct from the model developer',()=>{
  assert.ok(all.length>0);
  for(const p of all){assert.ok(p.vendor,p.id);assert.ok(p.company,p.id);}
  const devin=all.find(p=>p.id==='devin_max::gpt-6-astra');
  assert.equal(devin.vendor,'Devin');
  assert.equal(devin.company,'OpenAI');
  assert.ok(all.some(p=>p.vendor!==p.company));
});
test('metered rows keep finite rates and no subscription allowance',()=>{
  const metered=all.filter(p=>p.billing==='metered');
  assert.ok(metered.length>0);
  for(const p of metered){
    assert.ok(Number.isFinite(p.real_usd_per_mtok)&&p.real_usd_per_mtok>0,p.id);
    assert.equal(p.allowance,null,p.id);
  }
});
test('standing unmetered and expiring unmetered promotions never fabricate a finite allowance',()=>{
  const p=all.find(p=>p.id==='devin_pro::swe-2');
  assert.equal(p.allowance,null);assert.equal(p.promo_until,null);assert.equal(p.allowancePeriod,'unmetered');assert.ok(p.price_usd>0);assert.equal(costOf(p,defaults),0);
  assert.ok(conditionsFor(p,atSnapshot()).some(c=>c.id==='unmetered'));
  assert.ok(!conditionsFor(p,atSnapshot()).some(c=>c.id==='ends'));
  assert.ok(csvFor([p],defaults,meta).includes('Unmetered'));
  assert.ok(!/NaN|Infinity/.test(csvFor([p],defaults,meta)));
  const ranked=selectRows(all,defaults,new Date('2026-12-02'));
  assert.ok(ranked.rows.some(q=>q.id===p.id));
  assert.equal(ranked.rows.at(-1).id,p.id);
  assert.equal(ranked.grades.get(p.id),'unmetered');
  assert.ok(!ranked.frontier.some(q=>q.id===p.id));
  // Expiring unmetered promo behavior remains intact when promo_until and endsOn are set.
  const promoData=structuredClone(data);
  const rawPromo=promoData.points.find(q=>q.id===p.id);
  rawPromo.promo_until='2026-10-31';
  const promoMeta=structuredClone(meta);
  promoMeta.offerTerms[p.id]={...promoMeta.offerTerms[p.id],classification:'promotion',endsOn:'2026-10-31'};
  const promoAll=normalize(promoData,promoMeta);
  const promoRow=promoAll.find(q=>q.id===p.id);
  assert.equal(promoRow.allowancePeriod,'unmetered promotion');
  assert.ok(selectRows(promoAll,defaults,new Date('2026-10-31')).rows.some(q=>q.id===p.id));
  assert.ok(!selectRows(promoAll,defaults,new Date('2026-11-01')).rows.some(q=>q.id===p.id));
  const raw=data.points.find(q=>q.id===p.id);
  assert.doesNotThrow(()=>validatePayload({...data,points:[{...raw,promo_until:null}]}));
  assert.doesNotThrow(()=>validatePayload({...data,points:[{...raw,promo_until:'2026-10-31'}]}));
  for(const bad of [{...raw,unmetered:false},{...raw,promo_until:'not-a-date'},{...raw,promo_until:'2026-02-31'},{...raw,monthly_yi:100},{...raw,price_usd:0}])assert.throws(()=>validatePayload({...data,points:[bad]}));
});
test('benchmark score versions never borrow from another version',()=>{
  const base=all.find(p=>p.billing==='subscription');
  const blank={...base,v432Score:null,v43Score:null,currentScore:null,archivedScore:null};
  assert.equal(scoreOf({...blank,v432Score:50},{benchmark:'aa-intelligence-4.3'}),null);
  assert.equal(scoreOf({...blank,v43Score:41},{benchmark:'aa-intelligence-4.2'}),null);
  assert.equal(scoreOf({...blank,currentScore:42},{benchmark:'aa-intelligence-4.3.2'}),null);
  assert.equal(scoreOf({...blank,v43Score:41},{benchmark:'aa-intelligence-4.3'}),41);
  assert.equal(scoreOf({...blank,currentScore:42},{benchmark:'aa-intelligence-4.2'}),42);
  assert.equal(scoreOf({...blank,v432Score:50},{benchmark:'aa-intelligence-4.3.2'}),50);
  assert.ok(all.every(p=>!/[\u4e00-\u9fff]/.test(p.plan)));
});
test('monthly price and intelligence ranges intersect inclusively and exclude missing scores',()=>{
  const s={...defaults,priceMin:'20',priceMax:'100',scoreMin:'40',scoreMax:'50'};const rows=selectRows(all,s,atSnapshot()).rows;
  assert.ok(rows.length>0);assert.ok(rows.every(p=>p.price_usd>=20&&p.price_usd<=100&&scoreOf(p,s)>=40&&scoreOf(p,s)<=50));
  assert.ok(rows.some(p=>p.id==='devin_pro::muse-wonder'));
  assert.equal(selectRows(all,{...s,priceMin:'101'},atSnapshot()).rows.length,0);assert.match(rangeError({...s,priceMin:'101'}),/minimum/);
});
test('usage recalculation raises subscription cost without modifying metered rates',()=>{
  const sub=all.find(p=>p.id==='chatgpt_pro_20x::gpt-5.6-luna'),api=all.find(p=>p.billing==='metered');
  assert.ok(Math.abs(costOf(sub,defaults)-sub.price_usd/(sub.allowance/1e6))<1e-12);
  assert.ok(Math.abs(costOf(sub,{...defaults,usage:10})/costOf(sub,defaults)-10)<1e-10);
  assert.equal(costOf(api,{...defaults,usage:10}),costOf(api,defaults));
});
test('Pareto frontier excludes dominated options, retains ties, excludes unscored',()=>{
  const base=all.find(p=>p.billing==='subscription');
  const mk=(id,price,score)=>({...base,id,price_usd:price,allowance:1e9,v502Score:score,v501Score:score,v432Score:score,v43Score:score,currentScore:score});
  const ps=[mk('a',10,50),mk('b',20,50),mk('c',10,50),{...mk('d',5,null),v502Score:null,v501Score:null,v432Score:null,v43Score:null,currentScore:null}];
  assert.deepEqual(ps.filter(p=>isFrontier(p,ps,defaults)).map(p=>p.id),['a','c']);
});
test('eligibility, confidence and unique-model filters operate together',()=>{
  const s={...defaults,special:false,confidence:'high',unique:true};const rows=selectRows(all,s,atSnapshot()).rows;
  assert.ok(rows.length>0);assert.ok(rows.every(p=>!p.special&&p.confidence==='high'));
  assert.equal(new Set(rows.map(p=>p.model)).size,rows.length);
});
test('equal token costs receive the same value grade',()=>{
  const {rows,grades}=selectRows(all,defaults,atSnapshot());const p=rows.find(p=>p.id==='chatgpt_pro_10x::gpt-5.6-luna'),q=rows.find(p=>p.id==='chatgpt_pro_20x::gpt-5.6-luna');assert.equal(grades.get(p.id),grades.get(q.id));
});
test('value grade keeps the Okay/Poor boundary inclusive at two-thirds',()=>{
  const base={billing:'subscription',unmetered:false,display:'x',plan:'p',vendor:'v',company:'c',confidence:'high',scenario:'midpoint',real_usd_per_mtok:null,v432Score:50,offer:{classification:'standard',eligibility:[]}};
  const mk=(id,cost)=>({...base,id,model:id,price_usd:10,allowance:10*1e6/cost});
  // Four distinct costs put the third row exactly on frac=2/3; it stays Okay.
  const {rows,grades}=selectRows([mk('g0',1),mk('g1',2),mk('g2',3),mk('g3',4)],{...defaults,sort:'value'});
  assert.deepEqual(rows.map(p=>p.id),['g0','g1','g2','g3']);
  assert.deepEqual(rows.map(p=>grades.get(p.id)),['great','great','okay','poor']);
});
test('unique-model dedupe applies the 1e-10 tie-break epsilon before replacing',()=>{
  const base={billing:'subscription',unmetered:false,display:'x',plan:'p',vendor:'v',company:'c',confidence:'high',scenario:'midpoint',real_usd_per_mtok:null,v432Score:50,offer:{classification:'standard',eligibility:[]}};
  const mk=(id,price,cost)=>({...base,id,model:'m',price_usd:price,allowance:price*1e6/cost});
  const incumbent=mk('incumbent',100,1);
  // 5e-11 costlier but cheaper per month: inside epsilon it is a tie and is not displaced by noise.
  assert.deepEqual(selectRows([mk('lower-price',50,1.00000000005),incumbent],{...defaults,unique:true}).rows.map(p=>p.id),['lower-price']);
  // A saving larger than epsilon wins even at a higher monthly price.
  assert.deepEqual(selectRows([incumbent,mk('cheaper-cost',500,0.9999999998)],{...defaults,unique:true}).rows.map(p=>p.id),['cheaper-cost']);
  // Exactly equal costs break the tie on the lower monthly price.
  assert.deepEqual(selectRows([incumbent,mk('tie',50,1)],{...defaults,unique:true}).rows.map(p=>p.id),['tie']);
});
test('share links round-trip every control and ignore invalid enumerations',()=>{
  const s={...defaults,q:'Kimi & GLM',benchmark:'aa-intelligence-4.1.1',usage:23,priceMin:'10',priceMax:'50',scoreMin:'40',unscored:false,unique:true,sort:'allowance',api:true,scenario:'all',intro:false};assert.deepEqual(stateFromURL(queryFor(s)),s);
  const invalid=stateFromURL('?usage=-50&benchmark=bogus&sort=wrong');assert.equal(invalid.usage,1);assert.equal(invalid.benchmark,'aa-intelligence-5.0.2');assert.equal(invalid.sort,'value');
  assert.equal(stateFromURL(queryFor({...defaults,benchmark:'aa-coding-2.1'})).benchmark,'aa-coding-2.1');
  assert.equal(stateFromURL(queryFor({...defaults,benchmark:'vals-index-2.2'})).benchmark,'vals-index-2.2');
  assert.equal(stateFromURL('?benchmark=current').benchmark,'aa-intelligence-4.2');
  assert.equal(stateFromURL('?benchmark=v43').benchmark,'aa-intelligence-4.3');
  assert.equal(normalizeBenchmark('current'),'aa-intelligence-4.2');
});
test('boolean URL params parse explicitly and keep the default for junk',()=>{
  assert.equal(parseBooleanParam('1'),true);
  assert.equal(parseBooleanParam('0'),false);
  assert.equal(parseBooleanParam('true'),true);
  assert.equal(parseBooleanParam('FALSE'),false);
  assert.equal(parseBooleanParam(' true '),true);
  assert.equal(parseBooleanParam('yes',true),true);
  assert.equal(parseBooleanParam('yes',false),false);
  assert.equal(parseBooleanParam(null,true),true);
  assert.equal(parseBooleanParam(1,true),true);
  assert.equal(stateFromURL('?unscored=0').unscored,false);
  assert.equal(stateFromURL('?unscored=false').unscored,false);
  assert.equal(stateFromURL('?unscored=TRUE').unscored,true);
  // `unscored` defaults to true: an unreadable value must not flip it to false.
  assert.equal(stateFromURL('?unscored=junk').unscored,true);
  assert.equal(stateFromURL('?frontier=true').frontier,true);
  assert.equal(stateFromURL('?frontier=yes').frontier,false);
  assert.equal(stateFromURL('?frontier=').frontier,false);
  assert.equal(new URLSearchParams(queryFor({...defaults,frontier:true,unscored:false})).get('frontier'),'1');
  assert.equal(new URLSearchParams(queryFor({...defaults,frontier:true,unscored:false})).get('unscored'),'0');
});
test('CSV includes provenance and the active score version and guards spreadsheet formulas',()=>{
  const p={...all.find(q=>q.v502Score!=null),display:'=HYPERLINK("evil")'};const csv=csvFor([p],defaults,meta);
  assert.ok(csv.includes('AA Intelligence v5.0.2'));assert.ok(csv.includes(meta.commit));assert.ok(csv.includes("'=HYPERLINK"));assert.ok(csv.includes(String(p.v502Score)));
  assert.ok(csv.includes('midpoint')||csv.includes('scenario')||csv.includes('GLM scenario'));
  for(const h of ['Score interval','Self-reported','Mapping confidence'])assert.ok(csv.includes(h),h);
});
test('CSV headers stay English while descriptive cells follow the UI locale',()=>{
  const p=all.find(row=>conditionsFor(row).length);
  assert.ok(p,'expected a row with offer conditions');
  const en=csvFor([p],defaults,meta);
  const enLabel=conditionsFor(p)[0].label;
  setLang('zh-CN');
  let zh,zhLabel;
  try {
    zh=csvFor([p],defaults,meta);
    zhLabel=conditionsFor(p)[0].label;
  } finally { setLang('en'); }
  assert.equal(en.split('\r\n')[0],zh.split('\r\n')[0]);
  assert.match(en.split('\r\n')[0],/^"Model","Subscription"/);
  assert.notEqual(zhLabel,enLabel);
  assert.ok(zh.includes(zhLabel),'localized condition label reaches the CSV');
});
test('CSV carries board score interval, self-report flag and mapping confidence',()=>{
  const parse=l=>l.split('","').map((c,i,a)=>(i===0?c.replace(/^"/,''):i===a.length-1?c.replace(/"$/,''):c));
  const tb4=all.find(p=>scoreOf(p,{benchmark:'board-terminal-bench-4'})!=null);
  const t=csvFor([tb4],{...defaults,benchmark:'board-terminal-bench-4'},meta).split('\r\n');
  const th=parse(t[0]),tr=parse(t[1]);
  const range=scoreRangeOf(tb4,{benchmark:'board-terminal-bench-4'});
  assert.ok(Array.isArray(range)&&range.length===2);
  assert.equal(tr[th.indexOf('Score interval')],range.map(v=>v??'').join('-'));
  assert.equal(tr[th.indexOf('Self-reported')],'');
  assert.equal(tr[th.indexOf('Mapping confidence')],confidenceOf(tb4,{benchmark:'board-terminal-bench-4'}));
  const self=all.find(p=>p['deepsweSelfReported']===true);
  assert.ok(self,'at least one deepswe self-report row');
  const s=csvFor([self],{...defaults,benchmark:'board-deepswe-1-1'},meta).split('\r\n');
  const sh=parse(s[0]),sr=parse(s[1]);
  assert.equal(sr[sh.indexOf('Self-reported')],'yes');
  assert.equal(sr[sh.indexOf('Mapping confidence')],confidenceOf(self,{benchmark:'board-deepswe-1-1'}));
  assert.equal(sr[sh.indexOf('Score interval')],'');
  // Non-board benchmarks have no interval and fall back to allowance confidence.
  const q=csvFor([all[0]],defaults,meta).split('\r\n');
  const qh=parse(q[0]),qr=parse(q[1]);
  assert.equal(qr[qh.indexOf('Score interval')],'');
  assert.equal(qr[qh.indexOf('Self-reported')],'');
  assert.equal(qr[qh.indexOf('Mapping confidence')],all[0].confidence);
});
test('CSV exports Unmetered for unmetered promotions and keeps numeric rates otherwise',()=>{
  const parse=l=>l.split('","').map((c,i,a)=>(i===0?c.replace(/^"/,''):i===a.length-1?c.replace(/"$/,''):c));
  const unmetered=all.find(p=>p.unmetered);assert.ok(unmetered,'fixture includes the unmetered promotion');
  const u=csvFor([unmetered],defaults,meta).split('\r\n');
  const uh=parse(u[0]),ur=parse(u[1]);
  assert.equal(ur[uh.indexOf('Effective USD per million tokens')],'Unmetered');
  assert.equal(ur[uh.indexOf('Usable tokens at selected utilization')],'Unmetered');
  const metered=all.find(p=>p.billing==='metered');
  const m=csvFor([metered],defaults,meta).split('\r\n');
  const mh=parse(m[0]),mr=parse(m[1]);
  assert.match(mr[mh.indexOf('Effective USD per million tokens')],/^\d+\.\d{8}$/,'metered rows keep the numeric rate');
});
test('invalid refresh payload cannot replace a working dataset',()=>{
  assert.throws(()=>validatePayload({generatedAt:'today',points:[{id:'broken'}]}));assert.throws(()=>validatePayload({...data,points:[data.points[0],data.points[0]]}));
  assert.throws(()=>validatePayload({...data,boards:{}}));
  assert.throws(()=>validateMeta({commit:'bad',pricingDate:'x'}));
});
test('unknown allowance confidence is rejected before adoption',()=>{
  const row={...data.points[0],id:'confidence-probe',confidence:'guessed'};
  assert.throws(()=>validatePayload({...data,points:[row]}),/allowance confidence/);
  const ok=validatePayload({...data,points:[{...data.points[0],id:'confidence-probe-ok',confidence:'high'}]});
  assert.equal(ok.points.length,1);
});
test('catalogue maps stay aligned with the rows they describe',()=>{
  const models=[...new Map(all.map(p=>[p.model,p])).values()];
  const active=new Set(models.map(p=>p.model));
  assert.equal(Object.keys(meta.modelScores).length,models.filter(p=>p.currentScore!=null).length);
  assert.equal(Object.keys(meta.modelScoresV43).filter(m=>active.has(m)).length,models.filter(p=>p.v43Score!=null).length);
  assert.deepEqual(Object.keys(meta.modelScoresV43).filter(m=>!active.has(m)),['step-5-preview']);
  assert.equal(Object.keys(meta.modelScoresV43).length,52);
  assert.equal(Object.entries(meta.modelScoresV502).filter(([m,r])=>active.has(m)&&r.score!=null).length,models.filter(p=>p.v502Score!=null).length);
  assert.deepEqual(Object.entries(meta.modelScoresV502).filter(([m,r])=>!active.has(m)&&r.score!=null).map(([m])=>m),['step-5-preview']);
  for(const mapKey of ['valsIndexV22','valsVibeCodeV111','valsTerminalBench4']){
    assert.deepEqual(Object.keys(meta.valsScores[mapKey]).sort(),models.map(p=>p.model).sort());
  }
  for(const p of models.filter(p=>p.currentScore!=null)){assert.equal(p.scoreVersion,'4.2');assert.ok(p.scoreSource.startsWith('https://artificialanalysis.ai/models/'));}
  assert.ok(models.some(p=>p.currentScore!=null&&p.codingScore>0),'intelligence and coding stay separate score families');
  assert.ok(models.some(p=>p.currentScore==null&&p.codingScore>0),'coding evidence must not fabricate an intelligence score');
});
test('catalogue mappings reject a mixed benchmark version',()=>{
  const bad=structuredClone(meta);Object.values(bad.modelScoresV432)[0].version='4.3';assert.throws(()=>validateMeta(bad));
});
test('provider filter refers to subscription seller rather than model creator',()=>{
  const rows=selectRows(all,{...defaults,provider:'OpenCode'},atSnapshot()).rows;
  assert.ok(rows.length>0);assert.ok(rows.every(p=>p.id.startsWith('opencode_')));
  assert.ok(rows.some(p=>p.company==='Meta'));assert.ok(rows.some(p=>p.company==='OpenAI'));
  const asOf=new Date('2026-09-01T00:00:00Z');
  assert.ok(selectRows(all,defaults,asOf).rows.every(p=>!p.existing&&!p.futureByName&&!p.historical));
});
test('new chart controls roundtrip and sanitize invalid URL values',()=>{
  const s={...defaults,chartColors:'company',labels:'frontier',expanded:true};assert.deepEqual(stateFromURL(queryFor(s)),s);
  assert.equal(stateFromURL('?chartColors=bad&labels=bad').labels,'off');
  assert.equal(stateFromURL('?labels=all').labels,'off');
  assert.equal(stateFromURL('?labels=nearby').labels,'off');
});

test('offer, archived and coding evidence maps cover exactly the adopted rows',()=>{
  for(const field of ['offerTerms','archivedScores','codingScoresV21'])assert.deepEqual(Object.keys(meta[field]).sort(),all.map(p=>p.id).sort());
  assert.equal(Object.keys(meta.codingScoresV15).length,345);
});

test('removed Omen retains branding metadata without reappearing in current offers',()=>{
  assert.ok(!all.some(p=>p.model==='omen-alpha'));
  const omen=normalize({...data,points:[{...data.points[0],id:'opencode_go::omen-alpha',model:'omen-alpha',vendor:'other'}]},meta)[0];
  assert.equal(omen.vendor,'OpenCode');assert.equal(omen.logo,'anomaly.png');assert.equal(omen.logoLabel,'Anomaly Co');
  assert.equal(omen.v43Score,null);
  assert.ok(fs.existsSync(new URL('../assets/'+omen.logo,import.meta.url)));
});

test('Factory allowances retain seller identity, shared anchors and unmeasured limitations',()=>{
  const factory=selectRows(all,{...defaults,provider:'Factory'},atSnapshot()).rows;
  assert.ok(factory.length>0);assert.ok(factory.every(p=>p.id.startsWith('droid_')));
  const opus=factory.find(p=>p.id==='droid_max::claude-opus-5.5');
  const luna=factory.find(p=>p.id==='droid_max::gpt-6-luna');
  assert.equal(opus.company,'Anthropic');assert.equal(luna.company,'OpenAI');
  assert.match(luna.offer.notes.join(' '),/not a direct measurement/);
  assert.match(luna.offer.notes.join(' '),/Anthropic workload/);
  assert.match(luna.offer.notes.join(' '),/cannot be added/);
  assert.equal(luna.data_date_kind,'derived');assert.equal(luna.workload,'anthropic');
  const csv=csvFor([luna],defaults,meta);
  assert.ok(csv.includes('"Factory"')&&csv.includes('"OpenAI"'));
  assert.ok(!selectRows(all,{...defaults,provider:'OpenAI'},atSnapshot()).rows.some(p=>p.id.startsWith('droid_')));
});

test('MiniMax annual fees disclose prepayment and never fabricate introductory or normalized data',()=>{
  const annual=all.filter(p=>p.offer.billingCycle==='annual');assert.ok(annual.length>0);
  for(const p of annual){
    assert.ok(conditionsFor(p,atSnapshot()).some(c=>c.id==='annual'));
    assert.ok(conditionsFor(p,atSnapshot()).some(c=>c.id==='china'));
    assert.equal(p.confidence,'low');assert.equal(isIntroductory(p.offer,atSnapshot()),false);
    assert.equal(scoreOf(p,defaults),null);assert.equal(p.workload,'measured');
    assert.ok(Math.abs(p.price_usd-p.offer.upfrontPrice/12/meta.pricingConventions.cnyPerUsd)<0.005);
    assert.equal(p.allowance,all.find(q=>q.id===p.id.replace('_annual::','::')).allowance);
    const csv=csvFor([p],defaults,meta);
    assert.ok(csv.includes('Annual prepayment')&&csv.includes('not workload-normalized'));
    assert.ok(csv.includes(String(p.offer.upfrontPrice))&&csv.includes('"CNY"'));
  }
  for(const patch of [{upfrontPrice:0},{upfrontPrice:'490'},{upfrontCurrency:''}]){
    const bad=structuredClone(meta);Object.assign(bad.offerTerms[annual[0].id],patch);
    assert.throws(()=>validateMeta(bad),/prepayment/);
  }
});

test('pricing audit metadata is required, dated, and link-constrained',()=>{
  const alter=edit=>{const bad=structuredClone(meta);edit(bad.pricingAudit);return bad;};
  assert.equal(validateMeta(structuredClone(meta)).pricingAudit.checkedAt,meta.pricingAudit.checkedAt);
  assert.match(meta.pricingAudit.checkedAt,/^\d{4}-\d{2}-\d{2}$/);
  assert.throws(()=>validateMeta({...structuredClone(meta),pricingAudit:undefined}),/pricing audit/);
  for(const checkedAt of ['','yesterday','2026-9-4',20260924])assert.throws(()=>validateMeta(alter(a=>{a.checkedAt=checkedAt;})),/review date/,`checkedAt ${checkedAt}`);
  for(const source of ['http://docs.z.ai/devpack/overview','javascript:alert(1)','https://docs.z.ai/a b','','docs.z.ai',42])assert.throws(()=>validateMeta(alter(a=>{a.source=source;})),/source URL/,`source ${source}`);
  assert.throws(()=>validateMeta(alter(a=>{a.globalSource='https://x" onmouseover="alert(1)';})),/source URL/);
  for(const glm of ['','   ',42,null])assert.throws(()=>validateMeta(alter(a=>{a.glm=glm;})),/eligibility note/,`glm ${glm}`);
  assert.throws(()=>validateMeta(alter(a=>{a.historyStatus=7;})),/history status/);
  assert.throws(()=>validateMeta(alter(a=>{a.historyCommits=['nope'];})),/history commits/);
  // The refresh path (app.js) spreads the committed audit block and must keep passing.
  validateMeta({...structuredClone(meta),commit:'a'.repeat(40),pricingDate:'2026-10-12',retrievedAt:'2026-10-13T00:00:00.000Z'});
});

test('pricingAuditFor degrades a missing or hostile audit block without throwing',()=>{
  const shipped=pricingAuditFor(meta);
  assert.equal(shipped.checkedAt,meta.pricingAudit.checkedAt);
  assert.equal(shipped.source,meta.pricingAudit.source);
  assert.equal(shipped.globalSource,meta.pricingAudit.globalSource);
  assert.equal(shipped.glm,meta.pricingAudit.glm);
  assert.deepEqual(pricingAuditFor({}),{checkedAt:'—',source:'#',globalSource:'#',glm:''});
  assert.deepEqual(pricingAuditFor(),{checkedAt:'—',source:'#',globalSource:'#',glm:''});
  assert.deepEqual(pricingAuditFor({pricingAudit:{checkedAt:20260924,source:'javascript:alert(1)',globalSource:'https://x" onmouseover="alert(1)',glm:null}}),{checkedAt:'—',source:'#',globalSource:'#',glm:''});
  assert.deepEqual(pricingAuditFor({pricingAudit:'tampered'}),{checkedAt:'—',source:'#',globalSource:'#',glm:''});
});

test('workload and evidence provenance survive selection and CSV with unknown tiers rejected',()=>{
  for(const [id,basis] of [['chatgpt_plus::gpt-6.1-sol',/97% cached input/],['droid_max::gpt-6-luna',/cache writes/],['google_ai_pro_us::gemini-3.6-flash',/85% cached input/],['chatgpt_plus::gpt-5.6-sol',/not workload-normalized/]]){
    const p=all.find(p=>p.id===id);assert.match(workloadBasis(p),basis);
    const csv=csvFor([p],defaults,meta);assert.match(csv,basis);assert.ok(csv.includes(p.data_date));
    assert.ok(csv.includes(meta.commit+'/data/adopted.csv'));
  }
  assert.throws(()=>validatePayload({...data,points:[{...data.points[0],workload:'unreviewed-tier'}]}),/workload/);
  for(const p of all.filter(p=>p.vendor==='OpenCode'||p.vendor==='Command Code'))assert.equal(p.allowancePeriod,'monthly pool');
  for(const model of ['minimax-m3.1-flash-preview','deepseek-v4.1-flash-fast','qwen3.8-omni-flash','glm-5.3-flashx','qwen3.7-flash'])assert.equal(scoreOf(all.find(p=>p.model===model),defaults),null);
});

test('international Kimi and MiMo names retain China-derived allowance disclosures',()=>{
  const merged=all.filter(p=>p.plan_en);assert.ok(merged.length>0);
  for(const p of merged){
    assert.ok(conditionsFor(p,atSnapshot()).some(c=>c.id==='china'&&c.label==='International fee; China allowance estimate'));
    assert.ok(csvFor([p],defaults,meta).includes('International fee; China allowance estimate'));
  }
  const night=all.find(p=>p.id==='mimo_token_lite_night::mimo-v2.6-pro');
  assert.match(night.plan,/night 00:00–08:00 Beijing/);
  assert.ok(conditionsFor(night,atSnapshot()).some(c=>c.id==='night'));
});

test('coding references retain their own date, tested harness, effort and source',()=>{
  const p=all.find(p=>p.id==='chatgpt_plus::gpt-5.6-luna');
  assert.match(benchmarkInfo(meta,'aa-coding-1.4').date,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(p.codingVariant);
  assert.ok(Number.isFinite(p.codingScore)&&p.codingScore>0);
  assert.match(p.codingNote,/harness.*unverified/i);
  assert.match(p.codingSource,/artificialanalysis.ai\/agents\/coding-agents/);
});
test('CSV preserves inferred match provenance and actual tested configuration',()=>{
  // Under the default v5.0.2, Hy4 Flash is alias-matched and Muse Wonder is an upstream variant reference.
  const aliasRow=all.find(p=>p.id==='opencode_go::hy4-flash');const aliasCsv=csvFor([aliasRow],defaults,meta);
  assert.ok(aliasCsv.includes(aliasRow.v502Variant));assert.ok(aliasCsv.includes('alias'));assert.ok(aliasCsv.includes(aliasRow.v502Source));
  const variantRow=all.find(p=>p.id==='devin_pro::muse-wonder');const variantCsv=csvFor([variantRow],defaults,meta);
  assert.ok(variantCsv.includes(variantRow.v502Variant));assert.ok(variantCsv.includes('variant'));assert.ok(variantCsv.includes(variantRow.v502Source));
  const archived=all.find(p=>p.model==='muse-spark-1.3-contributor');
  const old=csvFor([archived],{...defaults,benchmark:'aa-intelligence-4.3'},meta);
  assert.ok(old.includes(archived.v43Variant)&&old.includes(archived.v43Source));
});
test('seller providers and translated peak pricing plans survive normalization',()=>{
  const glm=all.find(p=>p.id==='glm_coding_lite_cn_new_peak::glm-5.3');
  assert.equal(glm.vendor,'GLM');assert.equal(glm.scenario,'peak');
  assert.ok(!/[\u4e00-\u9fff]/.test(glm.plan));
  const command=all.find(p=>p.id==='command_code_goat::deepseek-v4.1-flash');
  assert.equal(command.vendor,'Command Code');
  const ollama=all.find(p=>p.id==='ollama_pro::deepseek-v4-flash');
  assert.equal(ollama.vendor,'Ollama');
});
test('GLM scenario filter defaults to midpoint and can show all',()=>{
  assert.equal(defaults.scenario,'midpoint');
  assert.equal(scenarioOf('glm_coding_lite_cn_new_peak::glm-5.3','x'),'peak');
  assert.equal(scenarioOf('glm_coding_lite_cn_new_mid::glm-5.3','x'),'midpoint');
  assert.equal(scenarioOf('glm_coding_lite_cn_new_offpeak::glm-5.3','x'),'offpeak');
  const mid=selectRows(all,{...defaults,scenario:'midpoint'},atSnapshot()).rows.filter(p=>p.scenario);
  assert.ok(mid.length>0&&mid.every(p=>p.scenario==='midpoint'));
  const peak=selectRows(all,{...defaults,scenario:'peak'},atSnapshot()).rows.filter(p=>p.scenario);
  assert.ok(peak.length>0&&peak.every(p=>p.scenario==='peak'));
  const alm=selectRows(all,{...defaults,scenario:'all'},atSnapshot()).rows.filter(p=>p.scenario);
  assert.ok(alm.length>=mid.length+peak.length);
});
test('conditions centralize eligibility and support multiple flags',()=>{
  const contrib=all.find(p=>p.model==='muse-spark-1.3-contributor');
  assert.ok(conditionsFor(contrib,atSnapshot()).some(c=>c.id==='data-sharing'));
  const glm=all.find(p=>p.id==='glm_coding_lite_cn_new_peak::glm-5.3');
  assert.ok(conditionsFor(glm,atSnapshot()).some(c=>c.id==='china'));
  assert.ok(rowFlags(glm,atSnapshot()).includes('Peak assumption')&&rowFlags(glm,atSnapshot()).includes('China plan'));
  assert.ok(Array.isArray(rowFlags(contrib,atSnapshot()))&&rowFlags(contrib,atSnapshot()).includes('Data sharing required'));
});
test('future offers become current after the offer date',()=>{
  const f=all.find(p=>p.futureByName);
  assert.ok(f);
  assert.equal(isFutureActive(f,new Date('2026-09-01T00:00:00Z')),true);
  assert.equal(isFutureActive(f,new Date('2026-09-20T00:00:00Z')),false);
  assert.ok(selectRows(all,{...defaults,special:false},new Date('2026-09-01T00:00:00Z')).rows.every(p=>!isFutureActive(p,new Date('2026-09-01T00:00:00Z'))));
});
test('benchmark registry labels versions without mixing scales',()=>{
  assert.equal(defaults.benchmark,'aa-intelligence-5.0.2');
  assert.equal(benchmarkLabel(defaults,meta),'AA Intelligence v5.0.2');
  assert.equal(benchmarkLabel({benchmark:'aa-intelligence-5.0.1'},meta),'AA Intelligence v5.0.1');
  assert.equal(benchmarkLabel({benchmark:'aa-coding-2.1'},meta),'AA Coding Agent v2.1');
  assert.equal(benchmarkLabel({benchmark:'vals-index-2.2'},meta),'Vals Index v2.2');
  assert.equal(benchmarkLabel({benchmark:'aa-intelligence-4.3'},meta),'AA Intelligence v4.3');
  assert.equal(benchmarkLabel({benchmark:'aa-intelligence-4.2'},meta),'AA Intelligence v4.2');
  assert.equal(BENCHMARK_ORDER.length,21);
  assert.deepEqual([...BENCHMARK_ORDER].sort(),Object.keys(BENCHMARKS).sort());
  assert.equal(Object.keys(BOARD_BENCHMARKS).length,8);
  for(const id of BENCHMARK_ORDER){
    const kind=benchmarkInfo(meta,id).kind;
    assert.equal(kind,BENCHMARKS[id].kind,id);
    assert.ok(['intelligence','coding','agentic','arena'].includes(kind),`${id}: ${kind}`);
  }
  assert.ok(stableColor('opencode_go')!==stableColor('cursor_ultra'));
  assert.equal(stableColor('same'),stableColor('same'));
});

test('explicit offer classification requires sourced terms and an active date window',()=>{
  assert.equal(isIntroductory({plan:'First month new customer promo'}),false);
  const offer={classification:'introductory',eligibility:['new customer'],promoPrice:10,renewalPrice:20,source:'https://example.com/offer',startsOn:'2026-09-01',endsOn:'2026-09-30'};
  assert.equal(isIntroductory(offer,'2026-09-08'),true);
  assert.equal(isIntroductory({...offer,renewalPrice:null},'2026-09-08'),false);
  assert.equal(isIntroductory(offer,'2026-10-01'),false);
  assert.equal(isIntroductory({...offer,classification:'data-sharing'},'2026-09-08'),false);
});
test('refresh cannot replace archived versions with newer upstream board scores',()=>{
  const updated=structuredClone(data);updated.boards.aa_intelligence_index.name='Intelligence Index v4.3';
  updated.points[0].aa_intelligence_index__score=1;updated.points[0].aa_coding_agent_index__score=2;
  const rows=normalize(updated,meta);
  assert.equal(rows[0].archivedScore,all[0].archivedScore);
  assert.equal(rows[0].codingScore,all[0].codingScore);
  assert.equal(benchmarkInfo(meta,'archive').version,'4.1.1');
  assert.equal(stateFromURL('?benchmark=v43').benchmark,'aa-intelligence-4.3');
  assert.equal(stateFromURL('?benchmark=v42').benchmark,'aa-intelligence-4.2');
});
test('date boundaries and multi-value conditions survive CSV',()=>{
  const p=all.find(p=>p.futureByName);
  assert.equal(isFutureActive(p,'2026-09-13T23:59:59Z'),true);
  assert.equal(isFutureActive(p,'2026-09-14T00:00:00Z'),false);
  const contributor=all.find(p=>p.model.includes('contributor'));
  assert.ok(csvFor([contributor],defaults,meta).includes('Data sharing required'));
  assert.deepEqual(rowFlags(contributor,atSnapshot()),conditionsFor(contributor,atSnapshot()).map(c=>c.label));
});
test('every stored categorical identity has a unique persistent color',()=>{
  const colors=Object.values(meta.categoricalColors);
  assert.equal(new Set(colors).size,colors.length);
  for(const row of all)assert.ok(meta.categoricalColors['plan:'+row.id.split('::')[0]]);
});
test('reject mixed score versions and invalid dates or token mixes',()=>{
  const wrong=structuredClone(meta);Object.values(wrong.modelScoresV43)[0].version='4.2';
  assert.throws(()=>validateMeta(wrong));
  assert.throws(()=>validatePayload({...data,generatedAt:'2026-02-31'}));
  assert.throws(()=>validatePayload({...data,mix:{cache:1,input:1,output:1}}));
});

test('pricing refresh rejects stale dates and unreviewed benchmark transitions',async()=>{
  const {validateRefresh}=await import('../model.js');
  assert.equal(typeof validateRefresh,'function');
  assert.throws(()=>validateRefresh({...data,generatedAt:'2026-09-01'},data),/older/);
  const changed=structuredClone(data);changed.boards.aa_coding_agent_index.name='Coding Agent Index v9.0';
  assert.throws(()=>validateRefresh(changed,data),/version/);
  assert.equal(validateRefresh(structuredClone(data),data).points.length,data.points.length);
});


test('Coding v1.5 stays separate from v1.4 in selection and CSV',()=>{
  const astra=all.find(p=>p.id==='chatgpt_pro_20x::gpt-6-astra');
  assert.ok(scoreOf(astra,{benchmark:'aa-coding-1.5'})>0);
  assert.equal(scoreOf(astra,{benchmark:'aa-coding-1.4'}),null);
  const composer=all.find(p=>p.model==='composer-2.5');
  assert.ok(scoreOf(composer,{benchmark:'aa-coding-1.4'})>0);
  assert.equal(scoreOf(composer,{benchmark:'aa-coding-1.5'}),null);
  assert.match(benchmarkInfo(meta,'aa-coding-1.5').date,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(stateFromURL('?benchmark=coding').benchmark,'aa-coding-1.4');
  const csv=csvFor([astra],{...defaults,benchmark:'aa-coding-1.5'},meta);
  assert.ok(csv.includes(String(scoreOf(astra,{benchmark:'aa-coding-1.5'})))&&csv.includes('AA Coding Agent v1.5')&&csv.includes('Codex'));
  const sonnet=all.find(p=>p.id==='anthropic_sonnet55_api::claude-sonnet-5.5');
  assert.ok(scoreOf(sonnet,{benchmark:'aa-coding-1.5'})>0);
  const haiku=all.find(p=>p.id==='anthropic_haiku55_api::claude-haiku-5.5');
  assert.equal(scoreOf(haiku,{benchmark:'aa-coding-1.5'}),null);
  const bad=structuredClone(meta);Object.values(bad.codingScoresV15)[0].version='1.4';
  assert.throws(()=>validateMeta(bad));
});
test('StepFun allowances stay monthly pools',()=>{
  const stepfun=all.filter(p=>p.id.startsWith('stepfun_'));
  assert.ok(stepfun.length>0);
  assert.ok(stepfun.every(p=>p.allowancePeriod==='monthly pool'));
});

test('MiMo daytime and Beijing night estimates stay distinct and retain a shared monthly pool',()=>{
  const daytime=all.find(p=>p.id==='mimo_token_lite_day::mimo-v2.6-pro');
  const night=all.find(p=>p.id==='mimo_token_lite_night::mimo-v2.6-pro');
  assert.equal(daytime.allowancePeriod,'monthly pool');assert.equal(night.allowancePeriod,'monthly pool');
  assert.match(daytime.plan,/daytime/);assert.match(night.plan,/00:00–08:00 Beijing/);
  assert.ok(night.allowance>daytime.allowance);
  assert.ok(conditionsFor(night,atSnapshot()).some(c=>c.id==='night'));
  assert.ok(selectRows(all,defaults,atSnapshot()).rows.every(p=>!p.id.includes('_night::')));
  assert.ok(selectRows(all,{...defaults,special:true},atSnapshot()).rows.some(p=>p.id===night.id));
});

test('normalization runs per dataset without mutating the payload or drifting between calls',async()=>{
  const payload=structuredClone(data);
  const snapshot=JSON.stringify(payload);
  const first=normalize(payload,meta);
  assert.equal(JSON.stringify(payload),snapshot,'normalize must not mutate the source payload');
  const second=normalize(payload,meta);
  assert.deepEqual(
    first.map(p=>({id:p.id,plan:planKey(p),cost:costOf(p,defaults),score:scoreOf(p,defaults)})),
    second.map(p=>({id:p.id,plan:planKey(p),cost:costOf(p,defaults),score:scoreOf(p,defaults)})),
  );
});

test('provider lists round-trip through repeated parameters and v=1 is written',()=>{
  const q=queryFor({...defaults,provider:'OpenAI,StepFun'});
  assert.equal(new URLSearchParams(q).get('v'),'1');
  assert.deepEqual(new URLSearchParams(q).getAll('provider'),['OpenAI','StepFun']);
  assert.equal(stateFromURL(q).provider,'OpenAI,StepFun');
  assert.equal(stateFromURL('?provider=OpenAI').provider,'OpenAI');
  assert.equal(stateFromURL('?provider=OpenAI,StepFun').provider,'OpenAI,StepFun');
  assert.equal(stateFromURL('?provider=all').provider,'all');
  assert.equal(stateFromURL('?v=0&q=Step').q,'Step');
  const unsupported=stateFromURL('?v=9&q=Step&priceMax=50');
  assert.equal(unsupported.unsupportedVersion,'9');
  assert.equal(unsupported.q,'');assert.equal(unsupported.priceMax,'');
});

test('provider unions filter with OR semantics and stay deduplicated',()=>{
  const a=selectRows(all,{...defaults,provider:'OpenAI'},atSnapshot()).rows.length;
  const b=selectRows(all,{...defaults,provider:'StepFun'},atSnapshot()).rows.length;
  const both=selectRows(all,{...defaults,provider:'OpenAI,StepFun'},atSnapshot()).rows.length;
  assert.equal(both,a+b);
  assert.equal(stateFromURL('?provider=OpenAI&provider=OpenAI').provider,'OpenAI');
});

test('language state round-trips the URL, normalizes aliases and rejects unknown locales',()=>{
  assert.equal(defaults.lang,'en');
  const q=queryFor({...defaults,lang:'zh-CN'});
  assert.equal(new URLSearchParams(q).get('lang'),'zh-CN');
  assert.equal(new URLSearchParams(queryFor({...defaults,lang:'en'})).has('lang'),false);
  assert.equal(stateFromURL(q).lang,'zh-CN');
  assert.equal(stateFromURL('?lang=zh').lang,'zh-CN');
  assert.equal(stateFromURL('?lang=zh-cn').lang,'zh-CN');
  assert.equal(stateFromURL('?lang=fr').lang,'en');
  assert.equal(stateFromURL('?lang=').lang,'en');
  assert.deepEqual(stateFromURL(queryFor({...defaults,lang:'zh-CN'})),{...defaults,lang:'zh-CN'});
});

test('currency labels never leak null, NaN or Infinity',()=>{
  for(const bad of [null,undefined,NaN,Infinity,-Infinity,''])assert.equal(precise(bad),'—');
  for(const bad of [null,undefined,'',NaN,Infinity,-Infinity])assert.equal(usdLabel(bad),'—');
  for(const bad of [null,undefined,'',NaN,Infinity,-Infinity])assert.equal(money(bad),'—');
  assert.equal(precise(0.0006),'$0.00060');
  assert.equal(precise(0),'$0.00000');
  assert.equal(usdLabel(39),'39');
  assert.equal(money(39),'$39');
  assert.equal(money(0),'$0');
  assert.equal(money(39.5),'$39.50');
  assert.equal(money(1234.5),'$1,234.50');
  assert.equal(money(39,'0'),'$39');
  assert.ok(!/NaN|Infinity/.test(csvFor(all.slice(0,3),defaults,meta)));
  // Display numbers follow the locale (ADR-0007); exports stay canonical.
  try{
    setLang('pt-BR');
    assert.equal(money(1234.5),'$1.234,50');
    assert.equal(precise(0.0006),'$0,00060');
    assert.equal(usdLabel(39.5),'39,5');
  } finally { setLang('en'); }
  assert.equal(money(1234.5),'$1,234.50','en-US must stay byte-identical');
  assert.equal(csvFor(all.slice(0,3),defaults,meta).includes('1.234,50'),false,'CSV never uses the display formatter');
});

test('date policy keeps calendar dates verbatim and reads UTC days from instants',()=>{
  // A publisher calendar date is never passed through a local-time getter.
  assert.equal(dateOnly('2026-10-08'),'2026-10-08');
  assert.equal(dateOnly('2026-10-08T23:30:00Z'),'2026-10-08');
  assert.equal(dateOnly('2026-11-01T00:30:00-04:00'),'2026-11-01');
  assert.equal(dateOnly(''),'');
  assert.equal(dateOnly(null),'');
  assert.equal(dateOnly('not-a-date'),'');
  // <time> keeps the exact instant machine-readable and escapes both sides.
  assert.equal(timeHTML('2026-10-08T12:34:56Z'),'<time datetime="2026-10-08T12:34:56Z" title="2026-10-08T12:34:56Z">2026-10-08</time>');
  assert.equal(timeHTML('2026-10-08T12:34:56Z','8 Oct 2026'),'<time datetime="2026-10-08T12:34:56Z" title="2026-10-08T12:34:56Z">8 Oct 2026</time>');
  assert.equal(timeHTML('','Not recorded'),'Not recorded');
  assert.equal(timeHTML(null,''),'');
  assert.equal(timeHTML('2026-10-08"><script>',null),'<time datetime="2026-10-08&quot;&gt;&lt;script&gt;" title="2026-10-08&quot;&gt;&lt;script&gt;">2026-10-08</time>');
});

test('adopted offer-term evidence cites the canonical upstream owner',()=>{
  for(const [id,term] of Object.entries(meta.offerTerms)){
    assert.match(term.source,/^https:\/\/github\.com\/Fei2411\/real-api-pricing\/blob\/[a-f0-9]{40}\/data\/adopted\.csv$/,id);
    assert.ok(!term.source.includes('FeiZhuLulu'),`${id} still cites the retired FeiZhuLulu redirect`);
  }
  assert.equal(JSON.stringify(meta).includes('FeiZhuLulu'),false,'metadata must cite the canonical owner everywhere');
});

test('shared filter normalizer migrates retired enums, clamps ranges and caps q',()=>{
  const long='x'.repeat(500);
  const out=normalizeFilterValues({labels:'nearby',benchmark:'current',q:long,chartColors:'neon',sort:'sideways',provider:'OpenAI, OpenAI, StepFun',usage:500,evil:'drop'});
  assert.deepEqual(out,{q:'x'.repeat(200),benchmark:'aa-intelligence-4.2',provider:'OpenAI,StepFun',usage:100,chartColors:'value',sort:'value',labels:'off'});
  assert.deepEqual(normalizeFilterValues({labels:'all'}),{labels:'off'});
  assert.deepEqual(normalizeFilterValues({labels:'floating',benchmark:'v43',feeBand:'30-100',scenario:'peak',configuration:'all',dir:'desc',confidence:'high',bars:'allowance',lang:'de'}),{
    labels:'floating',benchmark:'aa-intelligence-4.3',feeBand:'30-100',scenario:'peak',configuration:'all',dir:'desc',confidence:'high',bars:'allowance',lang:'de',
  });
  assert.deepEqual(normalizeFilterValues({q:null,labels:undefined,usage:null}),{});
  assert.deepEqual(normalizeFilterValues(null),{});
  assert.equal(stateFromURL('?q='+encodeURIComponent(long)).q.length,200,'URL search is capped too');
});

test('gemini workload, OpenDesign Go and Alibaba Bailian channels normalize cleanly',()=>{
  const geminiRows=all.filter(p=>p.workload==='gemini');
  assert.equal(geminiRows.length,10);
  for(const p of geminiRows){
    assert.match(workloadBasis(p),/90% cache reads, 9\.5% fresh input, 0\.5% output/);
    assert.match(csvFor([p],defaults,meta),/90% cache reads/);
  }
  assert.doesNotThrow(()=>validatePayload({...data,points:[{...data.points[0],id:'gemini-probe',workload:'gemini'}]}));
  const openDesign=all.filter(p=>p.id.startsWith('opendesign_'));
  assert.equal(openDesign.length,11);
  assert.ok(openDesign.every(p=>p.vendor==='OpenDesign'&&p.allowancePeriod==='monthly pool'));
  const alibabaToken=all.filter(p=>p.id.startsWith('aliyun_token_'));
  assert.equal(alibabaToken.length,20);
  assert.ok(alibabaToken.every(p=>p.vendor==='Alibaba'&&p.allowancePeriod==='monthly pool'&&conditionsFor(p,atSnapshot()).some(c=>c.id==='china')));
  const alibabaCoding=all.filter(p=>p.id.startsWith('aliyun_coding_'));
  assert.equal(alibabaCoding.length,2);
  assert.ok(alibabaCoding.every(p=>p.vendor==='Alibaba'&&p.allowancePeriod==='four weeks'));
  // inclusionAI vendor fallback maps to InclusionAI when score maps lack a record.
  const synthMeta=structuredClone(meta);
  delete synthMeta.modelScoresV502['ling-3.1-flash'];
  delete synthMeta.modelScoresV501['ling-3.1-flash'];
  delete synthMeta.modelScoresV432['ling-3.1-flash'];
  delete synthMeta.modelScoresV43['ling-3.1-flash'];
  delete synthMeta.modelScores['ling-3.1-flash'];
  delete synthMeta.modelScoresV5['ling-3.1-flash'];
  const [synthRow]=normalize({...data,points:[{...data.points[0],id:'custom::ling-3.1-flash',model:'ling-3.1-flash',vendor:'inclusionAI'}]},synthMeta);
  assert.equal(synthRow.company,'InclusionAI');
});

test('validateMeta enforces v5.0.2, Coding v2.1 and Vals.ai score provenance and bounds',()=>{
  const mutate=fn=>{const copy=structuredClone(meta);fn(copy);return copy;};
  // v5.0.2 validation
  assert.throws(()=>validateMeta(mutate(m=>{Object.values(m.modelScoresV502)[0].version='5.0.1';})),/v5\.0\.2/);
  assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.modelScoresV502).find(x=>x.score!=null);r.score=null;r.match='variant';})),/v5\.0\.2/);
  assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.modelScoresV502).find(x=>x.score!=null);r.score=101;})),/v5\.0\.2/);
  assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.modelScoresV502).find(x=>x.score!=null);r.source='https://example.com/bad';})),/v5\.0\.2/);
  // Coding v2.1 validation
  assert.throws(()=>validateMeta(mutate(m=>{Object.values(m.codingScoresV21)[0].version='1.5';})),/coding/);
  assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.codingScoresV21).find(x=>x.score!=null);r.score=-1;})),/coding/);
  assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.codingScoresV21).find(x=>x.score!=null);r.source='https://artificialanalysis.ai/models/x';})),/coding/);
  // Vals.ai validation across all three boards
  for(const [mapKey,wrongVersion] of [['valsIndexV22','2.1'],['valsVibeCodeV111','1.1.0'],['valsTerminalBench4','3.0']]){
    assert.throws(()=>validateMeta(mutate(m=>{Object.values(m.valsScores[mapKey])[0].version=wrongVersion;})),/Vals\.ai/);
    assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.valsScores[mapKey]).find(x=>x.score!=null);r.score=null;r.match='exact';})),/Vals\.ai/);
    assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.valsScores[mapKey]).find(x=>x.score!=null);r.score=100.1;})),/Vals\.ai/);
    assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.valsScores[mapKey]).find(x=>x.score!=null);r.score=-0.1;})),/Vals\.ai/);
    assert.throws(()=>validateMeta(mutate(m=>{const r=Object.values(m.valsScores[mapKey]).find(x=>x.score!=null);r.source='https://artificialanalysis.ai/models/x';})),/Vals\.ai/);
  }
});

test('Coding v2.1 and Vals.ai benchmarks expose scores, ranges and provenance without mixing scales',()=>{
  const astra=all.find(p=>p.id==='chatgpt_pro_20x::gpt-6-astra');
  const fable52=all.find(p=>p.model==='claude-fable-5.2');
  assert.equal(scoreOf(astra,{benchmark:'aa-coding-2.1'}),53.0999);
  assert.equal(scoreOf(astra,{benchmark:'aa-coding-1.5'}),61.645);
  assert.match(csvFor([astra],{...defaults,benchmark:'aa-coding-2.1'},meta),/AA Coding Agent v2\.1/);
  // Vals.ai scoreRangeOf returns [low, high] when stderr bounds exist, null otherwise,
  // while non-board AA intelligence keeps scoreRangeOf null.
  const valsRange=scoreRangeOf(fable52,{benchmark:'vals-index-2.2'});
  assert.ok(Array.isArray(valsRange)&&valsRange.length===2&&valsRange[0]<valsRange[1]);
  assert.equal(scoreRangeOf(fable52,{benchmark:'aa-intelligence-5.0.2'}),null);
  assert.equal(scoreRangeOf(all.find(p=>p.model==='step-5'),{benchmark:'vals-terminal-bench-4'}),null);
  assert.equal(confidenceOf(fable52,{benchmark:'vals-index-2.2'}),fable52.confidence);
  // Vals.ai Terminal-Bench 4.0 stays distinct from upstream Terminal-Bench 4.0 and 4.1 (AA).
  const sol=all.find(p=>p.model==='gpt-6-sol');
  assert.equal(scoreOf(sol,{benchmark:'vals-terminal-bench-4'}),44.44);
  assert.notEqual(scoreOf(sol,{benchmark:'vals-terminal-bench-4'}),scoreOf(sol,{benchmark:'board-terminal-bench-4'}));
  const valsCsv=csvFor([fable52],{...defaults,benchmark:'vals-index-2.2'},meta);
  assert.ok(valsCsv.includes('Vals Index v2.2'));
  assert.ok(valsCsv.includes('https://www.vals.ai/benchmarks/vals_index'));
  assert.ok(valsCsv.includes(valsRange.join('-')));
  // Vals.ai variant strings include harness and effort without duplicating parenthetical efforts.
  const neon=all.find(p=>p.model==='gemini-4-neon');
  const qwen0902=all.find(p=>p.model==='qwen3.8-max-0902');
  const step5=all.find(p=>p.model==='step-5');
  assert.equal(variantOf(fable52,{benchmark:'vals-index-2.2'}),'Claude Fable 5.2 (high)');
  assert.equal(variantOf(fable52,{benchmark:'vals-vibe-code-1.1.1'}),'OpenHands - Claude Fable 5.2 (high)');
  assert.equal(variantOf(fable52,{benchmark:'vals-terminal-bench-4'}),'Mini-SWE-agent - Claude Fable 5.2 (high)');
  assert.equal(variantOf(neon,{benchmark:'vals-vibe-code-1.1.1'}),'OpenHands - Gemini 4 Neon (xhigh)');
  assert.equal(variantOf(qwen0902,{benchmark:'vals-terminal-bench-4'}),'Mini-SWE-agent - Qwen 3.8 Max 0902');
  assert.equal(variantOf(step5,{benchmark:'vals-index-2.2'}),null);
  const dupMeta=structuredClone(meta);
  dupMeta.valsScores.valsVibeCodeV111[fable52.model]={...dupMeta.valsScores.valsVibeCodeV111[fable52.model],name:'Claude Fable 5.2 (high)',effort:'high'};
  const [dupRow]=normalize({...data,points:[data.points.find(p=>p.model===fable52.model)]},dupMeta);
  assert.equal(variantOf(dupRow,{benchmark:'vals-vibe-code-1.1.1'}),'OpenHands - Claude Fable 5.2 (high)');
});
