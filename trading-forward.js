import {strategies} from './trading-math.js';

const pct=x=>Number.isFinite(x)?(100*x).toFixed(2)+'%':'—';
const direction=(order,target)=>({Enter:'Buy',Add:'Buy',Trim:'Sell',Exit:'Sell',Hold:'Hold'})[order]||'—';
const action=(order,target)=>({Enter:'Open',Add:'Add',Trim:'Reduce',Exit:'Exit',Hold:target?'Keep':'Cash'})[order];
export async function forwardData(signal){
 const response=await fetch(new URL('./data/forward.json',import.meta.url),{cache:'no-store',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
 if(!response.ok)throw Error('Forward snapshot unavailable');
 return response.json();
}
export const forwardPanel=`<section class="tl-forward" aria-label="Forward test">
 <div class="tl-config"><h3>Forward test</h3><div role="group" aria-label="Forward view"><button data-forward="signal" aria-pressed="true">Signals</button><button data-forward="US" aria-pressed="false">US</button><button data-forward="IDX" aria-pressed="false">IDX</button></div><button data-export disabled>CSV ↓</button></div>
 <p data-forward-status role="status">Loading locked signals…</p>
 <div class="tl-table" tabindex="0" role="region" aria-label="Forward results"><table><thead></thead><tbody></tbody></table></div>
 <details><summary>Locked rules &amp; coverage</summary><p data-lock></p>
 <p>Buy and Sell describe a simulated change in allocation. Hold can mean staying in cash. Targets use the last completed daily session. The next close must have positive volume. An order expires if blocked. No brokerage orders are sent.</p>
 <p>Every strategy and buy &amp; hold start in cash. A 5 bp fee and 5 bp slippage apply per side. The 10 percentage point rebalance threshold excludes entries and exits. Directional rules and the 20-session ridge refit schedule stay fixed. Historical test settings do not affect this experiment.</p>
 <p>Net is the median marked return. Excess is the median difference from holding the same stock. Beat is the share ahead of hold. Blocks measures the share of completed, non-overlapping 21-session stock windows ahead of hold. A tie is not a win. Missing symbols leave the current comparison until their price chain recovers. Missed signals are never traded retrospectively.</p></details>
</section>`;
export function mountForward(host,signal){
 const $=q=>host.querySelector('.tl-forward '+q);
 let data,item,view='signal',busy=false;
 const status=$('[data-forward-status]');
 function render(){
  if(!item||!data)return;
  const signals=view==='signal',name=signals?item.market:view,m=data.markets[name];
  const s=signals?m.symbols[item.ticker]:null;
  const head=signals?['Strategy','Signal','Target','Action','Last step']:['Strategy','Net','Excess','Beat','Blocks'];
  const row=(values,header=false)=>{
   const tr=document.createElement('tr');
   for(const [i,v] of values.entries()){
    const cell=document.createElement(header?'th':'td');
    cell.textContent=v;cell.dataset.label=head[i];tr.append(cell);
    if(v==='Buy'||v==='Sell')cell.dataset.side=v;
   }
   return tr;
  };
  $('thead').replaceChildren(row(head,true));
  const ready=m.days>=2;
  const info=m.covered+' / '+m.total+' stocks · '+m.days+' sessions';
  const stamp=s?new Date(s.stamp).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'';
  status.textContent=signals?(s?item.ticker+' · Close '+m.date+' · Recorded '+stamp+' · Paper only':item.ticker+' has no current signal in the locked sample.'):
   name+' · '+m.date+' · '+info+(ready?' · Ranked by median excess':' · Awaiting return observations');
  $('[data-lock]').textContent='Start '+data.started.slice(0,10)+' · Data anchor '+data.baseline+' · '+info+' · '+m.skipped+' closes without a scheduled decision · '+m.late+' late histories · Rules '+data.protocol.slice(0,12)+' · Checkpoint '+data.checkpoint.slice(0,12);
  $('table').hidden=signals&&!s;
  const order=ready?[...data.models].sort((a,b)=>m.models[b].excess-m.models[a].excess):data.models;
  const ids=signals?(s?data.models:[]):[...order,'hold'];
  $('tbody').replaceChildren(...ids.map((k,i)=>{
   const title=strategies[k]||'Buy & hold';
   if(signals){
    const t=s.targets[i],o=s.orders[i];
    const result=row([title,direction(o,t),pct(t),action(o,t),s.last[i]]);
    if(Number.isFinite(t))result.cells[2].style.setProperty('--allocation',pct(t));
    return result;
   }
   const stats=m.models[k],show=v=>ready&&k!=='hold'?pct(v):'—';
   return row([title,ready?pct(stats.net):'—',show(stats.excess),show(stats.beat),show(stats.wins)]);
  }));
  $('[data-export]').disabled=false;
 }
 for(const btn of host.querySelectorAll('[data-forward]'))btn.onclick=()=>{
  view=btn.dataset.forward;
  for(const b of host.querySelectorAll('[data-forward]'))b.setAttribute('aria-pressed',String(b===btn));
  render();
 };
 $('[data-export]').onclick=()=>{
  const rows=[['market','ticker','close','recordedUTC','model','signal','action','targetWeight','lastStep','protocol','checkpoint']];
  for(const [market,m] of Object.entries(data.markets))for(const [ticker,s] of Object.entries(m.symbols)){
   for(const [i,id] of data.models.entries()){
    const o=s.orders[i],t=s.targets[i];
    rows.push([market,ticker,m.date,s.stamp,id,direction(o,t),action(o,t),t,s.last[i],data.protocol,data.checkpoint]);
   }
  }
  const a=document.createElement('a');a.download='Longhand-signals-'+data.saved.slice(0,10)+'.csv';
  a.href=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 };
 async function refresh(){
  if(busy||signal.aborted)return;
  busy=true;
  try{data=await forwardData(signal);render()}
  catch{data=null;status.textContent='Forward snapshot unavailable. Historical tests remain separate.';$('table').hidden=true;$('[data-export]').disabled=true}
  finally{busy=false}
 }
 const timer=setInterval(()=>{if(!document.hidden)refresh()},300000);
 signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
 refresh();
 return selected=>{item=selected;render()};
}
