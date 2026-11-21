// Canonical upstream owner. The owner was renamed FeiZhuLulu -> Fei2411 and
// GitHub redirects the retired path, so both spellings resolve; every link
// the runtime builds points at the canonical owner. The frozen downloads pack
// is the one exception: its links cite the pinned snapshot as recorded.
import {t,tokensFor,getLang,planZh,validLang,displayNumber} from './i18n.js';
export const SOURCE_REPO = 'https://github.com/Fei2411/real-api-pricing';
export const defaults = {q:'',benchmark:'aa-intelligence-5.0.1',scoreMin:'',scoreMax:'',priceMin:'',priceMax:'',provider:'all',usage:100,confidence:'all',unscored:true,special:false,unique:false,frontier:false,intro:false,scenario:'midpoint',configuration:'best',sort:'value',dir:'',api:false,bars:'efficiency',chartColors:'value',labels:'off',expanded:false,feeBand:'all',lang:'en'};
// Monthly-fee bands for the allowance views, mirroring upstream's
// config/allowance-fee-bands.json: $30/$100/$300 close their bands inclusively,
// and 'all' is the undivided view. Fees above $300 belong to no band.
export const FEE_BANDS = [
  {id:'0-30',min:0,max:30,minInclusive:true,maxInclusive:true,label:'$0–$30'},
  {id:'30-100',min:30,max:100,minInclusive:false,maxInclusive:true,label:'>$30–$100'},
  {id:'100-300',min:100,max:300,minInclusive:false,maxInclusive:true,label:'>$100–$300'},
];
export const feeBandIds = ['all',...FEE_BANDS.map(b=>b.id)];
export const MAX_Q_LENGTH = 200;
// One shared sanitizer for full or partial filter objects. URLs, stored views
// and imported view files all pass through it, so retired enum values cannot
// reach `state` through a path that skipped stateFromURL (a saved
// `labels:nearby` used to blank the select and keep writing the stale value
// back into the address bar). Unknown enum values fall back to defaults, the
// legacy `benchmark=current` alias resolves to v4.2, and `q` is capped.
const FILTER_ENUMS = {
  chartColors: ['value','company'],
  labels: ['off','frontier','floating'],
  sort: ['value','monthly','intelligence','allowance'],
  dir: ['','asc','desc'],
  confidence: ['all','medium','high'],
  bars: ['allowance','efficiency'],
  scenario: ['midpoint','peak','offpeak','all'],
  configuration: ['best','all'],
};
function normalizeProviderFilter(value){
  if(typeof value!=='string'||!value||value==='all')return defaults.provider;
  const names=[...new Set(value.split(',').map(v=>v.trim()).filter(v=>v&&v!=='all'))];
  return names.length?names.join(','):defaults.provider;
}
export function normalizeFilterValues(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
  const out={};
  for(const key of Object.keys(defaults)){
    if(!Object.prototype.hasOwnProperty.call(raw,key))continue;
    const value=raw[key];
    if(value==null)continue;
    if(key==='q'){out.q=String(value).slice(0,MAX_Q_LENGTH);continue;}
    if(key==='usage'){out.usage=Math.max(1,Math.min(100,Math.round(Number(value)||100)));continue;}
    if(key==='provider'){out.provider=normalizeProviderFilter(value);continue;}
    if(key==='benchmark'){out.benchmark=normalizeBenchmark(value==='current'?'aa-intelligence-4.2':value);continue;}
    if(key==='lang'){out.lang=validLang(value)||defaults.lang;continue;}
    if(key==='feeBand'){out.feeBand=feeBandIds.includes(value)?value:defaults.feeBand;continue;}
    if(key in FILTER_ENUMS){
      const migrated=key==='labels'&&(value==='all'||value==='nearby')?'off':value;
      out[key]=FILTER_ENUMS[key].includes(migrated)?migrated:defaults[key];
      continue;
    }
    out[key]=value;
  }
  return out;
}
export function inFeeBand(fee,band){
  if(band==null||band==='all')return true;
  const spec=FEE_BANDS.find(b=>b.id===band);
  if(!spec)return true;
  if(fee==null||fee===''||!Number.isFinite(Number(fee)))return false;
  const f=Number(fee);
  return (spec.minInclusive?f>=spec.min:f>spec.min)&&(spec.maxInclusive?f<=spec.max:f<spec.max);
}
export const feeBandLabel = band => {const spec=FEE_BANDS.find(b=>b.id===band);const key='feeband.'+(spec?spec.id:'all');const value=t(key);return value===key?'All fees':value;};
// Allowance confidence is stored as raw tokens ('high'|'medium'|'low').
// Localize known levels, but fall back to the raw value so an imported view
// carrying junk never renders the i18n key.
export const confidenceLevelLabel = level => {const raw=String(level ?? '');const key='confidence.level.'+raw;const value=t(key);return value===key?raw:value;};
// A benchmark name is UI chrome, but three of them are authored in the reviewed
// meta layer as "Code Arena · WebDev Overall" style pairs — a conjunctive
// middot the copy sweep removed from every dictionary. The meta value is still
// the best name available, so read it through a display-time rewrite rather
// than editing data/ (payload strings belong upstream). A middot separating two
// title-cased names is a comma: the same relationship, no decorative glyph.
export const uiLabel = value => typeof value==='string' ? value.replace(/\s*·\s*/g, ', ').replace(/\s*—\s*/g, ', ') : value;
// Upstream leaderboard boards bundled in data/points.json as "<board>__<field>" columns.
// Thresholds in BOARD_BENCHMARKS/BENCHMARKS are the "High score" quick-view
// presets (a UI default for scoreMin), not data claims: they carry no source
// and are not benchmark values.
export const BOARD_BENCHMARKS = {
  'board-aa-intelligence':    {board:'aa_intelligence_index', field:'aaIntel',     kind:'intelligence', metric:'Intelligence Index',   label:'AA Intelligence Index v4.3 (upstream)', short:'AA Intel',    version:'4.3', threshold:45,   source:'https://artificialanalysis.ai/leaderboards/models'},
  'board-terminal-bench-4':   {board:'terminal_bench_4',      field:'tb4',         kind:'agentic',      metric:'Resolution Rate %',    label:'Terminal-Bench 4.0',                    short:'TB 4.0',      version:'4.0', threshold:30,   source:'https://www.tbench.ai/leaderboard'},
  'board-terminal-bench-4-aa':{board:'aa_terminal_bench_4',   field:'tb4aa',       kind:'agentic',      metric:'Resolution Rate %',    label:'Terminal-Bench 4.0 (AA)',               short:'TB 4.0 (AA)', version:'4.0', threshold:30,   source:'https://artificialanalysis.ai/leaderboards/models'},
  'board-code-arena':         {board:'arena_code',            field:'arenaCode',   kind:'arena',        metric:'Arena Score',          label:'Code Arena, WebDev Overall',            short:'Code Arena',  version:'',    threshold:null, source:'https://arena.ai/leaderboard/code'},
  'board-agent-arena':        {board:'arena_agent_mode',      field:'arenaAgent',  kind:'arena',        metric:'Net Improvement %',    label:'Agent Arena, Overall',                  short:'Agent Arena', version:'',    threshold:null, source:'https://arena.ai/leaderboard/agent'},
  'board-aa-coding-agent':    {board:'aa_coding_agent_index', field:'aaCodingIdx', kind:'coding',       metric:'Coding Agent Index',   label:'AA Coding Agent Index v1.5 (upstream)', short:'Coding v1.5', version:'1.5', threshold:50,   source:'https://artificialanalysis.ai/agents/coding-agents'},
  'board-open-design-arena':  {board:'open_design_arena',     field:'openDesign',  kind:'arena',        metric:'Average task score',   label:'OpenDesign Arena, Quality',             short:'OpenDesign',  version:'',    threshold:null, source:'https://open-design.ai/zh/llm-arena-for-design/'},
  'board-deepswe-1-1':        {board:'deepswe_1_1',           field:'deepswe',     kind:'agentic',      metric:'Pass@1 %',             label:'DeepSWE v1.1',                          short:'DeepSWE',     version:'1.1', threshold:40,   source:'https://deepswe.datacurve.ai/'},
};
export const BENCHMARK_ORDER = [
  'aa-intelligence-5.0.1','aa-intelligence-5.0','aa-intelligence-4.3.2','aa-intelligence-4.3','aa-intelligence-4.2','aa-intelligence-4.1.1',
  'aa-coding-1.5','aa-coding-1.4',
  ...Object.keys(BOARD_BENCHMARKS),
];
export const BENCHMARKS = {
  'aa-intelligence-5.0.1':{score:'v501Score',variant:'v501Variant',estimated:'v501Estimated',match:'v501Match',note:'v501Note',source:'v501Source',threshold:35,label:'AA Intelligence v5.0.1',short:'v5.0.1',version:'5.0.1',kind:'intelligence'},
  'aa-intelligence-5.0':{score:'v5Score',variant:'v5Variant',estimated:'v5Estimated',match:'v5Match',note:'v5Note',source:'v5Source',threshold:35,label:'AA Intelligence v5.0',short:'v5.0',version:'5.0',kind:'intelligence'},
  'aa-intelligence-4.3.2':{score:'v432Score',variant:'v432Variant',estimated:'v432Estimated',match:'v432Match',note:'v432Note',source:'v432Source',threshold:45,label:'AA Intelligence v4.3.2',short:'v4.3.2',version:'4.3.2',kind:'intelligence'},
  'aa-intelligence-4.3':{score:'v43Score',variant:'v43Variant',estimated:'v43Estimated',match:'v43Match',note:'v43Note',source:'v43Source',threshold:45,label:'AA Intelligence v4.3',short:'v4.3',version:'4.3',kind:'intelligence'},
  'aa-intelligence-4.2':{score:'currentScore',variant:'scoreVariant',estimated:'currentEstimated',match:'scoreMatch',note:'scoreNote',source:'scoreSource',threshold:50,label:'AA Intelligence v4.2',short:'v4.2',version:'4.2',kind:'intelligence'},
  'aa-intelligence-4.1.1':{score:'archivedScore',variant:'archivedVariant',threshold:50,label:'AA Intelligence v4.1.1',short:'v4.1.1',version:'4.1.1',kind:'intelligence'},
  'aa-coding-1.5':{score:'codingV15Score',variant:'codingV15Variant',source:'codingV15Source',estimated:'codingV15Estimated',match:'codingV15Match',note:'codingV15Note',threshold:50,label:'AA Coding Agent v1.5',short:'Coding v1.5',version:'1.5',kind:'coding'},
  'aa-coding-1.4':{score:'codingScore',variant:'codingVariant',source:'codingSource',estimated:'codingEstimated',match:'codingMatch',note:'codingNote',threshold:50,label:'AA Coding Agent v1.4',short:'Coding v1.4',version:'1.4',kind:'coding'}
};
for (const [key, cfg] of Object.entries(BOARD_BENCHMARKS)) {
  BENCHMARKS[key] = {
    score: cfg.field + 'Score', variant: cfg.field + 'Variant', estimated: cfg.field + 'Estimated',
    selfReported: cfg.field + 'SelfReported', match: cfg.field + 'Match', note: cfg.field + 'Note',
    source: cfg.field + 'Source', threshold: cfg.threshold, label: cfg.label, short: cfg.short,
    version: cfg.version, kind: cfg.kind, board: cfg.board, metric: cfg.metric,
  };
}
export function benchmarkInfo(meta,b){
  const key=normalizeBenchmark(b);
  const def=BENCHMARKS[key]||{};
  const m=(meta&&meta.benchmarks&&meta.benchmarks[key])||{};
  return {
    id: key,
    key,
    label: uiLabel(m.label)||def.label||'Benchmark',
    date:m.date||def.date||'',
    kind:m.kind||def.kind||'intelligence',
    version:m.version||def.version||'',
    metric:m.metric||def.metric||'',
    short:m.short||def.short||'',
    threshold:def.threshold,
    source:def.source||'',
    count:m.count,
  };
}
// Display formatting for USD labels. The locale changes only the separator and
// grouping for the decimal-comma locales (ADR-0007); en-US output stays
// byte-identical, and every export path keeps raw canonical values.
export const usdLabel = v => displayNumber(v, { maximumFractionDigits: 2 });
export const money = (n, digits=2) => { const out = displayNumber(n, { minimumFractionDigits: Number.isInteger(n) ? 0 : digits, maximumFractionDigits: digits }); return out === '—' ? out : '$' + out; };
export const precise = n => { const out = displayNumber(n, { minimumFractionDigits: 5, maximumFractionDigits: 5 }); return out === '—' ? out : '$' + out; };
// Date policy (ADR-0007): a YYYY-MM-DD value is a calendar date in the
// publisher's frame and is returned verbatim; a UTC timestamp contributes its
// UTC date. No local-time getter ever enters the path, so a viewer west of UTC
// cannot see yesterday's date.
export function dateOnly(value) {
  if (value == null) return '';
  const s = String(value);
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}
// Render an instant as a machine-readable <time> so the exact retrieval time is
// still recoverable from the page; the visible label stays the UTC date.
export function timeHTML(instant, label) {
  const iso = instant == null ? '' : String(instant);
  const text = label == null || label === '' ? dateOnly(iso) : String(label);
  if (!text) return '';
  if (!iso) return escapeHTML(text);
  return `<time datetime="${escapeHTML(iso)}" title="${escapeHTML(iso)}">${escapeHTML(text)}</time>`;
}
export const tokens = n => tokensFor(n,getLang());
export const escapeHTML = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function englishPlan(s){return s.replace('阿里云百炼','Alibaba Cloud Bailian').replaceAll('新客','new customer').replaceAll('老客','existing customer').replaceAll('会员','Membership').replaceAll('闲时','off-peak').replaceAll('忙时','peak').replaceAll('中间值','midpoint').replaceAll('促销至','promotion through').replaceAll('夜间0.8×','night 00:00–08:00 Beijing (0.8× Credit burn)').replaceAll('(Night 0.8x)','(night 00:00–08:00 Beijing (0.8× Credit burn))').replaceAll('(Day)','(daytime)').replaceAll('日间','daytime').replace('(9/14+)','(Sep 14+)');}
export function scenarioOf(id='', plan=''){
  const t = `${id} ${plan}`.toLowerCase();
  if(/offpeak|off-peak|off_peak/.test(t))return 'offpeak';
  if(/_peak|\bpeak\b|忙时/.test(t))return 'peak';
  if(/_mid|\bmidpoint\b|\bmid\b|中间值/.test(t))return 'midpoint';
  return null;
}
export function isIntroductory(offer, asOf=new Date()){
  const day=new Date(asOf).toISOString().slice(0,10);
  return offer?.classification==='introductory' && offer.eligibility?.length>0
    && Number.isFinite(offer.promoPrice) && offer.promoPrice>=0
    && Number.isFinite(offer.renewalPrice) && offer.renewalPrice>offer.promoPrice
    && /^https:\/\//.test(offer.source||'') && validDate(offer.startsOn) && validDate(offer.endsOn)
    && offer.startsOn<=day && day<=offer.endsOn;
}
export function normalizeBenchmark(b){
  const aliases={current:'aa-intelligence-4.2',v42:'aa-intelligence-4.2',v43:'aa-intelligence-4.3',archive:'aa-intelligence-4.1.1',coding:'aa-coding-1.4'};
  return aliases[b] || (BENCHMARK_ORDER.includes(b)?b:defaults.benchmark);
}
const validDate=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export function validatePayload(data){
  if(!data||!Array.isArray(data.points)||!data.points.length||!validDate(data.generatedAt))throw new Error('Unrecognized pricing dataset');
  if(!data.boards||typeof data.boards!=='object'||!data.boards.aa_intelligence_index||!data.boards.aa_coding_agent_index)throw new Error('Pricing dataset is missing benchmark board metadata');
  if(data.mix!=null){
    const {cache,input,output}=data.mix;
    if(![cache,input,output].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||Math.abs(cache+input+output-1)>1e-6)throw new Error('Invalid token-mix metadata');
  }
  const ids=new Set();
  for(const p of data.points){
    if(p.workload!=null&&!['','standard','anthropic','lowCache','measured'].includes(p.workload))throw new Error('Unknown allowance workload; review before adoption');
    const unmetered=p.unmetered===true&&p.billing==='subscription'&&p.real_usd_per_mtok===0&&p.monthly_yi===null&&validDate(p.promo_until);
    if(p.unmetered===true&&!unmetered)throw new Error('Invalid unmetered promotion');
    if(typeof p.id!=='string'||ids.has(p.id)||typeof p.model!=='string'||typeof p.plan!=='string'||typeof p.vendor!=='string'||!['subscription','metered'].includes(p.billing)||!(Number.isFinite(p.real_usd_per_mtok)&&(p.real_usd_per_mtok>0||unmetered)))throw new Error('Invalid pricing row');
    if(p.billing==='subscription'&&(!(Number.isFinite(p.price_usd)&&p.price_usd>0)||!(Number.isFinite(p.monthly_yi)&&p.monthly_yi>0)&&!unmetered))throw new Error('Invalid subscription allowance');
    if(p.confidence!=null&&!['high','medium','low'].includes(p.confidence))throw new Error('Unknown allowance confidence; review before adoption');
    for(const key of ['aa_intelligence_index__score','aa_coding_agent_index__score'])if(p[key]!=null&&(!Number.isFinite(p[key])||p[key]<0||p[key]>100))throw new Error('Invalid benchmark score');
    ids.add(p.id);
  }return data;
}
export function validateRefresh(next,previous){
  validatePayload(next);
  if(next.generatedAt<previous.generatedAt)throw new Error('Refusing an older pricing snapshot');
  for(const key of ['aa_intelligence_index','aa_coding_agent_index']){
    const version=board=>board?.name?.match(/\bv(\d+(?:\.\d+)+)\b/)?.[1];
    if(!version(next.boards[key])||version(next.boards[key])!==version(previous.boards[key]))throw new Error('Benchmark version changed; review before refreshing');
  }
  return next;
}
export function validateMeta(meta){
  if(!meta||typeof meta.commit!=='string'||!/^[a-f0-9]{40}$/.test(meta.commit))throw new Error('Invalid pricing commit metadata');
  if(!validDate(meta.pricingDate))throw new Error('Invalid pricing date metadata');
  if(!meta.modelScores||typeof meta.modelScores!=='object')throw new Error('Invalid v4.2 score map');
  if(!meta.modelScoresV432||typeof meta.modelScoresV432!=='object')throw new Error('Missing current v4.3.2 score map');
  for(const [key,version] of [['modelScores','4.2'],['modelScoresV43','4.3'],['modelScoresV432','4.3.2']]){
    for(const r of Object.values(meta[key]||{}))if(r.version!==version||!Number.isFinite(r.score)||r.score<0||r.score>100||!/^https:\/\/artificialanalysis\.ai\/models\//.test(r.source))throw new Error('Invalid versioned benchmark mapping');
  }
  for(const [key,version] of [['modelScoresV5','5.0'],['modelScoresV501','5.0.1']]){
    for(const r of Object.values(meta[key]||{})){
      // A v5.x index scale: a reviewed slot may be recorded without a
      // score, but only as an explicit `unmatched` gap. A finite score keeps the
      // usual range and AA model-URL provenance.
      if(r.version!==version)throw new Error(`Invalid v${version} benchmark mapping`);
      if(r.score==null){if(r.match!=='unmatched')throw new Error(`Invalid v${version} benchmark mapping`);continue;}
      if(!Number.isFinite(r.score)||r.score<0||r.score>100||!/^https:\/\/artificialanalysis\.ai\/models\//.test(r.source))throw new Error(`Invalid v${version} benchmark mapping`);
    }
  }
  for(const [key,version] of [['codingScores','1.4'],['codingScoresV15','1.5']])for(const r of Object.values(meta[key]||{})){
    if(r.version!==version||r.score!=null&&(!Number.isFinite(r.score)||r.score<0||r.score>100||!/^https:\/\/artificialanalysis\.ai\/agents\/coding-agents/.test(r.source||'')))throw new Error('Invalid coding benchmark mapping');
  }
  for(const offer of Object.values(meta.offerTerms||{}))if(offer.billingCycle==='annual'&&(!(Number.isFinite(offer.upfrontPrice)&&offer.upfrontPrice>0)||typeof offer.upfrontCurrency!=='string'||!/^[A-Z]{3}$/.test(offer.upfrontCurrency)))throw new Error('Invalid annual prepayment metadata');
  const audit=meta.pricingAudit;
  if(!audit||typeof audit!=='object')throw new Error('Invalid pricing audit metadata');
  if(!validDate(audit.checkedAt))throw new Error('Invalid pricing audit review date');
  for(const key of ['source','globalSource'])if(typeof audit[key]!=='string'||!/^https:\/\/[^\s"'<>]+$/.test(audit[key]))throw new Error('Invalid pricing audit source URL');
  if(typeof audit.glm!=='string'||!audit.glm.trim())throw new Error('Invalid pricing audit eligibility note');
  if(audit.historyStatus!=null&&typeof audit.historyStatus!=='string')throw new Error('Invalid pricing audit history status');
  if(audit.historyCommits!=null&&(!Array.isArray(audit.historyCommits)||audit.historyCommits.some(c=>typeof c!=='string'||!/^[a-f0-9]{40}$/.test(c))))throw new Error('Invalid pricing audit history commits');
  return meta;
}
// Render-safe view of meta.pricingAudit for the detail and pricing dialogs.
// The committed bundle carries the block (validateMeta enforces its shape),
// but rendering must also survive a refreshed or tampered snapshot: a missing
// or hostile block yields an em-dash review date, no GLM eligibility note and
// inert links instead of a TypeError or an unescaped href value.
export function pricingAuditFor(meta){
  const audit=meta?.pricingAudit;
  const link=url=>typeof url==='string'&&/^https:\/\/[^\s"'<>]+$/.test(url)?url:'#';
  return {checkedAt:typeof audit?.checkedAt==='string'&&audit.checkedAt?audit.checkedAt:'—',source:link(audit?.source),globalSource:link(audit?.globalSource),glm:typeof audit?.glm==='string'?audit.glm:''};
}
export function normalize(data,meta){
  validateMeta(meta);
  return validatePayload(data).points.map(p=>{
    const v42 = meta.modelScores?.[p.model] ?? null;
    // Legacy aaScores fallback (variant-name keyed) for very old snapshots.
    const legacy = (!v42 && meta.aaScores) ? meta.aaScores[p.aa_intelligence_index__variant] : null;
    const v42rec = v42 || (legacy ? {name:p.aa_intelligence_index__variant, slug:p.aa_intelligence_index__variant, score:legacy.score, rawScore:legacy.score, estimated:!!legacy.estimated, version:'4.2', company:null, color:null, logo:null, source:meta.aaUrl, match:'variant', note:''} : null);
    const v43rec = meta.modelScoresV43?.[p.model] ?? null;
    const v432rec = meta.modelScoresV432?.[p.model] ?? null;
    const v5rec = meta.modelScoresV5?.[p.model] ?? null;
    const v501rec = meta.modelScoresV501?.[p.model] ?? null;
    const offer=meta.offerTerms?.[p.id]||{classification:'unreviewed',eligibility:[]};
    const existing=offer.eligibility.includes('existing'),futureByName=!!offer.startsOn,historical=offer.eligibility.includes('historical');
    const scenario=scenarioOf(p.id,p.plan);
    const intro=isIntroductory(offer);
    const branding=meta.modelBranding?.[p.model];
    const coding=meta.codingScores?.[p.id],codingV15=meta.codingScoresV15?.[p.id];
    const company=(v501rec||v432rec||v43rec||v42rec||v5rec)?.company||({Zhipu:'Z AI',Muse:'Meta',Meituan:'LongCat',xAI:'SpaceXAI'}[p.vendor]||p.vendor),companyMeta=meta.companies?.[company];
    const provider=p.id.startsWith('opencode_')?'OpenCode':p.id.startsWith('command_code_')?'Command Code':p.id.startsWith('ollama_')?'Ollama':p.id.startsWith('glm_coding_')?'GLM':p.id.startsWith('cursor_')?'Cursor':p.id.startsWith('devin_')?'Devin':p.id.startsWith('droid_')?'Factory':p.vendor;
    const board = {};
for (const cfg of Object.values(BOARD_BENCHMARKS)) {
  const f = cfg.field, b = cfg.board;
  board[f+'Score']        = p[b+'__score'] ?? null;
  board[f+'Variant']      = p[b+'__variant'] ?? null;
  board[f+'Estimated']    = p[b+'__score_is_estimated'] ?? false;
  board[f+'SelfReported'] = p[b+'__score_is_self_reported'] ?? false;
  board[f+'Match']        = p[b+'__mapping_kind'] || 'unmatched';
  board[f+'Note']         = p[b+'__mapping_note'] || '';
  board[f+'Source']       = p[b+'__source'] || cfg.source;
  board[f+'Confidence']   = p[b+'__mapping_confidence'] || '';
  board[f+'Low']          = p[b+'__score_low'] ?? null;
  board[f+'High']         = p[b+'__score_high'] ?? null;
  board[f+'ConfigCount']  = p[b+'__configuration_count'] ?? null;
  board[f+'ConfigId']     = p[b+'__configuration_id'] ?? null;
  board[f+'Harness']      = p[b+'__agent_harness'] ?? null;
  board[f+'Effort']       = p[b+'__reasoning_effort'] ?? null;
  board[f+'Mode']         = p[b+'__service_mode'] ?? null;
  board[f+'MeanCost']     = p[b+'__mean_cost_usd_per_task'] ?? null;
  board[f+'MedianCost']   = p[b+'__median_cost_usd_per_task'] ?? null;
}
    return {...p, ...board,
      company,
      companyColor:(v501rec||v432rec||v43rec||v42rec||v5rec)?.color||companyMeta?.color||'#9ca3af',
      logo:branding?.logo||(v501rec||v432rec||v43rec||v42rec||v5rec)?.logo||companyMeta?.logo||null,
      logoLabel:branding?.label||company,
      vendor:provider,
      plan:getLang()==='zh-CN'?planZh(p.plan):englishPlan(p.plan_en||p.plan),
      display:p.model_display||p.model,
      // AA Intelligence Index v5.0.1 (2026-11 revision of the v5 evaluation
      // set: same slots, re-scored). Sits first in the selector and never
      // borrows a v5.0 or v4.x number.
      v501Score:v501rec?.score??null,
      v501Estimated:v501rec?.estimated??false,
      v501Match:v501rec?.match||'unmatched',
      v501Note:v501rec?.note||meta.unmatchedNotes?.[p.model]||'',
      v501Variant:v501rec?.name||null,
      v501Source:v501rec?.source||meta.aaUrl,
      // AA Intelligence Index v5.0 (2026-10-27 revision). A new scale, so an
      // unscored slot never borrows a v4.x number and stays unscored.
      v5Score:v5rec?.score??null,
      v5Estimated:v5rec?.estimated??false,
      v5Match:v5rec?.match||'unmatched',
      v5Note:v5rec?.note||meta.unmatchedNotes?.[p.model]||'',
      v5Variant:v5rec?.name||null,
      v5Source:v5rec?.source||meta.aaUrl,
      // Current v4.3.2 snapshot. Missing exact reviewed matches stay unscored.
      v432Score:v432rec?.score??null,
      v432Estimated:v432rec?.estimated??false,
      v432Match:v432rec?.match||'unmatched',
      v432Note:v432rec?.note||meta.unmatchedNotes?.[p.model]||'',
      v432Variant:v432rec?.name||null,
      v432Source:v432rec?.source||meta.aaUrl,
      // Archived v4.3. Never fall back to it in the current view.
      v43Score:v43rec?.score??null,
      v43Estimated:v43rec?.estimated??false,
      v43Match:v43rec?.match||'variant',
      v43Note:v43rec?.note||meta.unmatchedNotes?.[p.model]||'',
      v43Variant:v43rec?.name||null,
      v43Source:v43rec?.source||meta.aaUrl,
      // v4.2 (preserved default for old links).
      currentScore:v42rec?.score??null,
      currentEstimated:v42rec?.estimated??false,
      scoreMatch:v42rec?.match||'variant',
      scoreNote:v42rec?.note||meta.unmatchedNotes?.[p.model]||'',
      scoreVariant:v42rec?.name||p.aa_intelligence_index__variant,
      scoreSource:v42rec?.source||meta.aaUrl,
      scoreVersion:v42rec?.version||'4.2',
      archivedScore:meta.archivedScores?.[p.id]?.intelligence??null,
      archivedVariant:meta.archivedScores?.[p.id]?.intelligenceVariant??null,
      codingV15Score:codingV15?.score??null,
      codingV15Variant:codingV15?.variant??null,
      codingV15Source:codingV15?.source||'https://artificialanalysis.ai/agents/coding-agents',
      codingV15Estimated:codingV15?.estimated||false,
      codingV15Match:codingV15?.match||'unmatched',
      codingV15Note:codingV15?.note||'No verified Coding Agent v1.5 configuration for this model.',
      codingScore:coding?coding.score:meta.archivedScores?.[p.id]?.coding??null,
      codingVariant:coding?coding.variant:meta.archivedScores?.[p.id]?.codingVariant??null,
      codingSource:coding?.source||SOURCE_REPO+'/blob/'+(meta.archiveCommit||meta.commit)+'/derived/points.json',
      codingEstimated:coding?.estimated||false,
      codingMatch:coding?.match||'archived',
      codingNote:coding?.note||'Archived configuration reference; the subscription harness and effort are not verified.',
      allowancePeriod:p.unmetered?'unmetered promotion':(p.id.startsWith('kimi_')||p.id.startsWith('stepfun_')||p.id.startsWith('mimo_token_')||p.id.startsWith('opencode_')||p.id.startsWith('command_code_'))?'monthly pool':'four weeks',
      allowance:p.monthly_yi==null?null:p.monthly_yi*1e8,
      existing,future:futureByName,futureByName,historical,
      special:existing||futureByName||historical,
      scenario,intro,offer,
      // Conditions are derived centrally via conditionsFor(); stored flags remain for compatibility.
    };
  });
}
export function isFutureActive(p, asOf=new Date()){
  return !!p.offer?.startsOn && new Date(asOf)<new Date(p.offer.startsOn+'T00:00:00Z');
}
export function isOfferSpecial(p, asOf=new Date()){
  return p.existing||p.historical||p.offer?.eligibility?.includes('night')||p.offer?.classification==='unreviewed'||isFutureActive(p,asOf)||!!(p.offer?.endsOn && new Date(asOf)>new Date(p.offer.endsOn+'T23:59:59.999Z'));
}
export function conditionsFor(p, asOf=new Date()){
  const labels={existing:t('cond.existing'),historical:t('cond.historical'),'data-sharing':t('cond.dataSharing'),china:p.plan_en?t('cond.china'):t('cond.chinaPlan'),night:t('cond.night')};
  const out=(p.offer?.eligibility||[]).map(id=>({id,label:labels[id]||id}));
  if(p.plan_en&&!out.some(c=>c.id==='china'))out.push({id:'china',label:labels.china});
  if(p.offer?.billingCycle==='annual')out.push({id:'annual',label:t('cond.annual')});
  if(p.unmetered)out.push({id:'unmetered',label:t('cond.unmetered')});
  if(p.offer?.classification==='unreviewed')out.push({id:'unreviewed',label:t('cond.unreviewed')});
  if(p.offer?.startsOn)out.push({id:isFutureActive(p,asOf)?'scheduled':'active',label:t(isFutureActive(p,asOf)?'cond.scheduled':'cond.active',{date:p.offer.startsOn})});
  if(p.offer?.endsOn)out.push({id:'ends',label:t('cond.ends',{date:p.offer.endsOn})});
  if(p.scenario)out.push({id:'scenario-'+p.scenario,label:t('cond.'+p.scenario)});
  if(isIntroductory(p.offer,asOf))out.push({id:'introductory',label:t('cond.introductory')});
  return out;
}
export const rowFlags=(p,asOf)=>conditionsFor(p,asOf).map(c=>c.label);
export function workloadBasis(p){
  if(p.unmetered)return t('basis.unmetered');
  return ({standard:t('basis.standard'),anthropic:t('basis.anthropic'),lowCache:t('basis.lowCache'),measured:t('basis.measured')})[p.workload]||t('basis.none');
}
export const scoreOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].score]??null;
export const variantOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].variant]??null;
export const sourceOf=(p,s,meta)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].source] || SOURCE_REPO+'/blob/'+meta.archiveCommit+'/derived/points.json';
export const estimatedOf=(p,s)=>!!p[BENCHMARKS[normalizeBenchmark(s.benchmark)].estimated];
export function selfReportedOf(p,{benchmark}={}){
  const def=BENCHMARKS[normalizeBenchmark(benchmark)];
  return !!(def&&def.selfReported&&p[def.selfReported]);
}
export function scoreRangeOf(p,{benchmark}={}){
  const key=normalizeBenchmark(benchmark), def=BENCHMARKS[key];
  if(!def||!def.board)return null;
  const f=BOARD_BENCHMARKS[key].field, lo=p[f+'Low'], hi=p[f+'High'];
  return (lo==null&&hi==null)?null:[lo,hi];
}
export function confidenceOf(p,{benchmark}={}){
  const key=normalizeBenchmark(benchmark), def=BENCHMARKS[key];
  if(!def||!def.board)return p.confidence||'';
  return BOARD_BENCHMARKS[key] ? (p[BOARD_BENCHMARKS[key].field+'Confidence']||p.confidence||'') : (p.confidence||'');
}
export function expandConfigurations(points, configTable, benchmark){
  const key=normalizeBenchmark(benchmark), def=BENCHMARKS[key];
  if(!def||!def.board)return points;
  const bcfg=BOARD_BENCHMARKS[key], board=bcfg.board, f=bcfg.field;
  const table=configTable?.boards?.[board];
  if(!table)return points;
  return points.flatMap(p=>{
    const list=table[p.model];
    if(!list||!list.length)return [p];
    return list.map(c=>({...p,
      id:`${p.id}::${c.configuration_id}`,
      [f+'Score']:c.score ?? null,
      [f+'Variant']:c.variant ?? null,
      [f+'Estimated']:c.estimated ?? false,
      [f+'SelfReported']:c.self_reported ?? false,
      [f+'Low']:c.score_low ?? null,
      [f+'High']:c.score_high ?? null,
      [f+'Harness']:c.agent_harness ?? null,
      [f+'Effort']:c.reasoning_effort ?? null,
      [f+'Mode']:c.service_mode ?? null,
      [f+'ConfigId']:c.configuration_id ?? null,
      [f+'MeanCost']:c.mean_cost_usd_per_task ?? null,
      [f+'MedianCost']:c.median_cost_usd_per_task ?? null,
    }));
  });
}
export const matchOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].match]||(scoreOf(p,s)==null?'unmatched':'archived reference');
export const noteOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].note]||'';
export const costOf=(p,s)=>p.unmetered?0:p.billing==='metered'?p.real_usd_per_mtok:p.price_usd/(p.allowance*(s.usage/100)/1e6);
export const allowanceOf=(p,s)=>p.unmetered?Infinity:p.allowance==null?null:p.allowance*s.usage/100;
const comparableCost=(p,s)=>p.unmetered?Infinity:costOf(p,s);
export function isFrontier(p,rows,s){const score=scoreOf(p,s);if(score==null||p.unmetered)return false;const cost=costOf(p,s);return !rows.some(q=>q.id!==p.id&&!q.unmetered&&scoreOf(q,s)!=null&&costOf(q,s)<=cost*(1+1e-10)&&scoreOf(q,s)>=score&&(costOf(q,s)<cost*(1-1e-10)||scoreOf(q,s)>score));}
export function rangeIssues(s){
  const issues=[];
  for(const [min,max,label]of[['priceMin','priceMax',t('range.priceLabel')],['scoreMin','scoreMax',t('range.scoreLabel')]]){
    const lo=s[min],hi=s[max];
    if(lo!==''&&hi!==''&&Number(lo)>Number(hi))issues.push({fields:[min,max],message:t('range.minmax',{label})});
    else{
      const fields=[min,max].filter(key=>s[key]!==''&&(!Number.isFinite(Number(s[key]))||Number(s[key])<0));
      if(fields.length)issues.push({fields,message:t('range.nonNegative',{label})});
    }
  }
  return issues;
}
export function rangeError(s){return rangeIssues(s)[0]?.message||'';}
export function selectRows(all,s,asOf=new Date()){
  if(rangeError(s))return {rows:[],base:[],frontier:[],grades:new Map()};
  const hasScoreRange=s.scoreMin!==''||s.scoreMax!=='';
  const bench=normalizeBenchmark(s.benchmark);
  let base=all.filter(p=>{
    if(p.billing!=='subscription')return false;
    const score=scoreOf(p,{benchmark:bench});
    if(s.q&&!`${p.display} ${p.plan} ${p.vendor} ${p.company}`.toLowerCase().includes(String(s.q).toLowerCase()))return false;
    if(s.provider!=='all'&&!String(s.provider).split(',').includes(p.vendor))return false;
    if(s.priceMin!==''&&p.price_usd<Number(s.priceMin))return false;
    if(s.priceMax!==''&&p.price_usd>Number(s.priceMax))return false;
    if(score==null&&(!s.unscored||hasScoreRange))return false;
    if(score!=null&&((s.scoreMin!==''&&score<Number(s.scoreMin))||(s.scoreMax!==''&&score>Number(s.scoreMax))))return false;
    if(s.confidence==='high'&&p.confidence!=='high')return false;
    if(s.confidence==='medium'&&p.confidence==='low')return false;
    if(!s.special&&isOfferSpecial(p,asOf))return false;
    if(s.intro&&!isIntroductory(p.offer,asOf))return false;
    if((s.scenario||'midpoint')!=='all'&&p.scenario&&p.scenario!==s.scenario)return false;
    return true;
  });
  if(s.unique){const best=new Map();for(const p of base){const q=best.get(p.model);if(!q||comparableCost(p,s)<comparableCost(q,s)-1e-10||(comparableCost(p,s)===comparableCost(q,s)&&p.price_usd<q.price_usd))best.set(p.model,p);}base=[...best.values()];}
  const frontier=base.filter(p=>isFrontier(p,base,{...s,benchmark:bench}));
  let rows=s.frontier?[...frontier]:[...base];
  rows.sort((a,b)=>{if(s.sort==='intelligence')return(scoreOf(b,{benchmark:bench})??-1)-(scoreOf(a,{benchmark:bench})??-1)||comparableCost(a,s)-comparableCost(b,s);if(s.sort==='monthly')return a.price_usd-b.price_usd||comparableCost(a,s)-comparableCost(b,s);if(s.sort==='allowance')return (b.unmetered?-Infinity:b.allowance)-(a.unmetered?-Infinity:a.allowance)||a.price_usd-b.price_usd;return comparableCost(a,s)-comparableCost(b,s)||a.price_usd-b.price_usd||a.display.localeCompare(b.display)||a.id.localeCompare(b.id);});
  // `dir` is the header-sort direction: '' keeps each mode's natural traversal
  // (cost/fee cheapest first, score/allowance largest first); 'asc'/'desc' flip
  // it from a column header click or a shared link.
  const naturalDir={value:'asc',intelligence:'desc',monthly:'asc',allowance:'desc'}[s.sort]||'asc';
  if(s.dir&&s.dir!==naturalDir)rows.reverse();
  // Tied token prices always receive the same grade. Tiers use distinct-cost thirds.
  const costs=[...new Set(rows.filter(p=>!p.unmetered).map(p=>Number(costOf(p,s).toPrecision(8))))].sort((a,b)=>a-b);
  const grades=new Map(rows.map(p=>{if(p.unmetered)return[p.id,'unmetered'];const i=costs.indexOf(Number(costOf(p,s).toPrecision(8)));const frac=costs.length<=1?0:i/(costs.length-1);return[p.id,frac<=1/3?'great':frac<=2/3?'okay':'poor'];}));
  return{rows,base,frontier,grades};
}
// URL booleans accept the canonical 1/0 plus true/false (case-insensitive);
// any other value keeps the default instead of silently reading as false.
const TRUE_PARAMS=new Set(['1','true']);
const FALSE_PARAMS=new Set(['0','false']);
export function parseBooleanParam(value,fallback=false){
  if(typeof value!=='string')return fallback;
  const v=value.trim().toLowerCase();
  if(TRUE_PARAMS.has(v))return true;
  if(FALSE_PARAMS.has(v))return false;
  return fallback;
}
export function stateFromURL(search){
  const params=new URLSearchParams(search),s={...defaults};
  const version=params.get('v');
  if(version!==null&&!['0','1'].includes(String(version)))return{...defaults,unsupportedVersion:String(version)};
  for(const key of Object.keys(defaults)){
    if(key==='provider'){
      // Repeated provider= parameters are OR-ed; legacy single values stay valid.
      const list=[...new Set(params.getAll('provider').flatMap(v=>String(v).split(',')).map(v=>v.trim()).filter(v=>v&&v!=='all'))];
      s.provider=list.length?list.join(','):'all';
      continue;
    }
    if(!params.has(key))continue;
    const val=params.get(key);s[key]=typeof defaults[key]==='boolean'?parseBooleanParam(val,defaults[key]):typeof defaults[key]==='number'?Number(val):val;}
  return normalizeFilterValues(s);
}
export function queryFor(s){
  const params=new URLSearchParams();params.set('v','1');
  for(const[key,val]of Object.entries(s)){
    if(!(key in defaults))continue;
    if(key==='provider'){if(val!=='all')for(const name of String(val).split(',').filter(Boolean))params.append('provider',name);continue;}
    if(val!==defaults[key])params.set(key,typeof val==='boolean'?(val?'1':'0'):String(val));
  }
  return params.toString();
}
export function providerList(s){return s.provider==='all'?[]:String(s.provider).split(',').filter(Boolean);}
export function benchmarkLabel(s,meta){
  const b=normalizeBenchmark(s.benchmark);
  if(meta?.benchmarks?.[b]?.label)return uiLabel(meta.benchmarks[b].label);
  return benchmarkInfo(meta,b).label;
}
// OWASP CSV formula-injection guard: a cell whose first character can start a
// spreadsheet formula is prefixed with an apostrophe. Plain numbers are exempt:
// spreadsheets already read `-1.09`, `+1.5` and `-1.09e-7` as numbers, and
// prefixing them turns rates and score deltas into text. A value that merely
// starts with a sign but is not a complete numeric literal (e.g. `-1+2` or a
// negative score interval) still gets the guard.
const PLAIN_NUMBER=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
export function csvCell(value){
  let str=String(value??'');
  if(/^[=+@\-\t\r]/.test(str)&&!PLAIN_NUMBER.test(str))str="'"+str;
  return '"'+str.replaceAll('"','""')+'"';
}
// CSV scope: the header row and provenance columns are English-pinned, while
// descriptive cells (localized plan, conditions, workload basis) resolve in the
// active UI locale at call time. The CLI never changes `lang`, so its output
// stays canonical English. Documented in docs/features.md.
// `asOf` is threaded through the Offer-conditions column so an export is
// reproducible at a chosen instant instead of silently following the wall
// clock (the same pin `selectRows` takes). Callers omit it in production.
export function csvFor(rows,s,meta,asOf=new Date()){
  const b=normalizeBenchmark(s.benchmark);
  const headers=['Model','Subscription','Provider','Monthly USD','Effective USD per million tokens','Usable tokens at selected utilization','Utilization percent','Benchmark','Benchmark version','Benchmark date','Benchmark score','Benchmark variant','Score interval','Self-reported','Mapping confidence','Score match','AA estimated','Allowance confidence','Offer conditions','GLM scenario','Pricing snapshot','Pricing commit','Benchmark source','Match notes','Allowance period','Model developer','Workload basis','Allowance evidence date','Allowance evidence kind','Derived from','Billing cycle','Upfront price','Upfront currency','Allowance review notes','Pricing source'];
  const vals=rows.map(p=>{
    const conds=conditionsFor(p,asOf).map(c=>c.label).join('; ');
    const range=scoreRangeOf(p,{benchmark:b});
    return [p.display,p.plan,p.vendor,p.price_usd,p.unmetered?'Unmetered':costOf(p,s).toFixed(8),p.unmetered?'Unmetered':Math.round(allowanceOf(p,s)),s.usage,benchmarkLabel(s,meta),(BENCHMARKS[b]||{}).version||'',meta?.benchmarks?.[b]?.date||meta?.aaDate||'',scoreOf(p,{benchmark:b})??'',variantOf(p,{benchmark:b}),range?range.map(v=>v??'').join('-'):'',selfReportedOf(p,{benchmark:b})?'yes':'',confidenceOf(p,{benchmark:b}),b==='aa-intelligence-4.1.1'?'archived':matchOf(p,{benchmark:b}),estimatedOf(p,{benchmark:b})?'yes':'',p.confidence,conds,p.scenario||'',meta.pricingDate,meta.commit,sourceOf(p,{benchmark:b},meta),noteOf(p,{benchmark:b}),p.allowancePeriod,p.company,workloadBasis(p),p.data_date||'',p.data_date_kind||'',p.data_date_from||'',p.offer?.billingCycle||(p.billing==='metered'?'metered':'monthly'),p.offer?.upfrontPrice??'',p.offer?.upfrontCurrency||'',(p.offer?.notes||[]).join('; '),SOURCE_REPO+'/blob/'+meta.commit+'/data/adopted.csv'];
  });
  return[headers,...vals].map(r=>r.map(csvCell).join(',')).join('\r\n');
}
// Stable categorical colors: hash key -> hue (fractional), 3 lightness steps.
// ponytail: stdlib hash + fixed palette math, no dependency.
function fnv1a(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h>>>0;}
export function stableColor(key, salt='plan'){
  const h=fnv1a(salt+':'+key);
  const hue=((h%360)+((h>>>10)%100)/100).toFixed(2);
  const light=[58,46,68][(h>>>8)%3];
  const sat=60+((h>>>12)%18);
  return `hsl(${hue} ${sat}% ${light}%)`;
}
export function planKey(p){return String(p.id||p).split('::')[0];}
