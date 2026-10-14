"""Extract AA's public leaderboard payload; preserve variants and provenance.
Usage: python scripts/catalogue-aa.py [saved-leaderboard.html] [--version 4.3.2]
Refreshes catalogue only. Reviewed model mappings remain explicit in meta.json.
Preserves the previous catalogue as aa-catalogue-v<old>.json before replacing.
Never fuzzy-matches a new release: only previously reviewed slugs are refreshed.
"""
import argparse,json,re,sys,urllib.request,datetime,pathlib,shutil,hashlib
root=pathlib.Path(__file__).resolve().parents[1]
url='https://artificialanalysis.ai/leaderboards/models'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('html',nargs='?')
parser.add_argument('--version',choices=['4.2','4.3','4.3.2'])
parser.add_argument('--out-dir',help='Isolated data directory for fixture tests; defaults to ./data')
args=parser.parse_args()
version_arg=args.version
data_dir=pathlib.Path(args.out_dir).resolve() if args.out_dir else root/'data'
html_arg=args.html
raw=pathlib.Path(html_arg).read_text() if html_arg else urllib.request.urlopen(url, timeout=30).read().decode(errors='ignore')
mver=re.search(r'Updated to Intelligence Index v([0-9.]+):',raw)
found=mver.group(1) if mver else None
if not version_arg and found=='4.3':
  raise ValueError('The leaderboard says v4.3 but the methodology may be newer; pass --version after review')
want=version_arg or found
if not found or not want or want not in ('4.2','4.3','4.3.2'):
  raise ValueError(f'AA index version cannot be verified (found={found!r}); review mappings before updating')
if want=='4.3.2':
  # The leaderboard tooltip still names the 4.3 family; AA's methodology identifies its current revision.
  methodology='https://artificialanalysis.ai/methodology/intelligence-benchmarking'
  method=urllib.request.urlopen(methodology,timeout=30).read().decode(errors='ignore')
  if found not in ('4.3','4.3.2') or 'Version 4.3.2' not in method:
    raise ValueError('Cannot verify that the current v4.3 leaderboard uses the v4.3.2 methodology')
elif found and want!=found:
  raise ValueError(f'Requested v{want} but live page is v{found}; refusing to mix scales')
flight=[]
for s in re.findall(r'<script[^>]*>(.*?)</script>',raw,re.S):
  if s.startswith('self.__next_f.push('):
    try: flight.append(json.loads(s[len('self.__next_f.push('):-1])[1])
    except (ValueError,IndexError):pass
s=''.join(flight);decoder=json.JSONDecoder();records={}
for m in re.finditer(r'\{"',s):
  try:o,_=decoder.raw_decode(s[m.start():])
  except ValueError:continue
  if not isinstance(o,dict) or not all(k in o for k in ['name','slug','intelligenceIndex','modelCreatorName']):continue
  score=o['intelligenceIndex']
  records[o['slug']]={'name':o['name'],'slug':o['slug'],'score':None if score is None else round(score),'rawScore':score,'estimated':o.get('intelligenceIndexIsEstimated',False),'version':want,'company':o['modelCreatorName'],'color':o.get('modelCreatorColor'),'logo':o.get('modelCreatorLogo'),'reasoning':o.get('isReasoning'),'source':'https://artificialanalysis.ai/models/'+o['slug']}
if len(records)<100:raise ValueError('Unexpected catalogue schema; refusing to replace snapshot')
result={'source':url,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'htmlSha256':hashlib.sha256(raw.encode()).hexdigest(),'version':want,'models':sorted(records.values(),key=lambda x:x['name'])}
if want=='4.3.2':
  result['methodology']=methodology
  result['note']='AA labels the leaderboard v4.3 while its current methodology identifies the v4.3.2 revision.'
# Preserve previous catalogue before replacing.
prev_path=data_dir/'aa-catalogue.json'
try:
  prev=json.loads(prev_path.read_text())
  if prev.get('version')!=want:
    shutil.copyfile(prev_path, data_dir/f"aa-catalogue-v{prev.get('version')}.json")
except FileNotFoundError:
  pass
(prev_path).write_text(json.dumps(result,indent=2)+'\n')
print(len(records),'catalogued variants v'+want)
# Refresh only previously reviewed mappings by exact AA slug. Never fuzzy-match a new release.
meta_path=data_dir/'meta.json'
meta=json.loads(meta_path.read_text())
target_key={'4.3.2':'modelScoresV432','4.3':'modelScoresV43','4.2':'modelScores'}[want]
target=meta.get(target_key,{})
if want=='4.3.2' and not target:
  target={key:{**match,'version':'4.3.2'} for key,match in meta.get('modelScoresV43',{}).items()}
for model,match in target.items():
  if match.get('slug') in records:
    fresh=records[match['slug']]
    # The public payload now uses /img/logos paths; the static site only serves bundled assets.
    archived=meta.get('modelScoresV43',{}).get(model,{})
    candidates=[match.get('logo'),archived.get('logo'),meta.get('companies',{}).get(fresh['company'],{}).get('logo')]
    logo=next((name for name in candidates if name and (root/'assets'/name).is_file()),None)
    # Re-stamp provenance at refresh time: these values were just re-verified
    # against the live payload, so a refreshed mapping never keeps a stale
    # verification date (single source for modelScoresV432 stamps).
    target[model]={**match,**fresh,'logo':logo,'checkedAt':result['retrievedAt'][:10],'sourceCommit':meta.get('commit')}
meta[target_key]=target
if want=='4.3.2':
  meta['aaVersionV432']='4.3.2';meta['aaDateV432']=result['retrievedAt'][:10];meta['aaCatalogueV432Count']=len(records)
  meta.setdefault('benchmarks',{})['aa-intelligence-4.3.2']={'label':'AA Intelligence v4.3.2','short':'v4.3.2','version':'4.3.2','date':meta['aaDateV432'],'count':len(records),'kind':'intelligence','methodology':methodology}
elif want=='4.3':
  meta['aaVersionV43']='4.3';meta['aaDateV43']=result['retrievedAt'][:10];meta['aaCatalogueV43Count']=len(records)
  meta.setdefault('benchmarks',{})['aa-intelligence-4.3']={'label':'AA Intelligence v4.3','short':'v4.3','version':'4.3','date':meta['aaDateV43'],'count':len(records),'kind':'intelligence'}
else:
  meta['aaVersion']='4.2';meta['aaDateV42']=result['retrievedAt'][:10];meta['aaCatalogueV42Count']=len(records)
meta_path.write_text(json.dumps(meta,indent=2)+'\n')
