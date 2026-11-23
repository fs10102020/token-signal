// Pure helpers extracted from app.js so the parts that do not touch the DOM
// can be unit tested. app.js keeps thin wrappers that pass its module-level
// `state`, `selection` and `all` bindings, so the render path is unchanged.
import {defaults,confidenceOf,feeBandLabel,confidenceLevelLabel,normalizeFilterValues} from './model.js';
import {t} from './i18n.js';
import {axisFor} from './chart.js';

// Every control that changes the ranked set or the selected measure changes
// the signature. Sort, paging and presentation state stay out of it so they
// never reset the allowance bar limit.
export function barsSignatureOf(state){
  return JSON.stringify([state.q,state.benchmark,state.scoreMin,state.scoreMax,state.priceMin,state.priceMax,state.provider,state.usage,state.confidence,state.unscored,state.special,state.unique,state.frontier,state.intro,state.scenario,state.bars,state.feeBand]);
}

// All-configurations rows mint "<base>::<configuration_id>" ids that never
// enter `rows`; actions resolve them to the base offer and saved state
// (watchlist, comparison, grades) canonicalizes to the base id.
export function canonicalIdOf(id, rows){
  if(rows.some(x=>x.id===id))return id;
  const text=String(id), cut=text.lastIndexOf('::');
  if(cut>0&&rows.some(x=>x.id===text.slice(0,cut)))return text.slice(0,cut);
  return id;
}

// Prefer the visible row (selection) over the backing snapshot, then fall back
// to the base offer an expanded configuration row points at.
export function rowForOf(id, selectionRows, all){
  const exact=selectionRows.find(x=>x.id===id)||all.find(x=>x.id===id);
  if(exact)return exact;
  const base=canonicalIdOf(id, all);
  return selectionRows.find(x=>x.id===base)||all.find(x=>x.id===base)||null;
}

// Grades are stored against base offer ids; a missing grade reads as 'okay'.
export function gradeFor(id, grades, rows){
  const direct=grades.get(id);
  if(direct)return direct;
  return grades.get(canonicalIdOf(id, rows))||'okay';
}

// Confidence column: boards display score-mapping confidence while the
// confidence filter applies allowance confidence; `differs` marks a value
// where the two disagree (documented in the glossary).
export function confidenceCellFor(p, state){
  const value=confidenceOf(p,state);
  return {value,differs:!!value&&value!==p.confidence};
}

// Chart data domain: whole decades on log10 cost, the score axis from
// axisFor. A cost axis that collapses to one decade is widened so the plot
// always has a span to lay out.
export function chartDomainFor(costs, scores){
  let x0=Math.floor(Math.log10(Math.min(...costs))), x1=Math.ceil(Math.log10(Math.max(...costs)));
  if(x0===x1)x1++;
  const axis=axisFor(scores);
  return {x0,x1,y0:axis.ymin,y1:axis.ymax,step:axis.step};
}

export function sameChartDomain(a,b){
  return !!a&&!!b&&a.x0===b.x0&&a.x1===b.x1&&a.y0===b.y0&&a.y1===b.y1;
}

export function fitChartView(dom){
  return {x0:dom.x0,x1:dom.x1,y0:dom.y0,y1:dom.y1};
}

// The zoom/pan window survives a re-render that keeps the data domain (resize,
// expand); a changed domain — new filter, board or data — refits the view.
export function chartViewFor(dom, previousDom, previousView){
  return sameChartDomain(previousDom,dom)&&previousView?previousView:fitChartView(dom);
}

export function minChartSpanFor(dom){
  return {x:Math.min(dom.x1-dom.x0,Math.max(0.15,(dom.x1-dom.x0)/64)),y:Math.min(dom.y1-dom.y0,Math.max(5,(dom.y1-dom.y0)/64))};
}

export function chartIsFit(view, dom){
  return !!view&&!!dom&&Math.abs(view.x0-dom.x0)<1e-9&&Math.abs(view.x1-dom.x1)<1e-9&&Math.abs(view.y0-dom.y0)<1e-9&&Math.abs(view.y1-dom.y1)<1e-9;
}

export function chartIsMaxZoom(view, dom){
  if(!view||!dom)return true;
  const min=minChartSpanFor(dom);
  return view.x1-view.x0<=min.x*1.000001&&view.y1-view.y0<=min.y*1.000001;
}

// Scenario ids are state (URLs, saved views, CSV); every user-visible label
// routes through the dictionary in all twelve locales, raw id as the fallback.
const SCENARIO_IDS=['offpeak','peak','midpoint','all'];
export const scenarioLabelOf=id=>SCENARIO_IDS.includes(id)?t('scenario.'+id):id;

// Summarise stored view filters. Saved records from this build carry every
// key, but imported files may be partial and older/hand-written records can
// contain nullish values: start from defaults and ignore null/undefined so a
// missing price, provider or boolean never renders as `undefined`, a raw
// placeholder or the wrong "scored only" chip.
export function viewSummaryOf(raw){
  const f={...defaults,...normalizeFilterValues(raw)};
  const parts=[];
  if(f.q)parts.push(t('filter.q',{q:String(f.q)}));if(f.priceMax!=='')parts.push(t('views.summaryPriceMax',{value:f.priceMax}));if(f.priceMin!=='')parts.push(t('views.summaryPriceMin',{value:f.priceMin}));
  if(f.scoreMin!=='')parts.push(t('views.summaryScoreMin',{value:f.scoreMin}));if(f.scoreMax!=='')parts.push(t('views.summaryScoreMax',{value:f.scoreMax}));
  if(f.feeBand&&f.feeBand!=='all')parts.push(t('views.summaryFee',{band:feeBandLabel(f.feeBand)}));
  if(f.provider!=='all')parts.push(String(f.provider));if(f.frontier)parts.push(t('views.summaryFrontier'));if(f.intro)parts.push(t('views.summaryIntro'));if(f.special)parts.push(t('views.summarySpecial'));if(f.unique)parts.push(t('views.summaryUnique'));if(!f.unscored)parts.push(t('views.summaryScored'));if(f.confidence!=='all')parts.push(t('views.summaryConfidence',{level:confidenceLevelLabel(f.confidence)}));if(f.scenario&&f.scenario!=='midpoint')parts.push(t('views.summaryScenario',{scenario:scenarioLabelOf(f.scenario)}));if(Number(f.usage)!==100)parts.push(t('views.summaryUsage',{usage:f.usage}));
  // A saved view's filter list is UI chrome, so it reads as a sentence: the
  // parts are separated by a comma rather than a decorative middot.
  return parts.join(', ')||t('views.default');
}

// The slide's easing, solved exactly so the dock/undock clip keyframes follow
// the card frame-for-frame instead of merely riding along beside it.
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
// directions share the exact same mapping. `tabGutter` is the dock tab slot
// reserved on the trailing edge (6px in bindFloatingStats).
export function morphFrames(side,fullW,pad,destW,r,x0,x1,viewW,dir,tabGutter){
  const frames=[];
  for(let i=0;i<=20;i++){
    const u=i/20,s=easeY(u),x=x0+(x1-x0)*s;
    const pv=dir==='dock'?smooth(Math.max(0,(s-.4)/.6)):1-smooth(Math.min(1,s/.5));
    // Bleed is held while flying and converges only at the park (pv >= 0.85); pad == 0 keeps the shipped constant -64.
    const tb = pad === 0 ? '-64' : (-64 + (64 + pad) * smooth(Math.max(0, (pv - .85) / .15))).toFixed(2);
    const left=side==='left'?Math.min(fullW-destW,Math.max(-64,-x)):-64;
    const right=side==='left'?-64:fullW-Math.min(fullW+64,Math.max(destW,(viewW-tabGutter)-x));
    frames.push({offset:u,clipPath:`inset(${tb}px ${right.toFixed(2)}px ${tb}px ${left.toFixed(2)}px round ${r}px)`,easing:'linear'});
  }
  return frames;
}

// ---- Round 43: snapshot, tour and simulator helpers ----
// Pure, so the unit tests pin them without a DOM.

// Formatting from the date's own parts keeps the day from shifting per viewer.
export function dateStamp(value, locale='en'){
  const iso=String(value??'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return '';
  const [y,m,d]=iso.split('-').map(Number);
  try{return new Intl.DateTimeFormat(locale==='en'?'en-GB':locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,d)));}
  catch{return iso;}
}

// One row per distinct model: three rows repeating one model is not worth
// sharing. The ranking table is untouched.
export function snapshotRows(rows, limit=3){
  const seen=new Set(),out=[];
  for(const p of rows){
    const key=p.model||p.display;
    if(seen.has(key))continue;
    seen.add(key);
    out.push({id:p.id,display:p.display,plan:p.plan,vendor:p.vendor,score:p.score,scored:p.scored,fee:p.fee,color:p.color});
    if(out.length>=limit)break;
  }
  return out;
}

// A label with nothing after it reads as a bug, so the line always has a value.
export function filterLine(labels,fallback=''){
  return labels.map(label=>String(label).trim()).filter(Boolean).join(', ')||fallback;
}

// Canvas has no CSS ellipsis, so the card trims by measurement.
export function clipToWidth(text,measure,max){
  const source=String(text);
  if(!source||measure(source)<=max)return source;
  let lo=0,hi=source.length;
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    if(measure(source.slice(0,mid)+'…')<=max)lo=mid;else hi=mid-1;
  }
  return lo>0?source.slice(0,lo).trimEnd()+'…':'…';
}

// A row with no score shows the price alone: "Intelligence" followed by a
// placeholder is the same dangling label the filter line had to avoid.
export function snapshotText({date,filterLine:line,rows,total,scoreLabel=''}){
  const out=[`Token Signal, ${date}`];
  if(line)out.push(line);
  rows.forEach((row,index)=>{
    const scored=row.scored!==false&&row.score;
    const score=scored?(scoreLabel?`${scoreLabel} ${row.score}`:row.score):'';
    out.push(`${index+1}. ${row.display} (${row.plan}, ${row.vendor}) ${row.fee}${score?`, ${score}`:''}`);
  });
  out.push(`${total} options, updated ${date}`);
  return out.join('\n');
}

export function tourStep(index,delta,total){
  if(!(total>0))return 0;
  const next=Number(index)+Number(delta);
  if(!Number.isFinite(next))return 0;
  return Math.min(total-1,Math.max(0,next));
}

export const tourAvailable=total=>Number(total)>=3;

export const tourProgress=(index,total)=>({index:index+1,total});

// costOf is the average effective rate (fee / included), not a marginal one, so
// billing it from the first token would charge the fee twice at the boundary.
// A zero allowance means nothing included: an unmetered offer has costOf 0, a
// metered API fee 0.
export function simSpend(fee,costPerMillion,millions,allowanceMillions=0){
  const base=Number(fee||0);
  const volume=Number.isFinite(Number(millions))&&Number(millions)>0?Number(millions):0;
  const included=Number(allowanceMillions)||0;
  if(!(volume>included+1e-9))return base;
  return base+(volume-included)*Number(costPerMillion||0);
}

// A null or infinite allowance has no boundary for `exceeds` to test.
export function simAllowance(allowance){
  if(allowance==null||allowance===Infinity)return {millions:null,finite:false};
  return {millions:Number(allowance)/1e6,finite:true};
}

export function simExceeds(millions,allowanceMillions){
  if(allowanceMillions==null)return false;
  return Number(millions)>Number(allowanceMillions)+1e-9;
}
