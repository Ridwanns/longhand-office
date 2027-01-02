import {keys,rules,checkRecords,horizons,evaluate,net} from './signal-performance.js';
import {models,sessions} from './market-models.js';

const count=n=>n.toLocaleString('en-US');
const pct=(n,unit='%')=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(2)+unit:'—';
const pp=x=>pct(x,' pp');
const btn=(attr,label,disabled=false)=>`<button type="button" ${attr}${disabled?' disabled':''}>${label}</button>`;
const pick=(attr,options,selected)=>`<select data-${attr}>${options.map(([k,name])=>`<option value="${k}"${k===selected?' selected':''}>${name}</option>`).join('')}</select>`;
const method={
 consensus:'Five equally weighted ranks. All five must be available',
 radar:'At least two of four conditions, with all four measured',
 strength:'Sector return percentile of at least 80'
};
const names={backtest:'Historical Signal Backtest',leaderboard:'Model Performance Leaderboard'};
function leaderboard(rows,dates){
 const eligible=rows.filter(r=>Number.isFinite(r.excess));
 const benchmark=dates.size?rows[0].used.reduce((s,v)=>s+v.point.index,0)/dates.size:null;
 const n=dates.size;
 return `<div class="ev-summary"><strong>${n} common period${n===1?'':'s'}</strong>
  <span>${eligible.length} of ${rows.length} fully measured</span>
  <span>Mean index return ${pct(benchmark)}</span></div>
  <p>Ordered by mean excess return across the same non-overlapping periods. Only complete rows qualify. Select a model for its dated results.</p>
  <div class="ev-board"><div class="ev-row ev-head"><span>Model</span><span>Complete</span><span>Mean return</span><span>vs index</span><span>Beat index</span></div>
  ${rows.map(r=>{
   const ranked=Number.isFinite(r.excess);
   const missing=r.used.filter(v=>v.status!=='Complete');
   const reason=!n?'Awaiting exits':[...new Set(missing.map(v=>v.status))].join(' · ');
   const place=ranked&&eligible.length>1?1+eligible.findIndex(v=>v.excess===r.excess):'—';
   return btn(`class="ev-row" data-evidence-rule="${r.key}"`,
    `<span><small>${place}</small> ${rules[r.key]}${ranked?'':`<em>${reason}</em>`}</span><span>${r.complete} / ${n}</span><span>${pct(r.value)}</span><strong>${pp(r.excess)}</strong><span>${ranked?r.wins+' / '+n:'—'}</span>`);
  }).join('')}</div>`;
}
function backtest(row,dates,active,g,cost){
 const {key,runs}=row;
 const selected=runs.find(v=>v.record.date===active)||runs[0];
 const {record,point,indices,n,measured,status,eligible,observed}=selected;
 const tickers=indices.map(j=>record.members[j][0]);
 const directory=new Set(g.rows.map(r=>r.ticker));
 const currentCount=tickers.filter(t=>directory.has(t)).length;
 const missing=indices.filter(j=>point?.returns[j]===null).map(j=>record.members[j][0]);
 const reason=!eligible?(['strength','outperform'].includes(key)?'No verified sector membership for this publication.':'Required inputs unavailable.'):
  !n?'No stocks passed this rule.':!point?'Waiting for the required closing prices.':
  measured<n?'Missing entry or exit data. No portfolio return is assigned.':'All selected stocks measured.';
 return `<div class="ss-line"><h4>${rules[key]}</h4><div class="ss-actions">
  ${Object.hasOwn(models,key)?btn('data-current-rule','Open current preset'):btn('data-live-mode="'+key+'"','Current signals')}
  ${btn('data-page-view="leaderboard"','Compare models')}</div></div>
  <p>${models[key]?.rule||method[key]}. Uses the original universe and the base rule. Current searches, custom filters and watchlists do not enter past selections.</p>
  <div class="ev-board"><div class="ev-row ev-head"><span>Signal close</span><span>Entry → Exit</span><span>Measured</span><span>Return</span><span>Index</span><span>Excess</span></div>
  ${runs.map(v=>btn(`class="ev-row" data-cohort="${v.record.date}" aria-pressed="${v===selected}"`,
   `<span>${v.record.date}<em>${v.status}${v.point&&!dates.has(v.record)?' · Overlap':''}</em></span>
   <span>${v.record.entry||'Pending'} <em>${v.point?.exit||'—'}</em></span>
   <span>${count(v.measured)} / ${count(v.n)}</span><strong>${pct(v.value)}</strong><span>${pct(v.point?.index)}</span><span>${pp(v.excess)}</span>`)).join('')}</div>
  <h4>Selection on ${record.date}</h4>
  <p>Decision time ${record.stamp.slice(0,-1).replace('T',' ')} UTC · ${count(eligible)} of ${count(record.total)} eligible · ${count(n)} selected. ${reason}</p>
  ${status==='Complete'?`<p>${count(selected.win)} positive · ${count(selected.beat)} beat the index · Equal-weight return ${pct(observed)}.</p>`:''}
  ${missing.length?`<p>Missing prices or volume · ${missing.slice(0,12).join(', ')}${missing.length>12?' and '+(missing.length-12)+' more':''}.</p>`:''}
  ${n?`<div class="ss-actions">${btn('data-cohort-act="screen"','Screen members today',!currentCount)}${btn('data-cohort-act="heatmap"','Current heatmap',!currentCount)}${btn('data-cohort-act="track"','Track from today',!currentCount)}</div>
  <p>${count(currentCount)} of ${count(n)} symbols appear in the current directory. Current views match by ticker only. Select an available ticker for its current report.</p>
  <details class="ev-members"><summary>Original members and individual returns (${count(n)})</summary>
  <div>${indices.map(j=>`<span>${directory.has(record.members[j][0])?btn('data-report-member="'+record.members[j][0]+'"',record.members[j][0]):'<b>'+record.members[j][0]+'</b>'} ${pct(net(point?.returns[j],cost))}</span>`).join('')}</div></details>`:''}`;
}
export function mountEvidence(host,read,act,changeView){
 let data,pending,failed=false,kind='replay',h=1,cost=0,key='balanced',active='',view='backtest',selected,knownScan;
 async function load(stamp){
  try{
   const response=await fetch(new URL('./data/signal-history.json',import.meta.url),{credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw Error();
   const body=await response.json();
   if(body.version!==1||Date.parse(body.at)>Date.now()+300000)throw Error();
   if(stamp===knownScan)data=checkRecords(body.records,body.at);
  }catch{if(stamp===knownScan)failed=true;}
  finally{pending=null;render();}
 }
 function render(){
  if(host.hidden||!host.isConnected)return;
  const focus=host.contains(document.activeElement)?Object.keys(document.activeElement.dataset)[0]:null;
  if(!data){
   host.innerHTML=failed?`<p>Verified signal history is unavailable.</p>${btn('data-retry-history','Retry')}`:'<p role="status">Loading dated observations…</p>';
   if(!failed&&!pending)pending=load(knownScan);
   return;
  }
  const {g,i}=read(),market=g.market;
  const records=data.filter(r=>r.market===market&&r.kind===kind&&r.stamp<=knownScan&&r.date<=g.breadth.date);
  const filtered=records.map(r=>({...r,entry:r.entry&&r.entry<=g.breadth.date?r.entry:null,points:Object.fromEntries(Object.entries(r.points).filter(([,p])=>p.stamp<=knownScan&&p.exit<=g.breadth.date))}));
  const {rows,dates}=evaluate(filtered,i,h,cost),row=rows.find(r=>r.key===key);
  selected=row.runs.find(v=>v.record.date===active)||row.runs[0];
  const ledger=view==='leaderboard';
  host.dataset.type=view;
  host.innerHTML=`<div class="ss-line"><h3>${names[view]}</h3>${btn('data-regime-link',market==='US'?'S&P 500 · Market regime':'IDX Composite · Market regime')}</div>
   <div class="ev-fields">
    <label>Dataset${pick('dataset',[['replay','Historical replay'],['forward','Forward records']],kind)}</label>
    ${ledger?'':`<label>Model${pick('rule',keys.map(k=>[k,rules[k]]),key)}</label>`}
    <label>Holding period${pick('hold',horizons.map(v=>[v,v+' session'+(v===1?'':'s')]),h)}</label>
    <label>Cost per side${pick('cost',[0,5,10,15,20,25,50,100].map(v=>[v,v?v+' bps':'Gross · 0 bps']),cost)}</label>
   </div>
   <p>${market} · ${sessions[i]}-session lookback · ${cost?cost+' basis points per side':'Gross, before costs'} · ${kind==='replay'?'Rules applied retrospectively to archived data.':'Selections frozen when each scan was recorded.'}
   ${dates.size<3?'Too few completed periods to establish a performance pattern.':''}</p>
   ${!filtered.length?'<p>No recorded selections for this market yet.</p>':ledger?leaderboard(rows,dates):backtest(row,dates,active,g,cost)}
   <details class="ev-method"><summary>Timing, coverage and costs</summary>
   <p>Each archived list uses only the data available by its decision timestamp. Historical replays use dated trading bars and archived per-share financials. Sector labels unavailable then stay missing. A replay uses rules designed later. It is not an out-of-sample result.</p>
   <p>Entry is the first exchange close after the local decision date. Exit is ${h} trading session${h===1?'':'s'} later. Adjusted stock closes and the local price index use identical endpoints. Positive volume is required at both ends. The index excludes dividends. Stock returns can reflect dividends.</p>
   <p>Each stock starts with equal capital. Net return is the adjusted price ratio multiplied by (1 − cost) / (1 + cost), minus one. One basis point is 0.01%. Costs are scenarios. Taxes, lot constraints and actual fills are not modeled.</p>
   <p>The leaderboard takes the arithmetic mean across common periods, starting with the earliest. It skips overlapping holdings. Incomplete selections receive no rank. Missing exits can include delistings. Results are descriptive and are not annualized.</p></details>`;
  if(['dataset','rule','hold','cost'].includes(focus))host.querySelector('[data-'+focus+']')?.focus({preventScroll:true});
  const labels=Array.from(host.querySelectorAll('.ev-head span'),e=>e.textContent);
  for(const row of host.querySelectorAll('button.ev-row')){
   Array.from(row.children).forEach((el,j)=>{if(!ledger||j)el.dataset.label=labels[j];});
  }
 }
 host.onchange=e=>{
  const {dataset:d,value}=e.target;
  if('dataset' in d){kind=value;active='';}
  if('rule' in d)key=value;
  if('hold' in d)h=+value;
  if('cost' in d)cost=+value;
  render();
 };
 host.onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  e.stopPropagation();
  const d=button.dataset;
  if('retryHistory' in d){failed=false;render();return;}
  if(d.evidenceRule){key=d.evidenceRule;active='';changeView('backtest');return;}
  if(d.pageView||d.liveMode){changeView(d.pageView||d.liveMode);return;}
  if(d.cohort){active=d.cohort;render();return;}
  if('regimeLink' in d){act('regime',null,[]);return;}
  if('currentRule' in d){act('model',null,[],'',key);return;}
  if(d.reportMember){
   const row=read().g.rows.find(r=>r.ticker===d.reportMember);
   if(row)act('report',row,[]);
   return;
  }
  if(d.cohortAct&&selected){
   const {g,i}=read(),r=selected.record;
   const symbols=new Set(selected.indices.map(j=>r.members[j][0]));
   act(d.cohortAct,null,g.rows.filter(a=>symbols.has(a.ticker)),rules[key]+' · '+sessions[i]+' sessions · '+r.date,null,'consensus');
  }
 };
 return (page,rule)=>{
  view=page;
  if(Object.hasOwn(rules,rule)){key=rule;active='';}
  const stamp=read().stamp;
  if(knownScan!==stamp){knownScan=stamp;data=null;failed=false;}
  render();
 };
}
