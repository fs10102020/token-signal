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
  assert.equal(meta.commit,'3d1be6c8bd62a74a3b50c10eeace124b7241a5a9');
  assert.equal(meta.pricingDate,'2026-11-10');
  assert.equal(data.points.length,345);
  assert.equal(all.length,345);
  assert.equal(all.filter(p=>p.billing==='subscription').length,324);
  assert.equal(all.filter(p=>p.billing==='metered').length,21);
});

test('adopted plan composition pins',()=>{
  assert.equal(all.filter(p=>p.plan_en).length,46);
  assert.equal(all.filter(p=>p.id.startsWith('stepfun_')).length,12);
  assert.equal(all.filter(p=>p.vendor==='Factory').length,28);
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
    'devin_max::gpt-6-astra':1.115e9,
    'chatgpt_plus::gpt-6-sol':1.1e9,
    'chatgpt_plus::gpt-6-luna':9.203e9,
    'devin_max::claude-opus-5.5':6.69e9,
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
    'google_ai_pro_us::gemini-3.8-flash':2.581e9,
    'claude_pro::claude-opus-5':2.589e9,
  };
  for(const [id,expected] of Object.entries(allowances))near(row(id).allowance,expected,id);
  const confidence={
    'devin_max::gpt-6-astra':'medium',
    'claude_max_5x::claude-opus-5.5':'medium',
    'chatgpt_plus::gpt-5.6-luna':'high',
    'droid_pro::claude-opus-5.5':'low',
  };
  for(const [id,expected] of Object.entries(confidence))assert.equal(row(id).confidence,expected,id);
  const unmetered=row('devin_pro::swe-2');
  assert.equal(unmetered.allowance,null);
  assert.equal(unmetered.price_usd,20);
  assert.equal(unmetered.promo_until,'2026-10-31');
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
  assert.equal(scoreOf(row('chatgpt_pro_20x::gpt-6-astra'),{benchmark:'aa-coding-1.5'}),61.645);
  assert.equal(scoreOf(row('anthropic_sonnet55_api::claude-sonnet-5.5'),{benchmark:'aa-coding-1.5'}),68.3578);
  const luna=row('chatgpt_plus::gpt-5.6-luna');
  assert.equal(luna.codingVariant,'Codex - GPT-5.6 Luna (max)');
  assert.equal(luna.codingScore,57.1661);
});

test('adopted benchmark catalogue pins and mapping integrity',()=>{
  const catalogue=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue.json',import.meta.url)));
  assert.equal(catalogue.version,'5.0.1');
  assert.equal(catalogue.models.length,290);
  assert.equal(meta.aaCatalogueV501Count,290);
  assert.equal(meta.aaCatalogueV5Count,272);
  assert.equal(meta.aaCatalogueV432Count,697);
  const archivedV5=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue-v5.0.json',import.meta.url)));
  assert.equal(archivedV5.version,'5.0');
  assert.equal(archivedV5.models.length,272);
  const archived=JSON.parse(fs.readFileSync(new URL('../data/aa-catalogue-v4.3.2.json',import.meta.url)));
  assert.equal(archived.version,'4.3.2');
  assert.equal(archived.models.length,697);
  assert.equal(Object.keys(meta.modelScoresV432).length,65);
  assert.equal(models.filter(p=>p.v432Score!=null).length,65);
  assert.equal(Object.keys(meta.modelScores).length,47);
  assert.equal(Object.keys(meta.modelScoresV43).length,52);
  assert.equal(models.filter(p=>p.currentScore!=null).length,47);
  assert.equal(models.filter(p=>p.v43Score!=null).length,52);
  // v5.0 is a new index scale: only AA's scored subset is recorded and every
  // other reviewed slot stays an explicit gap, never a carried-over v4.x number.
  assert.equal(Object.keys(meta.modelScoresV5).length,67);
  assert.equal(Object.values(meta.modelScoresV5).filter(r=>r.score!=null).length,23);
  assert.equal(models.filter(p=>p.v5Score!=null).length,23);
  assert.ok(Object.values(meta.modelScoresV5).every(r=>r.score!=null||r.match==='unmatched'));
  // v5.0.1 re-scores the same reviewed slots against the 2026-11 payload. The
  // payload keys a configuration by family + effort suffix, so each resolved
  // slot records the exact key it resolved to (`resolvedSlug`).
  assert.equal(Object.keys(meta.modelScoresV501).length,71);
  assert.equal(Object.values(meta.modelScoresV501).filter(r=>r.score!=null).length,29);
  assert.equal(models.filter(p=>p.v501Score!=null).length,29);
  assert.ok(Object.values(meta.modelScoresV501).every(r=>r.score!=null||r.match==='unmatched'));
  assert.equal(meta.aaVersionV501,'5.0.1');
  assert.equal(meta.benchmarks['aa-intelligence-5.0.1'].version,'5.0.1');
  assert.equal(meta.benchmarks['aa-intelligence-5.0'].version,'5.0');
  const v501Catalogue=Object.fromEntries(catalogue.models.map(record=>[record.slug,record]));
  for(const match of Object.values(meta.modelScoresV501)){
    if(match.score==null)continue;
    // Three slots are absent from the current-generation leaderboard payload and
    // resolve from AA's own model page instead; their provenance is that page.
    if(match.resolvedVia==='model page'){
      assert.match(match.source,/^https:\/\/artificialanalysis\.ai\/models\//,match.slug);
      continue;
    }
    const record=v501Catalogue[match.resolvedSlug];
    assert.ok(record,`${match.slug} resolved to ${match.resolvedSlug}, absent from the v5.0.1 catalogue`);
    assert.equal(match.score,record.score,match.slug);
    assert.equal(match.rawScore,record.rawScore,match.slug);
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
  // The default v5.0.1 reading of the same slots. Five of the thirteen are
  // unscored on the current-generation payload, which is the coverage cost
  // ADR-0013 records: the default ranking is shorter, not older.
  const v501={benchmark:'aa-intelligence-5.0.1'};
  for(const [model,score] of [['gpt-6-sol',null],['gpt-6-luna',28],['claude-opus-5.5',59],['mimo-v2.6-pro',30],['mimo-v2.6-flash',27],['gpt-6.1-sol',55],['claude-sonnet-5.5',55],['claude-haiku-5.5',36],['gemini-3.6-flash',null],['kimi-k2.5',null],['glm-5',null],['qwen3.6-max-preview',null],['mistral-medium-3.5',5]]){
    assert.equal(scoreOf(models.find(p=>p.model===model),v501),score,model);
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
  assert.equal(meta.pricingAudit.checkedAt,'2026-09-24');
  assert.equal(meta.pricingAudit.source,'https://docs.z.ai/devpack/notice/usage-revision');
  assert.equal(meta.pricingAudit.globalSource,'https://docs.z.ai/devpack/overview');
  assert.ok(meta.pricingAudit.glm.startsWith('Legacy GLM plans'));
  const glm=row('glm_coding_lite_cn_new_peak::glm-5.3');
  assert.equal(glm.plan,'GLM Coding Lite (new customer ¥118) peak');
  assert.equal(glm.vendor,'GLM');
  assert.equal(glm.scenario,'peak');
  assert.equal(row('command_code_goat::deepseek-v4.1-flash').vendor,'Command Code');
  assert.equal(row('ollama_pro::deepseek-v4-flash').vendor,'Ollama');
});

test('snapshot as-of date stays inside the unmetered promotion window',()=>{
  const promo=all.find(p=>p.unmetered);
  assert.ok(promo,'snapshot includes an unmetered promotion');
  assert.ok(promo.offer.endsOn);
  assert.ok(atSnapshot()<=new Date(promo.offer.endsOn+'T23:59:59.999Z'),'SNAPSHOT_DATE must precede the promotion end');
});

test('this snapshot has no introductory matches',()=>{
  assert.equal(selectRows(all,{...defaults,intro:true,special:true,scenario:'all'},atSnapshot()).rows.length,0);
});
