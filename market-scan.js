import {contextMarkup,drawComparison,peLabel} from './market-intelligence.js';
import {validDate} from './quant-contract.js';
import {desks,deskBar,checkMetrics,narrow,filterBar,columns,cells,toolDetail,scoreCoverage} from './stock-tools.js';
import {checkSectors} from './sector-rotation.js';
import {savedMarketTickers} from './market-watchlist.js';
import {createMonitor,monitorPanel,monitorRows,monitorMetric,monitorColumns,monitorCells,monitorDetail,watchButton} from './market-monitor.js';

const windows=[5,20,60],pageSize=15;
const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const count=n=>n.toLocaleString('en-US');
const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
const date=t=>new Date(t+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const tone=x=>x>0?'mi-up':x<0?'mi-down':'';
const pct=(v,unit='%')=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+unit:'—';
const metric=(row,key,i)=>key==='return'?row.returns[i]?.[0]:key==='spread'?row.returns[i]?.[1]:row.windows?.[i]?.[key]??row[key]??row.activity?.[key];
export function selectStocks(rows,search,key,ascending,i,state){
 const value=r=>state?monitorMetric(state,r,key)??metric(r,key,i):metric(r,key,i);
 const term=search.trim().toUpperCase().replace(/^(US|IDX):/,'').replace(/\.JK$/,'').replace(/^([A-Z]{1,6})\.([A-Z])$/,'$1-$2');
 const filtered=rows.filter(r=>!term||r.ticker.includes(term)||r.name.toUpperCase().includes(term));
 return filtered.sort((a,b)=>{
  const match=Number(b.ticker===term)-Number(a.ticker===term);
  if(match)return match;
  const left=value(a),right=value(b);
  if(left==null||right==null){
   if(left!=null||right!=null)return left==null?1:-1;
  }else if(left!==right)return (ascending?1:-1)*(left<right?-1:1);
  return a.ticker.localeCompare(b.ticker);
 });
}

export function verifyScan(data){
 if(data?.version!==1||!Array.isArray(data.groups)||data.groups.length!==2||
    !(Date.parse(data.publishedAt)<=Date.parse(data.at)&&Date.parse(data.at)<=Date.now()+300000))throw Error('Invalid publication.');
 for(const [i,c] of data.groups.entries()){
  const [market,currency,index]=i?['IDX','IDR','^JKSE']:['US','USD','^GSPC'];
  if(c.market!==market||c.index!==index||c.currency!==currency||!Array.isArray(c.rows)||
     (!i&&c.rows.length!==5798)||!c.rows.length||c.rows.length>15000||
     c.breadth?.universe!==c.rows.length||c.breadth.date!==c.history.at(-1).date||c.breadth.reference!==c.history.at(-2).date||
     c.history.length>61||c.history.length<2||!c.history.every((r,j)=>validDate(r.date)&&Number.isFinite(r.close)&&r.close>0&&(!j||r.date>c.history[j-1].date))||
     new Set(c.rows.map(r=>r.ticker)).size!==c.rows.length)throw Error('Market and listing counts disagree.');
  const covered=[0,0,0];
  for(const r of c.rows){
   if(!(i?/^[A-Z]{4}$/:/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/).test(r.ticker)||typeof r.name!=='string'||
      !Array.isArray(r.path)||r.path.length>c.history.length||!r.path.every(x=>Number.isFinite(x)&&x>0)||
      !(r.day===null||Number.isFinite(r.day))||!(r.pe===null||Number.isFinite(r.pe)&&r.pe>0)||
      !Array.isArray(r.returns)||r.returns.length!==3)throw Error('Invalid stock data.');
   r.returns.forEach((v,j)=>{
    if(v===null)return;
    if(!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||r.path.length<=windows[j])throw Error('Invalid comparison.');
    covered[j]++;
   });
  }
  if(covered.some((n,j)=>n!==c.coverage[j]))throw Error('Incorrect comparison count.');
  if(c.metrics)checkMetrics(c,data.publishedAt);
  if(c.sectors)checkSectors(c);
 }
 return data;
}

function spark(row,i){
 if(!row.returns[i])return '—';
 const h=windows[i],values=row.path.slice(-h-1),low=Math.min(...values),range=Math.max(...values)-low;
 const points=values.map((v,j)=>(j/h*96).toFixed(1)+','+(range?24-22*(v-low)/range:13).toFixed(1)).join(' ');
 return `<svg class="scan-spark ${tone(row.returns[i][0])}" viewBox="0 0 96 26" aria-hidden="true"><polyline points="${points}"/></svg>`;
}

async function latestScan(){
 const response=await fetch(new URL('./data/market-scan.json',import.meta.url),{credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(90000)});
 if(!response.ok)throw Error('No market scan.');
 return verifyScan(await response.json());
}

export async function mountScan(el){
 let {at,publishedAt,groups}=await latestScan();
 if(!el.isConnected)return;
 const local=['127.0.0.1','localhost'].includes(location.hostname);
 const enabled=groups.every(g=>g.metrics?.version===1);
 const params=new URL(location.href).searchParams,initial=params.get('scan');
 let desk=enabled&&Object.hasOwn(desks,initial)?initial:'overview',filter='all';
 let monitor=createMonitor(groups);
 const special=()=>Object.hasOwn(monitorColumns,desk);
 let market=params.get('exchange')==='IDX'?1:0,i=1,sort,ascending=false,page=0,stock,results,state,order='spread';
 const financials=groups.every(g=>g.financials?.version===1);
 const activity=groups.every(g=>g.activity?.version===1);
 const param=new URL(location.href).searchParams.get('basis');
 let basis=activity&&param==='activity'?'activity':!financials||param==='pe'?'pe':'yield';
 const mode=()=>desk==='scorecard'?({pe:'scorecard',yield:'expanded',activity:'activity'})[basis]:desk;
 const defaultSort=()=>mode()==='activity'?'points':mode()==='expanded'?'expanded':desk==='changes'&&!groups[market].previous?'day':desks[desk].sort;
 sort=defaultSort();
 const $=s=>el.querySelector(s);
 el.innerHTML=(enabled?deskBar():'<p>Waiting for the latest stock analysis publication.</p>')+`<div class="scan-bar">
   <div class="scan-switch" role="group" aria-label="Equity market">${groups.map((g,j)=>`<button type="button" data-scan-market="${j}">${g.market} <span>${count(g.rows.length)}</span></button>`).join('')}</div>
   <label class="scan-search"><span>Find a stock</span><input type="search" placeholder="Ticker or company" autocomplete="off" maxlength="100"></label>
   <div class="scan-switch" role="group" aria-label="Momentum window">${windows.map((h,j)=>`<button type="button" data-scan-window="${j}">${h}<span> sessions</span></button>`).join('')}</div>
  </div>
  <div class="scan-stamp"><span data-coverage></span><span><span data-scan-time></span> <button type="button" data-recheck>Check for updates</button></span></div>
  <div class="score-options" hidden>
   <div class="scan-switch" role="group" aria-label="Scorecard formula">
    <button type="button" data-basis="yield">Earnings-yield ranks</button>
    <button type="button" data-basis="pe">Positive P/E ranks</button>
    ${activity?'<button type="button" data-basis="activity">Market activity ranks</button>':''}
   </div>
   <details class="financial-coverage"></details>
  </div>
  <div class="stock-filters" data-stock-filters role="group" aria-label="Stock filters"></div>
  <section class="monitor-panel" hidden></section>
  <div class="watch-message" role="status"></div>
  <section class="scan-detail" aria-label="Selected stock"></section>
  <div class="scan-list">
   <div class="scan-meta"><strong data-matches role="status"></strong><span></span></div>
   <table aria-label="Stock comparisons"><thead></thead><tbody></tbody></table>
   <div class="scan-pager"><button type="button" data-page="-1">Previous</button><span></span><button type="button" data-page="1">Next</button></div>
  </div>
  <details class="scan-notes"><summary>Sources and coverage</summary><div></div></details>`;
 const search=$('input'),detail=$('.scan-detail');
 const group=()=>groups[market],benchmark=()=>market?'IDX Composite':'S&P 500';
 const recheck=$('[data-recheck]');
 async function update(manual=false){
  if(recheck.disabled)return;
  recheck.disabled=true;
  recheck.textContent='Checking…';
  const message=$('.watch-message');
  try{
   const next=await latestScan();
   if(!el.isConnected)return;
   if(Date.parse(next.at)<Date.parse(at)||next.groups.some((g,j)=>g.breadth.date<groups[j].breadth.date||
    enabled&&!g.metrics||financials&&!g.financials||activity&&!g.activity))throw Error('Regressed scan');
   if(next.at===at){
    if(manual)message.textContent='Already showing the latest published scan.';
    return;
   }
   ({groups,at,publishedAt}=next);
   monitor=createMonitor(groups,monitor.watch);
   stock=group().rows.find(r=>r.ticker===stock?.ticker);
   for(const [j,c] of groups.entries())$('[data-scan-market="'+j+'"] span').textContent=count(c.rows.length);
   refresh();
   message.textContent='Scan updated. Watchlist alerts checked for both markets.';
  }catch{
   message.textContent='Could not verify a newer scan. The previous scan is still displayed.';
  }finally{
   recheck.disabled=false;
   recheck.textContent='Check for updates';
  }
 }
 function showStock(){
  const c=group();
  detail.hidden=special()&&!stock;
  if(!stock){
   detail.innerHTML='<p>No matching stocks. Try another ticker, filter or market.</p>';
   return;
  }
  const {ticker,name,path,pe,day,retrievedAt,earningsAt}=stock;
  const instrument={ticker,market:c.market,currency:c.currency};
  const rows=path.map((price,j)=>({price,date:c.history.at(j-path.length).date}));
  const study={instrument,series:{basis:'adjusted',symbol:ticker,currency:c.currency,rows}};
  detail.innerHTML=`<div class="scan-identity"><h3>${esc(ticker)}</h3><span>${esc(name)}</span>
   <strong class="${tone(day)}">${pct(day)} <small>1 day</small></strong>
   ${enabled?watchButton(state,c,ticker):''}
   ${special()?'<button type="button" data-close-stock aria-label="Close stock details">×</button>':''}</div>
   ${special()?monitorDetail(desk,state,stock,i):toolDetail(mode(),c,stock,i)}
   <div class="mi-body"><div class="mi-chart" aria-label="${esc(ticker)} relative momentum"></div>${contextMarkup(study,c,pe)}</div>
   <div class="scan-source">${retrievedAt?(stock.source==='trading'?'Trading Lab history published ':stock.source==='archive'?'Archived Yahoo history retrieved ':'History retrieved ')+stamp(retrievedAt):'No matching completed history'}${earningsAt?' · Earnings retrieved '+stamp(earningsAt):''}</div>`;
  if(mode()==='activity')drawComparison($('.mi-chart'),study,c,3,true);
  else if(special()||desk==='overview'||stock.returns[i])drawComparison($('.mi-chart'),study,c,windows[i],true);
  else $('.mi-chart').append($('.tool-warning'));
 }
 function showTable(){
  const first=page*pageSize,visible=results.slice(first,first+pageSize),h=windows[i];
  $('[data-matches]').textContent=special()&&results.length===1?'1 stock':results.length?count(first+1)+'–'+count(first+visible.length)+' of '+count(results.length)+' stocks':'0 stocks';
  const cols=desk!=='overview'?[['ticker','Stock'],...(monitorColumns[desk]||columns[mode()])]:[['ticker','Stock'],['','Trend'],['day','1 day'],['return',h+' sessions'],['spread','vs '+benchmark()],['pe','P/E']];
  if(desk==='changes'&&!state.prior)cols.splice(2,2,['return',h+' sessions'],['spread','vs index']);
  $('thead').innerHTML='<tr>'+cols.map(([k,title])=>`<th scope="col" ${k===sort?'aria-sort="'+(ascending?'ascending':'descending')+'"':''}>${k?`<button type="button" data-sort="${k}">${title}${k===sort?(ascending?' ↑':' ↓'):''}</button>`:title}</th>`).join('')+'</tr>';
  $('tbody').innerHTML=visible.map((r,j)=>{
   const [change,gap]=r.returns[i]||[];
   return `<tr data-rank="${j+first}" ${stock===r?'data-selected':''}>
    <th scope="row"><button type="button" aria-pressed="${stock===r}" title="${esc(r.name)}"><b>${esc(r.ticker)}</b><span>${esc(r.name)}</span></button></th>
    ${desk==='overview'?`<td>${spark(r,i)}</td><td class="${tone(r.day)}">${pct(r.day)}</td>
    <td class="${tone(change)}">${pct(change)}</td><td class="${tone(gap)}">${pct(gap,' pp')}</td>
    <td>${peLabel(r.pe)}</td>`:special()?monitorCells(desk,state,r,i):cells(mode(),r,i)}</tr>`;
  }).join('');
  $('table').hidden=!results.length;
  $('.scan-pager').hidden=results.length<=pageSize;
  $('.scan-pager span').textContent='Page '+(page+1)+' of '+Math.ceil(results.length/pageSize);
  $('[data-page="-1"]').disabled=!page;
  $('[data-page="1"]').disabled=first+pageSize>=results.length;
 }
 function refresh(reset=false){
  const c=group(),b=c.breadth;
  $('.watch-message').textContent='';
  state=monitor.state(c,i);
  $('[data-scan-time]').textContent=(local?'Last scan':'Cloud scan')+' · '+stamp(at)+(Date.now()-Date.parse(at)>86400000?' · Over 24 hours ago':'');
  recheck.hidden=!special();
  const watchTab=$('button[data-desk="watchlist"]');
  if(watchTab){
   const other=groups[1-market];
   const otherCount=monitor.watch.tickers(other.market).length?monitor.state(other,i).unread:0;
   const unread=state.unread+otherCount;
   for(const [j,n] of [[market,state.unread],[1-market,otherCount]]){
    const tab=$('[data-scan-market="'+j+'"]');
    tab.querySelector('small')?.remove();
    if(desk==='watchlist'&&n)tab.insertAdjacentHTML('beforeend',`<small>${n} new</small>`);
   }
   watchTab.querySelector('span')?.remove();
   if(unread)watchTab.insertAdjacentHTML('beforeend',`<span aria-label="${unread} unread stocks">${unread}</span>`);
  }
  for(const btn of el.querySelectorAll('[data-scan-market]'))btn.setAttribute('aria-pressed',+btn.dataset.scanMarket===market);
  for(const btn of el.querySelectorAll('[data-scan-window]'))btn.setAttribute('aria-pressed',+btn.dataset.scanWindow===i);
  $('[data-coverage]').textContent=date(b.date)+' · '+count(c.coverage[i])+' of '+count(c.rows.length)+' matched over '+windows[i]+' sessions';
  el.dataset.desk=desk;
  el.dataset.formula=mode();
  for(const btn of el.querySelectorAll('button[data-desk]'))btn.setAttribute('aria-pressed',String(desk===btn.dataset.desk));
  const options=$('.score-options');
  options.hidden=!financials||desk!=='scorecard';
  if(!options.hidden){
   $('.financial-coverage').hidden=mode()==='activity';
   $('.financial-coverage').innerHTML=mode()==='activity'?'':scoreCoverage(c,i);
   for(const b of options.querySelectorAll('[data-basis]'))b.setAttribute('aria-pressed',b.dataset.basis===basis);
  }
  $('[data-stock-filters]').innerHTML=special()?'':filterBar(c,mode(),filter,i);
  $('[data-stock-filters]').hidden=desk==='overview'||special();
  const panel=$('.monitor-panel');
  panel.hidden=!special();
  panel.innerHTML=special()?monitorPanel(desk,state,c,filter,order):'';
  if(!special()&&desk!=='overview'){
   const s=c.metrics.scans[i];
   const context=desk==='scorecard'?count(basis==='yield'?c.financials.full[i]:s.full)+' stocks with all four ranks':desk==='risk'?count(s.risk)+' risk ranks':count(s.high)+' highs · '+count(s.low)+' lows';
   if(mode()==='activity')$('[data-coverage]').textContent=date(b.date)+' · '+count(c.activity.complete)+' of '+count(c.rows.length)+' stocks with market-activity ranks · 3 sessions and 3-month volume';
   else $('[data-coverage]').textContent+=' · '+context;
  }
  const universe=special()?monitorRows(desk,state,c,filter,search.value):narrow(c.rows,mode(),filter,i);
  results=selectStocks(universe,search.value,sort,ascending,i,special()?state:null);
  page=0;
  if(reset||!results.includes(stock)){
   if(special())stock=search.value.trim()?results[0]:undefined;
   else stock=search.value.trim()||filter!=='all'?results[0]:results.find(r=>r.ticker===(market?'BBCA':'AAPL'))||results[0];
  }
  showStock();showTable();
  $('.scan-meta span').textContent=desk==='watchlist'&&search.value.trim()?'Searching all stocks · Clear to return to watched stocks':'';
  $('.scan-notes div').innerHTML=`<p>The cloud checks all 5,798 registered US stocks and the published IDX equity directory with each scheduled Office release. The catalogue and fundamentals were published ${stamp(publishedAt)}. Each market uses its own completed date.</p>
   <p>A missing or short chart can use a previously verified Yahoo history for exactly the same closing date. Yahoo Finance adjusted returns are compared with the ${benchmark()} price index, which excludes dividends. The difference is in percentage points (pp). A dash means that a matching window or input was unavailable. Missing values are excluded from comparisons and sort last.</p>
   <p>One-day moves and breadth use raw closes on ${date(b.reference)} and ${date(b.date)}. Trailing P/E uses the same-day published quote and positive earnings in ${c.currency}. The median covers ${count(c.count)} eligible stocks.</p>
   <p>${market?'BPS reports Indonesian GDP and CPI.':'US GDP and seasonally adjusted CPI come from BEA and BLS via FRED.'} Growth and inflation are year over year. This scan does not change the <a href="#quant/view/validation">forward test</a>.</p>`;
  if(special())$('.scan-notes div').insertAdjacentHTML('beforeend',`<p>The score is the 0–100 average peer rank in the Earnings-yield ranks view of Stock Scorecard. Daily score change is measured in points between consecutive completed sessions. Percentiles rank the full eligible market with ties averaged. The top 10% starts at the 90th percentile. New highs and lows break the preceding ${windows[i]} adjusted closes.</p>
   <p>Sector returns equally weight classified stocks with matching histories. Change in relative return uses only stocks matched in both windows. A missing comparison stays blank. Watchlist alerts are checked in this browser for the displayed close. Since visit compares scores with the last distinct closing date seen for a watched stock.</p>`);
 }
 function setMarket(next){
  if(next===market)return;
  market=next;
  const url=new URL(location.href);
  if(market)url.searchParams.set('exchange','IDX');else url.searchParams.delete('exchange');
  history.replaceState(history.state,'',url);
  if(special()){filter='all';sort=defaultSort();ascending=false;}
 }
 search.oninput=()=>{
  const value=search.value.trim().toUpperCase();
  if(value.startsWith('IDX:')||value.endsWith('.JK'))setMarket(1);
  else if(value.startsWith('US:'))setMarket(0);
  filter='all';refresh(true);
 };
 el.onsubmit=e=>{
  if(!e.target.matches('[data-watch-settings]'))return;
  e.preventDefault();
  const form=new FormData(e.target);
  if(!monitor.watch.configure({move:Number(form.get('move')),score:Number(form.get('score'))}))return;
  refresh();
  $('.watch-settings summary').focus({preventScroll:true});
  $('.watch-message').textContent=monitor.watch.persistent?'Alert rules saved for both markets.':'Rules updated for this tab only.';
 };
 el.onclick=e=>{
  const btn=e.target.closest('button'),r=e.target.closest('[data-rank]');
  if(r){
   stock=results[+r.dataset.rank];showStock();
   for(const row of el.querySelectorAll('[data-rank]')){
    row.toggleAttribute('data-selected',row===r);
    row.querySelector('button').setAttribute('aria-pressed',row===r);
   }
   detail.scrollIntoView({block:'nearest'});
  }else if(btn===recheck){
   update(true);
  }else if(btn?.hasAttribute('data-copy-market')){
   const c=group(),tickers=savedMarketTickers(c.market,state.changes,monitor.watch);
   for(const ticker of tickers)monitor.watch.toggle(c.market,ticker);
   monitor.watch.visit(c);
   filter='all';search.value='';refresh(true);
   $('.watch-message').textContent=tickers.length+' added from Markets. The original list is unchanged.';
  }else if(btn?.dataset.scanWatch){
   const ticker=btn.dataset.scanWatch,c=group();
   const added=monitor.watch.toggle(c.market,ticker);
   if(added)monitor.watch.visit(c);
   refresh();
   $('.watch-message').textContent=ticker+(added?' added to ':' removed from ')+c.market+' watchlist.'+(monitor.watch.persistent?'':' Changes apply to this tab only.');
   ($('.scan-detail [data-scan-watch]')||search).focus({preventScroll:true});
  }else if(btn?.dataset.mark){
   monitor.watch.markRead(group(),i,state.changes,btn.dataset.mark==='one'?stock.ticker:undefined);
   refresh();
   $('.watch-message').textContent='Marked as read for this market and window.';
  }else if(btn?.dataset.watchOpen){
   search.value=btn.dataset.watchOpen;filter='all';refresh(true);detail.scrollIntoView({block:'nearest'});
  }else if(btn?.hasAttribute('data-close-stock')){
   stock=undefined;showStock();showTable();
   ($('tbody button')||search).focus({preventScroll:true});
  }else if(btn?.dataset.sectorOrder){
   order=btn.dataset.sectorOrder;refresh();
   $('[data-sector-order][aria-pressed=true]').focus({preventScroll:true});
  }else if(btn?.dataset.viewFilter){
   const next=btn.dataset.viewFilter;
   filter=filter===next?'all':next;
   sort=desk==='changes'?({gain:'day',loss:'day',better:'delta',worse:'delta',entered:'rank',exited:'rank',leaders:'rank',high:'toHigh',low:'toLow',up:'return',down:'return'})[filter]||defaultSort():defaultSort();
   ascending=desk==='changes'&&['loss','worse','low','down','exited'].includes(filter);
   search.value='';refresh(true);
   $('[data-view-filter][aria-pressed=true]')?.focus({preventScroll:true});
   if(desk==='sectors')$('.scan-list').scrollIntoView({block:'nearest'});
  }else if(btn?.dataset.basis){
   basis=btn.dataset.basis;filter='all';sort=basis==='yield'?'expanded':basis==='activity'?'points':'score';ascending=false;
   const url=new URL(location.href);
   if(basis==='yield')url.searchParams.delete('basis');else url.searchParams.set('basis',basis);
   history.replaceState(history.state,'',url);
   refresh();
  }else if(btn?.dataset.desk){
   desk=btn.dataset.desk;filter='all';sort=defaultSort();ascending=false;
   const url=new URL(location.href);
   if(desk==='overview')url.searchParams.delete('scan');else url.searchParams.set('scan',desk);
   if(desk==='scorecard'&&basis!=='yield')url.searchParams.set('basis',basis);else url.searchParams.delete('basis');
   history.replaceState(history.state,'',url);
   if(desk==='watchlist')search.value='';
   refresh(special());
  }else if(btn?.dataset.focus){
   filter=btn.dataset.focus;
   sort=({high:'toHigh',low:'toLow',up:'return',down:'return',full:mode()==='expanded'?'expanded':'score',added:'expanded',statements:'expanded',secondary:'expanded',drawdown:'dd'})[filter]||defaultSort();
   ascending=['low','down','quiet'].includes(filter);
   search.value='';refresh(true);
   $('.stock-filters [aria-pressed=true]').focus({preventScroll:true});
  }else if(btn?.hasAttribute('data-scan-market')){
   setMarket(+btn.dataset.scanMarket);search.value='';refresh(true);
  }else if(btn?.hasAttribute('data-scan-window')){
   i=+btn.dataset.scanWindow;refresh();
  }else if(btn?.dataset.sort){
   const key=btn.dataset.sort;
   ascending=sort===key?!ascending:['ticker','pe','worst'].includes(key);
   sort=key;refresh();
   $('[data-sort="'+key+'"]').focus({preventScroll:true});
  }else if(btn?.dataset.page){
   page+=+btn.dataset.page;showTable();
   $('.scan-list').scrollIntoView({block:'start'});
  }
 };
 refresh(true);
 // Only check while an active view has watched stocks. Never send symbols.
 let lastCheck=Date.now();
 const timer=setInterval(()=>{
  if(!el.isConnected){clearInterval(timer);return;}
  if(document.hidden||!el.getClientRects().length||Date.now()-lastCheck<3600000||
     !groups.some(g=>monitor.watch.tickers(g.market).length)||$('.watch-settings[open]'))return;
  lastCheck=Date.now();
  update();
 },60000);
}
