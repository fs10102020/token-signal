// Unit coverage for the pure helpers extracted from app.js into app-core.js.
// The wrappers in app.js only bind their module-level state; these tests pin
// the selection, signature and chart-domain contracts directly.
import test from 'node:test';
import assert from 'node:assert/strict';
import {barsSignatureOf,canonicalIdOf,rowForOf,gradeFor,confidenceCellFor,chartDomainFor,sameChartDomain,fitChartView,chartViewFor,minChartSpanFor,chartIsFit,chartIsMaxZoom,scenarioLabelOf,viewSummaryOf} from '../app-core.js';
import {defaults} from '../model.js';
import {axisFor} from '../chart.js';

test('barsSignatureOf pins the filter fields in order', () => {
  const state={...defaults};
  assert.equal(barsSignatureOf(state),JSON.stringify([
    state.q,state.benchmark,state.scoreMin,state.scoreMax,state.priceMin,state.priceMax,
    state.provider,state.usage,state.confidence,state.unscored,state.special,state.unique,
    state.frontier,state.intro,state.scenario,state.bars,state.feeBand,
  ]));
});

test('barsSignatureOf ignores sort, paging and presentation state', () => {
  const base={...defaults};
  for(const patch of [{sort:'monthly'},{dir:'desc'},{api:true},{chartColors:'plan'},{labels:'all'},{expanded:true},{lang:'de'},{configuration:'all'}]){
    assert.equal(barsSignatureOf({...base,...patch}),barsSignatureOf(base),JSON.stringify(patch));
  }
  for(const patch of [{q:'kimi'},{feeBand:'30-100'},{bars:'allowance'},{usage:0},{unscored:false},{scenario:'peak'}]){
    assert.notEqual(barsSignatureOf({...base,...patch}),barsSignatureOf(base),JSON.stringify(patch));
  }
});

test('canonicalIdOf keeps known ids and resolves only existing expanded bases', () => {
  const rows=[{id:'plan::model'},{id:'plain'}];
  assert.equal(canonicalIdOf('plain',rows),'plain');
  assert.equal(canonicalIdOf('plan::model',rows),'plan::model');
  assert.equal(canonicalIdOf('plan::model::config-a',rows),'plan::model','the last :: segment is the configuration id');
  assert.equal(canonicalIdOf('plan::unknown',rows),'plan::unknown','an unknown base keeps the row id');
  assert.equal(canonicalIdOf('::model',rows),'::model','a leading separator is not a base');
  assert.equal(canonicalIdOf('missing::config',rows),'missing::config');
});

test('rowForOf prefers the visible row, then the snapshot, then the canonical base', () => {
  const selectionRows=[{id:'a',from:'selection'},{id:'base',from:'selection-base'}];
  const all=[{id:'a',from:'all'},{id:'b',from:'all'},{id:'base',from:'all'},{id:'base2',from:'all-base2'}];
  assert.equal(rowForOf('a',selectionRows,all).from,'selection');
  assert.equal(rowForOf('b',selectionRows,all).from,'all');
  assert.equal(rowForOf('base::config',selectionRows,all).from,'selection-base','canonical selection row wins over the base snapshot row');
  assert.equal(rowForOf('base2::config',selectionRows,all).from,'all-base2');
  assert.equal(rowForOf('missing',selectionRows,all),null);
});

test('gradeFor reads the direct grade, then the base grade, then the okay default', () => {
  const rows=[{id:'base'}];
  assert.equal(gradeFor('a',new Map([['a','great']]),rows),'great');
  assert.equal(gradeFor('base::config',new Map([['base','poor']]),rows),'poor');
  assert.equal(gradeFor('other',new Map([['base','poor']]),rows),'okay');
  assert.equal(gradeFor('base::config',new Map([['base','']]),rows),'okay','a falsy stored grade falls through');
});

test('confidenceCellFor reports the board confidence and marks a disagreement', () => {
  const board={benchmark:'board-aa-intelligence'};
  assert.deepEqual(confidenceCellFor({confidence:'low',aaIntelConfidence:'high'},board),{value:'high',differs:true});
  assert.deepEqual(confidenceCellFor({confidence:'low'},board),{value:'low',differs:false});
  assert.deepEqual(confidenceCellFor({confidence:'medium'},{benchmark:'aa-intelligence-4.3.2'}),{value:'medium',differs:false});
  assert.deepEqual(confidenceCellFor({},{benchmark:'aa-intelligence-4.3.2'}),{value:'',differs:false});
});

test('chartDomainFor rounds the log cost axis outward and widens a single decade', () => {
  const scores=[10,90], axis=axisFor(scores);
  assert.deepEqual(chartDomainFor([0.01,10],scores),{x0:-2,x1:1,y0:axis.ymin,y1:axis.ymax,step:axis.step});
  assert.deepEqual(chartDomainFor([0.003,120],scores),{x0:-3,x1:3,y0:axis.ymin,y1:axis.ymax,step:axis.step});
  assert.deepEqual([chartDomainFor([1,1],[50]).x0,chartDomainFor([1,1],[50]).x1],[0,1],'a collapsed decade gains one unit of span');
});

test('the zoom window survives an unchanged domain and refits when the domain changes', () => {
  const dom={x0:-2,x1:3,y0:0,y1:100,step:10};
  const view={x0:-1,x1:2,y0:10,y1:90};
  assert.deepEqual(fitChartView(dom),{x0:-2,x1:3,y0:0,y1:100});
  assert.equal(sameChartDomain(dom,{...dom}),true);
  assert.equal(sameChartDomain(dom,{...dom,x1:4}),false);
  assert.equal(sameChartDomain(null,dom),false);
  assert.equal(chartViewFor(dom,{...dom},view),view,'resize/expand keeps the same view object');
  assert.deepEqual(chartViewFor(dom,null,view),fitChartView(dom),'the first render fits');
  assert.deepEqual(chartViewFor(dom,dom,null),fitChartView(dom),'a missing view fits');
  assert.deepEqual(chartViewFor({...dom,x1:5},dom,view),fitChartView({...dom,x1:5}),'a changed domain refits');
});

test('minimum span floors keep a usable zoom window without exceeding the domain', () => {
  assert.deepEqual(minChartSpanFor({x0:0,x1:64,y0:0,y1:640}),{x:1,y:10});
  assert.deepEqual(minChartSpanFor({x0:0,x1:4,y0:0,y1:40}),{x:0.15,y:5});
  assert.deepEqual(minChartSpanFor({x0:0,x1:0.05,y0:0,y1:3}),{x:0.05,y:3},'the floor never grows past the data domain');
});

test('chart fit and max-zoom read the view against the data domain', () => {
  const dom={x0:-2,x1:3,y0:0,y1:100};
  assert.equal(chartIsFit({...dom},dom),true);
  assert.equal(chartIsFit({...dom,x0:-2+5e-10},dom),true,'sub-epsilon drift still counts as fit');
  assert.equal(chartIsFit({...dom,x0:-2+1e-8},dom),false);
  assert.equal(chartIsFit(null,dom),false);
  const zoomDom={x0:0,x1:64,y0:0,y1:640};
  assert.equal(chartIsMaxZoom({x0:0,x1:1,y0:0,y1:10},zoomDom),true);
  assert.equal(chartIsMaxZoom({x0:0,x1:1.000002,y0:0,y1:10},zoomDom),false);
  assert.equal(chartIsMaxZoom(null,zoomDom),true,'no view means the reset control is disabled, as before');
});

test('viewSummaryOf survives partial and nullish imported filters',()=>{
  assert.equal(viewSummaryOf(null),'Default filters');
  assert.equal(viewSummaryOf({priceMax:'50'}),'≤$50');
  assert.equal(viewSummaryOf({scoreMin:null,scoreMax:undefined,provider:null,confidence:null,scenario:undefined,usage:null,unscored:undefined,q:null}),'Default filters');
  assert.equal(viewSummaryOf({unscored:false}),'scored only');
  assert.equal(viewSummaryOf({q:'Step',priceMax:'50',frontier:true,confidence:'high',usage:40}),'“Step” · ≤$50 · frontier · high confidence · 40% usage');
  assert.equal(viewSummaryOf({scenario:'peak'}),'Peak scenario');
  assert.equal(scenarioLabelOf('peak'),'Peak');
  assert.equal(scenarioLabelOf('raw-id'),'raw-id');
});
