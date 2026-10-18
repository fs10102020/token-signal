import {t,tCount,getLang,setLang,validLang,applyTranslations,periodLabel,LANG_KEY,RTL_LANGS} from './i18n.js';
import {SOURCE_REPO,defaults,money,precise,tokens,escapeHTML as esc,normalize,validatePayload,validateRefresh,validateMeta,pricingAuditFor,scoreOf,variantOf,sourceOf,estimatedOf,selfReportedOf,matchOf,noteOf,conditionsFor,rowFlags,workloadBasis,costOf,allowanceOf,selectRows,rangeError,rangeIssues,stateFromURL,queryFor,csvFor,benchmarkLabel,benchmarkInfo,normalizeBenchmark,stableColor,planKey,isFutureActive,providerList,usdLabel,BOARD_BENCHMARKS,expandConfigurations,inFeeBand,feeBandLabel,confidenceLevelLabel} from './model.js';
import {loadStore,saveStore,addView,removeView,toggleWatch,exportStore,parseImport,emptyStore,setBudgets,BUDGET_DEFAULTS} from './views.js';
import {loadProviders,saveProviders,exportProviders,parseProviders,providerPoints} from './providers.js';
import {layoutLabels,directionalPoint,pickNearest,slotOffsets,stepLabelPhysics,logTicks,viewStep,zoomWindow,panWindow} from './chart.js';
import {barsSignatureOf,canonicalIdOf,rowForOf,gradeFor,confidenceCellFor,chartDomainFor,chartViewFor,minChartSpanFor,chartIsFit,chartIsMaxZoom} from './app-core.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>`<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
let data,meta,all=[],state=stateFromURL(location.search),selection={rows:[],base:[],frontier:[],grades:new Map()},page=1,chosen=new Set(),toastTimer,lastFocus,lastFocusChart=false,integrity=null;
let barsLimit=5, highlightedKey=null, views=loadStore(localStorage), watchingView=false;
// Legend scoping: clicking a color-key entry filters the whole view to that
// company or plan (upstream's legend click-to-filter). Transient on purpose —
// the active-filter chip and a second click both clear it.
let legendFilter=null;
// Phase 4.5: lazily-loaded board configurations for the All-configurations view.
// Module-cached so /data/board-configurations.json is fetched at most once.
let boardConfigTable=null, boardConfigPromise=null;
function loadBoardConfigurations(){
  if(boardConfigTable)return Promise.resolve(boardConfigTable);
  if(!boardConfigPromise){
    boardConfigPromise=fetch('/data/board-configurations.json',{cache:'no-store'})
      .then(r=>{if(!r.ok)throw new Error('board configurations '+r.status);return r.json();})
      .then(json=>{boardConfigTable=json;return json;})
      .catch(()=>null);
  }
  return boardConfigPromise;
}
// Phase 5.3: browser-local custom relay providers. Custom points flow through
// normalize() itself, so an exact slug/display match reuses reviewed scores
// and upstream board columns while unmatched models stay unscored. There is
// deliberately no fuzzy matching: anything normalize() cannot resolve exactly
// keeps match 'unmatched' and no inferred score.
function customProviderPoints(){
  if(!data||!meta)return [];
  let pts=[];
  try{pts=providerPoints(loadProviders(localStorage),meta);}catch{return [];}
  if(!pts.length)return [];
  const bySlug=new Map(), byDisplay=new Map();
  for(const r of data.points||[]){
    if(r&&typeof r.model==='string'&&!bySlug.has(r.model))bySlug.set(r.model,r);
    if(r&&typeof r.model_display==='string'&&r.model_display&&!byDisplay.has(r.model_display))byDisplay.set(r.model_display,r);
  }
  const mix=data.mix||{cache:0.97,input:0.025,output:0.005};
  const seen=new Set(), raw=[];
  for(const q of pts){
    if(!q||typeof q.id!=='string'||seen.has(q.id))continue;
    seen.add(q.id);
    const match=bySlug.get(q.model)||byDisplay.get(q.model)||null;
    const rate=q.custom||{};
    const blended=(Number(rate.cache)||0)*(Number(mix.cache)||0)+(Number(rate.input)||0)*(Number(mix.input)||0)+(Number(rate.output)||0)*(Number(mix.output)||0);
    if(!(blended>0))continue;
    const rawPoint={id:q.id,model:match?match.model:q.model,model_display:q.model_display||q.model,
      plan:q.plan,plan_en:q.plan_en||q.plan,vendor:'Custom',billing:'metered',unmetered:false,
      price_usd:null,real_usd_per_mtok:blended,
      custom:{input:Number(rate.input)||0,output:Number(rate.output)||0,cache:Number(rate.cache)||0},
      source:'local relay provider'};
    if(match)for(const [k,v] of Object.entries(match))if(k.includes('__'))rawPoint[k]=v;
    raw.push(rawPoint);
  }
  if(!raw.length)return [];
  try{
    return normalize({generatedAt:data.generatedAt,boards:data.boards,mix:data.mix,points:raw},meta)
      .map(n=>({...n,price_usd:null,vendor:'Custom',source:'local relay provider'}));
  }catch{return [];}
}
function rebuildAll(){all=normalize(data,meta).concat(customProviderPoints());}
function refreshCustomPoints(){
  if(!data||!meta)return;
  rebuildAll();
  chosen=new Set([...chosen].filter(id=>all.some(p=>p.id===id)));
  populateProviders();render();
}
// Device-local language preference; the URL param wins when present and is
// persisted, mirroring how the other shareable state round-trips. The html
// lang attribute, the document title and every rendered string follow.
function readStoredLang(){try{return validLang(localStorage.getItem(LANG_KEY));}catch{return null;}}
function writeStoredLang(value){try{localStorage.setItem(LANG_KEY,value);}catch{}}
// The html lang/dir attributes follow the active locale. ar and ur render
// right-to-left; every other locale stays ltr. The chart axis arrow and the
// left/right color-key wording keep their written directions by design (they
// read as "company / plan" labels, not as layout directions). Write each
// attribute only when it differs: repeated calls on the boot/popstate paths
// must not re-write html attributes, since each write invalidates selector and
// style work for the whole document for no visible change.
function applyDocumentLang(){
  const active=getLang(),dir=RTL_LANGS.includes(active)?'rtl':'ltr',root=document.documentElement;
  if(root.lang!==active)root.lang=active;
  if(root.dir!==dir)root.dir=dir;
}
function syncLanguage(){
  const target=validLang(state.lang)||'en';
  if(target===getLang())return;
  setLang(target);
  applyDocumentLang();
  writeStoredLang(target);
  applyTranslations(document);
  rebuildAll();
  populateProviders();
}
function initLanguage(){
  const params=new URLSearchParams(location.search);
  const stored=readStoredLang();
  // URL ?lang= is authoritative in this tab load; otherwise the device preference.
  if(!params.has('lang')&&stored)state={...state,lang:stored};
  setLang(validLang(state.lang)||'en');
  writeStoredLang(getLang());
  applyTranslations(document);
  applyDocumentLang();
  const select=$('#lang-mode');if(select)select.value=getLang();
}
let rankingView=(()=>{const cols={score:true,fee:true,cost:true,tokens:true,confidence:true};try{const raw=JSON.parse(localStorage.getItem('ts-ranking-view')||'{}');for(const key of Object.keys(cols))if(typeof raw?.columns?.[key]==='boolean')cols[key]=raw.columns[key];return{columns:cols,density:raw?.density==='comfortable'?'comfortable':'compact'};}catch{return{columns:cols,density:'compact'};}})();
function saveRankingView(){try{localStorage.setItem('ts-ranking-view',JSON.stringify(rankingView));}catch{}}
function applyRankingView(){
  const table=$('.ranking-table');
  for(const key of ['score','fee','cost','tokens','confidence'])table.toggleAttribute('data-hide-'+key,!rankingView.columns[key]);
  table.dataset.density=rankingView.density;
  for(const input of $$('[data-column]'))input.checked=!!rankingView.columns[input.dataset.column];
  for(const input of $$('input[name="rank-density"]'))input.checked=rankingView.density===input.value;
}
async function copyRow(id){
  const p=rowFor(id);if(!p)return;
  const text=[p.display,p.plan,`$${p.price_usd}/mo`,p.unmetered?t('row.unmetered'):`${precise(costOf(p,state))}/1M`,tokens(allowanceOf(p,state))].join(' | ');
  try{await navigator.clipboard.writeText(text);}
  catch{const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');document.body.append(ta);ta.select();try{document.execCommand('copy');}finally{ta.remove();}}
  toast(t('toast.rowCopied'));
}
let resultsTimer;
let plot=null;
// Chart view window: {x0,x1} in log10 cost, {y0,y1} in score. Equals the data
// domain at fit; kept across re-renders while the domain is unchanged.
let chartCtx=null,chartDom=null,chartView=null,panGesture=null,panEndedAt=0,panFrame=0,panPending=null,wheelZoom=null,wheelFrame=0;
// Point selection is transient and never enters the share URL.
const ix={hovered:null,selected:null,focused:null,restoring:false,raf:0,pointer:null,geometry:null};
const pageSize=12;
const gradeName=g=>t('grade.'+g);
const aliases={OpenAI:'OA',Anthropic:'AN',xAI:'XA',Cursor:'CU',Kimi:'KI',GLM:'GL',MiniMax:'MM',Alibaba:'AL',OpenCode:'OC',Command:'CC',Ollama:'OL',DeepSeek:'DS'};
const shortPlan=p=>p.plan.replace('ChatGPT ','').replace('Claude ','').replace(' (Sep 14+)','').replace(' (existing customer',' (existing').replace(' (new customer',' (new').replace('MiniMax Token Plan ','').replace('GLM Coding ','GLM ').replace('Membership ','');
function scoreText(p){
  const s=scoreOf(p,state);
  if(s==null)return '—';
  const est=estimatedOf(p,state)?' *':'';
  const sr=selfReportedOf(p,state)?' †':'';
  return (Number.isInteger(s)?String(s):s.toFixed(1))+est+sr;
}
const benchmarkName=()=>benchmarkLabel(state,meta);
// Kind-aware score noun: coding/agentic/arena boards and reviewed intelligence
// versions each name the score column, chart axis and detail stats.
const scoreLabel=kind=>t(kind==='coding'?'scoreLabel.coding':kind==='agentic'?'scoreLabel.agentic':kind==='arena'?'scoreLabel.arena':'scoreLabel.intelligence');
// Scenario ids are state (URLs, saved views, CSV); every user-visible label
// routes through the dictionary in all twelve locales, raw id as the fallback.
const SCENARIO_IDS=['offpeak','peak','midpoint','all'];
const scenarioLocal=id=>SCENARIO_IDS.includes(id)?t('scenario.'+id):id;
const scoreTermKey=kind=>kind==='coding'?'term.scoreCoding':kind==='agentic'?'term.scoreAgentic':kind==='arena'?'term.scoreArena':'term.scoreIntelligence';
const scoreTitleKey=kind=>kind==='coding'?'th.scoreCoding':kind==='agentic'?'th.scoreAgentic':kind==='arena'?'th.scoreArena':'th.scoreIntelligence';
// Phone card labels ride the row markup so styles.css can resolve them with
// attr(data-card-label) instead of hardcoding English strings per column. The
// score noun follows the active benchmark kind; the other names are the
// dictionary's column labels. English keeps its historical short fee/cost
// labels ("MONTHLY", "USD / 1M") so the English phone layout is unchanged.
function cardLabels(kind){
  const en=getLang()==='en';
  return{
    score:scoreLabel(kind).toUpperCase(),
    confidence:t('th.confidence'),
    fee:en?'MONTHLY':t('th.fee'),
    cost:en?'USD / 1M':t('th.cost')
  };
}
const estimated=p=>estimatedOf(p,state);
// All-configurations rows mint "<base>::<configuration_id>" ids that never
// enter `all`; actions resolve them to the base offer and saved state
// (watchlist, comparison, grades) canonicalizes to the base id so every
// lookup, filter and persisted record stays valid.
function canonicalId(id){return canonicalIdOf(id,all);}
function rowFor(id){return rowForOf(id,selection.rows,all);}
function gradeOf(id){return gradeFor(id,selection.grades,all);}
const grade=p=>gradeOf(p.id);
// Confidence column: boards display score-mapping confidence while the
// confidence filter applies allowance confidence; † marks a value where the
// two disagree (documented in the glossary).
function confidenceCell(p){return confidenceCellFor(p,state);}
const planColor=p=>meta.categoricalColors?.['plan:'+planKey(p)]||stableColor(planKey(p),'plan');
const companyColor=p=>meta.categoricalColors?.['company:'+p.company]||stableColor(p.company,'company');
const legendFilterMatches=p=>!legendFilter||(legendFilter.attr==='data-key-plan'?planKey(p)===legendFilter.value:p.company===legendFilter.value);
// Theme: device preference by default, persisted locally, never in share URLs.
function initTheme(){
  const root=document.documentElement;
  let mode='system', accent='blue';
  try{
    mode=localStorage.getItem('ts-theme-mode')||'system';
    accent=localStorage.getItem('ts-theme-accent')||'blue';
  }catch{}
  if(!['system','dark','light'].includes(mode))mode='system';
  if(!['blue','lime','teal','violet','amber'].includes(accent))accent='blue';
  let themeFrame=0;
  const apply=(instant=false)=>{
    if(instant){cancelAnimationFrame(themeFrame);root.classList.add('theme-changing');}
    let resolved=mode;
    if(mode==='system'){resolved=(matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';}
    root.dataset.theme=resolved;root.dataset.accent=accent;
    root.style.colorScheme=resolved;
    $('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--bg').trim();
    const mm=$('#theme-mode'), ma=$('#theme-accent');
    if(mm)mm.value=mode; if(ma)ma.value=accent;
    if(instant){void document.body.offsetWidth;themeFrame=requestAnimationFrame(()=>root.classList.remove('theme-changing'));}
  };
  apply();
  try{matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if(mode==='system')apply(true);});}catch{}
  $('#theme-mode')?.addEventListener('change',e=>{mode=e.target.value;try{localStorage.setItem('ts-theme-mode',mode);}catch{}apply(true);});
  $('#theme-accent')?.addEventListener('change',e=>{accent=e.target.value;try{localStorage.setItem('ts-theme-accent',accent);}catch{}apply(true);});
}
function gradeColor(g){return g==='great'?'var(--ok)':g==='poor'?'var(--bad)':'var(--warn)';}
function toast(text){
  clearTimeout(toastTimer);
  $('#toast').hidden=true;$('#modal-status').hidden=true;
  // Native dialogs live above the document, so their feedback must live inside them.
  const target=$('#modal').open?$('#modal-status'):$('#toast');
  target.textContent=text;target.hidden=false;toastTimer=setTimeout(()=>target.hidden=true,4500);
}
function modal(title,html){$('#modal-status').hidden=true;if(!$('#modal').open){lastFocus=document.activeElement;lastFocusChart=!!lastFocus?.closest('#scatter,#chart-selection');}$('#modal-content').innerHTML=html;const heading=$('#modal-content h2');if(heading){heading.id='modal-title';$('#modal').setAttribute('aria-labelledby',heading.id);}$('#modal-eyebrow').textContent=title;$('#modal').showModal();$('#modal').scrollTop=0;$('#close-modal').focus();}
function closeModal(){$('#modal').close();const usable=el=>el?.isConnected&&el.getClientRects().length&&!el.disabled;const fallback=lastFocusChart?(plot?.byId.get(ix.selected)?.el||$('#chart-labels')):$('#mobile-filter');(usable(lastFocus)?lastFocus:fallback)?.focus({preventScroll:true});}
function syncForm(){const lm=$('#lang-mode');if(lm)lm.value=getLang();for(const el of $('#filter-form').elements){if(!(el.name in state))continue;if(el.type==='checkbox')el.checked=state[el.name];else el.value=state[el.name];}$('#chart-colors').value=state.chartColors;$('#chart-labels').value=state.labels;$('#sort').value=state.sort;$('#show-api').checked=state.api;$('#usage-output').textContent=state.usage+'%';$$('[data-bars]').forEach(b=>{const active=b.dataset.bars===state.bars;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});$$('[data-fee-band]').forEach(b=>{const active=b.dataset.feeBand===state.feeBand;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  syncProviderPicker();}
function updateURL(){const q=queryFor(state);history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);}
function apply(patch={},resetPage=true){const prevKey=barsSignature();state={...state,...patch};syncLanguage();if(resetPage)page=1;if(barsSignature()!==prevKey)barsLimit=5;syncForm();updateURL();render();}
function barsSignature(){return barsSignatureOf(state);}
function describeWith(el,id,active){
  const ids=new Set((el.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
  if(active)ids.add(id);else ids.delete(id);
  if(ids.size)el.setAttribute('aria-describedby',[...ids].join(' '));else el.removeAttribute('aria-describedby');
}
function clearResultsStatus(){
  const status=$('#results-status');
  if(status?.textContent)status.textContent='';
}
function announceResults(delay=0){
  clearTimeout(resultsTimer);
  if(rangeError(state)){clearResultsStatus();return;}
  resultsTimer=setTimeout(()=>{
    if(rangeError(state)){clearResultsStatus();return;}
    const count=selection.rows.length,sort=$('#sort').selectedOptions[0].textContent;
    const summary=count?tCount('announce.results',count,{count,from:(page-1)*pageSize+1,to:Math.min(page*pageSize,count),sort}):t('announce.none');
    const status=$('#results-status');
    if(status.textContent!==summary)status.textContent=summary;
  },delay);
}
function render(){
  performance.mark('ts-render-start');
  const selectedPool=legendFilter?all.filter(legendFilterMatches):all;
  selection=selectRows(watchingView?selectedPool.filter(p=>views.watching.includes(p.id)):selectedPool,state);
  // Phase 4.5: All-configurations view for board benchmarks. Best path untouched.
  if(state.configuration==='all'&&BOARD_BENCHMARKS[normalizeBenchmark(state.benchmark)]){
    if(boardConfigTable){
      try{selection.rows=expandConfigurations(selection.rows.map(r=>r),boardConfigTable,state.benchmark);}catch{}
    }else{
      // Render best rows now; re-render with expanded rows once the lazy fetch lands.
      // Fetch failure resolves to null and keeps the best-rows fallback.
      loadBoardConfigurations().then(cfg=>{
        if(!cfg)return;
        if(state.configuration!=='all')return;
        if(!BOARD_BENCHMARKS[normalizeBenchmark(state.benchmark)])return;
        try{selection.rows=expandConfigurations(selection.rows.map(r=>r),cfg,state.benchmark);}catch{return;}
        render();
      });
    }
  }
  const rows=selection.rows;
  const staleWatch=watchingView?views.watching.filter(id=>!all.some(p=>p.id===id)).length:0;
  const watchNote=$('#watch-note');
  if(watchNote){watchNote.hidden=!watchingView||staleWatch===0;watchNote.textContent=staleWatch>0?tCount('watch.note',staleWatch,{count:staleWatch}):'';}
  page=Math.max(1,Math.min(page,Math.ceil(rows.length/pageSize)||1));
  const rc=$('#result-count');if(rc)rc.textContent=rows.length;
  $('#usage-output').textContent=state.usage+'%';
  const issues=rangeIssues(state),invalid=new Set(issues.flatMap(issue=>issue.fields));
  $('#filter-validation').textContent=issues.map(issue=>issue.message).join(' ');
  for(const name of ['priceMin','priceMax','scoreMin','scoreMax']){
    const input=$('#filter-form').elements.namedItem(name),active=invalid.has(name);
    if(active)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    describeWith(input,'filter-validation',active);
  }
  if(issues.length){clearTimeout(resultsTimer);clearResultsStatus();}
  const hasRange=state.scoreMin!==''||state.scoreMax!=='';
  $('#unscored').disabled=hasRange||state.frontier;
  const hint=$('#unscored-hint');
  hint.hidden=!$('#unscored').disabled;
  hint.textContent=hint.hidden?'':t(hasRange&&state.frontier?'unscored.hintBoth':hasRange?'unscored.hintRange':'unscored.hintFrontier');
  describeWith($('#unscored'),'unscored-hint',!hint.hidden);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  $('#benchmark-hint').textContent=(binfo.date?`${binfo.label} · ${binfo.date}. `:`${binfo.label}. `)+t('benchmark.hintSuffix');
  $$('[data-budget]').forEach(b=>{const active=String(state.priceMax)===b.dataset.budget&&state.priceMin==='';b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  $$('[data-preset]').forEach(b=>{
    const n=b.dataset.preset;
    // The "Current offers" chip is active only while the view equals what
    // clicking it would produce: every filter it resets is still at default.
    const isAll=n==='all'&&!state.q&&!state.priceMax&&!state.priceMin&&!state.scoreMin&&!state.scoreMax&&!state.frontier&&!state.intro&&!state.special&&!state.unique&&state.unscored&&state.confidence==='all'&&state.scenario==='midpoint'&&state.sort==='value'&&state.provider==='all'&&!watchingView;
    b.classList.toggle('active',isAll
      ||(n==='budget20'&&String(state.priceMax)==='20'&&state.priceMin==='')
      ||(n==='premium'&&String(state.priceMin)==='100')
      ||(n==='intro'&&state.intro)
      ||(n==='intelligence'&&benchmarkInfo(meta,state.benchmark).threshold!=null&&String(state.scoreMin)===(String(benchmarkInfo(meta,state.benchmark).threshold)))
      ||(n==='frontier'&&state.frontier));
    b.setAttribute('aria-pressed',String(b.classList.contains('active')));
  });
  renderStats();renderScatter();renderBars();renderTable();renderCompareTray();renderMobileSummary();syncWatchUI();syncBudgetPresets();
  $('#active-filters').innerHTML=activeFilterChips().join('');
  syncSectionResets();
  performance.mark('ts-render-end');performance.measure('ts-render','ts-render-start','ts-render-end');
}
function renderStats(){
  const rows=selection.rows;
  const cheapest=[...rows].filter(p=>!p.unmetered).sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  const strongest=[...rows].filter(p=>scoreOf(p,state)!=null).sort((a,b)=>scoreOf(b,state)-scoreOf(a,state)||costOf(a,state)-costOf(b,state))[0];
  const budget=[...rows].sort((a,b)=>a.price_usd-b.price_usd)[0];
  const stat=(label,val,unit,ic)=>`<div class="stat"><span class="eyebrow">${label}<span class="stat-icon">${icon(ic,'mini')}</span></span><strong>${val}${unit?`<em>${unit}</em>`:''}</strong></div>`;
  const _kind=benchmarkInfo(meta,state.benchmark).kind;
  const _scoreLabel=t(_kind==='coding'?'stats.highestCoding':_kind==='intelligence'?'stats.highestIntelligence':_kind==='arena'?'stats.highestArena':'stats.highestAgentic');
  $('#stats').innerHTML=stat(t('stats.options'),rows.length,'','grid')+stat(t('stats.lowestCost'),cheapest?precise(costOf(cheapest,state)):'—',t('stats.perMillion'),'bolt')+stat(_scoreLabel,strongest?scoreText(strongest):'—','','signal')+stat(t('stats.lowestFee'),budget?money(budget.price_usd):'—',t('stats.perMonth'),'arrow');
}
function renderMobileSummary(){
  const rows=selection.rows, cheapest=[...rows].filter(p=>!p.unmetered).sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  $('#mobile-summary-line').innerHTML=`<b>${rows.length}</b> ${tCount('summary.count',rows.length)} <span>${t('summary.from',{cost:cheapest?precise(costOf(cheapest,state)):'—'})}</span>`;
  $('#mobile-summary-details').innerHTML=$('#stats').innerHTML;
}
function getApiRows(){if(watchingView)return[];return all.filter(p=>p.billing==='metered'&&scoreOf(p,state)!=null&&(state.scoreMin===''||scoreOf(p,state)>=Number(state.scoreMin))&&(state.scoreMax===''||scoreOf(p,state)<=Number(state.scoreMax)));}
function renderScatter(){
  performance.mark('ts-chart-start');
  cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;ix.geometry=null;
  // A pending pan frame would project the previous view onto the new plot.
  if(panFrame)cancelAnimationFrame(panFrame);
  panFrame=0;panPending=null;
  plot=null;
  const scatter=$('#scatter');
  const focusedId=scatter.contains(document.activeElement)?document.activeElement.dataset.point:null;
  const panelFocus=$('#chart-selection').contains(document.activeElement)?document.activeElement.id:null;
  $('#landscape').classList.toggle('chart-expanded',state.expanded);
  const expandLabel=t(state.expanded?'chart.compact':'chart.expand');
  $('#expand-chart').setAttribute('aria-label',expandLabel);
  $('#expand-chart').title=expandLabel;
  $('#expand-chart use').setAttribute('href',state.expanded?'#i-compact':'#i-expand');
  $('#expand-chart').setAttribute('aria-pressed',String(state.expanded));
  $('#chart-focus-status').textContent='';
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const scoreName=scoreLabel(binfo.kind);
  $('#chart-title').textContent=t('chart.title',{score:scoreName});
  const scoreUpper=t(scoreTitleKey(binfo.kind));
  $('#score-column').textContent=scoreUpper;
  const scoreTerm=$('#score-column-term');
  if(scoreTerm)scoreTerm.setAttribute('aria-label',t(scoreTermKey(binfo.kind)));
  const scored=selection.rows.filter(p=>scoreOf(p,state)!=null&&costOf(p,state)>0),apis=state.api?getApiRows():[],points=[...scored,...apis];
  const _unmatched=selection.rows.length-scored.length;
  // The unmatched note is a disclosure: the summary keeps the reserved
  // chart-note line (CLS stays 0) and the per-point list is built lazily on
  // open so sparse boards do not pay for hundreds of hidden buttons.
  const unmatchedFold=$('#unmatched-note');
  if(unmatchedFold){
    unmatchedFold.dataset.count=String(_unmatched);
    unmatchedFold.open=false;
    const summary=$('#unmatched-summary');
    if(summary)summary.textContent=_unmatched?tCount('chart.unmatchedSummary',_unmatched,{count:_unmatched}):'';
    const list=$('#unmatched-list');if(list)list.innerHTML='';
  }
  // Sparse-board coverage: how many snapshot options carry a score on the
  // selected upstream board, so dashes read as coverage gaps, not breakage.
  // Never toggle `hidden` here: the empty note keeps its reserved chart-note
  // line from first paint (styles.css hides the empty state with visibility),
  // so gaining or losing text cannot shift the chart column and its CLS stays 0.
  const sparse=$('#sparse-note');
  if(sparse){
    const show=!!BOARD_BENCHMARKS[binfo.key]&&Number.isFinite(binfo.count)&&binfo.count<data.points.length;
    sparse.textContent=show?t('chart.sparse',{count:binfo.count,total:data.points.length,label:binfo.label}):'';
  }
  const keyEl=$('#color-key'), itemsEl=$('#color-key-items');
  keyEl.hidden=state.chartColors!=='company';
  if(state.chartColors==='company'){
    const companies=[...new Map(points.map(p=>[p.company,p])).values()];
    const plans=[...new Map(points.map(p=>[planKey(p),p])).values()];
    itemsEl.innerHTML='<b>'+esc(t('chart.keyCompanyHead'))+'</b>'+companies.map(p=>`<button class="key-item" data-key-company="${esc(p.company)}" aria-pressed="false"><i style="background:${esc(companyColor(p))}"></i>${esc(p.company)}</button>`).join('')
      +'<b>'+esc(t('chart.keyPlanHead'))+'</b>'+plans.map(p=>`<button class="key-item" data-key-plan="${esc(planKey(p))}" aria-pressed="false"><i style="background:${esc(planColor(p))}"></i>${esc(shortPlan(p))}</button>`).join('');
  } else itemsEl.innerHTML='';
  if(!points.length){if(fx){fx.stop();fx=null;}scatter.innerHTML=`<div class="chart-empty">${esc(t('chart.empty'))}<small>${esc(t('chart.emptyHint'))}</small></div>`;ix.selected=null;ix.focused=null;renderChartSelection();syncZoomUI();if(focusedId||panelFocus)$('#chart-labels').focus({preventScroll:true});return;}
  const m=scatterMetrics();
  scatter.style.aspectRatio=`${m.W+10} / ${m.H}`;
  scatter.style.setProperty('--plot-height',m.H+'px');
  // Chart margins, for overlay chrome that must seat inside the plot rect.
  scatter.style.setProperty('--plot-inset-r',m.R+'px');
  scatter.style.setProperty('--plot-inset-b',m.B+'px');
  // The plot payload is cached so zoom/pan re-renders reuse it untouched.
  chartCtx={points,scored,binfo,scoreName};
  syncChartDomain(chartDomain(points));
  drawChartPlot(m);
  performance.mark('ts-chart-end');performance.measure('ts-chart-render','ts-chart-start','ts-chart-end');
}
function scatterMetrics(){
  const scatter=$('#scatter');
  const W=Math.max(240,scatter.clientWidth-10),H=Math.round(Math.max(310,Math.min(state.expanded?500:410,W*.6))),L=W<400?38:48,R=18,T=32,B=46,iw=W-L-R,ih=H-T-B;
  return{W,H,L,R,T,B,iw,ih};
}
function chartDomain(points){
  return chartDomainFor(points.map(p=>costOf(p,state)),points.map(p=>scoreOf(p,state)));
}
// The zoom/pan window survives a re-render that keeps the data domain (resize,
// expand); a changed domain — new filter, board or data — refits the view.
function syncChartDomain(dom){
  chartView=chartViewFor(dom,chartDom,chartView);
  chartDom=dom;
}
function isChartFit(){return chartIsFit(chartView,chartDom);}
function minChartSpan(dom){return minChartSpanFor(dom);}
function isChartMaxZoom(){return chartIsMaxZoom(chartView,chartDom);}
// px/py are scatter-local CSS pixels and stay pinned to the same value while
// the window scales by `factor` (<1 zooms in); the window never leaves the
// data domain and never shrinks past the per-axis minimum span.
function zoomChart(px,py,factor){
  if(!plot)return;
  const b=plot.bounds,dom=plot.dom,min=minChartSpan(dom);
  const fx=Math.min(1,Math.max(0,(px-b.x)/b.w)),fy=Math.min(1,Math.max(0,1-(py-b.y)/b.h));
  const hx=zoomWindow(chartView.x0,chartView.x1,dom.x0,dom.x1,fx,factor,min.x);
  const hy=zoomWindow(chartView.y0,chartView.y1,dom.y0,dom.y1,fy,factor,min.y);
  chartView={x0:hx.lo,x1:hx.hi,y0:hy.lo,y1:hy.hi};
  drawChartPlot();
}
function zoomAboutCenter(factor){if(!plot)return;const b=plot.bounds;zoomChart(b.x+b.w/2,b.y+b.h/2,factor);}
// Screen-pixel drag mapped 1:1 onto the starting window, so the content under
// the cursor stays under the cursor and clamping only kicks in at the edges.
function panChart(dxPx,dyPx,view0){
  if(!plot)return;
  const b=plot.bounds,dom=plot.dom;
  const dx=dxPx/b.w*(view0.x1-view0.x0),dy=dyPx/b.h*(view0.y1-view0.y0);
  const hx=panWindow(view0.x0,view0.x1,dom.x0,dom.x1,-dx);
  const hy=panWindow(view0.y0,view0.y1,dom.y0,dom.y1,dy);
  chartView={x0:hx.lo,x1:hx.hi,y0:hy.lo,y1:hy.hi};
  drawChartPlot();
}
function resetChartZoom(){
  if(!plot||!plot.dom)return;
  chartView={x0:plot.dom.x0,x1:plot.dom.x1,y0:plot.dom.y0,y1:plot.dom.y1};
  drawChartPlot();
}
function syncZoomUI(){
  const zin=$('#zoom-in'),zout=$('#zoom-out'),zreset=$('#zoom-reset');
  if(!zin||!zout||!zreset)return;
  const ready=!!plot&&!!chartView,fit=ready&&isChartFit();
  zin.disabled=!ready||isChartMaxZoom();
  zout.disabled=!ready||fit;
  zreset.disabled=!ready||fit;
}
// Draws (or redraws) the plot from chartCtx + chartView: grid, annotations,
// points, label layer and selection state all re-project on every view change.
// `m` (scatterMetrics) is passed by renderScatter, which already measured the
// box — re-reading clientWidth after its own style writes forced a second
// full layout flush inside the measured chart render; zoom/pan callers omit
// it and get a fresh measurement.
function drawChartPlot(m=scatterMetrics()){
  const scatter=$('#scatter'),{points,scored,binfo,scoreName}=chartCtx;
  const focusedId=scatter.contains(document.activeElement)&&document.activeElement.dataset?.point?document.activeElement.dataset.point:null;
  const panelFocus=$('#chart-selection').contains(document.activeElement)?document.activeElement.id:null;
  const previousSelection=ix.selected;
  ix.geometry=null;plot=null;
  const {W,H,L,R,T,B,iw,ih}=m;
  const {x0,x1,y0,y1}=chartView,fit=isChartFit();
  const scoreNameLower=scoreName.toLowerCase();
  const x=n=>L+(Math.log10(n)-x0)/(x1-x0)*iw,y=n=>T+ih-(n-y0)/(y1-y0)*ih;
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(t('chart.scatterAria',{label:binfo.label}))}" aria-describedby="chart-instructions"><defs><clipPath id="plot-clip"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs><rect x="${L}" y="${T}" width="${iw}" height="${ih}" class="chart-glow"/>`;
  // Fit views keep the historical decade-only grid; a zoomed window falls
  // back to 1-2-5 (and denser) ticks so it never loses its price references.
  for(const t of logTicks(x0,x1,{decadesOnly:fit})){const xx=x(t.value);svg+=`<line class="grid-line" x1="${xx}" y1="${T}" x2="${xx}" y2="${H-B}"/>`;if(t.label)svg+=`<text x="${xx}" y="${H-B+18}" text-anchor="middle">${tickLabel(t.value)}</text>`;}
  const yStep=fit?chartDom.step:viewStep(y1-y0);
  for(let i=Math.ceil((y0-1e-9)/yStep)*yStep;i<=y1+1e-9;i+=yStep){const yy=y(i);svg+=`<line class="grid-line" x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}"/><text x="${L-10}" y="${yy+3}" text-anchor="end">${Math.round(i)}</text>`;}
  svg+=`<text class="axis-label" x="${L}" y="14">${t(scoreTitleKey(binfo.kind))} ↑</text><text class="axis-label" x="${W/2}" y="${H-7}" text-anchor="middle">${esc(t('chart.axisX'))}</text><text x="${W-R}" y="14" text-anchor="end" class="chart-count">${esc(t('chart.count',{scored:scored.length,unscored:selection.rows.length-scored.length}))}</text>`;
  // Off-scale promotion fence: an unmetered ≈$0 row cannot sit on a log cost
  // axis, so it is fenced off at the plot's low-cost edge with its end date.
  const promos=selection.rows.filter(p=>p.unmetered);
  if(promos.length){
    const promoNames=promos.map(p=>p.display).join(', ');
    const until=promos[0].promo_until?t('chart.promoUntil',{date:promos[0].promo_until}):'';
    svg+=`<g class="promo-fence" aria-hidden="true"><line x1="${L}" y1="${T}" x2="${L}" y2="${H-B}"/><text x="${L+6}" y="${T+13}">≈$0${until}</text><title>${esc(t('chart.promoTitle',{names:promoNames,until}))}</title></g>`;
  }
  // The data layer (frontier line, markers, overlap badges) is clipped to the
  // plot rect: a zoomed or panned window extrapolates mark coordinates, and
  // nothing may paint or hit-test into the axis margins.
  svg+='<g clip-path="url(#plot-clip)">';
  const frontier=selection.frontier.filter(p=>scored.some(q=>q.id===p.id)).sort((a,b)=>costOf(a,state)-costOf(b,state));
  const linePoints=[];let last='';for(const p of frontier){const xy=`${x(costOf(p,state))},${y(scoreOf(p,state))}`;if(last!==xy)linePoints.push(xy);last=xy;}
  if(linePoints.length>1)svg+=`<polyline class="frontier-line" points="${linePoints.join(' ')}"/>`;
  const groups=new Map();for(const p of points){const key=costOf(p,state).toPrecision(7)+'|'+scoreOf(p,state);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
  const chartPoints=[];let idx=0;
  for(const group of groups.values()){
    const p=group[0],xx=x(costOf(p,state)),yy=y(scoreOf(p,state)),api=p.billing==='metered',g=gradeOf(p.id);
    const col=api?'var(--api)':gradeColor(g);
    const r=api?5:6;
    const members=group.map(q=>({plan:planKey(q),company:q.company}));
    const label=tCount(group.length>1?'point.labelOverlap':'point.label',group.length,{display:p.display,plan:p.plan,scoreName:scoreNameLower,score:scoreText(p),short:binfo.short,cost:precise(costOf(p,state)),count:group.length});
    const gid='split-'+idx++;
    if(state.chartColors==='company')svg+=`<defs><linearGradient id="${gid}" x1="0" x2="1" y1="0" y2="0"><stop offset="50%" stop-color="${esc(companyColor(p))}"/><stop offset="50%" stop-color="${esc(planColor(p))}"/></linearGradient></defs>`;
    const fill=state.chartColors==='company'?`url(#${gid})`:col;
    const stroke=api?'var(--api-stroke)':state.chartColors==='company'?'var(--key-stroke)':col;
    svg+=`<g class="plot-mark"><circle class="point" cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" tabindex="${idx===1?'0':'-1'}" role="button" aria-label="${esc(label)}" aria-pressed="false" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End Space Enter Escape" data-point="${esc(p.id)}" data-plan="${esc(planKey(p))}" data-company="${esc(p.company)}" data-overlap="${group.length}" data-members="${esc(JSON.stringify(members))}"></circle>`;
    if(group.length>1)svg+=`<text x="${xx}" y="${yy+2.5}" class="overlap-count" text-anchor="middle" aria-hidden="true">${group.length}</text>`;
    svg+='</g>';
    chartPoints.push({id:p.id,x:xx,y:yy,p,group,label,members,frontier:frontier.some(q=>group.some(g=>g.id===q.id))});
  }
  svg+='</g></svg>';
  scatter.innerHTML=svg+'<div class="label-layer" id="plot-labels" aria-hidden="true"></div><button class="icon-button" id="label-lock" type="button" aria-pressed="false" title="'+esc(t('chart.labelLock'))+'" aria-label="'+esc(t('chart.labelLock'))+'"><svg class="icon" aria-hidden="true"><use href="#i-unlock"/></svg></button>';
  plot={W,H,bounds:{x:L,y:T,w:iw,h:ih},dom:chartDom,points:chartPoints,byId:new Map(chartPoints.map(p=>[p.id,p]))};
  const dotEls=new Map();
  for(const el of scatter.querySelectorAll('.point'))dotEls.set(el.dataset.point,el);
  // One traversal for every point: a per-point `[data-point="..."]` selector
  // re-parses a fresh attribute selector string per dot and cost ~11ms cold
  // at chart densities past 150 points (measured under the perf profile).
  for(const p of plot.points){p.el=dotEls.get(p.id);p.mark=p.el.parentElement;}
  restoreChartHighlight();
  syncZoomUI();
  renderChartLabels();
  ix.selected=plot.points.find(p=>p.group.some(row=>row.id===previousSelection))?.id||null;
  ix.focused=plot.byId.has(ix.focused)?ix.focused:plot.points[0].id;
  // Only touch dots whose tabIndex actually changes: attr writes on all ~200
  // SVG circles dirtied style each render for 0-1 real changes.
  for(const p of plot.points){const tab=p.id===ix.focused?0:-1;if(p.el.tabIndex!==tab)p.el.tabIndex=tab;}
  ix.hovered=null;renderChartSelection();
  ix.restoring=true;
  if(focusedId)(plot.byId.get(focusedId)?.el||$('#chart-labels')).focus({preventScroll:true});
  if(panelFocus)(document.getElementById(panelFocus)||$('#chart-labels')).focus({preventScroll:true});
  ix.restoring=false;
}
const tickLabel=v=>'$'+(v>=100?Math.round(v).toLocaleString('en-US'):v.toLocaleString('en-US',{maximumFractionDigits:v>=10?1:v>=1?2:6}));

// ---- Chart label layer: static frontier chips and floating hover labels ----
let fx=null,labelsLocked=false;
function syncLabelLockUI(){
  const btn=$('#label-lock');if(!btn)return;
  btn.setAttribute('aria-pressed',String(labelsLocked));
  const use=btn.querySelector('use');
  if(use)use.setAttribute('href',labelsLocked?'#i-lock':'#i-unlock');
  btn.title=t(labelsLocked?'chart.labelUnlock':'chart.labelLock');
  btn.setAttribute('aria-label',btn.title);
}
function renderChartLabels(){
  const scatterEl=$('#scatter'),layer=$('#plot-labels');
  if(fx){fx.stop();fx=null;}
  if(!scatterEl||!layer)return;
  scatterEl.classList.toggle('floating-labels',state.labels==='floating');
  syncLabelLockUI();
  layer.innerHTML='<svg class="label-lines"></svg>';
  layer.classList.toggle('on',state.labels==='frontier');
  if(!plot||!plot.points.length)return;
  if(state.labels==='frontier')renderFrontierChips(scatterEl,layer);
  else if(state.labels==='floating')fx=startFloatingLabels(scatterEl,layer);
}
function renderFrontierChips(scatterEl,layer){
  const svg=scatterEl.querySelector('svg');if(!svg)return;
  // Zoomed views can push frontier points out of the plot; their chips would
  // otherwise be clamped onto the plot edge pointing nowhere, so skip them.
  const b=plot.bounds;
  const points=plot.points.filter(p=>p.frontier&&!p.el.classList.contains('point-dimmed')&&p.x>=b.x-10&&p.x<=b.x+b.w+10&&p.y>=b.y-10&&p.y<=b.y+b.h+10).slice(0,plot.W<400?2:3);
  const src=new Map(points.map(q=>[q.id,{x:q.x,y:q.y}]));
  const placed=layoutLabels(points,plot.bounds,{width:118,height:26,gap:6});
  const base=scatterEl.getBoundingClientRect(),m=svg.getScreenCTM();
  const to=(x,y)=>({x:m.a*x+m.c*y+m.e-base.left,y:m.b*x+m.d*y+m.f-base.top});
  // Build and append every chip before reading any of their boxes: the old
  // append -> getBoundingClientRect loop forced a full layout flush per chip
  // (3 chips meant 3 extra document layouts on every frontier render; measured
  // at +4 layouts / +80ms layout time per toggled render under 4x CPU).
  const chips=[];
  for(const {x,y,p} of placed){
    const name=p.display,label=name.length>24?name.slice(0,23)+'…':name;
    const p0=to(x,y);
    const chip=document.createElement('div');
    chip.className='model-chip frontier-label';chip.textContent=label;chip.title=name;
    chip.style.transform=`translate(${p0.x.toFixed(1)}px,${p0.y.toFixed(1)}px)`;
    chip.style.maxWidth='118px';
    chips.push({chip,p0,id:p.id});
  }
  layer.append(...chips.map(c=>c.chip));
  const lines=[];
  for(const {chip,p0,id} of chips){
    const cr=chip.getBoundingClientRect(),cl={x:cr.left-base.left,y:cr.top-base.top,w:cr.width,h:cr.height};
    const pt=src.get(id),pp=to(pt.x,pt.y);
    const ax=Math.min(Math.max(pp.x,cl.x),cl.x+cl.w),ay=Math.min(Math.max(pp.y,cl.y),cl.y+cl.h);
    if(Math.hypot(ax-pp.x,ay-pp.y)>10)lines.push(`<path class="label-line frontier-link" d="M${ax.toFixed(1)} ${ay.toFixed(1)}L${pp.x.toFixed(1)} ${pp.y.toFixed(1)}"/>`);
  }
  const lineSvg=layer.querySelector('.label-lines');
  lineSvg.setAttribute('viewBox',`0 0 ${base.width} ${base.height}`);
  lineSvg.innerHTML=lines.join('');
}
function startFloatingLabels(scatterEl,layer){
  const N=()=>scatterEl.clientWidth<480?3:5;
  const reducedFx=matchMedia('(prefers-reduced-motion: reduce)');
  const dot=document.createElement('i');
  dot.className='label-dot';dot.hidden=true;dot.setAttribute('aria-hidden','true');
  layer.append(dot);
  const lineSvg=layer.querySelector('.label-lines');
  let cards=[],cursor=null,cursorT=0,vel={x:0,y:0},raf=0,lastT=0,lastMove=0,visible=false,locked=labelsLocked,touch=null,clearTimer=0;
  const inView=p=>{const b=plot.bounds;return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;};
  const pool=()=>plot?plot.points.filter(p=>p.p.billing!=='metered'&&!p.el.classList.contains('point-dimmed')&&inView(p)):[];
  const localPoint=(cx,cy)=>{const r=scatterEl.getBoundingClientRect();return{x:cx-r.left,y:cy-r.top};};
  const boundsBox=()=>({minX:4,maxX:scatterEl.clientWidth-4,minY:4,maxY:scatterEl.clientHeight-6});
  const placeDot=()=>{if(!dot.hidden&&cursor)dot.style.transform=`translate(${cursor.x.toFixed(1)}px,${cursor.y.toFixed(1)}px)`;};
  const drawCards=()=>{
    for(const c of cards){
      c.el.style.transform=`translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`;
      c.el.dataset.anchor=`${Math.round(c.px)},${Math.round(c.py)}`;
      const ax=Math.min(Math.max(c.px,c.x),c.x+c.w),ay=Math.min(Math.max(c.py,c.y),c.y+c.h);
      c.path.setAttribute('d',`M${ax.toFixed(1)} ${ay.toFixed(1)}Q${((ax+c.px)/2+(c.py-ay)*.12).toFixed(1)} ${((ay+c.py)/2+(ax-c.px)*.12).toFixed(1)} ${c.px.toFixed(1)} ${c.py.toFixed(1)}`);
    }
    placeDot();
  };
  const loop=()=>{
    raf=0;
    const now=performance.now(),dt=Math.min(.05,(now-(lastT||now))/1000);lastT=now;
    if(!(dt>0)){raf=requestAnimationFrame(loop);return;}
    vel.x*=Math.exp(-8*dt);vel.y*=Math.exp(-8*dt);
    // A small cursor-velocity lead keeps labels beside the pointer; a large
    // one made them trail and oscillate, so it stays gentle.
    const lx=cursor.x+vel.x*.04,ly=cursor.y+vel.y*.04,bnd=boundsBox();
    for(const c of cards){c.tx=Math.min(bnd.maxX-c.w,Math.max(bnd.minX,c.slotX+lx));c.ty=Math.min(bnd.maxY-c.h,Math.max(bnd.minY,c.slotY+ly));}
    let mx=0;
    if(reducedFx.matches){for(const c of cards){c.x=c.tx;c.y=c.ty;c.vx=c.vy=0;}}
    else{let remaining=dt;while(remaining>0){const step=Math.min(1/120,remaining);remaining-=step;mx=stepLabelPhysics(cards,step,{bounds:bnd});}}
    drawCards();
    if(mx>2||performance.now()-lastMove<260)raf=requestAnimationFrame(loop);
  };
  const ensureLoop=()=>{if(!raf&&cards.length&&!reducedFx.matches)raf=requestAnimationFrame(loop);};
  // Outline every labeled point and paint it above the unlabeled points so a
  // leader line's target is unambiguous in a crowded cluster. Runs only when
  // the labeled set changes (retarget/clear), never per animation frame, so
  // the settled-idle contracts hold.
  let labeledIds=[];
  const syncLabeled=()=>{
    if(!plot){labeledIds=[];return;}
    const ids=new Set(cards.map(c=>c.id));
    for(const id of labeledIds)if(!ids.has(id))plot.byId.get(id)?.el.classList.remove('point-labeled');
    for(const c of cards){
      const pt=plot.byId.get(c.id);
      if(!pt)continue;
      pt.el.classList.add('point-labeled');
      // Reorder only when needed: appending an already-last child is a no-op
      // visually but still churns the SVG DOM on every mousemove.
      if(pt.mark.parentElement?.lastElementChild!==pt.mark)pt.mark.parentElement?.appendChild(pt.mark);
    }
    labeledIds=[...ids];
  };
  const clearLabeled=()=>{if(plot)for(const id of labeledIds)plot.byId.get(id)?.el.classList.remove('point-labeled');labeledIds=[];};
  const retarget=()=>{
    if(!cursor||!plot)return;
    const base=scatterEl.getBoundingClientRect();
    const geo=chartGeometry();
    const cands=[];for(const tp of pool()){const g=geo.get(tp.id);if(g)cands.push({id:tp.id,name:tp.p.display,x:g.x-base.left,y:g.y-base.top});}
    const seen=new Set(),near=[];
    for(const p of pickNearest(cands,cursor.x,cursor.y,cands.length)){
      if(seen.has(p.name))continue;seen.add(p.name);near.push(p);
      if(near.length>=N())break;
    }
    const offs=slotOffsets(N(),132,26);
    const busy=new Set(),keep=new Map(cards.map(c=>[c.id,c])),next=[];
    for(const p of near){
      const ang=Math.atan2(p.y-cursor.y,p.x-cursor.x);
      let best=-1,bestD=1e9;
      offs.forEach((o,i)=>{if(busy.has(i))return;const sa=Math.atan2(o[1]+13,o[0]+66);let d=Math.abs(sa-ang);d=Math.min(d,Math.PI*2-d);if(d<bestD){bestD=d;best=i;}});
      if(best<0)best=0;
      busy.add(best);
      let c=keep.get(p.id);
      if(!c){
        const el=document.createElement('div');
        el.className='model-chip';el.textContent=p.name;el.title=p.name;
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('class','label-line');
        layer.append(el);lineSvg.append(path);
        c={id:p.id,name:p.name,el,path,x:cursor.x,y:cursor.y,vx:0,vy:0,w:0,h:0,tx:cursor.x,ty:cursor.y,slotX:0,slotY:0,px:0,py:0};
        c.w=el.offsetWidth||120;c.h=el.offsetHeight||26;
      }
      c.x=Math.max(4,Math.min(base.width-c.w-4,c.x));
      c.y=Math.max(4,Math.min(base.height-c.h-6,c.y));
      c.slotX=offs[best][0];c.slotY=offs[best][1];
      c.px=p.x;c.py=p.y;
      next.push(c);
    }
    for(const c of cards)if(!next.includes(c)){c.el.remove();c.path.remove();}
    cards=next;
    syncLabeled();
    if(reducedFx.matches){const lx=cursor.x,ly=cursor.y;for(const c of cards){c.tx=c.slotX+lx;c.ty=c.slotY+ly;c.x=c.tx;c.y=c.ty;c.vx=c.vy=0;}}
    drawCards();
  };
  const clearCards=()=>{for(const c of cards){c.el.remove();c.path.remove();}cards=[];clearLabeled();if(raf)cancelAnimationFrame(raf);raf=0;};
  const showLayer=()=>{clearTimeout(clearTimer);if(!visible){visible=true;layer.classList.add('on');}};
  const moveCursor=(cx,cy,now)=>{
    const pos=localPoint(cx,cy);
    if(cursor){const dt=Math.max(8,now-cursorT)/1000;vel={x:Math.max(-4000,Math.min(4000,(pos.x-cursor.x)/dt)),y:Math.max(-4000,Math.min(4000,(pos.y-cursor.y)/dt))};}
    cursor=pos;cursorT=now;lastMove=now;
  };
  const onMove=e=>{
    if(!plot||state.labels!=='floating')return;
    if(e.pointerType==='touch'){
      if(!touch||e.pointerId!==touch.id)return;
      if(!touch.moved&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<8)return;
      touch.moved=true;
      if(locked)return;
      showLayer();moveCursor(e.clientX,e.clientY,performance.now());
      dot.hidden=false;placeDot();
      retarget();ensureLoop();
      return;
    }
    if(locked)return;
    showLayer();moveCursor(e.clientX,e.clientY,performance.now());retarget();ensureLoop();
  };
  const onDown=e=>{
    if(!plot||state.labels!=='floating')return;
    if(e.pointerType==='touch'&&e.isPrimary)touch={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  };
  const onUp=e=>{if(e.pointerType==='touch')touch=null;if(visible)lastMove=performance.now();};
  const onLeave=()=>{
    if(!plot||locked||!dot.hidden)return;
    visible=false;layer.classList.remove('on');
    clearTimeout(clearTimer);
    clearTimer=setTimeout(()=>{if(!visible){clearCards();}},220);
  };
  const onScroll=()=>{if(visible&&plot&&cursor){retarget();drawCards();}};
  const stop=()=>{
    if(raf)cancelAnimationFrame(raf);raf=0;
    clearTimeout(clearTimer);
    scatterEl.removeEventListener('pointermove',onMove);
    scatterEl.removeEventListener('pointerdown',onDown);
    scatterEl.removeEventListener('pointerup',onUp);
    scatterEl.removeEventListener('pointercancel',onUp);
    scatterEl.removeEventListener('pointerleave',onLeave);
    window.removeEventListener('scroll',onScroll);
    for(const c of cards){c.el.remove();c.path.remove();}
    cards=[];clearLabeled();
  };
  scatterEl.addEventListener('pointermove',onMove);
  scatterEl.addEventListener('pointerdown',onDown);
  scatterEl.addEventListener('pointerup',onUp);
  scatterEl.addEventListener('pointercancel',onUp);
  scatterEl.addEventListener('pointerleave',onLeave);
  window.addEventListener('scroll',onScroll,{passive:true});
  return {stop,setLocked:v=>{locked=v;}};
}
// SVG view-box coordinates and CSS hit radii must use the same transform.
function chartGeometry(){
  if(!ix.geometry){
    const m=$('#scatter>svg').getScreenCTM();
    ix.geometry=new Map(plot.points.map(p=>[p.id,{x:m.a*p.x+m.c*p.y+m.e,y:m.b*p.x+m.d*p.y+m.f}]));
  }
  return ix.geometry;
}
function pointGroup(point){
  const geometry=chartGeometry(),origin=geometry.get(point.id),rows=new Map();
  for(const p of plot.points){const pos=geometry.get(p.id);if(Math.hypot(pos.x-origin.x,pos.y-origin.y)<14)for(const row of p.group)rows.set(row.id,row);}
  return [...rows.values()];
}
function renderChartSelection(){
  $$('#scatter .point-selected').forEach(el=>{el.classList.remove('point-selected');el.setAttribute('aria-pressed','false');});
  const panel=$('#chart-selection'),point=plot?.byId.get(ix.selected);
  if(!point){panel.innerHTML=`<p class="chart-selection-empty">${esc(t('chart.selectionEmpty'))}</p>`;return;}
  point.el.classList.add('point-selected');point.el.setAttribute('aria-pressed','true');
  const group=pointGroup(point),row=point.p;
  const measure=scoreLabel(benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).kind);
  const title=group.length>1?tCount('chart.nearTitle',group.length,{count:group.length}):row.display;
  const subtitle=group.length>1?t('chart.nearSubtitle'):`${shortPlan(row)} · ${row.vendor}`;
  const metrics=group.length>1?'':`<p class="chart-selection-metrics"><span>${esc(measure)}: <strong>${scoreText(row)}${matchOf(row,state)==='alias'?' ≈':''}</strong></span><span>${t('chart.metricsCost',{cost:precise(costOf(row,state))})}</span></p>`;
  panel.innerHTML=`<div class="chart-selection-content"><h3 title="${esc(title)}">${esc(title)}</h3><p>${esc(subtitle)}</p>${metrics}</div><div class="chart-selection-actions"><button class="button small" id="chart-selection-detail">${t(group.length>1?'chart.chooseBtn':'chart.selectBtn')}</button><button class="text-button" id="clear-chart-focus">${t('chart.clearBtn')}</button></div>`;
}
function setHover(id){
  if(ix.hovered===id)return;
  if(ix.hovered)plot?.byId.get(ix.hovered)?.el.classList.remove('point-hovered');
  ix.hovered=id;
  if(id)plot?.byId.get(id)?.el.classList.add('point-hovered');
}
function selectChart(id,{announce=true}={}){
  if(id&&!plot?.byId.has(id))return;
  if(ix.selected===id)return;
  ix.selected=id;renderChartSelection();
  if(announce)$('#chart-focus-status').textContent=id?t('chart.focusSelected',{name:plot.byId.get(id).p.display}):t('chart.focusCleared');
}
function clearChartFocus(){cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;selectChart(null);setHover(null);}
function pointerPoint(event){
  const target=event.target.closest?.('.point');
  if(target&&!target.classList.contains('point-dimmed'))return plot.byId.get(target.dataset.point)||null;
  const geometry=chartGeometry();let nearest=null,distance=12**2;
  for(const p of plot.points){if(p.el.classList.contains('point-dimmed'))continue;const pos=geometry.get(p.id),d=(pos.x-event.clientX)**2+(pos.y-event.clientY)**2;if(d<distance){nearest=p;distance=d;}}
  return nearest;
}
function highlightChart(item){
  if(!plot)return;
  const pk=item?.dataset.keyPlan,co=item?.dataset.keyCompany;
  // Iterate the plot model (each point carries its parsed members) instead of
  // re-querying every dot and re-parsing its data-members JSON per render.
  for(const p of plot.points){
    const matches=!item||p.members.some(m=>(!pk||m.plan===pk)&&(!co||m.company===co));
    p.el.classList.toggle('point-dimmed',!matches);
    p.el.classList.toggle('point-highlighted',!!item&&matches);
  }
}
function restoreChartHighlight(){
  const keys=$('#color-key-items');
  const active=state.chartColors==='company'&&highlightedKey?keys.querySelector(`[${highlightedKey.attr}="${CSS.escape(highlightedKey.value)}"]`):null;
  $$('.key-item').forEach(b=>{
    const filtered=!!legendFilter&&((legendFilter.attr==='data-key-plan'&&b.dataset.keyPlan===legendFilter.value)||(legendFilter.attr==='data-key-company'&&b.dataset.keyCompany===legendFilter.value));
    b.classList.toggle('active',filtered);
    b.setAttribute('aria-pressed',String(b===active||filtered));
  });
  highlightChart(active);
}
function renderBars(){
  const metric=p=>state.bars==='allowance'?allowanceOf(p,state):1e6/costOf(p,state);
  const finite=p=>Number.isFinite(metric(p))&&metric(p)>0;
  // Fee bands scope the allowance list to one monthly-fee range (upstream's
  // allowance-fee-bands config); the undivided view keeps every row.
  const bandOn=state.feeBand!=='all';
  const bandRows=bandOn?selection.rows.filter(p=>inFeeBand(p.price_usd,state.feeBand)):selection.rows;
  const sorted=bandRows.filter(finite).sort((a,b)=>metric(b)-metric(a)||a.price_usd-b.price_usd||a.id.localeCompare(b.id));
  const total=sorted.length;
  const rows=sorted.slice(0,Math.max(5,barsLimit));
  const max=rows.length?metric(rows[0]):1;
  const emptyMessage=bandOn&&selection.rows.some(finite)?t('bars.emptyBand',{band:feeBandLabel(state.feeBand)}):(selection.rows.some(p=>p.unmetered)?t('bars.emptyUnmetered'):t('bars.empty'));
  $('#bars').innerHTML=rows.length?rows.map(p=>`<button class="bar-row" data-detail="${esc(p.id)}" title="${esc(p.display+' · '+p.plan)}"><div class="bar-meta"><span class="bar-name">${esc(p.display)} <small>· ${esc(shortPlan(p))}</small></span><span class="bar-value">${tokens(metric(p))}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(.3,metric(p)/max*100)}%"></div></div></button>`).join(''):`<div class="chart-empty">${emptyMessage}</div>`;
  $('#bar-note').textContent=t(state.bars==='allowance'?'bars.noteAllowance':'bars.noteEfficiency',{usage:state.usage});
  if(bandOn)$('#bar-note').textContent+=t('bars.noteBand',{band:feeBandLabel(state.feeBand)});
  if(selection.rows.some(p=>p.unmetered))$('#bar-note').textContent+=t('bars.noteUnmetered');
  const more=$('#bars-more'), less=$('#bars-less'), collapse=$('#bars-collapse');
  const remaining=total-rows.length;
  more.hidden=!(remaining>0);
  more.textContent=remaining>0?(remaining>=5?t('bars.more',{shown:rows.length,total}):t('bars.moreRemaining',{remaining,shown:rows.length,total})):'';
  const expanded=rows.length>5;
  less.hidden=!expanded;
  less.textContent=expanded?t('bars.less'):'';
  collapse.hidden=!expanded;
  $('.bars-footer').hidden=!(remaining>0||expanded);
}
// Header sort indicators: only the sorted column shows an arrow, the glyph
// follows the real traversal direction (`dir`, or the mode's natural direction
// when unset), and aria-sort carries the same state for screen readers — the
// arrows themselves stay decorative (aria-hidden).
const SORT_COLUMN_MODES={score:'intelligence',fee:'monthly',cost:'value',allowance:'allowance'};
const SORT_NATURAL={value:'asc',intelligence:'desc',monthly:'asc',allowance:'desc'};
const SORT_MODE_COLUMNS={value:'cost',intelligence:'score',monthly:'fee',allowance:'allowance'};
const SORT_COLUMN_IDS={score:'score-th',fee:'fee-th',cost:'cost-th',allowance:'allowance-th'};
const effectiveDir=()=>state.dir||SORT_NATURAL[state.sort]||'asc';
// The sort arrows and column headers are static markup, resolved once here
// instead of re-queried every render pass.
let sortIndicatorEls=null;
function sortIndicatorCache(){
  if(!sortIndicatorEls)sortIndicatorEls={arrows:$$('.sort-arrow'),ths:Object.entries(SORT_COLUMN_IDS).map(([col,id])=>[col,document.getElementById(id)])};
  return sortIndicatorEls;
}
function syncSortIndicators(){
  const column=SORT_MODE_COLUMNS[state.sort]||'cost';
  const dir=effectiveDir(),arrow=dir==='asc'?'↑':'↓';
  const {arrows,ths}=sortIndicatorCache();
  for(const el of arrows){
    const on=el.dataset.sortArrow===column;
    if(el.hidden===!on&&el.textContent===(on?arrow:''))continue;
    el.hidden=!on;el.textContent=on?arrow:'';
  }
  for(const [col,th] of ths){
    if(!th)continue;
    const next=col===column?(dir==='asc'?'ascending':'descending'):'none';
    if(th.getAttribute('aria-sort')!==next)th.setAttribute('aria-sort',next);
  }
}
// A column-header click sorts by that column; clicking the active column flips
// its direction (natural → opposite → natural), and the state stays shareable.
function sortByColumn(column){
  const mode=SORT_COLUMN_MODES[column];if(!mode)return;
  const natural=SORT_NATURAL[mode];
  let dir='';
  if(state.sort===mode){const effective=effectiveDir();dir=effective===natural?(natural==='asc'?'desc':'asc'):'';}
  apply({sort:mode,dir},false);
  announceResults();
}
function renderTable(){
  performance.mark('ts-ranking-start');
  syncSortIndicators();
  const rows=selection.rows,slice=rows.slice((page-1)*pageSize,page*pageSize);
  // Constant cell strings resolve once per render instead of once per cell
  // (~7 dictionary hits per row for literals that never vary), and one onPlan
  // interpolation per row replaces the four identical ones the row's aria
  // labels used to make.
  const perMonth=esc(t('stats.perMonth')),allowanceLabel=esc(t('row.allowanceLabel')),copyTitle=esc(t('row.copyTitle'));
  const watchAddTitle=esc(t('row.watchAddTitle')),watchRemoveTitle=esc(t('row.watchRemoveTitle'));
  const noScoreTitle=t('row.noScoreTitle'),estimatedSuffix=t('row.estimatedSuffix'),noFiniteRate=esc(t('row.noFiniteRate'));
  const cards=cardLabels(benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).kind);
  $('#ranking-body').innerHTML=slice.map((p,i)=>{
    const g=grade(p),flags=rowFlags(p),cid=canonicalId(p.id),watched=views.watching.includes(cid),conf=confidenceCell(p);
    const onPlan=t('row.onPlan',{model:p.display,plan:p.plan});
    return `<tr class="${chosen.has(cid)?'selected':''}"><td><label class="compare-toggle"><input class="compare-checkbox" type="checkbox" data-compare="${esc(cid)}" ${chosen.has(cid)?'checked':''} aria-label="${esc(t('row.compareAria',{name:onPlan}))}"></label></td><td>${String((page-1)*pageSize+i+1).padStart(2,'0')}</td><td><div class="model-cell"><span class="provider-mark" title="${esc(p.logoLabel)}">${p.logo?`<img src="/assets/${esc(p.logo)}" alt="${esc(p.logoLabel)}" width="22" height="22" loading="lazy">`:esc(aliases[p.company]||p.company.slice(0,2))}</span><button class="model-link" data-detail="${esc(p.id)}"><span class="model-name value-${g}">${esc(p.display)}</span><span class="model-sub">${esc(shortPlan(p))}${flags.map(f=>`<span class="row-flag">${esc(f)}</span>`).join('')}</span></button></div></td><td data-card-label="${esc(cards.score)}"><span class="score-pill ${scoreOf(p,state)==null?'unscored':''}" title="${esc(scoreOf(p,state)==null?(noteOf(p,state)||noScoreTitle):variantOf(p,state)+(estimated(p)?estimatedSuffix:''))}">${matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':''}${scoreText(p)}</span></td><td class="confidence-col" data-card-label="${esc(cards.confidence)}"${conf.differs?` title="${esc(t('row.confidenceDiffers',{value:confidenceLevelLabel(conf.value),allowance:confidenceLevelLabel(p.confidence)}))}"`:''}>${esc(confidenceLevelLabel(conf.value))}${conf.differs?'†':''}</td><td data-card-label="${esc(cards.fee)}"><span class="money">${money(p.price_usd)}<small> ${perMonth}</small></span></td><td data-card-label="${esc(cards.cost)}"><span class="money effective-money">${p.unmetered?t('row.zero'):precise(costOf(p,state))}</span>${p.unmetered&&p.promo_until?`<small class="promo-note">${esc(t('row.promoUntil',{date:p.promo_until}))}</small>`:''}<span class="sr-only">${p.unmetered?`${noFiniteRate}${p.promo_until?esc(t('row.promoPriceUntil',{date:p.promo_until})):''}`:esc(t('row.inSelection',{grade:gradeName(g)}))}</span></td><td class="allowance-col"><span class="allowance-label">${allowanceLabel}</span><span class="allowance-text">${tokens(allowanceOf(p,state))}</span></td><td><div class="row-actions"><button class="row-copy" data-copy-row="${esc(p.id)}" title="${copyTitle}" aria-label="${esc(t('row.copyAria',{name:onPlan}))}">${icon('copy')}</button><button class="watch-toggle${watched?' active':''}" data-watch="${esc(cid)}" aria-pressed="${watched}" title="${watched?watchRemoveTitle:watchAddTitle}" aria-label="${esc(t(watched?'row.watchRemoveAria':'row.watchAddAria',{name:onPlan}))}">${icon('star')}</button><button class="row-arrow" data-detail="${esc(p.id)}" aria-label="${esc(t('row.detailsAria',{name:onPlan}))}">${icon('chevron')}</button></div></td></tr>`;
  }).join('');
  const empty=rows.length===0;
  $('#empty-state').hidden=!empty;$('.table-scroll').hidden=empty;
  if(empty){
    const err=rangeError(state);
    $('#empty-text').textContent = err
      ? err
      : state.intro
      ? t('empty.intro')
      : t('empty.wide');
  }
  $('#page-label').textContent=rows.length?tCount('page.range',rows.length,{from:(page-1)*pageSize+1,to:Math.min(page*pageSize,rows.length),count:rows.length}):t('page.matching');
  $('#page-number').textContent=`${page} / ${Math.max(1,Math.ceil(rows.length/pageSize))}`;
  $('#prev').disabled=page===1;$('#next').disabled=page*pageSize>=rows.length;$('#export').disabled=!rows.length;
  performance.mark('ts-ranking-end');performance.measure('ts-ranking-render','ts-ranking-start','ts-ranking-end');
}
function renderCompareTray(){const ps=all.filter(p=>chosen.has(p.id));$('#compare-tray').hidden=!ps.length;$('#compare-count').textContent=ps.length;$('#open-compare').disabled=ps.length<1;$('#compare-chips').innerHTML=ps.map(p=>`<span class="compare-chip">${esc(p.display)} · ${esc(shortPlan(p))}<button data-remove="${esc(p.id)}" aria-label="${esc(t('compare.chipRemove',{name:t('row.onPlan',{model:p.display,plan:p.plan})}))}">×</button></span>`).join('');}
function syncComparison(){
  // Update existing rows so keyboard focus and dialog return targets survive.
  $$('.compare-checkbox').forEach(el=>{el.checked=chosen.has(el.dataset.compare);el.closest('tr').classList.toggle('selected',el.checked);});
  const removedFocus=$('#compare-tray').contains(document.activeElement);
  renderCompareTray();
  if(removedFocus&&!$('#modal').open){
    const target=$('#compare-chips button')||$('.compare-checkbox')||$('#sort');
    target.focus({preventScroll:true});
  }
}
function toggleCompare(id){if(chosen.has(id))chosen.delete(id);else if(chosen.size<3)chosen.add(id);else toast(t('compare.max'));syncComparison();}
function detailNotes(p){
  const notes=[workloadBasis(p)],audit=pricingAuditFor(meta);
  if(p.data_date)notes.push(t('note.evidence',{date:p.data_date,kind:p.data_date_kind||t('note.kindDefault'),from:p.data_date_from?t('note.evidenceFrom',{source:p.data_date_from}):''}));
  if(p.plan_en)notes.push(t('note.chinaPair'));
  if(p.offer?.billingCycle==='annual')notes.push(t('note.annualPrepay',{currency:p.offer.upfrontCurrency,price:usdLabel(p.offer.upfrontPrice)}));
  if(p.billing==='metered')return [...notes,t('note.meteredBlend')];
  if(p.offer?.notes?.length)return [...notes,...p.offer.notes];
  if(p.unmetered)notes.push(t('note.devinPromo'));
  if(p.vendor==='Devin'&&p.model==='gpt-6-astra')notes.push(t('note.devinMax'));
  if(p.model==='omen-alpha')notes.push(t('note.omen'));
  if(p.model.includes('contributor'))notes.push(t('note.contributor'));
  if(p.vendor==='GLM'&&audit.glm)notes.push(audit.glm);
  if(p.futureByName||p.future)notes.push(t(isFutureActive(p)?'note.futurePermanent':'note.futureActive'));
  if(p.existing)notes.push(t('note.existing'));
  if(p.historical)notes.push(t('note.historical'));
  if(p.vendor==='OpenAI')notes.push(p.model==='gpt-6-astra'?(p.id.startsWith('chatgpt_pro_20x')?t('note.astra20x'):p.id.startsWith('chatgpt_pro_5x')?t('note.astra5x'):t('note.plus')):p.model==='gpt-5.6-luna'?t('note.luna'):p.model==='gpt-5.6-sol'?t('note.sol'):t('note.openaiScale'));
  if(p.vendor==='Anthropic'&&p.model.includes('sonnet'))notes.push(t('note.sonnet'));
  if((p.futureByName||p.future)&&p.vendor==='Anthropic')notes.push(t('note.anthropicMixed'));
  if(p.vendor==='Cursor')notes.push(t('note.cursor'));
  if(p.vendor==='Kimi')notes.push(p.model==='kimi-k2.7-code'?t('note.kimiK27'):t('note.kimiK3'));
  if(p.id.startsWith('stepfun_'))notes.push(t('note.stepfun'));
  if(p.id.startsWith('mimo_token_'))notes.push(p.id.includes('_night::')?t('note.mimoNight'):t('note.mimoDay'));
  if(p.vendor==='GLM')notes.push(t('note.glmScenario',{scenario:scenarioLocal(p.scenario||'midpoint')}));
  if(p.vendor==='OpenCode')notes.push(t('note.opencode'));
  if(p.vendor==='MiniMax')notes.push(t('note.minimax'));
  if(p.vendor==='xAI'||p.vendor==='SpaceXAI')notes.push(t('note.xai'));
  if(p.vendor==='Alibaba')notes.push(t('note.alibaba'));
  if(p.scenario&&p.scenario!=='midpoint')notes.push(t(p.scenario==='offpeak'?'note.offpeak':'note.peak'));
  return notes;
}
function openChartPoint(id){
  showPoint(id);
}
function showPoint(id){
  const p=rowFor(id);if(!p)return;
  const point=plot?.byId.get(id),groups=point?pointGroup(point):[p];
  if(groups.length<2){showDetail(id);return;}
  modal(t('chart.overlapEyebrow'),`<h2>${esc(tCount('chart.overlapTitle',groups.length,{count:groups.length}))}</h2><p>${esc(t('chart.overlapSubtitle'))}</p><div class="overlap-list">${groups.map(q=>`<button class="button" data-detail="${esc(q.id)}"><i style="background:${esc(planColor(q))}"></i><span>${esc(q.display)}<small>${esc(q.plan)} · ${precise(costOf(q,state))} / 1M</small></span></button>`).join('')}</div>`);
}
function showDetail(id){
  const p=rowFor(id);if(!p)return;
  const sc=scoreOf(p,state),variant=variantOf(p,state),cid=canonicalId(p.id);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const same=[...selection.rows,...(state.api?getApiRows():[])].filter(q=>q.id!==p.id&&costOf(q,state).toPrecision(7)===costOf(p,state).toPrecision(7)&&scoreOf(q,state)===sc);
  const conds=conditionsFor(p);
  modal(p.vendor.toUpperCase(),`<h2>${esc(p.display)}</h2><p>${esc(p.plan)}${p.scenario?esc(t('detail.scenarioSuffix',{scenario:scenarioLocal(p.scenario)})):''}</p><div class="detail-badges"><span class="badge">${esc(t('detail.allowanceConfidence',{level:confidenceLevelLabel(p.confidence)}))}</span>${conds.map(c=>`<span class="badge${c.id==='existing'||c.id==='data-sharing'?' warning':''}">${esc(c.label)}</span>`).join('')}${estimated(p)?`<span class="badge warning">${esc(t('detail.scoreBadgeEstimated'))}</span>`:''}${selection.frontier.some(q=>q.id===cid)?`<span class="badge">${esc(t('detail.onFrontier'))}</span>`:''}</div><div class="detail-grid"><div class="detail-stat"><span>${esc(t(p.offer?.billingCycle==='annual'?'detail.monthlyEquivalent':'detail.monthlyFee'))}</span><strong>${money(p.price_usd)}</strong><small>${esc(p.billing==='metered'?t('detail.meteredRef'):p.offer?.billingCycle==='annual'?t('detail.usdMonthAnnual'):t('detail.usdMonth'))}</small></div><div class="detail-stat"><span>${esc(t(p.unmetered?'detail.tokenRate':'detail.effectiveCost'))}</span><strong>${p.unmetered?esc(t('row.unmetered')):precise(costOf(p,state))}</strong><small>${esc(p.unmetered?t('detail.noFiniteAllowance'):t('detail.usdPerMillion')+(p.billing==='metered'?t('detail.metered'):t('detail.usageSuffix',{usage:state.usage})))}</small></div><div class="detail-stat"><span>${scoreLabel(binfo.kind).toUpperCase()}</span><strong>${scoreText(p)}</strong><small>${esc(binfo.short)}${matchOf(p,state)==='alias'&&sc!=null?esc(t('detail.inferredAliasSuffix')):''}</small></div></div>${p.billing==='subscription'&&!p.unmetered?`<div class="formula">${esc(t('detail.formula',{fee:money(p.price_usd),tokens:tokens(allowanceOf(p,state)),cost:precise(costOf(p,state))}))}</div><p>${t('detail.estimatedAllowance',{tokens:tokens(p.allowance),period:periodLabel(p.allowancePeriod),usage:state.usage,used:tokens(allowanceOf(p,state))})}</p>`:''}<h3>${esc(t('detail.benchmarkMatch'))} <button class="term" data-term="score" aria-label="${esc(t('term.benchmark'))}">?</button></h3><p>${sc==null?esc(noteOf(p,state)||t('detail.noVerifiedScore')):`${esc(variant)}${estimated(p)?esc(t('detail.estimatedMark')):''}.`} ${sc==null?'':esc(noteOf(p,state))} ${esc(t('detail.scoresApply'))}</p><h3>${esc(t('detail.allowanceBasis'))} <button class="term" data-term="allowance" aria-label="${esc(t('term.allowanceBasis'))}">?</button></h3><div class="detail-note">${detailNotes(p).map(n=>`<p>${esc(n)}</p>`).join('')||`<p>${esc(t('detail.sourceAllowance'))}</p>`}</div><h3>${esc(t('detail.adoptionEvidence'))}</h3><div class="evidence-box" id="detail-evidence" data-evidence-id="${esc(cid)}"><p class="muted-note">${esc(t('detail.evidenceLoading'))}</p></div>${same.length?`<h3>${esc(t('detail.alsoAt'))}</h3><p>${same.map(q=>`<button class="text-button" data-detail="${esc(q.id)}">${esc(q.plan)} · ${esc(q.display)} ${icon('arrow','mini')}</button>`).join('<br>')}</p>`:''}<div class="detail-actions">${p.billing==='subscription'?`<button class="button primary" data-toggle-detail="${esc(cid)}">${esc(t(chosen.has(cid)?'detail.removeCompare':'detail.addCompare'))}</button>`:''}<button class="button" data-watch="${esc(cid)}" data-watch-text="1" aria-pressed="${views.watching.includes(cid)}">${esc(t(views.watching.includes(cid)?'detail.removeWatch':'detail.addWatch'))}</button><a class="button" href="${SOURCE_REPO}/blob/${esc(meta.commit)}/data/adopted.csv" target="_blank" rel="noopener noreferrer">${esc(t('detail.viewSource'))} ${icon('arrow')}</a><a href="${esc(sourceOf(p,state,meta))}" target="_blank" rel="noopener noreferrer">${esc(t('detail.benchmarkSource'))} ${icon('arrow','mini')}</a></div>`);
  renderDetailEvidence(cid);
}
// Adoption evidence for the detail modal comes from the pinned downloads pack
// (data/downloads/adopted.json, generated by scripts/generate-downloads.mjs and
// precached by the service worker). It is fetched at most once, never from a
// live upstream request; the standalone edition and failed fetches degrade to
// a note instead of dead links, and a late response never paints over a newer
// modal because the target box carries the id it was rendered for.
let evidenceBundle=null,evidencePromise=null;
function loadEvidence(){
  if(evidenceBundle)return Promise.resolve(evidenceBundle);
  if(!evidencePromise){
    evidencePromise=fetch('/data/downloads/adopted.json',{cache:'no-store'})
      .then(r=>{if(!r.ok)throw new Error('evidence '+r.status);return r.json();})
      .then(json=>{evidenceBundle=json;return json;})
      .catch(()=>null);
  }
  return evidencePromise;
}
function renderDetailEvidence(id){
  const key=canonicalId(id);
  loadEvidence().then(bundle=>{
    const box=document.getElementById('detail-evidence');
    if(!box||box.dataset.evidenceId!==String(key)||!$('#modal').open)return;
    const entry=bundle?.entries?.[key];
    if(!entry){box.innerHTML=`<p class="muted-note">${esc(t('evidence.unavailable'))}</p>`;return;}
    const evidence=entry.evidence||[];
    const pinned=bundle.upstream?.commit?esc(t('evidence.pinned',{revision:bundle.upstream.commit.slice(0,7)})):'';
    box.innerHTML=[
      entry.decision_note_en?`<p>${esc(entry.decision_note_en)}</p>`:'',
      entry.source_en||entry.source?`<p class="muted-note">${esc(t('evidence.source',{source:entry.source_en||entry.source}))}</p>`:'',
      evidence.length?`<details class="evidence-fold"><summary>${esc(t('evidence.links',{count:evidence.length}))}</summary><ul>${evidence.map(item=>`<li><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.label)}</a></li>`).join('')}</ul></details>`:'',
      entry.decision_note?`<details class="evidence-fold"><summary>${esc(t('evidence.originalRecord'))}</summary><p lang="zh">${esc(entry.source||'')} ${esc(entry.decision_note)}</p></details>`:'',
      pinned?`<p class="muted-note">${pinned}</p>`:'',
    ].filter(Boolean).join('');
  });
}
function exportCompare(){
  const ps=all.filter(p=>chosen.has(p.id));if(!ps.length){toast(t('toast.exportCompareNone'));return;}
  const blob=new Blob(['\ufeff'+csvFor(ps,state,meta)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`token-signal-compare-${meta.pricingDate}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(tCount('toast.exportCompare',ps.length,{count:ps.length}));
}
function showCompare(){
  const ps=all.filter(p=>chosen.has(p.id));
  if(!ps.length){modal(t('compare.title'),`<h2>${esc(t('compare.title'))}</h2><p>${esc(t('compare.none'))}</p>`);return;}
  if(ps.length===1){modal(t('compare.title'),`<h2>${esc(t('compare.title'))}</h2><p>${t('compare.one',{name:esc(ps[0].display),plan:esc(ps[0].plan)})}</p><div class="compare-export-row"><button class="button" id="compare-export">${esc(t('compare.exportCsv'))}</button></div>`);return;}
  const minCost=Math.min(...ps.filter(p=>!p.unmetered).map(p=>costOf(p,state))),minFee=Math.min(...ps.map(p=>p.price_usd)),maxScore=Math.max(...ps.map(p=>scoreOf(p,state)??-1)),maxAllowance=Math.max(0,...ps.filter(p=>!p.unmetered).map(p=>allowanceOf(p,state)));
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const row=(title,fn,best)=>`<tr><td>${title}</td>${ps.map(p=>`<td class="${best?.(p)?'best-cell':''}">${fn(p)}</td>`).join('')}</tr>`;
  modal(t('compare.title'),`<h2>${esc(t('compare.title'))}</h2><p>${esc(t('compare.blurb'))}</p><div class="compare-scroll"><table class="compare-table"><caption>${esc(t('compare.caption',{label:binfo.label,usage:state.usage}))}</caption><thead><tr><th>${esc(t('compare.yourOptions'))}</th>${ps.map(p=>`<th>${esc(p.display)}<small>${esc(p.plan)}${p.scenario?` · ${esc(scenarioLocal(p.scenario))}`:''}</small></th>`).join('')}</tr></thead><tbody>${row(t('compare.monthlyFee'),p=>money(p.price_usd),p=>p.price_usd===minFee)}${row(t('compare.effective'),p=>p.unmetered?t('row.unmetered'):precise(costOf(p,state)),p=>!p.unmetered&&Math.abs(costOf(p,state)-minCost)<1e-10)}${row(scoreLabel(binfo.kind),p=>(matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':'')+scoreText(p)+' · '+binfo.short,p=>scoreOf(p,state)!=null&&scoreOf(p,state)===maxScore)}${row(t('compare.usableTokens'),p=>tokens(allowanceOf(p,state)),p=>!p.unmetered&&allowanceOf(p,state)===maxAllowance)}${row(t('compare.allowancePeriod'),p=>esc(periodLabel(p.allowancePeriod)))}${row(t('compare.workloadBasis'),p=>esc(workloadBasis(p)))}${row(t('compare.evidenceDate'),p=>esc(p.data_date||t('compare.notSupplied')))}${row(t('compare.billingTerms'),p=>p.offer?.billingCycle==='annual'?esc(t('compare.upfrontAnnual',{currency:p.offer.upfrontCurrency,price:usdLabel(p.offer.upfrontPrice)})):t('compare.monthly'))}${row(t('compare.tokensPerDollar'),p=>tokens(1e6/costOf(p,state)))}${row(t('compare.allowanceConfidence'),p=>esc(confidenceLevelLabel(p.confidence)))}${row(t('compare.testedVariant'),p=>`<p>${esc(variantOf(p,state)||t('compare.noScore'))}</p>`)}${row(t('compare.offerConditions'),p=>{const c=conditionsFor(p);return c.length?esc(c.map(x=>x.label).join('; ')):t('compare.currentOffer');})}${row(t('compare.glmScenario'),p=>esc(p.scenario?scenarioLocal(p.scenario):'—'))}</tbody></table></div><div class="compare-export-row"><button class="button" id="compare-export">${esc(t('compare.exportCsv'))}</button></div><div class="detail-note"><p>${esc(t('compare.note'))}</p></div>`);
}
function showMethod(){
  const b432=meta.benchmarks?.['aa-intelligence-4.3.2'], b43=meta.benchmarks?.['aa-intelligence-4.3'], b42=meta.benchmarks?.['aa-intelligence-4.2'];
  modal(t('method.title'),`<h2>${esc(t('method.title'))}</h2><p>${esc(t('method.intro'))}</p><div class="formula">${esc(t('method.formula'))}</div><div class="method-grid"><div class="method-box"><h3>${esc(t('method.valueColorsTitle'))}</h3><p>${esc(t('method.valueColorsBody'))}</p></div><div class="method-box"><h3>${esc(t('method.scoresTitle'))}</h3><p>${t('method.scoresBody',{version:b432?.version||'4.3.2',datePart:b432?.date?esc(t('method.scoresDate',{date:b432.date})):''})}</p></div><div class="method-box"><h3>${esc(t('method.tokenTitle'))}</h3><p>${esc(t('method.tokenBody'))}</p></div><div class="method-box"><h3>${esc(t('method.usageTitle'))}</h3><p>${esc(t('method.usageBody'))}</p></div><div class="method-box"><h3>${esc(t('method.frontierTitle'))}</h3><p>${esc(t('method.frontierBody'))}</p></div><div class="method-box"><h3>${esc(t('method.floorTitle'))}</h3><p>${esc(t('method.floorBody'))}</p></div><div class="method-box"><h3>${esc(t('method.offerTitle'))}</h3><p>${t('method.offerBody')}</p></div></div><h3>${esc(t('method.provenanceTitle'))}</h3><p>${t('method.provenance',{date:esc(meta.pricingDate),subs:all.filter(p=>p.billing==='subscription').length,apis:all.filter(p=>p.billing==='metered').length,commitUrl:SOURCE_REPO+'/commit/'+esc(meta.commit),commit:esc(meta.commit.slice(0,7)),retrieved:esc((meta.retrievedAt||'').slice(0,10)||t('method.notRecorded')),integrity:integrity?esc(t('method.integrityVerified',{hash:integrity.points})):esc(t('method.integrityNone')),previous:meta.previousPricing?esc(`${(meta.previousPricing.commit||'').slice(0,7)} (${(meta.previousPricing.pricingDate||'')})`):esc(t('method.previousNone')),v432date:esc(b432?.date||''),v432count:meta.aaCatalogueV432Count||'',v43date:esc(b43?.date||''),v43count:meta.aaCatalogueV43Count||'',v42date:esc(b42?.date||meta.aaDate||''),v42count:meta.aaCatalogueV42Count||meta.aaCatalogueCount})}</p><p>${esc(t('method.refreshBody'))}</p><h3>${esc(t('method.archiveTitle'))}</h3><p>${esc(t('method.archiveBody'))}</p><h3>${esc(t('method.sourcesTitle'))}</h3><p><a href="${SOURCE_REPO}" target="_blank" rel="noopener noreferrer">${esc(t('method.realApi'))}</a> · <a href="${meta.aaUrl}" target="_blank" rel="noopener noreferrer">${esc(t('footer.aa'))}</a> · <a href="${SOURCE_REPO}/blob/${esc(meta.commit)}/SOURCES.md" target="_blank" rel="noopener noreferrer">${esc(t('method.attribution'))}</a></p><p>${esc(t('method.apiNote'))}</p>`);
}
async function refreshPricing(){
  // Keep the label and the button box constant during refresh: spin the icon
  // and expose busy state instead of swapping in the longer "Refreshing…"
  // text, which grew every toolbar button and clipped.
  const b=$('#refresh');b.disabled=true;b.classList.add('is-busy');b.setAttribute('aria-busy','true');
  let prev;
  try{
    const r=await fetch('https://api.github.com/repos/FeiZhuLulu/real-api-pricing/commits/main',{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!r.ok)throw new Error('GitHub unavailable');
    const c=await r.json();if(!/^[a-f0-9]{40}$/.test(c.sha))throw new Error('Invalid source revision');
    const res=await fetch(`https://raw.githubusercontent.com/FeiZhuLulu/real-api-pricing/${c.sha}/derived/points.json`,{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!res.ok)throw new Error('Dataset unavailable');
    const next=validateRefresh(await res.json(),data);
    validateMeta({...meta,commit:c.sha,pricingDate:next.generatedAt});
    const nextMeta={...meta,commit:c.sha,pricingDate:next.generatedAt,retrievedAt:new Date().toISOString(),githubBoards:next.boards,pricingPoints:next.points.length,pricingAudit:{...meta.pricingAudit,historyStatus:`Pricing snapshot ${next.generatedAt}. Refreshed from ${c.sha.slice(0,7)}; eligibility warnings follow current offer metadata.`}};
    // Capture the latest view after the network wait, immediately before mutation.
    prev={data,meta,all,state:{...state},chosen:new Set(chosen),page,barsLimit};
    data=next;meta=nextMeta;rebuildAll();integrity=null;
    chosen=new Set([...chosen].filter(id=>all.some(p=>p.id===id)));
    populateProviders();
    pruneProviders();
    barsLimit=5;apply();
    toast(tCount('toast.refreshDone',all.length,{count:all.length,date:meta.pricingDate,aaDate:meta.aaDateV432||''}));
  }catch(e){if(prev){({data,meta,all,state,chosen,page,barsLimit}=prev);populateProviders();syncForm();updateURL();render();}toast(t('toast.refreshFailed'));}
  finally{b.disabled=false;b.classList.remove('is-busy');b.removeAttribute('aria-busy');}
}
function populateProviders(){
  const vendors=[...new Set(all.filter(p=>p.billing==='subscription').map(p=>p.vendor))].sort();
  $('#provider-options').innerHTML=vendors.map(v=>`<label class="check-label provider-check"><input type="checkbox" data-provider="${esc(v)}"><span>${esc(v)}</span></label>`).join('');
  syncProviderPicker();
}
function pruneProviders(){if(state.provider==='all')return;const known=providerList(state).filter(v=>all.some(p=>p.vendor===v));state.provider=known.length?known.join(','):'all';}
function syncProviderPicker(){
  const list=providerList(state);
  for(const b of $$('[data-provider]'))b.checked=list.includes(b.dataset.provider);
  const summary=$('#provider');
  if(summary)summary.textContent=!list.length?t('provider.all'):list.length===1?list[0]:tCount('filter.providers',list.length,{count:list.length});
}
function syncBudgetPresets(){
  const values=views.budgets&&views.budgets.length===3?views.budgets:BUDGET_DEFAULTS;
  $$('[data-budget]').forEach((b,i)=>{const v=values[i];b.dataset.budget=String(v);b.textContent=t('budget.preset',{value:v});});
}
function activeFilterChips(){
  const chips=[],add=(key,label)=>chips.push(`<button class="chip filter-chip" data-clear-filter="${key}">${esc(label)} <span aria-hidden="true">×</span></button>`);
  if(state.q)add('q',t('filter.q',{q:state.q.slice(0,24)}));
  if(state.benchmark!==defaults.benchmark)add('benchmark',benchmarkLabel(state,meta));
  if(state.scoreMin!=='')add('scoreMin',t('filter.scoreMin',{value:state.scoreMin}));
  if(state.scoreMax!=='')add('scoreMax',t('filter.scoreMax',{value:state.scoreMax}));
  if(state.priceMin!=='')add('priceMin',t('filter.priceMin',{value:state.priceMin}));
  if(state.priceMax!=='')add('priceMax',t('filter.priceMax',{value:state.priceMax}));
  const providers=providerList(state);
  if(providers.length)add('provider',providers.length===1?providers[0]:tCount('filter.providers',providers.length,{count:providers.length}));
  if(state.scenario!=='midpoint')add('scenario',state.scenario==='all'?t('filter.scenarioAll'):scenarioLocal(state.scenario));
  if(state.confidence!=='all')add('confidence',state.confidence==='high'?t('filter.confidenceHigh'):t('filter.confidenceMedium'));
  if(!state.unscored)add('unscored',t('filter.unscored'));
  if(state.special)add('special',t('filter.special'));
  if(state.intro)add('intro',t('filter.intro'));
  if(state.unique)add('unique',t('filter.unique'));
  if(state.frontier)add('frontier',t('filter.frontier'));
  if(state.feeBand!=='all')add('feeBand',t('filter.feeBand',{band:feeBandLabel(state.feeBand)}));
  if(legendFilter)chips.push(`<button class="chip filter-chip" data-clear-legend>${esc(t('filter.legend',{label:legendFilter.label}))} <span aria-hidden="true">×</span></button>`);
  return chips;
}
function showBudgets(){
  modal(t('budget.title'),`<h2>${esc(t('budget.title'))}</h2><p>${esc(t('budget.intro'))}</p><form id="budget-form" class="budget-form" novalidate><span>${views.budgets.map((v,i)=>`<label>${esc(t('budget.presetN',{index:i+1}))}<input type="number" name="budget${i}" min="1" step="1" value="${v}" aria-label="${esc(t('budget.presetAria',{index:i+1}))}"></label>`).join('')}</span><div class="view-actions"><button class="button primary" type="submit">${esc(t('budget.save'))}</button><button type="button" class="button" id="reset-budgets">${esc(t('budget.defaults'))}</button></div><p class="view-status" id="budget-status" role="status"></p></form>`);
}
let swRegistration=null;
function offlineStatusText(){
  if(!('serviceWorker' in navigator)||!location.protocol.startsWith('http'))return t('offline.unavailable');
  const snapshot=meta?.pricingDate?t('offline.snapshot',{date:meta.pricingDate}):t('offline.snapshotBare');
  const downloaded=integrity?.generatedAt?t('offline.downloaded',{date:integrity.generatedAt.slice(0,10)}):'';
  const waiting=swRegistration?.waiting?t('offline.updateReady'):'';
  return `${snapshot}${downloaded}${waiting}`;
}
function updateOfflineUI(){
  const status=$('#offline-status');if(status)status.textContent=offlineStatusText();
  const update=$('#sw-update');if(update)update.textContent=swRegistration?.waiting?t('offline.install'):t('offline.check');
}
async function registerOffline(){
  if(!('serviceWorker' in navigator)||!location.protocol.startsWith('http'))return;
  try{
    swRegistration=await navigator.serviceWorker.register('/sw.js',{scope:'/'});
    swRegistration.addEventListener('updatefound',()=>{const sw=swRegistration.installing;if(!sw)return;sw.addEventListener('statechange',()=>{if(sw.state==='installed'&&navigator.serviceWorker.controller)toast(t('offline.updateToast'));});});
  }catch{}
  updateOfflineUI();
}
async function installOfflineUpdate(){
  const reg=swRegistration||await navigator.serviceWorker.getRegistration();
  const note=$('#offline-note');
  if(!reg){if(note)note.textContent=t('offline.unavailableBrowser');return;}
  await reg.update().catch(()=>{});
  const waiting=reg.waiting||reg.installing;
  if(!waiting){if(note)note.textContent=t('offline.current');updateOfflineUI();return;}
  if(note)note.textContent=t('offline.downloading');
  const activate=()=>{if(reg.waiting){navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});reg.waiting.postMessage('skip-waiting');}};
  if(waiting.state==='installed')activate();else waiting.addEventListener('statechange',()=>{if(waiting.state==='installed')activate();});
  updateOfflineUI();
}
async function clearOfflineData(){
  const note=$('#offline-note');
  try{
    for(const key of await caches.keys())if(key.startsWith('token-signal-'))await caches.delete(key);
    const reg=await navigator.serviceWorker.getRegistration();
    if(reg)await reg.unregister();
    swRegistration=null;
    if(note)note.textContent=t('offline.cleared');
  }catch{if(note)note.textContent=t('offline.clearFailed');}
  updateOfflineUI();
}
function showOffline(){
  modal(t('offline.title'),`<h2>${esc(t('offline.title'))}</h2><p id="offline-status">${esc(offlineStatusText())}</p><p>${esc(t('offline.body'))}</p><div class="view-actions"><button class="button primary" id="sw-update">${esc(t('offline.check'))}</button><button class="button danger" id="sw-clear">${esc(t('offline.clear'))}</button></div><p class="view-status" id="offline-note" role="status"></p>`);
  if(!navigator.onLine){const note=$('#offline-note');if(note)note.textContent=t('offline.notOnline');}
  updateOfflineUI();
}
function syncOnlineState(){
  const off=!navigator.onLine,refresh=$('#refresh');
  if(refresh){refresh.disabled=off;refresh.title=off?t('offline.refreshTitle'):'';}
}
const RESET_SECTIONS={search:{q:''},benchmark:{benchmark:defaults.benchmark,scoreMin:'',scoreMax:''},budget:{priceMin:'',priceMax:''},scenario:{scenario:'midpoint'},confidence:{confidence:'all'},provider:{provider:'all'}};
function syncSectionResets(){
  for(const b of $$('[data-reset-section]')){
    const patch=RESET_SECTIONS[b.dataset.resetSection];
    if(!patch){b.hidden=false;continue;}
    b.hidden=Object.entries(patch).every(([key,val])=>String(state[key])===String(val));
  }
}
async function copyShareUrl(url,statusEl){
  try{await navigator.clipboard.writeText(url);if(statusEl)statusEl.textContent=t('toast.linkCopiedDevice');else toast(t('toast.viewLinkCopied'));return true;}
  catch{if(statusEl)statusEl.innerHTML=`<input class="share-input" id="share-url" readonly aria-label="${esc(t('share.urlAria'))}" value="${esc(url)}">`;else modal(t('share.modalTitle'),`<h2>${esc(t('share.modalHeading'))}</h2><p>${esc(t('share.modalBody'))}</p><input class="share-input" id="share-url" readonly aria-label="${esc(t('share.urlAria'))}" value="${esc(url)}">`);$('#share-url')?.select();return false;}
}
function share(){
  const url=location.href;
  if(url.length>8000){modal(t('share.modalTitle'),`<h2>${esc(t('share.tooLargeTitle'))}</h2><p>${esc(t('share.tooLarge',{length:url.length}))}</p><div class="view-actions"><button class="button primary" id="share-export">${esc(t('share.exportView'))}</button></div><p class="view-status" id="share-status" role="status"></p>`);return;}
  if(views.watching.length||watchingView){modal(t('share.modalTitle'),`<h2>${esc(t('share.watchTitle'))}</h2><p>${esc(t('share.watchBody'))}</p><div class="view-actions"><button class="button primary" id="share-filters">${esc(t('share.copyFilters'))}</button><button class="button" id="share-watchlist">${esc(t('share.exportWatchlist'))}</button></div><p class="view-status" id="share-status" role="status"></p>`);return;}
  copyShareUrl(url,null);
}
function exportCSV(){const blob=new Blob(['\ufeff'+csvFor(selection.rows,state,meta)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`token-signal-${meta.pricingDate}-${normalizeBenchmark(state.benchmark)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);  toast(tCount('toast.exportCsv',selection.rows.length,{count:selection.rows.length}));}
function preset(name){
  watchingView=false;
  let patch={...defaults,benchmark:state.benchmark,usage:state.usage,api:state.api,bars:state.bars,chartColors:state.chartColors,labels:state.labels,expanded:state.expanded,feeBand:state.feeBand,lang:state.lang};
  if(name==='budget20'){patch.priceMin='';patch.priceMax='20';}
  if(name==='premium'){patch.priceMin='100';patch.priceMax='';}
  if(name==='intelligence'){const threshold=benchmarkInfo(meta,state.benchmark).threshold;if(threshold!=null)patch.scoreMin=String(threshold);}
  if(name==='frontier')patch.frontier=true;
  barsLimit=5;apply(patch);announceResults();
}
function persistViews(){try{views=saveStore(localStorage,views);return true;}catch{  toast(t('toast.viewsStored'));return false;}}
function syncWatchUI(){
  const chip=$('#watch-view');
  if(chip){chip.hidden=!views.watching.length;$('#watch-count').textContent=views.watching.length;chip.classList.toggle('active',watchingView);chip.setAttribute('aria-pressed',String(watchingView));}
  for(const b of $$('[data-watch]')){const on=views.watching.includes(b.dataset.watch);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));if(b.dataset.watchText)b.textContent=on?t('row.watchRemoveTitle'):t('row.watchAddTitle');}
}
function setWatching(id){
  views=toggleWatch(views,id);
  if(!persistViews()){views=toggleWatch(views,id);return;}
  if(watchingView&&!views.watching.length)watchingView=false;
  render();
  if(watchingView)announceResults(0);
}
function viewSummary(f){
  const parts=[];
  if(f.q)parts.push(t('filter.q',{q:f.q}));if(f.priceMax!=='')parts.push(t('views.summaryPriceMax',{value:f.priceMax}));if(f.priceMin!=='')parts.push(t('views.summaryPriceMin',{value:f.priceMin}));
  if(f.scoreMin!=='')parts.push(t('views.summaryScoreMin',{value:f.scoreMin}));if(f.scoreMax!=='')parts.push(t('views.summaryScoreMax',{value:f.scoreMax}));
  if(f.feeBand&&f.feeBand!=='all')parts.push(t('views.summaryFee',{band:feeBandLabel(f.feeBand)}));
  if(f.provider!=='all')parts.push(f.provider);if(f.frontier)parts.push(t('views.summaryFrontier'));if(f.intro)parts.push(t('views.summaryIntro'));if(f.special)parts.push(t('views.summarySpecial'));if(f.unique)parts.push(t('views.summaryUnique'));if(!f.unscored)parts.push(t('views.summaryScored'));if(f.confidence!=='all')parts.push(t('views.summaryConfidence',{level:confidenceLevelLabel(f.confidence)}));if(f.scenario&&f.scenario!=='midpoint')parts.push(t('views.summaryScenario',{scenario:scenarioLocal(f.scenario)}));if(Number(f.usage)!==100)parts.push(t('views.summaryUsage',{usage:f.usage}));
  return parts.join(' · ')||t('views.default');
}
function showViews(){
  const list=views.views.map(v=>`<div class="view-row"><div><button class="text-button" data-apply-view="${esc(v.id)}">${esc(v.name)}</button><small class="view-summary">${esc(viewSummary(v.filters))}</small></div><button class="icon-button" data-delete-view="${esc(v.id)}" aria-label="${esc(t('views.deleteAria',{name:v.name}))}">${icon('close')}</button></div>`).join('');
  modal(t('views.title'),`<h2>${esc(t('views.title'))}</h2><p>${esc(t('views.intro'))}</p>${views.views.length?`<div class="view-list">${list}</div>`:`<p class="muted-note">${esc(t('views.empty'))}</p>`}<form id="save-view-form" class="view-save"><label for="view-name">${esc(t('views.nameLabel'))}</label><span><input id="view-name" maxlength="60" autocomplete="off" placeholder="${esc(t('views.namePlaceholder'))}"><button class="button primary" type="submit">${esc(t('views.save'))}</button></span></form><div class="view-actions"><button class="button" id="export-views">${esc(t('views.export'))}</button><label class="button" for="import-views">${esc(t('views.import'))}<input type="file" id="import-views" accept=".json,application/json" hidden></label><button class="button danger" id="clear-views">${esc(t('views.clearAll'))}</button></div><p class="view-status" id="view-status" role="status"></p>`);
}
function exportViews(){
  const blob=new Blob([exportStore(views)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='token-signal-views.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(t('toast.viewsExported',{views:views.views.length,watching:views.watching.length}));
}
// My providers: browser-local custom relay prices. The list dialog mirrors
// showViews(); the add/edit form harvests its inputs into providerDraft before
// every re-render so typing survives "Add model" / row-remove round-trips.
let providerDraft=null;
function providerRateLine(m){
  const r=v=>`$${Number(v||0).toLocaleString('en-US',{maximumFractionDigits:2})}/M`;
  return `${r(m.input)} in · ${r(m.output)} out${Number(m.cache)?` · ${r(m.cache)} cache`:''}`;
}
function showProviders(status=''){
  providerDraft=null;
  const list=loadProviders(localStorage);
  const rows=list.map(p=>`<div class="view-row"><div><strong>${esc(p.name)}</strong><small class="view-summary">${p.models.length?esc(p.models.map(m=>`${m.name} (${providerRateLine(m)})`).join(' · ')):t('providers.noModels')}</small></div><span class="provider-row-actions"><button class="text-button" data-edit-provider="${esc(p.id)}">${esc(t('providers.edit'))}</button><button class="text-button" data-delete-provider="${esc(p.id)}">${esc(t('providers.delete'))}</button></span></div>`).join('');
  modal(t('providers.title'),`<h2>${esc(t('providers.title'))}</h2><p>${esc(t('providers.intro'))}</p>${list.length?`<div class="view-list">${rows}</div>`:`<p class="muted-note">${esc(t('providers.empty'))}</p>`}<div class="view-actions"><button class="button primary" id="add-provider">${esc(t('providers.add'))}</button><button class="button" id="export-providers">${esc(t('providers.export'))}</button><label class="button" for="import-providers">${esc(t('providers.import'))}<input type="file" id="import-providers" accept=".json,application/json" hidden></label></div><p class="view-status" id="provider-status" role="status">${esc(status)}</p>`);
}
function showProviderForm(id){
  const list=loadProviders(localStorage);
  const found=id?list.find(p=>p.id===id):null;
  if(id&&!found){showProviders();return;}
  providerDraft={id:found?.id||null,name:found?.name||'',models:found?.models?.map(m=>({name:m.name||'',input:m.input??'',output:m.output??'',cache:m.cache??''}))||[]};
  if(!providerDraft.models.length)providerDraft.models.push({name:'',input:'',output:'',cache:''});
  renderProviderForm('');
}
function renderProviderForm(status){
  const d=providerDraft;if(!d)return;
  const rows=d.models.map((m,i)=>`<div class="provider-model"><label>${esc(t('providers.model'))}<input value="${esc(m.name)}" data-model-field="name" data-model-index="${i}" maxlength="80" autocomplete="off" placeholder="${esc(t('providers.modelPlaceholder'))}"></label><label>${esc(t('providers.in'))}<input type="number" min="0" step="0.01" value="${esc(m.input)}" data-model-field="input" data-model-index="${i}" aria-label="${esc(t('providers.inAria',{index:i+1}))}"></label><label>${esc(t('providers.out'))}<input type="number" min="0" step="0.01" value="${esc(m.output)}" data-model-field="output" data-model-index="${i}" aria-label="${esc(t('providers.outAria',{index:i+1}))}"></label><label>${esc(t('providers.cache'))}<input type="number" min="0" step="0.01" value="${esc(m.cache)}" data-model-field="cache" data-model-index="${i}" aria-label="${esc(t('providers.cacheAria',{index:i+1}))}"></label><button type="button" class="icon-button" data-remove-model="${i}" aria-label="${esc(t('providers.removeRow',{index:i+1}))}">${icon('close')}</button></div>`).join('');
  modal(t('providers.title'),`<h2>${esc(t(d.id?'providers.editTitle':'providers.addTitle'))}</h2><p>${esc(t('providers.formIntro'))}</p><form id="provider-form" class="provider-form" novalidate><label class="provider-name">${esc(t('providers.name'))}<input id="provider-name" maxlength="80" autocomplete="off" value="${esc(d.name)}" placeholder="${esc(t('providers.namePlaceholder'))}"></label><div class="provider-models">${rows}</div><div class="view-actions"><button class="button" type="button" id="add-model">${esc(t('providers.addModel'))}</button></div><div class="view-actions"><button class="button primary" type="submit">${esc(t('providers.save'))}</button><button class="button" type="button" data-open-providers>${esc(t('providers.back'))}</button></div><p class="view-status" id="provider-status" role="status">${status||''}</p></form>`);
}
function harvestProviderForm(){
  const d=providerDraft;if(!d)return;
  d.name=$('#provider-name')?.value||'';
  d.models=d.models.map((_,i)=>({
    name:document.querySelector(`[data-model-field="name"][data-model-index="${i}"]`)?.value||'',
    input:document.querySelector(`[data-model-field="input"][data-model-index="${i}"]`)?.value||'',
    output:document.querySelector(`[data-model-field="output"][data-model-index="${i}"]`)?.value||'',
    cache:document.querySelector(`[data-model-field="cache"][data-model-index="${i}"]`)?.value||'',
  }));
}
function saveProviderForm(){
  harvestProviderForm();
  const d=providerDraft;if(!d)return;
  const name=(d.name||'').trim();
  if(!name){renderProviderForm(t('provider.noName'));return;}
  const models=d.models
    .map(m=>({name:(m.name||'').trim(),input:Number(m.input)||0,output:Number(m.output)||0,cache:Number(m.cache)||0}))
    .filter(m=>m.name);
  if(!models.length){renderProviderForm(t('provider.noModels'));return;}
  if(!models.some(m=>m.input>0||m.output>0||m.cache>0)){renderProviderForm(t('provider.noRates'));return;}
  const list=loadProviders(localStorage);
  const entry={id:d.id||undefined,name,models};
  const merged=d.id?list.map(p=>p.id===d.id?entry:p):[...list,entry];
  try{saveProviders(localStorage,merged);}
  catch{renderProviderForm(t('provider.storageRefused'));return;}
  refreshCustomPoints();
  showProviders();
  toast(t(d.id?'toast.providerSaved':'toast.providerAdded',{name}));
}
function exportProvidersFile(){
  const count=loadProviders(localStorage).length;
  const blob=new Blob([exportProviders(loadProviders(localStorage))],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='token-signal-providers.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(tCount('toast.providersExported',count,{count}));
}
function importProvidersFile(file){
  const reader=new FileReader();
  reader.onload=()=>{
    let parsed;
    try{parsed=parseProviders(String(reader.result));}
    catch(err){
      const text=err.issues?.length?`${err.message} ${err.issues[0]}`:err.message;
      const st=$('#provider-status');if(st)st.textContent=text;else toast(text);return;
    }
    const byId=new Map(loadProviders(localStorage).map(p=>[p.id,p]));
    for(const p of parsed.providers)byId.set(p.id,p);
    try{saveProviders(localStorage,[...byId.values()]);}
    catch{const st=$('#provider-status');if(st)st.textContent=t('provider.importRefused');else toast(t('provider.importRefused'));return;}
    refreshCustomPoints();
    showProviders(parsed.issues.join(' · '));
    toast(tCount('toast.providersImported',parsed.providers.length,{count:parsed.providers.length}));
  };
  reader.readAsText(file);
}
// Hidden-scrollbar strips stay mouse-operable on desktop: a vertical wheel pans
// horizontally while the strip can move (then the page scrolls on), and a
// fine-pointer drag pans directly. Touch and pen keep their native scrolling.
// Positions normalize to inline-start space: dir=rtl strips scroll in negative
// scrollLeft coordinates, so the raw value cannot tell where the strip's start
// is. Panning, the wheel clamp and the edge masks all go through pos; a wheel
// write the engine refuses (the fractional end of an rtl strip) leaves the
// event to the page, as at the ltr end. The drag writes raw scrollLeft, where
// the update stays direction-neutral (the strip follows the pointer either way
// under CSSOM's negative-RTL scroll model).
function bindHorizontalPanners(){
  for(const el of $$('.quick-views,.active-filters,.value-legend')){
    const overflows=()=>el.scrollWidth>el.clientWidth+1;
    const rtl=()=>document.documentElement.dir==='rtl';
    const readPos=()=>{const s=el.scrollLeft;return rtl()?-s:s;};
    const writePos=p=>{el.scrollLeft=rtl()?-p:p;};
    const syncEdges=()=>{const max=el.scrollWidth-el.clientWidth,pos=readPos();el.classList.toggle('can-left',rtl()?pos<max-1:pos>1);el.classList.toggle('can-right',rtl()?pos>1:pos<max-1);};
    el.addEventListener('scroll',syncEdges,{passive:true});
    if('ResizeObserver' in window)new ResizeObserver(syncEdges).observe(el);
    new MutationObserver(()=>requestAnimationFrame(syncEdges)).observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class']});
    requestAnimationFrame(syncEdges);
    el.addEventListener('wheel',e=>{
      if(!overflows()||e.ctrlKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
      const max=el.scrollWidth-el.clientWidth,pos=readPos();
      const next=Math.max(0,Math.min(max,pos+e.deltaY));
      if(next===pos)return;
      writePos(next);
      if(readPos()===pos)return;
      e.preventDefault();
    },{passive:false});
    let drag=null;
    const endDrag=e=>{
      if(!drag)return;
      const moved=drag.moved;
      if(moved&&Number.isFinite(drag.pointerId)&&el.hasPointerCapture?.(drag.pointerId))el.releasePointerCapture(drag.pointerId);
      drag=null;
      el.classList.remove('dragging');
      if(moved)el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();},{capture:true,once:true});
    };
    el.addEventListener('pointerdown',e=>{
      if(e.pointerType!=='mouse'||e.button!==0||!overflows())return;
      drag={x:e.clientX,left:el.scrollLeft,moved:false,pointerId:e.pointerId};
    });
    el.addEventListener('pointermove',e=>{
      if(!drag)return;
      const dx=e.clientX-drag.x;
      if(!drag.moved&&Math.abs(dx)<4)return;
      if(!drag.moved){drag.moved=true;el.setPointerCapture(drag.pointerId);el.classList.add('dragging');}
      el.scrollLeft=drag.left-dx;
      e.preventDefault();
    });
    el.addEventListener('pointerup',endDrag);
    el.addEventListener('pointercancel',endDrag);
  }
}
function bind(){
  bindHorizontalPanners();
  $('#filter-form').addEventListener('submit',e=>e.preventDefault());
  $('#filter-form').addEventListener('input',e=>{const el=e.target;if(!(el.name in defaults))return;const value=el.type==='checkbox'?el.checked:el.name==='usage'?Number(el.value):el.value;state={...state,[el.name]:value};page=1;barsLimit=5;updateURL();render();announceResults(el.type==='checkbox'||el.tagName==='SELECT'?0:300);});
  $('#lang-mode')?.addEventListener('change',e=>{apply({lang:e.target.value});announceResults(0);});
  $('#chart-colors').addEventListener('change',e=>{if(e.target.value!=='company')legendFilter=null;apply({chartColors:e.target.value},false);});
  $('#chart-labels').addEventListener('change',e=>apply({labels:e.target.value},false));
  $('#expand-chart').addEventListener('click',()=>apply({expanded:!state.expanded},false));
  $('#sort').addEventListener('change',e=>{apply({sort:e.target.value,dir:''});announceResults();});
  for(const th of $$('[data-sort-header]')){
    th.addEventListener('click',e=>{if(e.target.closest('button,a'))return;sortByColumn(th.dataset.sortHeader);});
    th.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;if(e.target.closest('button,a'))return;e.preventDefault();sortByColumn(th.dataset.sortHeader);});
  }
  $('#show-api').addEventListener('change',e=>apply({api:e.target.checked}));
  $('#reset').onclick=$('#empty-reset').onclick=()=>{watchingView=false;legendFilter=null;barsLimit=5;apply({...defaults,benchmark:state.benchmark,lang:state.lang});announceResults();};
  const syncFilterDisclosure=()=>$('#mobile-filter').setAttribute('aria-expanded',getComputedStyle($('#filters')).display!=='none');
  syncFilterDisclosure();
  matchMedia('(max-width: 1100px)').addEventListener('change',syncFilterDisclosure);
  $('#mobile-filter').onclick=()=>{const f=$('#filters'),open=getComputedStyle(f).display==='none';f.classList.toggle('open',open);f.classList.toggle('collapsed',!open);$('#mobile-filter').setAttribute('aria-expanded',open);};
  $('#share').onclick=share;$('#refresh').onclick=refreshPricing;$('#export').onclick=exportCSV;
  const resizeBars=(limit,trigger)=>{
    barsLimit=Math.max(5,limit);renderBars();
    const target=!trigger.hidden?trigger:!$('#bars-more').hidden?$('#bars-more'):$('#bars-less');
    if(!target.hidden)target.focus({preventScroll:true});
  };
  $('#bars-more').onclick=e=>resizeBars(barsLimit+5,e.currentTarget);
  $('#bars-less').onclick=e=>resizeBars(barsLimit-5,e.currentTarget);
  $('#bars-collapse').onclick=e=>resizeBars(5,e.currentTarget);
  $('#prev').onclick=()=>{page--;renderTable();announceResults();if(innerWidth<=700)$('.ranking-panel').scrollIntoView({behavior:'smooth'});};
  $('#next').onclick=()=>{page++;renderTable();announceResults();if(innerWidth<=700)$('.ranking-panel').scrollIntoView({behavior:'smooth'});};
  $('#views')?.addEventListener('click',showViews);
  $('#watch-view')?.addEventListener('click',()=>{watchingView=!watchingView;render();announceResults(0);});
  $('#modal-content').addEventListener('submit',e=>{
    if(e.target.id==='budget-form'){
      e.preventDefault();
      const values=[0,1,2].map(i=>Number(e.target.elements['budget'+i].value));
      if(values.some(v=>!Number.isFinite(v)||v<=0||v>1000000)){const st=$('#budget-status');if(st)st.textContent=t('budget.invalid');return;}
      try{const next=setBudgets(views,values);saveStore(localStorage,next);views=next;}catch{const st=$('#budget-status');if(st)st.textContent=t('budget.failed');return;}
      syncBudgetPresets();showBudgets();toast(t('budget.saved'));
      return;
    }
    if(e.target.id==='provider-form'){
      e.preventDefault();
      saveProviderForm();
      return;
    }
    if(e.target.id!=='save-view-form')return;
    e.preventDefault();
    const name=$('#view-name').value;
    try{const next=addView(views,name,{...state});saveStore(localStorage,next);views=next;showViews();toast(t('toast.viewSaved',{name:String(name).trim()}));}
    catch(err){const st=$('#view-status');if(st)st.textContent=err.message;else toast(err.message);}
  });
  $('#modal-content').addEventListener('change',e=>{
    if(e.target.id==='import-providers'){
      const file=e.target.files?.[0];if(file)importProvidersFile(file);
      return;
    }
    if(e.target.id!=='import-views')return;
    const file=e.target.files?.[0];if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{const {store,dropped}=parseImport(String(reader.result));views=saveStore(localStorage,store);watchingView=false;render();showViews();toast(t('toast.viewImported',{views:views.views.length,watching:views.watching.length,dropped:dropped?tCount('toast.exportsDropped',dropped,{count:dropped}):''}));}
      catch(err){const st=$('#view-status');if(st)st.textContent=err.message;else toast(err.message);}
    };
    reader.readAsText(file);
  });
  $('#close-modal').onclick=closeModal;
  $('#modal').addEventListener('click',e=>{if(e.target===$('#modal')){const r=$('#modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
  $('#modal').addEventListener('cancel',e=>{e.preventDefault();closeModal();});
  $('#modal').addEventListener('keydown',e=>{if(e.key!=='Tab'||!$('#modal').open)return;const els=[...$('#modal').querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.getClientRects().length);if(!els.length){e.preventDefault();return;}const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}});
  $('#clear-compare').onclick=()=>{chosen.clear();syncComparison();};$('#open-compare').onclick=showCompare;
  document.addEventListener('click',e=>{
    const menu=$('#view-menu');if(menu?.open&&!menu.contains(e.target))menu.open=false;
    const b=e.target.closest('button,a,circle');if(!b)return;
    if(b.hasAttribute('data-open-method'))showMethod();
    if(b.hasAttribute('data-open-pricing'))showPricing();
    if(b.hasAttribute('data-open-downloads'))showDownloads();
    if(b.hasAttribute('data-open-coverage'))showCoverage();
    if(b.hasAttribute('data-open-glossary'))showGlossary();
    if(b.hasAttribute('data-open-offline'))showOffline();
    if(b.hasAttribute('data-open-providers'))showProviders();
    if(b.id==='sw-update')installOfflineUpdate();
    if(b.id==='sw-clear')clearOfflineData();
    if(b.dataset.term)showTerm(b.dataset.term);
    if(b.dataset.preset)preset(b.dataset.preset);
    if(b.dataset.budget){apply({priceMin:'',priceMax:b.dataset.budget});announceResults();}
    if(b.dataset.bars)apply({bars:b.dataset.bars},false);
    if(b.dataset.feeBand)apply({feeBand:b.dataset.feeBand},false);
    if(b.dataset.detail)showDetail(b.dataset.detail);
    if(b.dataset.remove)toggleCompare(canonicalId(b.dataset.remove));
    if(b.dataset.toggleDetail){const id=canonicalId(b.dataset.toggleDetail);toggleCompare(id);b.textContent=t(chosen.has(id)?'detail.removeCompare':'detail.addCompare');}
    if(b.dataset.watch)setWatching(canonicalId(b.dataset.watch));
    if(b.dataset.applyView){const v=views.views.find(x=>x.id===b.dataset.applyView);if(v){watchingView=false;apply({...v.filters});closeModal();toast(t('toast.viewApplied',{name:v.name}));}}
    if(b.dataset.deleteView){views=removeView(views,b.dataset.deleteView);persistViews();render();showViews();}
    if(b.dataset.resetSection){const patch=RESET_SECTIONS[b.dataset.resetSection];if(patch){apply({...patch});announceResults();}}
    if(b.dataset.copyRow){copyRow(b.dataset.copyRow);}
    if(b.dataset.clearFilter){const key=b.dataset.clearFilter;apply(key==='provider'?{provider:'all'}:{[key]:defaults[key]});announceResults();}
    if(b.hasAttribute('data-clear-legend')){legendFilter=null;render();announceResults();}
    if(b.id==='chart-export-png')exportChart('png');
    if(b.id==='chart-export-svg')exportChart('svg');
    if(b.id==='compare-export')exportCompare();
    if(b.id==='share-filters')copyShareUrl(location.href,$('#share-status'));
    if(b.id==='share-watchlist')exportViews();
    if(b.id==='share-export')exportViews();
    if(b.id==='edit-budgets')showBudgets();
    if(b.id==='reset-budgets'){
      try{const next=setBudgets(views,BUDGET_DEFAULTS);saveStore(localStorage,next);views=next;}catch{const st=$('#budget-status');if(st)st.textContent=t('budget.failed');return;}
      syncBudgetPresets();showBudgets();toast(t('budget.reset'));
    }
    if(b.id==='export-views')exportViews();
    if(b.id==='add-provider')showProviderForm(null);
    if(b.id==='export-providers')exportProvidersFile();
    if(b.id==='add-model'&&providerDraft){harvestProviderForm();providerDraft.models.push({name:'',input:'',output:'',cache:''});renderProviderForm('');const ni=providerDraft.models.length-1;document.querySelector(`[data-model-field="name"][data-model-index="${ni}"]`)?.focus({preventScroll:true});}
    if(b.dataset.editProvider!==undefined)showProviderForm(b.dataset.editProvider);
    if(b.dataset.removeModel!==undefined&&providerDraft){harvestProviderForm();providerDraft.models.splice(Number(b.dataset.removeModel),1);if(!providerDraft.models.length)providerDraft.models.push({name:'',input:'',output:'',cache:''});renderProviderForm('');}
    if(b.dataset.deleteProvider!==undefined){
      if(b.dataset.confirm!=='1'){b.dataset.confirm='1';b.textContent=t('views.confirm');return;}
      const kept=loadProviders(localStorage).filter(p=>p.id!==b.dataset.deleteProvider);
      try{saveProviders(localStorage,kept);}catch{toast(t('provider.deleteRefused'));return;}
      refreshCustomPoints();showProviders();toast(t('toast.providerDeleted'));
    }
    if(b.id==='clear-views'){
      if(b.dataset.confirm!=='1'){b.dataset.confirm='1';b.textContent=t('views.confirm');return;}
      views=emptyStore();persistViews();watchingView=false;render();showViews();
    }
  });
  document.addEventListener('change',e=>{
    if(e.target.dataset.compare)toggleCompare(e.target.dataset.compare);
    if(e.target.dataset.column!==undefined){rankingView={...rankingView,columns:{...rankingView.columns,[e.target.dataset.column]:e.target.checked}};saveRankingView();applyRankingView();}
    if(e.target.name==='rank-density'&&e.target.checked){rankingView={...rankingView,density:e.target.value};saveRankingView();applyRankingView();}
    if(e.target.dataset.provider!==undefined){
      const set=new Set(providerList(state));
      if(e.target.checked)set.add(e.target.dataset.provider);else set.delete(e.target.dataset.provider);
      apply({provider:set.size?[...set].join(','):'all'});
    }
  });
  const scatter=$('#scatter');
  scatter.addEventListener('pointermove',e=>{
    if(!plot||e.pointerType==='touch')return;
    if(panGesture?.moved)return;
    ix.pointer={target:e.target,clientX:e.clientX,clientY:e.clientY};
    if(ix.raf)return;
    ix.raf=requestAnimationFrame(()=>{ix.raf=0;if(!plot||!ix.pointer)return;setHover(pointerPoint(ix.pointer)?.id||null);ix.pointer=null;});
  });
  scatter.addEventListener('pointerleave',()=>{cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;setHover(null);});
  // ---- Zoom/pan pointer grammar: wheel zooms at the cursor, a mouse drag
  // pans 1:1 once it clears a small threshold, buttons/keys step, 0 or a
  // double-click resets, and a finished pan swallows its trailing click.
  // Touch keeps its tested scroll/pinch contract (touch-action: pan-y) and
  // zooms through the buttons instead.
  const localScatterPoint=e=>{const r=scatter.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
  scatter.addEventListener('pointerdown',e=>{
    if(!plot||e.pointerType!=='mouse'||e.button!==0)return;
    if(e.target.closest?.('button'))return;
    panGesture={id:e.pointerId,x:e.clientX,y:e.clientY,view:{...chartView},moved:false};
  });
  scatter.addEventListener('pointermove',e=>{
    if(!panGesture||panGesture.id!==e.pointerId)return;
    const dx=e.clientX-panGesture.x,dy=e.clientY-panGesture.y;
    if(!panGesture.moved){
      if(Math.hypot(dx,dy)<4)return;
      panGesture.moved=true;scatter.classList.add('panning');
      try{scatter.setPointerCapture(panGesture.id);}catch{}
    }
    // Coalesce to one plot rebuild per frame: a high-rate mouse fires several
    // pointermoves per frame, and each draw rebuilds the whole SVG + labels
    // (~44ms per rebuild under the 4x CPU profile; 118 rebuilds for 120 moves
    // before). The latest displacement wins, so the pan stays 1:1.
    panPending={dx,dy,view:panGesture.view};
    if(panFrame)return;
    panFrame=requestAnimationFrame(()=>{
      panFrame=0;
      const next=panPending;panPending=null;
      if(next&&plot)panChart(next.dx,next.dy,next.view);
    });
  });
  const flushPanFrame=()=>{
    if(panFrame)cancelAnimationFrame(panFrame);
    panFrame=0;
    const next=panPending;panPending=null;
    if(next&&plot)panChart(next.dx,next.dy,next.view);
  };
  const endPanGesture=e=>{
    if(!panGesture||panGesture.id!==e.pointerId)return;
    if(panGesture.moved){flushPanFrame();panEndedAt=performance.now();}
    panGesture=null;scatter.classList.remove('panning');
    try{scatter.releasePointerCapture(e.pointerId);}catch{}
  };
  scatter.addEventListener('pointerup',endPanGesture);
  scatter.addEventListener('pointercancel',endPanGesture);
  scatter.addEventListener('wheel',e=>{
    if(!plot)return;
    e.preventDefault();
    const pos=localScatterPoint(e);
    const factor=Math.exp(e.deltaY*0.0015);
    wheelZoom={x:pos.x,y:pos.y,factor:(wheelZoom?.factor||1)*factor};
    if(!wheelFrame)wheelFrame=requestAnimationFrame(()=>{wheelFrame=0;const w=wheelZoom;wheelZoom=null;if(w&&plot)zoomChart(w.x,w.y,Math.min(4,Math.max(.25,w.factor)));});
  },{passive:false});
  scatter.addEventListener('dblclick',e=>{
    if(!plot||e.target.closest?.('button'))return;
    resetChartZoom();
  });
  scatter.addEventListener('click',e=>{
    // A finished pan consumes its synthetic click; it must never clear or
    // re-select around the plot.
    if(performance.now()-panEndedAt<300)return;
    if(e.target.closest('#label-lock')){labelsLocked=!labelsLocked;if(fx)fx.setLocked(labelsLocked);syncLabelLockUI();return;}
    if(!plot)return;selectChart(pointerPoint(e)?.id||null);
  });
  $('#zoom-in').addEventListener('click',()=>zoomAboutCenter(1/1.5));
  $('#zoom-out').addEventListener('click',()=>zoomAboutCenter(1.5));
  $('#zoom-reset').addEventListener('click',resetChartZoom);
  scatter.addEventListener('focusin',e=>{
    if(!e.target.matches('.point')||!plot)return;
    for(const p of plot.points)p.el.tabIndex=p.id===e.target.dataset.point?0:-1;
    ix.focused=e.target.dataset.point;if(!ix.restoring)selectChart(ix.focused);
  });
  scatter.addEventListener('keydown',e=>{
    if(!plot)return;
    if(e.key==='Escape'){e.preventDefault();clearChartFocus();return;}
    if(e.key==='+'||e.key==='='){e.preventDefault();zoomAboutCenter(1/1.5);return;}
    if(e.key==='-'||e.key==='_'){e.preventDefault();zoomAboutCenter(1.5);return;}
    if(e.key==='0'){e.preventDefault();resetChartZoom();return;}
    const id=e.target.dataset?.point;if(!id)return;
    if(e.key==='Enter'){e.preventDefault();openChartPoint(id);return;}
    if(e.key===' '){e.preventDefault();selectChart(id);return;}
    const next=directionalPoint(plot.points.filter(p=>!p.el.classList.contains('point-dimmed')),id,e.key);
    if(next){e.preventDefault();next.el.focus({preventScroll:true});}
  });
  $('#chart-selection').addEventListener('click',e=>{
    if(e.target.closest('#clear-chart-focus')){clearChartFocus();$('#chart-labels').focus({preventScroll:true});}
    if(e.target.closest('#chart-selection-detail')&&ix.selected)openChartPoint(ix.selected);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').open&&!e.defaultPrevented){const fromPanel=$('#chart-selection').contains(document.activeElement);clearChartFocus();if(fromPanel)$('#chart-labels').focus({preventScroll:true});}});
  // Unmatched points are disclosed lazily: the fold only builds its per-point
  // buttons when opened, and each button opens that point's details.
  $('#unmatched-note')?.addEventListener('toggle',e=>{
    const fold=e.currentTarget;
    if(!fold.open)return;
    const list=$('#unmatched-list');if(!list)return;
    const rows=selection.rows.filter(p=>scoreOf(p,state)==null||costOf(p,state)<=0);
    list.innerHTML=rows.map(p=>`<button class="text-button" data-detail="${esc(p.id)}">${esc(p.display)} · ${esc(shortPlan(p))}</button>`).join('');
  });
  // Shared group membership keeps covered points discoverable by mouse, keyboard and touch.
  const keys=$('#color-key-items');
  for(const event of ['pointerover','focusin'])keys.addEventListener(event,e=>{const item=e.target.closest('.key-item');if(item){clearChartFocus();highlightChart(item);}});
  keys.addEventListener('pointerleave',restoreChartHighlight);keys.addEventListener('focusout',restoreChartHighlight);
  keys.addEventListener('click',e=>{const item=e.target.closest('.key-item');if(!item)return;
    const attr=item.hasAttribute('data-key-plan')?'data-key-plan':'data-key-company',value=item.getAttribute(attr);
    legendFilter=legendFilter?.attr===attr&&legendFilter?.value===value?null:{attr,value,label:item.textContent.trim()};
    render();announceResults(0);
  });
  let resizeFrame;
  new ResizeObserver(()=>{
    ix.geometry=null;
    if(plot&&Math.abs(scatter.clientWidth-10-plot.W)>1){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(renderScatter);}
  }).observe(scatter);
  window.addEventListener('scroll',()=>{ix.geometry=null;},{passive:true,capture:true});
  window.addEventListener('popstate',()=>{state=stateFromURL(location.search);syncLanguage();syncForm();page=1;barsLimit=5;render();});
}
// Bundled-data integrity: hash the payloads init already fetched against the
// sidecar manifest before the first render, so the verified bytes are exactly
// the bytes that parse and render. The hosted edition must match; the
// standalone edition has no sidecar and skips the check.
async function verifyIntegrity(fetched){
  let manifest=null;
  try{
    const response=await fetch('/data/integrity.json',{cache:'no-store'});
    if(response.ok)manifest=await response.json();
  }catch{return null;}
  if(!manifest||manifest.algorithm!=='sha256'||!manifest.files)return null;
  const hex=async bytes=>{const digest=await crypto.subtle.digest('SHA-256',bytes);return[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');};
  for(const path of ['data/points.json','data/meta.json']){
    const expected=manifest.files[path];if(!expected)continue;
    const buffer=fetched?.[path];
    if(!buffer)throw Object.assign(new Error(t('load.integrityRead')),{integrity:true});
    if(await hex(buffer)!==expected)throw Object.assign(new Error(t('load.integrity',{path})),{integrity:true});
  }
  integrity={generatedAt:manifest.generatedAt||null,points:(manifest.files['data/points.json']||'').slice(0,12),meta:(manifest.files['data/meta.json']||'').slice(0,12)};
  return integrity;
}
async function init(){
  initTheme();
  initLanguage();
  bindFloatingStats();
  // Reserve the chart box before data arrives so loading does not shift the page.
  try{const scatter=$('#scatter');const width=Math.max(240,scatter.clientWidth-10);scatter.style.setProperty('--plot-height',Math.round(Math.max(310,Math.min(410,width*.6)))+'px');}catch{}
  try{
    $('#page-label').textContent=t('load.loading');
    $('#ranking-body')?.setAttribute('aria-busy','true');$('#scatter')?.setAttribute('aria-busy','true');
    const responses=await Promise.all([fetch('/data/points.json'),fetch('/data/meta.json')]);
    if(responses.some(r=>!r.ok))throw new Error('Source files unavailable');
    // One read per file: these same bytes are hashed for integrity and parsed
    // for the render, so the check covers exactly what the page shows.
    const [pointsBytes,metaBytes]=await Promise.all(responses.map(r=>r.arrayBuffer()));
    await verifyIntegrity({'data/points.json':pointsBytes,'data/meta.json':metaBytes});
    const decode=new TextDecoder();
    data=JSON.parse(decode.decode(pointsBytes));meta=JSON.parse(decode.decode(metaBytes));
    validateMeta(meta);validatePayload(data);
    rebuildAll();
    populateProviders();
    pruneProviders();
    syncForm();bind();bindSummary();applyRankingView();render();bindOverlayClearance();
    $('#load-status').hidden=true;$('#load-status').textContent='';
    $('#ranking-body')?.removeAttribute('aria-busy');$('#scatter')?.removeAttribute('aria-busy');
    syncOnlineState();window.addEventListener('online',syncOnlineState);window.addEventListener('offline',syncOnlineState);
    // Register offline support after load/idle so it never competes with first paint.
    const startOffline=()=>{if(window.requestIdleCallback)requestIdleCallback(()=>registerOffline(),{timeout:4000});else setTimeout(registerOffline,2500);};
    if(document.readyState==='complete')startOffline();else window.addEventListener('load',startOffline,{once:true});
    if(state.unsupportedVersion)setTimeout(()=>toast(t('toast.unsupportedVersion',{version:state.unsupportedVersion})),600);
    delete document.documentElement.dataset.loading;
  }catch(e){
    $('#ranking-body').innerHTML='';$('#page-label').textContent=t('load.failedTitle');
    $('#ranking-body')?.removeAttribute('aria-busy');$('#scatter')?.removeAttribute('aria-busy');
    $('#scatter').innerHTML=`<div class="loading-error">${esc(t('load.failed'))} <button id="load-retry" type="button" class="button small">${esc(t('load.retry'))}</button></div>`;
    const retry=$('#load-retry');if(retry)retry.onclick=()=>location.reload();
    const detail=String(e?.message||'');$('#load-status').textContent=e?.integrity?detail:t('load.failedHint');$('#load-status').hidden=false;
    const rc=$('#result-count');if(rc)rc.textContent='0';console.error(e);
  }
}
init();
function bindSummary(){
  $('#mobile-summary-toggle').onclick=()=>{const d=$('#mobile-summary-details');d.hidden=!d.hidden;$('#mobile-summary-toggle').setAttribute('aria-expanded',!d.hidden);};
  $('#summary-filter').onclick=()=>{const f=$('#filters');f.classList.add('open');f.classList.remove('collapsed');$('#mobile-filter').setAttribute('aria-expanded','true');f.scrollIntoView({behavior:'smooth',block:'start'});$('#search').focus({preventScroll:true});};

  document.addEventListener('error',e=>{if(e.target.matches?.('.provider-mark img')){const fallback=document.createElement('span');fallback.textContent=e.target.alt.slice(0,2);e.target.replaceWith(fallback);}},true);
}
function showCoverage(){
  const models=[...new Map(all.map(p=>[p.model,p])).values()];
  const b=normalizeBenchmark(state.benchmark);
  const matched=models.filter(p=>scoreOf(p,{benchmark:b})!=null).length;
  const binfo=benchmarkInfo(meta,b);
  // Mapping references: every (point, board) pair with a reviewed mapping —
  // the same rows the generated benchmark-points.csv carries.
  const mappingCount=all.reduce((n,p)=>n+Object.values(BOARD_BENCHMARKS).filter(cfg=>p[cfg.field+'Match']&&p[cfg.field+'Match']!=='unmatched').length,0);
  const standalone=location.protocol==='file:';
  modal(t('coverage.title'),`<h2>${esc(t('coverage.heading',{matched,total:models.length}))}</h2><p>${esc(t('coverage.blurb',{label:binfo.label,datePart:binfo.date?t('coverage.datePart',{date:binfo.date}):''}))}</p><div class="coverage-list">${models.map(p=>{const sc=scoreOf(p,{benchmark:b});return `<div><button class="text-button" data-detail="${esc(p.id)}">${esc(p.display)}</button><strong>${sc==null?'—':(matchOf(p,{benchmark:b})==='alias'?'≈':'')+sc+(estimatedOf(p,{benchmark:b})?'*':'')}</strong><small>${esc(sc==null?noteOf(p,{benchmark:b}):variantOf(p,{benchmark:b}))}</small></div>`;}).join('')}</div><p><a href="/data/aa-catalogue.json" download>${esc(t('coverage.catalogue432'))}</a> · <a href="/data/aa-catalogue-v4.3.json" download>${esc(t('coverage.catalogue43'))}</a> · <a href="/data/aa-catalogue-v4.2.json" download>${esc(t('coverage.catalogue42'))}</a> · ${standalone?esc(t('coverage.mappingHosted',{count:mappingCount})):`<a href="/data/downloads/benchmark-points.csv" download>${esc(t('coverage.mapping',{count:mappingCount}))}</a>`}</p>`);
}
// Glossary terms resolve through the dictionary at open time so a language
// switch inside an open dialog never shows a stale locale.
function TERMS(){return Object.fromEntries(['effective','score','allowance','frontier','confidence','workload'].map(key=>[key,{title:t('term.'+key+'.title'),body:t('term.'+key+'.body')}]));}
function showTerm(key){const entry=TERMS()[key];if(!entry)return;modal(t('footer.glossary'),`<h2>${esc(entry.title)}</h2><p>${esc(entry.body)}</p><p><button class="text-button" data-open-glossary>${esc(t('glossary.allTerms'))} ${icon('arrow','mini')}</button></p>`);}
function showGlossary(){modal(t('footer.glossary'),`<h2>${esc(t('footer.glossary'))}</h2><div class="method-grid">${Object.entries(TERMS()).map(([key,entry])=>`<div class="method-box"><h3>${esc(entry.title)}</h3><p>${esc(entry.body)}</p></div>`).join('')}</div>`);}
function showPricing(){
  const audit=pricingAuditFor(meta);
  modal(t('pricing.title'),`<h2>${esc(t('pricing.heading'))}</h2><p>${esc(t('pricing.snapshot',{date:meta.pricingDate,checkedAt:audit.checkedAt}))}</p><h3>${esc(t('pricing.glmTitle'))}</h3><p>${t('pricing.glmBody',{legacy:esc(audit.source),global:esc(audit.globalSource)})}</p><p>${esc(t('pricing.glmScenarios'))}</p><h3>${esc(t('pricing.billingTitle'))}</h3><p>${esc(t('pricing.billingBody'))}</p><h3>${esc(t('pricing.otherTitle'))}</h3><p>${esc(t('pricing.otherBody'))}</p>`);
}
// The pinned generated downloads pack. Generated by scripts/generate-downloads.mjs
// from the same bundle this page reads, so a download always matches the loaded
// snapshot; the release byte-compares the pack before it ships. The standalone
// file:// edition has no origin to serve these files and degrades to pointers.
const DOWNLOAD_PACK=[
  {file:'points.csv',label:'points.csv',desc:'downloads.descPoints'},
  {file:'benchmark-points.csv',label:'benchmark-points.csv',desc:'downloads.descBenchmark'},
  {file:'benchmark-configurations.csv',label:'benchmark-configurations.csv',desc:'downloads.descConfigs'},
  {file:'adopted.json',label:'adopted.json',desc:'downloads.descAdopted'},
];
// Chart export: the live scatter is serialized with its computed paint styles
// inlined (CSS classes do not travel with a saved file), then optionally
// rasterized through a canvas for PNG. Works in the standalone edition too.
const EXPORT_STYLE_PROPS=['fill','fill-opacity','stroke','stroke-width','stroke-dasharray','stroke-opacity','font-size','font-family','font-weight','font-style','letter-spacing','text-anchor','opacity','shape-rendering'];
function serializeChart(){
  const svg=$('#scatter svg');if(!svg)return null;
  const clone=svg.cloneNode(true);
  const source=[svg,...svg.querySelectorAll('*')],target=[clone,...clone.querySelectorAll('*')];
  source.forEach((el,index)=>{
    const computed=getComputedStyle(el);
    for(const prop of EXPORT_STYLE_PROPS){const value=computed.getPropertyValue(prop);if(value)target[index].style.setProperty(prop,value);}
  });
  const W=Math.max(1,svg.viewBox.baseVal.width||plot?.W||900),H=Math.max(1,svg.viewBox.baseVal.height||plot?.H||500);
  const background=getComputedStyle($('#scatter')).backgroundColor;
  clone.setAttribute('width',String(W));clone.setAttribute('height',String(H));
  clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
  const backdrop=document.createElementNS('http://www.w3.org/2000/svg','rect');
  backdrop.setAttribute('width',String(W));backdrop.setAttribute('height',String(H));
  if(background&&background!=='rgba(0, 0, 0, 0)')backdrop.setAttribute('fill',background);
  clone.insertBefore(backdrop,clone.firstChild);
  return {markup:clone.outerHTML,W,H};
}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function exportChart(format){
  const serialized=serializeChart();
  if(!serialized){toast(t('toast.chartNone'));return;}
  const name=`token-signal-chart-${normalizeBenchmark(state.benchmark)}.${format}`;
  if(format==='svg'){downloadBlob(new Blob([serialized.markup],{type:'image/svg+xml;charset=utf-8'}),name);toast(t('toast.chartSvg'));return;}
  const source=new Blob([serialized.markup],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(source);
  try{
    const image=new Image();image.src=url;await image.decode();
    const scale=2,canvas=document.createElement('canvas');
    canvas.width=serialized.W*scale;canvas.height=serialized.H*scale;
    const context=canvas.getContext('2d');context.scale(scale,scale);context.drawImage(image,0,0);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!png)throw new Error('PNG encoding failed');
    downloadBlob(png,name);toast(t('toast.chartPng'));
  }catch{toast(t('toast.chartRaster'));}
  finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
function showDownloads(){
  const standalone=location.protocol==='file:';
  const rows=DOWNLOAD_PACK.map(item=>standalone
    ?`<div class="download-row"><span class="download-file">${esc(item.label)}</span><small>${esc(t(item.desc))}</small></div>`
    :`<a class="download-row" href="/data/downloads/${esc(item.file)}" download="${esc(item.file)}"><span class="download-file">${esc(item.label)}${icon('download','mini')}</span><small>${esc(t(item.desc))}</small></a>`).join('');
  const revision=meta?.commit?`${esc(meta.commit.slice(0,7))}`:'unknown';
  const provenance=meta?.commit?t('downloads.provenance',{revision,date:esc(meta.pricingDate)}):t('downloads.provenanceBare');
  const offlineNote=!standalone&&!navigator.onLine?t('downloads.offlineNote'):'';
  modal(t('downloads.title'),`<h2>${esc(t('downloads.heading'))}</h2><p>${provenance}</p><div class="download-list">${rows}</div><h3>${esc(t('downloads.chartHeading'))}</h3><p class="muted-note">${esc(t('downloads.chartNote'))}</p><div class="download-actions"><button class="button" type="button" id="chart-export-png">${esc(t('downloads.chartPng'))}</button><button class="button" type="button" id="chart-export-svg">${esc(t('downloads.chartSvg'))}</button></div>${standalone?`<p class="muted-note">${t('downloads.standaloneNote',{repo:SOURCE_REPO,revision})}</p>`:`<p class="muted-note">${esc(offlineNote)}${t('downloads.hostedNote',{repo:SOURCE_REPO,revision})}</p>`}`);
}

// Floating statistics card: a PiP-style overlay on 4:3-or-wider viewports.
// Drags carry momentum with elastic edges; releasing with at least 24px of the
// card past a side edge docks it into a chevron tab. Position and dock state
// stay on the device and out of share URLs.
function bindFloatingStats(){
  const shell=$('#stats-shell'),handle=$('#stats-handle'),cardEl=$('#stats-card'),dock=$('#stats-dock');
  if(!shell||!handle||!cardEl)return;
  const wide=matchMedia('(min-width: 761px) and (min-aspect-ratio: 4/3)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const KEY='ts-stats-card',MARGIN=12,GAP=10,TAB_GUTTER=6,DOCK_OVERLAP=24,FRICTION=6,SPRING=200,DAMPING=26,MAX_SPEED=6000,SETTLE_MS=1200,MORPH_MS=320,MORPH_BLUR=10,EASE_MORPH='cubic-bezier(.28,.85,.3,1)',STEP=1/120;
  const card={x:0,y:0,vx:0,vy:0,w:0,h:0,drag:false,pointer:null,offX:0,offY:0,downY:0,dockDrag:false,dockMoved:false,samples:[],raf:0,last:0,startedAt:0,docked:null,restore:null,morph:null,startX:0,pending:null,moveRaf:0};
  let bounds=null;
  const viewport=()=>({w:document.documentElement.clientWidth,h:document.documentElement.clientHeight});
  const measure=()=>{card.w=shell.offsetWidth;card.h=shell.offsetHeight;bounds=null;};
  // Bounds are cached and refreshed on resize/content/tray changes, never per frame.
  const refreshBounds=()=>{
    const view=viewport();
    let bottom=view.h;
    const tray=$('#compare-tray');
    if(tray&&!tray.hidden){const rect=tray.getBoundingClientRect();if(rect.height)bottom=Math.min(bottom,rect.top);}
    bounds={w:view.w,h:view.h,minX:MARGIN,maxX:Math.max(MARGIN,view.w-card.w-MARGIN),minY:MARGIN,maxY:Math.max(MARGIN,bottom-card.h-GAP)};
    return bounds;
  };
  const limits=()=>bounds||refreshBounds();
  const clamp=pos=>{const b=limits();return {x:Math.min(b.maxX,Math.max(b.minX,pos.x)),y:Math.min(b.maxY,Math.max(b.minY,pos.y))};};
  // Direct transform writes replace inherited custom properties during motion.
  const place=(x,y)=>{card.x=x;card.y=y;shell.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;};
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({x:Math.round(card.x),y:Math.round(card.y),docked:card.docked,restore:card.restore?{x:Math.round(card.restore.x),y:Math.round(card.restore.y)}:null}));}catch{}};
  const cancel=()=>{if(card.raf)cancelAnimationFrame(card.raf);card.raf=0;shell.style.willChange='';};
  const cancelMove=()=>{if(card.moveRaf)cancelAnimationFrame(card.moveRaf);card.moveRaf=0;card.pending=null;};
  // The dock morph slides the card as a unit while its clip window tracks the
  // screen edge - nothing is trimmed until it has actually exited the viewport
  // - and the content ramps into a blur. The chevron lives in a tab slot
  // pinned to the card's trailing edge, so it is revealed by the slide itself.
  // Tuck reset: inline drag-time writes only (morph-owned state is
  // morphCleanup's). Called from every path that can end a drag.
  const clearTuck = () => {
    cardEl.style.clipPath = '';
    for (const el of [$('#stats'), handle]) if (el) { el.style.opacity = ''; el.style.filter = ''; }
    shell.classList.remove('tucking');
    if (!card.morph) cardEl.style.willChange = '';
  };
  const morphCleanup=()=>{
    // A promoted dock inherits the drag's tuck writes as its seed; they must
    // not outlive the morph, or an undock would restore the content at the
    // seeded opacity/blur (a deep tuck left the card fully invisible).
    clearTuck();
    shell.classList.remove('morphing','morph-right');
    shell.style.willChange = '';
    cardEl.style.clipPath='';
    cardEl.style.width='';cardEl.style.height='';
    if(dock){dock.style.opacity='';dock.style.transform='';dock.style.visibility='';}
  };
  const finishMorph=()=>{
    const m=card.morph;if(!m||m.done)return;
    m.done=true;
    for(const a of m.anims)a.cancel();
    card.morph=null;
    morphCleanup();
    place(m.target.x,m.target.y);
    measure();
    if(!m.side)card.restore=null;
    setDockExpanded(!card.docked);
    save();
  };
  const stopMorph=()=>{finishMorph();};
  const setDockedAttr=side=>{if(side)document.documentElement.dataset.statsDocked=side;else delete document.documentElement.dataset.statsDocked;};
  const setDockExpanded=expanded=>{if(dock)dock.setAttribute('aria-expanded',expanded?'true':'false');};
  const dockPos=(side,fromHeight)=>{const view=viewport();const offset=Number.isFinite(fromHeight)?(fromHeight-card.h)/2:0;const y=Math.min(limits().maxY,Math.max(MARGIN,card.y+offset));const x=side==='left'?0:Math.max(0,view.w-card.w-TAB_GUTTER);return {x,y};};
  const settle=()=>{clearTuck();const c=clamp({x:card.x,y:card.y});cancel();place(c.x,c.y);card.vx=card.vy=0;save();};
  const rubber=(distance,dimension)=>distance*dimension/(distance+dimension);
  const defaultPos=()=>{const b=limits();return {x:b.maxX,y:b.maxY};};
  const animate=now=>{
    card.raf=0;
    let elapsed=(now-card.last)/1000;
    card.last=now;
    if(!(elapsed>0)){card.raf=requestAnimationFrame(animate);return;}
    if(elapsed>.1)elapsed=.1;
    // Fixed sub-steps keep the spring frame-rate independent across displays.
    let remaining=elapsed;
    // In bounds the card glides on friction; out of bounds it springs back
    // to the edge. Targets follow the boundaries, not the moving card.
    const b=limits(),tx=Math.min(b.maxX,Math.max(b.minX,card.x)),ty=Math.min(b.maxY,Math.max(b.minY,card.y));
    while(remaining>0){
      const dt=Math.min(STEP,remaining);remaining-=dt;
      if(card.x!==tx)card.vx+=(-SPRING*(card.x-tx)-DAMPING*card.vx)*dt;else card.vx*=Math.exp(-FRICTION*dt);
      if(card.y!==ty)card.vy+=(-SPRING*(card.y-ty)-DAMPING*card.vy)*dt;else card.vy*=Math.exp(-FRICTION*dt);
      card.x+=card.vx*dt;card.y+=card.vy*dt;
    }
    place(card.x,card.y);
    const settled=Math.abs(card.x-tx)<.05&&Math.abs(card.y-ty)<.05&&Math.abs(card.vx)<2&&Math.abs(card.vy)<2;
    if(settled||now-card.startedAt>SETTLE_MS){settle();return;}
    card.raf=requestAnimationFrame(animate);
  };
  const launch=()=>{cancel();card.last=performance.now();card.startedAt=card.last;shell.style.willChange='transform';card.raf=requestAnimationFrame(animate);};
  const fling=()=>{
    const last=card.samples[card.samples.length-1];
    if(!last||card.samples.length<2||performance.now()-last.t>100){card.vx=card.vy=0;return;}
    const first=card.samples.find(s=>last.t-s.t<=100)||card.samples[0];
    const dt=(last.t-first.t)/1000;
    if(dt<=0){card.vx=card.vy=0;return;}
    const speed=value=>Math.max(-MAX_SPEED,Math.min(MAX_SPEED,value));
    card.vx=speed((last.x-first.x)/dt);card.vy=speed((last.y-first.y)/dt);
  };
  // Only a release with the card at least 24px past an edge docks, and only
  // after the drag moved toward that edge. Momentum can settle or rebound but
  // cannot initiate docking after release.
  const dockSideFor=()=>{
    const view=viewport();
    const left=card.x<=-DOCK_OVERLAP&&card.x<card.startX;
    const right=card.x+card.w>=view.w+DOCK_OVERLAP&&card.x>card.startX;
    if(left&&right)return card.x+card.w/2<view.w/2?'left':'right';
    return left?'left':right?'right':null;
  };
  const cardRadius=()=>parseFloat(getComputedStyle(cardEl).borderTopLeftRadius)||14;
  // The slide's easing, solved exactly so the clip keyframes below follow the
  // card frame-for-frame instead of merely riding along beside it.
  const EASE_X1=.28,EASE_Y1=.85,EASE_X2=.3,EASE_Y2=1;
  const easeY=(()=>{const cx=3*EASE_X1,bx=3*(EASE_X2-EASE_X1)-cx,ax=1-cx-bx,cy=3*EASE_Y1,by=3*(EASE_Y2-EASE_Y1)-cy,ay=1-cy-by;
    const xt=t=>((ax*t+bx)*t+cx)*t,yt=t=>((ay*t+by)*t+cy)*t,dx=t=>(3*ax*t+2*bx)*t+cx;
    return u=>{let lo=0,hi=1,t=u;for(let i=0;i<12;i++){const e=xt(t)-u;if(Math.abs(e)<1e-4)break;if(e>0)hi=t;else lo=t;const d=dx(t);t=d>1e-6?t-e/d:(lo+hi)/2;}return yt(Math.min(1,Math.max(0,t)));};})();
  const smooth=t=>t*t*(3-2*t);
  // One window drives the tuck. The exit side tracks the screen edge, so the
  // card is only ever trimmed where it has actually left the viewport (a
  // window that sweeps ahead of the slide is what painted stray slabs mid-
  // morph). Every other margin stays 64px wide for the whole flight: the card
  // keeps its shadow uncut, so no faint straight edges ever flash across it.
  // The top/bottom pair holds the bleed while flying and closes by the seat
  // amount (pad) only at the park (pv >= 0.85); pad == 0 stays -64. Both
  // directions share the exact same mapping.
  const morphFrames=(side,fullW,pad,destW,r,x0,x1,viewW,dir)=>{
    const frames=[];
    for(let i=0;i<=20;i++){
      const u=i/20,s=easeY(u),x=x0+(x1-x0)*s;
      const pv=dir==='dock'?smooth(Math.max(0,(s-.4)/.6)):1-smooth(Math.min(1,s/.5));
      // Bleed is held while flying and converges only at the park (pv >= 0.85); pad == 0 keeps the shipped constant -64.
      const tb = pad === 0 ? '-64' : (-64 + (64 + pad) * smooth(Math.max(0, (pv - .85) / .15))).toFixed(2);
      const left=side==='left'?Math.min(fullW-destW,Math.max(-64,-x)):-64;
      const right=side==='left'?-64:fullW-Math.min(fullW+64,Math.max(destW,(viewW-TAB_GUTTER)-x));
      frames.push({offset:u,clipPath:`inset(${tb}px ${right.toFixed(2)}px ${tb}px ${left.toFixed(2)}px round ${r}px)`,easing:'linear'});
    }
    return frames;
  };
  const PILL_H = 112; // must match html[data-stats-docked] .stats-card height in styles.css
  let cachedPillW = 0, cachedRadius = 0;
  // Pill width follows --control (40px desktop fine-pointer, 44px coarse).
  const pillWpx = () => cachedPillW || (cachedPillW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control')) || 40);
  const setDocked = (side, animateIt) => {
    stopMorph();
    const first = cardEl.getBoundingClientRect();
    // Seeded promote: capture the live tuck writes before the class/attr swaps
    // so the dock content animation starts where the drag left it.
    const liveOp = parseFloat(getComputedStyle($('#stats')).opacity);
    const liveFilter = getComputedStyle($('#stats')).filter;
    const liveSeed = Number.isFinite(liveOp) && liveOp < 1;
    cancel(); cancelMove();
    shell.style.willChange = 'transform';
    card.vx = card.vy = 0;
    const fromSide = card.docked;
    if (side) { if (card.docked !== side) card.restore = clamp({x: card.x, y: card.y}); card.docked = side; }
    else card.docked = null;
    const dir = side ? 'dock' : 'undock', dockSide = side || fromSide;
    const animate = !!animateIt && !reduced.matches && first.width > 0 && !!dockSide && !(side && fromSide === side);
    // Class first, attribute second: one recalc straight to the full box, so the
    // 40px pill box is never laid out mid-release (was: 3+ forced layouts).
    if (animate) { shell.classList.add('morphing'); if (dockSide === 'right') shell.classList.add('morph-right'); }
    setDockedAttr(card.docked);
    measure();
    // Dock targets need pill metrics, but card.w/h now read full size: swap the
    // plain numbers (no layout) just for the dockPos computation.
    let target;
    if (side) {
      const w = card.w, h = card.h;
      card.w = pillWpx(); card.h = PILL_H; bounds = null;
      target = dockPos(side, first.height);
      card.w = w; card.h = h; bounds = null;
    } else if (card.restore && first.width > 0) {
      // Undock emerges from the repositioned pill: y is derived live from
      // the pill rect (center-on-center via pad, so the slide's vertical
      // component is zero); x keeps restore.x because the pill can never
      // move horizontally (dockDrag is Y-only, x re-pinned per frame).
      const pad = (card.h - first.height) / 2;
      target = clamp({x: card.restore.x, y: first.y - pad});
    } else target = clamp(card.restore || defaultPos());
    if (animate) {
      const fullW = card.w, fullH = card.h;
      // Lock the box for the morph duration so clip+slide can never reflow content.
      cardEl.style.width = fullW + 'px'; cardEl.style.height = fullH + 'px';
      const pillW = side ? pillWpx() : first.width, pillH = side ? PILL_H : first.height;
      const pad = Math.max(0, (fullH - pillH) / 2), r = cachedRadius || (cachedRadius = cardRadius());
      // Endpoints, per direction: the visible band is [y + tb, y + fullH - tb]
      // with tb = -64 + (64 + pad) * pv. Dock starts untrimmed (pv 0 -> y0 is the
      // current top) and parks the trimmed band on the pill; undock mirrors it.
      const x0 = side ? card.x : (dockSide === 'left' ? first.x + pillW - fullW : first.x), y0 = side ? card.y : first.y - pad;
      const x1 = side ? (dockSide === 'left' ? target.x + pillW - fullW : target.x) : target.x;
      const y1 = side ? target.y - pad : target.y;
      // Capped scale-down (measured 2026-10-14): a short remaining span spends
      // most of the full duration in a sub-2px/frame crawl (233ms at a 20px
      // release, 329ms at 10px; full 430-477px flights crawl only 67ms), so the
      // one shared morph duration follows the remaining span, floored at 180ms
      // (180-320 stays inside the :425 <= 340 bound; single end time kept).
      const remaining = Math.abs(x1 - x0);
      const dur = Math.max(180, Math.min(MORPH_MS, Math.round(MORPH_MS * remaining / 576)));
      const frames=morphFrames(dockSide,fullW,pad,pillW,r,x0,x1,viewport().w,dir);
      const anims=[
        shell.animate([{transform:`translate3d(${x0}px,${y0}px,0)`},{transform:`translate3d(${x1}px,${y1}px,0)`}],{duration:dur,easing:EASE_MORPH}),
        cardEl.animate(frames,{duration:dur})
      ];
      // Content melts behind the window on the way in, and materialises only
      // as the card is back out; the tab slot fades in with the tuck and out
      // with the reveal, riding the card's trailing edge the whole way.
      const content=[$('#stats'),handle].filter(Boolean);
      if(dir==='dock')for(const el of content)anims.push(el.animate([{opacity:liveSeed?liveOp:1,filter:liveSeed&&liveFilter!=='none'?liveFilter:'blur(0px)'},{opacity:.5,filter:'blur(5px)',offset:.55},{opacity:0,filter:`blur(${MORPH_BLUR}px)`}],{duration:dur,easing:'ease-in',fill:'forwards'}));
      else for(const el of content)anims.push(el.animate([{opacity:0,filter:`blur(${MORPH_BLUR}px)`},{opacity:.5,filter:'blur(5px)',offset:.45},{opacity:1,filter:'blur(0px)'}],{duration:Math.round(dur*.82),delay:Math.round(dur*.18),easing:'ease-out',fill:'backwards'}));
      if(dock)anims.push(dir==='dock'
        ?dock.animate([{opacity:0,offset:0},{opacity:0,offset:.35},{opacity:1,offset:1}],{duration:dur,easing:'ease-in-out'})
        :dock.animate([{opacity:1,offset:0},{opacity:0,offset:.4}],{duration:Math.round(dur*.8),easing:'ease-out'}));
      card.morph={anims,side,target,done:false};
      Promise.allSettled(anims.map(a=>a.finished)).then(finishMorph);
      return;
    }
    clearTuck();
    place(target.x,target.y);
    if(!side)card.restore=null;
    measure();setDockExpanded(!card.docked);save();
  };
  const applyPointer=()=>{
    card.moveRaf=0;
    const point=card.pending;card.pending=null;
    if(!point||!card.drag||point.id!==card.pointer)return;
    if (card.dockDrag) {
      // Docked reposition: Y only, x re-derived every frame so the pill can never
      // leave the edge. Direct transform writes only — never WAAPI/clip/filter.
      const b = limits();
      const y = Math.min(b.maxY, Math.max(b.minY, point.y - card.offY));
      if (Math.abs(point.y - card.downY) > 4) card.dockMoved = true;
      place(dockPos(card.docked).x, y);
      return;
    }
    const b=limits(),view=viewport();
    let x=point.x-card.offX,y=point.y-card.offY;
    if(x<b.minX)x=b.minX-rubber(b.minX-x,view.w);else if(x>b.maxX)x=b.maxX+rubber(x-b.maxX,view.w);
    if(y<b.minY)y=b.minY-rubber(b.minY-y,view.h);else if(y>b.maxY)y=b.maxY+rubber(y-b.maxY,view.h);
    place(x,y);
    // Live tuck: the clip window is a pure function of x (same formula as
    // morphFrames), so it can never lead the slide. Reduced motion: inert.
    if (!reduced.matches && !card.docked) {
      const b2 = limits(), view2 = viewport();
      const overlap = Math.max(b2.minX - x, x - b2.maxX);
      if (overlap > 0) {
        const L = x < b2.minX ? Math.min(card.w - pillWpx(), Math.max(-64, -x)) : -64;
        const R = x > b2.maxX ? card.w - Math.min(card.w + 64, Math.max(pillWpx(), (view2.w - TAB_GUTTER) - x)) : -64;
        cardEl.style.clipPath = `inset(-64px ${R.toFixed(2)}px -64px ${L.toFixed(2)}px round ${cachedRadius || (cachedRadius = cardRadius())}px)`;
        const q = Math.min(1, Math.max(0, (overlap - DOCK_OVERLAP) / (Math.min(160, card.w * 0.25) - DOCK_OVERLAP)));
        const sm = q * q * (3 - 2 * q);
        for (const el of [$('#stats'), handle]) if (el) { el.style.opacity = String(1 - sm); el.style.filter = sm > 0 ? `blur(${(sm * MORPH_BLUR).toFixed(2)}px)` : ''; }
        shell.classList.add('tucking');
        cardEl.style.willChange = 'clip-path';
      } else clearTuck();
    } else clearTuck();
  };
  const onDown=e=>{
    if(!wide.matches||card.docked||e.button!==0||!e.isPrimary)return;
    stopMorph();
    e.preventDefault();cancel();cancelMove();refreshBounds();
    card.drag=true;card.pointer=e.pointerId;card.offX=e.clientX-card.x;card.offY=e.clientY-card.y;card.startX=card.x;
    card.samples=[{t:performance.now(),x:e.clientX,y:e.clientY}];
    shell.classList.add('dragging');
    shell.style.willChange='transform';
    handle.setPointerCapture(e.pointerId);
    handle.focus({preventScroll:true});
  };
  const onDockDown = e => {
    if (!wide.matches || !card.docked || card.morph || e.button !== 0 || !e.isPrimary) return;
    // No preventDefault: canceling pointerdown would kill click synthesis and
    // break tap-to-undock. The dockMoved flag disambiguates instead.
    stopMorph();
    cancelMove(); refreshBounds();
    card.drag = true; card.pointer = e.pointerId;
    card.offY = e.clientY - card.y; card.downY = e.clientY;
    card.dockDrag = true; card.dockMoved = false;
    shell.classList.add('dragging', 'dock-dragging');
    if (dock) { try { dock.setPointerCapture(e.pointerId); } catch { } dock.focus({preventScroll: true}); }
  };
  const onMove=e=>{
    if(!card.drag||e.pointerId!==card.pointer)return;
    e.preventDefault();
    const now=performance.now();card.samples.push({t:now,x:e.clientX,y:e.clientY});
    while(card.samples.length>1&&card.samples[1].t<now-120)card.samples.shift();
    card.pending={id:e.pointerId,x:e.clientX,y:e.clientY};
    if(!card.moveRaf)card.moveRaf=requestAnimationFrame(applyPointer);
  };
  const onUp=e=>{
    if(!card.drag||e.pointerId!==card.pointer)return;
    if(card.pending)applyPointer();
    cancelMove();
    if (card.dockDrag) {
      card.drag = false; card.pointer = null; card.dockDrag = false;
      shell.classList.remove('dragging', 'dock-dragging');
      if (dock && dock.hasPointerCapture?.(e.pointerId)) dock.releasePointerCapture(e.pointerId);
      save();
      return;
    }
    card.drag=false;card.pointer=null;
    shell.classList.remove('dragging');
    if(handle.hasPointerCapture?.(e.pointerId))handle.releasePointerCapture(e.pointerId);
    if(e.type==='pointercancel'){clearTuck();settle();return;}
    fling();
    const side=dockSideFor();
    if(side){setDocked(side,!reduced.matches);return;}
    // The spring rebound re-places the card only, so a leftover drag clip
    // would stay frozen for the whole settle (and the trim would flash back
    // into view as the card returns). At release any trim is already
    // off-screen, so dropping it now is invisible.
    clearTuck();
    if(reduced.matches)settle();else launch();
  };
  const onLostCapture = e => {
    if (!card.drag || e.pointerId !== card.pointer) return;
    cancelMove();
    const wasDock = card.dockDrag;
    card.drag = false; card.pointer = null; card.dockDrag = false; card.dockMoved = false;
    shell.classList.remove('dragging', 'dock-dragging');
    cancel();
    if (wasDock) {
      if (dock && dock.hasPointerCapture?.(e.pointerId)) dock.releasePointerCapture(e.pointerId);
      save();
      return;
    }
    if (handle.hasPointerCapture?.(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    clearTuck();
    settle();
  };
  const syncBounds=()=>{
    if(card.morph)return;
    measure();
    if(card.docked){const pos=dockPos(card.docked);if(pos.x!==card.x||pos.y!==card.y){cancel();place(pos.x,pos.y);save();}return;}
    const pos=clamp({x:card.x,y:card.y});
    if(pos.x!==card.x||pos.y!==card.y){cancel();card.vx=card.vy=0;place(pos.x,pos.y);save();}
  };
  handle.addEventListener('pointerdown',onDown);
  handle.addEventListener('pointermove',onMove);
  handle.addEventListener('pointerup',onUp);
  handle.addEventListener('pointercancel',onUp);
  handle.addEventListener('lostpointercapture',onLostCapture);
  if (dock) {
    dock.addEventListener('pointerdown', onDockDown);
    dock.addEventListener('pointermove', onMove);
    dock.addEventListener('pointerup', onUp);
    dock.addEventListener('pointercancel', onUp);
    dock.addEventListener('lostpointercapture', onLostCapture);
  }
  handle.addEventListener('keydown',e=>{
    if(!wide.matches)return;
    if(e.key==='Home'){e.preventDefault();if(card.docked)setDocked(null,false);else clearTuck();cancel();const p=defaultPos();place(p.x,p.y);card.vx=card.vy=0;save();return;}
    if(e.key==='End'){e.preventDefault();if(card.docked)return;const view=viewport();setDocked(card.x+card.w/2<view.w/2?'left':'right',!reduced.matches);if(dock)dock.focus({preventScroll:true});return;}
    if(card.docked)return;
    const step=e.shiftKey?96:32;
    const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;
    const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;
    if(!dx&&!dy)return;
    e.preventDefault();cancel();
    const pos=clamp({x:card.x+dx,y:card.y+dy});
    place(pos.x,pos.y);card.vx=card.vy=0;save();
  });
  if (dock) dock.addEventListener('click', () => {
    if (!card.docked) return;
    if (card.dockMoved) { card.dockMoved = false; return; }
    setDocked(null, !reduced.matches);
    handle.focus({preventScroll: true});
  });
  if(dock)dock.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(card.docked)setDocked(null,!reduced.matches);handle.focus({preventScroll:true});return;}
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && card.docked) {
      e.preventDefault();
      const step = (e.shiftKey ? 96 : 32) * (e.key === 'ArrowUp' ? -1 : 1);
      const b = limits();
      const y = Math.min(b.maxY, Math.max(b.minY, card.y + step));
      place(dockPos(card.docked).x, y); card.vx = card.vy = 0; save();
      return;
    }
    if(e.key!=='Home')return;
    e.preventDefault();
    if(card.docked)setDocked(null,false);
    const p=defaultPos();place(p.x,p.y);card.vx=card.vy=0;save();
  });
  const activate=()=>{
    refreshBounds();
    measure();
    refreshBounds();
    let stored=null;
    try{const value=JSON.parse(localStorage.getItem(KEY));if(value&&Number.isFinite(value.x)&&Number.isFinite(value.y))stored=value;}catch{}
    if(stored){card.x=stored.x;card.y=stored.y;}
    if(stored&&(stored.docked==='left'||stored.docked==='right')){
      card.docked=stored.docked;
      card.restore=stored.restore&&Number.isFinite(stored.restore.x)&&Number.isFinite(stored.restore.y)?{x:stored.restore.x,y:stored.restore.y}:null;
      setDockedAttr(card.docked);
      measure();
      const pos=dockPos(card.docked);place(pos.x,pos.y);card.vx=card.vy=0;
    }else{
      card.docked=null;card.restore=null;
      setDockedAttr(null);
      const pos=clamp(stored||defaultPos());place(pos.x,pos.y);card.vx=card.vy=0;
    }
    setDockExpanded(!card.docked);
    document.documentElement.dataset.statsReady='1';
  };
  const deactivate=()=>{
    stopMorph();cancelMove();cancel();clearTuck();
    if(card.drag){
      const pointer=card.pointer;
      card.drag=false;card.pointer=null;card.dockDrag = false; card.dockMoved = false;shell.classList.remove('dragging', 'dock-dragging');
      if (pointer != null) {
        if (handle.hasPointerCapture?.(pointer)) handle.releasePointerCapture(pointer);
        if (dock && dock.hasPointerCapture?.(pointer)) dock.releasePointerCapture(pointer);
      }
      card.vx=card.vy=0;save();
    }
    delete document.documentElement.dataset.statsReady;
    setDockedAttr(null);
  };
  wide.addEventListener('change',()=>{if(wide.matches)activate();else deactivate();});
  window.addEventListener('resize',()=>{
    bounds=null;
    if(!wide.matches){deactivate();return;}
    if(card.drag)return;
    syncBounds();
  });
  if('ResizeObserver'in window){
    // Shell observation catches content-size changes; the document element
    // catches layout-viewport changes such as a classic scrollbar appearing,
    // which fires no resize event. Both snap in bounds directly, no spring.
    const onBox=()=>{if(!wide.matches||card.drag||card.morph)return;measure();syncBounds();};
    new ResizeObserver(onBox).observe(shell);
    new ResizeObserver(onBox).observe(document.documentElement);
  }
  // One-shot post-load snap: covers engines that report the scrollbar late.
  window.addEventListener('load',()=>{
    if(!wide.matches||card.drag||card.morph||card.raf)return;
    refreshBounds();
    const pos = card.docked ? dockPos(card.docked) : clamp({x: card.x, y: card.y});
    if(pos.x!==card.x||pos.y!==card.y){place(pos.x,pos.y);save();}
  },{once:true});
  const tray=$('#compare-tray');
  if(tray&&'MutationObserver'in window)new MutationObserver(()=>{
    if(!wide.matches||card.drag||card.raf||card.morph)return;
    measure();
    if(card.docked){const pos=dockPos(card.docked);if(pos.x!==card.x||pos.y!==card.y){place(pos.x,pos.y);save();}return;}
    const pos=clamp({x:card.x,y:card.y});
    if(pos.x!==card.x||pos.y!==card.y){card.vx=card.vy=0;launch();}
  }).observe(tray,{attributes:true,attributeFilter:['hidden']});
  // Stop all motion when the page is hidden; settle in place without docking.
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)return;
    cancelMove();
    if (card.drag) clearTuck(); // clear the tuck only; the drag itself stays live and re-applies on the next move.
    if (card.raf || card.morph) { stopMorph(); cancel(); clearTuck(); const c = card.docked ? dockPos(card.docked) : clamp({x: card.x, y: card.y}); place(c.x, c.y); card.vx = card.vy = 0; }
  });
  if(wide.matches)activate();
}

// Reserve the actual overlay heights, including an expanded mobile summary.
function bindOverlayClearance(){
  let clearance=0,focusFrame=0;
  const revealFooterFocus=()=>{
    cancelAnimationFrame(focusFrame);
    // Run after the browser's native focus scroll, which follows focusin.
    focusFrame=requestAnimationFrame(()=>{
      focusFrame=0;const target=document.activeElement;
      if(!target?.closest('.site-footer'))return;
      const bounds=target.getBoundingClientRect(),limit=innerHeight-clearance-16;
      if(bounds.bottom>limit)window.scrollBy({top:bounds.bottom-limit,behavior:'instant'});
      else if(bounds.top<16)window.scrollBy({top:bounds.top-16,behavior:'instant'});
    });
  };
  const update=()=>{
    const summary=$('#mobile-summary').getBoundingClientRect().height,tray=$('#compare-tray').getBoundingClientRect().height;
    clearance=summary+(tray?tray+20:0);
    document.documentElement.style.setProperty('--summary-height',summary+'px');
    document.documentElement.style.setProperty('--overlay-clearance',clearance+'px');
    if(document.activeElement?.closest('.site-footer'))revealFooterFocus();
  };
  const observer=new ResizeObserver(update);observer.observe($('#mobile-summary'));observer.observe($('#compare-tray'));update();
  document.addEventListener('focusin',e=>{
    if(!e.target.closest('.site-footer'))return;
    revealFooterFocus();
  });
}
