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
model_page_url='https://artificialanalysis.ai/models/'
methodology_url='https://artificialanalysis.ai/methodology/intelligence-benchmarking'
supported=('4.2','4.3','4.3.2','5.0','5.0.1','5.0.2')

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
parser.add_argument('--version',help='Reviewed AA index version: 4.2, 4.3, 4.3.2, 5.0, 5.0.1 or 5.0.2')
parser.add_argument('--methodology',help='Saved methodology page (path or URL) used to verify the index version; defaults to the live AA methodology page')
parser.add_argument('--out-dir',help='Isolated data directory for fixture tests; defaults to ./data')
parser.add_argument('--receipt',help='Adoption receipt path; defaults to <out-dir>/catalogue-adoption.json')
parser.add_argument('--allow-older',action='store_true',help='Re-extract a version older than the live methodology page names (saved pages only); recorded in the receipt')
parser.add_argument('--model-pages',action='store_true',help='Resolve a reviewed slot the leaderboard payload omits by fetching that model page; records the source per slot')
parser.add_argument('--page-dir',help='Directory of saved model pages (<slug>.html plus an optional index.json of canonical slugs) used instead of a live fetch')
args=parser.parse_args()
version_arg=args.version
data_dir=pathlib.Path(args.out_dir).resolve() if args.out_dir else root/'data'
html_arg=args.html
if not version_arg:
  raise ValueError('Pass --version after review (4.2, 4.3, 4.3.2, 5.0, 5.0.1 or 5.0.2); the AA methodology page must confirm it')
want=version_arg
if want not in supported:
  raise ValueError(f'Unsupported AA index version v{want}; review catalogue mappings before updating')
methodology_ref=args.methodology or methodology_url
methodology_raw=read_source(methodology_ref)
method_version=methodology_version(methodology_raw)
if not method_version:
  raise ValueError(f'AA methodology version cannot be verified from {methodology_ref}; review mappings before updating')
methodology_override=None
if want!=method_version:
  def vtuple(value):return tuple(int(part) for part in value.split('.'))
  # A patch release moves the live page forward and strands every archived extract.
  # Falling back is explicit, saved-page-only and one-directional: a reviewed
  # re-extraction of an older version, never a guess at a newer one.
  if not (args.allow_older and html_arg and vtuple(want)<vtuple(method_version)):
    raise ValueError(f'Requested v{want} but the AA methodology identifies v{method_version}; refusing to mix scales')
  methodology_override=f'reviewed re-extraction of v{want} from a saved page while AA publishes v{method_version}'
raw=pathlib.Path(html_arg).read_text() if html_arg else urllib.request.urlopen(url, timeout=30).read().decode(errors='ignore')
banner=re.search(r'Updated to Intelligence Index v([0-9.]+):',raw)
banner_version=banner.group(1) if banner else None
def kebab(text):
  return re.sub(r'[^a-z0-9]+','-',str(text).strip().lower()).strip('-')
def payload_records(raw_text):
  # Both payload generations are accepted. The older one keys a configuration by
  # its own `slug`. From the 2026-11 revision a record carries the family under
  # `release.slug` and the effort variant in `suffix`, so the configuration key
  # is synthesized as <family>--<suffix> and the (family, suffix) pair is
  # indexed separately for deterministic reviewed-slot resolution.
  flown=[]
  for script in re.findall(r'<script[^>]*>(.*?)</script>',raw_text,re.S):
    if script.startswith('self.__next_f.push('):
      try:flown.append(json.loads(script[len('self.__next_f.push('):-1])[1])
      except (ValueError,IndexError):pass
  text=''.join(flown);dec=json.JSONDecoder();found={};family_index={}
  for m in re.finditer(r'\{"',text):
    try:o,_=dec.raw_decode(text[m.start():])
    except ValueError:continue
    if not isinstance(o,dict) or 'intelligenceIndex' not in o or not o.get('name'):continue
    creator=o.get('creator') if isinstance(o.get('creator'),dict) else {}
    company=o.get('modelCreatorName') or creator.get('name') or (o.get('creator') if isinstance(o.get('creator'),str) else None)
    if not company:continue
    score=o['intelligenceIndex']
    slug=o.get('slug') if isinstance(o.get('slug'),str) and o.get('slug') else None
    family=None;suffix=None
    release=o.get('release')
    if not slug and isinstance(release,dict) and isinstance(release.get('slug'),str) and release['slug']:
      family=release['slug']
      suffix=o.get('suffix')
      suffix=None if suffix in (None,'','None') else str(suffix).strip()
      slug=family if not suffix else f'{family}--{kebab(suffix)}'
    if not slug:continue
    page_slug=family or slug
    found[slug]={'name':o['name'],'slug':slug,'familySlug':family,'suffix':suffix,'score':None if score is None else round(score),'rawScore':score,'estimated':o.get('intelligenceIndexIsEstimated',False),'version':want,'company':company,'color':o.get('modelCreatorColor') or creator.get('color'),'logo':o.get('modelCreatorLogo') or creator.get('logo'),'reasoning':o.get('isReasoning'),'deprecatedTo':release.get('deprecatedTo') if isinstance(release,dict) else None,'source':'https://artificialanalysis.ai/models/'+page_slug}
    if family and suffix:family_index[(family,suffix)]=found[slug]
  return found,family_index
records,by_family=payload_records(raw)
if len(records)<100:raise ValueError('Unexpected catalogue schema; refusing to replace snapshot')
def resolve(match,index=None,family_index=None):
  # Exact reviewed slug first, then the reviewed name's own effort suffix on the
  # same family. Never a prefix, rename or neighbour match: claude-opus-5 is a
  # different model from claude-opus-5-5 and must stay its own slot.
  index=records if index is None else index
  family_index=by_family if family_index is None else family_index
  slug=match.get('slug')
  if not slug:return None
  if slug in index:return index[slug]
  paren=re.search(r'\(([^()]*)\)\s*$',match.get('name') or '')
  return family_index.get((slug,paren.group(1).strip())) if paren else None
page_cache={};page_failures=[];pages_not_saved=[]
page_index={}
if args.page_dir:
  index_path=pathlib.Path(args.page_dir)/'index.json'
  if index_path.is_file():page_index=json.loads(index_path.read_text())
def read_page(slug):
  entry=page_index.get(slug) or {}
  name=entry.get('file') or f'{slug}.html'
  path=pathlib.Path(args.page_dir)/name
  if not path.is_file():raise FileNotFoundError(f'{path} not saved')
  found,family_index=payload_records(path.read_text(errors='ignore'))
  return found,family_index,entry.get('effectiveSlug')
def resolve_model_page(match):
  # The leaderboard payload lists only AA's current generation, while a
  # superseded model's own page still publishes its score. Resolving from a page
  # is opt-in (--page-dir / --model-pages) so a live refresh can tell "not
  # scored" apart from "not listed any more" instead of recording a false gap.
  slug=match.get('slug')
  if not slug:return None
  if slug not in page_cache:
    try:
      if args.page_dir:
        page_cache[slug]=read_page(slug)
      else:
        request=urllib.request.Request(model_page_url+slug,headers={'User-Agent':'Mozilla/5.0'})
        found,family_index=payload_records(urllib.request.urlopen(request,timeout=30).read().decode(errors='ignore'))
        page_cache[slug]=(found,family_index,None)
    except Exception as error:
      page_cache[slug]=({},{},None)
      # A page that was simply not saved is a coverage gap, not a failure: it is
      # counted, while a parse or network error is recorded verbatim.
      if isinstance(error,FileNotFoundError):pages_not_saved.append(slug)
      else:page_failures.append({'slug':slug,'error':f'{type(error).__name__}: {error}'})
  found,family_index,canonical=page_cache[slug]
  hit=resolve(match,found,family_index)
  if hit is None and canonical:
    # AA answered the reviewed slug with a redirect: the page's own records carry
    # the canonical slug, and adopting that name is what makes the next refresh
    # exact. The receipt lists the rename under `changed`.
    hit=resolve({**match,'slug':canonical},found,family_index)
  return hit
result={'source':url,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'htmlSha256':sha256_text(raw),'version':want,'models':sorted(records.values(),key=lambda x:x['name'])}
if want in ('4.3.2','5.0','5.0.1','5.0.2'):
  result['methodology']=methodology_url
  result['methodologyVersion']=method_version
  result['methodologySha256']=sha256_text(methodology_raw)
  result['note']=('AA labels the leaderboard v4.3 while its current methodology identifies the v4.3.2 revision.' if want=='4.3.2'
    else 'AA labels the leaderboard v5.0.2 from the 2026-12 index revision. Model records carry release.slug plus an effort suffix, so configuration keys are synthesized as <family>--<suffix>; the embedded payload lists a subset of AA\'s models, scored and unscored.' if want=='5.0.2'
    else 'AA labels the leaderboard v5.0.1 from the 2026-11 index revision. Model records now carry release.slug plus an effort suffix instead of a per-configuration slug, so configuration keys are synthesized as <family>--<suffix>; the embedded payload lists a subset of AA\'s models, scored and unscored.' if want=='5.0.1'
    else 'AA labels the leaderboard v5.0 from the 2026-10-27 index revision; the embedded payload lists a subset of AA\'s models, scored and unscored.')
if methodology_override:result['methodologyOverride']=methodology_override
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
target_key={'4.3.2':'modelScoresV432','4.3':'modelScoresV43','4.2':'modelScores','5.0':'modelScoresV5','5.0.1':'modelScoresV501','5.0.2':'modelScoresV502'}[want]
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
# v5.0.1 and v5.0.2 are patch revisions of the same evaluation set, so each
# seeds from the immediately preceding v5.x map: a gap stays a gap.
if want in ('5.0.1','5.0.2'):
  prev_key='modelScoresV5' if want=='5.0.1' else 'modelScoresV501'
  seeded={key:{**match,'version':want} for key,match in meta.get(prev_key,{}).items()}
  seeded.update(target)
  target=seeded
refreshed=0;unmatched=[];changes=[]
for model,match in target.items():
  fresh=resolve(match)
  resolved_from='leaderboard payload'
  if fresh is None and (args.model_pages or args.page_dir):
    fresh=resolve_model_page(match)
    resolved_from='model page'
  # A v5 score is the only admissible value: an unscored upstream row must not
  # borrow the v4.x number, so the lookup fails instead of refreshing.
  if fresh is not None and (want not in ('5.0','5.0.1','5.0.2') or fresh['score'] is not None):
    # The public payload now uses /img/logos paths; the static site only serves bundled assets.
    archived=meta.get('modelScoresV43',{}).get(model,{})
    candidates=[match.get('logo'),archived.get('logo'),meta.get('companies',{}).get(fresh['company'],{}).get('logo')]
    logo=next((name for name in candidates if name and (root/'assets'/name).is_file()),None)
    # The reviewed `slug` is the slot's stable identity across index versions, so
    # a refresh never rewrites it: the exact payload key it resolved to is
    # recorded as `resolvedSlug`, which is how a rename (step-5 -> step-5-preview)
    # stays visible without churning every slot on every refresh.
    merged={**match,**{key:value for key,value in fresh.items() if key!='slug'},'resolvedSlug':fresh['slug'],'resolvedVia':resolved_from,'logo':logo,'checkedAt':result['retrievedAt'][:10],'sourceCommit':meta.get('commit')}
    if match.get('match')=='unmatched' and fresh.get('score') is not None:
      v432_prev=meta.get('modelScoresV432',{}).get(model)
      if v432_prev and v432_prev.get('match')!='unmatched':
        merged['match']=v432_prev['match']
        merged['note']=v432_prev.get('note','')
      else:
        merged['match']='variant'
        merged['note']=''
    changed={field:[match.get(field),merged.get(field)] for field in ('name','score','rawScore','resolvedSlug') if match.get(field)!=merged.get(field)}
    if changed:changes.append({'model':model,**changed})
    # Re-stamp provenance at refresh time: these values were just re-verified
    # against the live payload, so a refreshed mapping never keeps a stale
    # verification date (single source for modelScoresV432 stamps).
    target[model]=merged
    refreshed+=1
  else:
    unmatched.append(model)
    if want in ('5.0','5.0.1','5.0.2'):
      # Keep the reviewed slot (slug, note, source) but record the gap instead
      # of a score: missing stays missing across index versions.
      target[model]={**match,'score':None,'rawScore':None,'version':want,'match':'unmatched',
        'note':f'No Artificial Analysis Intelligence Index v{want} score is published for this configuration; the v4.x score is not carried across index versions.',
        'checkedAt':result['retrievedAt'][:10]}
meta[target_key]=target
if want=='4.3.2':
  meta['aaVersionV432']='4.3.2';meta['aaDateV432']=result['retrievedAt'][:10];meta['aaCatalogueV432Count']=len(records)
  meta.setdefault('benchmarks',{})['aa-intelligence-4.3.2']={'label':'AA Intelligence v4.3.2','short':'v4.3.2','version':'4.3.2','date':meta['aaDateV432'],'count':len(records),'kind':'intelligence','methodology':methodology_url}
elif want=='5.0':
  meta['aaVersionV5']='5.0';meta['aaDateV5']=result['retrievedAt'][:10];meta['aaCatalogueV5Count']=len(records)
  meta['aaV5Unmatched']=sorted(unmatched)
  meta.setdefault('benchmarks',{})['aa-intelligence-5.0']={'label':'AA Intelligence v5.0','short':'v5.0','version':'5.0','date':meta['aaDateV5'],'count':len(records),'kind':'intelligence','methodology':methodology_url}
elif want=='5.0.1':
  meta['aaVersionV501']='5.0.1';meta['aaDateV501']=result['retrievedAt'][:10];meta['aaCatalogueV501Count']=len(records)
  meta['aaV501Unmatched']=sorted(unmatched)
  meta.setdefault('benchmarks',{})['aa-intelligence-5.0.1']={'label':'AA Intelligence v5.0.1','short':'v5.0.1','version':'5.0.1','date':meta['aaDateV501'],'count':len(records),'kind':'intelligence','methodology':methodology_url}
elif want=='5.0.2':
  meta['aaVersionV502']='5.0.2';meta['aaDateV502']=result['retrievedAt'][:10];meta['aaCatalogueV502Count']=len(records)
  meta['aaV502Unmatched']=sorted(unmatched)
  meta.setdefault('benchmarks',{})['aa-intelligence-5.0.2']={'label':'AA Intelligence v5.0.2','short':'v5.0.2','version':'5.0.2','date':meta['aaDateV502'],'count':len(records),'kind':'intelligence','methodology':methodology_url}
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
  'methodologyOverride':methodology_override,
  'modelPages':{'requested':len(page_cache),'resolved':sum(1 for value in page_cache.values() if value[0]),'notSaved':len(pages_not_saved),'failures':page_failures},
  'previous':previous,
  'catalogue':{'file':'aa-catalogue.json','sha256':sha256_text(catalogue_text),'variants':len(records),'reviewed':len(target),'refreshed':refreshed,'unmatched':unmatched,'changed':changes},
  'meta':{'file':'meta.json','sha256':sha256_text(meta_text),'target':target_key},
}
receipt_path.write_text(json.dumps(receipt,indent=2)+'\n')
print(f'{refreshed}/{len(target)} reviewed mappings refreshed; receipt {receipt_path}')
