import {SOURCE_REPO,defaults,money,precise,tokens,escapeHTML as esc,normalize,validatePayload,validateMeta,scoreOf,variantOf,sourceOf,estimatedOf,matchOf,noteOf,conditionsFor,rowFlags,costOf,allowanceOf,selectRows,rangeError,stateFromURL,queryFor,csvFor,benchmarkLabel,benchmarkInfo,normalizeBenchmark,stableColor,planKey,isFutureActive,isOfferSpecial} from './model.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>`<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
let data,meta,all=[],state=stateFromURL(location.search),selection={rows:[],base:[],frontier:[],grades:new Map()},page=1,chosen=new Set(),toastTimer,lastFocus;
let barsLimit=5, highlightedKey=null;
const pageSize=12;
const gradeNames={great:'Great value',okay:'Okay value',poor:'Poor value'};
const aliases={OpenAI:'OA',Anthropic:'AN',xAI:'XA',Cursor:'CU',Kimi:'KI',GLM:'GL',MiniMax:'MM',Alibaba:'AL',OpenCode:'OC',Command:'CC',Ollama:'OL',DeepSeek:'DS'};
const shortPlan=p=>p.plan.replace('ChatGPT ','').replace('Claude ','').replace(' (Sep 14+)','').replace(' (existing customer',' (existing').replace(' (new customer',' (new').replace('MiniMax Token Plan ','').replace('GLM Coding ','GLM ').replace('Membership ','');
const scoreText=p=>scoreOf(p,state)==null?'—':Number(scoreOf(p,state).toFixed(1)).toString();
const benchmarkName=()=>benchmarkLabel(state,meta);
const estimated=p=>estimatedOf(p,state);
const grade=p=>selection.grades.get(p.id)||'okay';
const planColor=p=>meta.categoricalColors?.['plan:'+planKey(p)]||stableColor(planKey(p),'plan');
const companyColor=p=>meta.categoricalColors?.['company:'+p.company]||stableColor(p.company,'company');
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
  const apply=()=>{
    let resolved=mode;
    if(mode==='system'){resolved=(matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';}
    root.dataset.theme=resolved;root.dataset.accent=accent;
    root.style.colorScheme=resolved;
    $('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--bg').trim();
    const mm=$('#theme-mode'), ma=$('#theme-accent');
    if(mm)mm.value=mode; if(ma)ma.value=accent;
  };
  apply();
  try{matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if(mode==='system')apply();});}catch{}
  $('#theme-mode')?.addEventListener('change',e=>{mode=e.target.value;try{localStorage.setItem('ts-theme-mode',mode);}catch{}apply();});
  $('#theme-accent')?.addEventListener('change',e=>{accent=e.target.value;try{localStorage.setItem('ts-theme-accent',accent);}catch{}apply();});
}
function accentVar(){return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#4f8cff';}
function gradeColor(g){return g==='great'?'var(--ok)':g==='poor'?'var(--bad)':'var(--warn)';}
function toast(text){clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,4500);}
function modal(title,html){if(!$('#modal').open)lastFocus=document.activeElement;$('#modal-content').innerHTML=html;$('#modal-eyebrow').textContent=title;$('#modal').showModal();$('#modal').scrollTop=0;$('#close-modal').focus();}
function closeModal(){$('#modal').close();if(lastFocus?.isConnected)lastFocus.focus();}
function syncForm(){for(const el of $('#filter-form').elements){if(!(el.name in state))continue;if(el.type==='checkbox')el.checked=state[el.name];else el.value=state[el.name];}$('#chart-colors').value=state.chartColors;$('#chart-labels').value=state.labels;$('#sort').value=state.sort;$('#show-api').checked=state.api;$('#usage-output').textContent=state.usage+'%';$$('[data-bars]').forEach(b=>b.classList.toggle('active',b.dataset.bars===state.bars));}
function updateURL(){const q=queryFor(state);history.replaceState(null,'',location.pathname+(q?'?'+q:''));}
function apply(patch={},resetPage=true){const prevKey=barsSignature();state={...state,...patch};if(resetPage)page=1;if(barsSignature()!==prevKey)barsLimit=5;syncForm();updateURL();render();}
function barsSignature(){return JSON.stringify([state.q,state.benchmark,state.scoreMin,state.scoreMax,state.priceMin,state.priceMax,state.provider,state.usage,state.confidence,state.unscored,state.special,state.unique,state.frontier,state.intro,state.scenario,state.bars]);}
function render(){
  selection=selectRows(all,state);
  const rows=selection.rows;
  page=Math.max(1,Math.min(page,Math.ceil(rows.length/pageSize)||1));
  $('#result-count').textContent=rows.length;
  $('#usage-output').textContent=state.usage+'%';
  $('#filter-validation').textContent=rangeError(state);
  const hasRange=state.scoreMin!==''||state.scoreMax!=='';
  $('#unscored').disabled=hasRange||state.frontier;
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  $('#benchmark-hint').textContent=(binfo.date?`${binfo.label} · ${binfo.date}. `:`${binfo.label}. `)+(hasRange?'Unscored models are excluded by this range.':'* AA estimate · ≈ inferred alias. Tap a model for tested effort and source.');
  // Eligibility summary (single, responsive to filters)
  const scen = state.scenario==='all'?'all GLM scenarios':`GLM ${state.scenario}`;
  $('#eligibility-summary').textContent = state.special
    ? `${rows.length} options · including legacy, future and unreviewed offers · ${scen}`
    : `Legacy, historical and future offers excluded · ${rows.length} options · ${scen}`;
  // Footer provenance (consolidated, replaces hero clutter)
  const subs=all.filter(p=>p.billing==='subscription').length, apis=all.filter(p=>p.billing==='metered').length;
  $('#footer-meta').textContent=`Pricing ${meta.pricingDate} · ${meta.commit.slice(0,7)} · ${subs} subscriptions + ${apis} API refs · AA v4.3 ${meta.aaDateV43||''} · AA v4.2 ${meta.aaDateV42||meta.aaDate||''}`;
  $$('[data-budget]').forEach(b=>b.classList.toggle('active',String(state.priceMax)===b.dataset.budget&&state.priceMin===''));
  $$('[data-preset]').forEach(b=>{
    const n=b.dataset.preset;
    const isAll=n==='all'&&!state.q&&!state.priceMax&&!state.priceMin&&!state.scoreMin&&!state.scoreMax&&!state.frontier&&!state.intro&&state.provider==='all';
    b.classList.toggle('active',isAll
      ||(n==='budget20'&&String(state.priceMax)==='20'&&state.priceMin==='')
      ||(n==='premium'&&String(state.priceMin)==='100')
      ||(n==='intro'&&state.intro)
      ||(n==='intelligence'&&String(state.scoreMin)===(String(benchmarkInfo(meta,state.benchmark).threshold)))
      ||(n==='frontier'&&state.frontier));
  });
  $('#tooltip').hidden=true;renderStats();renderScatter();renderBars();renderTable();renderCompareTray();renderMobileSummary();
}
function renderStats(){
  const rows=selection.rows;
  const cheapest=[...rows].sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  const strongest=[...rows].filter(p=>scoreOf(p,state)!=null).sort((a,b)=>scoreOf(b,state)-scoreOf(a,state)||costOf(a,state)-costOf(b,state))[0];
  const budget=[...rows].sort((a,b)=>a.price_usd-b.price_usd)[0];
  const stat=(label,val,unit,sub,ic)=>`<div class="stat"><span class="eyebrow">${label}<span class="stat-icon">${icon(ic,'mini')}</span></span><strong>${val}<em>${unit}</em></strong><p>${esc(sub)}</p></div>`;
  $('#stats').innerHTML=stat('MATCHING OPTIONS',rows.length,'plans × models',`${new Set(rows.map(p=>p.model)).size} models · ${new Set(rows.map(p=>p.vendor)).size} providers`,'grid')+stat('LOWEST TOKEN COST',cheapest?precise(costOf(cheapest,state)):'—','/ 1M',cheapest?`${cheapest.display} · ${shortPlan(cheapest)}`:'Adjust your filters','bolt')+stat('HIGHEST INTELLIGENCE',strongest?scoreText(strongest):'—','score',strongest?`${strongest.display} · ${benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).short}`:'No scored models in this selection','signal')+stat('LOWEST MONTHLY FEE',budget?money(budget.price_usd):'—','/ mo',budget?`${budget.plan} · ${state.usage}% allowance used`:'Adjust your filters','arrow');
}
function renderMobileSummary(){
  const rows=selection.rows, cheapest=rows[0]&&[...rows].sort((a,b)=>costOf(a,state)-costOf(b,state))[0];
  $('#mobile-summary-line').innerHTML=`<b>${rows.length}</b> options <span>· from ${cheapest?precise(costOf(cheapest,state)):'—'} / 1M</span>`;
  $('#mobile-summary-details').innerHTML=$('#stats').innerHTML;
}
function getApiRows(){return all.filter(p=>p.billing==='metered'&&scoreOf(p,state)!=null&&(state.scoreMin===''||scoreOf(p,state)>=Number(state.scoreMin))&&(state.scoreMax===''||scoreOf(p,state)<=Number(state.scoreMax)));}
function renderScatter(){
  const scored=selection.rows.filter(p=>scoreOf(p,state)!=null),apis=state.api?getApiRows():[],points=[...scored,...apis];
  const keyEl=$('#color-key'), itemsEl=$('#color-key-items');
  keyEl.hidden=state.chartColors!=='company';
  if(state.chartColors==='company'){
    const companies=[...new Map(points.map(p=>[p.company,p])).values()];
    const plans=[...new Map(points.map(p=>[planKey(p),p])).values()];
    itemsEl.innerHTML='<b>Company · left half</b>'+companies.map(p=>`<button class="key-item" data-key-company="${esc(p.company)}" aria-pressed="false"><i style="background:${esc(companyColor(p))}"></i>${esc(p.company)}</button>`).join('')
      +'<b>Subscription · right half</b>'+plans.map(p=>`<button class="key-item" data-key-plan="${esc(planKey(p))}" aria-pressed="false"><i style="background:${planColor(p)}"></i>${esc(shortPlan(p))}</button>`).join('');
  } else itemsEl.innerHTML='';
  if(!points.length){$('#scatter').innerHTML='<div class="chart-empty">No benchmarked options to plot.<small>Widen the range or choose another benchmark.</small></div>';return;}
  const mobile=innerWidth<=760,W=mobile?430:640,H=mobile?330:350,L=mobile?38:48,R=mobile?18:24,T=28,B=45,iw=W-L-R,ih=H-T-B;
  const costs=points.map(p=>costOf(p,state)),scores=points.map(p=>scoreOf(p,state));
  let xmin=Math.floor(Math.log10(Math.min(...costs))),xmax=Math.ceil(Math.log10(Math.max(...costs)));if(xmin===xmax)xmax++;
  let ymin=Math.max(0,Math.floor((Math.min(...scores)-3)/5)*5),ymax=Math.min(100,Math.ceil((Math.max(...scores)+3)/5)*5);if(ymin===ymax)ymax+=5;
  const x=n=>L+(Math.log10(n)-xmin)/(xmax-xmin)*iw,y=n=>T+ih-(n-ymin)/(ymax-ymin)*ih;
  const accent=accentVar();
  let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Scatter plot of ${scored.length} subscription options: intelligence vertically, effective USD per million tokens horizontally on a logarithmic axis. Higher and left is better."><rect x="${L}" y="${T}" width="${iw}" height="${ih}" class="chart-glow"/>`;
  for(let i=xmin;i<=xmax;i++){let xx=x(10**i);svg+=`<line class="grid-line" x1="${xx}" y1="${T}" x2="${xx}" y2="${H-B}"/><text x="${xx}" y="${H-B+18}" text-anchor="middle">$${(10**i).toLocaleString('en-US',{maximumFractionDigits:6})}</text>`;}
  for(let i=ymin;i<=ymax;i+=ymax-ymin>40?10:5){let yy=y(i);svg+=`<line class="grid-line" x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}"/><text x="${L-10}" y="${yy+3}" text-anchor="end">${i}</text>`;}
  svg+=`<text class="axis-label" x="${L}" y="12">INTELLIGENCE ↑</text><text class="axis-label" x="${W/2}" y="${H-5}" text-anchor="middle">EFFECTIVE USD / 1M TOKENS →</text><text x="${W-R-2}" y="15" text-anchor="end" class="chart-count">${scored.length} scored · ${selection.rows.length-scored.length} unscored</text>`;
  const frontier=selection.frontier.filter(p=>scored.some(q=>q.id===p.id)).sort((a,b)=>costOf(a,state)-costOf(b,state));
  const linePoints=[];let last='';for(const p of frontier){const xy=`${x(costOf(p,state))},${y(scoreOf(p,state))}`;if(last!==xy)linePoints.push(xy);last=xy;}
  if(linePoints.length>1)svg+=`<polyline class="frontier-line" points="${linePoints.join(' ')}"/>`;
  const groups=new Map();for(const p of points){const key=costOf(p,state).toPrecision(7)+'|'+scoreOf(p,state);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
  const labelBoxes=[];let idx=0;
  for(const group of groups.values()){
    const p=group[0],xx=x(costOf(p,state)),yy=y(scoreOf(p,state)),api=p.billing==='metered',g=selection.grades.get(p.id)||'okay';
    const col=api?'var(--api)':gradeColor(g);
    const r=api?6:7;
    const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
    const label=`${p.display}, ${p.plan}, intelligence ${scoreText(p)} (${binfo.short}), ${precise(costOf(p,state))} per million tokens${group.length>1?`, ${group.length} overlapping options; open to choose`:''}`;
    const gid='split-'+idx++;
    if(state.chartColors==='company')svg+=`<defs><linearGradient id="${gid}" x1="0" x2="1" y1="0" y2="0"><stop offset="50%" stop-color="${esc(companyColor(p))}"/><stop offset="50%" stop-color="${planColor(p)}"/></linearGradient></defs>`;
    const fill=state.chartColors==='company'?`url(#${gid})`:col;
    const stroke=api?'var(--api-stroke)':state.chartColors==='company'?'var(--key-stroke)':col;
    svg+=`<circle class="point" cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" tabindex="0" role="button" aria-label="${esc(label)}" data-point="${esc(p.id)}" data-plan="${esc(planKey(p))}" data-company="${esc(p.company)}" data-overlap="${group.length}" data-members="${esc(JSON.stringify(group.map(q=>({plan:planKey(q),company:q.company}))))}"><title>${esc(label)}</title></circle>`;
    if(group.length>1)svg+=`<text x="${xx}" y="${yy+2.5}" class="overlap-count" text-anchor="middle">${group.length}</text>`;
    const show=state.labels==='all'||state.labels==='frontier'&&frontier.some(q=>group.some(g2=>g2.id===q.id));
    if(show){let text=p.display.replace('Contributor','Contrib.');if(group.length>1)text+=' +'+(group.length-1);const width=text.length*5.1+6,height=13;let box;
      for(let attempt=0;attempt<32;attempt++){const right=attempt%2===0,level=Math.floor(attempt/2),lx=Math.max(L,Math.min(W-R-width,xx+(right?9:-width-9))),ly=Math.max(T,Math.min(H-B-height,yy-18+(level%2?-1:1)*Math.ceil(level/2)*14));const candidate={x:lx,y:ly,w:width,h:height};if(!labelBoxes.some(b=>candidate.x<b.x+b.w&&candidate.x+width>b.x&&candidate.y<b.y+b.h&&candidate.y+height>b.y)){box=candidate;break;}}
      if(box){labelBoxes.push(box);svg+=`<line x1="${xx}" y1="${yy}" x2="${Math.max(box.x,Math.min(box.x+box.w,xx))}" y2="${box.y+6}" class="point-connector"/><text class="point-label" x="${box.x+3}" y="${box.y+10}">${esc(text)}</text>`;}
    }
  }
  svg+='</svg>';$('#scatter').innerHTML=svg+(state.labels==='all'?`<div class="label-note">${labelBoxes.length} labels shown · overlapping labels hidden; filter to reveal more.</div>`:'');
}
function renderBars(){
  const metric=p=>state.bars==='allowance'?allowanceOf(p,state):1e6/costOf(p,state);
  const sorted=[...selection.rows].sort((a,b)=>metric(b)-metric(a)||a.price_usd-b.price_usd||a.id.localeCompare(b.id));
  const total=sorted.length;
  const rows=sorted.slice(0,Math.max(5,barsLimit));
  const max=rows.length?metric(rows[0]):1;
  $('#bars').innerHTML=rows.length?rows.map(p=>`<button class="bar-row" data-detail="${esc(p.id)}" title="${esc(p.display+' · '+p.plan)}"><div class="bar-meta"><span class="bar-name">${esc(p.display)} <small>· ${esc(shortPlan(p))}</small></span><span class="bar-value">${tokens(metric(p))}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(.3,metric(p)/max*100)}%"></div></div></button>`).join(''):'<div class="chart-empty">No matching subscriptions.</div>';
  $('#bar-note').textContent=state.bars==='allowance'?`Tokens over 4 weeks · at ${state.usage}% usage`:`All token types per $1 · at ${state.usage}% usage`;
  $('#bars-subtitle').textContent = total?`Top ${rows.length} of ${total} matching options`:'No matching options';
  const more=$('#bars-more'), less=$('#bars-less'), collapse=$('#bars-collapse');
  const remaining=total-rows.length;
  more.hidden=!(remaining>0);
  more.textContent=remaining>0?(remaining>=5?`Show 5 more (${rows.length}/${total})`:`Show remaining ${remaining} (${rows.length}/${total})`):'';
  const expanded=rows.length>5;
  less.hidden=!expanded;
  less.textContent=expanded?'Show 5 fewer':'';
  collapse.hidden=!expanded;
}
function renderTable(){
  const rows=selection.rows,slice=rows.slice((page-1)*pageSize,page*pageSize);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  $('#ranking-subtitle').textContent=`${binfo.label} · ${state.usage}% usage · ${state.sort==='value'?'lowest effective cost first':state.sort==='monthly'?'lowest monthly fee first':state.sort==='intelligence'?'highest score first':'largest usable allowance first'}`;
  $('#ranking-body').innerHTML=slice.map((p,i)=>{
    const g=grade(p),flags=rowFlags(p);
    return `<tr class="${chosen.has(p.id)?'selected':''}"><td><input class="compare-checkbox" type="checkbox" data-compare="${esc(p.id)}" ${chosen.has(p.id)?'checked':''} aria-label="Compare ${esc(p.display+' on '+p.plan)}"></td><td>${String((page-1)*pageSize+i+1).padStart(2,'0')}</td><td><div class="model-cell"><span class="provider-mark" title="${esc(p.company)}">${p.logo?`<img src="/assets/${esc(p.logo)}" alt="${esc(p.company)}" width="22" height="22" loading="lazy">`:esc(aliases[p.company]||p.company.slice(0,2))}</span><button class="model-link" data-detail="${esc(p.id)}"><span class="model-name value-${g}">${esc(p.display)}</span><span class="model-sub">${esc(shortPlan(p))}${flags.map(f=>`<span class="row-flag">${esc(f)}</span>`).join('')}</span></button></div></td><td><span class="score-pill ${scoreOf(p,state)==null?'unscored':''}" title="${esc(scoreOf(p,state)==null?(noteOf(p,state)||'No verified score; open model details for explanation'):variantOf(p,state)+(estimated(p)?' · AA estimated score':''))}">${matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':''}${scoreText(p)}${estimated(p)?'<sup>*</sup>':''}</span><small class="score-version">${scoreOf(p,state)==null?'No match':esc(binfo.short)}</small></td><td><span class="money">${money(p.price_usd)}<small> / mo</small></span></td><td><span class="money effective-money">${precise(costOf(p,state))}</span><div class="value-caption value-${g}">${gradeNames[g]}</div></td><td class="allowance-col"><span class="allowance-text">${tokens(allowanceOf(p,state))}</span></td><td><button class="row-arrow" data-detail="${esc(p.id)}" aria-label="Details for ${esc(p.display+' on '+p.plan)}">${icon('chevron')}</button></td></tr>`;
  }).join('');
  const empty=rows.length===0;
  $('#empty-state').hidden=!empty;$('.table-scroll').hidden=empty;
  if(empty){
    $('#empty-text').textContent = state.intro
      ? 'No verified introductory offers in this snapshot. Clear “Introductory offers only” to see current offers.'
      : 'Try a wider budget or intelligence range, or include unscored models.';
  }
  $('#page-label').textContent=rows.length?`${(page-1)*pageSize+1}–${Math.min(page*pageSize,rows.length)} of ${rows.length} options`:'0 matching options';
  $('#page-number').textContent=`${page} / ${Math.max(1,Math.ceil(rows.length/pageSize))}`;
  $('#prev').disabled=page===1;$('#next').disabled=page*pageSize>=rows.length;$('#export').disabled=!rows.length;
}
function renderCompareTray(){const ps=all.filter(p=>chosen.has(p.id));$('#compare-tray').hidden=!ps.length;$('#compare-count').textContent=ps.length;$('#open-compare').disabled=ps.length<2;$('#compare-chips').innerHTML=ps.map(p=>`<span class="compare-chip">${esc(p.display)} · ${esc(shortPlan(p))}<button data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.display+' on '+p.plan)}">×</button></span>`).join('');}
function toggleCompare(id){if(chosen.has(id))chosen.delete(id);else if(chosen.size<3)chosen.add(id);else toast('Compare up to 3 options. Remove one to add another.');renderTable();renderCompareTray();}
function detailNotes(p){
  const notes=[];
  if(p.model.includes('contributor'))notes.push('Contributor pricing requires data sharing and is restricted to supported regions. Check Meta eligibility before relying on this price.');
  if(p.vendor==='GLM')notes.push(meta.pricingAudit.glm);
  if(p.futureByName||p.future)notes.push(isFutureActive(p)?'This row estimates the permanent Claude Max allowance from September 14, 2026 onward. It is not the temporary promotional allowance.':'This row was scheduled for September 14, 2026 and is now treated as active in current views.');
  if(p.existing)notes.push('This price is for existing customers. New customers may not be eligible.');
  if(p.historical)notes.push('Historical Opus 4.8 measurement retained by the source. The source says Claude Pro now serves Opus 5 and has not been remeasured.');
  if(p.vendor==='OpenAI')notes.push(p.model==='gpt-5.6-sol'?'The source uses a measured Plus baseline and plan multipliers. Individual workloads may exhaust the allowance differently.':'This allowance is extrapolated from the Sol baseline using relative model credit costs and the source’s token mix; it is not an independent full-allowance measurement of this model.');
  if(p.vendor==='Anthropic'&&p.model.includes('sonnet'))notes.push('Sonnet allowance is derived from an Opus baseline using the source’s pricing ratio; it is not an independent Sonnet measurement.');
  if((p.futureByName||p.future)&&p.vendor==='Anthropic')notes.push('The baseline combines usage samples and scaling assumptions. The source does not claim a directly measured, pure-model hard limit.');
  if(p.vendor==='Cursor')notes.push('Cursor allowances combine usage measurements and model-cost extrapolations. Standard and Fast are separate modes; the source notes possible promotional-period effects. Composer Fast is the default product mode in this snapshot.');
  if(p.vendor==='Kimi')notes.push('Extrapolated from a sample mainly using K3 with 256K context, at approximately 84% weekly usage. This is not a pure K3 1M-context measurement. Other tiers scale from the ¥199 plan.');
  if(p.vendor==='GLM')notes.push(`Scenario: ${p.scenario||'midpoint'}. Recomputed from official weekly credits and cache/input/output coefficients at 97.5% caching (source blended mix 97.5% cached / 2.15% fresh / 0.35% output), multiplied by four. Midpoint is the default to avoid optimistic off-peak selection. New- and existing-customer prices differ.`);
  if(p.vendor==='OpenCode')notes.push('Calculated from the smaller of the shared monthly dollar pool and the per-model limit, divided by the blended token rate. Model allowances share a pool and cannot be added. DeepSeek rows use off-peak pricing; peak-period allowance is lower.');
  if(p.vendor==='MiniMax')notes.push('The source uses published token-plan allowances. Chinese and Global plans have different fees and allowances. M2.7 entries inherit the M3 allowance assumption.');
  if(p.vendor==='xAI')notes.push('SuperGrok is calibrated from observed usage; other plan tiers use measured or inferred pool sizes. Promotional double-allowance weeks are excluded from the baseline.');
  if(p.vendor==='Alibaba')notes.push('The China entry is inferred from a published usage report whose plan tier was unspecified. The Global entry assumes the same token allowance and carries low confidence.');
  if(p.scenario&&p.scenario!=='midpoint')notes.push(p.scenario==='offpeak'?'Off-peak assumption yields a larger allowance and lower effective cost than peak use.':'Peak assumption yields a smaller allowance and higher effective cost than off-peak use.');
  if(p.billing==='metered')notes.push('Pay-as-you-go reference. The rate blends published cached-input, fresh-input, and output prices using the source’s heavily cached workload. Monthly subscription filters do not apply to API references.');
  return notes;
}
function showPoint(id){
  const p=all.find(p=>p.id===id);if(!p)return;
  const origin=$$('#scatter .point').find(el=>el.dataset.point===id)?.getBoundingClientRect();
  const nearby=new Set([id]);
  for(const el of $$('#scatter .point')){
    const r=el.getBoundingClientRect();
    if(origin&&Math.hypot(r.x-origin.x,r.y-origin.y)<14)nearby.add(el.dataset.point);
  }
  const plotted=[...selection.rows,...(state.api?getApiRows():[])];
  const groups=plotted.filter(q=>[...nearby].some(id=>{const r=all.find(x=>x.id===id);return costOf(q,state).toPrecision(7)===costOf(r,state).toPrecision(7)&&scoreOf(q,state)===scoreOf(r,state);}));
  if(groups.length<2){showDetail(id);return;}
  modal('Chart options',`<h2>${groups.length} overlapping options</h2><p>These points share or nearly share a chart position. Choose an entry for its score, conditions and sources.</p><div class="overlap-list">${groups.map(q=>`<button class="button" data-detail="${esc(q.id)}"><i style="background:${planColor(q)}"></i><span>${esc(q.display)}<small>${esc(q.plan)} · ${precise(costOf(q,state))} / 1M</small></span></button>`).join('')}</div>`);
}
function showDetail(id){
  const p=all.find(p=>p.id===id);if(!p)return;
  const sc=scoreOf(p,state),variant=variantOf(p,state);
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const same=[...selection.rows,...(state.api?getApiRows():[])].filter(q=>q.id!==p.id&&costOf(q,state).toPrecision(7)===costOf(p,state).toPrecision(7)&&scoreOf(q,state)===sc);
  const conds=conditionsFor(p);
  modal(p.vendor.toUpperCase(),`<h2>${esc(p.display)}</h2><p>${esc(p.plan)}${p.scenario?` · ${esc(p.scenario)} scenario`:''}</p><div class="detail-badges"><span class="badge">${esc(p.confidence)} allowance confidence</span>${conds.map(c=>`<span class="badge${c.id==='existing'||c.id==='data-sharing'?' warning':''}">${esc(c.label)}</span>`).join('')}${estimated(p)?'<span class="badge warning">AA estimated score *</span>':''}${selection.frontier.some(q=>q.id===p.id)?'<span class="badge">On this selection’s frontier</span>':''}</div><div class="detail-grid"><div class="detail-stat"><span>MONTHLY FEE</span><strong>${money(p.price_usd)}</strong><small>${p.billing==='metered'?'Metered API reference':'USD per month'}</small></div><div class="detail-stat"><span>EFFECTIVE COST</span><strong>${precise(costOf(p,state))}</strong><small>USD / 1M tokens · ${p.billing==='metered'?'metered':state.usage+'% usage'}</small></div><div class="detail-stat"><span>INTELLIGENCE</span><strong>${scoreText(p)}${estimated(p)?'*':''}</strong><small>${esc(binfo.short)}${matchOf(p,state)==='alias'&&sc!=null?' · inferred alias':''}</small></div></div>${p.billing==='subscription'?`<div class="formula">${money(p.price_usd)} ÷ ${tokens(allowanceOf(p,state))} tokens × 1M = ${precise(costOf(p,state))}</div><p>Full estimated allowance: <strong>${tokens(p.allowance)} tokens / four weeks</strong>. At ${state.usage}% use: <strong>${tokens(allowanceOf(p,state))} tokens</strong>. Input, output and cached tokens all count.</p>`:''}<h3>Benchmark match</h3><p>${sc==null?esc(noteOf(p,state)||'No verified score in this benchmark snapshot.'):`${esc(variant)}${estimated(p)?' — marked as estimated by Artificial Analysis.':''}.`} ${normalizeBenchmark(state.benchmark)==='aa-intelligence-4.2'||normalizeBenchmark(state.benchmark)==='aa-intelligence-4.3'?esc(noteOf(p,state)):''} Scores describe the tested model configuration; actual effort settings, harnesses and subscription behavior can differ. Different index versions must not be compared directly.</p><h3>What to know about this estimate</h3><div class="detail-note">${detailNotes(p).map(n=>`<p>${esc(n)}</p>`).join('')||'<p>See the adopted dataset for the source’s allowance assumptions.</p>'}</div>${same.length?`<h3>Also at this chart position</h3><p>${same.map(q=>`<button class="text-button" data-detail="${esc(q.id)}">${esc(q.plan)} · ${esc(q.display)} ${icon('arrow','mini')}</button>`).join('<br>')}</p>`:''}<div class="detail-actions">${p.billing==='subscription'?`<button class="button primary" data-toggle-detail="${esc(p.id)}">${chosen.has(p.id)?'Remove from comparison':'Add to comparison'}</button>`:''}<a class="button" href="${SOURCE_REPO}/blob/${esc(meta.commit)}/data/adopted.csv" target="_blank" rel="noopener noreferrer">View source evidence ${icon('arrow')}</a><a href="${esc(sourceOf(p,state,meta))}" target="_blank" rel="noopener noreferrer">Benchmark source ${icon('arrow','mini')}</a></div>`);
}
function showCompare(){
  const ps=all.filter(p=>chosen.has(p.id));if(ps.length<2)return;
  const minCost=Math.min(...ps.map(p=>costOf(p,state))),minFee=Math.min(...ps.map(p=>p.price_usd)),maxScore=Math.max(...ps.map(p=>scoreOf(p,state)??-1)),maxAllowance=Math.max(...ps.map(p=>allowanceOf(p,state)));
  const binfo=benchmarkInfo(meta,normalizeBenchmark(state.benchmark));
  const row=(title,fn,best)=>`<tr><td>${title}</td>${ps.map(p=>`<td class="${best?.(p)?'best-cell':''}">${fn(p)}</td>`).join('')}</tr>`;
  modal('Comparison',`<h2>A clearer comparison<span>.</span></h2><p>Same selected benchmark and usage assumption; tested reasoning settings can differ. The strongest number in each row is highlighted. ≈ denotes an inferred alias; * denotes an AA estimate.</p><div class="compare-scroll"><table class="compare-table"><caption>${esc(binfo.label)} · ${state.usage}% utilization · USD</caption><thead><tr><th>YOUR OPTIONS</th>${ps.map(p=>`<th>${esc(p.display)}<small>${esc(p.plan)}${p.scenario?` · ${esc(p.scenario)}`:''}</small></th>`).join('')}</tr></thead><tbody>${row('Monthly fee',p=>money(p.price_usd),p=>p.price_usd===minFee)}${row('Effective $ / 1M',p=>precise(costOf(p,state)),p=>Math.abs(costOf(p,state)-minCost)<1e-10)}${row('Intelligence',p=>(matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':'')+scoreText(p)+(estimated(p)?'*':'')+' · '+binfo.short,p=>scoreOf(p,state)!=null&&scoreOf(p,state)===maxScore)}${row('Usable tokens / 4 wk',p=>tokens(allowanceOf(p,state)),p=>allowanceOf(p,state)===maxAllowance)}${row('Tokens per $1',p=>tokens(1e6/costOf(p,state)))}${row('Allowance confidence',p=>esc(p.confidence))}${row('Tested variant',p=>`<p>${esc(variantOf(p,state)||'No matching score')}</p>`)}${row('Offer conditions',p=>{const c=conditionsFor(p);return c.length?esc(c.map(x=>x.label).join('; ')):'Current offer';})}${row('GLM scenario',p=>esc(p.scenario||'—'))}</tbody></table></div><div class="detail-note"><p>Allowances for multiple models in the same subscription are alternative uses of a shared pool. Do not add them together. A higher benchmark score is not a proportional measure of useful work.</p></div>`);
}
function showMethod(){
  const b43=meta.benchmarks?.['aa-intelligence-4.3'], b42=meta.benchmarks?.['aa-intelligence-4.2'];
  modal('Methodology',`<h2>Know what you’re comparing.</h2><p>Token Signal combines the latest fetched Real API Pricing dataset with reviewed model and variant matches from Artificial Analysis. It compares subscription economics, not guaranteed task outcomes.</p><div class="formula">Effective $ / 1M = monthly fee ÷ (allowance × usage %) × 1,000,000</div><div class="method-grid"><div class="method-box"><h3>Value colors</h3><p>Great, okay and poor refer to the lower, middle and upper thirds of <strong>distinct effective token prices in the current filtered selection</strong>. Equal prices get equal colors. Colors are relative, not endorsements or quality-adjusted scores. A one-price selection is labeled great.</p></div><div class="method-box"><h3>Intelligence is a separate axis</h3><p>Default: AA Intelligence Index v${b43?.version||'4.3'}${b43?.date?`, fetched ${b43.date}`:''}. Preserved: v${b42?.version||'4.2'} (${meta.aaCatalogueV42Count||meta.aaCatalogueCount} variants). * denotes an AA estimated score; ≈ marks an inferred alias such as Contributor or speed-tier modes. A model’s detail panel identifies the actual tested reasoning effort, version and source. Different index versions must not be compared directly.</p></div><div class="method-box"><h3>Every token category counts</h3><p>A month is four weeks. The source’s blended workload is 97.5% cached input, 2.15% fresh input and 0.35% output. Repeated context reuse can create large totals. These are not prices for one million newly generated output tokens.</p></div><div class="method-box"><h3>Usage changes the economics</h3><p>The slider scales the estimated allowance you consume, not the fee you pay. At 10% utilization, effective cost is 10× the full-use figure. It applies the same percentage to each subscription; a fixed-workload comparison could rank plans differently.</p></div><div class="method-box"><h3>The subscription frontier</h3><p>An option is on the frontier if no other matching subscription has both an equal-or-higher benchmark score and an equal-or-lower token cost, with at least one strict improvement. Unscored options have no frontier status. This does not optimize monthly fee or speed.</p></div><div class="method-box"><h3>Allowance confidence &amp; eligibility</h3><p>High / medium / low are the source author’s confidence labels, not statistical intervals. Some allowances are measurements; others are extrapolations. Existing-customer, historical and scheduled Sep 14+ offers are flagged and can be excluded. GLM peak / midpoint / off-peak are alternative assumptions; midpoint is the default. Shared model pools cannot be added together.</p></div><div class="method-box"><h3>API references</h3><p>Optional points show metered API baselines. They follow the intelligence range but not subscription fee, provider, usage or confidence filters. They do not enter the subscription ranking or its frontier. Select points for details; overlapping points list every entry.</p></div><div class="method-box"><h3>Currency &amp; precision</h3><p>All comparisons use USD. The source converts CNY at 6.7787 per USD, dated Sep 4, 2026. Subscription effective costs are recalculated from supplied fees and allowances to support utilization. Source rounding can produce tiny differences from printed charts.</p></div></div><h3>Data provenance</h3><p>Pricing snapshot: <strong>${esc(meta.pricingDate)}</strong> · ${all.filter(p=>p.billing==='subscription').length} subscription combinations and ${all.filter(p=>p.billing==='metered').length} API references.<br>GitHub commit: <a href="${SOURCE_REPO}/commit/${esc(meta.commit)}" target="_blank" rel="noopener noreferrer">${esc(meta.commit.slice(0,7))}</a>.<br>AA v4.3: ${esc(b43?.date||'')} · ${meta.aaCatalogueV43Count||''} variants · ${Object.keys(meta.modelScoresV43||{}).length} families matched.<br>AA v4.2: ${esc(b42?.date||meta.aaDate||'')} · ${meta.aaCatalogueV42Count||meta.aaCatalogueCount} variants · ${Object.keys(meta.modelScores||{}).length} families matched.<br>Repository AA Intelligence: ${esc(data.boards.aa_intelligence_index.snapshot)} · v4.1.1. Coding Agent: ${esc(data.boards.aa_coding_agent_index.snapshot)} · v1.4.</p><p>“Refresh pricing” fetches the latest GitHub commit and its complete points dataset with board metadata, validates it, and only then replaces the working snapshot. It does not refresh AA scores; their dates stay visible. If fetching fails, the last loaded snapshot stays available. No missing scores are fabricated.</p><h3>Sources &amp; attribution</h3><p><a href="${SOURCE_REPO}" target="_blank" rel="noopener noreferrer">FeiZhuLulu / Real API Pricing</a> — pricing, allowance estimates, archived benchmark mappings.<br><a href="${meta.aaUrl}" target="_blank" rel="noopener noreferrer">Artificial Analysis</a> — Intelligence Index scores, displayed at the leaderboard’s rounded precision.<br><a href="${SOURCE_REPO}/blob/${esc(meta.commit)}/SOURCES.md" target="_blank" rel="noopener noreferrer">Upstream attribution and source licenses</a> — includes Awesome Coding Plan (CC BY 4.0) and Caijing reporting. This explorer translates labels, recalculates utilization costs and joins current benchmark matches.</p><p>Independent project; not affiliated with Artificial Analysis or subscription providers. Rankings cover the adopted sample, not every available product. Scores alone do not establish best value for a specific task.</p>`);
}
async function refreshPricing(){
  const b=$('#refresh');b.disabled=true;const original=b.innerHTML;b.innerHTML=icon('refresh')+'<span>Refreshing…</span>';
  const prev={data,meta,all,state:{...state},chosen:new Set(chosen),page,barsLimit};
  try{
    const r=await fetch('https://api.github.com/repos/FeiZhuLulu/real-api-pricing/commits/main',{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!r.ok)throw new Error('GitHub unavailable');
    const c=await r.json();if(!/^[a-f0-9]{40}$/.test(c.sha))throw new Error('Invalid source revision');
    const res=await fetch(`https://raw.githubusercontent.com/FeiZhuLulu/real-api-pricing/${c.sha}/derived/points.json`,{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!res.ok)throw new Error('Dataset unavailable');
    const next=validatePayload(await res.json());
    validateMeta({...meta,commit:c.sha,pricingDate:next.generatedAt});
    const nextMeta={...meta,commit:c.sha,pricingDate:next.generatedAt,retrievedAt:new Date().toISOString(),githubBoards:next.boards,pricingPoints:next.points.length,pricingAudit:{...meta.pricingAudit,historyStatus:`Pricing snapshot ${next.generatedAt}. Refreshed from ${c.sha.slice(0,7)}; eligibility warnings follow current offer metadata.`}};
    const nextAll=normalize(next,nextMeta);
    // Only replace after successful normalize + render prep.
    data=next;meta=nextMeta;all=nextAll;
    chosen=new Set([...chosen].filter(id=>all.some(p=>p.id===id)));
    populateProviders();
    if(state.provider!=='all'&&!all.some(p=>p.vendor===state.provider))state.provider='all';
    barsLimit=5;apply();
    toast(`Pricing checked: ${all.length} entries · ${meta.pricingDate}. AA scores remain v4.3 ${meta.aaDateV43||''} / v4.2 ${meta.aaDateV42||meta.aaDate||''}.`);
  }catch(e){({data,meta,all,state,chosen,page,barsLimit}=prev);populateProviders();syncForm();updateURL();render();toast('Could not refresh GitHub pricing. Your loaded snapshot is still available.');}
  finally{b.disabled=false;b.innerHTML=original;}
}
function populateProviders(){
  const vendors=[...new Set(all.filter(p=>p.billing==='subscription').map(p=>p.vendor))].sort();
  $('#provider').innerHTML='<option value="all">All providers</option>'+vendors.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
}
async function share(){const url=location.href;try{await navigator.clipboard.writeText(url);toast('View link copied. Filters and usage are included. Appearance stays on your device.');}catch{modal('Share your view',`<h2>Share your view.</h2><p>This link includes your current filters, sorting, chart options and usage setting. Appearance stays on your device.</p><input class="share-input" id="share-url" readonly aria-label="Shareable view URL" value="${esc(url)}">`);$('#share-url').select();}}
function exportCSV(){const blob=new Blob(['\ufeff'+csvFor(selection.rows,state,meta)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`token-signal-${meta.pricingDate}-${normalizeBenchmark(state.benchmark)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(`${selection.rows.length} matching options exported.`);}
function preset(name){
  let patch={...defaults,benchmark:state.benchmark,usage:state.usage,api:state.api,bars:state.bars,chartColors:state.chartColors,labels:state.labels};
  if(name==='budget20'){patch.priceMin='';patch.priceMax='20';}
  if(name==='premium'){patch.priceMin='100';patch.priceMax='';}
  if(name==='intro'){patch.special=true;patch.intro=true;patch.scenario='all';}
  if(name==='intelligence')patch.scoreMin=String(benchmarkInfo(meta,state.benchmark).threshold);
  if(name==='frontier')patch.frontier=true;
  barsLimit=5;apply(patch);
}
function showTooltip(el,event){
  const p=all.find(p=>p.id===el.dataset.point);if(!p)return;
  const key=costOf(p,state).toPrecision(7)+'|'+scoreOf(p,state);
  const group=all.filter(q=>selection.rows.some(r=>r.id===q.id)&&costOf(q,state).toPrecision(7)+'|'+scoreOf(q,state)===key).slice(0,5);
  const tt=$('#tooltip');
  tt.innerHTML=`<strong>${esc(p.display)}</strong><p>${esc(p.plan)}${p.scenario?` · ${esc(p.scenario)}`:''}</p><p>Intelligence ${(matchOf(p,state)==='alias'&&scoreOf(p,state)!=null?'≈':'')}${scoreText(p)}${estimated(p)?'*':''} (${esc(benchmarkInfo(meta,normalizeBenchmark(state.benchmark)).short)}) · ${precise(costOf(p,state))} / 1M</p><p>${p.billing==='metered'?'Metered API reference':money(p.price_usd)+' / month · '+gradeNames[grade(p)]}</p>${group.length>1?`<p>${group.length} overlap here: ${esc(group.map(g=>g.display+' · '+shortPlan(g)).join('; '))}${selection.rows.filter(q=>costOf(q,state).toPrecision(7)+'|'+scoreOf(q,state)===key).length>5?'…':''}</p>`:''}<small>${Number(el.dataset.overlap)>1?el.dataset.overlap+' options overlap here. ':''}Select or press Enter for details.</small>`;
  tt.hidden=false;
  const r=el.getBoundingClientRect(),xx=event?.clientX??r.x,yy=event?.clientY??r.y;
  requestAnimationFrame(()=>{
    tt.style.left=Math.max(10,Math.min(innerWidth-tt.offsetWidth-12,xx+14))+'px';
    tt.style.top=Math.max(10,Math.min(innerHeight-tt.offsetHeight-12,yy+14))+'px';
  });
}
function bind(){
  $('#filter-form').addEventListener('submit',e=>e.preventDefault());
  $('#filter-form').addEventListener('input',e=>{const el=e.target;if(!(el.name in defaults))return;const value=el.type==='checkbox'?el.checked:el.name==='usage'?Number(el.value):el.value;state={...state,[el.name]:value};page=1;barsLimit=5;updateURL();render();});
  $('#chart-colors').addEventListener('change',e=>apply({chartColors:e.target.value},false));
  $('#chart-labels').addEventListener('change',e=>apply({labels:e.target.value},false));
  $('#sort').addEventListener('change',e=>apply({sort:e.target.value}));
  $('#show-api').addEventListener('change',e=>apply({api:e.target.checked}));
  $('#reset').onclick=$('#empty-reset').onclick=()=>{barsLimit=5;apply({...defaults,benchmark:state.benchmark});};
  $('#mobile-filter').setAttribute('aria-expanded',innerWidth>1100);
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
  $('#prev').onclick=()=>{page--;renderTable();if(innerWidth<=700)$('.ranking-panel').scrollIntoView({behavior:'smooth'});};
  $('#next').onclick=()=>{page++;renderTable();if(innerWidth<=700)$('.ranking-panel').scrollIntoView({behavior:'smooth'});};
  $('#close-modal').onclick=closeModal;
  $('#modal').addEventListener('click',e=>{if(e.target===$('#modal')){const r=$('#modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
  $('#modal').addEventListener('cancel',e=>{e.preventDefault();closeModal();});
  $('#clear-compare').onclick=()=>{chosen.clear();renderTable();renderCompareTray();};$('#open-compare').onclick=showCompare;
  document.addEventListener('click',e=>{
    const b=e.target.closest('button,a,circle');if(!b)return;
    if(b.hasAttribute('data-open-method'))showMethod();
    if(b.hasAttribute('data-open-pricing'))showPricing();
    if(b.hasAttribute('data-open-coverage'))showCoverage();
    if(b.dataset.preset)preset(b.dataset.preset);
    if(b.dataset.budget)apply({priceMin:'',priceMax:b.dataset.budget});
    if(b.dataset.bars)apply({bars:b.dataset.bars},false);
    if(b.dataset.detail)showDetail(b.dataset.detail);
    if(b.dataset.point){$('#tooltip').hidden=true;showPoint(b.dataset.point);}
    if(b.dataset.remove)toggleCompare(b.dataset.remove);
    if(b.dataset.toggleDetail){toggleCompare(b.dataset.toggleDetail);b.textContent=chosen.has(b.dataset.toggleDetail)?'Remove from comparison':'Add to comparison';}
  });
  document.addEventListener('change',e=>{if(e.target.dataset.compare)toggleCompare(e.target.dataset.compare);});
  const scatter=$('#scatter');
  scatter.addEventListener('pointermove',e=>{const p=e.target.closest('[data-point]');if(p)showTooltip(p,e);else $('#tooltip').hidden=true;});
  scatter.addEventListener('pointerleave',()=>$('#tooltip').hidden=true);
  scatter.addEventListener('focusin',e=>{if(e.target.dataset?.point)showTooltip(e.target);});
  scatter.addEventListener('focusout',()=>$('#tooltip').hidden=true);
  scatter.addEventListener('keydown',e=>{if(e.target.dataset?.point&&(e.key==='Enter'||e.key===' ')){e.preventDefault();$('#tooltip').hidden=true;showPoint(e.target.dataset.point);}});
  // Shared group membership keeps covered points discoverable by mouse, keyboard and touch.
  const highlight=item=>{
    const pk=item?.dataset.keyPlan,co=item?.dataset.keyCompany;
    $$('#scatter .point').forEach(c=>{const matches=!item||JSON.parse(c.dataset.members).some(m=>(!pk||m.plan===pk)&&(!co||m.company===co));c.classList.toggle('point-dimmed',!matches);c.classList.toggle('point-highlighted',!!item&&matches);});
  };
  const keys=$('#color-key-items');
  const restore=()=>highlight(highlightedKey?keys.querySelector(`[${highlightedKey.attr}="${CSS.escape(highlightedKey.value)}"]`):null);
  for(const event of ['pointerover','focusin'])keys.addEventListener(event,e=>{const item=e.target.closest('.key-item');if(item)highlight(item);});
  keys.addEventListener('pointerleave',restore);keys.addEventListener('focusout',restore);
  keys.addEventListener('click',e=>{const item=e.target.closest('.key-item');if(!item)return;
    const attr=item.hasAttribute('data-key-plan')?'data-key-plan':'data-key-company',value=item.getAttribute(attr);
    highlightedKey=highlightedKey?.attr===attr&&highlightedKey?.value===value?null:{attr,value};
    $$('.key-item').forEach(b=>b.setAttribute('aria-pressed',!!highlightedKey&&b.getAttribute(attr)===value));restore();
  });
  let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(renderScatter,150);});
  window.addEventListener('popstate',()=>{state=stateFromURL(location.search);syncForm();page=1;barsLimit=5;render();});
}
async function init(){
  initTheme();
  try{
    const responses=await Promise.all([fetch('/data/points.json'),fetch('/data/meta.json')]);
    if(responses.some(r=>!r.ok))throw new Error('Source files unavailable');
    [data,meta]=await Promise.all(responses.map(r=>r.json()));
    validateMeta(meta);validatePayload(data);
    all=normalize(data,meta);
    populateProviders();
    if(state.provider!=='all'&&!all.some(p=>p.vendor===state.provider))state.provider='all';
    syncForm();bind();bindSummary();render();
  }catch(e){
    $('#ranking-body').innerHTML='';$('#page-label').textContent='Data could not be loaded';
    $('#scatter').innerHTML='<div class="loading-error">The pricing snapshot could not be loaded. Please reload the page.</div>';
    $('#eligibility-summary').textContent='Snapshot unavailable';$('#result-count').textContent='0';console.error(e);
  }
}
init();
function bindSummary(){
  $('#mobile-summary-toggle').onclick=()=>{const d=$('#mobile-summary-details');d.hidden=!d.hidden;$('#mobile-summary-toggle').setAttribute('aria-expanded',!d.hidden);};
  $('#summary-filter').onclick=()=>{const f=$('#filters');f.classList.add('open');f.classList.remove('collapsed');$('#mobile-filter').setAttribute('aria-expanded','true');f.scrollIntoView({behavior:'smooth',block:'start'});$('#search').focus({preventScroll:true});};
  document.addEventListener('scroll',()=>{$('#tooltip').hidden=true;}, {passive:true});
  document.addEventListener('error',e=>{if(e.target.matches?.('.provider-mark img')){const fallback=document.createElement('span');fallback.textContent=e.target.alt.slice(0,2);e.target.replaceWith(fallback);}},true);
}
function showCoverage(){
  const models=[...new Map(all.map(p=>[p.model,p])).values()];
  const b=normalizeBenchmark(state.benchmark);
  const matched=models.filter(p=>scoreOf(p,{benchmark:b})!=null).length;
  const binfo=benchmarkInfo(meta,b);
  modal('Score coverage',`<h2>${matched} / ${models.length} model families matched</h2><p>${esc(binfo.label)}${binfo.date?` · ${esc(binfo.date)}`:''} · ${b==='aa-intelligence-4.3'?(meta.aaCatalogueV43Count||''):b==='aa-intelligence-4.2'?(meta.aaCatalogueV42Count||meta.aaCatalogueCount):''} public variants. ≈ means the endpoint alias is inferred. * means AA estimates the score. Different index versions must not be compared directly.</p><div class="coverage-list">${models.map(p=>{const sc=scoreOf(p,{benchmark:b});return `<div><button class="text-button" data-detail="${esc(p.id)}">${esc(p.display)}</button><strong>${sc==null?'—':(matchOf(p,{benchmark:b})==='alias'?'≈':'')+sc+(estimatedOf(p,{benchmark:b})?'*':'')}</strong><small>${esc(sc==null?noteOf(p,{benchmark:b}):variantOf(p,{benchmark:b}))}</small></div>`;}).join('')}</div><p><a href="/data/aa-catalogue.json" download>Download v4.3 catalogue</a> · <a href="/data/aa-catalogue-v4.2.json" download>Download v4.2 catalogue</a></p>`);
}
function showPricing(){
  modal('Prices & eligibility',`<h2>Check the offer, not just the price.</h2><p>Reviewed ${esc(meta.pricingAudit.checkedAt)}. ${esc(meta.pricingAudit.historyStatus||'Legacy, historical and future-dated offers are excluded by default; enable them only when applicable.')}</p><h3>GLM: existing vs. new customers</h3><p>${esc(meta.pricingAudit.glm)}</p><p><a href="${meta.pricingAudit.source}" target="_blank" rel="noopener noreferrer">Official legacy plan notice</a> · <a href="${meta.pricingAudit.globalSource}" target="_blank" rel="noopener noreferrer">Current global plans</a></p><h3>GLM scenarios</h3><p>Peak, midpoint and off-peak are alternative allowance assumptions for the same plan at 97.5% caching. Midpoint is the default. “Best option per model” with “All scenarios” can favor off-peak assumptions.</p><h3>Other conditions</h3><p>OpenCode Go is listed at $10/month. Muse Contributor requires data sharing and supported-region eligibility. Scheduled Sep 14+ rows were future allowance estimates and become active after that date. No verified standalone introductory discounts were found in this snapshot; the Introductory preset is available and will state when nothing matches. Taxes, region and billing term can change checkout prices.</p><p>Prices retain the repository’s original currency conversion and regional plan identity. No unverified price-increase date is invented. Refresh pricing checks GitHub, not provider checkout pages.</p>`);
}
