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
  return parts.join(' · ')||t('views.default');
}
