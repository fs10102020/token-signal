"""Extract AA's public leaderboard payload; preserve variants and provenance.
Usage: python scripts/catalogue-aa.py [saved-leaderboard.html] --version 4.3.2
Refreshes catalogue only. Reviewed model mappings remain explicit in meta.json.
Preserves the previous catalogue as aa-catalogue-v<old>.json before replacing.
Never fuzzy-matches a new release: only previously reviewed slugs are refreshed.

The reviewed --version flag is required and must agree with the version named by
AA's methodology page (live by default, or a saved page passed with
--methodology for offline/fixture runs). The leaderboard's old "Updated to
Intelligence Index" banner is no longer required or trusted. A successful
refresh writes catalogue-adoption.json as an adoption receipt (next to the
catalogue, or to --receipt).
"""
import argparse,datetime,hashlib,json,pathlib,re,shutil,urllib.request
root=pathlib.Path(__file__).resolve().parents[1]
url='https://artificialanalysis.ai/leaderboards/models'
methodology_url='https://artificialanalysis.ai/methodology/intelligence-benchmarking'
supported=('4.2','4.3','4.3.2','5.0')

def sha256_text(text):
  return hashlib.sha256(text.encode()).hexdigest()

def read_source(ref):
  if ref.startswith(('http://','https://')):
    return urllib.request.urlopen(ref,timeout=30).read().decode(errors='ignore')
  return pathlib.Path(ref).read_text()

def methodology_version(raw):
  # The live methodology page names the current revision in its heading, e.g.
  # <h3 ...>Artificial Analysis Intelligence Index v4.3.2</h3>. The leaderboard
  # itself no longer carries a version banner, so methodology is authoritative.
  for pattern in (r'<h[1-3][^>]*>\s*Artificial Analysis Intelligence Index v([0-9]+(?:\.[0-9]+)*)',
                  r'Artificial Analysis Intelligence Index v([0-9]+(?:\.[0-9]+)*)',
                  r'Intelligence Index v([0-9]+(?:\.[0-9]+)*)'):
    match=re.search(pattern,raw)
    if match:
      return match.group(1)
  return None

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('html',nargs='?')
parser.add_argument('--version',help='Reviewed AA index version: 4.2, 4.3, 4.3.2 or 5.0')
parser.add_argument('--methodology',help='Saved methodology page (path or URL) used to verify the index version; defaults to the live AA methodology page')
parser.add_argument('--out-dir',help='Isolated data directory for fixture tests; defaults to ./data')
parser.add_argument('--receipt',help='Adoption receipt path; defaults to <out-dir>/catalogue-adoption.json')
args=parser.parse_args()
version_arg=args.version
data_dir=pathlib.Path(args.out_dir).resolve() if args.out_dir else root/'data'
html_arg=args.html
if not version_arg:
  raise ValueError('Pass --version after review (4.2, 4.3, 4.3.2 or 5.0); the AA methodology page must confirm it')
want=version_arg
if want not in supported:
  raise ValueError(f'Unsupported AA index version v{want}; review catalogue mappings before updating')
methodology_ref=args.methodology or methodology_url
methodology_raw=read_source(methodology_ref)
method_version=methodology_version(methodology_raw)
if not method_version:
  raise ValueError(f'AA methodology version cannot be verified from {methodology_ref}; review mappings before updating')
if want!=method_version:
  raise ValueError(f'Requested v{want} but the AA methodology identifies v{method_version}; refusing to mix scales')
raw=pathlib.Path(html_arg).read_text() if html_arg else urllib.request.urlopen(url, timeout=30).read().decode(errors='ignore')
banner=re.search(r'Updated to Intelligence Index v([0-9.]+):',raw)
banner_version=banner.group(1) if banner else None
flight=[]
for s in re.findall(r'<script[^>]*>(.*?)</script>',raw,re.S):
  if s.startswith('self.__next_f.push('):
    try:
      flight.append(json.loads(s[len('self.__next_f.push('):-1])[1])
    except (ValueError,IndexError):pass
s=''.join(flight);decoder=json.JSONDecoder();records={}
for m in re.finditer(r'\{"',s):
  try:o,_=decoder.raw_decode(s[m.start():])
  except ValueError:continue
  if not isinstance(o,dict) or not all(k in o for k in ['name','slug','intelligenceIndex','modelCreatorName']):continue
  score=o['intelligenceIndex']
  records[o['slug']]={'name':o['name'],'slug':o['slug'],'score':None if score is None else round(score),'rawScore':score,'estimated':o.get('intelligenceIndexIsEstimated',False),'version':want,'company':o['modelCreatorName'],'color':o.get('modelCreatorColor'),'logo':o.get('modelCreatorLogo'),'reasoning':o.get('isReasoning'),'source':'https://artificialanalysis.ai/models/'+o['slug']}
if len(records)<100:raise ValueError('Unexpected catalogue schema; refusing to replace snapshot')
result={'source':url,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'htmlSha256':sha256_text(raw),'version':want,'models':sorted(records.values(),key=lambda x:x['name'])}
if want in ('4.3.2','5.0'):
  result['methodology']=methodology_url
  result['methodologyVersion']=method_version
  result['methodologySha256']=sha256_text(methodology_raw)
  result['note']=('AA labels the leaderboard v4.3 while its current methodology identifies the v4.3.2 revision.' if want=='4.3.2'
    else 'AA labels the leaderboard v5.0 from the 2026-10-27 index revision; the embedded payload lists a subset of AA\'s models, scored and unscored.')
# Preserve previous catalogue before replacing, and record what it was for the receipt.
prev_path=data_dir/'aa-catalogue.json'
previous=None
try:
  prev_raw=prev_path.read_bytes()
  prev=json.loads(prev_raw)
  previous={'version':prev.get('version'),'sha256':hashlib.sha256(prev_raw).hexdigest()}
  if prev.get('version')!=want:
    shutil.copyfile(prev_path, data_dir/f"aa-catalogue-v{prev.get('version')}.json")
except FileNotFoundError:
  pass
(prev_path).write_text(json.dumps(result,indent=2)+'\n')
catalogue_text=prev_path.read_text()
print(len(records),'catalogued variants v'+want)
# Refresh only previously reviewed mappings by exact AA slug. Never fuzzy-match a new release.
meta_path=data_dir/'meta.json'
meta=json.loads(meta_path.read_text())
target_key={'4.3.2':'modelScoresV432','4.3':'modelScoresV43','4.2':'modelScores','5.0':'modelScoresV5'}[want]
target=meta.get(target_key,{})
if want=='4.3.2' and not target:
  target={key:{**match,'version':'4.3.2'} for key,match in meta.get('modelScoresV43',{}).items()}
# A new index version starts from the previous reviewed slot set: the slugs are
# the same models, only the scale changed. Reviewed v5-only entries added by
# hand (new plan models) survive the seed.
if want=='5.0':
  seeded={key:{**match,'version':'5.0'} for key,match in meta.get('modelScoresV432',{}).items()}
  seeded.update(target)
  target=seeded
refreshed=0;unmatched=[];changes=[]
for model,match in target.items():
  fresh=records.get(match.get('slug')) if match.get('slug') else None
  # A v5 score is the only admissible value: an unscored upstream row must not
  # borrow the v4.x number, so the lookup fails instead of refreshing.
  if fresh is not None and (want!='5.0' or fresh['score'] is not None):
    # The public payload now uses /img/logos paths; the static site only serves bundled assets.
    archived=meta.get('modelScoresV43',{}).get(model,{})
    candidates=[match.get('logo'),archived.get('logo'),meta.get('companies',{}).get(fresh['company'],{}).get('logo')]
    logo=next((name for name in candidates if name and (root/'assets'/name).is_file()),None)
    changed={field:[match.get(field),fresh.get(field)] for field in ('name','score','rawScore') if match.get(field)!=fresh.get(field)}
    if changed:changes.append({'model':model,**changed})
    # Re-stamp provenance at refresh time: these values were just re-verified
    # against the live payload, so a refreshed mapping never keeps a stale
    # verification date (single source for modelScoresV432 stamps).
    target[model]={**match,**fresh,'logo':logo,'checkedAt':result['retrievedAt'][:10],'sourceCommit':meta.get('commit')}
    refreshed+=1
  else:
    unmatched.append(model)
    if want=='5.0':
      # Keep the reviewed slot (slug, note, source) but record the gap instead
      # of a score: missing stays missing across index versions.
      target[model]={**match,'score':None,'rawScore':None,'version':'5.0','match':'unmatched',
        'note':'No Artificial Analysis Intelligence Index v5 score is published for this configuration; the v4.x score is not carried across index versions.',
        'checkedAt':result['retrievedAt'][:10]}
meta[target_key]=target
if want=='4.3.2':
  meta['aaVersionV432']='4.3.2';meta['aaDateV432']=result['retrievedAt'][:10];meta['aaCatalogueV432Count']=len(records)
  meta.setdefault('benchmarks',{})['aa-intelligence-4.3.2']={'label':'AA Intelligence v4.3.2','short':'v4.3.2','version':'4.3.2','date':meta['aaDateV432'],'count':len(records),'kind':'intelligence','methodology':methodology_url}
elif want=='5.0':
  meta['aaVersionV5']='5.0';meta['aaDateV5']=result['retrievedAt'][:10];meta['aaCatalogueV5Count']=len(records)
  meta['aaV5Unmatched']=sorted(unmatched)
  meta.setdefault('benchmarks',{})['aa-intelligence-5.0']={'label':'AA Intelligence v5.0','short':'v5.0','version':'5.0','date':meta['aaDateV5'],'count':len(records),'kind':'intelligence','methodology':methodology_url}
elif want=='4.3':
  meta['aaVersionV43']='4.3';meta['aaDateV43']=result['retrievedAt'][:10];meta['aaCatalogueV43Count']=len(records)
  meta.setdefault('benchmarks',{})['aa-intelligence-4.3']={'label':'AA Intelligence v4.3','short':'v4.3','version':'4.3','date':meta['aaDateV43'],'count':len(records),'kind':'intelligence'}
else:
  meta['aaVersion']='4.2';meta['aaDateV42']=result['retrievedAt'][:10];meta['aaCatalogueV42Count']=len(records)
meta_path.write_text(json.dumps(meta,indent=2)+'\n')
meta_text=meta_path.read_text()
receipt_path=pathlib.Path(args.receipt) if args.receipt else data_dir/'catalogue-adoption.json'
receipt={
  'action':'aa-catalogue-refresh',
  'generatedAt':result['retrievedAt'],
  'version':want,
  'source':url,
  'sourceKind':'saved' if html_arg else 'live',
  'inputName':pathlib.Path(html_arg).name if html_arg else None,
  'inputSha256':result['htmlSha256'],
  'leaderboardBannerVersion':banner_version,
  'methodology':{'source':methodology_ref,'version':method_version,'sha256':sha256_text(methodology_raw)},
  'previous':previous,
  'catalogue':{'file':'aa-catalogue.json','sha256':sha256_text(catalogue_text),'variants':len(records),'reviewed':len(target),'refreshed':refreshed,'unmatched':unmatched,'changed':changes},
  'meta':{'file':'meta.json','sha256':sha256_text(meta_text),'target':target_key},
}
receipt_path.write_text(json.dumps(receipt,indent=2)+'\n')
print(f'{refreshed}/{len(target)} reviewed mappings refreshed; receipt {receipt_path}')
