import {t,tCount,getLang,setLang,validLang,storedLangValue,applyTranslations,periodLabel,LANG_KEY,RTL_LANGS,displayNumber,axisTickLabel,ensureLocale,hasLocale} from './i18n.js';
import {SOURCE_REPO,defaults,money,precise,tokens,escapeHTML as esc,normalize,validatePayload,validateRefresh,validateMeta,pricingAuditFor,scoreOf,variantOf,sourceOf,estimatedOf,selfReportedOf,matchOf,noteOf,conditionsFor,rowFlags,workloadBasis,costOf,allowanceOf,selectRows,rangeError,rangeIssues,stateFromURL,queryFor,csvFor,benchmarkLabel,benchmarkInfo,normalizeBenchmark,stableColor,planKey,providerList,usdLabel,BOARD_BENCHMARKS,expandConfigurations,inFeeBand,feeBandLabel,confidenceLevelLabel,normalizeFilterValues,dateOnly,timeHTML} from './model.js';
import {loadStore,saveStore,addView,removeView,toggleWatch,exportStore,parseImport,emptyStore,setBudgets,BUDGET_DEFAULTS,BUILTIN_VIEWS} from './views.js';
import {loadProviders,saveProviders,exportProviders,parseProviders,providerPoints} from './providers.js';
import {layoutLabels,directionalPoint,solveLabelSlots,logTicks,zoomWindow,panWindow} from './chart.js';
import {barsSignatureOf,canonicalIdOf,rowForOf,gradeFor,confidenceCellFor,chartDomainFor,chartViewFor,minChartSpanFor,chartIsFit,chartIsMaxZoom,scenarioLabelOf,viewSummaryOf,snapshotRows,filterLine,clipToWidth,snapshotText,tourStep,tourAvailable,tourProgress,simSpend,simAllowance,simExceeds,dateStamp} from './app-core.js';
import { bindFloatingStats } from './app-pip.js';
import { detailNotes } from './app-detail.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
// A select is replaced at runtime by a listbox: the native carrier stays in the
// DOM as an inert, clipped element (styles.css `.listbox-native`), so focusing
// it by id lands on a control with opacity 0 and clip-path inset(50%). Every
// programmatic focus resolves through here: an id naming a native select
// redirects to its visible sibling trigger, and everything else is untouched.
const focusTarget=el=>{
  if(!el)return null;
  const native=el.matches?.('select.listbox-native')?el:el.querySelector?.('select.listbox-native');
  return native?native.closest('.listbox')?.querySelector('.listbox-trigger')||el:el;
};
const focusEl=el=>focusTarget(el)?.focus({preventScroll:true});
// Programmatic scrolls honour the user's motion preference. `behavior:'smooth'`
// ignores both prefers-reduced-motion and the stylesheet's
// `scroll-behavior:auto !important`, so the choice has to be made here.
const scrollMode=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
const icon=(name,cls='')=>`<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
let data,meta,all=[],state=stateFromURL(location.search),selection={rows:[],base:[],frontier:[],grades:new Map()},page=1,chosen=new Set(),toastTimer,lastFocus,lastFocusChart=false,integrity=null;
let barsLimit=5, highlightedKey=null, views=loadStore(localStorage), watchingView=false;
// Legend scoping: clicking a color-key entry filters the whole view to that
// company or plan (upstream's legend click-to-filter). Transient on purpose —
// the active-filter chip and a second click both clear it.
let legendFilter=null;
// Phase 4.5: lazily-loaded board configurations for the All-configurations view.
// Module-cached so /data/board-configurations.json is fetched at most once.
// Module-cached JSON fetches: one in-flight promise and one resolved value per
// resource; failures settle to null and are not retried for the session.
const memoFetches=new Map();
function memoFetch(key,load){
  let slot=memoFetches.get(key);
  if(!slot){slot={value:null,promise:null};memoFetches.set(key,slot);}
  if(slot.value)return Promise.resolve(slot.value);
  if(!slot.promise)slot.promise=load().then(value=>{slot.value=value;return value;}).catch(()=>null);
  return slot.promise;
}
const boardConfigCache={value:null};
function loadBoardConfigurations(){
  return memoFetch('board-configurations',()=>fetch('/data/board-configurations.json',{cache:'no-store'})
    .then(r=>{if(!r.ok)throw new Error('board configurations '+r.status);return r.json();}))
    .then(value=>{boardConfigCache.value=value;return value;});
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
function readStoredLang(){try{return storedLangValue(localStorage.getItem(LANG_KEY));}catch{return null;}}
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
  // A locale whose chunk is not loaded yet must not be activated: the caller
  // loads it first, and switching to an unloaded locale would render the
  // English strings under a foreign <html lang>.
  if(!hasLocale(target))return;
  setLang(target);
  applyDocumentLang();
  writeStoredLang(target);
  applyTranslations(document);
  rebuildAll();
  populateProviders();
}
async function initLanguage(){
  const params=new URLSearchParams(location.search);
  const stored=readStoredLang();
  // URL ?lang= is authoritative in this tab load; otherwise the device preference.
  if(!params.has('lang')&&stored)state={...state,lang:stored};
  const target=validLang(state.lang)||'en';
  // English is inline in i18n.js; every other locale is one chunk fetched on
  // demand. A failed fetch falls back to English instead of leaving the page
  // half translated, and the requested locale stays remembered for the next load.
  const loaded=await ensureLocale(target);
  if(loaded!==target){
    state={...state,lang:loaded};
    toast(t('toast.localeFailed'));
  }
  setLang(loaded);
  writeStoredLang(target);
  applyTranslations(document);
  applyDocumentLang();
  const select=$('#lang-mode');if(select)select.value=getLang();
  return loaded;
}
let rankingView=(()=>{const cols={score:true,fee:true,cost:true,tokens:true,confidence:true};try{const raw=JSON.parse(localStorage.getItem('ts-ranking-view')||'{}');for(const key of Object.keys(cols))if(typeof raw?.columns?.[key]==='boolean')cols[key]=raw.columns[key];return{columns:cols,density:raw?.density==='comfortable'?'comfortable':'compact'};}catch{return{columns:cols,density:'compact'};}})();
function saveRankingView(){try{localStorage.setItem('ts-ranking-view',JSON.stringify(rankingView));}catch{}}
function applyRankingView(){
  const table=$('.ranking-table');
  for(const key of ['score','fee','cost','tokens','confidence'])table.toggleAttribute('data-hide-'+key,!rankingView.columns[key]);
  table.dataset.density=rankingView.density;
  for(const input of $$('[data-column]'))input.checked=!!rankingView.columns[input.dataset.column];
  for(const input of $$('input[name="rank-density"]'))input.checked=rankingView.density===input.value;
  // The columns disclosure reports a mixed state while some columns are hidden:
  // a control whose children are half-on says so instead of reading "all on".
  const columns=[...$$('[data-column]')];
  const shown=columns.filter(input=>input.checked).length;
  const viewMenu=$('#view-menu>summary');
  if(viewMenu)viewMenu.toggleAttribute('data-mixed',shown>0&&shown<columns.length);
}
async function copyRow(id){
  const p=rowFor(id);if(!p)return;
  const text=[p.display,p.plan,`$${p.price_usd}/mo`,p.unmetered?t('row.unmetered'):`${precise(costOf(p,state))}/1M`,tokens(allowanceOf(p,state))].join(' | ');
  let copied=true;
  try{await navigator.clipboard.writeText(text);}
  catch{
    // The execCommand fallback returns false when the browser refuses it, so a
    // silent failure must not still claim success.
    const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');document.body.append(ta);ta.select();
    try{copied=document.execCommand('copy')===true;}catch{copied=false;}finally{ta.remove();}
  }
  toast(t(copied?'toast.rowCopied':'toast.copyFailed'));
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
// Kind-aware score noun: coding/agentic/arena boards and reviewed intelligence
// versions each name the score column, chart axis and detail stats. One table
// keeps the four dictionary families in lockstep instead of four ternaries.
const KIND_KEYS={
  coding:{label:'scoreLabel.coding',title:'th.scoreCoding',stats:'stats.highestCoding'},
  agentic:{label:'scoreLabel.agentic',title:'th.scoreAgentic',stats:'stats.highestAgentic'},
  arena:{label:'scoreLabel.arena',title:'th.scoreArena',stats:'stats.highestArena'},
  intelligence:{label:'scoreLabel.intelligence',title:'th.scoreIntelligence',stats:'stats.highestIntelligence'},
};
const kindKeys=kind=>KIND_KEYS[kind]||KIND_KEYS.intelligence;
const scoreLabel=kind=>t(kindKeys(kind).label);
// Scenario ids are state (URLs, saved views, CSV); every user-visible label
// routes through the dictionary in all twelve locales, raw id as the fallback.
const scenarioLocal=scenarioLabelOf;
const scoreTitleKey=kind=>kindKeys(kind).title;
// Phone card labels ride the row markup so styles.css can resolve them with
// attr(data-card-label) instead of hardcoding English strings per column. The
// score noun follows the active benchmark kind; every name is the dictionary's
// own label in sentence case — the card's hierarchy comes from size, weight and
// colour, never from an all-caps transform.
function cardLabels(kind){
  return{
    score:scoreLabel(kind),
    confidence:t('th.confidence'),
    fee:t('th.fee'),
    cost:t('th.cost')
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
    $('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--ground').trim();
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
// ---- Snapshot card (round 43) ----
// Company colour rides the accent bar only: a labelled figure in grade colour
// would be a second colour system on one row.
const SNAP_W=1200,SNAP_H=630,SNAP_PAD=64;
function snapshotModel(){
  return {
    date:dateStamp(meta.pricingDate,getLang()),
    // A chip's "×" is decorative; the words are the filter's name.
    line:filterLine([...$('#active-filters').querySelectorAll('button')].map(b=>b.textContent.replace('×','').trim()),t('snapshot.all')),
    scoreLabel:t(scoreTitleKey(benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).kind)),
    rows:snapshotRows(selection.rows.map(p=>({
      id:p.id,model:p.model,display:p.display,plan:shortPlan(p),vendor:p.vendor,
      score:scoreText(p),scored:scoreOf(p,state)!=null,fee:p.unmetered?t('row.zero'):money(p.price_usd),color:companyColor(p)
    }))),
    total:selection.rows.length
  };
}
// The card's text twin, which is also its accessible description.
function snapshotTextVersion(model){
  return snapshotText({date:model.date,filterLine:model.line,rows:model.rows,total:model.total,scoreLabel:model.scoreLabel});
}
function drawSnapshot(){
  const canvas=$('#snapshot-canvas');if(!canvas)return;
  const model=snapshotModel(),dpr=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==SNAP_W*dpr){canvas.width=SNAP_W*dpr;canvas.height=SNAP_H*dpr;}
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const token=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const ink=token('--ink'),muted=token('--ink-muted'),rule=token('--rule'),accent=token('--accent');
  const font=(w,s)=>`${w} ${s}px ${token('--display')||'system-ui, sans-serif'}`;
  const measure=text=>ctx.measureText(text).width;
  ctx.fillStyle=token('--ground');ctx.fillRect(0,0,SNAP_W,SNAP_H);
  ctx.textBaseline='alphabetic';
  ctx.fillStyle=ink;ctx.font=font(700,44);ctx.fillText('Token Signal',SNAP_PAD,104);
  ctx.fillStyle=rule;ctx.fillRect(SNAP_PAD,132,1072,1);
  ctx.fillStyle=muted;ctx.font=font(400,21);ctx.fillText(clipToWidth(model.line,measure,1072),SNAP_PAD,172);
  model.rows.forEach((row,index)=>{
    const y=214+index*104;
    ctx.fillStyle=row.color||accent;ctx.fillRect(SNAP_PAD,y+8,4,74);
    ctx.fillStyle=ink;ctx.font=font(620,30);ctx.fillText(clipToWidth(row.display,measure,540),SNAP_PAD+22,y+42);
    ctx.fillStyle=muted;ctx.font=font(400,20);ctx.fillText(clipToWidth(`${row.plan}, ${row.vendor}`,measure,540),SNAP_PAD+22,y+72);
    // Two labelled figures: price and score, never a bare number.
    ctx.textAlign='right';
    ctx.fillStyle=muted;ctx.font=font(400,18);ctx.fillText(t('th.fee'),SNAP_W-SNAP_PAD,y+20);
    ctx.fillStyle=ink;ctx.font=font(620,30);ctx.fillText(row.fee,SNAP_W-SNAP_PAD,y+50);
    if(row.scored!==false&&row.score){
      ctx.fillStyle=muted;ctx.font=font(400,18);ctx.fillText(clipToWidth(model.scoreLabel,measure,240),SNAP_W-SNAP_PAD,y+72);
      ctx.fillStyle=ink;ctx.font=font(400,20);ctx.fillText(row.score,SNAP_W-SNAP_PAD,y+94);
    }
    ctx.textAlign='left';
  });
  ctx.fillStyle=rule;ctx.fillRect(SNAP_PAD,SNAP_H-84,1072,1);
  ctx.fillStyle=muted;ctx.font=font(400,20);
  ctx.fillText(t('snapshot.textFooter',{count:model.total,date:model.date}),SNAP_PAD,SNAP_H-44);
  const alt=$('#snapshot-text');if(alt)alt.textContent=snapshotTextVersion(model);
}
function showSnapshot(){
  modal('snapshot',t('snapshot.open'),`<h2>${esc(t('snapshot.open'))}</h2><canvas id="snapshot-canvas" width="${SNAP_W}" height="${SNAP_H}" role="img" aria-describedby="snapshot-text"></canvas><p id="snapshot-text" class="sr-only"></p><div class="view-actions"><button class="button primary" id="snapshot-copy">${esc(t('snapshot.copy'))}</button><button class="button" id="snapshot-download">${esc(t('snapshot.download'))}</button></div><p class="view-status" id="snapshot-status" role="status"></p>`);
  drawSnapshot();
}
// The failure text goes in a sibling: writing it into the status node would
// delete the readonly input the reader needs to copy from.
async function copySnapshotText(text){
  const status=$('#snapshot-status');if(!status)return;
  try{
    await navigator.clipboard.writeText(text);
    status.textContent=t('snapshot.copied');
  }catch{
    status.innerHTML=`<input class="share-input" id="snapshot-url" readonly aria-label="${esc(t('snapshot.copy'))}" value="${esc(text)}"><span class="muted-note">${esc(t('toast.copyFailed'))}</span>`;
    $('#snapshot-url')?.select();
  }
}
function toast(text){
  clearTimeout(toastTimer);
  $('#toast').hidden=true;$('#modal-status').hidden=true;
  // Native dialogs live above the document, so their feedback must live inside them.
  const target=$('#modal').open?$('#modal-status'):$('#toast');
  target.textContent=text;target.hidden=false;toastTimer=setTimeout(()=>target.hidden=true,4500);
}
function modal(surface,title,html){$('#modal-status').hidden=true;$('#modal').dataset.dialog=surface;if(!$('#modal').open){lastFocus=document.activeElement;lastFocusChart=!!lastFocus?.closest('#scatter,#chart-selection');}const device=$('#footer-device');if(device?.open)device.open=false;$('#modal-content').innerHTML=html;buildNumberFields($('#modal-content'));const heading=$('#modal-content h2');if(heading){heading.id='modal-title';$('#modal').setAttribute('aria-labelledby',heading.id);}$('#modal').showModal();$('#modal').scrollTop=0;$('#close-modal').focus();}
function closeModal(){
  $('#modal').close();
  // A closed <details> keeps its children in the layout in Chromium, so a rect
  // is not proof a control can take focus. Focus may only return to a control
  // that is still reachable, and an opener inside the footer's Device
  // disclosure hands the return to that disclosure's own summary.
  const usable=el=>!!el?.isConnected&&!el.disabled&&el.getClientRects().length>0&&(el.tagName==='SUMMARY'||!el.closest('details:not([open])'));
  const summary=lastFocus?.closest?.('.footer-device')?.querySelector('summary');
  const chartFallback=plot?.byId.get(ix.selected)?.el||$('#chart-labels');
  const target=[lastFocus,summary,lastFocusChart?chartFallback:$('#mobile-filter'),$('#mobile-filter')].map(focusTarget).find(usable);
  target?.focus({preventScroll:true});
}
// Sticky app bar: the 52px row never changes height, so the only scroll signal
// is the 1px bottom rule fading in. 0 at rest (and under 8px of scroll), ramps
// to 1 over the next 24px. --bar-rule is read by styles.css only.
function bindBarRule(){
  const bar=$('#app-bar');
  if(!bar)return;
  let frame=0;
  const paint=()=>{
    frame=0;
    const y=window.scrollY||document.documentElement.scrollTop||0;
    const value=Math.max(0,Math.min(1,(y-8)/24));
    bar.style.setProperty('--bar-rule',value.toFixed(3));
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint);};
  window.addEventListener('scroll',schedule,{passive:true});
  paint();
}
// "Updated <date>": the pricing snapshot date in the active locale. A calendar
// date is formatted in UTC from its own parts, so no viewer can see a shifted
// day (ADR-0007).
function footerDateLabel(value){
  const iso=dateStamp(value,getLang());
  return iso?t('footer.updated',{date:iso}):t('footer.updatedBare');
}
function syncFooterStamp(){
  const stamp=$('#footer-updated');
  if(!stamp||!meta?.pricingDate)return;
  const text=footerDateLabel(meta.pricingDate);
  if(stamp.textContent!==text)stamp.textContent=text;
  const iso=dateOnly(meta.pricingDate);
  if(stamp.getAttribute('datetime')!==iso)stamp.setAttribute('datetime',iso);
}
function syncForm(){const lm=$('#lang-mode');if(lm)lm.value=getLang();for(const el of $('#filter-form').elements){if(!(el.name in state))continue;if(el.type==='checkbox')el.checked=state[el.name];else el.value=state[el.name];}
  // The usage range is in the Tokens panel, outside the form: sync it here.
  const usage=$('#usage');if(usage&&usage.value!==String(state.usage))usage.value=String(state.usage);
  $('#chart-colors').value=state.chartColors;$('#chart-labels').value=state.labels;$('#sort').value=state.sort;$('#show-api').checked=state.api;$('#usage-output').textContent=state.usage+'%';$$('[data-bars]').forEach(b=>{const active=b.dataset.bars===state.bars;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  // Mirror the native state onto the themed surfaces. One call per family, so a
  // new control cannot ship without its visible half.
  syncScoreInputBounds();refreshListboxes();refreshSteppers();syncNumberFields();syncRange();syncSegmented();syncGroupClears();
  syncProviderPicker();}
function updateURL(){const q=queryFor(state);history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);}
// A tour walks the frontier, so it only ends when the ranked set itself moves:
// a presentation change (expand, sort) leaves the same points in the same order.
function apply(patch={},resetPage=true){const prevKey=barsSignature();state={...state,...normalizeFilterValues(patch)};if(barsSignature()!==prevKey)stopTour();syncLanguage();if(resetPage)page=1;if(barsSignature()!==prevKey)barsLimit=5;syncForm();updateURL();render();}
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
    if(boardConfigCache.value){
      try{selection.rows=expandConfigurations(selection.rows,boardConfigCache.value,state.benchmark);}catch{}
    }else{
      // Render best rows now; re-render with expanded rows once the lazy fetch lands.
      // Fetch failure resolves to null and keeps the best-rows fallback.
      loadBoardConfigurations().then(cfg=>{
        if(!cfg)return;
        if(state.configuration!=='all')return;
        if(!BOARD_BENCHMARKS[normalizeBenchmark(state.benchmark)])return;
        try{selection.rows=expandConfigurations(selection.rows,cfg,state.benchmark);}catch{return;}
        render();
      });
    }
  }
  const rows=selection.rows;
  const staleWatch=watchingView?views.watching.filter(id=>!all.some(p=>p.id===id)).length:0;
  const watchNote=$('#watch-note');
  if(watchNote){watchNote.hidden=!watchingView||staleWatch===0;watchNote.textContent=staleWatch>0?tCount('watch.note',staleWatch,{count:staleWatch}):'';}
  page=Math.max(1,Math.min(page,Math.ceil(rows.length/pageSize)||1));
  $('#usage-output').textContent=state.usage+'%';
  syncScoreInputBounds();
  const issues=rangeIssues(state),invalid=new Set(issues.flatMap(issue=>issue.fields));
  $('#filter-validation').textContent=issues.map(issue=>issue.message).join(' ');
  for(const name of ['priceMin','priceMax','scoreMin','scoreMax']){
    const input=$('#filter-form').elements.namedItem(name),active=invalid.has(name);
    if(active)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    describeWith(input,'filter-validation',active);
  }
  syncNumberFields(issues);
  if(issues.length){clearTimeout(resultsTimer);clearResultsStatus();}
  const hasRange=state.scoreMin!==''||state.scoreMax!=='';
  $('#unscored').disabled=hasRange||state.frontier;
  const hint=$('#unscored-hint');
  hint.hidden=!$('#unscored').disabled;
  hint.textContent=hint.hidden?'':t(hasRange&&state.frontier?'unscored.hintBoth':hasRange?'unscored.hintRange':'unscored.hintFrontier');
  describeWith($('#unscored'),'unscored-hint',!hint.hidden);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  $('#benchmark-hint').textContent=(binfo.date?`${binfo.label} (${binfo.date}). `:`${binfo.label}. `)+t('benchmark.hintSuffix');
  syncFooterStamp();renderStats();renderScatter();renderBars();renderTable();renderCompareTray();renderMobileSummary();syncWatchUI();syncBudgetPresets();syncBudgetPresetState();
  $('#active-filters').innerHTML=activeFilterChips().join('');
  syncGroupClears();
  performance.mark('ts-render-end');performance.measure('ts-render','ts-render-start','ts-render-end');
}
// One dataset, one renderer: the strip, the floating card and the phone summary
// are the same four figures from statsFigures(); nothing else computes them.
function statsFigures(){
  const rows=selection.rows;
  const cheapest=[...rows].filter(p=>!p.unmetered).sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  const strongest=[...rows].filter(p=>scoreOf(p,state)!=null).sort((a,b)=>scoreOf(b,state)-scoreOf(a,state)||costOf(a,state)-costOf(b,state))[0];
  const budget=[...rows].sort((a,b)=>a.price_usd-b.price_usd)[0];
  const _kind=benchmarkInfo(meta,state.benchmark).kind;
  return [
    {key:'options',label:t('stats.options'),value:String(rows.length),unit:''},
    {key:'lowestCost',label:t('stats.lowestCost'),value:cheapest?precise(costOf(cheapest,state)):'—',unit:t('stats.perMillion')},
    {key:'highest',label:t(kindKeys(_kind).stats),value:strongest?scoreText(strongest):'—',unit:''},
    {key:'lowestFee',label:t('stats.lowestFee'),value:budget?money(budget.price_usd):'—',unit:t('stats.perMonth')},
  ];
}
function statsMarkup(figures){
  return figures.map(f=>`<div class="stat stat-${f.key}"><span class="stat-label">${esc(f.label)}</span><strong>${esc(f.value)}${f.unit?`<em>${esc(f.unit)}</em>`:''}</strong></div>`).join('');
}
function renderStats(){
  // #stats is the one node both presentations paint into: CSS repositions the
  // same element as a strip or a floating card, so one write feeds both.
  const markup=statsMarkup(statsFigures());
  if($('#stats').innerHTML!==markup)$('#stats').innerHTML=markup;
  // The phone summary's expanded details are the same four figures again.
  const details=$('#mobile-summary-details');
  if(details&&details.innerHTML!==markup)details.innerHTML=markup;
}
function renderMobileSummary(){
  const rows=selection.rows, cheapest=[...rows].filter(p=>!p.unmetered).sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  $('#mobile-summary-line').innerHTML=`<b>${rows.length}</b> ${tCount('summary.count',rows.length)} <span>${t('summary.from',{cost:cheapest?precise(costOf(cheapest,state)):'—'})}</span>`;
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
  if(!points.length){if(fx){fx.stop();fx=null;}scatter.innerHTML=`<div class="chart-empty">${esc(t('chart.empty'))}<small>${esc(t('chart.emptyHint'))}</small></div>`;ix.selected=null;ix.focused=null;renderChartSelection();syncZoomUI();if(focusedId||panelFocus)focusEl($('#chart-labels'));syncTourButton();return;}
  const m=scatterMetrics();
  scatter.style.setProperty('--plot-height',m.H+'px');
  // The plot payload is cached so zoom/pan re-renders reuse it untouched.
  chartCtx={points,scored,binfo,scoreName};
  syncChartDomain(chartDomain(points));
  drawChartPlot(m);
  // A tour holds a list of ids from the previous frontier. If a rail edit moved
  // that frontier, the walk ends rather than stepping through stale ids; if the
  // list is unchanged the current step is simply repainted onto the new plot.
  if(tour.active){
    const fresh=tourFrontier(),same=fresh.length===tour.points.length&&fresh.every((p,i)=>p.id===tour.points[i].id);
    if(same){tour.points=fresh;tour.index=Math.min(tour.index,fresh.length-1);tourPaint();}
    else stopTour();
  }
  syncTourButton();
  // One frame later: the intro's getTotalLength() and 112 animation setups
  // belong to the arrival, not to the render that the chart budget measures.
  requestAnimationFrame(()=>playChartIntro());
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
  // The grab cursor is only honest once a drag can actually move the view.
  $('#scatter')?.classList.toggle('fit',fit);
}
// Draws (or redraws) the plot from chartCtx + chartView: grid, annotations,
// points, label layer and selection state all re-project on every view change.
// `m` (scatterMetrics) is passed by renderScatter, which already measured the
// box — re-reading clientWidth after its own style writes forced a second
// full layout flush inside the measured chart render; zoom/pan callers omit
// it and get a fresh measurement.
// Axis ticks on a 1-2-5 ladder: gridlines that land on numbers a reader can
// count in (0/20/40/60), not quarters of whatever the data happens to span.
// The count is approximate by design — a step that fits the span decides it.
function niceTicks(lo,hi,target=4){
  const span=hi-lo;
  if(!(span>0))return [lo];
  const raw=span/target,mag=Math.pow(10,Math.floor(Math.log10(raw))),norm=raw/mag;
  const step=(norm<=1?1:norm<=2?2:norm<=5?5:10)*mag;
  const out=[];
  for(let v=Math.ceil(lo/step-1e-9)*step;v<=hi+1e-9;v+=step)out.push(+v.toFixed(6));
  return out.length>=2?out:[lo,hi];
}
function drawChartPlot(m=scatterMetrics()){
  const scatter=$('#scatter'),{points,scored,binfo,scoreName}=chartCtx;
  const focusedId=scatter.contains(document.activeElement)&&document.activeElement.dataset?.point?document.activeElement.dataset.point:null;
  const panelFocus=$('#chart-selection').contains(document.activeElement)?document.activeElement.id:null;
  const previousSelection=ix.selected;
  // The ramp belongs to the previous DOM: drop it before the SVG is replaced.
  spot?.reset();
  ix.geometry=null;plot=null;
  const {W,H,L,R,T,B,iw,ih}=m;
  const {x0,x1,y0,y1}=chartView,fit=isChartFit();
  const scoreNameLower=scoreName.toLowerCase();
  const x=n=>L+(Math.log10(n)-x0)/(x1-x0)*iw,y=n=>T+ih-(n-y0)/(y1-y0)*ih;
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(t('chart.scatterAria',{label:binfo.label}))}" aria-describedby="chart-instructions"><defs><clipPath id="plot-clip"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs>`;
  // Fit views keep the historical decade-only grid; a zoomed window falls
  // back to 1-2-5 (and denser) ticks so it never loses its price references.
  for(const t of logTicks(x0,x1,{decadesOnly:fit})){if(!t.label)continue;const xx=x(t.value);svg+=`<text x="${xx}" y="${H-B+18}" text-anchor="middle">${tickLabel(t.value)}</text>`;}
  // Four y gridlines, whatever the score span: the tick count is a reading
  // aid, not a function of the ladder the zoom math uses.
  for(const value of niceTicks(y0,y1,4)){const yy=y(value);svg+=`<line class="grid-line" x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}"/><text x="${L-10}" y="${yy+3}" text-anchor="end">${Math.round(value)}</text>`;}
  svg+=`<text class="axis-label" x="${L}" y="14">${esc(t(scoreTitleKey(binfo.kind)))}</text><text class="axis-label" x="${W/2}" y="${H-7}" text-anchor="middle">${esc(t('chart.axisX'))}</text><text x="${W-R}" y="14" text-anchor="end" class="chart-count">${esc(t('chart.count',{scored:scored.length,unscored:selection.rows.length-scored.length}))}</text>`;
  // Off-scale promotion fence: an unmetered ≈$0 row cannot sit on a log cost
  // axis, so it is fenced off at the plot's low-cost edge with its end date.
  const promos=selection.rows.filter(p=>p.unmetered);
  if(promos.length){
    const promoNames=promos.map(p=>p.display).join(', ');
    const until=promos[0].promo_until?t('chart.promoUntil',{date:promos[0].promo_until}):'';
    svg+=`<g class="promo-fence" aria-hidden="true"><line x1="${L}" y1="${T}" x2="${L}" y2="${H-B}"/><text x="${L+6}" y="${T+13}">≈$0${until}</text><title>${esc(t('chart.promoTitle',{names:promoNames,until}))}</title></g>`;
  }
  // The data layer (frontier line and markers) is clipped to the plot rect: a
  // zoomed or panned window extrapolates mark coordinates, and nothing may
  // paint or hit-test into the axis margins.
  svg+='<g clip-path="url(#plot-clip)">';
  const frontier=selection.frontier.filter(p=>scored.some(q=>q.id===p.id)).sort((a,b)=>costOf(a,state)-costOf(b,state));
  const linePoints=[];let last='';for(const p of frontier){const xy=`${x(costOf(p,state))},${y(scoreOf(p,state))}`;if(last!==xy)linePoints.push(xy);last=xy;}
  if(linePoints.length>1){
    svg+=`<polyline class="frontier-line" points="${linePoints.join(' ')}"/>`;
    // The caption replaces the old dash language: a 10px word seated just above
    // the frontier's expensive end, so the line needs no colour or dashes to
    // say what it is. Position is clamped to the plot so it never leaks out.
    const [ex,ey]=linePoints.at(-1).split(',');
    const cx=Math.min(L+iw-6,Math.max(L+6,Number(ex))),cy=Math.min(T+ih-4,Math.max(T+12,Number(ey)-8));
    svg+=`<text class="frontier-caption" x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="end">${esc(t('chart.frontierLegend'))}</text>`;
  }
  const groups=new Map();for(const p of points){const key=costOf(p,state).toPrecision(7)+'|'+scoreOf(p,state);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
  // Marks closer than a radius overlap, and the one drawn last covers the other's
  // centre, so the buried one is unclickable. Cluster them for the chooser.
  const radiusOf=q=>q.billing==='metered'?5:6;
  const clusters=[];
  for(const group of groups.values()){
    const head=group[0],hx=x(costOf(head,state)),hy=y(scoreOf(head,state)),hr=radiusOf(head);
    const host=clusters.find(c=>Math.hypot(c.xx-hx,c.yy-hy)<Math.max(hr,c.r));
    if(host){host.group.push(...group);host.r=Math.max(host.r,hr);}
    else clusters.push({group:[...group],xx:hx,yy:hy,r:hr});
  }
  const chartPoints=[];let idx=0;
  for(const {group,xx,yy,r} of clusters){
    const p=group[0],api=p.billing==='metered',g=gradeOf(p.id);
    const col=api?'var(--api)':gradeColor(g);
    const members=group.map(q=>({plan:planKey(q),company:q.company}));
    const label=tCount(group.length>1?'point.labelOverlap':'point.label',group.length,{display:p.display,plan:p.plan,scoreName:scoreNameLower,score:scoreText(p),short:binfo.short,cost:precise(costOf(p,state)),count:group.length});
    const gid='split-'+idx++;
    if(state.chartColors==='company')svg+=`<defs><linearGradient id="${gid}" x1="0" x2="1" y1="0" y2="0"><stop offset="50%" stop-color="${esc(companyColor(p))}"/><stop offset="50%" stop-color="${esc(planColor(p))}"/></linearGradient></defs>`;
    const fill=state.chartColors==='company'?`url(#${gid})`:col;
    const stroke=api?'var(--api-stroke)':state.chartColors==='company'?'var(--key-stroke)':col;
    // A stacked point no longer prints its member count: the numeral crowded the
    // mark and the chooser is reachable from the selection panel instead.
    svg+=`<g class="plot-mark"><circle class="point" cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" tabindex="${idx===1?'0':'-1'}" role="button" aria-label="${esc(label)}" aria-pressed="false" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End Space Enter Escape" data-point="${esc(p.id)}" data-plan="${esc(planKey(p))}" data-company="${esc(p.company)}" data-overlap="${group.length}" data-members="${esc(JSON.stringify(members))}"></circle></g>`;
    chartPoints.push({id:p.id,x:xx,y:yy,p,group,label,members,frontier:frontier.some(q=>group.some(g=>g.id===q.id))});
  }
  svg+='</g></svg>';
  scatter.innerHTML=svg+'<div class="label-layer" id="plot-labels" aria-hidden="true"></div>';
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
  startSpotlight();
  ix.restoring=true;
  if(focusedId)focusEl(plot.byId.get(focusedId)?.el||$('#chart-labels'));
  if(panelFocus)focusEl(document.getElementById(panelFocus)||$('#chart-labels'));
  ix.restoring=false;
}
const tickLabel=v=>axisTickLabel(v);

// ---- Chart labels: point-anchored chips placed by a deterministic slot solver ----
// The old engine positioned chips at slotOffset + cursor, re-picked the nearest
// set on every pointermove and integrated spring physics in 1/120s substeps —
// three independent motion sources, which is why the labels bounced. Chips now
// anchor to their own point, the layout is solved only when the labelled set
// changes, and nothing animates at rest.
let fx=null,labelsLocked=false,spot=null;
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
  const floating=state.labels==='floating';
  // Leaving hover mode releases the lock: it only means anything while chips
  // can be pinned, and a stuck aria-pressed="true" with zero chips lies.
  if(!floating&&labelsLocked)labelsLocked=false;
  scatterEl.classList.toggle('floating-labels',floating);
  scatterEl.closest('.scatter-panel')?.classList.toggle('labels-on',floating);
  syncLabelLockUI();
  layer.innerHTML='<svg class="label-lines"></svg>';
  layer.classList.toggle('on',state.labels==='frontier');
  if(!plot||!plot.points.length)return;
  if(state.labels==='frontier')renderFrontierChips(scatterEl,layer);
  else if(floating)fx=startHoverLabels(scatterEl,layer);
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
// Hover labels for a fine pointer. The set is the nearest N to the pointer and
// is recomputed in full on every solve; stability comes from one rule only — a
// newcomer must beat the farthest current member by TIE_PX before it displaces
// it — so near-ties never thrash, but a chip the pointer has left behind cannot
// survive. Re-solving is gated on TRAVEL_PX of movement or DWELL_MS of stillness
// so a solve never runs per animation frame.
function startHoverLabels(scatterEl,layer){
  const lineSvg=layer.querySelector('.label-lines');
  const cap=()=>scatterEl.clientWidth<480?3:5;
  const cards=new Map();
  let cursor=null,locked=labelsLocked,dwell=0,fadeTimer=0,solvedAt=null,labeledIds=[];
  const DWELL_MS=90,TRAVEL_PX=12,MIN_DWELL_PX=8,TIE_PX=8,LEADER_MIN=14;
  const inView=p=>{const b=plot.bounds;return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;};
  const pool=()=>plot?plot.points.filter(p=>p.p.billing!=='metered'&&!p.el.classList.contains('point-dimmed')&&inView(p)):[];
  const localPoint=(cx,cy)=>{const r=scatterEl.getBoundingClientRect();return{x:cx-r.left,y:cy-r.top};};
  // Screen-local positions of every point: one geometry read per solve, not
  // per chip and never per animation frame.
  const localGeometry=()=>{
    const base=scatterEl.getBoundingClientRect(),out=new Map();
    for(const [id,g] of chartGeometry())out.set(id,{x:g.x-base.left,y:g.y-base.top});
    return{base,geo:out};
  };
  // One chip per model name, and the instance kept is the *nearest* one. The
  // de-duplication has to happen after the distance sort: a name can appear on
  // eight plans, and keeping the first in DOM order threw away the point under
  // the pointer in favour of a same-named one on the far side of the plot —
  // which is what made the labelled set read as random.
  const candidates=(geo)=>{
    const list=[];
    for(const tp of pool()){
      const g=geo.get(tp.id);if(!g)continue;
      list.push({id:tp.id,name:tp.p.display,x:g.x,y:g.y,d:Math.hypot(g.x-cursor.x,g.y-cursor.y)});
    }
    list.sort((a,b)=>a.d-b.d||(a.id<b.id?-1:1));
    // The nearest instance of a name wins, unless the instance already carrying
    // that chip is within TIE_PX of it. A name is often on eight plans, and
    // swapping instances on a two-pixel move made the chip hop between two
    // points that read as the same label.
    const shown=new Map();
    for(const [id,c] of cards)if(c.name)shown.set(c.name,id);
    const best=new Map();
    for(const c of list)if(!best.has(c.name))best.set(c.name,c);
    for(const [name,b] of best){
      const prevId=shown.get(name);
      if(!prevId||prevId===b.id)continue;
      const prev=list.find(x=>x.id===prevId);
      if(prev&&prev.d-b.d<TIE_PX)best.set(name,prev);
    }
    return [...best.values()].sort((a,b)=>a.d-b.d||(a.id<b.id?-1:1));
  };
  // The labelled set is the nearest N to the cursor. Current members are seeded
  // in distance order, then the nearest non-members are considered in order; a
  // newcomer displaces the farthest member only when it is TIE_PX closer. That
  // dead band is the whole stability budget: it stops two near-equidistant
  // points from swapping on every pixel, and nothing else. Because `cand` is
  // sorted by distance, the first candidate that fails to displace also ends
  // the scan — no later candidate can be closer.
  const chooseSet=(cand)=>{
    const byId=new Map(cand.map(c=>[c.id,c]));
    const out=[...cards.keys()].filter(id=>byId.has(id)).sort((a,b)=>byId.get(a).d-byId.get(b).d).slice(0,cap());
    for(const c of cand){
      if(out.includes(c.id))continue;
      if(out.length<cap()){out.push(c.id);continue;}
      let worst=0;
      for(let i=1;i<out.length;i++)if(byId.get(out[i]).d>byId.get(out[worst]).d)worst=i;
      if(byId.get(out[worst]).d<=c.d+TIE_PX)break;
      out.splice(worst,1,c.id);
    }
    return out;
  };
  const drawLines=(base)=>{
    for(const c of cards.values()){
      const ax=Math.min(Math.max(c.px,c.x),c.x+c.w),ay=Math.min(Math.max(c.py,c.y),c.y+c.h);
      // A chip already sitting beside its point needs no leader.
      c.path.setAttribute('d',Math.hypot(ax-c.px,ay-c.py)<=LEADER_MIN?'':`M${ax.toFixed(1)} ${ay.toFixed(1)}L${c.px.toFixed(1)} ${c.py.toFixed(1)}`);
    }
    lineSvg.setAttribute('viewBox',`0 0 ${base.width} ${base.height}`);
  };
  const syncLabeled=()=>{
    if(!plot){labeledIds=[];return;}
    const ids=new Set(cards.keys());
    for(const id of labeledIds)if(!ids.has(id))plot.byId.get(id)?.el.classList.remove('point-labeled');
    for(const id of ids){
      const pt=plot.byId.get(id);if(!pt)continue;
      pt.el.classList.add('point-labeled');
      // Moving a node re-parents it, and re-parenting a focused element sends
      // focus to the body: a labelled point that the reader has tabbed to would
      // lose its ring mid-render. The raised mark is a stacking nicety, so a
      // focused mark keeps its place.
      if(pt.mark.parentElement?.lastElementChild!==pt.mark&&document.activeElement!==pt.mark)pt.mark.parentElement?.appendChild(pt.mark);
    }
    labeledIds=[...ids];
  };
  const clearLabeled=()=>{if(plot)for(const id of labeledIds)plot.byId.get(id)?.el.classList.remove('point-labeled');labeledIds=[];};
  const retire=(c)=>{
    c.el.classList.add('chip-out');
    c.path.remove();
    const el=c.el;
    fadeTimer=setTimeout(()=>el.remove(),90);
  };
  // One solve: create/measure/destroy chips, then place each by its own point's
  // slot. Runs only when the labelled set changed — never per pointermove.
  const solve=()=>{
    if(!cursor||!plot)return;
    const {base,geo}=localGeometry();
    const cand=candidates(geo);
    const ids=chooseSet(cand);
    const byId=new Map(cand.map(c=>[c.id,c]));
    const unchanged=ids.length===cards.size&&ids.every(id=>cards.has(id));
    if(unchanged){
      for(const [id,c] of cards){const n=byId.get(id);if(n){c.px=n.x;c.py=n.y;}}
      return;
    }
    solvedAt={...cursor};
    for(const [id,c] of cards){if(!ids.includes(id)){cards.delete(id);retire(c);}}
    for(const id of ids){
      if(cards.has(id))continue;
      const found=byId.get(id);if(!found)continue;
      const el=document.createElement('div');
      el.className='model-chip label-chip';el.textContent=found.name;el.title=found.name;
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('class','label-line');
      layer.append(el);lineSvg.append(path);
      const c={id,name:found.name,el,path,x:found.x,y:found.y,w:el.offsetWidth||120,h:el.offsetHeight||26,px:found.x,py:found.y,slot:''};
      cards.set(id,c);
    }
    for(const [id,c] of cards){const n=byId.get(id);if(n){c.px=n.x;c.py=n.y;}}
    const bounds={x:2,y:2,w:Math.max(10,base.width-4),h:Math.max(10,base.height-4)};
    const anchors=[...cards.values()].map(c=>({id:c.id,x:c.px,y:c.py,w:c.w,h:c.h}));
    const previous=new Map([...cards.values()].filter(c=>c.slot).map(c=>[c.id,c.slot]));
    const boxes=solveLabelSlots(anchors,{gap:8,bounds,obstacles:[...geo].map(([id,g])=>({id,...g})),previous:previous.size?previous:null});
    for(const c of cards.values()){
      const box=boxes.get(c.id);if(!box)continue;
      c.x=Math.min(bounds.x+bounds.w-c.w,Math.max(bounds.x,box.x));
      c.y=Math.min(bounds.y+bounds.h-c.h,Math.max(bounds.y,box.y));
      c.slot=box.slot;
      c.el.style.transform=`translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`;
      c.el.dataset.slot=box.slot;
      c.el.dataset.anchor=`${Math.round(c.px)},${Math.round(c.py)}`;
    }
    drawLines(base);
    syncLabeled();
    layer.classList.toggle('on',cards.size>0);
  };
  const clearAll=()=>{
    clearTimeout(fadeTimer);
    const list=[...cards.values()];
    cards.clear();
    clearLabeled();
    for(const c of list){c.el.classList.add('chip-out');c.path.remove();}
    if(list.length)fadeTimer=setTimeout(()=>{for(const c of list)c.el.remove();},90);
    layer.classList.remove('on');
  };
  // Whether the pointer is currently over the plot: the lock lives in the
  // footer, so unlocking can happen with no cursor anywhere near the marks.
  let inside=false;
  const onMove=e=>{
    inside=true;
    if(!plot||state.labels!=='floating'||e.pointerType==='touch'||locked)return;
    cursor=localPoint(e.clientX,e.clientY);
    if(!cards.size)return solve();
    // Travel can trigger a retarget on its own; otherwise the dwell timer is
    // the only path, so a slow drift never re-solves on arrival.
    clearTimeout(dwell);
    if(!solvedAt)return solve();
    if(Math.hypot(cursor.x-solvedAt.x,cursor.y-solvedAt.y)>=TRAVEL_PX)return solve();
    // A dwell re-solve needs real movement behind it: without this a two-pixel
    // drift re-solved every 90ms and the set churned under a resting hand.
    dwell=setTimeout(()=>{dwell=0;if(solvedAt&&Math.hypot(cursor.x-solvedAt.x,cursor.y-solvedAt.y)>=MIN_DWELL_PX)solve();},DWELL_MS);
  };
  const onLeave=()=>{
    inside=false;
    clearTimeout(dwell);dwell=0;
    if(locked)return;
    // The cursor position survives the leave: the lock lives in the footer, so
    // engaging it means leaving the plot first, and it needs a place to freeze.
    solvedAt=null;
    clearAll();
  };
  const stop=()=>{
    clearTimeout(dwell);dwell=0;clearTimeout(fadeTimer);
    scatterEl.removeEventListener('pointermove',onMove);
    scatterEl.removeEventListener('pointerleave',onLeave);
    for(const c of cards.values()){c.el.remove();c.path.remove();}
    cards.clear();clearLabeled();
    layer.classList.remove('on');
  };
  scatterEl.addEventListener('pointermove',onMove);
  scatterEl.addEventListener('pointerleave',onLeave);
  // Locking freezes the current set; if the pointer has already left the plot
  // (the footer toggle is outside it), the last known cursor rebuilds the set
  // rather than freezing an empty plot.
  const setLocked=v=>{
    locked=v;
    if(v){clearTimeout(dwell);dwell=0;if(!cards.size&&cursor)solve();}
    // Unlocking with the pointer away from the plot used to leave the frozen
    // chips floating over a cursorless chart until the pointer came back.
    else if(!inside)clearAll();
  };
  return {stop,setLocked};
}
// ---- Progressive spotlight: a five-step distance ramp under the hovered plot ----
// Desktop-only hover affordance, and strictly additive: keyboard focus keeps
// its own ring. It never runs while panning, with a point selected, with labels
// locked, or on a coarse pointer, so it can never become the only affordance.
function startSpotlight(){
  const scatterEl=$('#scatter');
  if(!scatterEl||spot)return;
  const fine=matchMedia('(pointer: fine)');
  const coarse=matchMedia('(pointer: coarse)');
  const LIT=['p-lit-0','p-lit-1','p-lit-2','p-lit-3','p-lit-4'];
  const EDGES=[36,70,110,150].map(v=>v*v);
  const bucketOf=d2=>d2<=EDGES[0]?0:d2<=EDGES[1]?1:d2<=EDGES[2]?2:d2<=EDGES[3]?3:4;
  let raf=0,pos=null,nearEl=null;
  // Exactly the four documented off-switches plus the pointer class gate.
  const off=()=>!plot||!fine.matches||coarse.matches||labelsLocked||!!ix.selected||!!panGesture?.moved||scatterEl.classList.contains('panning');
  const clear=()=>{
    if(!plot)return;
    for(const p of plot.points){
      if(p.el.dataset.b===undefined)continue;
      p.el.classList.remove(...LIT);
      delete p.el.dataset.b;
    }
    if(nearEl){nearEl.classList.remove('p-near');nearEl=null;}
  };
  const paint=()=>{
    raf=0;
    const at=pos;pos=null;
    if(!at||off())return;
    const geo=chartGeometry();
    let bestD=Infinity,bestId=null;
    for(const p of plot.points){
      // A dimmed point is filtered out of the reading; its bucket must go too,
      // or the ramp's opacity would outrank .point-dimmed's.
      if(p.el.classList.contains('point-dimmed')){if(p.el.dataset.b!==undefined){p.el.classList.remove(...LIT);delete p.el.dataset.b;}continue;}
      const g=geo.get(p.id);if(!g)continue;
      const d2=(g.x-at.x)**2+(g.y-at.y)**2;
      const b=String(bucketOf(d2));
      // Only changed points are touched: a still pointer writes nothing, and a
      // frame that crosses one radius rewrites one class on the points it moved.
      if(p.el.dataset.b!==b){
        p.el.classList.remove(...LIT);
        p.el.classList.add(LIT[Number(b)]);
        p.el.dataset.b=b;
      }
      if(d2<bestD){bestD=d2;bestId=p.id;}
    }
    const near=bestId?plot.byId.get(bestId).el:null;
    if(near&&near!==nearEl){
      if(nearEl)nearEl.classList.remove('p-near');
      nearEl=near;nearEl.classList.add('p-near');
      // Raised once per nearest-point change, never per frame. While hover
      // chips are shown the label layer owns the stacking order, so leave it
      // alone rather than un-seating a labelled mark.
      const mark=plot.byId.get(bestId)?.mark;
      if(state.labels!=='floating'&&mark?.parentElement&&mark.parentElement.lastElementChild!==mark&&document.activeElement!==mark)mark.parentElement.appendChild(mark);
    }
  };
  const onMove=e=>{
    if(e.pointerType==='touch')return;
    if(off())return;
    pos={x:e.clientX,y:e.clientY};
    if(!raf)raf=requestAnimationFrame(paint);
  };
  const onLeave=()=>{
    if(raf){cancelAnimationFrame(raf);raf=0;}
    pos=null;
    // The 150ms fade is the points' own opacity transition; the classes go now
    // so the ramp unwinds at that rate instead of being cancelled mid-way.
    clear();
  };
  const stop=()=>{
    if(raf)cancelAnimationFrame(raf);raf=0;
    scatterEl.removeEventListener('pointermove',onMove);
    scatterEl.removeEventListener('pointerleave',onLeave);
    clear();
    if(spot===api)spot=null;
  };
  const api={stop,reset:()=>{if(raf){cancelAnimationFrame(raf);raf=0;}pos=null;clear();}};
  scatterEl.addEventListener('pointermove',onMove);
  scatterEl.addEventListener('pointerleave',onLeave);
  spot=api;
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
  if(!point){panel.innerHTML=`<p class="chart-selection-hint">${esc(t('chart.selectionHint'))}</p>`;spot?.reset();return;}
  point.el.classList.add('point-selected');point.el.setAttribute('aria-pressed','true');
  const group=pointGroup(point),row=point.p;
  const measure=scoreLabel(benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).kind);
  const title=group.length>1?tCount('chart.nearTitle',group.length,{count:group.length}):row.display;
  const subtitle=group.length>1?t('chart.nearSubtitle'):`${shortPlan(row)}, ${row.vendor}`;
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
  ix.selected=id;
  // The spotlight's off() switch includes a selection, but `off()` only gates
  // the *next* frame: committing a selection while a ramp is already painted
  // would leave the p-lit-* buckets and the .p-near ring frozen at the
  // pre-click cursor. Reset on both paths so the ramp unwinds the moment a
  // selection is committed, not when the pointer next moves.
  spot?.reset();
  renderChartSelection();
  // A tour owns the live region while it runs: its progress line is the thing a
  // screen reader needs, and the generic "selected" sentence would erase it.
  if(announce&&!tour.active)$('#chart-focus-status').textContent=id?t('chart.focusSelected',{name:plot.byId.get(id).p.display}):t('chart.focusCleared');
}
function clearChartFocus(){cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;selectChart(null);setHover(null);}
// ---- Frontier tour (round 43) ----
const tour={active:false,index:0,points:[]};
function tourFrontier(){
  if(!plot)return [];
  return selection.frontier
    .filter(p=>plot.byId.has(p.id))
    .sort((a,b)=>costOf(a,state)-costOf(b,state));
}
function tourPan(id){
  if(!plot||!chartView)return;
  const view=chartView,dom=plot.dom;
  const cx=costOf(plot.byId.get(id).p,state),cy=scoreOf(plot.byId.get(id).p,state);
  if(cx==null||cy==null)return;
  const lx=Math.log10(cx);
  if(lx>=view.x0&&lx<=view.x1&&cy>=view.y0&&cy<=view.y1)return;
  const spanX=view.x1-view.x0,spanY=view.y1-view.y0;
  const x0=Math.min(Math.max(lx-spanX/2,dom.x0),dom.x1-spanX);
  const y0=Math.min(Math.max(cy-spanY/2,dom.y0),dom.y1-spanY);
  chartView={x0,x1:x0+spanX,y0,y1:y0+spanY};
  drawChartPlot();
}
function tourPaint(){
  const total=tour.points.length;
  if(!total)return;
  tour.index=tourStep(tour.index,0,total);
  const point=tour.points[tour.index];
  // Focus moves only if it was already in the scatter: a control the reader
  // just used must keep it.
  const scatter=$('#scatter'),hadFocus=!!scatter&&scatter.contains(document.activeElement);
  selectChart(point.id);
  tourPan(point.id);
  const info=plot?.byId.get(point.id);
  if(info?.el){
    for(const p of plot.points)p.el.tabIndex=p.id===point.id?0:-1;
    ix.focused=point.id;
    if(hadFocus&&!ix.restoring)info.el.focus({preventScroll:true});
  }
  $('#chart-focus-status').textContent=t('tour.progress',tourProgress(tour.index,total));
}
function syncTourButton(){
  const button=$('#chart-tour');if(!button)return;
  button.disabled=!tourAvailable(tour.active?tour.points.length:tourFrontier().length);
  const label=t(tour.active?'tour.stop':'tour.start');
  button.setAttribute('aria-pressed',String(tour.active));
  button.title=label;
  button.setAttribute('aria-label',label);
  const text=button.querySelector('span');
  if(text)text.textContent=label;else button.textContent=label;
}
function startTour(){
  tour.points=tourFrontier();
  tour.index=0;
  if(!tourAvailable(tour.points.length)){tour.active=false;syncTourButton();return;}
  tour.active=true;
  syncTourButton();
  tourPaint();
}
function stopTour(){
  if(!tour.active)return;
  tour.active=false;
  tour.points=[];
  tour.index=0;
  syncTourButton();
}
function tourStepBy(delta){
  if(!tour.active||!tour.points.length)return;
  const next=tourStep(tour.index,delta,tour.points.length);
  if(next===tour.index)return;
  tour.index=next;
  tourPaint();
}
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
  $('#bars').innerHTML=rows.length?rows.map(p=>`<button class="bar-row" data-detail="${esc(p.id)}" title="${esc(p.display+': '+p.plan)}"><div class="bar-meta"><span class="bar-name">${esc(p.display)} <small>${esc(shortPlan(p))}</small></span><span class="bar-value">${tokens(metric(p))}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(.3,metric(p)/max*100)}%"></div></div></button>`).join(''):`<div class="chart-empty">${emptyMessage}</div>`;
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
  stopTour();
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
    return `<tr class="${chosen.has(cid)?'selected':''}" data-row="${esc(p.id)}"><td><label class="compare-toggle"><input class="compare-checkbox" type="checkbox" data-compare="${esc(cid)}" ${chosen.has(cid)?'checked':''} aria-label="${esc(t('row.compareAria',{name:onPlan}))}"></label></td><td>${String((page-1)*pageSize+i+1).padStart(2,'0')}</td><td><div class="model-cell"><span class="provider-mark" title="${esc(p.logoLabel)}">${p.logo?`<img src="/assets/${esc(p.logo)}" alt="${esc(p.logoLabel)}" width="22" height="22" loading="lazy">`:esc(aliases[p.company]||p.company.slice(0,2))}</span><button class="model-link" data-detail="${esc(p.id)}"><span class="model-name value-${esc(g)}">${esc(p.display)}</span><span class="model-sub">${esc(shortPlan(p))}${flags.map(f=>`<span class="row-flag">${esc(f)}</span>`).join('')}</span></button></div></td><td data-card-label="${esc(cards.score)}"><span class="score-pill ${scoreOf(p,state)==null?'unscored':''}" title="${esc(scoreOf(p,state)==null?(noteOf(p,state)||noScoreTitle):variantOf(p,state)+(estimated(p)?estimatedSuffix:''))}">${matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':''}${scoreText(p)}</span></td><td class="confidence-col" data-card-label="${esc(cards.confidence)}"${conf.differs?` title="${esc(t('row.confidenceDiffers',{value:confidenceLevelLabel(conf.value),allowance:confidenceLevelLabel(p.confidence)}))}"`:''}>${esc(confidenceLevelLabel(conf.value))}${conf.differs?'†':''}</td><td data-card-label="${esc(cards.fee)}"><span class="money">${money(p.price_usd)}<small> ${perMonth}</small></span></td><td data-card-label="${esc(cards.cost)}"><span class="money effective-money">${p.unmetered?t('row.zero'):precise(costOf(p,state))}</span>${p.unmetered&&p.promo_until?`<small class="promo-note">${esc(t('row.promoUntil',{date:p.promo_until}))}</small>`:''}<span class="sr-only">${p.unmetered?`${noFiniteRate}${p.promo_until?esc(t('row.promoPriceUntil',{date:p.promo_until})):''}`:esc(t('row.inSelection',{grade:gradeName(g)}))}</span></td><td class="allowance-col"><span class="allowance-label">${allowanceLabel}</span><span class="allowance-text">${tokens(allowanceOf(p,state))}</span></td><td><div class="row-actions"><button class="row-copy" data-copy-row="${esc(p.id)}" title="${copyTitle}" aria-label="${esc(t('row.copyAria',{name:onPlan}))}">${icon('copy')}</button><button class="watch-toggle${watched?' active':''}" data-watch="${esc(cid)}" aria-pressed="${watched}" title="${watched?watchRemoveTitle:watchAddTitle}" aria-label="${esc(t(watched?'row.watchRemoveAria':'row.watchAddAria',{name:onPlan}))}">${icon('star')}</button><button class="row-arrow" data-detail="${esc(p.id)}" aria-label="${esc(t('row.detailsAria',{name:onPlan}))}">${icon('chevron')}</button></div></td></tr>`;
  }).join('');
  const empty=rows.length===0;
  $('#empty-state').hidden=!empty;$('.table-scroll').hidden=empty;
  if(empty)$('#empty-text').textContent=rangeError(state)||t(state.intro?'empty.intro':'empty.wide');
  $('#page-label').textContent=rows.length?tCount('page.range',rows.length,{from:(page-1)*pageSize+1,to:Math.min(page*pageSize,rows.length),count:rows.length}):t('page.matching');
  $('#page-number').textContent=`${page} / ${Math.max(1,Math.ceil(rows.length/pageSize))}`;
  $('#prev').disabled=page===1;$('#next').disabled=page*pageSize>=rows.length;const exportBtn=$('#export');if(exportBtn)exportBtn.disabled=!rows.length;
  performance.mark('ts-ranking-end');performance.measure('ts-ranking-render','ts-ranking-start','ts-ranking-end');
}
function chosenRows(){return all.filter(p=>chosen.has(p.id));}
function renderCompareTray(){const ps=chosenRows();$('#compare-tray').hidden=!ps.length;$('#compare-count').textContent=ps.length;$('#open-compare').disabled=ps.length<1;$('#compare-chips').innerHTML=ps.map(p=>`<span class="compare-chip"><span>${esc(p.display)}</span> <span>${esc(shortPlan(p))}</span> <button data-remove="${esc(p.id)}" aria-label="${esc(t('compare.chipRemove',{name:t('row.onPlan',{model:p.display,plan:p.plan})}))}">×</button></span>`).join('');}
function syncComparison(){
  // Update existing rows so keyboard focus and dialog return targets survive.
  $$('.compare-checkbox').forEach(el=>{el.checked=chosen.has(el.dataset.compare);el.closest('tr').classList.toggle('selected',el.checked);});
  const removedFocus=$('#compare-tray').contains(document.activeElement);
  renderCompareTray();
  if(removedFocus&&!$('#modal').open){
    const target=$('#compare-chips button')||$('.compare-checkbox')||$('#sort');
    focusEl(target);
  }
}
function toggleCompare(id){if(chosen.has(id))chosen.delete(id);else if(chosen.size<3)chosen.add(id);else toast(t('compare.max'));syncComparison();}
// ---- Usage simulator (round 43) ----
// Session-only: survives reopening the dialog, never enters the URL or storage.
let simTokens=10;
function simReadout(p){
  const allowance=simAllowance(allowanceOf(p,state));
  // A metered API includes nothing: every token is billed at its rate.
  const included=p.billing==='metered'?0:(allowance.finite?allowance.millions:null);
  const spend=simSpend(p.price_usd||0,costOf(p,state),simTokens,included);
  const lines=[t('sim.readout',{spend:money(spend),tokens:displayNumber(simTokens,{maximumFractionDigits:1})})];
  if(p.billing==='metered'||!allowance.finite)return lines.join('\n');
  lines.push(t(simExceeds(simTokens,allowance.millions)?'sim.exceeds':'sim.covered',{allowance:tokens(allowance.millions*1e6)}));
  return lines.join('\n');
}
function simSection(p){
  return `<section class="dialog-section" id="detail-sim" data-dialog-section="sim"><h3>${esc(t('sim.title'))}</h3><div class="sim-row"><label for="sim-tokens">${esc(t('sim.tokensLabel'))}</label><input id="sim-tokens" type="number" inputmode="decimal" min="0.1" max="1000" step="0.1" value="${simTokens}" autocomplete="off"></div><p class="sim-readout" id="sim-readout" role="status" aria-live="polite"></p></section>`;
}
function syncSimulator(p){
  const output=$('#sim-readout');if(!output)return;
  output.textContent=simReadout(p);
}
function bindSimulator(p){
  const input=$('#sim-tokens');if(!input)return;
  const clamp=value=>{
    const n=Number(value);
    if(!Number.isFinite(n)||n<=0)return simTokens;
    return Math.min(1000,Math.max(0.1,Math.round(n*10)/10));
  };
  input.addEventListener('input',()=>{
    if(input.value===''){syncSimulator(p);return;}
    simTokens=clamp(input.value);
    syncSimulator(p);
  });
  // Pin the clamped value back into the box, so the number shown is the one used.
  input.addEventListener('change',()=>{simTokens=clamp(input.value);if(String(simTokens)!==input.value)input.value=String(simTokens);syncSimulator(p);});
  syncSimulator(p);
}
function showPoint(id){
  const p=rowFor(id);if(!p)return;
  const point=plot?.byId.get(id),groups=point?pointGroup(point):[p];
  if(groups.length<2){showDetail(id);return;}
  modal('detail','',`<h2>${esc(tCount('chart.overlapTitle',groups.length,{count:groups.length}))}</h2><p>${esc(t('chart.overlapSubtitle'))}</p><div class="overlap-list">${groups.map(q=>`<button class="button" data-detail="${esc(q.id)}"><i style="background:${esc(planColor(q))}"></i><span>${esc(q.display)}<small>${esc(q.plan)}: ${precise(costOf(q,state))} / 1M</small></span></button>`).join('')}</div>`);
}
function showDetail(id){
  const p=rowFor(id);if(!p)return;
  const sc=scoreOf(p,state),variant=variantOf(p,state),cid=canonicalId(p.id);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const same=[...selection.rows,...(state.api?getApiRows():[])].filter(q=>q.id!==p.id&&costOf(q,state).toPrecision(7)===costOf(p,state).toPrecision(7)&&scoreOf(q,state)===sc);
  const conds=conditionsFor(p);
  modal('detail',p.vendor,`<h2>${esc(p.display)}</h2><p>${esc(p.plan)}${p.scenario?esc(t('detail.scenarioSuffix',{scenario:scenarioLocal(p.scenario)})):''}</p><div class="detail-badges"><span class="badge">${esc(t('detail.allowanceConfidence',{level:confidenceLevelLabel(p.confidence)}))}</span>${conds.map(c=>`<span class="badge${c.id==='existing'||c.id==='data-sharing'?' warning':''}">${esc(c.label)}</span>`).join('')}${estimated(p)?`<span class="badge warning">${esc(t('detail.scoreBadgeEstimated'))}</span>`:''}${selection.frontier.some(q=>q.id===cid)?`<span class="badge">${esc(t('detail.onFrontier'))}</span>`:''}</div><div class="detail-grid"><div class="detail-stat"><span>${esc(t(p.offer?.billingCycle==='annual'?'detail.monthlyEquivalent':'detail.monthlyFee'))}</span><strong>${money(p.price_usd)}</strong><small>${esc(p.billing==='metered'?t('detail.meteredRef'):p.offer?.billingCycle==='annual'?t('detail.usdMonthAnnual'):t('detail.usdMonth'))}</small></div><div class="detail-stat"><span>${esc(t(p.unmetered?'detail.tokenRate':'detail.effectiveCost'))}</span><strong>${p.unmetered?esc(t('row.unmetered')):precise(costOf(p,state))}</strong><small>${esc(p.unmetered?t('detail.noFiniteAllowance'):t('detail.usdPerMillion')+(p.billing==='metered'?t('detail.metered'):t('detail.usageSuffix',{usage:state.usage})))}</small></div><div class="detail-stat"><span>${esc(scoreLabel(binfo.kind))}</span><strong>${scoreText(p)}</strong><small>${esc(binfo.short)}${matchOf(p,state)==='alias'&&sc!=null?esc(t('detail.inferredAliasSuffix')):''}</small></div></div>${simSection(p)}${p.billing==='subscription'&&!p.unmetered?`<div class="formula">${esc(t('detail.formula',{fee:money(p.price_usd),tokens:tokens(allowanceOf(p,state)),cost:precise(costOf(p,state))}))}</div><p>${t('detail.estimatedAllowance',{tokens:tokens(p.allowance),period:periodLabel(p.allowancePeriod),usage:state.usage,used:tokens(allowanceOf(p,state))})}</p>`:''}<h3>${esc(t('detail.benchmarkMatch'))}</h3><p>${sc==null?esc(noteOf(p,state)||t('detail.noVerifiedScore')):`${esc(variant)}${estimated(p)?esc(t('detail.estimatedMark')):''}.`} ${sc==null?'':esc(noteOf(p,state))} ${esc(t('detail.scoresApply'))}</p><h3>${esc(t('detail.allowanceBasis'))}</h3><div class="detail-note">${detailNotes(p,meta).map(n=>`<p>${esc(n)}</p>`).join('')||`<p>${esc(t('detail.sourceAllowance'))}</p>`}</div><h3>${esc(t('detail.adoptionEvidence'))}</h3><div class="evidence-box" id="detail-evidence" data-evidence-id="${esc(cid)}"><p class="muted-note">${esc(t('detail.evidenceLoading'))}</p></div>${same.length?`<h3>${esc(t('detail.alsoAt'))}</h3><p>${same.map(q=>`<button class="text-button" data-detail="${esc(q.id)}"><span>${esc(q.plan)}</span> <span>${esc(q.display)}</span> ${icon('arrow','mini')}</button>`).join('<br>')}</p>`:''}<div class="detail-actions">${p.billing==='subscription'?`<button class="button primary" data-toggle-detail="${esc(cid)}">${esc(t(chosen.has(cid)?'detail.removeCompare':'detail.addCompare'))}</button>`:''}<a class="button" href="${SOURCE_REPO}/blob/${esc(meta.commit)}/data/adopted.csv" target="_blank" rel="noopener noreferrer">${esc(t('detail.viewSource'))} ${icon('arrow')}</a><a href="${esc(sourceOf(p,state,meta))}" target="_blank" rel="noopener noreferrer">${esc(t('detail.benchmarkSource'))} ${icon('arrow','mini')}</a></div>`);
  renderDetailEvidence(cid);
  bindSimulator(p);
}
// Adoption evidence for the detail modal comes from the pinned downloads pack
// (data/downloads/adopted.json, generated by scripts/generate-downloads.mjs and
// precached by the service worker). It is fetched at most once, never from a
// live upstream request; the standalone edition and failed fetches degrade to
// a note instead of dead links, and a late response never paints over a newer
// modal because the target box carries the id it was rendered for.
function loadEvidence(){
  return memoFetch('adopted-evidence',()=>fetch('/data/downloads/adopted.json',{cache:'no-store'})
    .then(r=>{if(!r.ok)throw new Error('evidence '+r.status);return r.json();}));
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
  const ps=chosenRows();if(!ps.length){toast(t('toast.exportCompareNone'));return;}
  downloadBlob(new Blob(['\ufeff'+csvFor(ps,state,meta)],{type:'text/csv;charset=utf-8;'}),`token-signal-compare-${meta.pricingDate}.csv`);
  toast(tCount('toast.exportCompare',ps.length,{count:ps.length}));
}
function showCompare(){
  const ps=chosenRows();
  if(!ps.length){modal('compare',t('compare.title'),`<h2>${esc(t('compare.title'))}</h2><p>${esc(t('compare.none'))}</p>`);return;}
  if(ps.length===1){modal('compare',t('compare.title'),`<h2>${esc(t('compare.title'))}</h2><p>${t('compare.one',{name:esc(ps[0].display),plan:esc(ps[0].plan)})}</p><div class="compare-export-row"><button class="button" id="compare-export">${esc(t('compare.exportCsv'))}</button></div>`);return;}
  const minCost=Math.min(...ps.filter(p=>!p.unmetered).map(p=>costOf(p,state))),minFee=Math.min(...ps.map(p=>p.price_usd)),maxScore=Math.max(...ps.map(p=>scoreOf(p,state)??-Infinity)),maxAllowance=Math.max(0,...ps.filter(p=>!p.unmetered).map(p=>allowanceOf(p,state)));
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const row=(title,fn,best)=>`<tr><td>${title}</td>${ps.map(p=>`<td class="${best?.(p)?'best-cell':''}">${fn(p)}</td>`).join('')}</tr>`;
  modal('compare',t('compare.title'),`<h2>${esc(t('compare.title'))}</h2><p>${esc(t('compare.blurb'))}</p><div class="compare-scroll"><table class="compare-table"><caption>${esc(t('compare.caption',{label:binfo.label,usage:state.usage}))}</caption><thead><tr><th>${esc(t('compare.yourOptions'))}</th>${ps.map(p=>`<th>${esc(p.display)}<small>${esc(p.plan)}${p.scenario?`: ${esc(scenarioLocal(p.scenario))}`:''}</small></th>`).join('')}</tr></thead><tbody>${row(t('compare.monthlyFee'),p=>money(p.price_usd),p=>p.price_usd===minFee)}${row(t('compare.effective'),p=>p.unmetered?t('row.unmetered'):precise(costOf(p,state)),p=>!p.unmetered&&Math.abs(costOf(p,state)-minCost)<1e-10)}${row(scoreLabel(binfo.kind),p=>(matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':'')+scoreText(p)+' ('+binfo.short+')',p=>scoreOf(p,state)!=null&&scoreOf(p,state)===maxScore)}${row(t('compare.usableTokens'),p=>tokens(allowanceOf(p,state)),p=>!p.unmetered&&allowanceOf(p,state)===maxAllowance)}${row(t('compare.allowancePeriod'),p=>esc(periodLabel(p.allowancePeriod)))}${row(t('compare.workloadBasis'),p=>esc(workloadBasis(p)))}${row(t('compare.evidenceDate'),p=>esc(p.data_date||t('compare.notSupplied')))}${row(t('compare.billingTerms'),p=>p.offer?.billingCycle==='annual'?esc(t('compare.upfrontAnnual',{currency:p.offer.upfrontCurrency,price:usdLabel(p.offer.upfrontPrice)})):t('compare.monthly'))}${row(t('compare.tokensPerDollar'),p=>tokens(1e6/costOf(p,state)))}${row(t('compare.allowanceConfidence'),p=>esc(confidenceLevelLabel(p.confidence)))}${row(t('compare.testedVariant'),p=>`<p>${esc(variantOf(p,state)||t('compare.noScore'))}</p>`)}${row(t('compare.offerConditions'),p=>{const c=conditionsFor(p);return c.length?esc(c.map(x=>x.label).join('; ')):t('compare.currentOffer');})}${row(t('compare.glmScenario'),p=>esc(p.scenario?scenarioLocal(p.scenario):'—'))}</tbody></table></div><div class="compare-export-row"><button class="button" id="compare-export">${esc(t('compare.exportCsv'))}</button></div><div class="detail-note"><p>${esc(t('compare.note'))}</p></div>`);
}
function showMethod(focus=''){
  const bm=meta.benchmarks||{},bDefault=bm[normalizeBenchmark(defaults.benchmark)],b501=bm['aa-intelligence-5.0.1'],b50=bm['aa-intelligence-5.0'],b432=bm['aa-intelligence-4.3.2'],b43=bm['aa-intelligence-4.3'],b42=bm['aa-intelligence-4.2'];
  // Prices & eligibility is a section of this dialog, not a second surface
  // (plan v2 §8.7): the audit is methodology, so it reads with the formula.
  const audit=pricingAuditFor(meta);
  const pricingSection=`<section class="dialog-section" id="method-pricing" data-dialog-section="pricing"><h3>${esc(t('pricing.title'))}</h3><p>${esc(t('pricing.snapshot',{date:meta.pricingDate,checkedAt:audit.checkedAt}))}</p><h4>${esc(t('pricing.glmTitle'))}</h4><p>${t('pricing.glmBody',{legacy:esc(audit.source),global:esc(audit.globalSource)})}</p><p>${esc(t('pricing.glmScenarios'))}</p><h4>${esc(t('pricing.billingTitle'))}</h4><p>${esc(t('pricing.billingBody'))}</p><h4>${esc(t('pricing.otherTitle'))}</h4><p>${esc(t('pricing.otherBody'))}</p></section>`;
  modal('methodology',t('method.title'),`<h2>${esc(t('method.title'))}</h2><p>${esc(t('method.intro'))}</p>${dialogNav(t('method.title'),[['overview',t('method.title')],['pricing',t('pricing.title')]])}<div id="method-overview" data-dialog-section="overview"><div class="formula">${esc(t('method.formula'))}</div><div class="method-grid"><div class="method-box"><h3>${esc(t('method.valueColorsTitle'))}</h3><p>${esc(t('method.valueColorsBody'))}</p></div><div class="method-box"><h3>${esc(t('method.scoresTitle'))}</h3><p>${t('method.scoresBody',{version:bDefault?.version||'',datePart:bDefault?.date?esc(t('method.scoresDate',{date:bDefault.date})):''})}</p></div><div class="method-box"><h3>${esc(t('method.tokenTitle'))}</h3><p>${esc(t('method.tokenBody'))}</p></div><div class="method-box"><h3>${esc(t('method.frontierTitle'))}</h3><p>${esc(t('method.frontierBody'))}</p></div><div class="method-box"><h3>${esc(t('method.floorTitle'))}</h3><p>${esc(t('method.floorBody'))}</p></div><div class="method-box"><h3>${esc(t('method.offerTitle'))}</h3><p>${t('method.offerBody')}</p></div></div></div>${pricingSection}<h3>${esc(t('method.provenanceTitle'))}</h3><p>${t('method.provenance',{date:timeHTML(meta.pricingDate,meta.pricingDate),subs:all.filter(p=>p.billing==='subscription').length,apis:all.filter(p=>p.billing==='metered').length,commitUrl:SOURCE_REPO+'/commit/'+esc(meta.commit),commit:esc(meta.commit.slice(0,7)),retrieved:timeHTML(meta.retrievedAt,dateOnly(meta.retrievedAt)||t('method.notRecorded')),integrity:integrity?esc(t('method.integrityVerified',{hash:integrity.points})):esc(t('method.integrityNone')),previous:meta.previousPricing?esc(`${(meta.previousPricing.commit||'').slice(0,7)} (${(meta.previousPricing.pricingDate||'')})`):esc(t('method.previousNone')),v502date:esc(bDefault?.date||''),v502count:meta.aaCatalogueV502Count||'',v501date:esc(b501?.date||''),v501count:meta.aaCatalogueV501Count||'',v50date:esc(b50?.date||''),v50count:meta.aaCatalogueV5Count||'',v432date:esc(b432?.date||''),v432count:meta.aaCatalogueV432Count||'',v43date:esc(b43?.date||''),v43count:meta.aaCatalogueV43Count||'',v42date:esc(b42?.date||meta.aaDate||''),v42count:meta.aaCatalogueV42Count||meta.aaCatalogueCount,valsDate:esc(meta.valsDate||'')})}</p><p>${esc(t('method.refreshBody'))}</p><h3>${esc(t('method.archiveTitle'))}</h3><p>${esc(t('method.archiveBody'))}</p><h3>${esc(t('method.sourcesTitle'))}</h3><p class="source-links"><a href="${SOURCE_REPO}" target="_blank" rel="noopener noreferrer">${esc(t('method.realApi'))}</a><a href="${meta.aaUrl}" target="_blank" rel="noopener noreferrer">${esc(t('footer.aa'))}</a><a href="https://www.vals.ai/benchmarks" target="_blank" rel="noopener noreferrer">${esc(t('footer.vals'))}</a><a href="${SOURCE_REPO}/blob/${esc(meta.commit)}/SOURCES.md" target="_blank" rel="noopener noreferrer">${esc(t('method.attribution'))}</a></p><p>${esc(t('method.apiNote'))}</p>`);
  if(focus)jumpTo(focus);
}
async function refreshPricing(){
  // Keep the label and the button box constant during refresh: spin the icon
  // and expose busy state instead of swapping in the longer "Refreshing…"
  // text, which grew every toolbar button and clipped.
  const b=$('#refresh');b.disabled=true;b.classList.add('is-busy');b.setAttribute('aria-busy','true');
  let prev;
  try{
    const r=await fetch('https://api.github.com/repos/Fei2411/real-api-pricing/commits/main',{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!r.ok)throw new Error('GitHub unavailable');
    const c=await r.json();if(!/^[a-f0-9]{40}$/.test(c.sha))throw new Error('Invalid source revision');
    const res=await fetch(`https://raw.githubusercontent.com/Fei2411/real-api-pricing/${c.sha}/derived/points.json`,{signal:AbortSignal.timeout(15000),cache:'no-store'});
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
    toast(tCount('toast.refreshDone',all.length,{count:all.length,date:meta.pricingDate}));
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
  const summary=$('#provider-label')||$('#provider');
  if(summary)summary.textContent=!list.length?t('provider.all'):list.length===1?list[0]:tCount('filter.providers',list.length,{count:list.length});
  // The provider picker is a <details>, not a listbox, so its per-field clear
  // is the sibling button the rail markup carries.
  const clear=$('[data-clear-field="provider"]');
  if(clear)clear.hidden=!list.length;
}
// One preset row: the three editable ≤$N chips and the ≥$100 floor share a
// single segmented control reading the same price state the field owns.
function syncBudgetPresets(){
  const values=views.budgets&&views.budgets.length===3?views.budgets:BUDGET_DEFAULTS;
  $$('[data-budget]').forEach((b,i)=>{const v=values[i];b.dataset.budget=String(v);b.textContent=t('budget.preset',{value:v});});
  const premium=$('[data-budget-min]');
  if(premium){premium.dataset.budgetMin='100';premium.textContent=t('budget.premium',{value:'100'});}
}
function syncBudgetPresetState(){
  const rows=$$('[data-budget],[data-budget-min]');
  for(const b of rows){
    const active=b.dataset.budgetMin
      ?String(state.priceMin)===b.dataset.budgetMin&&state.priceMin!==''
      :String(state.priceMax)===b.dataset.budget&&state.priceMin==='';
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(active));
  }
}
function activeFilterChips(){
  const chips=[],add=(key,label)=>chips.push(`<button class="chip filter-chip segmented-item" data-clear-filter="${key}">${esc(label)} <span aria-hidden="true">×</span></button>`);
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
  // The chips that SET feeBand are gone; the state and its share-URL chip stay,
  // because a link that carries a band must say so and offer a way out.
  if(state.feeBand!=='all')add('feeBand',t('filter.feeBand',{band:feeBandLabel(state.feeBand)}));
  if(legendFilter)chips.push(`<button class="chip filter-chip segmented-item" data-clear-legend>${esc(t('filter.legend',{label:legendFilter.label}))} <span aria-hidden="true">×</span></button>`);
  return chips;
}
// Budget presets are stored inside the views record (views.js `budgets`), so
// they are a section of the Views panel rather than a dialog of their own. The
// old entry point survives as a jump into that section.
function showBudgets(){return showViews('budgets');}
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
// The build revision makes "which release is this tab running?" answerable
// from the page itself — the same string the receipt records.
function offlineSection(){
  const buildLine=meta?.commit?t('offline.build',{commit:meta.commit.slice(0,7)}):'';
  return `<section class="dialog-section" id="device-offline" data-dialog-section="offline"><h3>${esc(t('offline.title'))}</h3><p id="offline-status">${esc(offlineStatusText())}</p><p>${esc(t('offline.body'))}</p>${buildLine?`<p class="muted-note" id="offline-build">${esc(buildLine)}</p>`:''}<div class="view-actions"><button class="button primary" id="sw-update">${esc(t('offline.check'))}</button><button class="button danger" id="sw-clear">${esc(t('offline.clear'))}</button></div><p class="view-status" id="offline-note" role="status"></p></section>`;
}
function syncOnlineState(){
  const off=!navigator.onLine,refresh=$('#refresh');
  if(refresh){refresh.disabled=off;refresh.title=off?t('offline.refreshTitle'):'';}
}
// One Clear in the header plus one per group; the eight per-section Reset
// buttons are gone. A group clear resets only the state its controls own.
const GROUP_DEFAULTS={budget:{priceMin:'',priceMax:''},models:{q:'',provider:'all'},scores:{benchmark:defaults.benchmark,scoreMin:'',scoreMax:'',configuration:'best',unscored:true,frontier:false},more:{confidence:'all',scenario:'midpoint',special:false,intro:false,unique:false}};
function groupDirty(key){
  const patch=GROUP_DEFAULTS[key];
  if(!patch)return false;
  return Object.entries(patch).some(([field,value])=>String(state[field])!==String(value));
}
function syncGroupClears(){
  for(const b of $$('[data-clear-group]'))b.hidden=!groupDirty(b.dataset.clearGroup);
}
function clearGroup(key){
  const patch=GROUP_DEFAULTS[key];
  if(!patch)return;
  apply({...patch});
  announceResults();
}
async function copyShareUrl(url,statusEl){
  // On failure the readonly input is the fallback, so the notice goes beside it:
  // writing statusEl.textContent here would delete the input itself.
  const fail=()=>{if(statusEl)statusEl.innerHTML=`<input class="share-input" id="share-url" readonly aria-label="${esc(t('share.urlAria'))}" value="${esc(url)}"><span class="muted-note">${esc(t('toast.copyFailed'))}</span>`;else modal('share',t('share.modalTitle'),`<h2>${esc(t('share.modalHeading'))}</h2><p>${esc(t('share.modalBody'))}</p><input class="share-input" id="share-url" readonly aria-label="${esc(t('share.urlAria'))}" value="${esc(url)}">`);$('#share-url')?.select();};
  try{await navigator.clipboard.writeText(url);}
  catch{fail();return false;}
  if(statusEl)statusEl.textContent=t('toast.linkCopiedDevice');else toast(t('toast.viewLinkCopied'));
  return true;
}
function share(){
  const url=location.href;
  if(url.length>8000){modal('share',t('share.modalTitle'),`<h2>${esc(t('share.tooLargeTitle'))}</h2><p>${esc(t('share.tooLarge',{length:url.length}))}</p><div class="view-actions"><button class="button primary" id="share-export">${esc(t('share.exportView'))}</button></div><p class="view-status" id="share-status" role="status"></p>`);return;}
  if(views.watching.length||watchingView){modal('share',t('share.modalTitle'),`<h2>${esc(t('share.watchTitle'))}</h2><p>${esc(t('share.watchBody'))}</p><div class="view-actions"><button class="button primary" id="share-filters">${esc(t('share.copyFilters'))}</button><button class="button" id="share-watchlist">${esc(t('share.exportWatchlist'))}</button></div><p class="view-status" id="share-status" role="status"></p>`);return;}
  copyShareUrl(url,null);
}
function exportCSV(){downloadBlob(new Blob(['\ufeff'+csvFor(selection.rows,state,meta)],{type:'text/csv;charset=utf-8;'}),`token-signal-${meta.pricingDate}-${normalizeBenchmark(state.benchmark)}.csv`);toast(tCount('toast.exportCsv',selection.rows.length,{count:selection.rows.length}));}
// Built-in views: the filter sets that used to be header chips, now listed at
// the top of the Views dialog (BUILTIN_VIEWS in views.js). They are not device
// records: nothing is stored, renamed or deleted. Applying one resets the data
// filters to defaults and then merges the view's own patch, exactly as the chips
// did — the view preferences (benchmark, usage, bars measure, chart colours,
// label mode, expanded chart, fee band, language) ride along untouched.
function builtinActive(id){
  if(id==='watching')return !!watchingView;
  if(id==='all')return !watchingView&&!state.q&&!state.priceMax&&!state.priceMin&&!state.scoreMin&&!state.scoreMax&&!state.frontier&&!state.intro&&!state.special&&!state.unique&&state.unscored&&state.confidence==='all'&&state.scenario==='midpoint'&&state.sort==='value'&&state.provider==='all'&&state.configuration==='best';
  if(id==='budget20')return String(state.priceMax)==='20'&&state.priceMin==='';
  if(id==='premium')return String(state.priceMin)==='100'&&state.priceMax==='';
  if(id==='intelligence'){const th=benchmarkInfo(meta,state.benchmark).threshold;return th!=null&&String(state.scoreMin)===String(th);}
  if(id==='frontier')return !!state.frontier;
  return false;
}
function applyBuiltinView(id){
  const view=BUILTIN_VIEWS.find(v=>v.id===id);
  if(!view)return;
  // Watchlist is a toggle, exactly as its chip was: pressing it while it is
  // already showing returns to the full ranking without touching filters.
  if(view.watching){watchingView=!watchingView;apply({},false);closeModal();announceResults(0);return;}
  watchingView=false;
  const patch={...defaults,benchmark:state.benchmark,usage:state.usage,api:state.api,bars:state.bars,chartColors:state.chartColors,labels:state.labels,expanded:state.expanded,feeBand:state.feeBand,lang:state.lang,...view.patch};
  if(view.threshold){const threshold=benchmarkInfo(meta,state.benchmark).threshold;patch.scoreMin=threshold!=null?String(threshold):'';}
  barsLimit=5;apply(patch);closeModal();announceResults();
}
function persistViews(){try{views=saveStore(localStorage,views);return true;}catch{  toast(t('toast.viewsStored'));return false;}}
// The ranking row's star is the watchlist's only control (plan v2 §8.8): the
// header chip and the detail-dialog button that repeated it are gone, so the
// list can no longer disagree with itself.
function syncWatchUI(){
  for(const b of $$('[data-watch]')){const on=views.watching.includes(b.dataset.watch);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}
}
// ---- Control system --------------------------------------------------------
// One themed language for every control: a listbox that replaces each native
// <select> on the visible surface, a number field with steppers, one segmented
// control, a filled range and a square checkbox. Each native select stays in
// the DOM as a visually hidden fallback (its value, options, i18n
// re-translation and change event keep working), so no filter path changes.
const LISTBOX_GAP=4,LISTBOX_VIEWPAD=8;
let listboxOpen=null,listboxTypeahead='',listboxTypeaheadAt=0,listboxSeq=0,tooltipEl=null;
function labelFor(el){
  if(el.id){
    const by=document.querySelector(`label[for="${el.id}"]`);
    if(by)return by;
  }
  return el.closest('label');
}
function labelCaption(el){
  const label=labelFor(el);
  if(!label)return '';
  return [...label.childNodes].filter(n=>n!==el&&!n.classList?.contains('listbox')).map(n=>n.textContent).join('').trim();
}
function listboxSignature(sel){
  return [...sel.children].map(node=>node.tagName==='OPTGROUP'
    ?`g:${node.label}:${[...node.children].map(option=>option.textContent).join('|')}`
    :`o:${node.textContent}`).join('~');
}
function listboxRows(popup){return [...popup.querySelectorAll('.listbox-option')];}
function listboxOptionRow(sel,option){
  const row=document.createElement('li');
  row.className='listbox-option';
  row.setAttribute('role','option');
  row.id=`${sel.id}-opt-${option.value.replace(/[^\w-]/g,'_')}`;
  row.dataset.value=option.value;
  const mark=document.createElement('span');
  mark.className='listbox-mark';
  mark.setAttribute('aria-hidden','true');
  const text=document.createElement('span');
  text.className='listbox-option-label';
  text.textContent=option.textContent.trim();
  row.append(mark,text);
  return row;
}
function listboxOptionRows(sel){
  const rows=[];
  for(const node of sel.children){
    if(node.tagName==='OPTGROUP'){
      if(!node.children.length)continue;
      const head=document.createElement('li');
      head.className='listbox-group';
      head.setAttribute('role','presentation');
      head.textContent=node.label;
      rows.push(head);
      for(const option of node.children)rows.push(listboxOptionRow(sel,option));
    }else if(node.tagName==='OPTION'){
      rows.push(listboxOptionRow(sel,node));
    }
  }
  return rows;
}
function buildListbox(sel){
  if(sel.dataset.listbox)return;
  if(!sel.id)sel.id=`ts-select-${++listboxSeq}`;
  sel.dataset.listbox='1';
  const id=sel.id;
  const wrapper=document.createElement('div');
  wrapper.className='listbox';
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='listbox-trigger';
  trigger.id=`${id}-trigger`;
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls',`${id}-popup`);
  const label=labelFor(sel);
  // Read the label's own text before the wrapper is inserted inside it: after
  // that, label.textContent contains the entire popup, which is how five of
  // these triggers came to be named after their own option list.
  const labelText=label?(label.textContent||'').trim():'';
  if(labelText)trigger.dataset.label=labelText;
  if(label){
    if(!label.id)label.id=`${id}-label`;
    // Name the control with its label AND its current value. Naming it by the
    // label element alone left a screen reader hearing "Benchmark, button" and
    // never "DeepSWE v1.1".
    trigger.setAttribute('aria-label',labelText);
    // A label forwards activation to the control it names, and that control is
    // the clipped native carrier now: without this, clicking "Benchmark" puts
    // focus on a 0-opacity element. Hand the label's activation to the visible
    // trigger instead, exactly as a label for a native select behaved.
    label.addEventListener('click',event=>{
      if(event.target.closest('.listbox'))return;
      event.preventDefault();
      trigger.focus({preventScroll:true});
    });
  }else if(sel.getAttribute('aria-label')){
    trigger.setAttribute('aria-label',sel.getAttribute('aria-label'));
  }
  const value=document.createElement('span');
  value.className='listbox-value';
  trigger.append(value);
  trigger.insertAdjacentHTML('beforeend','<svg class="icon listbox-caret" aria-hidden="true"><use href="#i-chevron"/></svg>');
  // Per-field clear: the field's own reset, shown only while it holds a
  // non-default value. A sibling of the trigger, never a child — a button inside
  // a button is invalid markup and axe flags nested interactives. Filter fields
  // only: the sort, chart and appearance selects have no default worth restoring.
  let clear=null;
  if(sel.closest('#filter-form')){
    clear=document.createElement('button');
    clear.type='button';
    clear.className='listbox-clear';
    clear.hidden=true;
    clear.setAttribute('aria-label',`${label?label.textContent.trim():sel.name}: ${t('filters.clearField')}`);
    clear.innerHTML='<span aria-hidden="true">×</span>';
    clear.addEventListener('click',event=>{
      event.preventDefault();
      event.stopPropagation();
      if(sel.name in defaults)commitListbox(sel,String(defaults[sel.name]));
      trigger.focus({preventScroll:true});
    });
  }
  const popup=document.createElement('ul');
  popup.className='listbox-popup';
  popup.id=`${id}-popup`;
  popup.setAttribute('role','listbox');
  // Focus is placed on the listbox itself while it is open (the APG popup
  // listbox pattern), so its scrollable region is keyboard-reachable and no
  // row needs to be tabbable. While closed the popup is hidden, hence inert.
  popup.tabIndex=0;
  if(trigger.hasAttribute('aria-labelledby'))popup.setAttribute('aria-labelledby',trigger.getAttribute('aria-labelledby'));
  else if(trigger.hasAttribute('aria-label'))popup.setAttribute('aria-label',trigger.getAttribute('aria-label'));
  popup.hidden=true;
  sel.parentNode.insertBefore(wrapper,sel);
  wrapper.append(sel,trigger,popup);
  if(clear)wrapper.append(clear);
  sel.classList.add('listbox-native');
  sel.tabIndex=-1;
  sel.setAttribute('aria-hidden','true');
  // The wrapper is the flex/grid item and owns the box. The inert select is
  // pinned to that box with inline styles, which out-rank the ID rules that
  // sized the select back when it *was* the flex item (e.g. #sort's 12em).
  // Its type scale, padding and min-height still come from those rules, so the
  // measurements the suites take off the select remain the trigger's exact
  // box for width, and unchanged for the shared-family comparisons.
  Object.assign(sel.style,{width:'100%',maxWidth:'100%',minWidth:'0',flex:'0 0 auto',margin:'0'});
  sel.dataset.listboxState=listboxSignature(sel);
  popup.replaceChildren(...listboxOptionRows(sel));
  trigger.addEventListener('click',()=>listboxOpen===popup?closeListbox(true):openListbox(sel,{edge:'selected'}));
  trigger.addEventListener('keydown',event=>{
    const key=event.key;
    if(key==='ArrowDown'||key==='ArrowUp'||key==='Enter'||key===' '){
      event.preventDefault();
      openListbox(sel,{edge:key==='ArrowUp'?'last':'selected'});
      return;
    }
    if(key==='Home'||key==='End'){
      event.preventDefault();
      openListbox(sel,{edge:key==='Home'?'first':'last'});
      return;
    }
    if(key.length===1&&/\S/.test(key)){
      event.preventDefault();
      openListbox(sel,{edge:'selected',typed:key});
    }
  });
  popup.addEventListener('keydown',event=>listboxKeydown(sel,event));
  popup.addEventListener('pointermove',event=>{
    const row=event.target.closest('.listbox-option');
    if(row&&popup.contains(row))setListboxActive(popup,row,{scroll:false});
  });
  // The native fallback can still be moved by a form reset, a saved value or a
  // programmatic set: mirror whatever it holds onto the visible surface.
  sel.addEventListener('change',()=>refreshListbox(sel));
  refreshListbox(sel);
}
function refreshListbox(sel){
  const wrapper=sel.closest('.listbox');
  if(!wrapper)return;
  const popup=wrapper.querySelector('.listbox-popup'),trigger=wrapper.querySelector('.listbox-trigger');
  const signature=listboxSignature(sel);
  if(sel.dataset.listboxState!==signature){
    sel.dataset.listboxState=signature;
    popup.replaceChildren(...listboxOptionRows(sel));
    if(listboxOpen===popup)positionListbox(popup,trigger);
  }
  const liveLabel=labelCaption(sel)||sel.getAttribute('aria-label')||'';
  if(liveLabel)trigger.dataset.label=liveLabel;
  const selected=sel.selectedOptions[0];
  const valueText=selected?selected.textContent.trim():'';
  trigger.querySelector('.listbox-value').textContent=valueText;
  if(trigger.dataset.label){
    trigger.setAttribute('aria-label',`${trigger.dataset.label}: ${valueText}`);
    if(!trigger.hasAttribute('aria-labelledby'))popup.setAttribute('aria-label',trigger.dataset.label);
  }else if(sel.getAttribute('aria-label')){
    const bare=sel.getAttribute('aria-label');
    trigger.setAttribute('aria-label',bare);
    popup.setAttribute('aria-label',bare);
  }
  trigger.dataset.value=sel.value;
  for(const row of listboxRows(popup))row.setAttribute('aria-selected',String(row.dataset.value===sel.value));
  const clear=trigger.parentElement.querySelector('.listbox-clear');
  if(clear){
    clear.hidden=!(sel.name in defaults)||String(sel.value)===String(defaults[sel.name]);
    const cap=labelCaption(sel)||sel.name;
    const name=`${cap}: ${t('filters.clearField')}`;
    if(clear.getAttribute('aria-label')!==name)clear.setAttribute('aria-label',name);
  }
}
function refreshListboxes(){for(const sel of $$('select.listbox-native'))refreshListbox(sel);}
function positionListbox(popup,trigger){
  const anchor=trigger.getBoundingClientRect();
  const width=Math.round(Math.max(anchor.width,Math.min(240,innerWidth-LISTBOX_VIEWPAD*2)));
  popup.style.width=`${width}px`;
  const box=popup.getBoundingClientRect();
  const below=anchor.bottom+LISTBOX_GAP,above=anchor.top-LISTBOX_GAP-box.height;
  const flipped=below+box.height>innerHeight-LISTBOX_VIEWPAD&&above>LISTBOX_VIEWPAD;
  // Both branches are clamped into the view padding, so a trigger near either
  // edge (or one scrolled out of view) still yields an on-screen popup.
  const top=flipped?above:below;
  const left=Math.min(Math.max(LISTBOX_VIEWPAD,anchor.left),Math.max(LISTBOX_VIEWPAD,innerWidth-box.width-LISTBOX_VIEWPAD));
  popup.style.top=`${Math.round(Math.max(LISTBOX_VIEWPAD,Math.min(top,innerHeight-box.height-LISTBOX_VIEWPAD)))}px`;
  popup.style.left=`${Math.round(left)}px`;
  popup.dataset.side=flipped?'above':'below';
}
function setListboxActive(popup,row,{scroll=true}={}){
  if(!row)return;
  for(const other of listboxRows(popup))other.classList.toggle('is-active',other===row);
  popup.setAttribute('aria-activedescendant',row.id);
  if(scroll)row.scrollIntoView({block:'nearest'});
}
function openListbox(sel,{edge='selected',typed=''}={}){
  const wrapper=sel.closest('.listbox');
  if(!wrapper)return;
  const popup=wrapper.querySelector('.listbox-popup'),trigger=wrapper.querySelector('.listbox-trigger');
  if(listboxOpen&&listboxOpen!==popup)closeListbox(false);
  refreshListbox(sel);
  popup.hidden=false;
  listboxOpen=popup;
  trigger.setAttribute('aria-expanded','true');
  positionListbox(popup,trigger);
  const rows=listboxRows(popup);
  let target=rows.find(row=>row.dataset.value===sel.value)||rows[0]||null;
  if(typed){
    listboxTypeahead=typed.toLowerCase();
    listboxTypeaheadAt=Date.now();
    target=rows.find(row=>row.textContent.trim().toLowerCase().startsWith(listboxTypeahead))||target;
  }else if(edge==='first')target=rows[0]||null;
  else if(edge==='last')target=rows[rows.length-1]||null;
  setListboxActive(popup,target);
  popup.focus({preventScroll:true});
}
function closeListbox(restoreFocus){
  if(!listboxOpen)return;
  const popup=listboxOpen;
  const trigger=popup.closest('.listbox')?.querySelector('.listbox-trigger');
  listboxOpen=null;
  popup.hidden=true;
  popup.removeAttribute('aria-activedescendant');
  if(trigger){
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus)trigger.focus({preventScroll:true});
  }
}
function commitListbox(sel,value){
  if(![...sel.options].some(option=>option.value===value))return;
  closeListbox(true);
  if(sel.value===value){refreshListbox(sel);return;}
  sel.value=value;
  refreshListbox(sel);
  // Same two events a native commit produces, so every existing listener
  // (filter state, URL, chart, ranking) runs exactly as before.
  sel.dispatchEvent(new Event('input',{bubbles:true}));
  sel.dispatchEvent(new Event('change',{bubbles:true}));
}
function listboxKeydown(sel,event){
  const popup=event.currentTarget;
  const rows=listboxRows(popup);
  const current=popup.querySelector('.listbox-option.is-active')||rows.find(row=>row.getAttribute('aria-selected')==='true')||rows[0]||null;
  const index=current?rows.indexOf(current):-1;
  const move=next=>{event.preventDefault();setListboxActive(popup,rows[Math.max(0,Math.min(rows.length-1,next))]);};
  switch(event.key){
    case 'ArrowDown':return move(index+1);
    case 'ArrowUp':return move(index<0?rows.length-1:index-1);
    case 'Home':return move(0);
    case 'End':return move(rows.length-1);
    case 'PageDown':return move(index+8);
    case 'PageUp':return move(index-8);
    case 'Enter':
    case ' ':event.preventDefault();if(current)commitListbox(sel,current.dataset.value);return;
    case 'Escape':event.preventDefault();event.stopPropagation();closeListbox(true);return;
    case 'Tab':event.preventDefault();closeListbox(true);return;
    default:break;
  }
  if(event.key.length===1&&/\S/.test(event.key)){
    event.preventDefault();
    const now=Date.now();
    listboxTypeahead=(now-listboxTypeaheadAt>700?'':listboxTypeahead)+event.key.toLowerCase();
    listboxTypeaheadAt=now;
    const hit=rows.find(row=>row.textContent.trim().toLowerCase().startsWith(listboxTypeahead));
    if(hit)setListboxActive(popup,hit);
  }
}
function bindListboxDelegates(){
  document.addEventListener('pointerdown',event=>{
    if(listboxOpen&&!event.target.closest('.listbox'))closeListbox(false);
  },true);
  document.addEventListener('click',event=>{
    const popup=listboxOpen;
    if(!popup)return;
    const row=event.target.closest('.listbox-option');
    if(!row||!popup.contains(row))return;
    const sel=popup.closest('.listbox').querySelector('select');
    if(sel)commitListbox(sel,row.dataset.value);
  });
  // A scroll or resize moves the anchor out from under a fixed popup. Reposition
  // instead of closing while the trigger is still on screen, so a page scroll
  // that only nudges the field cannot swallow an open list; the popup's own
  // scroll is ignored entirely.
  const follow=()=>{
    if(!listboxOpen)return;
    const popup=listboxOpen,trigger=popup.closest('.listbox')?.querySelector('.listbox-trigger');
    if(!trigger)return;
    const box=trigger.getBoundingClientRect();
    if(box.bottom<0||box.top>innerHeight)closeListbox(false);
    else positionListbox(popup,trigger);
  };
  window.addEventListener('scroll',event=>{
    if(event.target instanceof Element&&event.target.closest('.listbox-popup'))return;
    follow();
  },true);
  window.addEventListener('resize',()=>{
    if(!listboxOpen)return;
    const popup=listboxOpen,trigger=popup.closest('.listbox')?.querySelector('.listbox-trigger');
    if(trigger)positionListbox(popup,trigger);
  });
  window.addEventListener('blur',()=>closeListbox(false));
}
// Number field: −/+ steppers over the real input, no UA spinner, and the same
// rangeIssues() message the form already prints shown inline under the field.
// The currency variant reuses the existing .currency-input box so the $ stays a
// real child of it (the field, the sign and the steppers are one flex row).
function syncScoreInputBounds(){
  const def=benchmarkInfo(meta,state.benchmark);
  const minAttr=def.minScore===null?'':String(def.minScore??0);
  const maxAttr=def.maxScore===null?'':String(def.maxScore??100);
  for(const id of ['#score-min','#score-max']){
    const el=$(id);if(!el)continue;
    if(minAttr==='')el.removeAttribute('min');else el.min=minAttr;
    if(maxAttr==='')el.removeAttribute('max');else el.max=maxAttr;
  }
}
function refreshSteppers(){
  for(const input of $$('.number-field input[type="number"]')){
    const cap=labelCaption(input)||input.name;
    for(const btn of input.closest('.number-field')?.querySelectorAll('.number-step')||[]){
      if(btn.dataset.stepOp)btn.setAttribute('aria-label',`${cap} ${btn.dataset.stepOp} ${btn.dataset.stepVal}`);
    }
  }
}
function buildNumberField(input){
  if(input.closest('.number-field'))return;
  const step=Number(input.step)||1;
  const decimals=(String(input.step).split('.')[1]||'').length;
  const outer=input.parentNode;
  const label=labelCaption(input)||input.name;
  const currency=outer.classList.contains('currency-input');
  const holder=currency?outer:document.createElement('span');
  if(currency)holder.classList.add('number-field');
  else{
    holder.className='number-field';
    outer.insertBefore(holder,input);
    holder.append(input);
  }
  const minus=document.createElement('button');
  minus.type='button';
  minus.className='number-step number-step-minus';
  minus.tabIndex=-1;
  minus.dataset.stepOp='−';minus.dataset.stepVal=String(step);
  minus.setAttribute('aria-label',`${label} − ${step}`);
  minus.dataset.tooltip=`−${step}`;
  minus.textContent='−';
  const plus=document.createElement('button');
  plus.type='button';
  plus.className='number-step number-step-plus';
  plus.tabIndex=-1;
  plus.dataset.stepOp='+';plus.dataset.stepVal=String(step);
  plus.setAttribute('aria-label',`${label} + ${step}`);
  plus.dataset.tooltip=`+${step}`;
  plus.textContent='+';
  // A step re-renders the rail and replaces this input, so hold to the live node.
  const liveInput=()=>{
    if(input.isConnected)return input;
    const sel=input.id?`#${CSS.escape(input.id)}`:(input.name?`[name="${CSS.escape(input.name)}"]`:null);
    return (sel&&document.querySelector(sel))||input;
  };
  const nudge=delta=>{
    const field=liveInput();
    const min=field.min===''?null:Number(field.min),max=field.max===''?null:Number(field.max);
    const current=field.value===''?null:Number(field.value);
    let next=current===null?(delta>0?Math.max(step,min??step):(min??0)):current+delta*step;
    if(min!==null&&next<min)next=min;
    if(max!==null&&next>max)next=max;
    next=Number(next.toFixed(Math.max(decimals,2)));
    field.value=Number.isFinite(next)?String(next):'';
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.dispatchEvent(new Event('change',{bubbles:true}));
  };
  // Hold repeats like a held key. Stop on window: a re-render replaces the button.
  if(!window.__stepperHoldBound){
    window.__stepperHoldBound=true;
    window.__stopStepperHold=()=>{if(window.__stepperHold){window.__stepperHold();window.__stepperHold=null;}};
    window.addEventListener('pointerup',window.__stopStepperHold,true);
    window.addEventListener('pointercancel',window.__stopStepperHold,true);
    // Uncaptured: a capturing window listener also catches element blur, which
    // would cancel the hold on its own press.
    window.addEventListener('blur',window.__stopStepperHold);
  }
  const holdable=(button,delta)=>{
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      window.__stopStepperHold();
      let delay=0,repeat=0;
      const stop=()=>{clearTimeout(delay);clearInterval(repeat);delay=repeat=0;button.removeAttribute('data-holding');};
      window.__stepperHold=stop;
      button.setAttribute('data-holding','');
      try{button.setPointerCapture(event.pointerId);}catch{/* engine without capture */ }
      nudge(delta);
      delay=setTimeout(()=>{repeat=setInterval(()=>nudge(delta),70);},400);
    });
    // The press already stepped, so the click that follows a pointer is
    // redundant. A keyboard or assistive activation reports detail 0 and still
    // steps exactly once.
    button.addEventListener('click',event=>{if(!event.detail)nudge(delta);});
  };
  holdable(minus,-1);
  holdable(plus,1);
  if(currency){
    const unit=holder.querySelector(':scope>span');
    if(unit)unit.className='number-unit';
    holder.insertBefore(minus,holder.firstChild);
    holder.append(plus);
  }else{
    holder.prepend(minus);
    holder.append(plus);
  }
  input.setAttribute('inputmode','decimal');
  input.setAttribute('autocomplete','off');
  const message=document.createElement('p');
  message.className='number-message';
  message.id=`${input.id||input.name}-message`;
  message.hidden=true;
  // For the currency variant the holder is the field itself, so the message
  // goes beside it in the labelled column rather than inside the frame.
  (currency?outer.parentNode:outer).append(message);
}
// A dialog renders its own markup, so its number fields are upgraded the moment
// it opens rather than once at boot: the same −/+ control the rail uses, never
// the UA spinner.
function buildNumberFields(root){
  for(const input of (root||document).querySelectorAll('input[type="number"]'))buildNumberField(input);
}
function syncNumberFields(issues){
  const list=issues||(typeof rangeIssues==='function'?rangeIssues(state):[]);
  for(const input of $$('#filter-form .number-field input')){
    const holder=input.closest('.number-field');
    const message=document.getElementById(`${input.id}-message`);
    // An inline message names this field only: a cross-field (min > max)
    // message is already printed once in #filter-validation, so it is not
    // repeated under both boxes. The frame still marks the field invalid.
    const issue=list.find(item=>item.fields.includes(input.name));
    const own=issue&&issue.fields.length===1?issue.message:'';
    holder.classList.toggle('is-invalid',!!issue);
    if(!message)continue;
    message.textContent=own;
    message.hidden=!own;
  }
}
// Segmented control: one geometry and one selected mark (weight plus an
// accent underbar, never a pill), with the roving-tabindex keyboard model.
function buildSegmented(container,{bare=true}={}){
  if(!container||container.classList.contains('segmented'))return;
  container.classList.add('segmented');
  if(bare)container.classList.add('segmented--bare');
  container.setAttribute('role','group');
  for(const item of [...container.children]){
    if(!item.matches?.('button'))continue;
    item.classList.add('segmented-item');
    item.tabIndex=item.getAttribute('aria-pressed')==='true'||item.classList.contains('active')?0:-1;
  }
  const items=()=>[...container.children].filter(child=>child.matches?.('button.segmented-item')&&!child.hidden&&!child.disabled);
  const focusItem=item=>{
    for(const other of items())other.tabIndex=other===item?0:-1;
    item.focus();
  };
  container.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const list=items();
    if(!list.length)return;
    event.preventDefault();
    if(event.key==='Home')return focusItem(list[0]);
    if(event.key==='End')return focusItem(list[list.length-1]);
    const at=Math.max(0,list.indexOf(document.activeElement));
    const step=event.key==='ArrowRight'||event.key==='ArrowDown'?1:-1;
    focusItem(list[(at+step+list.length)%list.length]);
  });
  container.addEventListener('click',event=>{
    const item=event.target.closest('button.segmented-item');
    if(!item||!container.contains(item))return;
    for(const other of items())other.tabIndex=other===item?0:-1;
  });
}
function syncSegmented(){
  for(const container of $$('.segmented')){
    const list=[...container.children].filter(child=>child.matches?.('button.segmented-item'));
    if(!list.length)continue;
    const pressed=list.filter(item=>item.getAttribute('aria-pressed')==='true'||item.classList.contains('active'));
    const tabbable=list.filter(item=>item.tabIndex===0);
    if(pressed.length&&!pressed.some(item=>item.tabIndex===0)){
      for(const item of list)item.tabIndex=pressed.includes(item)?0:-1;
    }else if(!tabbable.length){
      for(const [index,item] of list.entries())item.tabIndex=index===0?0:-1;
    }
  }
}
// Range: the fill follows the value, and the number beside it is the same
// state whether it was dragged or typed.
function syncRange(){
  const range=$('#usage');
  if(!range)return;
  const min=Number(range.min)||1,max=Number(range.max)||100,value=Number(range.value)||min;
  const percent=Math.max(0,Math.min(100,((value-min)/(max-min))*100));
  range.style.setProperty('--range-fill',`${percent}%`);
  range.setAttribute('aria-valuetext',`${value}%`);
  const typed=$('#usage-value');
  if(typed&&document.activeElement!==typed)typed.value=String(value);
  const output=$('#usage-output');
  if(output)output.textContent=`${value}%`;
}
function bindRangeValue(){
  const range=$('#usage'),typed=$('#usage-value');
  if(!range||!typed)return;
  const commit=raw=>{
    const value=Math.max(1,Math.min(100,Number(String(raw).replace(/[^\d]/g,''))||1));
    typed.value=String(value);
    if(range.value!==String(value)){
      range.value=String(value);
      range.dispatchEvent(new Event('input',{bubbles:true}));
      range.dispatchEvent(new Event('change',{bubbles:true}));
    }
    syncRange();
  };
  typed.addEventListener('input',()=>{typed.value=typed.value.replace(/[^\d]/g,'').slice(0,3);});
  typed.addEventListener('change',()=>commit(typed.value));
  typed.addEventListener('blur',()=>commit(typed.value));
  typed.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();commit(typed.value);typed.blur();}
    else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
      event.preventDefault();
      commit(String((Number(typed.value)||100)+(event.key==='ArrowUp'?1:-1)));
    }
  });
  range.addEventListener('input',syncRange);
}
function showTooltip(text,anchor){
  if(!tooltipEl){
    tooltipEl=document.createElement('div');
    tooltipEl.className='tooltip';
    tooltipEl.setAttribute('role','presentation');
    document.body.append(tooltipEl);
  }
  tooltipEl.textContent=text;
  tooltipEl.hidden=false;
  const anchorBox=anchor.getBoundingClientRect(),box=tooltipEl.getBoundingClientRect();
  const top=anchorBox.top-box.height-6>LISTBOX_VIEWPAD?anchorBox.top-box.height-6:anchorBox.bottom+6;
  tooltipEl.style.top=`${Math.round(top)}px`;
  tooltipEl.style.left=`${Math.round(Math.min(Math.max(LISTBOX_VIEWPAD,anchorBox.left+anchorBox.width/2-box.width/2),innerWidth-box.width-LISTBOX_VIEWPAD))}px`;
}
function hideTooltip(){if(tooltipEl)tooltipEl.hidden=true;}
function bindTooltips(){
  document.addEventListener('pointerover',event=>{
    const target=event.target.closest?.('[data-tooltip]');
    if(target)showTooltip(target.dataset.tooltip,target);
    else hideTooltip();
  });
  document.addEventListener('focusin',event=>{
    const target=event.target.closest?.('[data-tooltip]');
    if(target)showTooltip(target.dataset.tooltip,target);
    else hideTooltip();
  });
  document.addEventListener('focusout',hideTooltip);
  document.addEventListener('pointerdown',hideTooltip,true);
  window.addEventListener('scroll',hideTooltip,true);
}
function syncControls(){
  for(const sel of $$('select')){
    if(sel.classList.contains('listbox-native'))refreshListbox(sel);
    else buildListbox(sel);
  }
  for(const input of $$('#price-min,#price-max,#score-min,#score-max'))buildNumberField(input);
  syncNumberFields();
  syncRange();
  syncSegmented();
}
function bindControls(){
  bindListboxDelegates();
  bindTooltips();
  bindRangeValue();
  buildSegmented($('.quick-views'));
  buildSegmented($('.budget-presets'),{bare:false});
  buildSegmented($('.chart-tabs'));
  syncControls();
}

function setWatching(id){
  views=toggleWatch(views,id);
  if(!persistViews()){views=toggleWatch(views,id);return;}
  if(watchingView&&!views.watching.length)watchingView=false;
  render();
  if(watchingView)announceResults(0);
}
function viewSummary(f){return viewSummaryOf(f);}
function builtinViewRow(view){
  const label=view.label||t(view.labelKey),active=builtinActive(view.id);
  const badge=view.watching?` <span class="count-badge" id="watch-count">${views.watching.length}</span>`:'';
  return `<div class="view-row"><button class="text-button view-apply" data-apply-builtin="${esc(view.id)}" aria-pressed="${active}">${esc(label)}${badge}</button></div>`;
}
function showViews(focus=''){
  const list=views.views.map(v=>`<div class="view-row"><div><button class="text-button" data-apply-view="${esc(v.id)}">${esc(v.name)}</button><small class="view-summary">${esc(viewSummary(v.filters))}</small></div><button class="icon-button" data-delete-view="${esc(v.id)}" aria-label="${esc(t('views.deleteAria',{name:v.name}))}">${icon('close')}</button></div>`).join('');
  const builtins=BUILTIN_VIEWS.filter(view=>view.id!=='watching'||views.watching.length).map(builtinViewRow).join('');
  modal('views',t('views.title'),`<h2>${esc(t('views.title'))}</h2><p>${esc(t('views.intro'))}</p><div class="view-list view-list-builtin"><h3 class="view-list-head">${esc(t('views.builtinHeading'))}</h3>${builtins}</div><h3 class="view-list-head">${esc(t('views.savedHeading'))}</h3>${views.views.length?`<div class="view-list">${list}</div>`:`<p class="muted-note">${esc(t('views.empty'))}</p>`}<form id="save-view-form" class="view-save"><label for="view-name">${esc(t('views.nameLabel'))}</label><span><input id="view-name" maxlength="60" autocomplete="off" placeholder="${esc(t('views.namePlaceholder'))}"><button class="button primary" type="submit">${esc(t('views.save'))}</button></span></form><div class="view-actions"><button class="button" id="export-views">${esc(t('views.export'))}</button><label class="button" for="import-views">${esc(t('views.import'))}<input type="file" id="import-views" accept=".json,application/json" hidden></label><button class="button danger" id="clear-views">${esc(t('views.clearAll'))}</button></div><p class="view-status" id="view-status" role="status"></p><section class="dialog-section" id="views-budgets" data-dialog-section="budgets"><h3>${esc(t('budget.title'))}</h3><p>${esc(t('budget.intro'))}</p><form id="budget-form" class="budget-form" novalidate><span>${views.budgets.map((v,i)=>`<label>${esc(t('budget.presetN',{index:i+1}))}<input type="number" name="budget${i}" min="1" step="1" value="${v}" aria-label="${esc(t('budget.presetAria',{index:i+1}))}"></label>`).join('')}</span><div class="view-actions"><button class="button primary" type="submit">${esc(t('budget.save'))}</button><button type="button" class="button" id="reset-budgets">${esc(t('budget.defaults'))}</button></div><p class="view-status" id="budget-status" role="status"></p></form></section>`);
  if(focus)jumpTo(focus);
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
  const r=v=>`$${displayNumber(Number(v||0),{maximumFractionDigits:2})}/M`;
  return `${r(m.input)} in, ${r(m.output)} out${Number(m.cache)?`, ${r(m.cache)} cache`:''}`;
}
function providersSection(status=''){
  const list=loadProviders(localStorage);
  const rows=list.map(p=>`<div class="view-row"><div><strong>${esc(p.name)}</strong><small class="view-summary">${p.models.length?esc(p.models.map(m=>`${m.name} (${providerRateLine(m)})`).join('; ')):t('providers.noModels')}</small></div><span class="provider-row-actions"><button class="text-button" data-edit-provider="${esc(p.id)}">${esc(t('providers.edit'))}</button><button class="text-button" data-delete-provider="${esc(p.id)}">${esc(t('providers.delete'))}</button></span></div>`).join('');
  return `<section class="dialog-section" id="device-providers" data-dialog-section="providers"><h3>${esc(t('providers.title'))}</h3><p>${esc(t('providers.intro'))}</p>${list.length?`<div class="view-list">${rows}</div>`:`<p class="muted-note">${esc(t('providers.empty'))}</p>`}<div class="view-actions"><button class="button primary" id="add-provider">${esc(t('providers.add'))}</button><button class="button" id="export-providers">${esc(t('providers.export'))}</button><label class="button" for="import-providers">${esc(t('providers.import'))}<input type="file" id="import-providers" accept=".json,application/json" hidden></label></div><p class="view-status" id="provider-status" role="status">${esc(status)}</p></section>`;
}
// One Device panel for the two things the footer's Device menu already grouped:
// the offline release and the browser-local custom providers. The old dialog
// names stay as jump entry points.
function showDevice(focus='',status=''){
  providerDraft=null;
  modal('device',t('footer.device'),`<h2>${esc(t('footer.device'))}</h2>${offlineSection()}${providersSection(status)}`);
  if(!navigator.onLine){const note=$('#offline-note');if(note)note.textContent=t('offline.notOnline');}
  updateOfflineUI();
  if(focus)jumpTo(focus);
}
function showOffline(){return showDevice('offline');}
function showProviders(status=''){return showDevice('providers',status);}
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
  modal('device',t('footer.device'),`<h2>${esc(t(d.id?'providers.editTitle':'providers.addTitle'))}</h2><p>${esc(t('providers.formIntro'))}</p><form id="provider-form" class="provider-form" novalidate><label class="provider-name">${esc(t('providers.name'))}<input id="provider-name" maxlength="80" autocomplete="off" value="${esc(d.name)}" placeholder="${esc(t('providers.namePlaceholder'))}"></label><div class="provider-models">${rows}</div><div class="view-actions"><button class="button" type="button" id="add-model">${esc(t('providers.addModel'))}</button></div><div class="view-actions"><button class="button primary" type="submit">${esc(t('providers.save'))}</button><button class="button" type="button" data-open-providers>${esc(t('providers.back'))}</button></div><p class="view-status" id="provider-status" role="status">${status||''}</p></form>`);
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
  downloadBlob(new Blob([exportProviders(loadProviders(localStorage))],{type:'application/json'}),'token-signal-providers.json');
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
    showProviders(parsed.issues.join(' '));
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
  bindControls();
  bindHorizontalPanners();
  bindBarRule();
  $('#filter-form').addEventListener('submit',e=>e.preventDefault());
  $('#filter-form').addEventListener('input',e=>{const el=e.target;if(!(el.name in defaults))return;const value=el.type==='checkbox'?el.checked:el.name==='usage'?Number(el.value):el.value;const prevKey=barsSignature();state={...state,...normalizeFilterValues({[el.name]:value})};if(barsSignature()!==prevKey)stopTour();page=1;barsLimit=5;updateURL();render();announceResults(el.type==='checkbox'||el.tagName==='SELECT'?0:300);});
  // The usage slider is outside #filter-form, so it drives the same state here.
  $('#usage').addEventListener('input',e=>{const value=Number(e.target.value);const prevKey=barsSignature();state={...state,...normalizeFilterValues({usage:value})};if(barsSignature()!==prevKey)stopTour();page=1;updateURL();render();announceResults(300);});
  $('#lang-mode')?.addEventListener('change',async e=>{const target=validLang(e.target.value)||'en';const loaded=await ensureLocale(target);if(loaded!==target){// The chunk could not be fetched: stay in the current language.
    e.target.value=getLang();toast(t('toast.localeFailed'));return;}apply({lang:target});announceResults(0);});
  $('#chart-colors').addEventListener('change',e=>{if(e.target.value!=='company')legendFilter=null;apply({chartColors:e.target.value},false);});
  $('#chart-labels').addEventListener('change',e=>apply({labels:e.target.value},false));
  $('#expand-chart').addEventListener('click',()=>apply({expanded:!state.expanded},false));
  $('#sort').addEventListener('change',e=>{stopTour();apply({sort:e.target.value,dir:''});announceResults();});
  for(const th of $$('[data-sort-header]')){
    th.addEventListener('click',e=>{if(e.target.closest('button,a'))return;sortByColumn(th.dataset.sortHeader);});
    th.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;if(e.target.closest('button,a'))return;e.preventDefault();sortByColumn(th.dataset.sortHeader);});
  }
  $('#show-api').addEventListener('change',e=>apply({api:e.target.checked}));
  // Delegated, not bound to the elements: a re-render of the rail or the empty
  // state replaces those buttons, and a direct handler dies with them — which is
  // exactly how a Clear click could stop doing anything mid-session.
  const resetAll=()=>{watchingView=false;legendFilter=null;barsLimit=5;apply({...defaults,benchmark:state.benchmark,lang:state.lang});announceResults();};
  // Capture phase: the rail and the summary stop propagation on their own
  // controls (the popover click-outside logic), so a bubble-phase listener never
  // sees a Clear click at all.
  document.addEventListener('click',event=>{
    if(event.target.closest?.('#reset,#empty-reset'))resetAll();
  },true);
  const syncFilterDisclosure=()=>$('#mobile-filter').setAttribute('aria-expanded',getComputedStyle($('#filters')).display!=='none');
  syncFilterDisclosure();
  matchMedia('(max-width: 1100px)').addEventListener('change',syncFilterDisclosure);
  // The phone layout hides the header row, so its sortable th's must leave the
  // tab order: four invisible stops with no focus ring is worse than none.
  const syncHeaderTabs=()=>{
    const narrow=matchMedia('(max-width: 760px)').matches;
    for(const th of document.querySelectorAll('.ranking-table thead th[tabindex]'))th.tabIndex=narrow?-1:0;
  };
  syncHeaderTabs();
  matchMedia('(max-width: 760px)').addEventListener('change',syncHeaderTabs);
  $('#mobile-filter').onclick=()=>{const f=$('#filters'),open=getComputedStyle(f).display==='none';f.classList.toggle('open',open);f.classList.toggle('collapsed',!open);$('#mobile-filter').setAttribute('aria-expanded',open);};
  // The phone rail is 887px tall on an 844px viewport and has no in-rail
  // close, so Escape is the only dismissal a keyboard user would expect.
  $('#filters').addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const f=$('#filters');
    if(!f.classList.contains('open'))return;
    e.stopPropagation();
    f.classList.remove('open');f.classList.add('collapsed');
    $('#mobile-filter').setAttribute('aria-expanded','false');
    $('#mobile-filter').focus();
  });
  $('#share').onclick=share;$('#refresh').onclick=refreshPricing;
  // The snapshot's two actions are bound once here: the buttons are inside the
  // modal, which outlives every render, so they never need rebinding.
  $('#modal-content').addEventListener('click',async e=>{
    const button=e.target.closest('#snapshot-copy,#snapshot-download');
    if(!button)return;
    const status=$('#snapshot-status'),text=snapshotTextVersion(snapshotModel());
    if(button.id==='snapshot-copy'){await copySnapshotText(text);return;}
    const canvas=$('#snapshot-canvas');
    if(!canvas){if(status)status.textContent=t('chart.empty');return;}
    canvas.toBlob(blob=>{
      if(!blob){if(status)status.textContent=t('toast.chartNone');return;}
      downloadBlob(blob,`token-signal-${meta.pricingDate}.png`);
      if(status)status.textContent=t('snapshot.saved');
    },'image/png');
  });
  // A theme or accent change repaints the tokens the card reads, and the card
  // is a bitmap: redraw it while it is the open surface.
  const redrawSnapshot=()=>{if($('#modal')?.open&&$('#modal').dataset.dialog==='snapshot')drawSnapshot();};
  $('#theme-mode')?.addEventListener('change',redrawSnapshot);
  $('#theme-accent')?.addEventListener('change',redrawSnapshot);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change',redrawSnapshot);
  const resizeBars=(limit,trigger)=>{
    barsLimit=Math.max(5,limit);renderBars();
    const target=!trigger.hidden?trigger:!$('#bars-more').hidden?$('#bars-more'):$('#bars-less');
    if(!target.hidden)target.focus({preventScroll:true});
  };
  $('#bars-more').onclick=e=>resizeBars(barsLimit+5,e.currentTarget);
  $('#bars-less').onclick=e=>resizeBars(barsLimit-5,e.currentTarget);
  $('#bars-collapse').onclick=e=>resizeBars(5,e.currentTarget);
  $('#prev').onclick=()=>{page--;renderTable();announceResults();if(innerWidth<=700)$('.ranking-panel').scrollIntoView({behavior:scrollMode()});};
  $('#next').onclick=()=>{page++;renderTable();announceResults();if(innerWidth<=700)$('.ranking-panel').scrollIntoView({behavior:scrollMode()});};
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
  const clampDevicePanel=()=>{
    const d=$('#footer-device'),panel=d?.querySelector('.footer-device-panel');
    if(!d?.open||!panel)return;
    panel.style.translate='';
    const r=panel.getBoundingClientRect();
    let dx=0;
    if(r.left<8)dx=Math.ceil(8-r.left);
    else if(r.right>innerWidth-8)dx=Math.floor(innerWidth-8-r.right);
    if(dx)panel.style.translate=`${dx}px 0`;
  };
  $('#footer-device')?.addEventListener('toggle',clampDevicePanel);
  window.addEventListener('resize',clampDevicePanel);
  document.addEventListener('click',e=>{
    const menu=$('#view-menu');if(menu?.open&&!menu.contains(e.target))menu.open=false;
    const device=$('#footer-device');if(device?.open&&!device.contains(e.target))device.open=false;
    const b=e.target.closest('button,a,circle');if(!b)return;
    // One delegated opener for every overlay entry point (plan v2 §8.12): the
    // attribute suffix names a surface or a section, so index.html and app.js no
    // longer carry parallel open handlers. A section already on screen is a jump
    // (the merged panels stay open); otherwise the surface opens.
    const openKey=Object.keys(b.dataset).find(key=>key==='open'||key.startsWith('open'));
    const open=openKey?(openKey.length>4?openKey.slice(4).replace(/^./,c=>c.toLowerCase()):''):'';
    if(open&&!jumpTo(open)&&OPENERS[open])OPENERS[open]();
    if(b.id==='sw-update')installOfflineUpdate();
    if(b.id==='sw-clear')clearOfflineData();
    if(b.dataset.applyBuiltin)applyBuiltinView(b.dataset.applyBuiltin);
    if(b.dataset.budget){apply({priceMin:'',priceMax:b.dataset.budget});announceResults();}
    if(b.dataset.budgetMin){apply({priceMin:b.dataset.budgetMin,priceMax:''});announceResults();}
    if(b.dataset.clearField==='provider'){apply({provider:'all'});announceResults();}
    if(b.dataset.clearGroup)clearGroup(b.dataset.clearGroup);
    if(b.dataset.bars)apply({bars:b.dataset.bars},false);
    if(b.dataset.detail)showDetail(b.dataset.detail);
    if(b.dataset.remove)toggleCompare(canonicalId(b.dataset.remove));
    if(b.dataset.toggleDetail){const id=canonicalId(b.dataset.toggleDetail);toggleCompare(id);b.textContent=t(chosen.has(id)?'detail.removeCompare':'detail.addCompare');}
    if(b.dataset.watch)setWatching(canonicalId(b.dataset.watch));
    if(b.dataset.applyView){const v=views.views.find(x=>x.id===b.dataset.applyView);if(v){watchingView=false;apply({...v.filters});closeModal();toast(t('toast.viewApplied',{name:v.name}));}}
    if(b.dataset.deleteView){views=removeView(views,b.dataset.deleteView);persistViews();render();showViews();}
    if(b.dataset.copyRow){copyRow(b.dataset.copyRow);}
    if(b.dataset.clearFilter){const key=b.dataset.clearFilter;apply(key==='provider'?{provider:'all'}:{[key]:defaults[key]});announceResults();}
    if(b.hasAttribute('data-clear-legend')){legendFilter=null;render();announceResults();}
    if(b.id==='chart-export-png')exportChart('png');
    if(b.id==='chart-export-svg')exportChart('svg');
    if(b.id==='export')exportCSV();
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
    if(!plot)return;selectChart(pointerPoint(e)?.id||null);
  });
  // The lock is a real aria-pressed toggle in the chart footer. Locking holds
  // the current chips where they are and stands the spotlight down.
  $('#label-lock').addEventListener('click',()=>{
    labelsLocked=!labelsLocked;
    if(fx)fx.setLocked(labelsLocked);
    if(labelsLocked)spot?.reset();
    syncLabelLockUI();
    $('#label-lock').setAttribute('aria-pressed',String(labelsLocked));
  });
  $('#zoom-in').addEventListener('click',()=>zoomAboutCenter(1/1.5));
  $('#zoom-out').addEventListener('click',()=>zoomAboutCenter(1.5));
  $('#zoom-reset').addEventListener('click',resetChartZoom);
  $('#chart-tour').addEventListener('click',()=>{if(tour.active)stopTour();else startTour();});
  // Capture phase: the plot's own arrow handler runs on bubble and would move
  // the focus ring instead of walking the frontier. It also claims Escape, so
  // the tour's keys must be read before it.
  document.addEventListener('keydown',e=>{
    if(!tour.active)return;
    if($('#modal')?.open)return;
    if(e.target.closest?.('input,select,textarea'))return;
    if(e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();tourStepBy(1);return;}
    if(e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();tourStepBy(-1);return;}
    if(e.key==='Escape'){e.stopPropagation();stopTour();$('#chart-tour').focus({preventScroll:true});}
  },true);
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
    if(e.key==='Enter'){e.preventDefault();showPoint(id);return;}
    if(e.key===' '){e.preventDefault();selectChart(id);return;}
    const next=directionalPoint(plot.points.filter(p=>!p.el.classList.contains('point-dimmed')),id,e.key);
    if(next){e.preventDefault();next.el.focus({preventScroll:true});}
  });
  $('#chart-selection').addEventListener('click',e=>{
    if(e.target.closest('#clear-chart-focus')){clearChartFocus();focusEl($('#chart-labels'));}
    if(e.target.closest('#chart-selection-detail')&&ix.selected)showPoint(ix.selected);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(ix.raf);ix.raf=0;ix.pointer=null;}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').open&&!e.defaultPrevented){const fromPanel=$('#chart-selection').contains(document.activeElement);clearChartFocus();if(fromPanel)focusEl($('#chart-labels'));}});
  // Unmatched points are disclosed lazily: the fold only builds its per-point
  // buttons when opened, and each button opens that point's details.
  $('#unmatched-note')?.addEventListener('toggle',e=>{
    const fold=e.currentTarget;
    if(!fold.open)return;
    const list=$('#unmatched-list');if(!list)return;
    const rows=selection.rows.filter(p=>scoreOf(p,state)==null||costOf(p,state)<=0);
    list.innerHTML=rows.map(p=>`<button class="text-button" data-detail="${esc(p.id)}"><span>${esc(p.display)}</span> <span>${esc(shortPlan(p))}</span></button>`).join('');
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
  window.addEventListener('popstate',async()=>{const next=stateFromURL(location.search);const target=validLang(next.lang)||'en';const loaded=await ensureLocale(target);if(loaded!==target)toast(t('toast.localeFailed'));state={...next,lang:loaded};syncLanguage();syncForm();page=1;barsLimit=5;render();});
}
// Bundled-data integrity: hash the payloads init already fetched against the
// sidecar manifest before the first render, so the verified bytes are exactly
// the bytes that parse and render. The hosted edition must match; the
// standalone edition has no sidecar and skips the check.
async function verifyIntegrity(fetched,pendingManifest){
  let manifest=null;
  try{
    const response=await (pendingManifest||fetch('/data/integrity.json',{cache:'no-store'}));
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
  await initLanguage();
  bindFloatingStats();
  // Reserve the chart box before data arrives so loading does not shift the page.
  try{const scatter=$('#scatter');const width=Math.max(240,scatter.clientWidth-10);scatter.style.setProperty('--plot-height',Math.round(Math.max(310,Math.min(410,width*.6)))+'px');}catch{}
  try{
    $('#page-label').textContent=t('load.loading');
    $('#ranking-body')?.setAttribute('aria-busy','true');$('#scatter')?.setAttribute('aria-busy','true');
    // Kick the integrity manifest off alongside the payloads: it is 493 bytes
    // and independent, and fetching it afterwards cost a full RTT.
    const manifestPending=fetch('/data/integrity.json',{cache:'no-store'}).catch(()=>null);
    const responses=await Promise.all([fetch('/data/points.json'),fetch('/data/meta.json')]);
    if(responses.some(r=>!r.ok))throw new Error('Source files unavailable');
    // One read per file: these same bytes are hashed for integrity and parsed
    // for the render, so the check covers exactly what the page shows.
    const [pointsBytes,metaBytes]=await Promise.all(responses.map(r=>r.arrayBuffer()));
    await verifyIntegrity({'data/points.json':pointsBytes,'data/meta.json':metaBytes},manifestPending);
    const decode=new TextDecoder();
    data=JSON.parse(decode.decode(pointsBytes));meta=JSON.parse(decode.decode(metaBytes));
    validateMeta(meta);validatePayload(data);
    rebuildAll();
    populateProviders();
    pruneProviders();
    syncForm();bind();bindSummary();applyRankingView();render();bindOverlayClearance();bindCrossHighlight();installPalette();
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
    console.error(e);
  }
}
init();
function bindSummary(){
  $('#mobile-summary-toggle').onclick=()=>{const d=$('#mobile-summary-details');d.hidden=!d.hidden;$('#mobile-summary-toggle').setAttribute('aria-expanded',!d.hidden);};
  $('#summary-filter').onclick=()=>{const f=$('#filters');f.classList.add('open');f.classList.remove('collapsed');$('#mobile-filter').setAttribute('aria-expanded','true');f.scrollIntoView({behavior:scrollMode(),block:'start'});$('#search').focus({preventScroll:true});};

  document.addEventListener('error',e=>{if(e.target.matches?.('.provider-mark img')){const fallback=document.createElement('span');fallback.textContent=e.target.alt.slice(0,2);e.target.replaceWith(fallback);}},true);
}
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
// ---- Overlay surfaces -------------------------------------------------------
// Eight dialog surfaces, down from twelve (plan v2 §8). Merging is content
// merging, never a launcher: the download pack, score coverage and the two
// upstream sources are sections of one Data panel; prices and eligibility are
// a section of Methodology; the six definitions have exactly one home; budgets
// sit with the views record they are stored in; offline data and custom
// providers share the Device panel the footer already groups them under. Every
// old entry point survives as a jump into its section, and `#export` stays the
// CSV control three suites and the standalone build depend on.
function jumpTo(name){
  // A closed dialog keeps its last content, so a section is only a jump target
  // while the panel that renders it is actually open.
  const target=$('#modal').open?$(`#modal [data-dialog-section="${name}"]`):null;
  if(!target)return false;
  target.scrollIntoView({block:'start'});
  if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  // The panel content changes under the nav; without this a screen reader has
  // no way to know which section it is now in.
  for(const item of document.querySelectorAll('.dialog-nav-item'))item.removeAttribute('aria-current');
  const active=document.querySelector(`.dialog-nav-item[data-open-${name}]`);
  if(active)active.setAttribute('aria-current','true');
  return true;
}
// A jump strip is how one panel keeps four former dialogs reachable without a
// second surface behind a button.
function dialogNav(label,items){
  return `<div class="dialog-nav" role="group" aria-label="${esc(label)}">${items.map(([name,text],i)=>`<button class="dialog-nav-item" type="button" data-open-${name}${i===0?' aria-current="true"':''}>${esc(text)}</button>`).join('')}</div>`;
}
function coverageSection(){
  const b=normalizeBenchmark(state.benchmark),s={benchmark:b},by=new Map();
  for(const p of all)if(!by.has(p.model)||scoreOf(by.get(p.model),s)==null&&scoreOf(p,s)!=null)by.set(p.model,p);
  const models=[...by.values()],matched=models.filter(p=>scoreOf(p,s)!=null).length;
  const binfo=benchmarkInfo(meta,b);
  // Mapping references: every (point, board) pair with a reviewed mapping —
  // the same rows the generated benchmark-points.csv carries.
  const mappingCount=all.reduce((n,p)=>n+Object.values(BOARD_BENCHMARKS).filter(cfg=>p[cfg.field+'Match']&&p[cfg.field+'Match']!=='unmatched').length,0);
  const standalone=location.protocol==='file:';
  return `<section class="dialog-section" id="data-coverage" data-dialog-section="coverage"><h3>${esc(t('coverage.heading',{matched,total:models.length}))}</h3><p>${esc(t('coverage.blurb',{label:binfo.label,datePart:binfo.date?t('coverage.datePart',{date:binfo.date}):''}))}</p><div class="coverage-list">${models.map(p=>{const sc=scoreOf(p,s);return `<div><button class="text-button" data-detail="${esc(p.id)}">${esc(p.display)}</button><strong>${sc==null?'—':(matchOf(p,s)==='alias'?'≈':'')+sc+(estimatedOf(p,s)?'*':'')}</strong><small>${esc(sc==null?noteOf(p,s):variantOf(p,s))}</small></div>`;}).join('')}</div><p class="coverage-links"><a href="/data/aa-catalogue.json" download>${esc(t('coverage.catalogue502'))}</a> <a href="/data/aa-catalogue-v5.0.1.json" download>${esc(t('coverage.catalogue501'))}</a> <a href="/data/aa-catalogue-v5.0.json" download>${esc(t('coverage.catalogue5'))}</a> <a href="/data/aa-catalogue-v4.3.2.json" download>${esc(t('coverage.catalogue432'))}</a> <a href="/data/aa-catalogue-v4.3.json" download>${esc(t('coverage.catalogue43'))}</a> <a href="/data/aa-catalogue-v4.2.json" download>${esc(t('coverage.catalogue42'))}</a> <a href="/data/vals-catalogue.json" download>${esc(t('coverage.vals'))}</a> ${standalone?esc(t('coverage.mappingHosted',{count:mappingCount})):`<a href="/data/downloads/benchmark-points.csv" download>${esc(t('coverage.mapping',{count:mappingCount}))}</a>`}</p></section>`;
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
function downloadsSection(){
  const standalone=location.protocol==='file:';
  const rows=DOWNLOAD_PACK.map(item=>standalone
    ?`<div class="download-row"><span class="download-file">${esc(item.label)}</span><small>${esc(t(item.desc))}</small></div>`
    :`<a class="download-row" href="/data/downloads/${esc(item.file)}" download="${esc(item.file)}"><span class="download-file">${esc(item.label)}${icon('download','mini')}</span><small>${esc(t(item.desc))}</small></a>`).join('');
  const revision=meta?.commit?`${esc(meta.commit.slice(0,7))}`:'unknown';
  const provenance=meta?.commit?t('downloads.provenance',{revision,date:esc(meta.pricingDate)}):t('downloads.provenanceBare');
  const offlineNote=!standalone&&!navigator.onLine?t('downloads.offlineNote'):'';
  return `<section class="dialog-section" id="data-downloads" data-dialog-section="downloads"><h3>${esc(t('downloads.heading'))}</h3><p>${provenance}</p><div class="download-list">${rows}</div><h4>${esc(t('downloads.chartHeading'))}</h4><p class="muted-note">${esc(t('downloads.chartNote'))}</p><div class="download-actions"><button class="button" type="button" id="chart-export-png">${esc(t('downloads.chartPng'))}</button><button class="button" type="button" id="chart-export-svg">${esc(t('downloads.chartSvg'))}</button></div>${standalone?`<p class="muted-note">${t('downloads.standaloneNote',{repo:SOURCE_REPO,revision})}</p>`:offlineNote?`<p class="muted-note">${esc(offlineNote)}</p>`:''}</section>`;
}
function sourcesSection(){
  const standalone=location.protocol==='file:';
  return `<section class="dialog-section" id="data-sources" data-dialog-section="sources"><h3>${esc(t('footer.sources'))}</h3>${standalone?'':`<p class="download-list"><a class="download-row" href="${esc(SOURCE_REPO)}" target="_blank" rel="noopener noreferrer"><span class="download-file">${esc(t('footer.openData'))} ${icon('arrow','mini')}</span></a><a class="download-row" href="${esc(meta?.aaUrl||'https://artificialanalysis.ai/leaderboards/models')}" target="_blank" rel="noopener noreferrer"><span class="download-file">${esc(t('footer.aa'))} ${icon('arrow','mini')}</span></a><a class="download-row" href="https://www.vals.ai/benchmarks" target="_blank" rel="noopener noreferrer"><span class="download-file">${esc(t('footer.vals'))} ${icon('arrow','mini')}</span></a></p>`}<p>${esc(t('method.apiNote'))}</p><p><a href="${SOURCE_REPO}/blob/${esc(meta?.commit||'')}/SOURCES.md" target="_blank" rel="noopener noreferrer">${esc(t('method.attribution'))}</a></p></section>`;
}
// Entry-point registry for the delegated `data-open-*` handler. Each value is
// the surface (or, for a merged panel, the section) that name has always meant.
const OPENERS={
  method:()=>showMethod(),
  data:()=>showData(),
  pricing:()=>showPricing(),
  downloads:()=>showDownloads(),
  coverage:()=>showCoverage(),
  glossary:()=>showGlossary(),
  offline:()=>showOffline(),
  providers:()=>showProviders(),
  budgets:()=>showBudgets(),
  views:()=>showViews(),
  snapshot:()=>showSnapshot(),
  // The palette needs a pointer-reachable trigger: Ctrl+K alone leaves it
  // unreachable for touch, switch and screen-reader users.
  palette:()=>{installPalette();$('#palette')?._open?.();},
};
function showData(focus=''){
  modal('data',t('footer.data'),`<h2>${esc(t('footer.data'))}</h2>${dialogNav(t('footer.data'),[['downloads',t('footer.downloads')],['coverage',t('footer.coverage')],['sources',t('footer.sources')]])}<div class="download-list"><button class="download-row" type="button" id="export" title="${esc(t('footer.csvTitle'))}" aria-label="${esc(t('footer.csvTitle'))}"><span class="download-file">${esc(t('footer.csv'))}${icon('download','mini')}</span><small>${esc(t('footer.csvTitle'))}</small></button></div>${downloadsSection()}${coverageSection()}${sourcesSection()}`);
  if(focus)jumpTo(focus);
}
// Named entry points are kept: they are the old dialogs' public names, and each
// one now lands on its section of the merged panel instead of a surface of its
// own. Nothing that called them before has to change.
function showDownloads(){return showData('downloads');}
function showCoverage(){return showData('coverage');}
function showPricing(){return showMethod('pricing');}
// Glossary terms resolve through the dictionary at open time so a language
// switch inside an open dialog never shows a stale locale. This is the only
// definition surface: the header `?` and the round badges are gone, and the
// methodology prose links here rather than repeating a term.
function TERMS(){return Object.fromEntries(['effective','score','allowance','frontier','confidence','workload'].map(key=>[key,{title:t('term.'+key+'.title'),body:t('term.'+key+'.body')}]));}
function showGlossary(){
  modal('glossary',t('footer.glossary'),`<h2>${esc(t('footer.glossary'))}</h2><div class="method-grid">${Object.entries(TERMS()).map(([key,entry])=>`<div class="method-box" data-term="${esc(key)}"><h3>${esc(entry.title)}</h3><p>${esc(entry.body)}</p></div>`).join('')}</div>`);
}
// Floating statistics card: a PiP-style overlay on 4:3-or-wider viewports.
// Drags carry momentum with elastic edges; releasing with at least 24px of the
// card past a side edge docks it into a chevron tab. Position and dock state
// stay on the device and out of share URLs.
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

// ===========================================================================
// One instrument: a ranking row and its chart point light each other
// ---------------------------------------------------------------------------
// Reading a number in the table and finding that plan in the plot were two
// separate tasks. Hovering a row now dims the plot to its own point; hovering
// a point marks its row. Pointer-driven only, and the chart's own spotlight is
// left alone: the table owns the dimming, the plot owns the ramp.
// ===========================================================================
function inPlot(el,scatter){
  const a=el.getBoundingClientRect(),b=scatter.getBoundingClientRect();
  return a.width>0&&a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom;
}
function bindCrossHighlight(){
  const scatter=$('#scatter'),body=$('#ranking-body');
  if(!scatter||!body)return;
  let activeId=null,activePoint=null;
  const clearPoint=()=>{if(activePoint)activePoint.classList.remove('point-linked');activePoint=null;scatter.classList.remove('linking');};
  const clearRow=()=>{for(const tr of document.querySelectorAll('#ranking-body tr.row-linked'))tr.classList.remove('row-linked');};
  const lightRow=id=>{
    clearRow();
    if(!id)return;
    const row=body.querySelector(`tr[data-row="${CSS.escape(id)}"]`);
    if(row)row.classList.add('row-linked');
  };
  const lightPoint=id=>{
    clearPoint();clearRow();
    if(!id)return;
    const point=scatter.querySelector(`.point[data-point="${CSS.escape(id)}"]`);
    // Dim the plot only to a mark the user can actually see: zoomed in, the
    // linked point can sit far outside the clip rect, and dimming 111 marks to
    // an invisible anchor reads as "hovering the table broke the chart".
    if(point&&inPlot(point,scatter)){activePoint=point;point.classList.add('point-linked');scatter.classList.add('linking');}
    const row=body.querySelector(`tr[data-row="${CSS.escape(id)}"]`);
    if(row)row.classList.add('row-linked');
  };
  body.addEventListener('pointerover',e=>{const tr=e.target.closest?.('tr[data-row]');if(tr)lightPoint(tr.dataset.row);});
  body.addEventListener('pointerleave',()=>lightPoint(null));
  // A point hover marks its row but never dims the plot: the spotlight ramp is
  // already the chart's own answer to the pointer.
  scatter.addEventListener('pointerover',e=>{const pt=e.target.closest?.('.point');lightRow(pt?pt.dataset.point:null);});
  scatter.addEventListener('pointerleave',()=>lightRow(null));
  document.addEventListener('focusin',e=>{
    const row=e.target.closest?.('tr[data-row]');
    const point=e.target.closest?.('.point');
    if(row)lightPoint(row.dataset.row);else if(point)lightRow(point.dataset.point);else if(!body.contains(e.target)&&!scatter.contains(e.target)){clearRow();clearPoint();}
  });
}

// The one authored moment on the page: on the first plot of a session the
// frontier draws itself and the marks settle. Driven by the Web Animations API
// rather than a CSS class, so the end state is discrete by construction: the
// animation owns the property, finishes, and leaves nothing to transition.
let chartIntroPlayed=false;
function playChartIntro(){
  if(chartIntroPlayed)return;
  const scatter=$('#scatter');
  if(!scatter||!scatter.querySelector('.plot-mark'))return;
  chartIntroPlayed=true;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const line=scatter.querySelector('.frontier-line');
  if(line&&line.getTotalLength){
    let len=0;
    try{len=Math.ceil(line.getTotalLength());}catch{}
    if(len>0){
      line.style.strokeDasharray=String(len);
      line.animate([{strokeDashoffset:String(len)},{strokeDashoffset:'0'}],{duration:720,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
    }
  }
  let i=0;
  for(const mark of scatter.querySelectorAll('.plot-mark')){
    const delay=Math.min(i,60)*5;
    mark.animate([{opacity:0,transform:'scale(.55)'},{opacity:1,transform:'none'}],{duration:340,delay,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'});
    i++;
  }
}

// ===========================================================================
// Command palette (Ctrl/Cmd+K) — one entry point to everything the page can do
// ---------------------------------------------------------------------------
// It reuses the page's own controls instead of reimplementing them: a benchmark
// pick is committed through the same listbox the rail uses, a toggle flips the
// same checkbox, a dialog opens through its real opener. Nothing here is a
// second way to change state.
// ===========================================================================
function installPalette(){
  if($('#palette'))return;
  const dialog=document.createElement('dialog');
  dialog.id='palette';dialog.className='palette';
  dialog.setAttribute('aria-label',t('palette.title'));dialog.setAttribute('data-i18n-aria-label','palette.title');
  dialog.innerHTML=`<div class="palette-box"><div class="palette-field"><svg class="icon" aria-hidden="true"><use href="#i-search"/></svg><input id="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" placeholder="${esc(t('palette.placeholder'))}" data-i18n-placeholder="palette.placeholder" autocomplete="off" spellcheck="false"><kbd>esc</kbd></div><ul class="palette-list" id="palette-list" role="listbox" aria-label="${esc(t('palette.title'))}" data-i18n-aria-label="palette.title"></ul><p class="palette-empty" role="status" aria-live="polite" hidden></p><div class="palette-foot"><span>↑ ↓</span><span>↵</span></div></div>`;
  document.body.appendChild(dialog);
  const input=dialog.querySelector('#palette-input'),list=dialog.querySelector('#palette-list');
  let items=[],active=0;
  const commands=()=>{
    const out=[];
    const push=(kind,title,sub,run,group=kind)=>out.push({kind,title,sub,run,group});
    for(const p of selection.rows)push(t('palette.model'),p.display,shortPlan(p),()=>showDetail(p.id),'model');
    for(const opt of $('#benchmark')?.options||[])push(t('label.benchmark'),opt.textContent,opt.value,()=>commitListbox($('#benchmark'),opt.value));
    for(const opt of $('#theme-mode')?.options||[])push(t('footer.theme'),opt.textContent,opt.value,()=>commitListbox($('#theme-mode'),opt.value));
    for(const opt of $('#theme-accent')?.options||[])push(t('footer.accent'),opt.textContent,opt.value,()=>commitListbox($('#theme-accent'),opt.value));
    for(const opt of $('#lang-mode')?.options||[])push(t('footer.language'),opt.textContent,opt.value,()=>commitListbox($('#lang-mode'),opt.value));
    for(const sel of ['#unscored','#frontier','#special','#intro']){
      const el=$(sel);if(!el)continue;
      const label=labelFor(el)?.textContent.trim()||el.name;
      const on=el.checked;
      push(t('palette.toggle'),label,on?'✓':'',()=>{el.checked=!on;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
    }
    for(const [opener,key] of [['[data-open-method]','footer.methodology'],['[data-open-data]','footer.data'],['[data-open-glossary]','footer.glossary'],['#views','toolbar.views'],['#share','toolbar.share']]){
      const el=$(opener);if(!el)continue;
      push(t('palette.dialog'),t(key),'',()=>el.click(),'dialog');
    }
    return out;
  };
  const fuzzy=(q,s)=>{
    if(!q)return 0;
    const t=s.toLowerCase();let i=0,score=0;
    for(const ch of q.toLowerCase()){
      const at=t.indexOf(ch,i);
      if(at<0)return -1;
      score+=at===i?2:1;i=at+1;
    }
    return score+Math.max(0,40-t.length)/40;
  };
  const render=()=>{
    const q=input.value.trim();
    const scored=items.map((it,idx)=>({it,idx,s:q?fuzzy(q,`${it.group} ${it.title} ${it.sub||''}`):0}));
    // With no query, show every non-model command plus a short model preview:
    // sixty models pushed the settings off the list entirely.
    const shown=q
      ? scored.filter(r=>r.s>=0).sort((a,b)=>b.s-a.s||a.it.title.localeCompare(b.it.title)).slice(0,60)
      : [...scored.filter(r=>r.it.group!=='model'),...scored.filter(r=>r.it.group==='model').slice(0,20)];
    // The kind is a group heading, not a per-row label: sixty rows all stamped
    // 'Model' is a column of noise that says nothing.
    const empty=dialog.querySelector('.palette-empty');
    if(!shown.length){
      list.innerHTML='';
      empty.textContent=t('palette.empty');empty.hidden=false;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    empty.hidden=true;
    // The kind stays in every option for screen readers; the group heading is
    // only the first row's job visually.
    list.innerHTML=shown.map((r,i)=>{const head=i===0||shown[i-1].it.kind!==r.it.kind;return `<li class="palette-item" role="option" id="palette-opt-${i}" data-i="${r.idx}" aria-selected="${i===active}"><span class="palette-title">${esc(r.it.title)}</span>${r.it.sub?`<span class="palette-sub">${esc(r.it.sub)}</span>`:''}<span class="palette-kind${head?'':' palette-kind-sr'}">${esc(r.it.kind)}</span></li>`;}).join('');
    const act=list.querySelector('[aria-selected="true"]');
    if(act){input.setAttribute('aria-activedescendant',act.id);act.scrollIntoView({block:'nearest'});}
    else input.removeAttribute('aria-activedescendant');
    dialog._shown=shown;
  };
  const run=(i)=>{
    const target=dialog._shown?.[i];
    if(!target)return;
    if(target.it.group==='model'||target.it.group==='dialog')returnFocus=null;
    dialog.close();
    target.it.run();
  };
  const open=()=>{
    returnFocus=document.activeElement;
    items=commands();active=0;input.value='';render();
    if(!dialog.open)dialog.showModal();
    input.focus();
  };
  // The palette is modal; Tab must not walk into the page behind it.
  dialog.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const f=[...dialog.querySelectorAll('input,button,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.offsetParent!==null);
    if(!f.length)return;
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  input.addEventListener('input',()=>{active=0;render();});
  input.addEventListener('keydown',e=>{
    const shown=dialog._shown||[];
    if(e.key==='ArrowDown'){e.preventDefault();active=Math.min(active+1,shown.length-1);render();}
    else if(e.key==='ArrowUp'){e.preventDefault();active=Math.max(active-1,0);render();}
    else if(e.key==='Home'){e.preventDefault();active=0;render();}
    else if(e.key==='End'){e.preventDefault();active=shown.length-1;render();}
    else if(e.key==='Enter'){e.preventDefault();run(active);}
    else if(e.key==='Escape'){e.preventDefault();dialog.close();}
  });
  list.addEventListener('pointermove',e=>{const li=e.target.closest('.palette-item');if(!li)return;const i=Number([...list.children].indexOf(li));if(Number.isFinite(i)&&i!==active){active=i;render();}});
  list.addEventListener('click',e=>{const li=e.target.closest('.palette-item');if(!li)return;run(Number([...list.children].indexOf(li)));});
  // Return focus to whatever held it before the palette opened; the old
  // branch pointed at an id the document never defines.
  let returnFocus=null;
  dialog.addEventListener('close',()=>{const el=returnFocus;returnFocus=null;if(el&&document.contains(el))try{el.focus({preventScroll:true});}catch{}});
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  window.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();if(dialog.open)dialog.close();else open();}
  });
  dialog._open=open;
}

// NOTE: a focus-scroll that moved the page clear of the floating stats card was
// removed. It fired for every focused control, moved the page under layout
// measurement, and broke chart geometry assertions — the card's occlusion is a
// documented limitation (dock it) rather than something to fix by scrolling.

// Popover disclosures render as overlays but only closed on click-outside;
// Escape is the dismissal every keyboard user tries first.
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented)return;
  // The dialog is the topmost surface: Escape must close it before any
  // popover behind it, or the modal stays open under a closed menu.
  if(document.querySelector('#modal')?.open||document.querySelector('#palette')?.open)return;
  for(const id of ['#view-menu','#footer-device','#provider-picker']){
    const d=document.querySelector(id);
    if(d?.open){e.preventDefault();d.open=false;d.querySelector('summary')?.focus();return;}
  }
});
