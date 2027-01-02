import {workspaceScope} from './workspace-scope.js';
import {dailyFilters} from './market-monitor.js';
import {models,qualifies,modelCounts,sessions} from './market-models.js';

const finite=Number.isFinite;
const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const count=x=>x.toLocaleString('en-US');
const fmt=(n,suffix='')=>finite(n)?n.toFixed(2)+suffix:'—';
const signed=(n,suffix)=>finite(n)?(n>0?'+':'')+fmt(n,suffix):'—';
const tone=n=>n>0?'mi-up':n<0?'mi-down':'';
const factors={
 yield:['Earnings yield (%)','Yield',r=>r.finance?.yield],
 pe:['Trailing P/E (×)','P/E',r=>r.pe,0],
 momentum:['Momentum rank','Momentum',(r,i)=>r.windows[i]?.momentum,0,100],
 profitRank:['Profitability rank','Profit rank',r=>r.profitRank,0,100],
 volume:['Avg shares / day · 3 mo','Avg volume',r=>r.activity?.volume,0],
 risk:['Risk rank','Risk',(r,i)=>r.windows[i]?.risk,0,100],
 expanded:['Average rank','Avg rank',(r,i)=>r.windows[i]?.expanded,0,100]
};
const daily={all:'Any change',gain:'Advancers',loss:'Decliners',high:'New highs',low:'New lows',up:'Turned up',down:'Turned down',leaders:'Top 10%',better:'Score up',worse:'Score down',entered:'Entered top 10%',exited:'Left top 10%'};
const rotations={all:'Any strength',positive:'Beating index',negative:'Trailing index',rising:'Strengthening',falling:'Weakening'};
const watches={all:'All stocks',watched:'Watched',alerts:'With alerts',unread:'Unread alerts',outside:'Not watched'};
const presets={
 value:['Value & quality',{yieldMin:'5',profitRankMin:'70'}],
 steady:['Lower-risk momentum',{momentumMin:'70',riskMax:'40'}],
 breakout:['Liquid breakouts',{daily:'high',volumeMin:'1000000'}],
 leaders:['Sector leaders',{rotation:'positive',momentumMin:'80'}],
 alerts:['Watchlist alerts',{watch:'alerts'}]
};
const needsPrior=new Set(['better','worse','entered','exited']);
const keys=Object.keys(factors);
export function screenDefaults(preset){
 const ranges=Object.fromEntries(keys.flatMap(k=>[[k+'Min',''],[k+'Max','']]));
 return {...ranges,model:Object.hasOwn(models,preset)?preset:'all',valuation:'yield',daily:'all',rotation:'all',sector:'all',watch:'all',
  ...(Object.hasOwn(presets,preset)?presets[preset][1]:{})};
}
const activeKeys=rules=>[rules.valuation,...keys.slice(2)];
export function screenError(rules){
 if(rules.model&&rules.model!=='all'&&!Object.hasOwn(models,rules.model))return 'Unknown model.';
 for(const k of activeKeys(rules)){
  const [label,,,min,max]=factors[k],lo=rules[k+'Min'],hi=rules[k+'Max'];
  for(const value of [lo,hi]){
   if(value==='')continue;
   if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)||!finite(+value))return 'Enter a number for '+label+'.';
   if(+value<min||+value>max)return label+(max===100?' must be between 0 and 100.':' cannot be negative.');
  }
  if(lo!==''&&hi!==''&&+lo>+hi)return label+' minimum exceeds its maximum.';
 }
 return '';
}

export function screenFromView(desk,filter,search){
 const rules=screenDefaults();
 if(desk==='changes')rules.daily=filter;
 if(desk==='sectors')rules.sector=filter;
 if(desk==='watchlist'&&!search.trim())rules.watch=filter==='all'?'watched':filter;
 return rules;
}

// No filtering step changes the published peer set. Blank bounds are inactive,
// and a missing observation never satisfies a numeric condition, even zero.
export function screenRows(rows,state,rules,i){
 if(screenError(rules))return [];
 const ranges=[];
 for(const k of activeKeys(rules)){
  const min=rules[k+'Min'],max=rules[k+'Max'];
  if(min!==''||max!=='')ranges.push([factors[k][2],min===''?-Infinity:+min,max===''?Infinity:+max]);
 }
 return rows.filter(r=>{
  if(rules.model&&rules.model!=='all'&&!qualifies(rules.model,r,i))return false;
  if(rules.sector!=='all'&&rules.sector!==(r.sector||'missing'))return false;
  if(rules.rotation!=='all'){
   const s=state.sectorMap.get(r.sector);
   if(!s||!({positive:s.spread>0,negative:s.spread<0,rising:s.delta>0,falling:s.delta<0})[rules.rotation])return false;
  }
  if(rules.daily!=='all'&&!dailyFilters[rules.daily](state.changes.get(r.ticker)))return false;
  const item=state.byTicker.get(r.ticker);
  if(rules.watch!=='all'&&!({watched:!!item,outside:!item,alerts:item?.alerts.length,unread:item?.unread})[rules.watch])return false;
  for(const [read,lo,hi] of ranges){
   const value=read(r,i);
   if(!finite(value)||value<lo||value>hi)return false;
  }
  return true;
 });
}

export function cleanScreen(rules,i){
 if(![0,1,2].includes(i)||!rules||!['yield','pe'].includes(rules.valuation)||
    !Object.hasOwn(daily,rules.daily)||!Object.hasOwn(rotations,rules.rotation)||!Object.hasOwn(watches,rules.watch)||
    !/^[A-Za-z ]{1,50}$/.test(rules.sector))return null;
 const clean=screenDefaults();
 for(const k of Object.keys(clean)){
  if(k==='model'&&rules.model===undefined)continue;
  if(typeof rules[k]!=='string'||rules[k].length>50)return null;
  clean[k]=rules[k];
 }
 return screenError(clean)?null:{rules:clean,i};
}

export function ruleSummary(rules){
 const items=[];
 if(Object.hasOwn(models,rules.model))items.push(models[rules.model].label);
 for(const k of activeKeys(rules)){
  const l=rules[k+'Min'],h=rules[k+'Max'];
  if(l!==''||h!=='')items.push(factors[k][0]+' '+(l===''?'≤ '+h:h===''?'≥ '+l:l+'–'+h));
 }
 if(rules.sector!=='all')items.push(rules.sector==='missing'?'Unclassified':rules.sector);
 for(const [k,labels] of [['daily',daily],['rotation',rotations],['watch',watches]])if(rules[k]!=='all')items.push(labels[rules[k]]);
 return items.join(' · ')||'All stocks';
}

export function screenStore(){
 function key(market){
  return 'longhand-office.smart-screen.v1.'+new URL('.',location.href).pathname+workspaceScope()+'.'+market;
 }
 return {
  save(market,rules,i){
   if(screenError(rules))return false;
   try{localStorage.setItem(key(market),JSON.stringify({rules,i}));return true;}catch{return false;}
  },
  load(market){
   try{
    const {rules,i}=JSON.parse(localStorage.getItem(key(market)));
    return cleanScreen(rules,i);
   }catch{return null;}
  },
  remove(market){
   try{localStorage.removeItem(key(market));return true;}catch{return false;}
  }
 };
}

function choice(rules,k,label,options,disabled=[]){
 const opts=Object.entries(options).map(([value,text])=>`<option value="${esc(value)}" ${rules[k]===value?'selected':''} ${disabled.includes(value)?'disabled':''}>${esc(text)}</option>`).join('');
 return `<label>${label}<select data-rule="${k}"${label?'':' aria-label="Valuation measure"'}>${opts}</select></label>`;
}
function bounds(k,rules){
 const label=factors[k][0];
 const heading=k===rules.valuation?choice(rules,'valuation','',{yield:factors.yield[0],pe:factors.pe[0]}):`<span>${label}</span>`;
 const input=side=>`<input type="text" maxlength="20" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${label} ${side.toLowerCase()}imum" placeholder="${side}" data-rule="${k+side}" value="${esc(rules[k+side])}">`;
 return `<div class="screen-range">${heading}<div>${input('Min')}<span aria-hidden="true">–</span>${input('Max')}</div></div>`;
}
export function screenPanel(c,state,rules,saved,name='',n=0,i=1){
 const matches=modelCounts(c,i);
 const sectors={all:'All sectors',...Object.fromEntries(state.sectors.map(s=>s.sector).sort().map(s=>[s,s])),missing:'Unclassified'};
 if(!Object.hasOwn(sectors,rules.sector))sectors[rules.sector]=rules.sector+' (unavailable)';
 return `<div class="monitor-title"><h3>Smart Stock Screener</h3><div class="screen-actions">
  <input data-screen-name type="text" maxlength="48" autocomplete="off" aria-label="Screen name" placeholder="Screen name" value="${esc(name)}">
  <button type="button" data-screen-save>${name&&name===saved?.name?'Update screen':'Save screen'}</button>
  ${n>1?`<button type="button" data-manage-screens>Saved screens (${n})</button>`:saved?'<button type="button" data-screen-load>Load saved</button><button type="button" data-screen-forget>Forget saved</button>':''}
  <button type="button" data-screen-reset>Reset</button></div></div>
  <div class="model-start">
   <strong>Model presets · ${c.market} · ${sessions[i]} sessions</strong>
   <div class="model-buttons" role="group" aria-label="Scorecard models">
    ${Object.entries(models).filter(([,m])=>!m.needs).map(([id,m])=>`<button type="button" data-model-screen="${id}" aria-pressed="${rules.model===id}" title="${m.rule}">${m.label} <span>${count(matches[id])}</span></button>`).join('')}
    ${Object.hasOwn(models,rules.model)?`<button type="button" data-test-preset="${rules.model}">Backtest preset</button><button type="button" data-clear-model>Remove model</button>`:''}
   </div>
   <details class="signal-presets" ${models[rules.model]?.needs?'open':''}><summary>Stock Signals · 6 more presets</summary>
    <div class="model-buttons">${Object.entries(models).filter(([,m])=>m.needs).map(([id,m])=>`<button type="button" data-model-screen="${id}" aria-pressed="${rules.model===id}" title="${m.rule}">${m.label} <span>${count(matches[id])}</span></button>`).join('')}</div>
   </details>
   <p>${Object.hasOwn(models,rules.model)?models[rules.model].rule+'. Narrow these exchange-wide matches below.':'Counts cover the full exchange. Choose a model to replace the current filters.'}</p>
  </div>
  <div class="stock-filters screen-presets" role="group" aria-label="Start with a preset">${Object.entries(presets).map(([id,[label]])=>`<button type="button" data-preset="${id}">${label}</button>`).join('')}</div>
  <div class="screen-fields">${activeKeys(rules).map(k=>bounds(k,rules)).join('')}</div>
  <div class="screen-links">
   ${choice(rules,'daily','Daily Changes',daily,state.prior?[]:[...needsPrior])}
   ${choice(rules,'sector','Sector',sectors)}
   ${choice(rules,'rotation','Sector Rotation',rotations,state.sectors.some(s=>s.paired)?[]:['rising','falling'])}
   ${choice(rules,'watch','Watchlist',watches)}
  </div>
  <details class="screen-guide"><summary>How filters work</summary>
   <p>Model thresholds are fixed research rules. They do not predict a gain. The two financial scorecards share momentum and stability. Price score averages those two ranks. Activity uses three sessions regardless of the window. Open a stock report to check each rule.</p>
   <p>Each active range includes both limits. Stocks must meet every filter. A blank limit is open. Missing values fail only the filters that need them. Volume is the three-month daily average in shares.</p>
   <p>Ranks run from 0 to 100 within ${c.market}. Higher momentum means stronger performance against the index. Higher risk means more risk. Profitability uses the scorecard’s separate peer group for income over assets. Average rank uses all four earnings-yield factors, even when filtering by P/E.</p>
   <p>Sector strength compares equal-weight returns with the local index. Strengthening means the gap increased for stocks present in both windows.</p>
   <p>Give each screen a different name to save several sets of filters. Screen alerts compare the full saved filters at distinct observed closes. Search and temporary stock selections are excluded. Track results freezes the current matches, including search and selections.</p>
   ${!state.prior?'<p>Score changes and top 10% entries and exits need two consecutive scorecards.</p>':''}
   ${!state.sectors.some(s=>s.paired)?'<p>Strengthening and weakening need matching sector data for two windows.</p>':''}
  </details>
  <div class="screen-feedback" role="status"></div>`;
}
export function screenUnavailable(state,rules){
 if(Object.hasOwn(models,rules.model)&&state.coverage){
  const required=models[rules.model].needs;
  const {yield:full,pe,activity,risk}=state.coverage;
  if(required?required.some(k=>!state.coverage[k]):rules.model==='confirmed'?(!activity||!risk):(!full||rules.model==='agreement'&&!pe))return 'Model inputs are unavailable for this window.';
 }
 const noPrior=needsPrior.has(rules.daily)&&!state.prior;
 const noPair=['rising','falling'].includes(rules.rotation)&&!state.sectors.some(s=>s.paired);
 if(noPrior)return 'Score changes need two consecutive scorecards.';
 if(noPair)return 'Sector changes need two matched windows.';
 if(rules.rotation!=='all'&&!state.sectors.some(s=>finite(s.spread)))return 'No sector comparisons are available for this window.';
 if(rules.sector!=='all'&&rules.sector!=='missing'&&!state.sectorMap.has(rules.sector))return 'This sector is unavailable in the scan.';
 return '';
}
export function screenSummary(panel,state,rules,results,total){
 const n=results.length;
 const error=screenError(rules);
 const pending=screenUnavailable(state,rules);
 const noResult=rules.watch!=='all'&&rules.watch!=='outside'&&!state.entries.length?'Watch a stock first or select All stocks.':
  rules.watch==='alerts'&&!state.entries.some(e=>e.alerts.length)?'No watched stocks have alerts for this window.':
  rules.watch==='unread'&&!state.unread?'No unread alerts for this window.':
  rules.rotation==='positive'&&!state.sectors.some(s=>s.spread>0)?'No sector beat the index in this window.':
  rules.rotation==='negative'&&!state.sectors.some(s=>s.spread<0)?'No sector trailed the index in this window.':
  'No matches. Widen a range or reset the filters.';
 let watched=0,alerts=0;
 for(const r of results){
  const item=state.byTicker.get(r.ticker);
  if(item)watched++;
  if(item?.alerts.length)alerts++;
 }
 const desc=error||pending||(n?count(watched)+' watched · '+count(alerts)+' with alerts':noResult);
 panel.querySelector('.screen-feedback').innerHTML=`<strong>${count(n)} of ${count(total)} stocks</strong>
  <svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect height="4" width="${100*n/total}"/></svg>
  <span>${esc(desc)}</span>`;
 panel.querySelector('[data-screen-save]').disabled=!!error;
 for(const button of panel.querySelectorAll('[data-preset]')){
  const expected=screenDefaults(button.dataset.preset);
  button.setAttribute('aria-pressed',Object.keys(expected).every(k=>expected[k]===rules[k]));
 }
}

export function screenColumns(rules,view){
 return view==='factors'?activeKeys(rules).map(k=>[k,factors[k][1]]):
  [['day','1 day'],['delta','Score change'],['spread','vs index'],['sectorSpread','Sector vs index'],['sectorDelta','Sector change'],['notices','Alerts']];
}
export function screenCells(r,i,state,rules,view){
 const d=state.changes.get(r.ticker),e=state.byTicker.get(r.ticker);
 const cell=(value,unit)=>`<td class="${tone(value)}">${signed(value,unit)}</td>`;
 if(view==='changes'){
  const s=state.sectorMap.get(r.sector);
  return cell(d.day,'%')+cell(d.delta,'')+cell(r.returns[i]?.[1],' pp')+cell(s?.spread,' pp')+cell(s?.delta,' pp')+
   `<td>${e?(e.unread?'New · ':'')+esc(e.alerts.join(' · ')||'No alerts'):'—'}</td>`;
 }
 const rank=(n,reverse=false)=>`<td>${fmt(n)}${finite(n)?`<svg class="screen-meter ${(reverse?100-n:n)>=75?'mi-up':(reverse?100-n:n)<=25?'mi-down':''}" viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true"><rect width="${n}" height="3"/></svg>`:''}</td>`;
 const w=r.windows[i];
 return (rules.valuation==='pe'?`<td>${fmt(r.pe,'×')}</td>`:cell(r.finance?.yield,'%'))+rank(w?.momentum)+rank(r.profitRank)+
  `<td>${finite(r.activity?.volume)?count(r.activity.volume):'—'}</td>`+rank(w?.risk,true)+rank(w?.expanded);
}

export function screenDetail(r,i,state){
 const s=state.sectorMap.get(r.sector),w=r.windows[i],alert=state.byTicker.get(r.ticker);
 const fields=[['Yield',fmt(r.finance?.yield,'%')],['Trailing P/E',fmt(r.pe,'×')],['Momentum',fmt(w?.momentum)],['Profitability',fmt(r.profitRank)],['Avg volume',finite(r.activity?.volume)?count(r.activity.volume):'—'],['Risk',fmt(w?.risk)],['Sector vs index',signed(s?.spread,' pp')],['Sector change',signed(s?.delta,' pp')]];
 return `<dl class="screen-evidence">${fields.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
  <div class="screen-actions"><button type="button" data-screen-open="changes">Daily changes for ${r.ticker}</button>
  <button type="button" data-screen-open="sectors">${esc(r.sector||'Unclassified')} stocks</button>
  ${alert?`<button type="button" data-screen-open="watchlist">Watchlist · ${esc(alert.alerts.join(' · ')||'No alerts')}</button>`:''}</div>`;
}
