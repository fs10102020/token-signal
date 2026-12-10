import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Output-integrity test for the standalone single-file build (scripts/build-standalone.py).
// It guards the M7 corruption class:
//  1. the ESM `export ` strip must never rewrite prose inside the English i18n
//     copy (share.watchTitle / share.standalone / toast.chartNone / toast.chartRaster);
//  2. every build transformation must actually fire (no silent anchor no-ops —
//     the share() file:// guard silently never applied when its anchor drifted);
//  3. no raw `</script` may appear inside the inlined bundle, where it would
//     terminate the module script element early and split the page.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const buildScript=path.join(root,'scripts','build-standalone.py');
const python=process.env.PYTHON||'python3';
const hasPython=!spawnSync(python,['--version']).error;

// Byte-identical English strings the old mid-line `\bexport ` strip damaged.
const intact=[
  "'share.watchTitle': 'Share filters or export the watchlist'",
  'Use CSV export to share these results.',
  "'toast.chartNone': 'There is no chart to export in this view.'",
  'rasterized here; export SVG instead.',
];
const corrupted=[
  "'Share filters or the watchlist'",
  'Use CSV to share these results.',
  "'There is no chart to in this view.'",
  'rasterized here; SVG instead.',
];
const moduleMarker='<script type="module">';
const shareGuard="if(location.protocol==='file:'){toast(t('share.standalone'));return;}";

test('standalone build: prose intact, guards present, every anchor fires',{skip:hasPython?false:'python3 unavailable'},()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'standalone-build-'));
  try{
    const dest=path.join(dir,'token-signal.html');
    const built=spawnSync(python,[buildScript,dest],{cwd:root,encoding:'utf8'});
    assert.equal(built.status,0,`build failed:\n${built.stdout}${built.stderr}`);
    const out=readFileSync(dest,'utf8');

    // 1. damaged strings restored exactly once; broken variants must not ship.
    for(const s of intact)assert.equal(out.split(s).length-1,1,`expected intact string exactly once: ${s}`);
    for(const s of corrupted)assert.ok(!out.includes(s),`corrupted string shipped: ${s}`);

    // 2. script elements balance (a raw </script inside the bundle would split it).
    const opens=(out.match(/<script/gi)||[]).length;
    const closes=(out.match(/<\/script/gi)||[]).length;
    assert.equal(opens,5,'unexpected <script> element count');
    assert.equal(closes,opens,'unbalanced </script> — embedded bundle not escaped?');

    // 3. the inlined module bundle parses standalone and carries the file:// guard.
    const start=out.lastIndexOf(moduleMarker);
    assert.ok(start!==-1,'inline module script missing');
    const end=out.indexOf('</script>',start);
    assert.ok(end!==-1,'module script never closed');
    const body=out.slice(start+moduleMarker.length,end);
    assert.ok(body.length>100000,`module bundle suspiciously small (${body.length} chars)`);
    assert.ok(body.includes(shareGuard),'share() file:// guard missing (silent anchor no-op?)');
    assert.ok(body.includes("data=JSON.parse(document.getElementById('embedded-points')"),'embedded data init missing');
    assert.ok(!/<\/script/i.test(body),'raw </script inside module bundle');
    assert.ok(!/rel="modulepreload"/i.test(out),'dead modulepreload link survived in standalone HTML');
    assert.ok(!body.includes('<!--'),'raw <!-- would flip the script data state');
    assert.ok(!/^export /m.test(body),'top-level export statements survived the strip');
    assert.ok(!/^import /m.test(body),'import lines survived the strip');
    // 3b. The standalone edition has no network and no service worker, so it
    //     must inline every locale: the English core plus all eleven chunks.
    assert.ok(body.includes('const messages = {'),'the inline English dictionary is missing');
    for (const locale of ['zh-CN','es','hi','ar','bn','pt-BR','ru','ur','id','de','ja']) {
      assert.ok(body.includes(`registerLocale('${locale}', {`),`the ${locale} dictionary is missing from the standalone bundle`);
    }
    const modPath=path.join(dir,'bundle.mjs');
    writeFileSync(modPath,body);
    const check=spawnSync(process.execPath,['--check',modPath],{encoding:'utf8'});
    assert.equal(check.status,0,`bundle fails node --check:\n${check.stderr}`);

    // 4. the escape helper itself must map the hazardous sequences.
    const probe=spawnSync(python,['-c','import importlib.util,sys\n'
      +`spec=importlib.util.spec_from_file_location("bs",${JSON.stringify(buildScript)})\n`
      +'bs=importlib.util.module_from_spec(spec);spec.loader.exec_module(bs)\n'
      +'sys.stdout.write(bs.escape_inline_text("a</script>b</SCRIPT>c</style>d<!--e","script"))'],{encoding:'utf8'});
    assert.equal(probe.status,0,`escape probe failed:\n${probe.stderr}`);
    assert.equal(probe.stdout,'a<\\/script>b<\\/SCRIPT>c</style>d<\\!--e');
  }finally{
    rmSync(dir,{recursive:true,force:true});
  }
});
