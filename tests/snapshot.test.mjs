// Snapshot pins for the adopted upstream pricing revision.
//
// This is the only unit-test file expected to need value edits when
// data/points.json + data/meta.json are re-adopted. Update these literals with
// the reviewed adoption receipt; model.test.mjs asserts behavior and should
// stay green across routine data refreshes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {defaults,scoreOf,selectRows} from '../model.js';
import {data,meta,all,atSnapshot} from './support/dataset.mjs';

const near=(actual,expected,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1,`${label}: ${actual} != ${expected}`);
const row=id=>{const p=all.find(q=>q.id===id);assert.ok(p,id);return p;};
const models=[...new Map(all.map(p=>[p.model,p])).values()];

test('adopted revision identity and row composition',()=>{
  assert.equal(meta.commit,'e525d84760f85eb3008184eb251a4663321d9f0a');
  assert.equal(meta.pricingDate,'2026-12-02');
  assert.equal(data.points.length,410);
  assert.equal(all.length,410);
  assert.equal(models.length,97);
  assert.equal(all.filter(p=>p.billing==='subscription').length,382);
  assert.equal(all.filter(p=>p.billing==='metered').length,28);
});

test('adopted plan composition pins',()=>{
  assert.equal(all.filter(p=>p.plan_en).length,49);
  assert.equal(all.filter(p=>p.id.startsWith('stepfun_')).length,20);
  assert.equal(all.filter(p=>p.vendor==='Factory').length,28);
  assert.equal(all.filter(p=>p.vendor==='OpenDesign').length,11);
  assert.equal(all.filter(p=>p.vendor==='Alibaba').length,22);
  assert.equal(all.filter(p=>p.workload==='gemini').length,10);
  assert.equal(all.filter(p=>p.offer.billingCycle==='annual').length,3);
  const kimi=all.filter(p=>p.id.startsWith('kimi_')&&p.model==='kimi-k2.7-code');
  assert.equal(kimi.length,8);
  assert.ok(kimi.every(p=>p.offer.classification==='standard'&&p.archivedScore===null));
});

test('adopted removal, fee and classification pins',()=>{
  for(const model of ['glm-5.1','minimax-m2.5','qwen3.7-max','qwen3.6-plus','omen-alpha'])assert.ok(!all.some(p=>p.id==='opencode_go::'+model),model);
  for(const id of ['claude_team::claude-opus-5.5','cursor_ultra::claude-opus-5.5','claude_pro::claude-sonnet-5.5','claude_pro::claude-haiku-5.5','claude_max_20x::claude-sonnet-5.5','claude_max_20x::claude-haiku-5.5','claude_max_5x::claude-sonnet-5.5','claude_max_5x::claude-haiku-5.5','anthropic_sonnet55_api::claude-sonnet-5.5','anthropic_haiku55_api::claude-haiku-5.5','chatgpt_plus::gpt-6-sol','chatgpt_plus::gpt-6-luna','devin_max::claude-opus-5.5','chatgpt_plus::gpt-6.1-sol','chatgpt_pro_20x::gpt-6-astra','chatgpt_pro_10x::gpt-6-astra','google_ai_pro_us::gemini-3.8-flash','claude_pro::claude-opus-5'])assert.equal(row(id).offer.classification,'standard',id);
  assert.equal(row('mimo_token_lite_day::mimo-v2.6-pro').price_usd,6);
  assert.equal(row('mimo_token_lite_night::mimo-v2.6-pro').price_usd,6);
});

test('adopted allowance and confidence pins',()=>{
  const allowances={
    'chatgpt_plus::gpt-6-astra':159e6,
    'devin_max::gpt-6-astra':544e6,
    'chatgpt_plus::gpt-6-sol':1.1e9,
    'chatgpt_plus::gpt-6-luna':9.203e9,
    'devin_max::claude-opus-5.5':1.909e9,
    'chatgpt_plus::gpt-6.1-sol':1.516e9,
    'opencode_go::deepseek-v4.1-flash':10.352e9,
    'claude_team::claude-opus-5.5':12.605e9,
    'claude_max_5x::claude-opus-5.5':18.334e9,
    'chatgpt_plus::gpt-5.6-luna':7.058e9,
    'chatgpt_pro_20x::gpt-5.6-luna':141.163e9,
    'kimi_allegretto_cn::kimi-k3':1.946e9,
    'droid_max::claude-opus-5.5':2.526e9,
    'droid_max::gpt-6-luna':101.04e9,
    'chatgpt_pro_20x::gpt-6-astra':3.812e9,
    'chatgpt_pro_10x::gpt-6-astra':1.82e9,
    'google_ai_pro_us::gemini-3.8-flash':3.134e9,
    'claude_pro::claude-opus-5':2.589e9,
  };
  for(const [id,expected] of Object.entries(allowances))near(row(id).allowance,expected,id);
  const confidence={
    'devin_max::gpt-6-astra':'low',
    'claude_max_5x::claude-opus-5.5':'medium',
    'chatgpt_plus::gpt-5.6-luna':'high',
    'droid_pro::claude-opus-5.5':'low',
  };
  for(const [id,expected] of Object.entries(confidence))assert.equal(row(id).confidence,expected,id);
  const unmetered=row('devin_pro::swe-2');
  assert.equal(unmetered.allowance,null);
  assert.equal(unmetered.price_usd,20);
  assert.equal(unmetered.promo_until,null);
  assert.equal(unmetered.allowancePeriod,'unmetered');
  assert.equal(unmetered.offer.classification,'standard');
  assert.equal(unmetered.offer.endsOn,null);
  assert.equal(row('kimi_allegretto_cn::kimi-k3').price_usd,39);
  assert.equal(row('kimi_allegretto_cn::kimi-k3').plan,'Kimi Allegretto');
});

test('adopted score pins',()=>{
  const sol=row('chatgpt_plus::gpt-5.6-sol');
  assert.equal(sol.currentScore,51);
  assert.equal(sol.v43Score,47);
  assert.equal(sol.archivedScore,61);
  const opus=row('claude_pro::claude-opus-4.8');
  assert.equal(opus.currentScore,48);
  assert.equal(opus.v43Score,42);
  assert.equal(opus.archivedScore,57.3);
  assert.equal(models.find(p=>p.model==='muse-spark-1.3').currentScore,53);
  assert.equal(models.find(p=>p.model==='muse-spark-1.2').currentScore,47);
  assert.equal(models.find(p=>p.model==='gemini-3.8-flash').currentScore,47);
  assert.equal(models.find(p=>p.model==='mimo-v2.5').currentScore,30);
  assert.equal(models.find(p=>p.model==='mimo-v2.5').currentEstimated,true);
  assert.equal(models.find(p=>p.model==='composer-2.5').currentScore,null);
  assert.equal(models.find(p=>p.model==='qwen3.8-flash').currentScore,null);
  assert.equal(models.find(p=>p.model==='qwen3.8-flash').v43Score,null);
  assert.equal(models.find(p=>p.model==='nemotron-3-ultra').scoreMatch,'alias');
  assert.equal(models.find(p=>p.model==='muse-spark-1.3-contributor').scoreMatch,'alias');
  assert.equal(row('opencode_go::deepseek-v4.1-flash').v43Score,39);
  assert.equal(models.find(p=>p.model==='grok-4.7').v43Score,46);
  assert.equal(models.find(p=>p.model==='claude-opus-5.5').v43Score,null);
  assert.equal(meta.modelScoresV43['qwen3.8-max'].slug,'qwen3-8-max-0803');
  assert.equal(meta.modelScoresV43['qwen3.8-max-0902'].slug,'qwen3-8-max');
  assert.equal(meta.modelScoresV43['gpt-6-astra'].score,53);
  assert.equal(meta.modelScoresV43['claude-fable-5.1'].score,53);
  assert.equal(scoreOf(row('chatgpt_pro_20x::gpt-6-astra'),{benchmark:'aa-coding-2.1'}),53.0999);
  assert.equal(scoreOf(row('anthropic_sonnet55_api::claude-sonnet-5.5'),{benchmark:'aa-coding-2.1'}),56.3315);
  assert.equal(scoreOf(row('chatgpt_pro_20x::gpt-6-astra'),{benchmark:'aa-coding-1.5'}),61.645);
  assert.equal(scoreOf(row('anthropic_sonnet55_api::claude-sonnet-5.5'),{benchmark:'aa-coding-1.5'}),68.3578);
  const luna=row('chatgpt_plus::gpt-5.6-luna');
  assert.equal(luna.codingVariant,'Codex - GPT-5.6 Luna (max)');
  assert.equal(luna.codingScore,57.1661);
  assert.equal(luna.codingV15Score,43.2247);
  assert.equal(luna.codingV21Score,null);
});

test('adopted benchmark catalogue pins and mapping integrity',()=>{
  const catalogue=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue.json',import.meta.url)));
  assert.equal(catalogue.version,'5.0.2');
  assert.equal(catalogue.models.length,293);
  assert.equal(meta.aaCatalogueV502Count,293);
  assert.equal(meta.aaCatalogueV501Count,290);
  assert.equal(meta.aaCatalogueV5Count,272);
  assert.equal(meta.aaCatalogueV432Count,697);
  const archivedV501=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue-v5.0.1.json',import.meta.url)));
  assert.equal(archivedV501.version,'5.0.1');
  assert.equal(archivedV501.models.length,290);
  const archivedV5=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue-v5.0.json',import.meta.url)));
  assert.equal(archivedV5.version,'5.0');
  assert.equal(archivedV5.models.length,272);
  const archived=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue-v4.3.2.json',import.meta.url)));
  assert.equal(archived.version,'4.3.2');
  assert.equal(archived.models.length,697);
  const valsCatalogue=JSON.parse(fs.readFileSync(new URL('../data/vals-catalogue.json',import.meta.url)));
  assert.equal(valsCatalogue.valsDate,'2026-12-03');
  assert.equal(valsCatalogue.benchmarks['vals-index-2.2'].models.length,45);
  assert.equal(valsCatalogue.benchmarks['vals-vibe-code-1.1.1'].models.length,53);
  assert.equal(valsCatalogue.benchmarks['vals-terminal-bench-4'].models.length,72);
  // Retired step-5-preview remains in historical AA maps while active counts track points.json.
  assert.equal(Object.keys(meta.modelScoresV432).length,65);
  assert.equal(models.filter(p=>p.v432Score!=null).length,64);
  assert.equal(Object.keys(meta.modelScores).length,47);
  assert.equal(Object.keys(meta.modelScoresV43).length,52);
  assert.equal(models.filter(p=>p.currentScore!=null).length,47);
  assert.equal(models.filter(p=>p.v43Score!=null).length,51);
  // v5.0 is a new index scale: only AA's scored subset is recorded and every
  // other reviewed slot stays an explicit gap, never a carried-over v4.x number.
  assert.equal(Object.keys(meta.modelScoresV5).length,67);
  assert.equal(Object.values(meta.modelScoresV5).filter(r=>r.score!=null).length,23);
  assert.equal(models.filter(p=>p.v5Score!=null).length,22);
  assert.ok(Object.values(meta.modelScoresV5).every(r=>r.score!=null||r.match==='unmatched'));
  // v5.0.1 re-scores the same reviewed slots against the 2026-11 payload.
  assert.equal(Object.keys(meta.modelScoresV501).length,71);
  assert.equal(Object.values(meta.modelScoresV501).filter(r=>r.score!=null).length,29);
  assert.equal(models.filter(p=>p.v501Score!=null).length,28);
  assert.ok(Object.values(meta.modelScoresV501).every(r=>r.score!=null||r.match==='unmatched'));
  assert.equal(meta.aaVersionV501,'5.0.1');
  assert.equal(meta.benchmarks['aa-intelligence-5.0.1'].version,'5.0.1');
  assert.equal(meta.benchmarks['aa-intelligence-5.0'].version,'5.0');
  // v5.0.2 is the current default (Terminal-Bench 4.1 + FrontierCode-AA 2.0).
  // 82 reviewed slots: 46 scored (29 leaderboard payload + 17 model page), 36 unmatched gaps;
  // retiring step-5-preview leaves 45/97 active model families (234/410 rows) scored.
  assert.equal(Object.keys(meta.modelScoresV502).length,82);
  assert.equal(Object.values(meta.modelScoresV502).filter(r=>r.score!=null).length,46);
  assert.equal(models.filter(p=>p.v502Score!=null).length,45);
  assert.equal(all.filter(p=>p.v502Score!=null).length,234);
  assert.ok(Object.values(meta.modelScoresV502).every(r=>r.score!=null||r.match==='unmatched'));
  assert.equal(meta.aaVersionV502,'5.0.2');
  assert.equal(meta.benchmarks['aa-intelligence-5.0.2'].version,'5.0.2');
  const v502Catalogue=Object.fromEntries(catalogue.models.map(record=>[record.slug,record]));
  for(const match of Object.values(meta.modelScoresV502)){
    if(match.score==null)continue;
    if(match.resolvedVia==='model page'){
      assert.match(match.source,/^https:\/\/artificialanalysis\.ai\/models\//,match.slug);
      continue;
    }
    const record=v502Catalogue[match.resolvedSlug];
    assert.ok(record,`${match.slug} resolved to ${match.resolvedSlug}, absent from the v5.0.2 catalogue`);
    assert.equal(match.score,record.score,match.slug);
    assert.equal(match.rawScore,record.rawScore,match.slug);
  }
  const v501Catalogue=Object.fromEntries(archivedV501.models.map(record=>[record.slug,record]));
  for(const match of Object.values(meta.modelScoresV501)){
    if(match.score==null)continue;
    if(match.resolvedVia==='model page'){
      assert.match(match.source,/^https:\/\/artificialanalysis\.ai\/models\//,match.slug);
      continue;
    }
    const record=v501Catalogue[match.resolvedSlug];
    assert.ok(record,`${match.slug} resolved to ${match.resolvedSlug}, absent from the v5.0.1 catalogue`);
    assert.equal(match.score,record.score,match.slug);
    assert.equal(match.rawScore,record.rawScore,match.slug);
  }
  // Vals.ai maps cover all 97 active models and match vals-catalogue.json.
  for(const [bid,mapKey,expectedScored,expectedRows] of [
    ['vals-index-2.2','valsIndexV22',34,194],
    ['vals-vibe-code-1.1.1','valsVibeCodeV111',40,213],
    ['vals-terminal-bench-4','valsTerminalBench4',54,292],
  ]){
    const scoreMap=meta.valsScores[mapKey];
    assert.equal(Object.keys(scoreMap).length,97,mapKey);
    assert.equal(models.filter(p=>scoreOf(p,{benchmark:bid})!=null).length,expectedScored,bid);
    assert.equal(all.filter(p=>scoreOf(p,{benchmark:bid})!=null).length,expectedRows,bid);
    const byKey=new Map(valsCatalogue.benchmarks[bid].models.map(record=>[record.key,record]));
    for(const match of Object.values(scoreMap)){
      if(match.score==null){assert.equal(match.match,'unmatched',`${bid}:${match.slug}`);continue;}
      const record=byKey.get(match.slug);
      assert.ok(record,`${bid}:${match.slug}`);
      assert.equal(match.score,record.score,`${bid}:${match.slug}`);
      assert.equal(match.rawScore,record.rawScore,`${bid}:${match.slug}`);
    }
  }
  // The archived v5.0 extract still scores the slots that catalogue carried.
  const bySlug=new Map(archivedV5.models.map(record=>[record.slug,record]));
  for(const match of Object.values(meta.modelScoresV5)){
    if(match.score==null){
      // A recorded gap must still be a gap in the catalogue: a score that
      // appeared upstream may never sit behind an "unmatched" row.
      const record=bySlug.get(match.slug);
      assert.ok(!record||record.score==null,`${match.slug} is recorded unscored but the catalogue scores it`);
      continue;
    }
    const record=bySlug.get(match.slug);assert.ok(record,match.slug);
    assert.equal(match.score,record.score);assert.equal(match.rawScore,record.rawScore);
  }
  const v432BySlug=new Map(archived.models.map(record=>[record.slug,record]));
  for(const match of Object.values(meta.modelScoresV432)){
    const record=v432BySlug.get(match.slug);assert.ok(record,match.slug);
    assert.equal(match.score,record.score);assert.equal(match.rawScore,record.rawScore);
    assert.ok(fs.existsSync(new URL('../assets/'+match.logo,import.meta.url)),match.logo);
  }
  // The v4.3.2 map stays fully pinned even though it is no longer the default:
  // these are that index version's measurements, so the benchmark is named
  // explicitly instead of riding `defaults`.
  const v432={benchmark:'aa-intelligence-4.3.2'};
  for(const [model,score] of [['gpt-6-sol',48],['gpt-6-luna',38],['claude-opus-5.5',58],['mimo-v2.6-pro',46],['mimo-v2.6-flash',38],['gpt-6.1-sol',52],['claude-sonnet-5.5',56],['claude-haiku-5.5',43],['gemini-3.6-flash',34],['kimi-k2.5',23],['glm-5',28],['qwen3.6-max-preview',28],['mistral-medium-3.5',14]]){
    assert.equal(scoreOf(models.find(p=>p.model===model),v432),score,model);
  }
  // Historical v5.0.1 reading of the same thirteen slots.
  const v501={benchmark:'aa-intelligence-5.0.1'};
  for(const [model,score] of [['gpt-6-sol',null],['gpt-6-luna',28],['claude-opus-5.5',59],['mimo-v2.6-pro',30],['mimo-v2.6-flash',27],['gpt-6.1-sol',55],['claude-sonnet-5.5',55],['claude-haiku-5.5',36],['gemini-3.6-flash',null],['kimi-k2.5',null],['glm-5',null],['qwen3.6-max-preview',null],['mistral-medium-3.5',5]]){
    assert.equal(scoreOf(models.find(p=>p.model===model),v501),score,model);
  }
  // Current default v5.0.2 reading across those slots plus the newly added 2026-12 releases.
  for(const [model,score] of [['gpt-6-sol',44],['gpt-6-luna',28],['claude-opus-5.5',59],['mimo-v2.6-pro',30],['mimo-v2.6-flash',27],['gpt-6.1-sol',55],['claude-sonnet-5.5',55],['claude-haiku-5.5',37],['gemini-3.6-flash',null],['kimi-k2.5',null],['glm-5',null],['qwen3.6-max-preview',null],['mistral-medium-3.5',5],['gpt-6.2-astra',62],['gpt-6.2-sol',57],['gemini-4-neon',62],['gemini-4-carbon',60],['gemini-4-hydrogen',54],['qwen4-max',43],['step-5',40],['muse-ember',36],['hy4',35],['hy4-flash',24],['ling-3.1-flash-1019',30],['claude-fable-5.2',65],['muse-wonder',44]]){
    assert.equal(scoreOf(models.find(p=>p.model===model),defaults),score,model);
  }
  // Pinned Vals.ai readings across the three reviewed boards.
  for(const [model,idx,vibe,tb4] of [
    ['claude-fable-5.2',70.06,83.52,65.15],
    ['gemini-4-neon',69.23,80.23,61.62],
    ['gpt-6.2-astra',66.36,78.57,63.13],
    ['qwen4-max',61.66,74.05,48.48],
    ['gpt-6-sol',null,71.6,44.44],
    ['step-5',null,null,null],
  ]){
    const m=models.find(p=>p.model===model);
    assert.equal(scoreOf(m,{benchmark:'vals-index-2.2'}),idx,`${model} vals-index-2.2`);
    assert.equal(scoreOf(m,{benchmark:'vals-vibe-code-1.1.1'}),vibe,`${model} vals-vibe-code-1.1.1`);
    assert.equal(scoreOf(m,{benchmark:'vals-terminal-bench-4'}),tb4,`${model} vals-terminal-bench-4`);
  }
  assert.equal(scoreOf(models.find(p=>p.model==='mimo-v2.6-pro-ultraspeed'),defaults),null);
  assert.equal(scoreOf(models.find(p=>p.model==='qwen3.8-flash'),defaults),null);
  assert.equal(scoreOf(row('anthropic_haiku55_api::claude-haiku-5.5'),{benchmark:'aa-coding-1.5'}),null);
  // The v5.0 scale moved for every model (GLM-5.3 45 -> 32, GPT-6 Astra 53 ->
  // 57), and a model AA has not re-scored yet stays unscored instead of
  // borrowing its v4.3.2 number.
  assert.equal(scoreOf(models.find(p=>p.model==='claude-opus-5.5'),{benchmark:'aa-intelligence-5.0'}),58);
  assert.equal(scoreOf(models.find(p=>p.model==='glm-5.3'),{benchmark:'aa-intelligence-5.0'}),32);
  assert.equal(scoreOf(models.find(p=>p.model==='gpt-6-astra'),{benchmark:'aa-intelligence-5.0'}),57);
  assert.equal(scoreOf(models.find(p=>p.model==='kimi-k3'),{benchmark:'aa-intelligence-5.0'}),null);
});

test('adopted benchmark dates, audit copy and offer labels',()=>{
  assert.equal(meta.benchmarks['aa-coding-1.4'].date,'2026-09-09');
  assert.equal(meta.benchmarks['aa-coding-1.5'].date,'2026-10-01');
  assert.equal(meta.benchmarks['aa-coding-2.1'].date,'2026-11-21');
  assert.equal(meta.benchmarks['vals-index-2.2'].date,'2026-12-03');
  assert.equal(meta.benchmarks['vals-vibe-code-1.1.1'].date,'2026-12-03');
  assert.equal(meta.benchmarks['vals-terminal-bench-4'].date,'2026-12-02');
  assert.equal(meta.pricingAudit.checkedAt,'2026-12-04');
  assert.equal(meta.pricingAudit.source,'https://docs.z.ai/devpack/notice/usage-revision');
  assert.equal(meta.pricingAudit.globalSource,'https://docs.z.ai/devpack/overview');
  assert.ok(meta.pricingAudit.glm.startsWith('Legacy GLM plans'));
  const glm=row('glm_coding_lite_cn_new_peak::glm-5.3');
  assert.equal(glm.plan,'GLM Coding Lite (new customer ¥118) peak');
  assert.equal(glm.vendor,'GLM');
  assert.equal(glm.scenario,'peak');
  assert.equal(row('command_code_goat::deepseek-v4.1-flash').vendor,'Command Code');
  assert.equal(row('ollama_pro::deepseek-v4-flash').vendor,'Ollama');
  assert.equal(row('opendesign_go::deepseek-v4.1-flash').vendor,'OpenDesign');
  assert.equal(row('opendesign_go::deepseek-v4.1-flash').allowancePeriod,'monthly pool');
  assert.equal(row('aliyun_token_lite_cn::qwen4-max').vendor,'Alibaba');
  assert.equal(row('aliyun_token_lite_cn::qwen4-max').allowancePeriod,'monthly pool');
});

test('snapshot unmetered SWE-2 is a standing inclusion active at SNAPSHOT_DATE',()=>{
  const promo=all.find(p=>p.unmetered);
  assert.ok(promo,'snapshot includes an unmetered plan');
  assert.equal(promo.id,'devin_pro::swe-2');
  assert.equal(promo.promo_until,null);
  assert.equal(promo.offer.endsOn,null);
  assert.equal(promo.offer.classification,'standard');
  assert.equal(promo.allowancePeriod,'unmetered');
  assert.ok(selectRows(all,defaults,atSnapshot()).rows.some(q=>q.id===promo.id));
});

test('this snapshot has no introductory matches',()=>{
  assert.equal(selectRows(all,{...defaults,intro:true,special:true,scenario:'all'},atSnapshot()).rows.length,0);
});
