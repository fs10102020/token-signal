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
  for(const name of ['meta.json','aa-catalogue.json','aa-catalogue-v4.3.2.json','aa-catalogue-v4.3.json','aa-catalogue-v4.2.json']){
    const from=path.join(root,'data',name);
    if(fs.existsSync(from))fs.copyFileSync(from,path.join(dir,name));
  }
  return dir;
}
function runParser(fixture,dataDir,{version='4.2',methodology='aa-methodology-4.2.html',receipt}={}){
  const args=['scripts/catalogue-aa.py',path.join(fixtures,fixture),'--out-dir',dataDir,'--methodology',path.join(fixtures,methodology)];
  if(version!==null)args.push('--version',version);
  if(receipt)args.push('--receipt',receipt);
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
