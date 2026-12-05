// Saved-fixture tests for the Artificial Analysis catalogue parser. The parser
// runs against an isolated --out-dir so adopted files can never be modified.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const fixtures=path.join(root,'tests','fixtures');
const renamedKey=fs.readFileSync(path.join(fixtures,'renamed-model.txt'),'utf8').trim().split('\n')[0];
const sha256=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function isolatedDataDir(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ts-catalogue-'));
  for(const name of ['meta.json','aa-catalogue.json','aa-catalogue-v5.0.1.json','aa-catalogue-v5.0.json','aa-catalogue-v4.3.2.json','aa-catalogue-v4.3.json','aa-catalogue-v4.2.json']){
    const from=path.join(root,'data',name);
    if(fs.existsSync(from))fs.copyFileSync(from,path.join(dir,name));
  }
  return dir;
}
function runParser(fixture,dataDir,{version='4.2',methodology='aa-methodology-4.2.html',receipt,extra=[]}={}){
  const fixturePath=path.isAbsolute(fixture)?fixture:path.join(fixtures,fixture);
  const methodologyPath=path.isAbsolute(methodology)?methodology:path.join(fixtures,methodology);
  const args=['scripts/catalogue-aa.py',fixturePath,'--out-dir',dataDir,'--methodology',methodologyPath];
  if(version!==null)args.push('--version',version);
  if(receipt)args.push('--receipt',receipt);
  args.push(...extra);
  return spawnSync('python3',args,{cwd:root,encoding:'utf8'});
}

test('AA parser refuses partial leaderboards instead of replacing the snapshot',()=>{
  const dataDir=isolatedDataDir();
  const before=fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8');
  const result=runParser('aa-partial.html',dataDir);
  assert.notEqual(result.status,0,'partial page must fail');
  assert.match(result.stderr,/Unexpected catalogue schema/);
  assert.equal(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'),before,'catalogue must be untouched');
});

test('AA parser requires an explicit reviewed --version',()=>{
  const dataDir=isolatedDataDir();
  const before=fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8');
  const result=runParser('aa-no-marker.html',dataDir,{version:null});
  assert.notEqual(result.status,0,'missing --version must fail');
  assert.match(result.stderr,/Pass --version after review/);
  assert.equal(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'),before,'catalogue must be untouched');
  assert.equal(fs.existsSync(path.join(dataDir,'catalogue-adoption.json')),false,'no receipt on refusal');
});

test('AA parser refuses a --version that disagrees with the methodology page',()=>{
  const dataDir=isolatedDataDir();
  const before=fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8');
  const result=runParser('aa-no-marker.html',dataDir,{version:'4.3.2',methodology:'aa-methodology-4.2.html'});
  assert.notEqual(result.status,0,'version mismatch must fail');
  assert.match(result.stderr,/refusing to mix scales/);
  assert.equal(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'),before,'catalogue must be untouched');
  assert.equal(fs.existsSync(path.join(dataDir,'catalogue-adoption.json')),false,'no receipt on refusal');
});

test('AA parser refuses a methodology page whose version cannot be verified',()=>{
  const dataDir=isolatedDataDir();
  const result=runParser('aa-no-marker.html',dataDir,{methodology:'aa-methodology-no-version.html'});
  assert.notEqual(result.status,0,'unverifiable methodology must fail');
  assert.match(result.stderr,/methodology version cannot be verified/);
});

test('AA parser accepts a live-style page with no version banner and writes an adoption receipt',()=>{
  const dataDir=isolatedDataDir();
  const result=runParser('aa-no-marker.html',dataDir);
  assert.equal(result.status,0,result.stderr);
  const catalogue=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'));
  const receipt=JSON.parse(fs.readFileSync(path.join(dataDir,'catalogue-adoption.json'),'utf8'));
  assert.equal(catalogue.version,'4.2');
  assert.ok(catalogue.models.length>=100,`catalogue has ${catalogue.models.length} models`);
  assert.equal(receipt.action,'aa-catalogue-refresh');
  assert.equal(receipt.version,'4.2');
  assert.equal(receipt.sourceKind,'saved');
  assert.equal(receipt.inputName,'aa-no-marker.html');
  assert.equal(receipt.inputSha256,catalogue.htmlSha256);
  assert.equal(receipt.methodology.version,'4.2');
  assert.equal(receipt.catalogue.variants,catalogue.models.length);
  assert.equal(receipt.catalogue.sha256,sha256(path.join(dataDir,'aa-catalogue.json')));
  assert.equal(receipt.meta.sha256,sha256(path.join(dataDir,'meta.json')));
  assert.ok(receipt.catalogue.reviewed>0,'the reviewed map was inspected');
  assert.equal(receipt.leaderboardBannerVersion,null,'no banner on the live-style page');
});

test('AA parser refreshes reviewed slugs, skips malformed records and never fuzzy-matches renames',()=>{
  const dataDir=isolatedDataDir();
  const before=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const result=runParser('aa-renamed.html',dataDir);
  assert.equal(result.status,0,result.stderr);
  const catalogue=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'));
  const after=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const receipt=JSON.parse(fs.readFileSync(path.join(dataDir,'catalogue-adoption.json'),'utf8'));
  assert.equal(catalogue.version,'4.2');
  assert.ok(catalogue.models.length>=100,`catalogue has ${catalogue.models.length} models`);
  // A renamed configuration keeps its reviewed slug and score; it is not re-matched by name.
  assert.equal(after.modelScores[renamedKey].slug,before.modelScores[renamedKey].slug,'renamed slug must not be adopted');
  assert.equal(after.modelScores[renamedKey].score,before.modelScores[renamedKey].score,'renamed score must not change');
  // A matching reviewed slug is refreshed from the fixture.
  const refreshed=Object.entries(before.modelScores).find(([key,match])=>key!==renamedKey&&match.slug);
  assert.ok(refreshed,'a reviewed slug exists');
  const [refreshedKey,refreshedMatch]=refreshed;
  assert.equal(after.modelScores[refreshedKey].score,(refreshedMatch.score||40)+1,'matching slug refreshes its score');
  // The malformed record is skipped.
  assert.equal(catalogue.models.some(model=>model.name==='Malformed'),false);
  // The receipt records the review arithmetic and the changed mapping.
  assert.equal(receipt.catalogue.refreshed,receipt.catalogue.reviewed-receipt.catalogue.unmatched.length);
  assert.ok(receipt.catalogue.changed.some(change=>change.model===refreshedKey&&change.score),'changed score is receipted');
  assert.ok(receipt.catalogue.unmatched.includes(renamedKey),'renamed mapping is receipted as unmatched');
});

test('AA parser records v5.0 gaps instead of carrying a v4 score across index versions',()=>{
  const dataDir=isolatedDataDir();
  const before=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const result=runParser('aa-v5-mixed.html',dataDir,{version:'5.0',methodology:'aa-methodology-5.0.html'});
  assert.equal(result.status,0,result.stderr);
  const after=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const catalogue=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'));
  const receipt=JSON.parse(fs.readFileSync(path.join(dataDir,'catalogue-adoption.json'),'utf8'));
  assert.equal(catalogue.version,'5.0');
  assert.ok(catalogue.models.length>=100,`catalogue has ${catalogue.models.length} models`);
  const v5=after.modelScoresV5;
  assert.ok(v5,'the v5.0 score map is written');
  assert.ok(Object.values(v5).every(record=>record.version==='5.0'),'every v5 record carries the v5.0 version');
  // A reviewed slug the fixture scores is refreshed on the new scale.
  assert.equal(v5['gpt-5.6-sol'].score,47);
  assert.equal(v5['gpt-5.6-sol'].rawScore,46.9727068915036);
  assert.ok(v5['gpt-5.6-sol'].checkedAt);
  // A reviewed slug the page lists without a v5 score keeps the reviewed slot
  // and records the gap: the v4.3.2 number must never ride along.
  assert.equal(v5['claude-opus-5'].score,null);
  assert.equal(v5['claude-opus-5'].match,'unmatched');
  assert.equal(v5['claude-opus-5'].slug,before.modelScoresV432['claude-opus-5'].slug);
  assert.ok(Object.values(v5).every(record=>record.score!=null||record.match==='unmatched'));
  // The archived maps are untouched by a v5.0 refresh.
  assert.deepEqual(after.modelScoresV432,before.modelScoresV432);
  assert.deepEqual(after.modelScoresV43,before.modelScoresV43);
  // Snapshot metadata and the receipt describe the same refresh.
  assert.equal(after.aaVersionV5,'5.0');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(after.aaDateV5));
  assert.equal(after.aaCatalogueV5Count,catalogue.models.length);
  assert.equal(after.benchmarks['aa-intelligence-5.0'].kind,'intelligence');
  assert.equal(after.benchmarks['aa-intelligence-5.0'].version,'5.0');
  assert.ok(after.aaV5Unmatched.includes('claude-opus-5'));
  assert.equal(receipt.version,'5.0');
  assert.equal(receipt.methodology.version,'5.0');
  assert.equal(receipt.catalogue.refreshed,receipt.catalogue.reviewed-receipt.catalogue.unmatched.length);
});

test('AA parser records a v5.0.1 refresh in its own map and leaves v5.0 intact',()=>{
  const dataDir=isolatedDataDir();
  // Start from a v5.0 extract so the refresh exercises the archive-then-replace path.
  const prevPath=path.join(dataDir,'aa-catalogue.json');
  const seeded=JSON.parse(fs.readFileSync(prevPath,'utf8'));
  seeded.version='5.0';
  fs.writeFileSync(prevPath,JSON.stringify(seeded,null,2)+'\n');
  const before=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const result=runParser('aa-v501.html',dataDir,{version:'5.0.1',methodology:'aa-methodology-5.0.1.html'});
  assert.equal(result.status,0,result.stderr);
  const after=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const catalogue=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'));
  assert.equal(catalogue.version,'5.0.1');
  assert.ok(catalogue.models.length>=100,`catalogue has ${catalogue.models.length} models`);
  // The family slug plus the effort suffix identifies the configuration, and a
  // reviewed slot resolves through the suffix carried by its own reviewed name.
  const opus=catalogue.models.find(model=>model.familySlug==='claude-opus-5-5'&&model.suffix==='Max, Default Fallback');
  assert.ok(opus,'the payload is keyed by family plus suffix');
  assert.equal(opus.slug,'claude-opus-5-5--max-default-fallback');
  assert.equal(opus.score,59);
  const v501=after.modelScoresV501;
  assert.ok(v501,'the v5.0.1 score map is written');
  assert.ok(Object.values(v501).every(record=>record.version==='5.0.1'));
  assert.ok(Object.keys(v501).length>=Object.keys(before.modelScoresV5).length,'v5.0.1 seeds the reviewed v5.0 slot set');
  // Hand-reviewed slots already in the map survive the seed as slots: this
  // fixture does not carry Claude Fable 5.2, so the value becomes a gap here.
  assert.ok(Object.prototype.hasOwnProperty.call(v501,'claude-fable-5.2'),'a hand-added slot survives the seed');
  assert.equal(v501['claude-opus-5.5'].score,59);
  assert.equal(v501['claude-opus-5.5'].resolvedSlug,'claude-opus-5-5--max-default-fallback');
  assert.equal(v501['claude-opus-5.5'].resolvedVia,'leaderboard payload');
  // An unscored slot stays an explicit gap on the new revision.
  assert.equal(v501['gpt-5.6-sol'].score,null);
  assert.equal(v501['gpt-5.6-sol'].match,'unmatched');
  assert.ok(Object.values(v501).every(record=>record.score!=null||record.match==='unmatched'));
  // The v5.0 map, the archived extracts and the other versions are untouched.
  assert.deepEqual(after.modelScoresV5,before.modelScoresV5);
  assert.deepEqual(after.modelScoresV432,before.modelScoresV432);
  assert.equal(after.aaVersionV501,'5.0.1');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(after.aaDateV501));
  assert.equal(after.aaCatalogueV501Count,catalogue.models.length);
  assert.equal(after.benchmarks['aa-intelligence-5.0.1'].version,'5.0.1');
  assert.equal(after.benchmarks['aa-intelligence-5.0'].version,'5.0','the v5.0 selector entry survives');
  assert.ok(after.aaV501Unmatched.includes('gpt-5.6-sol'));
  const archived=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue-v5.0.json'),'utf8'));
  assert.equal(archived.version,'5.0','the replaced extract is archived, not overwritten');
});

test('AA parser refuses an older version against a newer methodology unless --allow-older is passed',()=>{
  const dataDir=isolatedDataDir();
  const before=fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8');
  const refused=runParser('aa-v501.html',dataDir,{version:'5.0',methodology:'aa-methodology-5.0.1.html'});
  assert.notEqual(refused.status,0,'falling back must be explicit');
  assert.match(refused.stderr,/refusing to mix scales/);
  assert.equal(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'),before,'catalogue must be untouched');
  const allowed=runParser('aa-v501.html',dataDir,{version:'5.0',methodology:'aa-methodology-5.0.1.html',extra:['--allow-older']});
  assert.equal(allowed.status,0,allowed.stderr);
  const receipt=JSON.parse(fs.readFileSync(path.join(dataDir,'catalogue-adoption.json'),'utf8'));
  assert.equal(receipt.version,'5.0');
  assert.match(String(receipt.methodologyOverride),/re-extraction of v5\.0/);
});

test('AA parser resolves a slot the leaderboard omits from a saved model page',()=>{
  const dataDir=isolatedDataDir();
  const result=runParser('aa-v501.html',dataDir,{
    version:'5.0.1',methodology:'aa-methodology-5.0.1.html',
    extra:['--page-dir',path.join(fixtures,'aa-pages')],
  });
  assert.equal(result.status,0,result.stderr);
  const after=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const receipt=JSON.parse(fs.readFileSync(path.join(dataDir,'catalogue-adoption.json'),'utf8'));
  const slot=after.modelScoresV501['claude-fable-5.1'];
  assert.equal(slot.score,49,'the model page publishes what the leaderboard omits');
  assert.equal(slot.resolvedVia,'model page');
  assert.match(slot.source,/^https:\/\/artificialanalysis\.ai\/models\//);
  assert.equal(slot.deprecatedTo,'claude-fable-5-2');
  assert.ok(receipt.modelPages.requested>=1);
  assert.deepEqual(receipt.modelPages.failures,[],'a missing page is reported, never silently scored');
  assert.ok(receipt.modelPages.notSaved>=1,'slots without a saved page are counted, not failed');
  assert.ok(receipt.modelPages.resolved>=1,'the saved page parsed');
});

test('AA parser records a v5.0.2 refresh, archives v5.0.1 and recovers previously unmatched slots',()=>{
  const dataDir=isolatedDataDir();
  const tmpFixtures=fs.mkdtempSync(path.join(os.tmpdir(),'ts-aa502-'));
  try{
    // Seed aa-catalogue.json as v5.0.1 so the v5.0.2 refresh exercises archiving v5.0.1.
    const prevPath=path.join(dataDir,'aa-catalogue.json');
    const prevCat=JSON.parse(fs.readFileSync(prevPath,'utf8'));
    prevCat.version='5.0.1';
    fs.writeFileSync(prevPath,JSON.stringify(prevCat,null,2)+'\n');
    // Seed meta.json with an unmatched slot in modelScoresV501 that HAS a v4.3.2 match
    // (gpt-5.6-sol) AND a synthetic unmatched slot with NO v4.3.2 match, plus an
    // explicitly unscored slot (kimi-k2.5).
    const metaPath=path.join(dataDir,'meta.json');
    const seededMeta=JSON.parse(fs.readFileSync(metaPath,'utf8'));
    delete seededMeta.modelScoresV502;
    seededMeta.modelScoresV501['gpt-5.6-sol']={...seededMeta.modelScoresV501['gpt-5.6-sol'],score:null,rawScore:null,match:'unmatched',note:'gap in v5.0.1'};
    seededMeta.modelScoresV501['synthetic-v502-recovered']={name:'Synthetic Recovered (Max)',slug:'synthetic-v502-recovered',score:null,rawScore:null,estimated:false,version:'5.0.1',company:'Synthetic',color:'#9ca3af',logo:null,source:'https://artificialanalysis.ai/models/synthetic-v502-recovered',match:'unmatched',note:'gap in v5.0.1'};
    seededMeta.modelScoresV501['kimi-k2.5']={...seededMeta.modelScoresV501['kimi-k2.5'],score:null,rawScore:null,match:'unmatched',note:'gap in v5.0.1'};
    fs.writeFileSync(metaPath,JSON.stringify(seededMeta,null,2)+'\n');

    const baseHtml=fs.readFileSync(path.join(fixtures,'aa-v501.html'),'utf8');
    // Replace GPT-5.6 Sol's null score with a v5.0.2 score and inject Synthetic Recovered.
    const extraRecord='{\\"name\\":\\"Synthetic Recovered (Max)\\",\\"release\\":{\\"slug\\":\\"synthetic-v502-recovered\\",\\"name\\":\\"Synthetic Recovered\\"},\\"suffix\\":\\"Max\\",\\"intelligenceIndex\\":41.4,\\"modelCreatorName\\":\\"Synthetic\\"}';
    const v502Html=baseHtml
      .replace('{\\"name\\":\\"GPT-5.6 Sol (Max)\\",\\"release\\":{\\"slug\\":\\"gpt-5-6-sol\\",\\"name\\":\\"GPT-5.6 Sol\\"},\\"suffix\\":\\"Max\\",\\"intelligenceIndex\\":null',
               '{\\"name\\":\\"GPT-5.6 Sol (Max)\\",\\"release\\":{\\"slug\\":\\"gpt-5-6-sol\\",\\"name\\":\\"GPT-5.6 Sol\\"},\\"suffix\\":\\"Max\\",\\"intelligenceIndex\\":35.4')
      .replace('"])</script>',extraRecord+'"])</script>');
    const fixtureHtml=path.join(tmpFixtures,'aa-v502.html');
    const methodHtml=path.join(tmpFixtures,'aa-methodology-5.0.2.html');
    fs.writeFileSync(fixtureHtml,v502Html);
    fs.writeFileSync(methodHtml,'<html><h3 class="x">Artificial Analysis Intelligence Index v5.0.2</h3></html>\n');

    const refused=runParser(fixtureHtml,dataDir,{version:'5.0.1',methodology:methodHtml});
    assert.notEqual(refused.status,0,'older v5.0.1 must be refused against v5.0.2 methodology without --allow-older');
    assert.match(refused.stderr,/refusing to mix scales/);

    const result=runParser(fixtureHtml,dataDir,{version:'5.0.2',methodology:methodHtml});
    assert.equal(result.status,0,result.stderr);
    const after=JSON.parse(fs.readFileSync(metaPath,'utf8'));
    const catalogue=JSON.parse(fs.readFileSync(prevPath,'utf8'));
    const archivedV501=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue-v5.0.1.json'),'utf8'));
    assert.equal(catalogue.version,'5.0.2');
    assert.equal(archivedV501.version,'5.0.1','replaced v5.0.1 extract is archived');
    assert.equal(after.aaVersionV502,'5.0.2');
    assert.equal(after.benchmarks['aa-intelligence-5.0.2'].version,'5.0.2');
    assert.deepEqual(after.modelScoresV501,seededMeta.modelScoresV501,'v5.0.1 map stays intact');
    const v502=after.modelScoresV502;
    assert.ok(v502,'v5.0.2 score map is written');
    assert.ok(Object.values(v502).every(r=>r.version==='5.0.2'));
    // Recovery fix (catalogue-aa.py lines 229-236): unmatched -> scored restores v4.3.2 match/note or defaults to variant/''.
    assert.equal(v502['gpt-5.6-sol'].score,35);
    assert.equal(v502['gpt-5.6-sol'].resolvedSlug,'gpt-5-6-sol--max');
    assert.equal(v502['gpt-5.6-sol'].match,seededMeta.modelScoresV432['gpt-5.6-sol'].match);
    assert.equal(v502['gpt-5.6-sol'].note,seededMeta.modelScoresV432['gpt-5.6-sol'].note);
    assert.equal(v502['synthetic-v502-recovered'].score,41);
    assert.equal(v502['synthetic-v502-recovered'].match,'variant');
    assert.equal(v502['synthetic-v502-recovered'].note,'');
    // Unscored slot remains an explicit unmatched gap.
    assert.equal(v502['kimi-k2.5'].score,null);
    assert.equal(v502['kimi-k2.5'].match,'unmatched');
    assert.ok(after.aaV502Unmatched.includes('kimi-k2.5'));
  }finally{
    fs.rmSync(tmpFixtures,{recursive:true,force:true});
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
});
