// Saved-fixture tests for the Artificial Analysis catalogue parser. The parser
// runs against an isolated --out-dir so adopted files can never be modified.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const fixtures=path.join(root,'tests','fixtures');
const renamedKey=fs.readFileSync(path.join(fixtures,'renamed-model.txt'),'utf8').trim().split('\n')[0];

function isolatedDataDir(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ts-catalogue-'));
  for(const name of ['meta.json','aa-catalogue.json','aa-catalogue-v4.3.json','aa-catalogue-v4.2.json']){
    const from=path.join(root,'data',name);
    if(fs.existsSync(from))fs.copyFileSync(from,path.join(dir,name));
  }
  return dir;
}
function runParser(fixture,dataDir,version='4.2'){
  return spawnSync('python3',['scripts/catalogue-aa.py',path.join(fixtures,fixture),'--version',version,'--out-dir',dataDir],{cwd:root,encoding:'utf8'});
}

test('AA parser refuses partial leaderboards instead of replacing the snapshot',()=>{
  const dataDir=isolatedDataDir();
  const before=fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8');
  const result=runParser('aa-partial.html',dataDir);
  assert.notEqual(result.status,0,'partial page must fail');
  assert.match(result.stderr,/Unexpected catalogue schema/);
  assert.equal(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'),before,'catalogue must be untouched');
});

test('AA parser refuses a page whose index version cannot be verified',()=>{
  const dataDir=isolatedDataDir();
  const result=runParser('aa-no-marker.html',dataDir);
  assert.notEqual(result.status,0,'missing marker must fail');
  assert.match(result.stderr,/cannot be verified/);
});

test('AA parser refreshes reviewed slugs, skips malformed records and never fuzzy-matches renames',()=>{
  const dataDir=isolatedDataDir();
  const before=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
  const result=runParser('aa-renamed.html',dataDir);
  assert.equal(result.status,0,result.stderr);
  const catalogue=JSON.parse(fs.readFileSync(path.join(dataDir,'aa-catalogue.json'),'utf8'));
  const after=JSON.parse(fs.readFileSync(path.join(dataDir,'meta.json'),'utf8'));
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
});
