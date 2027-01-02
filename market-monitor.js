// Display-only views over one immutable scan. A filter never changes the peers
// behind a score, a percentile or a sector return.
import {dailyChanges,previousDate} from './daily-changes.js';
import {sectorRotation} from './sector-rotation.js';
import {prepareSignals} from './signal-math.js';
import {createWatchlist,savedMarketTickers} from './market-watchlist.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const count=n=>n.toLocaleString('en-US');
const finite=Number.isFinite;
const signed=(n,unit='')=>finite(n)?(n>0?'+':'')+n.toFixed(2)+unit:'—';
const points=n=>finite(n)?n.toFixed(2):'—';
const tone=n=>n>0?'mi-up':n<0?'mi-down':'';
const date=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const filters={
 gain:d=>d.day>0.00001,loss:d=>d.day<-.00001,better:d=>d.delta>0,worse:d=>d.delta<0,
 high:d=>d.high,low:d=>d.low,entered:d=>d.entered,exited:d=>d.exited,
 leaders:d=>d.rank>=90,up:d=>d.turnedUp,down:d=>d.turnedDown
};
export {filters as dailyFilters};
const pairs=[['gain','Advancers','loss','Decliners'],['high','New highs','low','New lows'],
 ['better','Score up','worse','Score down'],['entered','Into top 10%','exited','Out of top 10%']];
export const monitorColumns={
 changes:[['day','1 day'],['previous','Prior score'],['delta','Score change'],['expanded','Score'],['rank','Percentile'],['','Signal']],
 sectors:[['','Sector'],['day','1 day'],['spread','vs index'],['return','Return'],['expanded','Score']],
 watchlist:[['expanded','Score'],['delta','Score change'],['day','1 day'],['notices','Alerts'],['sinceDelta','Since visit']]
};
export function createMonitor(groups,watch=createWatchlist()){
 const cache=new Map();
 for(const c of groups)watch.visit(c);
 function state(c,i){
  const key=c.market+i;
  if(!cache.has(key)){
   const changes=dailyChanges(c,i),totals={};
   const readings=[...changes.values()];
   for(const [k,test] of Object.entries(filters))totals[k]=readings.filter(test).length;
   const sectors=sectorRotation(c,i);
   const coverage={yield:c.financials?.full[i]??0,pe:c.metrics?.scans?.[i]?.full??0,activity:c.activity?.complete??0,risk:c.metrics?.scans?.[i]?.risk??0};
   Object.assign(coverage,prepareSignals(c,i));
   cache.set(key,{changes,totals,coverage,prior:previousDate(c),sectors,sectorMap:new Map(sectors.map(s=>[s.sector,s]))});
  }
  const data=cache.get(key);
  const entries=watch.review(c,i,data.changes);
  return {...data,watch,entries,unread:entries.filter(x=>x.unread).length,byTicker:new Map(entries.map(e=>[e.ticker,e]))};
 }
 return {watch,state};
}
export function watchButton(state,c,ticker){
 const active=state.watch.has(c.market,ticker);
 return `<button type="button" data-scan-watch="${ticker}" aria-pressed="${active}" aria-label="${active?'Remove':'Watch'} ${ticker}${active?' from watchlist':''}"><svg viewBox="0 0 18 20" aria-hidden="true"><path d="M3 2h12v16l-6-4-6 4z"/></svg>${active?'Watching':'Watch'}</button>`;
}
function option(k,label,n,filter){
 return `<button type="button" data-view-filter="${esc(k)}" aria-pressed="${filter===k}">${esc(label)} <span>${count(n)}</span></button>`;
}
function dailyPanel({totals,prior},c,filter){
 const rows=pairs.slice(0,prior?4:2).map(([a,left,b,right])=>{
  const x=totals[a],y=totals[b],ratio=x+y?100*x/(x+y):0;
  return `<div class="balance-row">
   <button type="button" data-view-filter="${a}" aria-pressed="${a===filter}"><span>${left}</span><strong class="mi-up">${count(x)}</strong></button>
   <svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="mi-up" width="${ratio}" height="6"/><rect class="mi-down" x="${ratio}" width="${x+y?100-ratio:0}" height="6"/></svg>
   <button type="button" data-view-filter="${b}" aria-pressed="${b===filter}"><strong class="mi-down">${count(y)}</strong><span>${right}</span></button>
  </div>`;
 }).join('');
 return `<div class="monitor-title"><h3>Daily market changes</h3><span>${date(c.breadth.reference)} → ${date(c.breadth.date)}</span></div>
  <div class="balance">${rows}</div>
  <p>${prior?count(totals.better+totals.worse)+' earnings yield scores changed. Scores and percentiles use all eligible stocks in '+c.market+'.':'Waiting for two consecutive scorecards. Price moves, breakouts and current ranks are available.'}</p>
  <div class="stock-filters">${option('all','All stocks',c.rows.length,filter)}${option('leaders','Top 10%',totals.leaders,filter)}${option('up','Turned up',totals.up,filter)}${option('down','Turned down',totals.down,filter)}</div>`;
}
function sectorPanel({sectors},c,filter,order){
 const sorted=[...sectors];
 if(order==='delta')sorted.sort((a,b)=>(b.delta??-Infinity)-(a.delta??-Infinity));
 const scale=Math.max(.01,...sectors.map(s=>Math.abs(s[order])));
 const missing=c.rows.filter(r=>!r.sector).length;
 const index=c.market==='US'?'S&P 500':'IDX Composite';
 const bars=sorted.map(s=>{
  const value=s[order],width=finite(value)?Math.abs(value)*49/scale:0;
  return `<button type="button" class="sector-row" data-view-filter="${esc(s.sector)}" aria-pressed="${s.sector===filter}">
   <strong>${esc(s.sector)}</strong><span>${count(s.count)} / ${count(s.total)}</span>
   <span>${signed(s.change,'%')}</span>
   <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0v12"/><rect class="${tone(value)}" x="${value<0?50-width:50}" y="2" width="${width}" height="8"/></svg>
   <b class="${tone(s.spread)}">${signed(s.spread)}</b><span class="${tone(s.delta)}">${signed(s.delta)}</span></button>`;
 }).join('');
 const current=sectors.find(s=>s.sector===filter);
 return `<div class="monitor-title"><h3>Sector rotation</h3><div class="scan-switch" role="group" aria-label="Rank sectors by">
  <button type="button" data-sector-order="spread" aria-pressed="${order==='spread'}">Relative return</button>
  <button type="button" data-sector-order="delta" aria-pressed="${order==='delta'}">Change</button></div></div>
  <p>Equal-weight returns against the ${index}. Change compares the same stocks at the previous close. Both differences are in percentage points.${sectors.length&&!sectors.some(s=>s.paired)?' Change is waiting for a matched prior window.':''}</p>
  <div class="sector-board"><div class="sector-row"><span>Sector</span><span>Matched</span><span>Return</span><span></span><span>vs index</span><span>Change</span></div>
   ${bars||'<p>Sector classifications are unavailable for this scan.</p>'}</div>
  <p>${current?esc(current.sector)+' · '+count(current.above)+' of '+count(current.count)+' beat the index. '+count(current.paired)+' matched both windows. '+(current.paired?'Relative return moved from '+signed(current.previous,' pp')+' to '+signed(current.pairedSpread,' pp')+'. ':''):''}${c.sectors?count(c.rows.length-missing)+' of '+count(c.rows.length)+' classified by '+esc(c.sectors.source)+' · '+esc(c.sectors.asOf)+'.':''}</p>
  <div class="stock-filters">${option('all','All stocks',c.rows.length,filter)}${missing?option('missing','Unclassified',missing,filter):''}</div>`;
}
function watchPanel({watch,entries,unread,prior,changes},c,filter){
 const saved=savedMarketTickers(c.market,changes,watch);
 const {move,score}=watch.rules,active=entries.filter(e=>e.alerts.length);
 const stale=entries.filter(e=>!e.available);
 const list=active.filter(e=>e.unread).slice(0,4).map(e=>`<button type="button" data-watch-open="${e.ticker}"><strong>${e.ticker}</strong> ${esc(e.alerts.join(' · '))}</button>`).join('');
 return `<div class="monitor-title"><h3>${c.market} watchlist</h3><span>${count(unread)} unread · ${count(entries.length)} watched</span></div>
  ${list?`<div class="watch-alerts">${list}</div>`:''}
  ${stale.length?`<p>Unavailable in this scan ${stale.map(e=>`<button type="button" data-scan-watch="${e.ticker}">Remove ${e.ticker}</button>`).join(' ')}</p>`:''}
  <p>${entries.length?'Alerts update on load and hourly while this view is open.':'Search for a stock and select Watch to start tracking it.'} ${watch.persistent?'Saved in this browser. Temporary sessions last until closed.':'Changes are temporary. Browser storage is unavailable or another tab changed the list.'}</p>
  ${saved.length?`<button type="button" data-copy-market>Copy from Markets · ${saved.join(', ')}</button>`:''}
  <details class="watch-settings"><summary>Alert rules · ±${move}% daily move · ±${score} score points</summary>
   <p>Both markets flag new highs and lows, top 10% entries and exits, and moves at or above your thresholds in either direction. Read status is separate for each market, close and window. Score alerts require consecutive scorecards.</p>
   <form data-watch-settings><label>Daily move (%) <input name="move" type="number" min="0.1" max="100" step="0.1" value="${move}" required></label>
    <label>Score change (points) <input name="score" type="number" min="0.1" max="100" step="0.1" value="${score}" required></label>
    <button type="submit">Save rules</button></form></details>
  ${!prior&&entries.length?'<p>Score alerts are waiting for two consecutive scorecards.</p>':''}
  <div class="stock-filters">${option('all','Watched',entries.length-stale.length,filter)}${option('alerts','With alerts',active.length,filter)}${option('unread','Unread',unread,filter)}
   ${unread?'<button type="button" data-mark="all">Mark all read</button>':''}</div>`;
}
export function monitorPanel(desk,state,c,filter,order){
 return ({changes:dailyPanel,sectors:sectorPanel,watchlist:watchPanel})[desk](state,c,filter,order);
}
export function monitorRows(desk,state,c,filter,search){
 if(desk==='watchlist')return search.trim()?c.rows:c.rows.filter(r=>{
  const item=state.byTicker.get(r.ticker);
  return item&&(filter==='all'||(filter==='alerts'?item.alerts.length:item.unread));
 });
 if(filter==='all')return c.rows;
 if(desk==='sectors')return c.rows.filter(r=>filter==='missing'?!r.sector:r.sector===filter);
 return c.rows.filter(r=>filters[filter](state.changes.get(r.ticker)));
}
export function monitorMetric(state,r,k){
 if(k==='yield')return r.finance?.yield;
 if(k==='sectorSpread')return state.sectorMap.get(r.sector)?.spread;
 if(k==='sectorDelta')return state.sectorMap.get(r.sector)?.delta;
 const e=state.byTicker.get(r.ticker);
 if(k==='notices')return e?Number(e.unread)*10+e.alerts.length:null;
 if(k==='sinceDelta')return e?.sinceDelta??null;
 return state.changes.get(r.ticker)?.[k];
}
function signals(d){
 return [d.entered?'Into top 10%':d.exited?'Out of top 10%':'',d.high?'New high':d.low?'New low':'',
  d.turnedUp?'Turned up':d.turnedDown?'Turned down':''].filter(Boolean).join(' · ');
}
export function monitorCells(desk,state,r,i){
 const d=state.changes.get(r.ticker),e=state.byTicker.get(r.ticker);
 const cell=(v,unit='')=>`<td class="${tone(v)}">${signed(v,unit)}</td>`;
 const day=cell(d.day,'%'),score=`<td>${points(d.score)}</td>`;
 if(desk==='sectors')return `<td>${esc(r.sector||'Unclassified')}</td>${day}${cell(r.returns[i]?.[1],' pp')}${cell(r.returns[i]?.[0],'%')}${score}`;
 if(desk==='watchlist')return `${score}${cell(d.delta)}${day}<td>${e?(e.unread?'New · ':'')+esc(e.alerts.join(' · ')||'—'):'Not watched'}</td>${cell(e?.sinceDelta)}`;
 const comparison=state.prior?`<td>${points(d.previous)}</td>${cell(d.delta)}`:cell(r.returns[i]?.[0],'%')+cell(r.returns[i]?.[1],' pp');
 return `${day}${comparison}${score}<td>${points(d.rank)}</td><td>${esc(signals(d)||'—')}</td>`;
}
export function monitorDetail(desk,state,r,i){
 const d=state.changes.get(r.ticker),e=state.byTicker.get(r.ticker);
 const lines=[esc(r.sector||'Unclassified'),'Score '+points(d.score),'Percentile '+points(d.rank)];
 if(state.prior&&finite(d.delta))lines.push('Prior '+points(d.previous)+' ('+signed(d.delta)+' pts)');
 if(signals(d))lines.push(signals(d));
 if(desk==='sectors'&&r.sector){
  const s=state.sectors.find(x=>x.sector===r.sector);
  if(finite(s?.change)&&r.returns[i])lines.push(signed(r.returns[i][0]-s.change,' pp')+' vs sector');
 }
 if(desk==='watchlist'&&e?.sinceDate)lines.push(signed(e.sinceDelta,' pts')+' since visit on '+date(e.sinceDate));
 return `<div class="monitor-readings">${lines.map(s=>'<span>'+s+'</span>').join('')}</div>
  ${desk==='watchlist'&&e?`<div class="watch-status">${esc(e.alerts.join(' · ')||'No alerts at this close')} ${e.unread?'<button type="button" data-mark="one">Mark read</button>':''}</div>`:''}`;
}
