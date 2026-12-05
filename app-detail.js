// Detail-dialog note composition. Pure string building: the caller passes the
// pricing point and the committed meta, so this module has no page state.
import { t } from './i18n.js';
import { pricingAuditFor, usdLabel, workloadBasis, isFutureActive, uiLabel } from './model.js';
import { scenarioLabelOf } from './app-core.js';

export function detailNotes(p, meta){
  const notes=[workloadBasis(p)],audit=pricingAuditFor(meta);
  // The adopted payload writes data_date_from as "Plan · model" — a conjunctive
  // middot that would paint inside this sentence. It is data, so rewrite it at
  // the display boundary instead of editing data/.
  const from=uiLabel(p.data_date_from||'');
  if(p.data_date)notes.push(t('note.evidence',{date:p.data_date,kind:p.data_date_kind||t('note.kindDefault'),from:from?t('note.evidenceFrom',{source:from}):''}));
  if(p.plan_en)notes.push(t('note.chinaPair'));
  if(p.offer?.billingCycle==='annual')notes.push(t('note.annualPrepay',{currency:p.offer.upfrontCurrency,price:usdLabel(p.offer.upfrontPrice)}));
  if(p.billing==='metered')return [...notes,t('note.meteredBlend')];
  if(p.offer?.notes?.length)return [...notes,...p.offer.notes];
  if(p.unmetered&&p.promo_until)notes.push(t('note.devinPromo'));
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
  if(p.vendor==='GLM')notes.push(t('note.glmScenario',{scenario:scenarioLabelOf(p.scenario||'midpoint')}));
  if(p.vendor==='OpenCode')notes.push(t('note.opencode'));
  if(p.vendor==='MiniMax')notes.push(t('note.minimax'));
  if(p.vendor==='xAI'||p.vendor==='SpaceXAI')notes.push(t('note.xai'));
  if(p.vendor==='Alibaba')notes.push(t('note.alibaba'));
  if(p.scenario&&p.scenario!=='midpoint')notes.push(t(p.scenario==='offpeak'?'note.offpeak':'note.peak'));
  return notes;
}
