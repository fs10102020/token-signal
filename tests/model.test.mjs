import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalize,defaults,costOf,selectRows,scoreOf,scoreRangeOf,confidenceOf,isFrontier,rangeError,stateFromURL,queryFor,csvFor,parseBooleanParam,validatePayload,validateMeta,pricingAuditFor,conditionsFor,rowFlags,workloadBasis,scenarioOf,benchmarkLabel,stableColor,normalizeBenchmark,isFutureActive,isIntroductory,benchmarkInfo,planKey,precise,usdLabel,money,normalizeFilterValues} from '../model.js';
import {setLang} from '../i18n.js';
const data=JSON.parse(fs.readFileSync(new URL('../data/points.json',import.meta.url)));
const meta=JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url)));
const all=normalize(data,meta);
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
});
test('latest upstream additions and removals retain source economics and seller identity',()=>{
  assert.equal(meta.commit,'5262576201a2d5b02c3cec79845ed85aecf97401');
  assert.equal(all.filter(p=>p.billing==='metered').length,21);
  assert.equal(all.find(p=>p.id==='chatgpt_plus::gpt-6-astra').allowance,159e6);
  const devin=all.find(p=>p.id==='devin_max::gpt-6-astra');
  assert.equal(devin.allowance,1.115e9);assert.equal(devin.confidence,'medium');assert.equal(devin.vendor,'Devin');assert.equal(devin.company,'OpenAI');
  for(const [id,allowance] of [['chatgpt_plus::gpt-6-sol',1.1e9],['chatgpt_plus::gpt-6-luna',9.203e9],['devin_max::claude-opus-5.5',6.69e9],['chatgpt_plus::gpt-6.1-sol',870e6]]){
    const p=all.find(p=>p.id===id);assert.ok(Math.abs(p.allowance-allowance)<1);assert.equal(p.offer.classification,'standard');
  }
  assert.equal(all.find(p=>p.id==='kimi_allegretto_cn::kimi-k3').price_usd,39);
  assert.equal(all.filter(p=>p.id.startsWith('stepfun_')).length,12);
  assert.equal(all.find(p=>p.id==='opencode_go::deepseek-v4-flash').allowance,3.1056e9);
  for(const model of ['glm-5.1','minimax-m2.5','qwen3.7-max','qwen3.6-plus','omen-alpha'])assert.ok(!all.some(p=>p.id==='opencode_go::'+model));
  assert.equal(all.find(p=>p.id==='opencode_go::deepseek-v4.1-flash').v43Score,39);
  // 2026-10-08 adoption: ten reviewed Claude 5.5 rows (all standard terms).
  for(const id of ['claude_team::claude-opus-5.5','cursor_ultra::claude-opus-5.5','claude_pro::claude-sonnet-5.5','claude_pro::claude-haiku-5.5','claude_max_20x::claude-sonnet-5.5','claude_max_20x::claude-haiku-5.5','claude_max_5x::claude-sonnet-5.5','claude_max_5x::claude-haiku-5.5','anthropic_sonnet55_api::claude-sonnet-5.5','anthropic_haiku55_api::claude-haiku-5.5']){
    const p=all.find(q=>q.id===id);assert.ok(p,id);assert.equal(p.offer.classification,'standard');
  }
  assert.equal(all.find(p=>p.id==='claude_team::claude-opus-5.5').allowance,12.605e9);
  assert.equal(all.find(p=>p.id==='claude_max_5x::claude-opus-5.5').allowance,18.334e9);
  assert.equal(all.find(p=>p.id==='claude_max_5x::claude-opus-5.5').confidence,'medium');
});
test('unmetered promotion is explicit, expires, and never fabricates a finite allowance',()=>{
  const p=all.find(p=>p.id==='devin_pro::swe-2');
  assert.equal(p.allowance,null);assert.equal(p.price_usd,20);assert.equal(costOf(p,defaults),0);
  assert.ok(conditionsFor(p).some(c=>c.id==='unmetered'));
  assert.ok(csvFor([p],defaults,meta).includes('Unmetered'));
  assert.ok(!/NaN|Infinity/.test(csvFor([p],defaults,meta)));
  const ranked=selectRows(all,defaults,new Date('2026-10-31'));
  assert.ok(ranked.rows.some(q=>q.id===p.id));
  assert.equal(ranked.rows.at(-1).id,p.id);
  assert.equal(ranked.grades.get(p.id),'unmetered');
  assert.ok(!ranked.frontier.some(q=>q.id===p.id));
  assert.ok(!selectRows(all,defaults,new Date('2026-11-01')).rows.some(q=>q.id===p.id));
  const raw=data.points.find(q=>q.id===p.id);
  for(const bad of [{...raw,unmetered:false},{...raw,promo_until:null},{...raw,monthly_yi:100},{...raw,price_usd:0}])assert.throws(()=>validatePayload({...data,points:[bad]}));
});
test('full snapshot and exact benchmark mappings are retained without version mixing',()=>{
  assert.equal(all.length,328);assert.equal(all.filter(p=>p.billing==='subscription').length,307);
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
  assert.ok(Math.abs(costOf(sub,defaults)-200/(141163000000/1e6))<1e-12);
  assert.ok(Math.abs(costOf(sub,{...defaults,usage:10})/costOf(sub,defaults)-10)<1e-10);
  assert.equal(costOf(api,{...defaults,usage:10}),costOf(api,defaults));
});
test('Pareto frontier excludes dominated options, retains ties, excludes unscored',()=>{
  const base=all.find(p=>p.billing==='subscription');
  const mk=(id,price,score)=>({...base,id,price_usd:price,allowance:1e9,v432Score:score,v43Score:score,currentScore:score});
  const ps=[mk('a',10,50),mk('b',20,50),mk('c',10,50),{...mk('d',5,null),v432Score:null,v43Score:null,currentScore:null}];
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
  const invalid=stateFromURL('?usage=-50&benchmark=bogus&sort=wrong');assert.equal(invalid.usage,1);assert.equal(invalid.benchmark,'aa-intelligence-4.3.2');assert.equal(invalid.sort,'value');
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
  const p={...all[0],display:'=HYPERLINK("evil")'};const csv=csvFor([p],defaults,meta);
  assert.ok(csv.includes('AA Intelligence v4.3.2'));assert.ok(csv.includes(meta.commit));assert.ok(csv.includes("'=HYPERLINK"));assert.ok(csv.includes('47'));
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
test('catalogue refresh retains archived maps and separates intelligence from coding',()=>{
  const models=[...new Map(all.map(p=>[p.model,p])).values()];
  assert.equal(Object.keys(meta.modelScores).length,47);
  assert.equal(Object.keys(meta.modelScoresV43).length,52);
  assert.equal(models.filter(p=>p.currentScore!=null).length,47);
  assert.equal(models.filter(p=>p.v43Score!=null).length,52);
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
test('AA v4.3.2 exact mappings coexist with archived v4.3 without score fallback',()=>{
  const models=[...new Map(all.map(p=>[p.model,p])).values()];
  const catalogue=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue.json',import.meta.url)));
  const bySlug=new Map(catalogue.models.map(record=>[record.slug,record]));
  assert.equal(catalogue.version,'4.3.2');assert.equal(catalogue.models.length,697);
  assert.equal(meta.aaCatalogueV432Count,697);
  assert.equal(Object.keys(meta.modelScoresV432).length,65);
  assert.equal(models.filter(p=>p.v432Score!=null).length,65);
  for(const match of Object.values(meta.modelScoresV432)){
    const record=bySlug.get(match.slug);assert.ok(record,match.slug);
    assert.equal(match.score,record.score);assert.equal(match.rawScore,record.rawScore);
    assert.ok(fs.existsSync(new URL('../assets/'+match.logo,import.meta.url)),match.logo);
  }
  for(const [model,score] of [['gpt-6-sol',48],['gpt-6-luna',38],['claude-opus-5.5',58],['mimo-v2.6-pro',46],['mimo-v2.6-flash',38],['gpt-6.1-sol',52],['claude-sonnet-5.5',56],['claude-haiku-5.5',43],['gemini-3.6-flash',34],['kimi-k2.5',23],['glm-5',28],['qwen3.6-max-preview',28],['mistral-medium-3.5',14]]){
    const p=models.find(row=>row.model===model);assert.equal(scoreOf(p,defaults),score);
    assert.equal(scoreOf(p,{benchmark:'aa-intelligence-4.3'}),null);
    assert.ok(p.v432Source.startsWith('https://artificialanalysis.ai/models/'));
  }
  assert.equal(scoreOf(models.find(p=>p.model==='mimo-v2.6-pro-ultraspeed'),defaults),null);
  assert.equal(scoreOf(models.find(p=>p.model==='qwen3.8-flash'),defaults),null);
  const bad=structuredClone(meta);bad.modelScoresV432['gpt-6-sol'].version='4.3';assert.throws(()=>validateMeta(bad));
});
test('provider filter refers to subscription seller rather than model creator',()=>{
  const rows=selectRows(all,{...defaults,provider:'OpenCode'}).rows;
  assert.ok(rows.length>20);assert.ok(rows.every(p=>p.id.startsWith('opencode_')));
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

test('latest adoption retains normalized Luna, corrected Kimi pools and all four K2.7 tiers',()=>{
  assert.equal(meta.pricingDate,'2026-10-08');
  const luna=all.find(p=>p.id==='chatgpt_plus::gpt-5.6-luna');
  assert.equal(luna.allowance,7.058e9);assert.equal(luna.confidence,'high');
  assert.equal(all.find(p=>p.id==='chatgpt_pro_20x::gpt-5.6-luna').allowance,141.163e9);
  assert.equal(all.find(p=>p.id==='kimi_allegretto_cn::kimi-k3').allowance,1.451e9);
  const kimi=all.filter(p=>p.id.startsWith('kimi_')&&p.model==='kimi-k2.7-code');
  assert.equal(kimi.length,4);assert.ok(kimi.every(p=>p.offer.classification==='standard'));
  assert.ok(kimi.every(p=>p.archivedScore===null),'new rows must not acquire a fabricated archived intelligence score');
  for(const field of ['offerTerms','archivedScores','codingScoresV15'])assert.deepEqual(Object.keys(meta[field]).sort(),all.map(p=>p.id).sort());
});

test('removed Omen retains branding metadata without reappearing in current offers',()=>{
  assert.ok(!all.some(p=>p.model==='omen-alpha'));
  const omen=normalize({...data,points:[{...data.points[0],id:'opencode_go::omen-alpha',model:'omen-alpha',vendor:'other'}]},meta)[0];
  assert.equal(omen.vendor,'OpenCode');assert.equal(omen.logo,'anomaly.png');assert.equal(omen.logoLabel,'Anomaly Co');
  assert.equal(omen.v43Score,null);
  assert.ok(fs.existsSync(new URL('../assets/'+omen.logo,import.meta.url)));
});

test('Factory allowances retain seller identity, shared anchors and unmeasured limitations',()=>{
  const factory=selectRows(all,{...defaults,provider:'Factory'}).rows;
  assert.equal(factory.length,28);assert.ok(factory.every(p=>p.id.startsWith('droid_')));
  const opus=factory.find(p=>p.id==='droid_max::claude-opus-5.5');
  const luna=factory.find(p=>p.id==='droid_max::gpt-6-luna');
  assert.equal(opus.company,'Anthropic');assert.equal(luna.company,'OpenAI');
  assert.equal(opus.allowance,2.526e9);assert.equal(luna.allowance,101.04e9);
  assert.match(luna.offer.notes.join(' '),/not a direct measurement/);
  assert.match(luna.offer.notes.join(' '),/Anthropic workload/);
  assert.match(luna.offer.notes.join(' '),/cannot be added/);
  assert.equal(luna.data_date_kind,'derived');assert.equal(luna.workload,'anthropic');
  assert.equal(factory.find(p=>p.id==='droid_pro::claude-opus-5.5').confidence,'low');
  const csv=csvFor([luna],defaults,meta);
  assert.ok(csv.includes('"Factory"')&&csv.includes('"OpenAI"'));
  assert.ok(!selectRows(all,{...defaults,provider:'OpenAI'}).rows.some(p=>p.id.startsWith('droid_')));
});

test('MiniMax annual fees disclose prepayment and never fabricate introductory or normalized data',()=>{
  const annual=all.filter(p=>p.offer.billingCycle==='annual');assert.equal(annual.length,3);
  for(const p of annual){
    assert.ok(conditionsFor(p).some(c=>c.id==='annual'));
    assert.ok(conditionsFor(p).some(c=>c.id==='china'));
    assert.equal(p.confidence,'low');assert.equal(isIntroductory(p.offer),false);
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
  assert.equal(validateMeta(structuredClone(meta)).pricingAudit.checkedAt,'2026-09-24');
  assert.throws(()=>validateMeta({...structuredClone(meta),pricingAudit:undefined}),/pricing audit/);
  for(const checkedAt of ['','yesterday','2026-9-4',20260924])assert.throws(()=>validateMeta(alter(a=>{a.checkedAt=checkedAt;})),/review date/,`checkedAt ${checkedAt}`);
  for(const source of ['http://docs.z.ai/devpack/overview','javascript:alert(1)','https://docs.z.ai/a b','','docs.z.ai',42])assert.throws(()=>validateMeta(alter(a=>{a.source=source;})),/source URL/,`source ${source}`);
  assert.throws(()=>validateMeta(alter(a=>{a.globalSource='https://x" onmouseover="alert(1)';})),/source URL/);
  for(const glm of ['','   ',42,null])assert.throws(()=>validateMeta(alter(a=>{a.glm=glm;})),/eligibility note/,`glm ${glm}`);
  assert.throws(()=>validateMeta(alter(a=>{a.historyStatus=7;})),/history status/);
  assert.throws(()=>validateMeta(alter(a=>{a.historyCommits=['nope'];})),/history commits/);
  // The refresh path (app.js) spreads the committed audit block and must keep passing.
  validateMeta({...structuredClone(meta),commit:'a'.repeat(40),pricingDate:'2026-10-12',retrievedAt:new Date().toISOString()});
});

test('pricingAuditFor degrades a missing or hostile audit block without throwing',()=>{
  const shipped=pricingAuditFor(meta);
  assert.equal(shipped.checkedAt,'2026-09-24');
  assert.equal(shipped.source,'https://docs.z.ai/devpack/notice/usage-revision');
  assert.equal(shipped.globalSource,'https://docs.z.ai/devpack/overview');
  assert.ok(shipped.glm.startsWith('Legacy GLM plans'));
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
  const merged=all.filter(p=>p.plan_en);assert.equal(merged.length,38);
  for(const p of merged){
    assert.ok(conditionsFor(p).some(c=>c.id==='china'&&c.label==='International fee; China allowance estimate'));
    assert.ok(csvFor([p],defaults,meta).includes('International fee; China allowance estimate'));
  }
  const kimi=all.find(p=>p.id==='kimi_allegretto_cn::kimi-k3');
  assert.equal(kimi.plan,'Kimi Allegretto');assert.equal(kimi.price_usd,39);assert.equal(kimi.allowance,1.451e9);
  const night=all.find(p=>p.id==='mimo_token_lite_night::mimo-v2.6-pro');
  assert.match(night.plan,/night 00:00–08:00 Beijing/);
  assert.ok(conditionsFor(night).some(c=>c.id==='night'));
});

test('coding references retain their own date, tested harness, effort and source',()=>{
  const p=all.find(p=>p.id==='chatgpt_plus::gpt-5.6-luna');
  assert.equal(benchmarkInfo(meta,'aa-coding-1.4').date,'2026-09-09');
  assert.equal(p.codingVariant,'Codex - GPT-5.6 Luna (max)');
  assert.equal(p.codingScore,57.1661);assert.match(p.codingNote,/harness.*unverified/i);
  assert.match(p.codingSource,/artificialanalysis.ai\/agents\/coding-agents/);
});
test('CSV preserves inferred match provenance and actual tested configuration',()=>{
  const p=all.find(p=>p.model==='muse-spark-1.3-contributor');const csv=csvFor([p],defaults,meta);
  assert.ok(csv.includes('Muse Spark 1.3 (Max)'));assert.ok(csv.includes('alias'));assert.ok(csv.includes(p.v432Source));
  const archived=csvFor([p],{...defaults,benchmark:'aa-intelligence-4.3'},meta);
  assert.ok(archived.includes('Muse Spark 1.3 (max)')&&archived.includes(p.v43Source));
});
test('latest snapshot preserves seller providers and translated peak pricing plans',()=>{
  const glm=all.find(p=>p.id==='glm_coding_lite_cn_new_peak::glm-5.3');
  assert.equal(glm.plan,'GLM Coding Lite (new customer ¥118) peak');
  assert.equal(glm.vendor,'GLM');assert.equal(glm.scenario,'peak');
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
  assert.equal(benchmarkLabel(defaults,meta),'AA Intelligence v4.3.2');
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
  assert.equal(stateFromURL('?benchmark=v43').benchmark,'aa-intelligence-4.3');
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
  assert.equal(scoreOf(astra,{benchmark:'aa-coding-1.5'}),61.645);
  assert.equal(scoreOf(astra,{benchmark:'aa-coding-1.4'}),null);
  const composer=all.find(p=>p.model==='composer-2.5');
  assert.ok(scoreOf(composer,{benchmark:'aa-coding-1.4'})>0);
  assert.equal(scoreOf(composer,{benchmark:'aa-coding-1.5'}),null);
  assert.equal(benchmarkInfo(meta,'aa-coding-1.5').date,'2026-10-01');
  assert.equal(stateFromURL('?benchmark=coding').benchmark,'aa-coding-1.4');
  const csv=csvFor([astra],{...defaults,benchmark:'aa-coding-1.5'},meta);
  assert.ok(csv.includes('61.645')&&csv.includes('AA Coding Agent v1.5')&&csv.includes('Codex'));
  // 2026-10-08 adoption: Sonnet 5.5 gains a verified coding reference; Haiku 5.5 stays missing.
  const sonnet=all.find(p=>p.id==='anthropic_sonnet55_api::claude-sonnet-5.5');
  assert.equal(scoreOf(sonnet,{benchmark:'aa-coding-1.5'}),68.3578);
  const haiku=all.find(p=>p.id==='anthropic_haiku55_api::claude-haiku-5.5');
  assert.equal(scoreOf(haiku,{benchmark:'aa-coding-1.5'}),null);
  const bad=structuredClone(meta);Object.values(bad.codingScoresV15)[0].version='1.4';
  assert.throws(()=>validateMeta(bad));
});
test('latest evidence keeps revised allowances, exact Qwen versions and Step monthly pools',()=>{
  for(const [id,allowance] of [['chatgpt_pro_20x::gpt-6-astra',3.812e9],['chatgpt_pro_5x::gpt-6-astra',910e6],['google_ai_pro_us::gemini-3.8-flash',2.581e9],['claude_pro::claude-opus-5',2.589e9]]){
    const p=all.find(p=>p.id===id);assert.ok(Math.abs(p.allowance-allowance)<1);assert.equal(p.offer.classification,'standard');
  }
  assert.equal(meta.modelScoresV43['qwen3.8-max'].slug,'qwen3-8-max-0803');
  assert.equal(meta.modelScoresV43['qwen3.8-max-0902'].slug,'qwen3-8-max');
  assert.equal(meta.modelScoresV43['gpt-6-astra'].score,53);
  assert.equal(meta.modelScoresV43['claude-fable-5.1'].score,53);
  assert.ok(all.filter(p=>p.id.startsWith('stepfun_')).every(p=>p.allowancePeriod==='monthly pool'));
});

test('MiMo daytime and Beijing night estimates stay distinct and retain a shared monthly pool',()=>{
  const daytime=all.find(p=>p.id==='mimo_token_lite_day::mimo-v2.6-pro');
  const night=all.find(p=>p.id==='mimo_token_lite_night::mimo-v2.6-pro');
  assert.equal(daytime.price_usd,6);assert.equal(night.price_usd,6);
  assert.equal(daytime.allowancePeriod,'monthly pool');assert.equal(night.allowancePeriod,'monthly pool');
  assert.match(daytime.plan,/daytime/);assert.match(night.plan,/00:00–08:00 Beijing/);
  assert.ok(night.allowance>daytime.allowance);
  assert.ok(conditionsFor(night).some(c=>c.id==='night'));
  assert.ok(selectRows(all,defaults).rows.every(p=>!p.id.includes('_night::')));
  assert.ok(selectRows(all,{...defaults,special:true}).rows.some(p=>p.id===night.id));
  assert.equal(all.find(p=>p.model==='grok-4.7').v43Score,46);
  assert.equal(all.find(p=>p.model==='claude-opus-5.5').v43Score,null);
});

test('normalization runs per dataset without mutating the payload or drifting between calls',async()=>{
  const payload=JSON.parse(fs.readFileSync(new URL('../data/points.json',import.meta.url),'utf8'));
  const meta=JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url),'utf8'));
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
  const payload=JSON.parse(fs.readFileSync(new URL('../data/points.json',import.meta.url),'utf8'));
  const meta=JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url),'utf8'));
  const all=normalize(payload,meta);
  const a=selectRows(all,{...defaults,provider:'OpenAI'}).rows.length;
  const b=selectRows(all,{...defaults,provider:'StepFun'}).rows.length;
  const both=selectRows(all,{...defaults,provider:'OpenAI,StepFun'}).rows.length;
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
