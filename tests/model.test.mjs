import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalize,defaults,costOf,selectRows,scoreOf,isFrontier,rangeError,stateFromURL,queryFor,csvFor,validatePayload,validateMeta,conditionsFor,rowFlags,scenarioOf,benchmarkLabel,stableColor,normalizeBenchmark,isFutureActive,isIntroductory,benchmarkInfo} from '../model.js';
const data=JSON.parse(fs.readFileSync(new URL('../data/points.json',import.meta.url)));
const meta=JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url)));
const all=normalize(data,meta);
test('full snapshot and exact benchmark mappings are retained without version mixing',()=>{
  assert.equal(all.length,184);assert.equal(all.filter(p=>p.billing==='subscription').length,173);
  const sol=all.find(p=>p.id==='chatgpt_plus::gpt-5.6-sol');
  assert.equal(sol.currentScore,51);assert.equal(sol.v43Score,47);assert.equal(sol.archivedScore,61);
  const opus=all.find(p=>p.id==='claude_pro::claude-opus-4.8');assert.equal(opus.currentScore,48);assert.equal(opus.v43Score,42);assert.equal(opus.archivedScore,57.3);
  assert.ok(all.every(p=>!/[\u4e00-\u9fff]/.test(p.plan)));
  // v4.3 never silently falls back to v4.2
  const unmatchedV43=all.find(p=>p.model==='qwen3.8-flash');
  assert.equal(unmatchedV43.v43Score,null);assert.equal(scoreOf(unmatchedV43,{benchmark:'aa-intelligence-4.3'}),null);
});
test('monthly price and intelligence ranges intersect inclusively and exclude missing scores',()=>{
  const s={...defaults,priceMin:'20',priceMax:'100',scoreMin:'40',scoreMax:'50'};const rows=selectRows(all,s).rows;
  assert.ok(rows.length>0);assert.ok(rows.every(p=>p.price_usd>=20&&p.price_usd<=100&&scoreOf(p,s)>=40&&scoreOf(p,s)<=50));
  assert.ok(rows.some(p=>p.id==='chatgpt_plus::gpt-5.6-sol'));
  assert.equal(selectRows(all,{...s,priceMin:'101'}).rows.length,0);assert.match(rangeError({...s,priceMin:'101'}),/minimum/);
});
test('usage recalculation raises subscription cost without modifying metered rates',()=>{
  const sub=all.find(p=>p.id==='chatgpt_pro_20x::gpt-5.6-luna'),api=all.find(p=>p.billing==='metered');
  assert.ok(Math.abs(costOf(sub,defaults)-200/(240240000000/1e6))<1e-12);
  assert.ok(Math.abs(costOf(sub,{...defaults,usage:10})/costOf(sub,defaults)-10)<1e-10);
  assert.equal(costOf(api,{...defaults,usage:10}),costOf(api,defaults));
});
test('Pareto frontier excludes dominated options, retains ties, excludes unscored',()=>{
  const base=all.find(p=>p.billing==='subscription');
  const mk=(id,price,score)=>({...base,id,price_usd:price,allowance:1e9,v43Score:score,currentScore:score});
  const ps=[mk('a',10,50),mk('b',20,50),mk('c',10,50),{...mk('d',5,null),v43Score:null,currentScore:null}];
  assert.deepEqual(ps.filter(p=>isFrontier(p,ps,defaults)).map(p=>p.id),['a','c']);
});
test('eligibility, confidence and unique-model filters operate together',()=>{
  const s={...defaults,special:false,confidence:'high',unique:true};const rows=selectRows(all,s).rows;
  assert.ok(rows.length>0);assert.ok(rows.every(p=>!p.special&&p.confidence==='high'));
  assert.equal(new Set(rows.map(p=>p.model)).size,rows.length);
});
test('equal token costs receive the same value grade',()=>{
  const {rows,grades}=selectRows(all,defaults);const p=rows.find(p=>p.id==='chatgpt_plus::gpt-5.6-luna'),q=rows.find(p=>p.id==='chatgpt_pro_5x::gpt-5.6-luna');assert.equal(grades.get(p.id),grades.get(q.id));
});
test('share links round-trip every control and ignore invalid enumerations',()=>{
  const s={...defaults,q:'Kimi & GLM',benchmark:'aa-intelligence-4.1.1',usage:23,priceMin:'10',priceMax:'50',scoreMin:'40',unscored:false,unique:true,sort:'allowance',api:true,scenario:'all',intro:false};assert.deepEqual(stateFromURL(queryFor(s)),s);
  const invalid=stateFromURL('?usage=-50&benchmark=bogus&sort=wrong');assert.equal(invalid.usage,1);assert.equal(invalid.benchmark,'aa-intelligence-4.3');assert.equal(invalid.sort,'value');
  assert.equal(stateFromURL('?benchmark=current').benchmark,'aa-intelligence-4.2');
  assert.equal(normalizeBenchmark('current'),'aa-intelligence-4.2');
});
test('CSV includes provenance and the active score version and guards spreadsheet formulas',()=>{
  const p={...all[0],display:'=HYPERLINK("evil")'};const csv=csvFor([p],defaults,meta);
  assert.ok(csv.includes('AA Intelligence v4.3'));assert.ok(csv.includes(meta.commit));assert.ok(csv.includes("'=HYPERLINK"));assert.ok(csv.includes('47'));
  assert.ok(csv.includes('midpoint')||csv.includes('scenario')||csv.includes('GLM scenario'));
});
test('invalid refresh payload cannot replace a working dataset',()=>{
  assert.throws(()=>validatePayload({generatedAt:'today',points:[{id:'broken'}]}));assert.throws(()=>validatePayload({...data,points:[data.points[0],data.points[0]]}));
  assert.throws(()=>validatePayload({...data,boards:{}}));
  assert.throws(()=>validateMeta({commit:'bad',pricingDate:'x'}));
});
test('catalogue matches 47 families and keeps unavailable intelligence separate from coding',()=>{
  const models=[...new Map(all.map(p=>[p.model,p])).values()];
  assert.equal(models.filter(p=>p.currentScore!=null).length,47);
  assert.equal(models.filter(p=>p.v43Score!=null).length,47);
  for(const p of models.filter(p=>p.currentScore!=null)){assert.equal(p.scoreVersion,'4.2');assert.ok(p.scoreSource.startsWith('https://artificialanalysis.ai/models/'));}
  assert.equal(models.find(p=>p.model==='muse-spark-1.3').currentScore,53);
  assert.equal(models.find(p=>p.model==='muse-spark-1.2').currentScore,47);
  assert.equal(models.find(p=>p.model==='gemini-3.8-flash').currentScore,47);
  assert.equal(models.find(p=>p.model==='nemotron-3-ultra').scoreMatch,'alias');
  assert.equal(models.find(p=>p.model==='muse-spark-1.3-contributor').scoreMatch,'alias');
  assert.equal(models.find(p=>p.model==='mimo-v2.5').currentScore,30);
  assert.equal(models.find(p=>p.model==='mimo-v2.5').currentEstimated,true);
  assert.equal(models.find(p=>p.model==='composer-2.5').currentScore,null);
  assert.ok(models.find(p=>p.model==='composer-2.5').codingScore>0);
  assert.equal(models.find(p=>p.model==='qwen3.8-flash').currentScore,null);
  assert.equal(models.find(p=>p.model==='qwen3.8-flash').v43Score,null);
});
test('provider filter refers to subscription seller rather than model creator',()=>{
  const rows=selectRows(all,{...defaults,provider:'OpenCode'}).rows;
  assert.ok(rows.length>20);assert.ok(rows.every(p=>p.id.startsWith('opencode_')));
  assert.ok(rows.some(p=>p.company==='Meta'));assert.ok(rows.some(p=>p.company==='OpenAI'));
  const asOf=new Date('2026-09-01T00:00:00Z');
  assert.ok(selectRows(all,defaults,asOf).rows.every(p=>!p.existing&&!p.futureByName&&!p.historical));
});
test('new chart controls roundtrip and sanitize invalid URL values',()=>{
  const s={...defaults,chartColors:'company',labels:'all'};assert.deepEqual(stateFromURL(queryFor(s)),s);
  assert.equal(stateFromURL('?chartColors=bad&labels=bad').labels,'off');
});
test('CSV preserves inferred match provenance and actual tested configuration',()=>{
  const p=all.find(p=>p.model==='muse-spark-1.3-contributor');const csv=csvFor([p],defaults,meta);
  assert.ok(csv.includes('Muse Spark 1.3 (max)'));assert.ok(csv.includes('alias'));assert.ok(csv.includes(p.v43Source));
});
test('latest snapshot preserves seller providers and translated peak pricing plans',()=>{
  const glm=all.find(p=>p.id==='glm_coding_lite_cn_new_peak::glm-5.3');
  assert.equal(glm.plan,'GLM Coding Lite (new customer ¥118) peak');
  assert.equal(glm.vendor,'GLM');assert.equal(glm.scenario,'peak');
  const command=all.find(p=>p.id==='command_code_goat::deepseek-v4-flash');
  assert.equal(command.vendor,'Command Code');
  const ollama=all.find(p=>p.id==='ollama_pro::deepseek-v4-flash');
  assert.equal(ollama.vendor,'Ollama');
});
test('GLM scenario filter defaults to midpoint and can show all',()=>{
  assert.equal(defaults.scenario,'midpoint');
  assert.equal(scenarioOf('glm_coding_lite_cn_new_peak::glm-5.3','x'),'peak');
  assert.equal(scenarioOf('glm_coding_lite_cn_new_mid::glm-5.3','x'),'midpoint');
  assert.equal(scenarioOf('glm_coding_lite_cn_new_offpeak::glm-5.3','x'),'offpeak');
  const mid=selectRows(all,{...defaults,scenario:'midpoint'}).rows.filter(p=>p.scenario);
  assert.ok(mid.length>0&&mid.every(p=>p.scenario==='midpoint'));
  const peak=selectRows(all,{...defaults,scenario:'peak'}).rows.filter(p=>p.scenario);
  assert.ok(peak.length>0&&peak.every(p=>p.scenario==='peak'));
  const alm=selectRows(all,{...defaults,scenario:'all'}).rows.filter(p=>p.scenario);
  assert.ok(alm.length>=mid.length+peak.length);
});
test('conditions centralize eligibility and support multiple flags',()=>{
  const contrib=all.find(p=>p.model==='muse-spark-1.3-contributor');
  assert.ok(conditionsFor(contrib).some(c=>c.id==='data-sharing'));
  const glm=all.find(p=>p.id==='glm_coding_lite_cn_new_peak::glm-5.3');
  assert.ok(conditionsFor(glm).some(c=>c.id==='china'));
  assert.ok(rowFlags(glm).includes('Peak assumption')&&rowFlags(glm).includes('China plan'));
  assert.ok(Array.isArray(rowFlags(contrib))&&rowFlags(contrib).includes('Data sharing required'));
});
test('future offers become current after the offer date',()=>{
  const f=all.find(p=>p.futureByName);
  assert.ok(f);
  assert.equal(isFutureActive(f,new Date('2026-09-01T00:00:00Z')),true);
  assert.equal(isFutureActive(f,new Date('2026-09-20T00:00:00Z')),false);
  assert.ok(selectRows(all,{...defaults,special:false},new Date('2026-09-01T00:00:00Z')).rows.every(p=>!isFutureActive(p,new Date('2026-09-01T00:00:00Z'))));
});
test('introductory filter has no speculative matches in this snapshot',()=>{
  const rows=selectRows(all,{...defaults,intro:true,special:true,scenario:'all'}).rows;
  assert.equal(rows.length,0);
});
test('benchmark registry labels versions without mixing scales',()=>{
  assert.equal(benchmarkLabel({benchmark:'aa-intelligence-4.3'},meta),'AA Intelligence v4.3');
  assert.equal(benchmarkLabel({benchmark:'aa-intelligence-4.2'},meta),'AA Intelligence v4.2');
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
  assert.equal(stateFromURL('?benchmark=v43').benchmark,defaults.benchmark);
  assert.equal(stateFromURL('?benchmark=v42').benchmark,'aa-intelligence-4.2');
});
test('date boundaries and multi-value conditions survive CSV',()=>{
  const p=all.find(p=>p.futureByName);
  assert.equal(isFutureActive(p,'2026-09-13T23:59:59Z'),true);
  assert.equal(isFutureActive(p,'2026-09-14T00:00:00Z'),false);
  const contributor=all.find(p=>p.model.includes('contributor'));
  assert.ok(csvFor([contributor],defaults,meta).includes('Data sharing required'));
  assert.deepEqual(rowFlags(contributor),conditionsFor(contributor).map(c=>c.label));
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
