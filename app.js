import {SOURCE_REPO,defaults,money,precise,tokens,escapeHTML as esc,normalize,validatePayload,validateRefresh,validateMeta,scoreOf,variantOf,sourceOf,estimatedOf,selfReportedOf,confidenceOf,matchOf,noteOf,conditionsFor,rowFlags,workloadBasis,costOf,allowanceOf,selectRows,rangeError,rangeIssues,stateFromURL,queryFor,csvFor,benchmarkLabel,benchmarkInfo,normalizeBenchmark,stableColor,planKey,isFutureActive,providerList,usdLabel,BOARD_BENCHMARKS,expandConfigurations,inFeeBand,feeBandLabel} from './model.js';
import {loadStore,saveStore,addView,removeView,toggleWatch,exportStore,parseImport,emptyStore,setBudgets,BUDGET_DEFAULTS} from './views.js';
import {loadProviders,saveProviders,exportProviders,importProviders,providerPoints} from './providers.js';
import {layoutLabels,directionalPoint,pickNearest,slotOffsets,stepLabelPhysics,axisFor,logTicks,viewStep,zoomWindow,panWindow} from './chart.js';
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
  try{pts=providerPoints(loadProviders(),meta);}catch{return [];}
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
let rankingView=(()=>{const cols={score:true,fee:true,cost:true,tokens:true};try{const raw=JSON.parse(localStorage.getItem('ts-ranking-view')||'{}');for(const key of Object.keys(cols))if(typeof raw?.columns?.[key]==='boolean')cols[key]=raw.columns[key];return{columns:cols,density:raw?.density==='comfortable'?'comfortable':'compact'};}catch{return{columns:cols,density:'compact'};}})();
function saveRankingView(){try{localStorage.setItem('ts-ranking-view',JSON.stringify(rankingView));}catch{}}
function applyRankingView(){
  const table=$('.ranking-table');
  for(const key of ['score','fee','cost','tokens'])table.toggleAttribute('data-hide-'+key,!rankingView.columns[key]);
  table.dataset.density=rankingView.density;
  for(const input of $$('[data-column]'))input.checked=!!rankingView.columns[input.dataset.column];
  for(const input of $$('input[name="rank-density"]'))input.checked=rankingView.density===input.value;
}
async function copyRow(id){
  const p=rowFor(id);if(!p)return;
  const text=[p.display,p.plan,`$${p.price_usd}/mo`,p.unmetered?'Unmetered':`${precise(costOf(p,state))}/1M`,tokens(allowanceOf(p,state))].join(' | ');
  try{await navigator.clipboard.writeText(text);}
  catch{const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');document.body.append(ta);ta.select();try{document.execCommand('copy');}finally{ta.remove();}}
  toast('Row copied.');
}
let resultsTimer;
let plot=null;
// Chart view window: {x0,x1} in log10 cost, {y0,y1} in score. Equals the data
// domain at fit; kept across re-renders while the domain is unchanged.
let chartCtx=null,chartDom=null,chartView=null,panGesture=null,panEndedAt=0,wheelZoom=null,wheelFrame=0;
// Point selection is transient and never enters the share URL.
const ix={hovered:null,selected:null,focused:null,restoring:false,raf:0,pointer:null,geometry:null};
const pageSize=12;
const gradeNames={great:'Great value',okay:'Okay value',poor:'Poor value',unmetered:'Unmetered offer'};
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
const scoreLabel=kind=>kind==='coding'?'Coding score':kind==='agentic'?'Agentic score':kind==='arena'?'Arena score':'Intelligence';
const scoreNoun=kind=>kind==='coding'?'coding':kind==='agentic'?'agentic':kind==='arena'?'arena':'intelligence';
const estimated=p=>estimatedOf(p,state);
// All-configurations rows mint "<base>::<configuration_id>" ids that never
// enter `all`; actions resolve them to the base offer and saved state
// (watchlist, comparison, grades) canonicalizes to the base id so every
// lookup, filter and persisted record stays valid.
function canonicalId(id){
  if(all.some(x=>x.id===id))return id;
  const cut=String(id).lastIndexOf('::');
  if(cut>0&&all.some(x=>x.id===String(id).slice(0,cut)))return String(id).slice(0,cut);
  return id;
}
function rowFor(id){return selection.rows.find(x=>x.id===id)||all.find(x=>x.id===id)||selection.rows.find(x=>x.id===canonicalId(id))||all.find(x=>x.id===canonicalId(id))||null;}
function gradeOf(id){const direct=selection.grades.get(id);if(direct)return direct;return selection.grades.get(canonicalId(id))||'okay';}
const grade=p=>gradeOf(p.id);
// Confidence column: boards display score-mapping confidence while the
// confidence filter applies allowance confidence; † marks a value where the
// two disagree (documented in the glossary).
function confidenceCell(p){const value=confidenceOf(p,state);return{value,differs:!!value&&value!==p.confidence};}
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
function syncForm(){for(const el of $('#filter-form').elements){if(!(el.name in state))continue;if(el.type==='checkbox')el.checked=state[el.name];else el.value=state[el.name];}$('#chart-colors').value=state.chartColors;$('#chart-labels').value=state.labels;$('#sort').value=state.sort;$('#show-api').checked=state.api;$('#usage-output').textContent=state.usage+'%';$$('[data-bars]').forEach(b=>{const active=b.dataset.bars===state.bars;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});$$('[data-fee-band]').forEach(b=>{const active=b.dataset.feeBand===state.feeBand;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  syncProviderPicker();}
function updateURL(){const q=queryFor(state);history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);}
function apply(patch={},resetPage=true){const prevKey=barsSignature();state={...state,...patch};if(resetPage)page=1;if(barsSignature()!==prevKey)barsLimit=5;syncForm();updateURL();render();}
function barsSignature(){return JSON.stringify([state.q,state.benchmark,state.scoreMin,state.scoreMax,state.priceMin,state.priceMax,state.provider,state.usage,state.confidence,state.unscored,state.special,state.unique,state.frontier,state.intro,state.scenario,state.bars,state.feeBand]);}
function describeWith(el,id,active){
  const ids=new Set((el.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
  if(active)ids.add(id);else ids.delete(id);
  if(ids.size)el.setAttribute('aria-describedby',[...ids].join(' '));else el.removeAttribute('aria-describedby');
}
function announceResults(delay=0){
  clearTimeout(resultsTimer);
  if(rangeError(state))return;
  resultsTimer=setTimeout(()=>{
    if(rangeError(state))return;
    const count=selection.rows.length,sort=$('#sort').selectedOptions[0].textContent;
    const summary=count?`${count} matching ${count===1?'option':'options'}. Showing ${(page-1)*pageSize+1} to ${Math.min(page*pageSize,count)}. Sorted by ${sort}.`:'No matching options.';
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
  if(watchNote){watchNote.hidden=!watchingView||staleWatch===0;watchNote.textContent=staleWatch===1?'1 watched offer is no longer in the pricing snapshot.':staleWatch>1?`${staleWatch} watched offers are no longer in the pricing snapshot.`:'';}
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
  if(issues.length)clearTimeout(resultsTimer);
  const hasRange=state.scoreMin!==''||state.scoreMax!=='';
  $('#unscored').disabled=hasRange||state.frontier;
  const hint=$('#unscored-hint');
  hint.hidden=!$('#unscored').disabled;
  hint.textContent=hint.hidden?'':`Unscored models are excluded by the ${hasRange?'score range':''}${hasRange&&state.frontier?' and ':''}${state.frontier?'frontier filter':''}.`;
  describeWith($('#unscored'),'unscored-hint',!hint.hidden);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  $('#benchmark-hint').textContent=(binfo.date?`${binfo.label} · ${binfo.date}. `:`${binfo.label}. `)+'* AA estimate · ≈ inferred alias · † vendor self-report. Tap a model for tested effort and source.';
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
  const _scoreLabel=_kind==='coding'?'HIGHEST CODING SCORE':_kind==='intelligence'?'HIGHEST INTELLIGENCE':_kind==='arena'?'HIGHEST ARENA SCORE':'HIGHEST AGENTIC SCORE';
  $('#stats').innerHTML=stat('MATCHING OPTIONS',rows.length,'','grid')+stat('LOWEST TOKEN COST',cheapest?precise(costOf(cheapest,state)):'—','/ 1M','bolt')+stat(_scoreLabel,strongest?scoreText(strongest):'—','','signal')+stat('LOWEST MONTHLY FEE',budget?money(budget.price_usd):'—','/ mo','arrow');
}
function renderMobileSummary(){
  const rows=selection.rows, cheapest=[...rows].filter(p=>!p.unmetered).sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  $('#mobile-summary-line').innerHTML=`<b>${rows.length}</b> ${rows.length===1?'option':'options'} <span>· from ${cheapest?precise(costOf(cheapest,state)):'—'} / 1M</span>`;
  $('#mobile-summary-details').innerHTML=$('#stats').innerHTML;
}
function getApiRows(){if(watchingView)return[];return all.filter(p=>p.billing==='metered'&&scoreOf(p,state)!=null&&(state.scoreMin===''||scoreOf(p,state)>=Number(state.scoreMin))&&(state.scoreMax===''||scoreOf(p,state)<=Number(state.scoreMax)));}
function renderScatter(){
  performance.mark('ts-chart-start');
  cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;ix.geometry=null;
  plot=null;
  const scatter=$('#scatter');
  const focusedId=scatter.contains(document.activeElement)?document.activeElement.dataset.point:null;
  const panelFocus=$('#chart-selection').contains(document.activeElement)?document.activeElement.id:null;
  $('#landscape').classList.toggle('chart-expanded',state.expanded);
  const expandLabel=state.expanded?'Compact chart':'Expand chart';
  $('#expand-chart').setAttribute('aria-label',expandLabel);
  $('#expand-chart').title=expandLabel;
  $('#expand-chart use').setAttribute('href',state.expanded?'#i-compact':'#i-expand');
  $('#expand-chart').setAttribute('aria-pressed',String(state.expanded));
  $('#chart-focus-status').textContent='';
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const scoreName=scoreLabel(binfo.kind);
  $('#chart-title').textContent=scoreName+' vs. cost';
  const scoreUpper=scoreName.toUpperCase();
  $('#score-column').textContent=scoreUpper;
  $('.ranking-table').dataset.scoreLabel=scoreUpper;
  const scoreTerm=$('#score-column-term');
  if(scoreTerm)scoreTerm.setAttribute('aria-label',`What is the ${scoreNoun(binfo.kind)} score?`);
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
    if(summary)summary.textContent=_unmatched?`${_unmatched} point${_unmatched===1?'':'s'} without a matching score — no score is inferred. Show list.`:'';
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
    sparse.textContent=show?`${binfo.count} of ${data.points.length} options scored on ${binfo.label}.`:'';
  }
  const keyEl=$('#color-key'), itemsEl=$('#color-key-items');
  keyEl.hidden=state.chartColors!=='company';
  if(state.chartColors==='company'){
    const companies=[...new Map(points.map(p=>[p.company,p])).values()];
    const plans=[...new Map(points.map(p=>[planKey(p),p])).values()];
    itemsEl.innerHTML='<b>Company · left half</b>'+companies.map(p=>`<button class="key-item" data-key-company="${esc(p.company)}" aria-pressed="false"><i style="background:${esc(companyColor(p))}"></i>${esc(p.company)}</button>`).join('')
      +'<b>Subscription · right half</b>'+plans.map(p=>`<button class="key-item" data-key-plan="${esc(planKey(p))}" aria-pressed="false"><i style="background:${esc(planColor(p))}"></i>${esc(shortPlan(p))}</button>`).join('');
  } else itemsEl.innerHTML='';
  if(!points.length){if(fx){fx.stop();fx=null;}scatter.innerHTML='<div class="chart-empty">No benchmarked options to plot.<small>Widen the range or choose another benchmark.</small></div>';ix.selected=null;ix.focused=null;renderChartSelection();syncZoomUI();if(focusedId||panelFocus)$('#chart-labels').focus({preventScroll:true});return;}
  const m=scatterMetrics();
  scatter.style.aspectRatio=`${m.W+10} / ${m.H}`;
  scatter.style.setProperty('--plot-height',m.H+'px');
  // Chart margins, for overlay chrome that must seat inside the plot rect.
  scatter.style.setProperty('--plot-inset-r',m.R+'px');
  scatter.style.setProperty('--plot-inset-b',m.B+'px');
  // The plot payload is cached so zoom/pan re-renders reuse it untouched.
  chartCtx={points,scored,binfo,scoreName};
  syncChartDomain(chartDomain(points));
  drawChartPlot();
  performance.mark('ts-chart-end');performance.measure('ts-chart-render','ts-chart-start','ts-chart-end');
}
function scatterMetrics(){
  const scatter=$('#scatter');
  const W=Math.max(240,scatter.clientWidth-10),H=Math.round(Math.max(310,Math.min(state.expanded?500:410,W*.6))),L=W<400?38:48,R=18,T=32,B=46,iw=W-L-R,ih=H-T-B;
  return{W,H,L,R,T,B,iw,ih};
}
function chartDomain(points){
  const costs=points.map(p=>costOf(p,state)),scores=points.map(p=>scoreOf(p,state));
  let x0=Math.floor(Math.log10(Math.min(...costs))),x1=Math.ceil(Math.log10(Math.max(...costs)));if(x0===x1)x1++;
  const _ax=axisFor(scores);
  return{x0,x1,y0:_ax.ymin,y1:_ax.ymax,step:_ax.step};
}
// The zoom/pan window survives a re-render that keeps the data domain (resize,
// expand); a changed domain — new filter, board or data — refits the view.
function syncChartDomain(dom){
  const same=chartDom&&chartDom.x0===dom.x0&&chartDom.x1===dom.x1&&chartDom.y0===dom.y0&&chartDom.y1===dom.y1;
  chartDom=dom;
  if(!same||!chartView)chartView={x0:dom.x0,x1:dom.x1,y0:dom.y0,y1:dom.y1};
}
function isChartFit(){
  return !!chartView&&!!chartDom&&Math.abs(chartView.x0-chartDom.x0)<1e-9&&Math.abs(chartView.x1-chartDom.x1)<1e-9&&Math.abs(chartView.y0-chartDom.y0)<1e-9&&Math.abs(chartView.y1-chartDom.y1)<1e-9;
}
function minChartSpan(dom){
  return{x:Math.min(dom.x1-dom.x0,Math.max(0.15,(dom.x1-dom.x0)/64)),y:Math.min(dom.y1-dom.y0,Math.max(5,(dom.y1-dom.y0)/64))};
}
function isChartMaxZoom(){
  if(!chartView||!chartDom)return true;
  const min=minChartSpan(chartDom);
  return chartView.x1-chartView.x0<=min.x*1.000001&&chartView.y1-chartView.y0<=min.y*1.000001;
}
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
function drawChartPlot(){
  const scatter=$('#scatter'),{points,scored,binfo,scoreName}=chartCtx;
  const focusedId=scatter.contains(document.activeElement)&&document.activeElement.dataset?.point?document.activeElement.dataset.point:null;
  const panelFocus=$('#chart-selection').contains(document.activeElement)?document.activeElement.id:null;
  const previousSelection=ix.selected;
  ix.geometry=null;plot=null;
  const m=scatterMetrics();
  const {W,H,L,R,T,B,iw,ih}=m;
  const {x0,x1,y0,y1}=chartView,fit=isChartFit();
  const x=n=>L+(Math.log10(n)-x0)/(x1-x0)*iw,y=n=>T+ih-(n-y0)/(y1-y0)*ih;
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Interactive scatter plot: ${esc(binfo.label)} vs. cost" aria-describedby="chart-instructions"><defs><clipPath id="plot-clip"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs><rect x="${L}" y="${T}" width="${iw}" height="${ih}" class="chart-glow"/>`;
  // Fit views keep the historical decade-only grid; a zoomed window falls
  // back to 1-2-5 (and denser) ticks so it never loses its price references.
  for(const t of logTicks(x0,x1,{decadesOnly:fit})){const xx=x(t.value);svg+=`<line class="grid-line" x1="${xx}" y1="${T}" x2="${xx}" y2="${H-B}"/>`;if(t.label)svg+=`<text x="${xx}" y="${H-B+18}" text-anchor="middle">${tickLabel(t.value)}</text>`;}
  const yStep=fit?chartDom.step:viewStep(y1-y0);
  for(let i=Math.ceil((y0-1e-9)/yStep)*yStep;i<=y1+1e-9;i+=yStep){const yy=y(i);svg+=`<line class="grid-line" x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}"/><text x="${L-10}" y="${yy+3}" text-anchor="end">${Math.round(i)}</text>`;}
  svg+=`<text class="axis-label" x="${L}" y="14">${scoreName.toUpperCase()} ↑</text><text class="axis-label" x="${W/2}" y="${H-7}" text-anchor="middle">USD / 1M TOKENS · LOG SCALE →</text><text x="${W-R}" y="14" text-anchor="end" class="chart-count">${scored.length} scored · ${selection.rows.length-scored.length} unscored</text>`;
  // Off-scale promotion fence: an unmetered ≈$0 row cannot sit on a log cost
  // axis, so it is fenced off at the plot's low-cost edge with its end date.
  const promos=selection.rows.filter(p=>p.unmetered);
  if(promos.length){
    const promoNames=promos.map(p=>p.display).join(', ');
    const until=promos[0].promo_until?` · promo until ${promos[0].promo_until}`:'';
    svg+=`<g class="promo-fence" aria-hidden="true"><line x1="${L}" y1="${T}" x2="${L}" y2="${H-B}"/><text x="${L+6}" y="${T+13}">≈$0${until}</text><title>${esc(promoNames)}${esc(until)} — off the log cost scale; see the ranking.</title></g>`;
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
    const label=`${p.display}, ${p.plan}, ${scoreName.toLowerCase()} ${scoreText(p)} (${binfo.short}), ${precise(costOf(p,state))} per million tokens${group.length>1?`, ${group.length} overlapping options; open to choose`:''}`;
    const gid='split-'+idx++;
    if(state.chartColors==='company')svg+=`<defs><linearGradient id="${gid}" x1="0" x2="1" y1="0" y2="0"><stop offset="50%" stop-color="${esc(companyColor(p))}"/><stop offset="50%" stop-color="${esc(planColor(p))}"/></linearGradient></defs>`;
    const fill=state.chartColors==='company'?`url(#${gid})`:col;
    const stroke=api?'var(--api-stroke)':state.chartColors==='company'?'var(--key-stroke)':col;
    svg+=`<g class="plot-mark"><circle class="point" cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" tabindex="${idx===1?'0':'-1'}" role="button" aria-label="${esc(label)}" aria-pressed="false" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End Space Enter Escape" data-point="${esc(p.id)}" data-plan="${esc(planKey(p))}" data-company="${esc(p.company)}" data-overlap="${group.length}" data-members="${esc(JSON.stringify(group.map(q=>({plan:planKey(q),company:q.company}))))}"></circle>`;
    if(group.length>1)svg+=`<text x="${xx}" y="${yy+2.5}" class="overlap-count" text-anchor="middle" aria-hidden="true">${group.length}</text>`;
    svg+='</g>';
    chartPoints.push({id:p.id,x:xx,y:yy,p,group,label,frontier:frontier.some(q=>group.some(g=>g.id===q.id))});
  }
  svg+='</g></svg>';
  scatter.innerHTML=svg+'<div class="label-layer" id="plot-labels" aria-hidden="true"></div><button class="icon-button" id="label-lock" type="button" aria-pressed="false" title="Lock labels in place" aria-label="Lock labels in place"><svg class="icon" aria-hidden="true"><use href="#i-unlock"/></svg></button>';
  plot={W,H,bounds:{x:L,y:T,w:iw,h:ih},dom:chartDom,points:chartPoints,byId:new Map(chartPoints.map(p=>[p.id,p]))};
  for(const p of plot.points){p.el=scatter.querySelector(`[data-point="${CSS.escape(p.id)}"]`);p.mark=p.el.parentElement;}
  restoreChartHighlight();
  syncZoomUI();
  renderChartLabels();
  ix.selected=plot.points.find(p=>p.group.some(row=>row.id===previousSelection))?.id||null;
  ix.focused=plot.byId.has(ix.focused)?ix.focused:plot.points[0].id;
  for(const p of plot.points)p.el.tabIndex=p.id===ix.focused?0:-1;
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
  btn.title=labelsLocked?'Unlock labels':'Lock labels in place';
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
  const lines=[];
  for(const b of placed){
    const name=b.p.display,label=name.length>24?name.slice(0,23)+'…':name;
    const p0=to(b.x,b.y);
    const chip=document.createElement('div');
    chip.className='model-chip frontier-label';chip.textContent=label;chip.title=name;
    chip.style.transform=`translate(${p0.x.toFixed(1)}px,${p0.y.toFixed(1)}px)`;
    chip.style.maxWidth='118px';
    layer.append(chip);
    const cr=chip.getBoundingClientRect(),cl={x:cr.left-base.left,y:cr.top-base.top,w:cr.width,h:cr.height};
    const pt=src.get(b.id),pp=to(pt.x,pt.y);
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
  if(!point){panel.innerHTML='<p class="chart-selection-empty">Select a point to inspect.</p>';return;}
  point.el.classList.add('point-selected');point.el.setAttribute('aria-pressed','true');
  const group=pointGroup(point),row=point.p;
  const measure=scoreLabel(benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).kind);
  const title=group.length>1?`${group.length} options near this point`:row.display;
  const subtitle=group.length>1?'Choose an option to see its score, cost, and conditions.':`${shortPlan(row)} · ${row.vendor}`;
  const metrics=group.length>1?'':`<p class="chart-selection-metrics"><span>${measure}: <strong>${scoreText(row)}${matchOf(row,state)==='alias'?' ≈':''}</strong></span><span>Cost: <strong>${precise(costOf(row,state))} / 1M tokens</strong></span></p>`;
  panel.innerHTML=`<div class="chart-selection-content"><h3 title="${esc(title)}">${esc(title)}</h3><p>${esc(subtitle)}</p>${metrics}</div><div class="chart-selection-actions"><button class="button small" id="chart-selection-detail">${group.length>1?'Choose option':'View details'}</button><button class="text-button" id="clear-chart-focus">Clear selection</button></div>`;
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
  if(announce)$('#chart-focus-status').textContent=id?`${plot.byId.get(id).p.display} selected. Details below chart.`:'Chart selection cleared.';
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
  const pk=item?.dataset.keyPlan,co=item?.dataset.keyCompany;
  $$('#scatter .point').forEach(c=>{const matches=!item||JSON.parse(c.dataset.members).some(m=>(!pk||m.plan===pk)&&(!co||m.company===co));c.classList.toggle('point-dimmed',!matches);c.classList.toggle('point-highlighted',!!item&&matches);});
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
  const emptyMessage=bandOn&&selection.rows.some(finite)?`No matching subscriptions in ${feeBandLabel(state.feeBand)}.`:(selection.rows.some(p=>p.unmetered)?'Unmetered offers have no finite token allowance.':'No matching subscriptions.');
  $('#bars').innerHTML=rows.length?rows.map(p=>`<button class="bar-row" data-detail="${esc(p.id)}" title="${esc(p.display+' · '+p.plan)}"><div class="bar-meta"><span class="bar-name">${esc(p.display)} <small>· ${esc(shortPlan(p))}</small></span><span class="bar-value">${tokens(metric(p))}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(.3,metric(p)/max*100)}%"></div></div></button>`).join(''):`<div class="chart-empty">${emptyMessage}</div>`;
  $('#bar-note').textContent=state.bars==='allowance'?`Monthly tokens · source-defined pools · at ${state.usage}% usage`:`All token types per $1 · at ${state.usage}% usage`;
  if(bandOn)$('#bar-note').textContent+=` · monthly fee ${feeBandLabel(state.feeBand)} only`;
  if(selection.rows.some(p=>p.unmetered))$('#bar-note').textContent+=' · Unmetered promotions omitted: no finite allowance.';
  const more=$('#bars-more'), less=$('#bars-less'), collapse=$('#bars-collapse');
  const remaining=total-rows.length;
  more.hidden=!(remaining>0);
  more.textContent=remaining>0?(remaining>=5?`Show 5 more (${rows.length}/${total})`:`Show remaining ${remaining} (${rows.length}/${total})`):'';
  const expanded=rows.length>5;
  less.hidden=!expanded;
  less.textContent=expanded?'Show 5 fewer':'';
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
function syncSortIndicators(){
  const column=SORT_MODE_COLUMNS[state.sort]||'cost';
  const dir=effectiveDir(),arrow=dir==='asc'?'↑':'↓';
  for(const el of $$('.sort-arrow')){
    const on=el.dataset.sortArrow===column;
    el.hidden=!on;el.textContent=on?arrow:'';
  }
  for(const [col,id] of Object.entries(SORT_COLUMN_IDS)){
    const th=document.getElementById(id);
    if(th)th.setAttribute('aria-sort',col===column?(dir==='asc'?'ascending':'descending'):'none');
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
  $('#ranking-body').innerHTML=slice.map((p,i)=>{
    const g=grade(p),flags=rowFlags(p),cid=canonicalId(p.id),watched=views.watching.includes(cid),conf=confidenceCell(p);
    return `<tr class="${chosen.has(cid)?'selected':''}"><td><label class="compare-toggle"><input class="compare-checkbox" type="checkbox" data-compare="${esc(cid)}" ${chosen.has(cid)?'checked':''} aria-label="Compare ${esc(p.display+' on '+p.plan)}"></label></td><td>${String((page-1)*pageSize+i+1).padStart(2,'0')}</td><td><div class="model-cell"><span class="provider-mark" title="${esc(p.logoLabel)}">${p.logo?`<img src="/assets/${esc(p.logo)}" alt="${esc(p.logoLabel)}" width="22" height="22" loading="lazy">`:esc(aliases[p.company]||p.company.slice(0,2))}</span><button class="model-link" data-detail="${esc(p.id)}"><span class="model-name value-${g}">${esc(p.display)}</span><span class="model-sub">${esc(shortPlan(p))}${flags.map(f=>`<span class="row-flag">${esc(f)}</span>`).join('')}</span></button></div></td><td><span class="score-pill ${scoreOf(p,state)==null?'unscored':''}" title="${esc(scoreOf(p,state)==null?(noteOf(p,state)||'No verified score; open model details for explanation'):variantOf(p,state)+(estimated(p)?' · AA estimated score':''))}">${matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':''}${scoreText(p)}</span></td><td class="confidence-col"${conf.differs?` title="${esc(`Score-mapping confidence ${conf.value}; the confidence filter uses allowance confidence (${p.confidence})`)}"`:''}>${esc(conf.value)}${conf.differs?'†':''}</td><td><span class="money">${money(p.price_usd)}<small> / mo</small></span></td><td><span class="money effective-money">${p.unmetered?'≈$0':precise(costOf(p,state))}</span>${p.unmetered&&p.promo_until?`<small class="promo-note">promo until ${esc(p.promo_until)}</small>`:''}<span class="sr-only">${p.unmetered?`No finite token rate${p.promo_until?`; promotional price until ${esc(p.promo_until)}`:''}`:gradeNames[g]+' in this selection'}</span></td><td class="allowance-col"><span class="allowance-label">Tokens / month</span><span class="allowance-text">${tokens(allowanceOf(p,state))}</span></td><td><div class="row-actions"><button class="row-copy" data-copy-row="${esc(p.id)}" title="Copy row" aria-label="Copy ${esc(p.display+' on '+p.plan)} row">${icon('copy')}</button><button class="watch-toggle${watched?' active':''}" data-watch="${esc(cid)}" aria-pressed="${watched}" title="${watched?'Remove from watchlist':'Add to watchlist'}" aria-label="${watched?'Remove':'Add'} ${esc(p.display+' on '+p.plan)} ${watched?'from':'to'} the watchlist">${icon('star')}</button><button class="row-arrow" data-detail="${esc(p.id)}" aria-label="Details for ${esc(p.display+' on '+p.plan)}">${icon('chevron')}</button></div></td></tr>`;
  }).join('');
  const empty=rows.length===0;
  $('#empty-state').hidden=!empty;$('.table-scroll').hidden=empty;
  if(empty){
    const err=rangeError(state);
    $('#empty-text').textContent = err
      ? err
      : state.intro
      ? 'No verified introductory offers in this snapshot. Clear “Introductory offers only” to see current offers.'
      : 'Try a wider budget or score range, or include unscored models.';
  }
  $('#page-label').textContent=rows.length?`${(page-1)*pageSize+1}–${Math.min(page*pageSize,rows.length)} of ${rows.length} ${rows.length===1?'option':'options'}`:'0 matching options';
  $('#page-number').textContent=`${page} / ${Math.max(1,Math.ceil(rows.length/pageSize))}`;
  $('#prev').disabled=page===1;$('#next').disabled=page*pageSize>=rows.length;$('#export').disabled=!rows.length;
  performance.mark('ts-ranking-end');performance.measure('ts-ranking-render','ts-ranking-start','ts-ranking-end');
}
function renderCompareTray(){const ps=all.filter(p=>chosen.has(p.id));$('#compare-tray').hidden=!ps.length;$('#compare-count').textContent=ps.length;$('#open-compare').disabled=ps.length<1;$('#compare-chips').innerHTML=ps.map(p=>`<span class="compare-chip">${esc(p.display)} · ${esc(shortPlan(p))}<button data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.display+' on '+p.plan)}">×</button></span>`).join('');}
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
function toggleCompare(id){if(chosen.has(id))chosen.delete(id);else if(chosen.size<3)chosen.add(id);else toast('Compare up to 3 options. Remove one to add another.');syncComparison();}
function detailNotes(p){
  const notes=[workloadBasis(p)];
  if(p.data_date)notes.push(`Source evidence: ${p.data_date} (${p.data_date_kind||'source date'})${p.data_date_from?'; derived from '+p.data_date_from:''}. This is the evidence date, not the snapshot update date.`);
  if(p.plan_en)notes.push('The source pairs an international plan fee with a China-derived allowance estimate. International absolute token capacity was not measured independently; this is a comparison reference, not a verified international allowance.');
  if(p.offer?.billingCycle==='annual')notes.push(`Annual prepayment: ${p.offer.upfrontCurrency} ${usdLabel(p.offer.upfrontPrice)} upfront. The displayed monthly fee is the annual price divided by 12; the allowance is not an annual token pool.`);
  if(p.billing==='metered')return [...notes,'Metered API rate blended using the listed workload.'];
  if(p.offer?.notes?.length)return [...notes,...p.offer.notes];
  if(p.unmetered)notes.push('SWE-2 usage does not consume the paid Devin allowance during this promotion. The $20 fee applies. No finite token rate was measured. The source lists an October 31 end date; check current billing terms.');
  if(p.vendor==='Devin'&&p.model==='gpt-6-astra')notes.push('Devin Max: 305 million measured tokens used 87% of a weekly allowance, implying 1.402 billion over four weeks. The workload was highly cached; no Pro allowance was measured.');
  if(p.model==='omen-alpha')notes.push('Anomaly Co branding reflects its OpenCode distribution. The model developer is unverified.');
  if(p.model.includes('contributor'))notes.push('Contributor pricing requires data sharing and supported-region eligibility.');
  if(p.vendor==='GLM')notes.push(meta.pricingAudit.glm);
  if(p.futureByName||p.future)notes.push(isFutureActive(p)?'Permanent Claude Max allowance estimate effective September 14, 2026; excludes the temporary promotion.':'Offer scheduled for September 14, 2026; now active in current views.');
  if(p.existing)notes.push('Existing-customer price; new customers may be ineligible.');
  if(p.historical)notes.push('Historical option. Current allowance uses the measured Opus 5 pool at the same price; the Opus 4.8 measurement is retained as evidence.');
  if(p.vendor==='OpenAI')notes.push(p.model==='gpt-6-astra'?(p.id.startsWith('chatgpt_pro_20x')?'Astra Pro 20x: eight-source estimate of 953 million tokens weekly, or 3.812 billion over four weeks; account limits vary.':p.id.startsWith('chatgpt_pro_5x')?'Astra Pro 5x: about 910 million tokens over four weeks, scaled from the Pro 20x estimate; not measured independently.':'ChatGPT Plus: 10.3 million input and cached tokens used 26% of a weekly allowance, implying 159 million over four weeks. Output was excluded.'):p.model==='gpt-5.6-luna'?'Luna Plus: 112.7 million measured tokens used about 6% of a weekly allowance, implying 7.511 billion over four weeks. Pro tiers scale that baseline; they were not measured independently.':p.model==='gpt-5.6-sol'?'Plus uses a measured baseline; Pro allowances use plan multipliers.':'Allowance scales from the Sol baseline using model credit costs and the source token mix; not measured independently.');
  if(p.vendor==='Anthropic'&&p.model.includes('sonnet'))notes.push('Sonnet allowance scales from the measured Opus baseline using the source pricing ratio.');
  if((p.futureByName||p.future)&&p.vendor==='Anthropic')notes.push('Allowance combines usage samples and scaling assumptions; it is not a measured single-model limit.');
  if(p.vendor==='Cursor')notes.push('Allowance combines usage measurements and model-cost estimates. Standard and Fast are separate modes; promotional periods may affect samples.');
  if(p.vendor==='Kimi')notes.push(p.model==='kimi-k2.7-code'?'K2.7 Code: 11.9 million measured tokens used 0.76% of the ¥199 monthly pool, implying 1.568 billion tokens. Other tiers scale by official credit ratios.':'K3: 243.7 million tokens used about 84% of a weekly pool, mainly at 256K context. Five weekly pools give 1.451 billion monthly tokens for the ¥199 tier; other tiers scale from it.');
  if(p.id.startsWith('stepfun_'))notes.push('Official monthly Credit pool. Workload: 85% cached input, 14.5% fresh input, 0.5% output. Models on one plan share the pool.');
  if(p.id.startsWith('mimo_token_'))notes.push(p.id.includes('_night::')?'Night estimate applies only from 00:00 to 08:00 Beijing time. Credits burn at 0.8×, yielding up to 25% more tokens. Models share the monthly pool.':'Daytime rate uses standard Credit burn. Models share the monthly pool; the night estimate appears under special conditions.');
  if(p.vendor==='GLM')notes.push(`GLM ${p.scenario||'midpoint'} scenario: official weekly credits × four at 97% caching (97% cached input, 2.5% fresh input, 0.5% output). New- and existing-customer prices differ.`);
  if(p.vendor==='OpenCode')notes.push('Allowance uses the smaller of the shared monthly dollar pool and per-model limit, divided by the blended token rate. DeepSeek uses off-peak pricing; peak allowance is lower.');
  if(p.vendor==='MiniMax')notes.push('Published token-plan allowances. China and Global plans differ; M2.7 uses the M3 allowance estimate.');
  if(p.vendor==='xAI'||p.vendor==='SpaceXAI')notes.push('SuperGrok uses observed usage; other tiers use measured or inferred pools. Promotional double-allowance weeks are excluded.');
  if(p.vendor==='Alibaba')notes.push('China allowance comes from a usage report with no stated plan tier. Global assumes the same allowance and has low confidence.');
  if(p.scenario&&p.scenario!=='midpoint')notes.push(p.scenario==='offpeak'?'Off-peak use increases allowance and lowers effective cost.':'Peak use reduces allowance and raises effective cost.');
  return notes;
}
function openChartPoint(id){
  showPoint(id);
}
function showPoint(id){
  const p=rowFor(id);if(!p)return;
  const point=plot?.byId.get(id),groups=point?pointGroup(point):[p];
  if(groups.length<2){showDetail(id);return;}
  modal('Chart options',`<h2>${groups.length} overlapping options</h2><p>Select an option for details.</p><div class="overlap-list">${groups.map(q=>`<button class="button" data-detail="${esc(q.id)}"><i style="background:${esc(planColor(q))}"></i><span>${esc(q.display)}<small>${esc(q.plan)} · ${precise(costOf(q,state))} / 1M</small></span></button>`).join('')}</div>`);
}
function showDetail(id){
  const p=rowFor(id);if(!p)return;
  const sc=scoreOf(p,state),variant=variantOf(p,state),cid=canonicalId(p.id);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const same=[...selection.rows,...(state.api?getApiRows():[])].filter(q=>q.id!==p.id&&costOf(q,state).toPrecision(7)===costOf(p,state).toPrecision(7)&&scoreOf(q,state)===sc);
  const conds=conditionsFor(p);
  modal(p.vendor.toUpperCase(),`<h2>${esc(p.display)}</h2><p>${esc(p.plan)}${p.scenario?` · ${esc(p.scenario)} scenario`:''}</p><div class="detail-badges"><span class="badge">${esc(p.confidence)} allowance confidence</span>${conds.map(c=>`<span class="badge${c.id==='existing'||c.id==='data-sharing'?' warning':''}">${esc(c.label)}</span>`).join('')}${estimated(p)?'<span class="badge warning">AA estimated score *</span>':''}${selection.frontier.some(q=>q.id===cid)?'<span class="badge">On this selection’s frontier</span>':''}</div><div class="detail-grid"><div class="detail-stat"><span>${p.offer?.billingCycle==='annual'?'MONTHLY EQUIVALENT':'MONTHLY FEE'}</span><strong>${money(p.price_usd)}</strong><small>${p.billing==='metered'?'Metered API reference':p.offer?.billingCycle==='annual'?'USD per month; annual prepayment':'USD per month'}</small></div><div class="detail-stat"><span>${p.unmetered?'TOKEN RATE':'EFFECTIVE COST'}</span><strong>${p.unmetered?'Unmetered':precise(costOf(p,state))}</strong><small>${p.unmetered?'No finite allowance measured':`USD / 1M tokens · ${p.billing==='metered'?'metered':state.usage+'% usage'}`}</small></div><div class="detail-stat"><span>${scoreLabel(binfo.kind).toUpperCase()}</span><strong>${scoreText(p)}</strong><small>${esc(binfo.short)}${matchOf(p,state)==='alias'&&sc!=null?' · inferred alias':''}</small></div></div>${p.billing==='subscription'&&!p.unmetered?`<div class="formula">${money(p.price_usd)} ÷ ${tokens(allowanceOf(p,state))} tokens × 1M = ${precise(costOf(p,state))}</div><p>Estimated allowance: <strong>${tokens(p.allowance)} tokens / ${esc(p.allowancePeriod)}</strong>. At ${state.usage}% use: <strong>${tokens(allowanceOf(p,state))} tokens</strong>, including input, output and cached tokens.</p>`:''}<h3>Benchmark match <button class="term" data-term="score" aria-label="What is the benchmark score?">?</button></h3><p>${sc==null?esc(noteOf(p,state)||'No verified score in this benchmark snapshot.'):`${esc(variant)}${estimated(p)?' — marked as estimated by Artificial Analysis':''}.`} ${sc==null?'':esc(noteOf(p,state))} Scores apply to the tested variant and benchmark version.</p><h3>Allowance basis <button class="term" data-term="allowance" aria-label="What is the allowance basis?">?</button></h3><div class="detail-note">${detailNotes(p).map(n=>`<p>${esc(n)}</p>`).join('')||'<p>Source allowance estimate.</p>'}</div><h3>Adoption evidence</h3><div class="evidence-box" id="detail-evidence" data-evidence-id="${esc(cid)}"><p class="muted-note">Loading the pinned evidence…</p></div>${same.length?`<h3>Also at this chart position</h3><p>${same.map(q=>`<button class="text-button" data-detail="${esc(q.id)}">${esc(q.plan)} · ${esc(q.display)} ${icon('arrow','mini')}</button>`).join('<br>')}</p>`:''}<div class="detail-actions">${p.billing==='subscription'?`<button class="button primary" data-toggle-detail="${esc(cid)}">${chosen.has(cid)?'Remove from comparison':'Add to comparison'}</button>`:''}<button class="button" data-watch="${esc(cid)}" data-watch-text="1" aria-pressed="${views.watching.includes(cid)}">${views.watching.includes(cid)?'Remove from watchlist':'Add to watchlist'}</button><a class="button" href="${SOURCE_REPO}/blob/${esc(meta.commit)}/data/adopted.csv" target="_blank" rel="noopener noreferrer">View source evidence ${icon('arrow')}</a><a href="${esc(sourceOf(p,state,meta))}" target="_blank" rel="noopener noreferrer">Benchmark source ${icon('arrow','mini')}</a></div>`);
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
    if(!entry){box.innerHTML='<p class="muted-note">The bundled adoption evidence is not available in this edition.</p>';return;}
    const evidence=entry.evidence||[];
    const pinned=bundle.upstream?.commit?`Records pinned at upstream revision ${esc(bundle.upstream.commit.slice(0,7))}.`:'';
    box.innerHTML=[
      entry.decision_note_en?`<p>${esc(entry.decision_note_en)}</p>`:'',
      entry.source_en||entry.source?`<p class="muted-note">Source: ${esc(entry.source_en||entry.source)}</p>`:'',
      evidence.length?`<details class="evidence-fold"><summary>Evidence links (${evidence.length})</summary><ul>${evidence.map(item=>`<li><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.label)}</a></li>`).join('')}</ul></details>`:'',
      entry.decision_note?`<details class="evidence-fold"><summary>Original-language record</summary><p lang="zh">${esc(entry.source||'')} ${esc(entry.decision_note)}</p></details>`:'',
      pinned?`<p class="muted-note">${pinned}</p>`:'',
    ].filter(Boolean).join('');
  });
}
function exportCompare(){
  const ps=all.filter(p=>chosen.has(p.id));if(!ps.length){toast('Select at least one option to export.');return;}
  const blob=new Blob(['\ufeff'+csvFor(ps,state,meta)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`token-signal-compare-${meta.pricingDate}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(`${ps.length} compared ${ps.length===1?'option':'options'} exported.`);
}
function showCompare(){
  const ps=all.filter(p=>chosen.has(p.id));
  if(!ps.length){modal('Comparison',`<h2>Compare options</h2><p>Nothing is selected yet. Use the ranking checkboxes to pick two or three options; the comparison covers fees, token costs, scores, allowances and offer terms.</p>`);return;}
  if(ps.length===1){modal('Comparison',`<h2>Compare options</h2><p>One option selected: <strong>${esc(ps[0].display)}</strong> on ${esc(ps[0].plan)}. Add at least one more with the ranking checkboxes; comparisons hold up to three.</p><div class="compare-export-row"><button class="button" id="compare-export">Export CSV</button></div>`);return;}
  const minCost=Math.min(...ps.filter(p=>!p.unmetered).map(p=>costOf(p,state))),minFee=Math.min(...ps.map(p=>p.price_usd)),maxScore=Math.max(...ps.map(p=>scoreOf(p,state)??-1)),maxAllowance=Math.max(0,...ps.filter(p=>!p.unmetered).map(p=>allowanceOf(p,state)));
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const row=(title,fn,best)=>`<tr><td>${title}</td>${ps.map(p=>`<td class="${best?.(p)?'best-cell':''}">${fn(p)}</td>`).join('')}</tr>`;
  modal('Comparison',`<h2>Compare options</h2><p>Highlighted cells show the best value in each row. ≈ = inferred alias; * = AA estimate; † = vendor self-report.</p><div class="compare-scroll"><table class="compare-table"><caption>${esc(binfo.label)} · ${state.usage}% utilization · USD</caption><thead><tr><th>YOUR OPTIONS</th>${ps.map(p=>`<th>${esc(p.display)}<small>${esc(p.plan)}${p.scenario?` · ${esc(p.scenario)}`:''}</small></th>`).join('')}</tr></thead><tbody>${row('Monthly fee',p=>money(p.price_usd),p=>p.price_usd===minFee)}${row('Effective $ / 1M',p=>p.unmetered?'Unmetered':precise(costOf(p,state)),p=>!p.unmetered&&Math.abs(costOf(p,state)-minCost)<1e-10)}${row(scoreLabel(binfo.kind),p=>(matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':'')+scoreText(p)+' · '+binfo.short,p=>scoreOf(p,state)!=null&&scoreOf(p,state)===maxScore)}${row('Usable tokens',p=>tokens(allowanceOf(p,state)),p=>!p.unmetered&&allowanceOf(p,state)===maxAllowance)}${row('Allowance period',p=>esc(p.allowancePeriod))}${row('Workload basis',p=>esc(workloadBasis(p)))}${row('Evidence date',p=>esc(p.data_date||'Not supplied'))}${row('Billing terms',p=>p.offer?.billingCycle==='annual'?esc(`${p.offer.upfrontCurrency} ${usdLabel(p.offer.upfrontPrice)} upfront; annual price / 12`):'Monthly')}${row('Tokens per $1',p=>tokens(1e6/costOf(p,state)))}${row('Allowance confidence',p=>esc(p.confidence))}${row('Tested variant',p=>`<p>${esc(variantOf(p,state)||'No matching score')}</p>`)}${row('Offer conditions',p=>{const c=conditionsFor(p);return c.length?esc(c.map(x=>x.label).join('; ')):'Current offer';})}${row('GLM scenario',p=>esc(p.scenario||'—'))}</tbody></table></div><div class="compare-export-row"><button class="button" id="compare-export">Export CSV</button></div><div class="detail-note"><p>Models on one plan share an allowance pool; their totals cannot be added. Workload-normalized estimates and raw totals use different bases. Annual options require prepayment; their fees are monthly equivalents.</p></div>`);
}
function showMethod(){
  const b432=meta.benchmarks?.['aa-intelligence-4.3.2'], b43=meta.benchmarks?.['aa-intelligence-4.3'], b42=meta.benchmarks?.['aa-intelligence-4.2'];
  modal('Methodology',`<h2>Methodology</h2><p>Subscription prices and allowances come from Real API Pricing. Scores come from reviewed Artificial Analysis matches.</p><div class="formula">Effective $ / 1M = monthly fee ÷ (allowance × usage %) × 1,000,000</div><div class="method-grid"><div class="method-box"><h3>Value colors</h3><p>Great / okay / poor mark the low / middle / high thirds of distinct token costs in the current results.</p></div><div class="method-box"><h3>Scores</h3><p>Default: AA Intelligence v${b432?.version||'4.3.2'}${b432?.date?` (${b432.date})`:''}. Older Intelligence and Coding versions are available in Filters. Compare within one version. * = AA estimate; ≈ = inferred alias.</p></div><div class="method-box"><h3>Token estimates</h3><p>Converted estimates use 97% cached input / 2.5% fresh input / 0.5% output. Anthropic uses cache writes for the 2.5% share, billed at the five-minute cache rate; Step Plan and Google use 85% / 14.5% / 0.5%. Raw totals are marked not workload-normalized. Most monthly estimates use four weeks; explicit monthly pools retain provider limits.</p></div><div class="method-box"><h3>Usage</h3><p>The slider scales usable tokens; the monthly fee stays fixed.</p></div><div class="method-box"><h3>Frontier</h3><p>Frontier options have no rival with a higher or equal score and lower or equal token cost, with one strict improvement.</p></div><div class="method-box"><h3>Saturated-use floor</h3><p>Effective cost is a price floor: the monthly fee divided by the full usable allowance, so every plan is compared as if its allowance is exhausted at the selected usage. All token types count; most months are four weeks, Kimi's independent pool is five weeks, and models on one plan are alternatives within one pool, not additive.</p></div><div class="method-box"><h3>Offer terms</h3><p>Confidence and offer restrictions come from the pricing source. Models on one plan share a pool. GLM defaults to the midpoint scenario. <button class="text-button" data-open-pricing>Prices &amp; eligibility</button> <button class="text-button" data-open-glossary>Glossary</button></p></div></div><h3>Data provenance</h3><p>Pricing: ${esc(meta.pricingDate)} · ${all.filter(p=>p.billing==='subscription').length} subscription combinations · ${all.filter(p=>p.billing==='metered').length} API references · <a href="${SOURCE_REPO}/commit/${esc(meta.commit)}" target="_blank" rel="noopener noreferrer">commit ${esc(meta.commit.slice(0,7))}</a> · retrieved ${esc((meta.retrievedAt||'').slice(0,10)||'not recorded')}. Integrity: ${integrity?`SHA-256 verified at load (${esc(integrity.points)}…)`:'not verified in this edition'}. Previous revision: ${meta.previousPricing?`${esc((meta.previousPricing.commit||'').slice(0,7))} (${esc(meta.previousPricing.pricingDate||'')})`:'none recorded'}.<br>AA Intelligence: v4.3.2 ${esc(b432?.date||'')} (${meta.aaCatalogueV432Count||''} variants); v4.3 ${esc(b43?.date||'')} (${meta.aaCatalogueV43Count||''}); v4.2 ${esc(b42?.date||meta.aaDate||'')} (${meta.aaCatalogueV42Count||meta.aaCatalogueCount}). Older Intelligence and Coding snapshots remain selectable.</p><p>Refresh loads a validated pricing snapshot from GitHub. AA scores keep their listed dates.</p><h3>Archived revisions</h3><p>Archived benchmark revisions (AA Intelligence v4.3, v4.2, v4.1.1 and Coding Agent v1.4/v1.5) and previous pricing snapshots remain selectable and are never mixed into the current version. Reviewed catalogues and the generated downloads keep their pinned revision.</p><h3>Sources</h3><p><a href="${SOURCE_REPO}" target="_blank" rel="noopener noreferrer">Real API Pricing</a> · <a href="${meta.aaUrl}" target="_blank" rel="noopener noreferrer">Artificial Analysis</a> · <a href="${SOURCE_REPO}/blob/${esc(meta.commit)}/SOURCES.md" target="_blank" rel="noopener noreferrer">Attribution &amp; licenses</a></p><p>API points are metered references outside subscription rankings. They follow score limits, but not subscription fee, provider, usage or confidence filters. USD comparisons use the source’s CNY conversion of 6.7787 per USD (Sep 4, 2026).</p>`);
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
    toast(`Pricing checked: ${all.length} entries · ${meta.pricingDate}. AA scores remain v4.3.2 ${meta.aaDateV432||''} / archived v4.3 and v4.2.`);
  }catch(e){if(prev){({data,meta,all,state,chosen,page,barsLimit}=prev);populateProviders();syncForm();updateURL();render();}toast('Could not refresh GitHub pricing. Your loaded snapshot is still available.');}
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
  if(summary)summary.textContent=!list.length?'All providers':list.length===1?list[0]:`${list.length} providers`;
}
function syncBudgetPresets(){
  const values=views.budgets&&views.budgets.length===3?views.budgets:BUDGET_DEFAULTS;
  $$('[data-budget]').forEach((b,i)=>{const v=values[i];b.dataset.budget=String(v);b.textContent=`≤ $${v}`;});
}
function activeFilterChips(){
  const chips=[],add=(key,label)=>chips.push(`<button class="chip filter-chip" data-clear-filter="${key}">${esc(label)} <span aria-hidden="true">×</span></button>`);
  if(state.q)add('q',`“${state.q.slice(0,24)}”`);
  if(state.benchmark!==defaults.benchmark)add('benchmark',benchmarkLabel(state,meta));
  if(state.scoreMin!=='')add('scoreMin',`score ≥ ${state.scoreMin}`);
  if(state.scoreMax!=='')add('scoreMax',`score ≤ ${state.scoreMax}`);
  if(state.priceMin!=='')add('priceMin',`≥ $${state.priceMin} / mo`);
  if(state.priceMax!=='')add('priceMax',`≤ $${state.priceMax} / mo`);
  const providers=providerList(state);
  if(providers.length)add('provider',providers.length===1?providers[0]:`${providers.length} providers`);
  if(state.scenario!=='midpoint')add('scenario',state.scenario==='all'?'All scenarios':state.scenario);
  if(state.confidence!=='all')add('confidence',state.confidence==='high'?'High confidence':'High + medium');
  if(!state.unscored)add('unscored','Scored only');
  if(state.special)add('special','Restricted offers');
  if(state.intro)add('intro','Introductory only');
  if(state.unique)add('unique','Best per model');
  if(state.frontier)add('frontier','Frontier');
  if(state.feeBand!=='all')add('feeBand',`Fee ${feeBandLabel(state.feeBand)}`);
  if(legendFilter)chips.push(`<button class="chip filter-chip" data-clear-legend>Only ${esc(legendFilter.label)} <span aria-hidden="true">×</span></button>`);
  return chips;
}
function showBudgets(){
  modal('Budget presets',`<h2>Budget presets</h2><p>Set the three quick monthly-fee limits. They stay on this device and apply to Max USD/mo.</p><form id="budget-form" class="budget-form" novalidate><span>${views.budgets.map((v,i)=>`<label>Preset ${i+1}<input type="number" name="budget${i}" min="1" step="1" value="${v}" aria-label="Preset ${i+1} monthly limit in USD"></label>`).join('')}</span><div class="view-actions"><button class="button primary" type="submit">Save presets</button><button type="button" class="button" id="reset-budgets">Use defaults</button></div><p class="view-status" id="budget-status" role="status"></p></form>`);
}
let swRegistration=null;
function offlineStatusText(){
  if(!('serviceWorker' in navigator)||!location.protocol.startsWith('http'))return 'Offline downloads are not available in this edition.';
  const snapshot=meta?.pricingDate?`Snapshot ${meta.pricingDate}`:'Snapshot';
  const downloaded=integrity?.generatedAt?` · downloaded ${integrity.generatedAt.slice(0,10)}`:'';
  const waiting=swRegistration?.waiting?' · update ready':'';
  return `${snapshot}${downloaded}${waiting}`;
}
function updateOfflineUI(){
  const status=$('#offline-status');if(status)status.textContent=offlineStatusText();
  const update=$('#sw-update');if(update)update.textContent=swRegistration?.waiting?'Install update':'Check for update';
}
async function registerOffline(){
  if(!('serviceWorker' in navigator)||!location.protocol.startsWith('http'))return;
  try{
    swRegistration=await navigator.serviceWorker.register('/sw.js',{scope:'/'});
    swRegistration.addEventListener('updatefound',()=>{const sw=swRegistration.installing;if(!sw)return;sw.addEventListener('statechange',()=>{if(sw.state==='installed'&&navigator.serviceWorker.controller)toast('An offline update is ready. Open Offline data to install it.');});});
  }catch{}
  updateOfflineUI();
}
async function installOfflineUpdate(){
  const reg=swRegistration||await navigator.serviceWorker.getRegistration();
  const note=$('#offline-note');
  if(!reg){if(note)note.textContent='Offline downloads are not available in this browser.';return;}
  await reg.update().catch(()=>{});
  const waiting=reg.waiting||reg.installing;
  if(!waiting){if(note)note.textContent='Everything downloaded is current.';updateOfflineUI();return;}
  if(note)note.textContent='Downloading the verified release…';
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
    if(note)note.textContent='Downloaded offline data cleared. The next visit downloads it again.';
  }catch{if(note)note.textContent='Offline data could not be cleared.';}
  updateOfflineUI();
}
function showOffline(){
  modal('Offline data',`<h2>Offline data</h2><p id="offline-status">${esc(offlineStatusText())}</p><p>A complete verified release is downloaded before it activates; the previous copy stays if a download fails. Upstream pricing refresh needs a connection.</p><div class="view-actions"><button class="button primary" id="sw-update">Check for update</button><button class="button danger" id="sw-clear">Clear offline data</button></div><p class="view-status" id="offline-note" role="status"></p>`);
  if(!navigator.onLine){const note=$('#offline-note');if(note)note.textContent='You are offline; the downloaded snapshot is being used.';}
  updateOfflineUI();
}
function syncOnlineState(){
  const off=!navigator.onLine,refresh=$('#refresh');
  if(refresh){refresh.disabled=off;refresh.title=off?'Pricing refresh needs a connection':'';}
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
  try{await navigator.clipboard.writeText(url);if(statusEl)statusEl.textContent='Link copied. Filters and usage are included; appearance and watchlist stay on this device.';else toast('View link copied. Filters and usage are included. Appearance stays on your device.');return true;}
  catch{if(statusEl)statusEl.innerHTML=`<input class="share-input" id="share-url" readonly aria-label="Shareable view URL" value="${esc(url)}">`;else modal('Share your view',`<h2>Share your view.</h2><p>This link includes your current filters, sorting, chart options and usage setting. Appearance stays on your device.</p><input class="share-input" id="share-url" readonly aria-label="Shareable view URL" value="${esc(url)}">`);$('#share-url')?.select();return false;}
}
function share(){
  const url=location.href;
  if(url.length>8000){modal('Share your view',`<h2>This view is too large for a link</h2><p>The active filters produce a ${url.length}-character URL, beyond the 8,000-character link limit. Export a view file instead; it keeps the same filters and imports from Views.</p><div class="view-actions"><button class="button primary" id="share-export">Export view file</button></div><p class="view-status" id="share-status" role="status"></p>`);return;}
  if(views.watching.length||watchingView){modal('Share your view',`<h2>Share filters or export the watchlist</h2><p>Your watchlist and saved views stay on this device, so a link cannot include them. The copied link carries your filters, sorting, chart options and usage only.</p><div class="view-actions"><button class="button primary" id="share-filters">Copy filters-only link</button><button class="button" id="share-watchlist">Export watchlist JSON</button></div><p class="view-status" id="share-status" role="status"></p>`);return;}
  copyShareUrl(url,null);
}
function exportCSV(){const blob=new Blob(['\ufeff'+csvFor(selection.rows,state,meta)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`token-signal-${meta.pricingDate}-${normalizeBenchmark(state.benchmark)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(`${selection.rows.length} matching options exported.`);}
function preset(name){
  watchingView=false;
  let patch={...defaults,benchmark:state.benchmark,usage:state.usage,api:state.api,bars:state.bars,chartColors:state.chartColors,labels:state.labels,expanded:state.expanded,feeBand:state.feeBand};
  if(name==='budget20'){patch.priceMin='';patch.priceMax='20';}
  if(name==='premium'){patch.priceMin='100';patch.priceMax='';}
  if(name==='intelligence'){const threshold=benchmarkInfo(meta,state.benchmark).threshold;if(threshold!=null)patch.scoreMin=String(threshold);}
  if(name==='frontier')patch.frontier=true;
  barsLimit=5;apply(patch);announceResults();
}
function persistViews(){try{views=saveStore(localStorage,views);return true;}catch{toast('Saved views could not be stored on this device.');return false;}}
function syncWatchUI(){
  const chip=$('#watch-view');
  if(chip){chip.hidden=!views.watching.length;$('#watch-count').textContent=views.watching.length;chip.classList.toggle('active',watchingView);chip.setAttribute('aria-pressed',String(watchingView));}
  for(const b of $$('[data-watch]')){const on=views.watching.includes(b.dataset.watch);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));if(b.dataset.watchText)b.textContent=on?'Remove from watchlist':'Add to watchlist';}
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
  if(f.q)parts.push(`“${f.q}”`);if(f.priceMax!=='')parts.push(`≤$${f.priceMax}`);if(f.priceMin!=='')parts.push(`≥$${f.priceMin}`);
  if(f.scoreMin!=='')parts.push(`score ≥${f.scoreMin}`);if(f.scoreMax!=='')parts.push(`score ≤${f.scoreMax}`);
  if(f.feeBand&&f.feeBand!=='all')parts.push(`fee ${feeBandLabel(f.feeBand)}`);
  if(f.provider!=='all')parts.push(f.provider);if(f.frontier)parts.push('frontier');if(f.intro)parts.push('introductory');if(f.special)parts.push('restricted');if(f.unique)parts.push('best per model');if(!f.unscored)parts.push('scored only');if(f.confidence!=='all')parts.push(`${f.confidence} confidence`);if(f.scenario&&f.scenario!=='midpoint')parts.push(`${f.scenario} scenario`);if(Number(f.usage)!==100)parts.push(`${f.usage}% usage`);
  return parts.join(' · ')||'Default filters';
}
function showViews(){
  const list=views.views.map(v=>`<div class="view-row"><div><button class="text-button" data-apply-view="${esc(v.id)}">${esc(v.name)}</button><small class="view-summary">${esc(viewSummary(v.filters))}</small></div><button class="icon-button" data-delete-view="${esc(v.id)}" aria-label="Delete saved view ${esc(v.name)}">${icon('close')}</button></div>`).join('');
  modal('Saved views',`<h2>Saved views</h2><p>Saved views and your watchlist stay on this device. Share links include filters only.</p>${views.views.length?`<div class="view-list">${list}</div>`:'<p class="muted-note">No saved views yet. Set filters, then save the current view.</p>'}<form id="save-view-form" class="view-save"><label for="view-name">Name this view</label><span><input id="view-name" maxlength="60" autocomplete="off" placeholder="e.g. Under $20 coding"><button class="button primary" type="submit">Save current</button></span></form><div class="view-actions"><button class="button" id="export-views">Export JSON</button><label class="button" for="import-views">Import JSON<input type="file" id="import-views" accept=".json,application/json" hidden></label><button class="button danger" id="clear-views">Clear all</button></div><p class="view-status" id="view-status" role="status"></p>`);
}
function exportViews(){
  const blob=new Blob([exportStore(views)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='token-signal-views.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(`Exported ${views.views.length} views and ${views.watching.length} watched offers.`);
}
// My providers: browser-local custom relay prices. The list dialog mirrors
// showViews(); the add/edit form harvests its inputs into providerDraft before
// every re-render so typing survives "Add model" / row-remove round-trips.
let providerDraft=null;
function providerRateLine(m){
  const r=v=>`$${Number(v||0).toLocaleString('en-US',{maximumFractionDigits:2})}/M`;
  return `${r(m.input)} in · ${r(m.output)} out${Number(m.cache)?` · ${r(m.cache)} cache`:''}`;
}
function showProviders(){
  providerDraft=null;
  const list=loadProviders();
  const rows=list.map(p=>`<div class="view-row"><div><strong>${esc(p.name)}</strong><small class="view-summary">${p.models.length?esc(p.models.map(m=>`${m.name} (${providerRateLine(m)})`).join(' · ')):'No models yet'}</small></div><span class="provider-row-actions"><button class="text-button" data-edit-provider="${esc(p.id)}">Edit</button><button class="text-button" data-delete-provider="${esc(p.id)}">Delete</button></span></div>`).join('');
  modal('My providers',`<h2>My providers</h2><p>Custom relay prices stay in this browser only — they never enter share links or leave your device. A model named exactly like a known model reuses its benchmark scores; anything else stays unscored.</p>${list.length?`<div class="view-list">${rows}</div>`:'<p class="muted-note">No custom providers yet. Add a relay to compare its per-token rates against subscriptions.</p>'}<div class="view-actions"><button class="button primary" id="add-provider">Add provider</button><button class="button" id="export-providers">Export JSON</button><label class="button" for="import-providers">Import JSON<input type="file" id="import-providers" accept=".json,application/json" hidden></label></div><p class="view-status" id="provider-status" role="status"></p>`);
}
function showProviderForm(id){
  const list=loadProviders();
  const found=id?list.find(p=>p.id===id):null;
  if(id&&!found){showProviders();return;}
  providerDraft={id:found?.id||null,name:found?.name||'',models:found?.models?.map(m=>({name:m.name||'',input:m.input??'',output:m.output??'',cache:m.cache??''}))||[]};
  if(!providerDraft.models.length)providerDraft.models.push({name:'',input:'',output:'',cache:''});
  renderProviderForm('');
}
function renderProviderForm(status){
  const d=providerDraft;if(!d)return;
  const rows=d.models.map((m,i)=>`<div class="provider-model"><label>Model<input value="${esc(m.name)}" data-model-field="name" data-model-index="${i}" maxlength="80" autocomplete="off" placeholder="e.g. gpt-5.6-sol"></label><label>In $/M<input type="number" min="0" step="0.01" value="${esc(m.input)}" data-model-field="input" data-model-index="${i}" aria-label="Model ${i+1} input dollars per million tokens"></label><label>Out $/M<input type="number" min="0" step="0.01" value="${esc(m.output)}" data-model-field="output" data-model-index="${i}" aria-label="Model ${i+1} output dollars per million tokens"></label><label>Cache $/M<input type="number" min="0" step="0.01" value="${esc(m.cache)}" data-model-field="cache" data-model-index="${i}" aria-label="Model ${i+1} cached-input dollars per million tokens"></label><button type="button" class="icon-button" data-remove-model="${i}" aria-label="Remove model row ${i+1}">${icon('close')}</button></div>`).join('');
  modal('My providers',`<h2>${d.id?'Edit':'Add'} provider</h2><p>Rates are USD per million tokens. The blended cost uses the dataset token mix (mostly cached input). Name a model exactly like a known model to reuse its scores.</p><form id="provider-form" class="provider-form" novalidate><label class="provider-name">Provider name<input id="provider-name" maxlength="80" autocomplete="off" value="${esc(d.name)}" placeholder="e.g. My relay"></label><div class="provider-models">${rows}</div><div class="view-actions"><button class="button" type="button" id="add-model">Add model</button></div><div class="view-actions"><button class="button primary" type="submit">Save provider</button><button class="button" type="button" data-open-providers>Back to providers</button></div><p class="view-status" id="provider-status" role="status">${status||''}</p></form>`);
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
  if(!name){renderProviderForm('Name the provider first.');return;}
  const models=d.models
    .map(m=>({name:(m.name||'').trim(),input:Number(m.input)||0,output:Number(m.output)||0,cache:Number(m.cache)||0}))
    .filter(m=>m.name);
  if(!models.length){renderProviderForm('Add at least one model with a name.');return;}
  if(!models.some(m=>m.input>0||m.output>0||m.cache>0)){renderProviderForm('Enter at least one rate above $0 so the blended cost is finite.');return;}
  const list=loadProviders();
  const entry={id:d.id||undefined,name,models};
  const merged=d.id?list.map(p=>p.id===d.id?entry:p):[...list,entry];
  try{saveProviders(merged);}
  catch{renderProviderForm('This browser refused storage; the provider was not saved.');return;}
  refreshCustomPoints();
  showProviders();
  toast(d.id?`Saved “${name}”.`:`Added “${name}”.`);
}
function exportProvidersFile(){
  const count=loadProviders().length;
  const blob=new Blob([exportProviders(loadProviders())],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='token-signal-providers.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(`Exported ${count} ${count===1?'provider':'providers'}.`);
}
function importProvidersFile(file){
  const reader=new FileReader();
  reader.onload=()=>{
    let incoming=[];
    try{incoming=importProviders(String(reader.result));}catch{incoming=[];}
    if(!incoming.length){const st=$('#provider-status');if(st)st.textContent='No readable providers in that file.';else toast('No readable providers in that file.');return;}
    const byId=new Map(loadProviders().map(p=>[p.id,p]));
    for(const p of incoming)byId.set(p.id,p);
    try{saveProviders([...byId.values()]);}
    catch{const st=$('#provider-status');if(st)st.textContent='This browser refused storage; nothing was imported.';else toast('This browser refused storage; nothing was imported.');return;}
    refreshCustomPoints();
    showProviders();
    toast(`Imported ${incoming.length} ${incoming.length===1?'provider':'providers'}.`);
  };
  reader.readAsText(file);
}
// Hidden-scrollbar strips stay mouse-operable on desktop: a vertical wheel pans
// horizontally while the strip can move (then the page scrolls on), and a
// fine-pointer drag pans directly. Touch and pen keep their native scrolling.
function bindHorizontalPanners(){
  for(const el of $$('.quick-views,.active-filters,.value-legend')){
    const overflows=()=>el.scrollWidth>el.clientWidth+1;
    const syncEdges=()=>{el.classList.toggle('can-left',el.scrollLeft>1);el.classList.toggle('can-right',el.scrollLeft+el.clientWidth<el.scrollWidth-1);};
    el.addEventListener('scroll',syncEdges,{passive:true});
    if('ResizeObserver' in window)new ResizeObserver(syncEdges).observe(el);
    new MutationObserver(()=>requestAnimationFrame(syncEdges)).observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class']});
    requestAnimationFrame(syncEdges);
    el.addEventListener('wheel',e=>{
      if(!overflows()||e.ctrlKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
      const max=el.scrollWidth-el.clientWidth;
      const next=Math.max(0,Math.min(max,el.scrollLeft+e.deltaY));
      if(next===el.scrollLeft)return;
      el.scrollLeft=next;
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
  $('#chart-colors').addEventListener('change',e=>{if(e.target.value!=='company')legendFilter=null;apply({chartColors:e.target.value},false);});
  $('#chart-labels').addEventListener('change',e=>apply({labels:e.target.value},false));
  $('#expand-chart').addEventListener('click',()=>apply({expanded:!state.expanded},false));
  $('#sort').addEventListener('change',e=>{apply({sort:e.target.value,dir:''});announceResults();});
  for(const th of $$('[data-sort-header]')){
    th.addEventListener('click',e=>{if(e.target.closest('button,a'))return;sortByColumn(th.dataset.sortHeader);});
    th.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;if(e.target.closest('button,a'))return;e.preventDefault();sortByColumn(th.dataset.sortHeader);});
  }
  $('#show-api').addEventListener('change',e=>apply({api:e.target.checked}));
  $('#reset').onclick=$('#empty-reset').onclick=()=>{watchingView=false;legendFilter=null;barsLimit=5;apply({...defaults,benchmark:state.benchmark});announceResults();};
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
      if(values.some(v=>!Number.isFinite(v)||v<=0||v>1000000)){const st=$('#budget-status');if(st)st.textContent='Enter three positive numbers under 1,000,000.';return;}
      try{const next=setBudgets(views,values);saveStore(localStorage,next);views=next;}catch{const st=$('#budget-status');if(st)st.textContent='Budget presets could not be saved.';return;}
      syncBudgetPresets();showBudgets();toast('Budget presets saved.');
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
    try{const next=addView(views,name,{...state});saveStore(localStorage,next);views=next;showViews();toast(`Saved “${String(name).trim()}”.`);}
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
      try{const {store,dropped}=parseImport(String(reader.result));views=saveStore(localStorage,store);watchingView=false;render();showViews();toast(`Imported ${views.views.length} views and ${views.watching.length} watched offers${dropped?`; ${dropped} unreadable ${dropped===1?'entry was':'entries were'} skipped`:''}.`);}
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
    if(b.dataset.toggleDetail){const id=canonicalId(b.dataset.toggleDetail);toggleCompare(id);b.textContent=chosen.has(id)?'Remove from comparison':'Add to comparison';}
    if(b.dataset.watch)setWatching(canonicalId(b.dataset.watch));
    if(b.dataset.applyView){const v=views.views.find(x=>x.id===b.dataset.applyView);if(v){watchingView=false;apply({...v.filters});closeModal();toast(`Applied “${v.name}”.`);}}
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
      try{const next=setBudgets(views,BUDGET_DEFAULTS);saveStore(localStorage,next);views=next;}catch{const st=$('#budget-status');if(st)st.textContent='Budget presets could not be saved.';return;}
      syncBudgetPresets();showBudgets();toast('Budget presets reset to defaults.');
    }
    if(b.id==='export-views')exportViews();
    if(b.id==='add-provider')showProviderForm(null);
    if(b.id==='export-providers')exportProvidersFile();
    if(b.id==='add-model'&&providerDraft){harvestProviderForm();providerDraft.models.push({name:'',input:'',output:'',cache:''});renderProviderForm('');const ni=providerDraft.models.length-1;document.querySelector(`[data-model-field="name"][data-model-index="${ni}"]`)?.focus({preventScroll:true});}
    if(b.dataset.editProvider!==undefined)showProviderForm(b.dataset.editProvider);
    if(b.dataset.removeModel!==undefined&&providerDraft){harvestProviderForm();providerDraft.models.splice(Number(b.dataset.removeModel),1);if(!providerDraft.models.length)providerDraft.models.push({name:'',input:'',output:'',cache:''});renderProviderForm('');}
    if(b.dataset.deleteProvider!==undefined){
      if(b.dataset.confirm!=='1'){b.dataset.confirm='1';b.textContent='Click again to confirm';return;}
      const kept=loadProviders().filter(p=>p.id!==b.dataset.deleteProvider);
      try{saveProviders(kept);}catch{toast('This browser refused storage; nothing was deleted.');return;}
      refreshCustomPoints();showProviders();toast('Provider deleted.');
    }
    if(b.id==='clear-views'){
      if(b.dataset.confirm!=='1'){b.dataset.confirm='1';b.textContent='Click again to confirm';return;}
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
    panChart(dx,dy,panGesture.view);
  });
  const endPanGesture=e=>{
    if(!panGesture||panGesture.id!==e.pointerId)return;
    if(panGesture.moved)panEndedAt=performance.now();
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
  window.addEventListener('popstate',()=>{state=stateFromURL(location.search);syncForm();page=1;barsLimit=5;render();});
}
// Bundled-data integrity: hash the fetched points/meta against the sidecar
// manifest before the first render. The hosted edition must match; the
// standalone edition has no sidecar and skips the check.
async function verifyIntegrity(){
  let manifest=null;
  try{
    const response=await fetch('/data/integrity.json',{cache:'no-store'});
    if(response.ok)manifest=await response.json();
  }catch{return null;}
  if(!manifest||manifest.algorithm!=='sha256'||!manifest.files)return null;
  const hex=async bytes=>{const digest=await crypto.subtle.digest('SHA-256',bytes);return[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');};
  for(const path of ['data/points.json','data/meta.json']){
    const expected=manifest.files[path];if(!expected)continue;
    const response=await fetch('/'+path,{cache:'no-store'});
    if(!response.ok)throw new Error('The bundled data files could not be re-read for integrity verification.');
    if(await hex(await response.arrayBuffer())!==expected)throw new Error(`The bundled ${path} did not match its integrity manifest. Reload the page; if this persists, clear offline data or re-download the site.`);
  }
  integrity={generatedAt:manifest.generatedAt||null,points:(manifest.files['data/points.json']||'').slice(0,12),meta:(manifest.files['data/meta.json']||'').slice(0,12)};
  return integrity;
}
async function init(){
  initTheme();
  bindFloatingStats();
  // Reserve the chart box before data arrives so loading does not shift the page.
  try{const scatter=$('#scatter');const width=Math.max(240,scatter.clientWidth-10);scatter.style.setProperty('--plot-height',Math.round(Math.max(310,Math.min(410,width*.6)))+'px');}catch{}
  try{
    $('#page-label').textContent='Loading pricing snapshot…';
    $('#ranking-body')?.setAttribute('aria-busy','true');$('#scatter')?.setAttribute('aria-busy','true');
    const responses=await Promise.all([fetch('/data/points.json'),fetch('/data/meta.json')]);
    if(responses.some(r=>!r.ok))throw new Error('Source files unavailable');
    [data,meta]=await Promise.all(responses.map(r=>r.json()));
    await verifyIntegrity();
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
    if(state.unsupportedVersion)setTimeout(()=>toast(`This link uses view version ${state.unsupportedVersion}; this build reads version 1, so filters were reset.`),600);
    delete document.documentElement.dataset.loading;
  }catch(e){
    $('#ranking-body').innerHTML='';$('#page-label').textContent='Data could not be loaded';
    $('#ranking-body')?.removeAttribute('aria-busy');$('#scatter')?.removeAttribute('aria-busy');
    $('#scatter').innerHTML='<div class="loading-error">The pricing snapshot could not be loaded. <button id="load-retry" type="button" class="button small">Try again</button></div>';
    const retry=$('#load-retry');if(retry)retry.onclick=()=>location.reload();
    const detail=String(e?.message||'');$('#load-status').textContent=detail.startsWith('The bundled')?detail:'Pricing data could not be loaded. Reload the page to try again.';$('#load-status').hidden=false;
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
  modal('Score coverage',`<h2>${matched} / ${models.length} model families matched</h2><p>${esc(binfo.label)}${binfo.date?` · ${esc(binfo.date)}`:''}. ≈ = inferred alias; * = AA estimate.</p><div class="coverage-list">${models.map(p=>{const sc=scoreOf(p,{benchmark:b});return `<div><button class="text-button" data-detail="${esc(p.id)}">${esc(p.display)}</button><strong>${sc==null?'—':(matchOf(p,{benchmark:b})==='alias'?'≈':'')+sc+(estimatedOf(p,{benchmark:b})?'*':'')}</strong><small>${esc(sc==null?noteOf(p,{benchmark:b}):variantOf(p,{benchmark:b}))}</small></div>`;}).join('')}</div><p><a href="/data/aa-catalogue.json" download>Download v4.3.2 catalogue</a> · <a href="/data/aa-catalogue-v4.3.json" download>Download v4.3 catalogue</a> · <a href="/data/aa-catalogue-v4.2.json" download>Download v4.2 catalogue</a> · ${standalone?`Mapping references (${mappingCount} rows) ship with the hosted edition.`:`<a href="/data/downloads/benchmark-points.csv" download>Download mapping references (${mappingCount} rows)</a>`}</p>`);
}
const TERMS={
  effective:{title:'Effective cost',body:'Monthly fee divided by usable tokens, multiplied by one million. It puts plans with different allowances and prices on one comparable per-token basis. Metered API references are shown for comparison but are not subscription rankings.'},
  score:{title:'Intelligence or coding score',body:'The reviewed Artificial Analysis score for the tested model variant and benchmark version. * marks an AA estimate; ≈ marks an inferred alias. Compare scores only within one benchmark version.'},
  allowance:{title:'Monthly allowance',body:'The source-defined token pool for a plan, scaled by the usage slider. Models on one plan share one pool, so their allowances cannot be added. Unmetered promotions have no finite token rate.'},
  frontier:{title:'Frontier option',body:'An option with no rival that has both a higher or equal score and a lower or equal token cost, with at least one strict improvement. The dashed line on the chart marks the frontier.'},
  confidence:{title:'Allowance confidence',body:'How the allowance evidence was reviewed. High comes from measured usage, medium from scaled or inferred pools, and unverified entries are excluded from ranked filters by default. On an upstream board the column shows score-mapping confidence; † marks a value that differs from the allowance confidence the filter uses.'},
  workload:{title:'Workload basis',body:'The token mix used to convert allowances: 97% cached input, 2.5% fresh input and 0.5% output for most providers; Anthropic adds cache writes; Step Plan and Google use 85% / 14.5% / 0.5%. Raw totals that are not workload-normalized are marked as such.'}
};
function showTerm(key){const t=TERMS[key];if(!t)return;modal('Glossary',`<h2>${esc(t.title)}</h2><p>${esc(t.body)}</p><p><button class="text-button" data-open-glossary>All glossary terms ${icon('arrow','mini')}</button></p>`);}
function showGlossary(){modal('Glossary',`<h2>Glossary</h2><div class="method-grid">${Object.entries(TERMS).map(([key,t])=>`<div class="method-box"><h3>${esc(t.title)}</h3><p>${esc(t.body)}</p></div>`).join('')}</div>`);}
function showPricing(){
  modal('Prices & eligibility',`<h2>Prices &amp; eligibility</h2><p>Pricing snapshot ${esc(meta.pricingDate)}; GLM eligibility reviewed ${esc(meta.pricingAudit.checkedAt)}. Restricted and dated offers are flagged in Filters and details.</p><h3>GLM plans</h3><p>Legacy China prices require existing-customer eligibility. China and global plans have separate prices and allowances. <a href="${meta.pricingAudit.source}" target="_blank" rel="noopener noreferrer">Legacy notice</a> · <a href="${meta.pricingAudit.globalSource}" target="_blank" rel="noopener noreferrer">Global plans</a></p><p>Peak, midpoint and off-peak estimate one plan at 97% caching. Midpoint is the default.</p><h3>Billing and estimates</h3><p>MiniMax M Plan annual prices are monthly equivalents and require full-year prepayment. M3.1 Flash Preview allowances are provisional raw totals; no verified benchmark score is assigned. Factory model allowances share one pool and include multiplier-derived estimates.</p><h3>Other conditions</h3><p>Muse Contributor requires data sharing and region eligibility. Taxes, region and billing term can change checkout prices. Refresh checks the pricing repository, not provider checkout pages.</p>`);
}
// The pinned generated downloads pack. Generated by scripts/generate-downloads.mjs
// from the same bundle this page reads, so a download always matches the loaded
// snapshot; the release byte-compares the pack before it ships. The standalone
// file:// edition has no origin to serve these files and degrades to pointers.
const DOWNLOAD_PACK=[
  {file:'points.csv',label:'points.csv',desc:'Every pricing point: plan, fee, allowance, effective cost, provenance and the adoption note.'},
  {file:'benchmark-points.csv',label:'benchmark-points.csv',desc:'Every reviewed benchmark mapping reference per point and board, with confidence and notes.'},
  {file:'benchmark-configurations.csv',label:'benchmark-configurations.csv',desc:'Every scored configuration row with harness, effort, score interval, cost and source.'},
  {file:'adopted.json',label:'adopted.json',desc:'Per-point adoption records with English decision notes and evidence links, pinned to the upstream revision.'},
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
  if(!serialized){toast('There is no chart to export in this view.');return;}
  const name=`token-signal-chart-${normalizeBenchmark(state.benchmark)}.${format}`;
  if(format==='svg'){downloadBlob(new Blob([serialized.markup],{type:'image/svg+xml;charset=utf-8'}),name);toast('Chart exported as SVG.');return;}
  const source=new Blob([serialized.markup],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(source);
  try{
    const image=new Image();image.src=url;await image.decode();
    const scale=2,canvas=document.createElement('canvas');
    canvas.width=serialized.W*scale;canvas.height=serialized.H*scale;
    const context=canvas.getContext('2d');context.scale(scale,scale);context.drawImage(image,0,0);
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!png)throw new Error('PNG encoding failed');
    downloadBlob(png,name);toast('Chart exported as PNG.');
  }catch{toast('The chart could not be rasterized here; export SVG instead.');}
  finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
function showDownloads(){
  const standalone=location.protocol==='file:';
  const rows=DOWNLOAD_PACK.map(item=>standalone
    ?`<div class="download-row"><span class="download-file">${esc(item.label)}</span><small>${esc(item.desc)}</small></div>`
    :`<a class="download-row" href="/data/downloads/${esc(item.file)}" download="${esc(item.file)}"><span class="download-file">${esc(item.label)}${icon('download','mini')}</span><small>${esc(item.desc)}</small></a>`).join('');
  const revision=meta?.commit?`${esc(meta.commit.slice(0,7))}`:'unknown';
  const provenance=meta?.commit?`Generated from the pinned pricing bundle (revision ${revision}, pricing ${esc(meta.pricingDate)}) and byte-verified before every release, so the downloads always match the loaded snapshot.`:'Generated from the pinned pricing bundle.';
  const offlineNote=!standalone&&!navigator.onLine?'You are offline; a download needs a connection. ':'';
  modal('Downloads',`<h2>Complete source data</h2><p>${provenance}</p><div class="download-list">${rows}</div><h3>Current chart</h3><p class="muted-note">Exports the plotted selection with its colors and labels baked in; the floating hover labels are screen chrome and are not included.</p><div class="download-actions"><button class="button" type="button" id="chart-export-png">Chart · PNG</button><button class="button" type="button" id="chart-export-svg">Chart · SVG</button></div>${standalone?`<p class="muted-note">This standalone edition serves no files, so the pack is not downloadable here. The same records are published by the <a href="${SOURCE_REPO}" target="_blank" rel="noopener noreferrer">upstream repository</a> at revision ${revision}.</p>`:`<p class="muted-note">${offlineNote}The <a href="${SOURCE_REPO}" target="_blank" rel="noopener noreferrer">upstream repository</a> publishes the source records at revision ${revision}.</p>`}`);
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
  const card={x:0,y:0,vx:0,vy:0,w:0,h:0,drag:false,pointer:null,offX:0,offY:0,samples:[],raf:0,last:0,startedAt:0,docked:null,restore:null,morph:null,startX:0,pending:null,moveRaf:0};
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
  const morphCleanup=()=>{
    shell.classList.remove('morphing','morph-right');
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
  const settle=()=>{const c=clamp({x:card.x,y:card.y});cancel();place(c.x,c.y);card.vx=card.vy=0;save();};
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
  // The top/bottom pair only closes by the seat amount (pad), which is zero
  // unless the card is taller than the tab band; both directions share the
  // exact same mapping.
  const morphFrames=(side,fullW,pad,destW,r,x0,x1,viewW,dir)=>{
    const frames=[];
    for(let i=0;i<=20;i++){
      const u=i/20,s=easeY(u),x=x0+(x1-x0)*s;
      const pv=dir==='dock'?smooth(Math.max(0,(s-.4)/.6)):1-smooth(Math.min(1,s/.5));
      const tb=(-64+pad*pv).toFixed(2);
      const left=side==='left'?Math.min(fullW-destW,Math.max(-64,-x)):-64;
      const right=side==='left'?-64:fullW-Math.min(fullW+64,Math.max(destW,(viewW-TAB_GUTTER)-x));
      frames.push({offset:u,clipPath:`inset(${tb}px ${right.toFixed(2)}px ${tb}px ${left.toFixed(2)}px round ${r}px)`,easing:'linear'});
    }
    return frames;
  };
  const setDocked=(side,animateIt)=>{
    stopMorph();
    const first=cardEl.getBoundingClientRect();
    cancel();cancelMove();
    card.vx=card.vy=0;
    const fromSide=card.docked;
    if(side){if(card.docked!==side)card.restore=clamp({x:card.x,y:card.y});card.docked=side;}
    else card.docked=null;
    setDockedAttr(card.docked);
    measure();
    const target=side?dockPos(side,first.height):clamp(card.restore||defaultPos());
    const dest={w:card.w,h:card.h};
    const animate=!!animateIt&&!reduced.matches&&first.width>0&&!(side&&fromSide===side);
    if(animate&&(side||fromSide)){
      const dir=side?'dock':'undock',dockSide=side||fromSide;
      shell.classList.add('morphing');
      if(dockSide==='right')shell.classList.add('morph-right');
      measure();
      const fullW=card.w,fullH=card.h;
      // Lock the box for the morph duration so clip+slide can never reflow content.
      cardEl.style.width=fullW+'px';cardEl.style.height=fullH+'px';
      const pillW=side?dest.w:first.width,pillH=side?dest.h:first.height;
      const pad=Math.max(0,(fullH-pillH)/2),r=cardRadius();
      const x0=side?card.x:(dockSide==='left'?first.x+pillW-fullW:first.x),y0=(side?card.y:first.y)-pad;
      const x1=side?(dockSide==='left'?target.x+pillW-fullW:target.x):target.x;
      const y1=target.y-pad;
      const frames=morphFrames(dockSide,fullW,pad,pillW,r,x0,x1,viewport().w,dir);
      const anims=[
        shell.animate([{transform:`translate3d(${x0}px,${y0}px,0)`},{transform:`translate3d(${x1}px,${y1}px,0)`}],{duration:MORPH_MS,easing:EASE_MORPH}),
        cardEl.animate(frames,{duration:MORPH_MS})
      ];
      // Content melts behind the window on the way in, and materialises only
      // as the card is back out; the tab slot fades in with the tuck and out
      // with the reveal, riding the card's trailing edge the whole way.
      const content=[$('#stats'),handle].filter(Boolean);
      if(dir==='dock')for(const el of content)anims.push(el.animate([{opacity:1,filter:'blur(0px)'},{opacity:.5,filter:'blur(5px)',offset:.55},{opacity:0,filter:`blur(${MORPH_BLUR}px)`}],{duration:MORPH_MS,easing:'ease-in',fill:'forwards'}));
      else for(const el of content)anims.push(el.animate([{opacity:0,filter:`blur(${MORPH_BLUR}px)`},{opacity:.5,filter:'blur(5px)',offset:.45},{opacity:1,filter:'blur(0px)'}],{duration:Math.round(MORPH_MS*.82),delay:Math.round(MORPH_MS*.18),easing:'ease-out',fill:'backwards'}));
      if(dock)anims.push(dir==='dock'
        ?dock.animate([{opacity:0,offset:0},{opacity:0,offset:.35},{opacity:1,offset:1}],{duration:MORPH_MS,easing:'ease-in-out'})
        :dock.animate([{opacity:1,offset:0},{opacity:0,offset:.4}],{duration:Math.round(MORPH_MS*.8),easing:'ease-out'}));
      card.morph={anims,side,target,done:false};
      Promise.allSettled(anims.map(a=>a.finished)).then(finishMorph);
      return;
    }
    place(target.x,target.y);
    if(!side)card.restore=null;
    measure();setDockExpanded(!card.docked);save();
  };
  const applyPointer=()=>{
    card.moveRaf=0;
    const point=card.pending;card.pending=null;
    if(!point||!card.drag||point.id!==card.pointer)return;
    const b=limits(),view=viewport();
    let x=point.x-card.offX,y=point.y-card.offY;
    if(x<b.minX)x=b.minX-rubber(b.minX-x,view.w);else if(x>b.maxX)x=b.maxX+rubber(x-b.maxX,view.w);
    if(y<b.minY)y=b.minY-rubber(b.minY-y,view.h);else if(y>b.maxY)y=b.maxY+rubber(y-b.maxY,view.h);
    place(x,y);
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
    card.drag=false;card.pointer=null;
    shell.classList.remove('dragging');
    if(handle.hasPointerCapture?.(e.pointerId))handle.releasePointerCapture(e.pointerId);
    if(e.type==='pointercancel'){settle();return;}
    fling();
    const side=dockSideFor();
    if(side){setDocked(side,!reduced.matches);return;}
    if(reduced.matches)settle();else launch();
  };
  const onLostCapture=e=>{
    if(!card.drag||e.pointerId!==card.pointer)return;
    cancelMove();
    card.drag=false;card.pointer=null;
    shell.classList.remove('dragging');
    cancel();settle();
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
  handle.addEventListener('keydown',e=>{
    if(!wide.matches)return;
    if(e.key==='Home'){e.preventDefault();if(card.docked)setDocked(null,false);cancel();const p=defaultPos();place(p.x,p.y);card.vx=card.vy=0;save();return;}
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
  if(dock)dock.addEventListener('click',()=>{
    if(!card.docked)return;
    setDocked(null,!reduced.matches);
    handle.focus({preventScroll:true});
  });
  if(dock)dock.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(card.docked)setDocked(null,!reduced.matches);handle.focus({preventScroll:true});return;}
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
    stopMorph();cancelMove();cancel();
    if(card.drag){
      const pointer=card.pointer;
      card.drag=false;card.pointer=null;shell.classList.remove('dragging');
      if(pointer!=null&&handle.hasPointerCapture?.(pointer))handle.releasePointerCapture(pointer);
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
    const pos=clamp({x:card.x,y:card.y});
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
    if(card.raf||card.morph){stopMorph();cancel();const c=clamp({x:card.x,y:card.y});place(c.x,c.y);card.vx=card.vy=0;}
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
