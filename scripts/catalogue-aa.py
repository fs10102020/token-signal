"""Extract AA's public leaderboard payload; preserve variants and provenance.
Usage: python scripts/catalogue-aa.py [saved-leaderboard.html] [--version 4.3]
Refreshes catalogue only. Reviewed model mappings remain explicit in meta.json.
Preserves the previous catalogue as aa-catalogue-v<old>.json before replacing.
Never fuzzy-matches a new release: only previously reviewed slugs are refreshed.
"""
import argparse,json,re,sys,urllib.request,datetime,pathlib,shutil
root=pathlib.Path(__file__).resolve().parents[1]
url='https://artificialanalysis.ai/leaderboards/models'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('html',nargs='?')
parser.add_argument('--version',choices=['4.2','4.3'])
args=parser.parse_args()
version_arg=args.version
html_arg=args.html
raw=pathlib.Path(html_arg).read_text() if html_arg else urllib.request.urlopen(url, timeout=30).read().decode(errors='ignore')
mver=re.search(r'Updated to Intelligence Index v([0-9.]+):',raw)
found=mver.group(1) if mver else None
want=version_arg or found
if not found or not want or want not in ('4.2','4.3'):
  raise ValueError(f'AA index version cannot be verified (found={found!r}); review mappings before updating')
if found and want!=found:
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
result={'source':url,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'version':want,'models':sorted(records.values(),key=lambda x:x['name'])}
# Preserve previous catalogue before replacing.
prev_path=root/'data/aa-catalogue.json'
try:
  prev=json.loads(prev_path.read_text())
  if prev.get('version')!=want:
    shutil.copyfile(prev_path, root/f"data/aa-catalogue-v{prev.get('version')}.json")
except FileNotFoundError:
  pass
(prev_path).write_text(json.dumps(result,indent=2)+'\n')
print(len(records),'catalogued variants v'+want)
# Refresh only previously reviewed mappings by exact AA slug. Never fuzzy-match a new release.
meta_path=root/'data/meta.json'
meta=json.loads(meta_path.read_text())
target_key='modelScoresV43' if want=='4.3' else 'modelScores'
target=meta.get(target_key,{})
for model,match in target.items():
  if match.get('slug') in records:
    target[model]={**match,**records[match['slug']]}
meta[target_key]=target
if want=='4.3':
  meta['aaVersionV43']='4.3';meta['aaDateV43']=result['retrievedAt'][:10];meta['aaCatalogueV43Count']=len(records)
  meta.setdefault('benchmarks',{})['aa-intelligence-4.3']={'label':'AA Intelligence v4.3','short':'v4.3','version':'4.3','date':meta['aaDateV43'],'count':len(records),'kind':'intelligence'}
else:
  meta['aaVersion']='4.2';meta['aaDateV42']=result['retrievedAt'][:10];meta['aaCatalogueV42Count']=len(records)
meta_path.write_text(json.dumps(meta,indent=2)+'\n')
