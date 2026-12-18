import {heldSymbols,ranked,relevant,names} from './screener-model.js';
import {strategies} from './trading-math.js';

const listeners=new Set();
const readKey='longhand.screen.seen.v1.'+(globalThis.location?.pathname||'/');
const desktopKey=readKey+'.desktop';
let desktop=false,delivered='';
let getPortfolios=()=>[],feed,error=false,busy=false,wantAlerts=false,seen='';
function positions(){
 try{return heldSymbols(getPortfolios())}catch{return new Map()}
}
function notices(){return relevant(feed?.events||[],positions())}
function notify(){for(const fn of listeners)fn()}
async function update(){
 if(busy)return;
 busy=true;
 try{
  const response=await fetch(new URL('./data/screener.json',import.meta.url),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw Error();
  const next=await response.json();
  if(!Array.isArray(next.rows)||!Array.isArray(next.events))throw Error();
  const changed=error||next.schema!==feed?.schema||next.checkpoint!==feed?.checkpoint||next.published!==feed?.published;
  feed=next;error=false;if(changed)notify();
 }catch{error=true;notify()}finally{busy=false}
}
export function startSignalAlerts(read){
 getPortfolios=read;
 try{
  seen=localStorage.getItem(readKey)||'';
  desktop=localStorage.getItem(desktopKey)==='on'&&globalThis.Notification?.permission==='granted';
  delivered=localStorage.getItem(desktopKey+'.last')||'';
 }catch{}
 const banner=document.createElement('button');
 banner.type='button';banner.className='signal-notice';banner.setAttribute('aria-live','polite');
 banner.hidden=true;document.body.append(banner);
 function check(){
  const unseen=notices().filter(e=>e.stamp>seen);
  if(desktop&&unseen.length){
   const stamp=unseen.reduce((latest,e)=>latest>e.stamp?latest:e.stamp,'');
   if(stamp>delivered&&globalThis.Notification?.permission==='granted'){
    try{
     const note=new Notification('Longhand · Portfolio',{body:unseen.length+' signal changes · Review in Trading Lab',tag:'longhand-alerts'});
     note.onclick=()=>{window.focus();banner.click();note.close()};
     delivered=stamp;localStorage.setItem(desktopKey+'.last',stamp);
    }catch{desktop=false}
   }
  }
  banner.hidden=!unseen.length||document.hidden;
  banner.textContent=unseen.length?'Portfolio · '+unseen.length+' signal '+(unseen.length===1?'change':'changes')+' ↗':'';
 }
 banner.onclick=()=>{
  wantAlerts=true;
  if(!document.querySelector('#lab-trading [data-screen-toggle]')||!location.hash.endsWith('/view/trading'))location.hash='quant/view/trading';
  notify();
 };
 listeners.add(check);
 window.addEventListener('storage',e=>{if(e.key===readKey){seen=e.newValue||'';check()}});
 function poll(){
  check();
  if((!document.hidden||desktop)&&(positions().size||listeners.size>1))update();
 }
 document.addEventListener('visibilitychange',poll);
 window.addEventListener('hashchange',check);
 setInterval(poll,60000);poll();
}
const metrics={strength:'Agreement',momentum:'63D return',rsi:'RSI 14',z:'Z-score 20',vol:'Volatility 20',rvol:'RVOL 20',dd:'Drawdown 63',adx:'ADX 14'};
const number=(x,suffix='')=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:2})+suffix:'—';
const buttons=(key,labels)=>labels.map(([id,name])=>`<button type="button" data-${key}="${id}">${name}</button>`).join('');
const marketButtons=buttons('universe',[['','All'],['US','US'],['IDX','IDX']]);
const signals=buttons('rating',[['','All'],['Buy','Buy'],['Sell','Sell'],['Hold','Hold'],['Mixed','Mixed'],['Unrated','Unrated']]);
export function mountScreener(host,signal,load,onFeed=()=>{}){
 const panel=host.querySelector('.tl-screen'),toggle=host.querySelector('[data-screen-toggle]');
 const $=s=>panel.querySelector(s);
 const watchKey='longhand.watch.v1.'+location.pathname;
 let watching=false,watch=new Set();
 try{watch=new Set(JSON.parse(localStorage.getItem(watchKey)||'[]'))}catch{}
 const filters={market:'',signal:'',metric:'strength',term:'',liquid:false};
 let mine=false,page=0,alerts=false;
 const size=15;
 panel.innerHTML=`<div class="screen-top"><h3>Stock screener</h3>
 <div role="group" aria-label="Exchange">${marketButtons}</div>
 <button type="button" data-watch>Watchlist</button><button type="button" data-mine>Portfolio</button><button type="button" data-alerts>Alerts</button></div>
 <div class="screen-tools"><input type="text" placeholder="Ticker or company" aria-label="Filter screener" maxlength="64" autocomplete="off">
 <div role="group" aria-label="Signal">${signals}</div>
 <button type="button" data-liquid>Volume &gt; 0</button><label>Rank by <select aria-label="Rank by">${Object.entries(metrics).map(([id,title])=>`<option value="${id}">${title}</option>`).join('')}</select></label></div>
 <div class="tl-footer"><span role="status" data-info></span><button type="button" data-notify hidden title="While Office is open in this browser">Desktop alerts</button><button type="button" data-clear-filters>Reset</button></div>
 <div class="screen-scroll"><table aria-label="Signal ranking"><thead></thead><tbody></tbody></table></div>
 <div class="tl-footer"><button type="button" data-prev>← Previous</button><span data-page></span><button type="button" data-next>Next →</button></div>
 <details><summary>How ranking works</summary><p>Seven locked paper strategies vote. Enter and Add count as Buy, Exit and Trim as Sell. Hold includes cash. Four votes make a majority. Mixed means no majority. Agreement measures shared direction, not the chance of profit. Ties sort by ticker within market. † indicates a separate historical replay outside the frozen forward cohort, using up to 252 sessions and the same rules. Unrated stocks lack sufficient current history or a valid signal. Only rated stocks can generate alerts. An asterisk marks missing or zero volume. Orders require positive volume to fill.</p>
 <p>Rank by any indicator, highest first. 63D return uses adjusted closes. Other indicators use raw daily bars. Volatility is annualized. Alerts compare each strategy with its previous published signal for currently open holdings. Optional desktop alerts need an open Office tab and browser permission. Changes are grouped by stock and date for the last 30 change dates.</p></details>`;
 const attr=(node,flag)=>node.setAttribute('aria-pressed',String(flag));
 const cell=(tr,label,header=false)=>{
  const td=document.createElement(header?'th':'td');td.textContent=label;tr.append(td);return td;
 };
 function render(){
  if(wantAlerts&&host.isConnected&&location.hash.endsWith('/view/trading')){
   wantAlerts=false;open(true);return;
  }
  onFeed(error?null:feed);
  const unread=notices().filter(e=>e.stamp>seen).length;
  toggle.textContent=panel.hidden?'Screener'+(unread?' · '+unread:''):'← Back to chart';
  if(panel.hidden)return;
  $('[data-alerts]').textContent='Alerts'+(unread?' · '+unread:'');
  attr($('[data-watch]'),watching&&!alerts);attr($('[data-alerts]'),alerts);attr($('[data-mine]'),mine&&!alerts);attr($('[data-liquid]'),filters.liquid);
  for(const b of panel.querySelectorAll('[data-universe]'))attr(b,b.dataset.universe===filters.market);
  for(const b of panel.querySelectorAll('[data-rating]'))attr(b,b.dataset.rating===filters.signal);
  $('.screen-tools').hidden=alerts;
  const notifyButton=$('[data-notify]');
  notifyButton.hidden=!alerts||!globalThis.Notification;
  notifyButton.textContent=globalThis.Notification?.permission==='denied'?'Alerts blocked in browser':desktop?'Desktop alerts on':'Enable desktop alerts';
  attr(notifyButton,desktop);
  $('[data-clear-filters]').textContent=alerts?'Mark all read':'Reset';
  $('[data-clear-filters]').hidden=alerts&&!unread;
  const tbody=$('tbody');tbody.replaceChildren();
  const th=$('thead');th.replaceChildren();
  const info=$('[data-info]');
  if(!feed){$('[data-prev]').disabled=$('[data-next]').disabled=true;info.textContent=error?'Screener unavailable. Retry after the next data refresh.':'Loading signal rankings…';return}
  const rows=alerts?notices().filter(r=>!filters.market||r.key.startsWith(filters.market+':')):
   ranked(feed.rows,{...filters,holdings:mine?positions():watching?watch:null});
  const pages=Math.max(1,Math.ceil(rows.length/size));page=Math.min(page,pages-1);
  const range=Object.entries(feed.dates).filter(([k])=>!filters.market||filters.market===k).map(([k,v])=>k+' '+v).join(' · ');
  info.textContent=(error?'Last saved · ':'')+(rows.length?(alerts?rows.length+' changes':rows.filter(r=>r.votes).length.toLocaleString('en-US')+' rated / '+rows.length.toLocaleString('en-US'))+' · '+range:
   alerts?'No signal changes for open positions.':mine?'No open positions match these filters.':watching?'Star a ticker in All to track it.':'No matching stocks.');
  $('[data-page]').textContent=rows.length?page+1+' / '+pages:'';
  $('[data-prev]').disabled=page===0;$('[data-next]').disabled=page>=pages-1;
  $('table').hidden=!rows.length;
  const metric=filters.metric==='strength'?'momentum':filters.metric;
  const columns=alerts?['Ticker','Date','Signal','Strategy changes']:
   ['Ticker','Signal','Votes',metrics[metric],'Close','Buy / Sell / Hold',...['rsi','z','rvol','vol','adx','dd','momentum'].filter(k=>k!==metric).slice(0,3).map(k=>metrics[k])];
  const header=th.insertRow();
  for(const c of columns)cell(header,c,true);
  for(const r of rows.slice(page*size,(page+1)*size)){
   const tr=tbody.insertRow(),title=cell(tr,''),btn=document.createElement('button');
   btn.type='button';btn.dataset.symbol=r.key;btn.textContent=r.key;btn.title=r.name||r.key;if(r.replay)btn.textContent+=' †';if(!alerts){
    const star=document.createElement('button');
    star.type='button';star.dataset.star=r.key;star.textContent=watch.has(r.key)?'★':'☆';
    star.setAttribute('aria-label','Watch '+r.key);attr(star,watch.has(r.key));title.append(star);
   }
   title.append(btn);
   if(alerts){
    cell(tr,r.date);cell(tr,r.from===r.to?r.to:r.from+' → '+r.to);
    cell(tr,r.diff.map(([k,a,b])=>strategies[k]+' '+a+' → '+b).join(' · '));continue;
   }
   cell(tr,r.label).dataset.side=r.label;
   const votes=cell(tr,r.votes?r.strength+' / 7':'—');
   if(r.votes)votes.title=names.map((k,i)=>strategies[k]+' · '+r.votes[i]).join('\n');
   const show=k=>number(r[k],['momentum','dd','vol'].includes(k)?'%':k==='rvol'?'×':'');
   cell(tr,show(metric));cell(tr,number(r.price)+(r.votes&&!(r.volume>0)?' *':''));
   cell(tr,r.votes?[r.counts.Buy,r.counts.Sell,r.counts.Hold].join(' / '):'—');
   for(const c of columns.slice(6))cell(tr,show(Object.keys(metrics).find(k=>metrics[k]===c)));
  }
 }
 function open(showAlerts=false){
  panel.hidden=false;host.dataset.screen='open';toggle.setAttribute('aria-expanded','true');
  alerts=showAlerts;page=0;
  if(alerts)filters.market='';
  render();update();
  if(showAlerts)host.scrollIntoView({block:'start'});
 }
 function close(){
  panel.hidden=true;delete host.dataset.screen;toggle.setAttribute('aria-expanded','false');render();
 }
 toggle.onclick=()=>panel.hidden?open():close();
 panel.onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if('notify'in d){
   try{
    desktop=!desktop&&(await Notification.requestPermission())==='granted';
    localStorage.setItem(desktopKey,desktop?'on':'off');
   }catch{desktop=false}
   notify();return;
  }
  if(d.star){
   if(watch.has(d.star))watch.delete(d.star);else watch.add(d.star);
   try{localStorage.setItem(watchKey,JSON.stringify([...watch]))}catch{}
   render();return;
  }
  if(d.symbol){
   if(load(d.symbol)){close();host.scrollIntoView({block:'start'})}
   else $('[data-info]').textContent='No completed chart available for '+d.symbol;
   return;
  }
  if('prev'in d)page--;else if('next'in d)page++;else page=0;
  if('universe'in d)filters.market=d.universe;
  if('rating'in d)filters.signal=d.rating;
  if('mine'in d){mine=alerts||!mine;watching=false;alerts=false}
  if('watch'in d){watching=alerts||!watching;mine=false;alerts=false}
  if('liquid'in d)filters.liquid=!filters.liquid;
  if('alerts'in d){alerts=!alerts;filters.market=''}
  if('clearFilters'in d){
   if(alerts){
    seen=feed.saved;
    try{localStorage.setItem(readKey,seen)}catch{}
    notify();
   }else{
    mine=false;watching=false;Object.assign(filters,{market:'',signal:'',metric:'strength',term:'',liquid:false});
    $('input').value='';$('select').value='strength';
   }
  }
  render();
  if('prev'in d||'next'in d)panel.scrollIntoView({block:'start'});
 };
 $('input').oninput=e=>{filters.term=e.target.value;page=0;render()};
 $('select').onchange=e=>{filters.metric=e.target.value;page=0;render()};
 panel.onkeydown=e=>{if(e.key==='Escape'){close();toggle.focus()}};
 listeners.add(render);signal.addEventListener('abort',()=>listeners.delete(render),{once:true});
 render();
 update();
 return {close};
}
