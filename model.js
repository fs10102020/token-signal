export const SOURCE_REPO = 'https://github.com/FeiZhuLulu/real-api-pricing';
export const defaults = {q:'',benchmark:'aa-intelligence-4.3',scoreMin:'',scoreMax:'',priceMin:'',priceMax:'',provider:'all',usage:100,confidence:'all',unscored:true,special:false,unique:false,frontier:false,intro:false,scenario:'midpoint',sort:'value',api:false,bars:'efficiency',chartColors:'value',labels:'off'};
export const BENCHMARK_ORDER = ['aa-intelligence-4.3','aa-intelligence-4.2','aa-intelligence-4.1.1','aa-coding-1.4'];
export const BENCHMARKS = {
  'aa-intelligence-4.3':{score:'v43Score',variant:'v43Variant',estimated:'v43Estimated',match:'v43Match',note:'v43Note',source:'v43Source',threshold:45,label:'AA Intelligence v4.3',short:'v4.3',version:'4.3',kind:'intelligence'},
  'aa-intelligence-4.2':{score:'currentScore',variant:'scoreVariant',estimated:'currentEstimated',match:'scoreMatch',note:'scoreNote',source:'scoreSource',threshold:50,label:'AA Intelligence v4.2',short:'v4.2',version:'4.2',kind:'intelligence'},
  'aa-intelligence-4.1.1':{score:'archivedScore',variant:'archivedVariant',threshold:50,label:'AA Intelligence v4.1.1',short:'v4.1.1',version:'4.1.1',kind:'intelligence'},
  'aa-coding-1.4':{score:'codingScore',variant:'codingVariant',threshold:50,label:'AA Coding Agent v1.4',short:'Coding v1.4',version:'1.4',kind:'aa-coding-1.4'}
};
export function benchmarkInfo(meta, id){
  id=normalizeBenchmark(id);
  return {id,...BENCHMARKS[id],...meta?.benchmarks?.[id]};
}
export const money = (n, digits=2) => n == null ? '—' : '$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(n)?0:digits,maximumFractionDigits:digits});
export const precise = n => '$'+Number(n).toFixed(5);
export const tokens = n => {if(n==null)return '—';if(n>=1e9)return (n/1e9).toLocaleString('en-US',{maximumFractionDigits:2})+'B';if(n>=1e6)return(n/1e6).toLocaleString('en-US',{maximumFractionDigits:1})+'M';if(n>=1e3)return(n/1e3).toLocaleString('en-US',{maximumFractionDigits:0})+'K';return Math.round(n).toLocaleString('en-US');};
export const escapeHTML = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function englishPlan(s){return s.replace('阿里云百炼','Alibaba Cloud Bailian').replaceAll('新客','new customer').replaceAll('老客','existing customer').replaceAll('会员','Membership').replaceAll('闲时','off-peak').replaceAll('忙时','peak').replaceAll('中间值','midpoint').replace('(9/14+)','(Sep 14+)');}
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
    if(typeof p.id!=='string'||ids.has(p.id)||typeof p.model!=='string'||typeof p.plan!=='string'||typeof p.vendor!=='string'||!['subscription','metered'].includes(p.billing)||!(Number.isFinite(p.real_usd_per_mtok)&&p.real_usd_per_mtok>0))throw new Error('Invalid pricing row');
    if(p.billing==='subscription'&&(!(Number.isFinite(p.price_usd)&&p.price_usd>0)||!(Number.isFinite(p.monthly_yi)&&p.monthly_yi>0)))throw new Error('Invalid subscription allowance');
    for(const key of ['aa_intelligence_index__score','aa_coding_agent_index__score'])if(p[key]!=null&&(!Number.isFinite(p[key])||p[key]<0||p[key]>100))throw new Error('Invalid benchmark score');
    ids.add(p.id);
  }return data;
}
export function validateMeta(meta){
  if(!meta||typeof meta.commit!=='string'||!/^[a-f0-9]{40}$/.test(meta.commit))throw new Error('Invalid pricing commit metadata');
  if(!validDate(meta.pricingDate))throw new Error('Invalid pricing date metadata');
  if(!meta.modelScores||typeof meta.modelScores!=='object')throw new Error('Invalid v4.2 score map');
  for(const [key,version] of [['modelScores','4.2'],['modelScoresV43','4.3']]){
    for(const r of Object.values(meta[key]||{}))if(r.version!==version||!Number.isFinite(r.score)||r.score<0||r.score>100||!/^https:\/\/artificialanalysis\.ai\/models\//.test(r.source))throw new Error('Invalid versioned benchmark mapping');
  }
  return meta;
}
export function normalize(data,meta){
  validateMeta(meta);
  return validatePayload(data).points.map(p=>{
    const v42 = meta.modelScores?.[p.model] ?? null;
    // Legacy aaScores fallback (variant-name keyed) for very old snapshots.
    const legacy = (!v42 && meta.aaScores) ? meta.aaScores[p.aa_intelligence_index__variant] : null;
    const v42rec = v42 || (legacy ? {name:p.aa_intelligence_index__variant, slug:p.aa_intelligence_index__variant, score:legacy.score, rawScore:legacy.score, estimated:!!legacy.estimated, version:'4.2', company:null, color:null, logo:null, source:meta.aaUrl, match:'variant', note:''} : null);
    const v43rec = meta.modelScoresV43?.[p.model] ?? null;
    const offer=meta.offerTerms?.[p.id]||{classification:'unreviewed',eligibility:[]};
    const existing=offer.eligibility.includes('existing'),futureByName=!!offer.startsOn,historical=offer.eligibility.includes('historical');
    const scenario=scenarioOf(p.id,p.plan);
    const intro=isIntroductory(offer);
    const ref = v43rec || v42rec;
    const company=(v43rec||v42rec)?.company||({Zhipu:'Z AI',Muse:'Meta',Meituan:'LongCat',xAI:'SpaceXAI'}[p.vendor]||p.vendor),companyMeta=meta.companies?.[company];
    const provider=p.id.startsWith('opencode_')?'OpenCode':p.id.startsWith('command_code_')?'Command Code':p.id.startsWith('ollama_')?'Ollama':p.id.startsWith('glm_coding_')?'GLM':p.id.startsWith('cursor_')?'Cursor':p.vendor;
    return {...p,
      company,
      companyColor:(v43rec||v42rec)?.color||companyMeta?.color||'#9ca3af',
      logo:(v43rec||v42rec)?.logo||companyMeta?.logo||null,
      vendor:provider,
      plan:englishPlan(p.plan),
      display:p.model_display||p.model,
      // v4.3 (new default). Null when no verified v4.3 match — never fall back to v4.2 silently.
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
      codingScore:meta.archivedScores?.[p.id]?.coding??null,
      codingVariant:meta.archivedScores?.[p.id]?.codingVariant??null,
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
  return p.existing||p.historical||p.offer?.classification==='unreviewed'||isFutureActive(p,asOf)||!!(p.offer?.endsOn && new Date(asOf)>new Date(p.offer.endsOn+'T23:59:59.999Z'));
}
export function conditionsFor(p, asOf=new Date()){
  const labels={existing:'Existing customers',historical:'Historical measurement','data-sharing':'Data sharing required',china:'China plan'};
  const out=(p.offer?.eligibility||[]).map(id=>({id,label:labels[id]||id}));
  if(p.offer?.classification==='unreviewed')out.push({id:'unreviewed',label:'Eligibility not yet reviewed'});
  if(p.offer?.startsOn)out.push({id:isFutureActive(p,asOf)?'scheduled':'active',label:(isFutureActive(p,asOf)?'Scheduled from ':'Active since ')+p.offer.startsOn});
  if(p.offer?.endsOn)out.push({id:'ends',label:'Offer ends '+p.offer.endsOn});
  if(p.scenario)out.push({id:'scenario-'+p.scenario,label:({offpeak:'Off-peak',peak:'Peak',midpoint:'Midpoint'})[p.scenario]+' assumption'});
  if(isIntroductory(p.offer,asOf))out.push({id:'introductory',label:'Introductory offer'});
  return out;
}
export const rowFlags=(p,asOf)=>conditionsFor(p,asOf).map(c=>c.label);
export const rowFlag=p=>rowFlags(p)[0]||'';
export const scoreOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].score]??null;
export const variantOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].variant]??null;
export const sourceOf=(p,s,meta)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].source] || SOURCE_REPO+'/blob/'+meta.archiveCommit+'/derived/points.json';
export const estimatedOf=(p,s)=>!!p[BENCHMARKS[normalizeBenchmark(s.benchmark)].estimated];
export const matchOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].match]||(scoreOf(p,s)==null?'unmatched':'archived reference');
export const noteOf=(p,s)=>p[BENCHMARKS[normalizeBenchmark(s.benchmark)].note]||'';
export const costOf=(p,s)=>p.billing==='metered'?p.real_usd_per_mtok:p.price_usd/(p.allowance*(s.usage/100)/1e6);
export const allowanceOf=(p,s)=>p.allowance==null?null:p.allowance*s.usage/100;
export function isFrontier(p,rows,s){const score=scoreOf(p,s);if(score==null)return false;const cost=costOf(p,s);return !rows.some(q=>q.id!==p.id&&scoreOf(q,s)!=null&&costOf(q,s)<=cost*(1+1e-10)&&scoreOf(q,s)>=score&&(costOf(q,s)<cost*(1-1e-10)||scoreOf(q,s)>score));}
export function rangeError(s){for(const [lo,hi,label]of[[s.priceMin,s.priceMax,'Monthly price'],[s.scoreMin,s.scoreMax,'Intelligence score']]){if(lo!==''&&hi!==''&&Number(lo)>Number(hi))return label+': minimum must not exceed maximum.';if([lo,hi].some(v=>v!==''&&(!Number.isFinite(Number(v))||Number(v)<0)))return label+': enter a non-negative number.';}return '';}
export function selectRows(all,s,asOf=new Date()){
  if(rangeError(s))return {rows:[],base:[],frontier:[],grades:new Map()};
  const hasScoreRange=s.scoreMin!==''||s.scoreMax!=='';
  const bench=normalizeBenchmark(s.benchmark);
  let base=all.filter(p=>{
    if(p.billing!=='subscription')return false;
    const score=scoreOf(p,{benchmark:bench});
    if(s.q&&!`${p.display} ${p.plan} ${p.vendor} ${p.company}`.toLowerCase().includes(String(s.q).toLowerCase()))return false;
    if(s.provider!=='all'&&p.vendor!==s.provider)return false;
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
  if(s.unique){const best=new Map();for(const p of base){const q=best.get(p.model);if(!q||costOf(p,s)<costOf(q,s)-1e-10||(Math.abs(costOf(p,s)-costOf(q,s))<1e-10&&p.price_usd<q.price_usd))best.set(p.model,p);}base=[...best.values()];}
  const frontier=base.filter(p=>isFrontier(p,base,{...s,benchmark:bench}));
  let rows=s.frontier?[...frontier]:[...base];
  rows.sort((a,b)=>{if(s.sort==='intelligence')return(scoreOf(b,{benchmark:bench})??-1)-(scoreOf(a,{benchmark:bench})??-1)||costOf(a,s)-costOf(b,s);if(s.sort==='monthly')return a.price_usd-b.price_usd||costOf(a,s)-costOf(b,s);if(s.sort==='allowance')return b.allowance-a.allowance||a.price_usd-b.price_usd;return costOf(a,s)-costOf(b,s)||a.price_usd-b.price_usd||a.display.localeCompare(b.display)||a.id.localeCompare(b.id);});
  // Tied token prices always receive the same grade. Tiers use distinct-cost thirds.
  const costs=[...new Set(rows.map(p=>Number(costOf(p,s).toPrecision(8))))].sort((a,b)=>a-b);
  const grades=new Map(rows.map(p=>{const i=costs.indexOf(Number(costOf(p,s).toPrecision(8)));const frac=costs.length<=1?0:i/(costs.length-1);return[p.id,frac<=1/3?'great':frac<=2/3?'okay':'poor'];}));
  return{rows,base,frontier,grades};
}
export function stateFromURL(search){
  const params=new URLSearchParams(search),s={...defaults};
  for(const key of Object.keys(defaults)){if(!params.has(key))continue;const val=params.get(key);s[key]=typeof defaults[key]==='boolean'?val==='1':typeof defaults[key]==='number'?Number(val):val;}
  s.usage=Math.max(1,Math.min(100,Math.round(Number(s.usage)||100)));
  // Legacy migration: current -> v42 (preserves old shared views on v4.2 scale).
  if(params.has('benchmark')&&params.get('benchmark')==='current')s.benchmark='aa-intelligence-4.2';
  s.benchmark=normalizeBenchmark(s.benchmark);
  if(!['value','company'].includes(s.chartColors))s.chartColors='value';if(!['off','frontier','all'].includes(s.labels))s.labels='off';
  if(!['value','monthly','intelligence','allowance'].includes(s.sort))s.sort='value';if(!['all','medium','high'].includes(s.confidence))s.confidence='all';if(!['allowance','efficiency'].includes(s.bars))s.bars='efficiency';
  if(!['midpoint','peak','offpeak','all'].includes(s.scenario))s.scenario='midpoint';
  return s;
}
export function queryFor(s){const params=new URLSearchParams();for(const[key,val]of Object.entries(s))if(key in defaults&&val!==defaults[key])params.set(key,typeof val==='boolean'?(val?'1':'0'):String(val));return params.toString();}
export function benchmarkLabel(s,meta){
  const b=normalizeBenchmark(s.benchmark);
  if(meta?.benchmarks?.[b]?.label)return meta.benchmarks[b].label;
  return benchmarkInfo(meta,b).label;
}
export function csvFor(rows,s,meta){
  const b=normalizeBenchmark(s.benchmark);
  const headers=['Model','Subscription','Provider','Monthly USD','Effective USD per million tokens','Usable tokens at selected utilization','Utilization percent','Benchmark','Benchmark version','Benchmark date','Intelligence score','Benchmark variant','Score match','AA estimated','Allowance confidence','Offer conditions','GLM scenario','Pricing snapshot','Pricing commit','Benchmark source','Match notes'];
  const vals=rows.map(p=>{
    const conds=conditionsFor(p).map(c=>c.label).join('; ');
    return [p.display,p.plan,p.vendor,p.price_usd,costOf(p,s).toFixed(8),Math.round(allowanceOf(p,s)),s.usage,benchmarkLabel(s,meta),(BENCHMARKS[b]||{}).version||'',meta?.benchmarks?.[b]?.date||meta?.aaDate||'',scoreOf(p,{benchmark:b})??'',variantOf(p,{benchmark:b}),b==='aa-intelligence-4.1.1'||b==='aa-coding-1.4'?'archived':matchOf(p,{benchmark:b}),estimatedOf(p,{benchmark:b})?'yes':'',p.confidence,conds,p.scenario||'',meta.pricingDate,meta.commit,sourceOf(p,{benchmark:b},meta),noteOf(p,{benchmark:b})];
  });
  const safe=v=>{let str=String(v??'');if(/^[=+@\-\t\r]/.test(str))str="'"+str;return '"'+str.replaceAll('"','""')+'"';};return[headers,...vals].map(r=>r.map(safe).join(',')).join('\r\n');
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
