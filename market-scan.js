import {contextMarkup,drawComparison,peLabel} from './market-intelligence.js';
import {validDate} from './quant-contract.js';
import {desks,deskBar,revealTab,checkMetrics,narrow,filterBar,columns,cells,toolDetail,scoreCoverage} from './stock-tools.js';
import {checkSectors} from './sector-rotation.js';
import {savedMarketTickers} from './market-watchlist.js';
import {createMonitor,monitorPanel,monitorRows,monitorMetric,monitorColumns,monitorCells,monitorDetail,watchButton} from './market-monitor.js';
import {screenDefaults,screenFromView,screenRows,screenPanel,screenSummary,screenColumns,screenCells,screenDetail,ruleSummary} from './smart-screener.js';
import {changesFor,createBook} from './strategy-book.js';
import {researchBar,researchPanel,compareChoice,toolNames,bindPlot} from './research-tools.js';
import {insights,insightPanel,mapRows,mapSize} from './market-insights.js';
import {models,mapMetrics} from './market-models.js';
import {mountSignals} from './stock-signals.js';
import {portfolioHoldingsIndex,signalThesisSeed} from './portfolio-signals.js';
import {exportScanCsv,exportSignalsCsv} from './portfolio-csv.js';
import {downloadCsvFile} from './portfolio-tools-ui.js';
import {signalFor} from './signal-math.js';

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
 // Read each metric once, including sector/watchlist lookups. Sorting the
 // decorated list also keeps the original exchange order untouched.
 const filtered=[];
 for(const row of rows){
  if(term&&!row.ticker.includes(term)&&!row.name.toUpperCase().includes(term))continue;
  filtered.push({row,value:value(row),exact:row.ticker===term});
 }
 filtered.sort((a,b)=>{
  if(a.exact!==b.exact)return a.exact?-1:1;
  const left=a.value,right=b.value;
  if(left==null||right==null){
   if(left!=null||right!=null)return left==null?1:-1;
  }else if(left!==right)return (ascending?1:-1)*(left<right?-1:1);
  return a.row.ticker.localeCompare(b.row.ticker);
 });
 return filtered.map(entry=>entry.row);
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

export async function mountScan(el,signals,navigate){
 let {at,publishedAt,groups}=await latestScan();
 if(!el.isConnected)return;
 const local=['127.0.0.1','localhost'].includes(location.hostname);
 const enabled=groups.every(g=>g.metrics?.version===1);
 const params=new URL(location.href).searchParams,initial=params.get('scan');
 let desk=enabled&&Object.hasOwn(desks,initial)?initial:'overview',filter='all';
 let monitor=createMonitor(groups);
 const special=()=>desk==='screener'||Object.hasOwn(monitorColumns,desk);
 const screens=groups.map(()=>screenDefaults()),books=groups.map(g=>createBook(g.market));
 const drafts=groups.map(()=>({name:'',loaded:'',strategy:''}));
 const book=()=>books[market],draft=()=>drafts[market];
 const saved=()=>book().data.screens.find(s=>s.name===draft().loaded)||book().data.screens[0];
 let tool=Object.hasOwn(toolNames,params.get('tool'))?params.get('tool'):'',scope,target;
 const map={key:'change',sector:'all',asc:false,page:0};
 function observe(){if(enabled)groups.forEach((g,j)=>books[j].observe(g,monitor));}
 observe();
 let screenView='factors',back;
 let market=params.get('exchange')==='IDX'?1:0,i=1,sort,ascending=false,page=0,stock,results,state,order='spread';
 const financials=groups.every(g=>g.financials?.version===1);
 const activity=groups.every(g=>g.activity?.version===1);
 const param=new URL(location.href).searchParams.get('basis');
 let basis=activity&&param==='activity'?'activity':!financials||param==='pe'?'pe':'yield';
 const mode=()=>desk==='scorecard'?({pe:'scorecard',yield:'expanded',activity:'activity'})[basis]:desk;
 const defaultSort=()=>{
  if(mode()==='activity')return 'points';
  if(mode()==='expanded')return 'expanded';
  if(desk==='changes'&&!groups[market].previous||desk==='screener'&&screenView==='changes')return 'day';
  return desks[desk].sort;
 };
 sort=defaultSort();
 const $=s=>el.querySelector(s);
 el.innerHTML=(enabled?deskBar():'<p>Waiting for the latest stock analysis publication.</p>')+`<div class="scan-bar">
   <div class="scan-switch" role="group" aria-label="Equity market">${groups.map((g,j)=>`<button type="button" data-scan-market="${j}">${g.market} <span>${count(g.rows.length)}</span></button>`).join('')}</div>
   <label class="scan-search"><span>Find a stock</span><input type="search" placeholder="Ticker or company" autocomplete="off" maxlength="100"></label>
   <div class="scan-switch" role="group" aria-label="Momentum window">${windows.map((h,j)=>`<button type="button" data-scan-window="${j}">${h}<span> sessions</span></button>`).join('')}</div>
  </div>
  <div class="scan-stamp"><span data-coverage></span><span><span data-scan-time></span> <button type="button" data-recheck>Check for updates</button></span></div>
  <div class="research-bar" hidden></div>
  <p class="research-warning" role="status" hidden></p>
  <section id="scan-research" aria-label="Stock research" hidden></section>
  <div class="research-scope" hidden></div>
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
   <div class="scan-meta"><strong data-matches role="status"></strong><span></span>
    <div class="screen-actions" data-screen-tools hidden>
     <button type="button" data-screen-view="factors">Factors</button>
     <button type="button" data-screen-view="changes">Changes &amp; alerts</button>
    </div>
    <div class="screen-actions" data-screen-transfer hidden>
     <button type="button" data-screen-back>Back to screen</button>
     <button type="button" data-to-screen>Screen these stocks</button>
    </div>
    <div class="screen-actions" data-result-actions hidden>
     <button type="button" data-holdings-scope>My holdings</button>
     <button type="button" data-export-scan-csv>Export CSV</button>
     <button type="button" data-view-compare>Compare</button>
     <button type="button" data-track-results>Track results</button>
    </div>
   </div>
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
   observe();
   stock=group().rows.find(r=>r.ticker===stock?.ticker);
   for(const [j,c] of groups.entries())$('[data-scan-market="'+j+'"] span').textContent=count(c.rows.length);
   refresh();
   message.textContent='Scan updated. Watchlist and screen alerts checked for both markets.';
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
   ${enabled?`<button type="button" data-report="${ticker}">Stock report</button>`:''}
   ${special()?`<button type="button" data-add-compare="${ticker}">${book().data.picks.includes(ticker)?'View comparison':'Compare'}</button>`:''}
   ${special()?'<button type="button" data-close-stock aria-label="Close stock details">×</button>':''}</div>
   ${special()?monitorDetail(desk,state,stock,i):toolDetail(mode(),c,stock,i)}
   ${desk==='screener'?screenDetail(stock,i,state):''}
   <div class="mi-body"><div class="mi-chart" aria-label="${esc(ticker)} relative momentum"></div>${contextMarkup(study,c,pe)}</div>
   <div class="scan-source">${retrievedAt?(stock.source==='trading'?'Trading Lab history published ':stock.source==='archive'?'Archived Yahoo history retrieved ':'History retrieved ')+stamp(retrievedAt):'No matching completed history'}${earningsAt?' · Earnings retrieved '+stamp(earningsAt):''}</div>`;
  if(mode()==='activity')drawComparison($('.mi-chart'),study,c,3,true);
  else if(special()||desk==='overview'||stock.returns[i])drawComparison($('.mi-chart'),study,c,windows[i],true);
  else $('.mi-chart').append($('.tool-warning'));
 }
 function showTable(){
  const first=page*pageSize,visible=results.slice(first,first+pageSize),h=windows[i];
  $('[data-matches]').textContent=special()&&results.length===1?'1 stock':results.length?count(first+1)+'–'+count(first+visible.length)+' of '+count(results.length)+' stocks':'0 stocks';
  const extra=desk==='screener'?screenColumns(screens[market],screenView):monitorColumns[desk]||columns[mode()];
  const cols=desk!=='overview'?[['ticker','Stock'],...extra]:[['ticker','Stock'],['','Trend'],['day','1 day'],['return',h+' sessions'],['spread','vs '+benchmark()],['pe','P/E']];
  if(desk==='changes'&&!state.prior)cols.splice(2,2,['return',h+' sessions'],['spread','vs index']);
  $('thead').innerHTML='<tr>'+cols.map(([k,title])=>`<th scope="col" ${k===sort?'aria-sort="'+(ascending?'ascending':'descending')+'"':''}>${k?`<button type="button" data-sort="${k}">${title}${k===sort?(ascending?' ↑':' ↓'):''}</button>`:title}</th>`).join('')+'</tr>';
  $('tbody').innerHTML=visible.map((r,j)=>{
   const [change,gap]=r.returns[i]||[];
   const watched=state.byTicker.has(r.ticker);
   const quick=desk==='screener'?`<button type="button" data-quick-watch="${r.ticker}" aria-pressed="${watched}" aria-label="${watched?'Remove':'Watch'} ${r.ticker}${watched?' from watchlist':''}" title="${watched?'Remove from watchlist':'Add to watchlist'}"><svg viewBox="0 0 18 20" aria-hidden="true"><path d="M3 2h12v16l-6-4-6 4z"/></svg></button>`:'';
   const name=`<button type="button" aria-pressed="${stock===r}" title="${esc(r.name)}"><b>${esc(r.ticker)}</b><span>${esc(desk==='screener'?r.sector||'Unclassified':r.name)}</span></button>`;
   return `<tr data-rank="${j+first}" ${stock===r?'data-selected':''}>
    <th scope="row">${special()||tool==='compare'?`<div class="screen-stock">${name}${quick}${compareChoice(r.ticker,book().data.picks)}</div>`:name}</th>
    ${desk==='overview'?`<td>${spark(r,i)}</td><td class="${tone(r.day)}">${pct(r.day)}</td>
    <td class="${tone(change)}">${pct(change)}</td><td class="${tone(gap)}">${pct(gap,' pp')}</td>
    <td>${peLabel(r.pe)}</td>`:desk==='screener'?screenCells(r,i,state,screens[market],screenView):special()?monitorCells(desk,state,r,i):cells(mode(),r,i)}</tr>`;
  }).join('');
  $('table').hidden=!results.length;
  $('.scan-pager').hidden=results.length<=pageSize;
  $('.scan-pager span').textContent='Page '+(page+1)+' of '+Math.ceil(results.length/pageSize);
  $('[data-page="-1"]').disabled=!page;
  $('[data-page="1"]').disabled=first+pageSize>=results.length;
 }
 let deferred=false;
 el.showScan=()=>{if(deferred)refresh(false,false,page);};
 function refresh(reset=false,keepFields=false,requestedPage=0){
  const c=group(),b=c.breadth;
  $('.watch-message').textContent='';
  state=monitor.state(c,i);
  const screening=desk==='screener';
  const source=screening&&scope?c.rows.filter(r=>scope.tickers.has(r.ticker)):c.rows;
  const universe=screening?screenRows(source,state,screens[market],i):special()?monitorRows(desk,state,c,filter,search.value):narrow(c.rows,mode(),filter,i);
  results=selectStocks(universe,search.value,sort,ascending,i,special()?state:null);
  page=Math.max(0,Math.min(requestedPage,Math.ceil(results.length/pageSize)-1));
  if(reset||!results.includes(stock)){
   if(special())stock=search.value.trim()?results[0]:undefined;
   else stock=search.value.trim()||filter!=='all'?results[0]:results.find(r=>r.ticker===(market?'BBCA':'AAPL'))||results[0];
  }
  // Keep the transfer list current, but don't build charts, tables or
  // saved-screen controls in a hidden workspace on each signal change.
  deferred=!!(signals&&el.closest('[hidden]'));
  if(deferred){el.refreshSignals?.();return;}
  $('[data-scan-time]').textContent=(local?'Last scan':'Cloud scan')+' · '+stamp(at)+(Date.now()-Date.parse(at)>86400000?' · Over 24 hours ago':'');
  recheck.hidden=!special()&&!tool;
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
  for(const btn of el.querySelectorAll('button[data-desk]')){
   const active=desk===btn.dataset.desk;
   if(active&&btn.getAttribute('aria-pressed')!=='true')revealTab(btn);
   btn.setAttribute('aria-pressed',String(active));
  }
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
  $('[data-screen-tools]').hidden=!screening;
  $('[data-screen-transfer]').hidden=!special()||screening;
  $('[data-screen-back]').hidden=!back;
  for(const btn of el.querySelectorAll('[data-screen-view]'))btn.setAttribute('aria-pressed',btn.dataset.screenView===screenView);
  el.dataset.screenView=screenView;
  if(screening){
   if(!keepFields)panel.innerHTML=screenPanel(c,state,screens[market],saved(),draft().name,book().data.screens.length,i);
  }else panel.innerHTML=special()?monitorPanel(desk,state,c,filter,order):'';
  if(!special()&&desk!=='overview'){
   const s=c.metrics.scans[i];
   const context=desk==='scorecard'?count(basis==='yield'?c.financials.full[i]:s.full)+' stocks with all four ranks':desk==='risk'?count(s.risk)+' risk ranks':count(s.high)+' highs · '+count(s.low)+' lows';
   if(mode()==='activity')$('[data-coverage]').textContent=date(b.date)+' · '+count(c.activity.complete)+' of '+count(c.rows.length)+' stocks with market-activity ranks · 3 sessions and 3-month volume';
   else $('[data-coverage]').textContent+=' · '+context;
  }
  map.page=0;
  if(map.sector!=='all'&&!results.some(r=>(r.sector||'missing')===map.sector))map.sector='all';
  if(screening)screenSummary(panel,state,screens[market],results,c.rows.length);
  showStock();showTable();showResearch();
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
  back=null;scope=null;target=null;map.sector='all';map.page=0;
  market=next;
  const url=new URL(location.href);
  if(market)url.searchParams.set('exchange','IDX');else url.searchParams.delete('exchange');
  history.replaceState(history.state,'',url);
  if(special()){filter='all';sort=defaultSort();ascending=false;}
 }
 search.oninput=()=>{
  const before=market;
  const value=search.value.trim().toUpperCase();
  if(value.startsWith('IDX:')||value.endsWith('.JK'))setMarket(1);
  else if(value.startsWith('US:'))setMarket(0);
  filter='all';refresh(true,before===market);
 };
 function chooseDesk(next){
  desk=next;filter='all';sort=defaultSort();ascending=false;
  const url=new URL(location.href);
  if(desk==='overview')url.searchParams.delete('scan');else url.searchParams.set('scan',desk);
  if(desk==='scorecard'&&basis!=='yield')url.searchParams.set('basis',basis);else url.searchParams.delete('basis');
  history.replaceState(history.state,'',url);
 }
 function resetScreen(next,keepSearch=false){
  screens[market]=next;sort='expanded';ascending=false;screenView='factors';
  draft().name='';draft().loaded='';scope=null;
  if(!keepSearch)search.value='';
  refresh(true);
 }
 function openTool(next){
  tool=next;target=null;
  const url=new URL(location.href);
  if(next)url.searchParams.set('tool',next);else url.searchParams.delete('tool');
  history.replaceState(history.state,'',url);
 }
 function trackSource(){
  if(target)return target;
  const filters=desk==='screener'?ruleSummary(screens[market]):filter==='all'?'':filter;
  const description=[desks[desk].name,windows[i]+' sessions',filters,scope&&desk==='screener'?scope.name:'',
    search.value.trim()?'Search “'+search.value.trim()+'”':''].filter(Boolean).join(' · ');
  return {description,tickers:results.map(r=>r.ticker)};
 }
 let lastActions;
 function showResearch(){
  if(!enabled)return;
  const bar=$('.research-bar'),panel=$('#scan-research'),info=$('.research-scope');
  bar.hidden=false;
  const actions=researchBar(tool,books,market,!!signals);
  if(actions!==lastActions){bar.innerHTML=actions;lastActions=actions;revealTab(bar.querySelector('[aria-expanded=true]'));}
  panel.hidden=!tool;
  panel.innerHTML=Object.hasOwn(insights,tool)?insightPanel(tool,group(),i,state,results,stock,book(),map):
   researchPanel(tool,book(),group(),state,i,results,tool==='performance'?trackSource():null,draft().strategy);
  if(tool==='compare')bindPlot(panel,group(),book().data.picks,i);
  recheck.hidden=!special()&&!tool;
  const warning=$('.research-warning');
  warning.hidden=!book().warning;warning.textContent=book().warning;
  info.hidden=!scope||desk!=='screener';
  info.innerHTML=info.hidden?'':`<strong>${esc(scope.name)}</strong> · ${count(scope.tickers.size)} selected · ${count(group().rows.filter(r=>scope.tickers.has(r.ticker)).length)} available
    <button type="button" data-clear-scope>Show full market</button>`;
  $('[data-result-actions]').hidden=!special();
  $('[data-view-compare]').textContent='Compare ('+book().data.picks.length+'/5)';
  $('[data-track-results]').disabled=!results.length;
  const exportBtn=$('[data-export-scan-csv]');
  if(exportBtn)exportBtn.disabled=!results.length;
  const holdingsBtn=$('[data-holdings-scope]');
  if(holdingsBtn){
   const heldCount=portfolioHoldingsIndex()[group().market]?.size||0;
   holdingsBtn.textContent=heldCount?'My holdings ('+count(heldCount)+')':'My holdings';
   holdingsBtn.setAttribute('aria-pressed',String(!!scope?.holdings));
  }
  const compare=$('.scan-detail [data-add-compare]');
  if(compare)compare.textContent=book().data.picks.includes(stock.ticker)?'View comparison':'Compare';
 }
 const scrollResearch=()=>$('.research-bar').scrollIntoView({block:'start'});
 function selectRows(name,tickers,ticker){
  back=null;openTool('');chooseDesk('screener');search.value=ticker||'';
  screens[market]=screenDefaults();draft().name='';draft().loaded='';
  scope=tickers?{name,tickers:new Set(tickers)}:null;
  screenView='factors';sort='expanded';ascending=false;
  refresh(true);
  (ticker?detail:$('.research-scope')).scrollIntoView({block:'start'});
 }
 function loadScreen(s){
  back=null;openTool('');chooseDesk('screener');i=s.i;scope=null;
  draft().name=draft().loaded=s.name;screens[market]={...s.rules};
  search.value='';sort='expanded';ascending=false;screenView='factors';
  refresh(true);
  $('.monitor-panel').scrollIntoView({block:'start'});
 }
 function startTracking(){
  const {description,tickers}=trackSource();
  const message=book().track(draft().strategy.trim(),description,group(),tickers);
  if(!message){draft().strategy='';target=null;showResearch();}
  $('[data-research-status]').textContent=message||'Starting stocks recorded for '+group().market+'.';
  if(message)$('[data-run-name]').focus();
  else scrollResearch();
 }
 function prepareRun(name,description,tickers){
  openTool('performance');
  draft().strategy=name||'';
  if(tickers)target={description,tickers:[...tickers],fixed:true};
  showResearch();scrollResearch();
  $('[data-run-name]').focus({preventScroll:true});
 }
 function compareList(tickers){
  book().clear();
  for(const ticker of tickers.slice(0,5))book().toggle(ticker);
  openTool('compare');showTable();showResearch();scrollResearch();
 }
 function openThesisFor(r){
  if(!r)return;
  const seed=signalThesisSeed(group(),r,i,state);
  document.dispatchEvent(new CustomEvent('office:research-thesis',{detail:seed}));
 }
 function openPaperFor(r){
  if(!r)return;
  const c=group(),w=r.windows?.[i],sig=signalFor(r,i);
  document.dispatchEvent(new CustomEvent('office:paper-trade-draft',{detail:{
   market:c.market,currency:c.currency,ticker:r.ticker,name:r.name,asOf:c.breadth?.date||'',
   windowSessions:windows[i],vol:w?.vol,maxDD:w?.maxDD,consensus:sig.score,risk:w?.risk
  }}));
 }
 function researchAction(btn){
  const d=btn.dataset,c=group(),b=book(),{picks,screens:list,runs}=b.data;
  const message=$('.watch-message');
  const pickRows=tickers=>{
   const set=new Set(tickers);
   return c.rows.filter(r=>set.has(r.ticker));
  };
  if('testPreset' in d&&Object.hasOwn(models,d.testPreset)){
   if(d.testWindow!==undefined&&[0,1,2].includes(+d.testWindow)){i=+d.testWindow;refresh(true);}
   navigate('signals');el.refreshSignals('test',d.testPreset);
  }else if('signals' in d){
   navigate('signals');el.refreshSignals(true);
  }else if('modelScreen' in d||'applyModel' in d){
   const k=d.modelScreen??d.applyModel;
   if(!Object.hasOwn(models,k))return true;
   back=null;openTool('');chooseDesk('screener');resetScreen(screenDefaults(k));
   $('[data-model-screen="'+k+'"]').focus({preventScroll:true});
   $('.monitor-panel').scrollIntoView({block:'start'});
  }else if('clearModel' in d){
   screens[market].model='all';refresh(true);
  }else if('mapKey' in d||'mapSector' in d||'mapOrder' in d||'mapPage' in d){
   if(d.mapKey){map.key=d.mapKey;map.asc=['risk','pe'].includes(map.key);}
   if(d.mapSector)map.sector=map.sector===d.mapSector?'all':d.mapSector;
   if('mapOrder' in d)map.asc=!map.asc;
   map.page=d.mapPage?Math.max(0,map.page+Number(d.mapPage)):0;
   showResearch();
   if(d.mapPage||d.mapSector)$('#scan-research .strategy-head').scrollIntoView({block:'start'});
  }else if('mapCompare' in d||'mapTrack' in d){
   const tickers=mapRows(results,i,map).map(r=>r.ticker);
   if('mapCompare' in d)compareList(tickers);
   else prepareRun('Heatmap',trackSource().description+' · '+(map.sector==='all'?'All sectors':map.sector)+' · '+mapMetrics[map.key].label,tickers);
  }else if('report' in d){
   stock=results.find(r=>r.ticker===d.report);
   if(!stock)return true;
   page=Math.floor(results.indexOf(stock)/pageSize);
   openTool('report');showStock();showTable();showResearch();scrollResearch();
  }else if('regimeWindow' in d){
   i=+d.regimeWindow;refresh();
  }else if('insightView' in d){
   back=null;scope=null;openTool('');chooseDesk(d.insightView);search.value='';refresh(true);
  }else if('mapScreen' in d||'reportSector' in d){
   const r=stock||results[0];
   const sector='mapScreen' in d?map.sector:r.sector||'missing';
   const rules=desk==='screener'?{...screens[market]}:screenFromView(desk,filter,search.value);
   rules.sector=sector;
   const selection=!special()&&filter!=='all'?{name:trackSource().description,tickers:new Set(results.map(r=>r.ticker))}:scope;
   back=null;openTool('');chooseDesk('screener');
   if('reportSector' in d)resetScreen({...screenDefaults(),sector});
   else{
    screens[market]=rules;draft().name=draft().loaded='';scope=selection;
    screenView='factors';sort='expanded';refresh(true);
   }
   $('.monitor-panel').scrollIntoView({block:'start'});
  }else if('reportThesis' in d){
   const r=c.rows.find(row=>row.ticker===d.reportThesis)||stock;
   openThesisFor(r);
  }else if('reportPaper' in d){
   const r=c.rows.find(row=>row.ticker===d.reportPaper)||stock;
   openPaperFor(r);
  }else if('holdingsScope' in d){
   if(scope?.holdings){scope=null;refresh(true);return true;}
   const held=portfolioHoldingsIndex()[c.market]||new Map();
   if(!held.size){
    message.textContent='No open '+c.market+' holdings in your Paper or Real portfolios.';
    return true;
   }
   back=null;openTool('');chooseDesk('screener');
   scope={name:'My '+c.market+' holdings',tickers:new Set(held.keys()),holdings:true};
   refresh(true);
  }else if('exportScanCsv' in d){
   if(!results.length)return true;
   const slug=(desk==='screener'?'screener':desk)+'-'+c.market.toLowerCase()+'-'+windows[i]+'d-'+(c.breadth?.date||'scan');
   const csv=exportScanCsv(c,results,{desk,windowIndex:i,state,description:trackSource().description,scanAt:at});
   downloadCsvFile(csv,`longhand-${slug}.csv`);
   message.textContent='Exported '+count(results.length)+' '+c.market+' stocks to CSV.';
  }else if('reportDaily' in d){
   const r=stock||results[0];
   openTool('');back=null;scope=null;chooseDesk('changes');search.value=r.ticker;refresh(true);
  }else if('trackStock' in d){
   prepareRun(d.trackStock,d.trackStock+' · Stock report · '+windows[i]+' sessions',[d.trackStock]);
  }else if(d.research!==undefined||'closeResearch' in d||'manageScreens' in d){
   if('manageScreens' in d){openTool('alerts');showResearch();scrollResearch();return true;}
   openTool(tool===d.research?'':d.research||'');
   showResearch();showTable();scrollResearch();
  }else if('otherAlerts' in d){
   setMarket(1-market);search.value='';openTool('alerts');refresh(true);
  }else if('screenSave' in d){
   let name=draft().name.trim();
   if(!name){
    let n=1;
    while(list.some(s=>s.name.toLowerCase()==='screen '+n))n++;
    name='Screen '+n;
   }
   const error=b.save(name,screens[market],i,c,state,draft().loaded);
   if(error){message.textContent=error;return true;}
   draft().name=draft().loaded=name;
   refresh(false,false,page);
   message.textContent=name+' saved in '+c.market+' Screen alerts.'+(search.value.trim()||scope?' Search and temporary selections are excluded.':'');
  }else if('screenLoad' in d||'loadSaved' in d||'openSaved' in d){
   const s='screenLoad' in d?saved():list[d.loadSaved??d.openSaved];
   if(s)loadScreen(s);
  }else if('screenForget' in d||'removeScreen' in d){
   const s='screenForget' in d?saved():list[d.removeScreen];
   if(s){
    if(s.name===draft().loaded)draft().name=draft().loaded='';
    b.remove(s);refresh(false,false,page);
    message.textContent=s.name+' removed. Tracked strategies are unchanged.';
   }
  }else if('readScreen' in d||'muteScreen' in d){
   if('readScreen' in d)b.mark(list[d.readScreen]);else b.mute(list[d.muteScreen]);
   showResearch();
  }else if('entered' in d||'left' in d){
   const s=list[d.entered??d.left],key='entered' in d?'entered':'left';i=s.i;
   selectRows(s.name+' · '+key,changesFor(s)[key]);
  }else if('buildScreen' in d){
   openTool('');back=null;chooseDesk('screener');resetScreen(screenDefaults());
  }else if('clearScope' in d){
   scope=null;refresh(true);
  }else if('compareSaved' in d||'trackSaved' in d){
   const s=list[d.compareSaved??d.trackSaved];
   const rows=selectStocks(pickRows(s.last.tickers),'','expanded',false,s.i);
   const tickers=rows.map(r=>r.ticker);
   if('compareSaved' in d){i=s.i;refresh();compareList(tickers);}
   else prepareRun(s.name,windows[s.i]+' sessions · '+ruleSummary(s.rules),tickers);
  }else if('addCompare' in d||'viewCompare' in d){
   const error=d.addCompare&&!picks.includes(d.addCompare)?b.toggle(d.addCompare):'';
   openTool('compare');showTable();showResearch();scrollResearch();
   if(error)$('[data-research-status]').textContent=error;
  }else if('addResults' in d||'drop' in d||'clearPicks' in d){
   if('addResults' in d){
    for(const row of results){
     if(b.data.picks.length>=5)break;
     if(!b.data.picks.includes(row.ticker))b.toggle(row.ticker);
    }
   }else if('drop' in d)b.toggle(d.drop);else b.clear();
   showTable();showResearch();
  }else if('inspect' in d){
   selectRows('',null,d.inspect);
  }else if('showPicks' in d){
   selectRows('Comparison',picks);
  }else if('compareWatch' in d){
   if(monitor.watch.toggle(c.market,d.compareWatch))monitor.watch.visit(c);
   observe();refresh(false,true,page);
  }else if('trackPicks' in d){
   prepareRun('Comparison',windows[i]+' sessions · Comparison',picks.filter(t=>c.rows.some(r=>r.ticker===t)));
  }else if('trackResults' in d||'useResults' in d){
   prepareRun(desk==='screener'?draft().name:desks[desk].name);
  }else if('startRun' in d){
   startTracking();
  }else if('removeRun' in d){
   const run=runs[d.removeRun];
   if(window.confirm('Delete the tracking record for '+run.name+' from '+date(run.date)+'?')){
    b.remove(run);showResearch();
   }
  }else if('showRun' in d||'compareRun' in d){
   const run=runs[d.showRun??d.compareRun];
   if('showRun' in d)selectRows(run.name+' · '+date(run.date),run.tickers);
   else compareList(run.tickers);
  }else return false;
  return true;
 }
 $('#scan-research').oninput=e=>{
  if(e.target.hasAttribute('data-run-name'))draft().strategy=e.target.value;
 };
 $('tbody').onchange=e=>{
  const ticker=e.target.dataset.pick;
  if(!ticker)return;
  const error=book().toggle(ticker);
  e.target.checked=book().data.picks.includes(ticker);
  e.target.closest('label').outerHTML=compareChoice(ticker,book().data.picks);
  showResearch();
  $('.watch-message').textContent=error||'';
  $('[data-pick="'+ticker+'"]').focus({preventScroll:true});
 };
 $('.monitor-panel').oninput=e=>{
  const control=e.target,k=control.dataset.rule;
  if(control.hasAttribute('data-screen-name')){
   draft().name=control.value;
   $('[data-screen-save]').textContent=draft().name.trim()===draft().loaded&&draft().loaded?'Update screen':'Save screen';
   return;
  }
  if(desk!=='screener'||!Object.hasOwn(screens[market],k))return;
  screens[market][k]=control.value;
  if(k==='valuation'){
   if(['yield','pe'].includes(sort)){sort=control.value;ascending=sort==='pe';}
   refresh(true);
   $('[data-rule=valuation]').focus({preventScroll:true});
  }else refresh(true,true);
 };
 el.onsubmit=e=>{
  if(e.target.matches('[data-track-form]')){e.preventDefault();startTracking();return;}
  if(!e.target.matches('[data-watch-settings]'))return;
  e.preventDefault();
  const form=new FormData(e.target);
  if(!monitor.watch.configure({move:Number(form.get('move')),score:Number(form.get('score'))}))return;
  observe();refresh();
  $('.watch-settings summary').focus({preventScroll:true});
  $('.watch-message').textContent=monitor.watch.persistent?'Alert rules saved for both markets.':'Rules updated for this tab only.';
 };
 el.onclick=e=>{
  const btn=e.target.closest('button'),r=e.target.closest('[data-rank]');
  if(e.target.closest('.compare-choice'))return;
  if(btn&&researchAction(btn))return;
  if(btn?.dataset.quickWatch){
   const ticker=btn.dataset.quickWatch,c=group();
   const added=monitor.watch.toggle(c.market,ticker);
   if(added)monitor.watch.visit(c);
   observe();refresh(false,true,page);
   $('.watch-message').textContent=ticker+(added?' added to ':' removed from ')+c.market+' watchlist.'+(monitor.watch.persistent?'':' Changes apply to this tab only.');
   ($('[data-quick-watch="'+ticker+'"]')||$('tbody button')||search).focus({preventScroll:true});
  }else if(btn?.hasAttribute('data-to-screen')){
   const next=screenFromView(desk,filter,search.value);
   back=null;openTool('');chooseDesk('screener');resetScreen(next,true);
   $('.monitor-panel').scrollIntoView({block:'nearest'});
  }else if(btn?.dataset.screenOpen){
   back={search:search.value,ticker:stock.ticker,i,screenView,sort,ascending,page};
   chooseDesk(btn.dataset.screenOpen);
   if(desk==='sectors'){filter=stock.sector||'missing';search.value='';}
   else search.value=desk==='changes'?stock.ticker:'';
   refresh();
   $('.monitor-panel').scrollIntoView({block:'nearest'});
  }else if(btn?.hasAttribute('data-screen-back')&&back){
   chooseDesk('screener');
   ({i,screenView,sort,ascending,page}=back);search.value=back.search;
   stock=group().rows.find(row=>row.ticker===back.ticker);back=null;refresh(false,false,page);
   $('.monitor-panel').scrollIntoView({block:'nearest'});
  }else if(btn?.dataset.screenView){
   screenView=btn.dataset.screenView;
   sort=defaultSort();ascending=false;refresh(false,true);
  }else if(btn?.dataset.preset||btn?.hasAttribute('data-screen-reset')){
   resetScreen(screenDefaults(btn.dataset.preset));
   $(btn.dataset.preset?'[data-preset="'+btn.dataset.preset+'"]':'[data-screen-reset]').focus({preventScroll:true});
  }else if(r){
   stock=results[+r.dataset.rank];showStock();
   for(const row of el.querySelectorAll('[data-rank]')){
    row.toggleAttribute('data-selected',row===r);
    row.querySelector('button').setAttribute('aria-pressed',row===r);
   }
   if(tool==='report'){showResearch();scrollResearch();}
   else detail.scrollIntoView({block:'nearest'});
  }else if(btn===recheck){
   update(true);
  }else if(btn?.hasAttribute('data-copy-market')){
   const c=group(),tickers=savedMarketTickers(c.market,state.changes,monitor.watch);
   for(const ticker of tickers)monitor.watch.toggle(c.market,ticker);
   monitor.watch.visit(c);
   filter='all';search.value='';observe();refresh(true);
   $('.watch-message').textContent=tickers.length+' added from Markets. The original list is unchanged.';
  }else if(btn?.dataset.scanWatch){
   const ticker=btn.dataset.scanWatch,c=group();
   const added=monitor.watch.toggle(c.market,ticker);
   if(added)monitor.watch.visit(c);
   observe();refresh(false,false,desk==='screener'?page:0);
   $('.watch-message').textContent=ticker+(added?' added to ':' removed from ')+c.market+' watchlist.'+(monitor.watch.persistent?'':' Changes apply to this tab only.');
   ($('.scan-detail [data-scan-watch]')||search).focus({preventScroll:true});
  }else if(btn?.dataset.mark){
   monitor.watch.markRead(group(),i,state.changes,btn.dataset.mark==='one'?stock.ticker:undefined);
   observe();refresh();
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
   back=null;scope=null;target=null;chooseDesk(btn.dataset.desk);
   if(desk==='watchlist'||desk==='screener')search.value='';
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
   ascending=sort===key?!ascending:['ticker','pe','worst'].includes(key)||desk==='screener'&&key==='risk';
   sort=key;refresh(false,true);
   $('[data-sort="'+key+'"]').focus({preventScroll:true});
  }else if(btn?.dataset.page){
   page+=+btn.dataset.page;showTable();
   $('.scan-list').scrollIntoView({block:'start'});
  }
 };
 if(signals&&enabled){
  const read=()=>({g:group(),stamp:at,i,state,book:book(),results,desk:desks[desk].name,description:desk==='screener'?ruleSummary(screens[market])||desks[desk].name:desks[desk].name});
  el.refreshSignals=mountSignals(signals,read,(action,r,rows,description,model,signalMode)=>{
   if(action==='market'){setMarket(r==='IDX'?1:0);search.value='';refresh(true);return;}
   if(action==='window'){i=r;refresh(true);return;}
   if(action==='watch'){researchAction({dataset:{compareWatch:r.ticker}});return;}
   if(action==='thesis'){openThesisFor(r);return;}
   if(action==='paper'){openPaperFor(r);return;}
   if(action==='export-csv'){
    if(!rows.length)return;
    const c=group();
    const csv=exportSignalsCsv(c,rows,{mode:signalMode,windowIndex:i,state,description,scanAt:at});
    downloadCsvFile(csv,`longhand-signals-${signalMode}-${c.market.toLowerCase()}-${windows[i]}d-${c.breadth?.date||'scan'}.csv`);
    return;
   }
   navigate('intelligence');
   const tickers=rows.map(x=>x.ticker);
   if(action==='model')researchAction({dataset:{applyModel:model}});
   if(action==='presets'){
    back=null;openTool('');chooseDesk('screener');resetScreen(screenDefaults());
    $('.signal-presets').open=true;$('.model-start').scrollIntoView({block:'center'});
   }
   if(action==='screen'||action==='heatmap')selectRows(description,tickers);
   if(action==='report')selectRows('',null,r.ticker);
   if(['report','regime','heatmap'].includes(action)){
    if(action==='heatmap'){map.sector='all';map.key=signalMode==='strength'?'peer':signalMode;map.asc=false;}
    openTool(action);showResearch();showTable();scrollResearch();
   }
   if(action==='compare')compareList(tickers);
   if(action==='add')researchAction({dataset:{addCompare:r.ticker}});
   if(action==='track')prepareRun('Stock Signals',description,tickers);
   if(action==='daily'||action==='sector'){
    back=null;scope=null;openTool('');chooseDesk(action==='daily'?'changes':'sectors');
    filter=action==='sector'?r.sector:'all';search.value=action==='daily'?r.ticker:'';
    refresh(true);$('.monitor-panel').scrollIntoView({block:'start'});
   }
  });
 }else if(signals)signals.textContent='Signals need a scan with published ranks.';
 el.applyScanIntent=intent=>{
  if(!intent)return;
  const targetMarket=intent.market==='IDX'?1:0;
  if(targetMarket!==market)setMarket(targetMarket);
  if([0,1,2].includes(intent.windowIndex))i=intent.windowIndex;
  if(intent.view==='report'&&intent.ticker){
   back=null;scope=null;chooseDesk('screener');search.value=intent.ticker;openTool('report');refresh(true);
   scrollResearch();
  }else if(intent.view==='holdings'){
   refresh(true);
   el.refreshSignals?.('holdings');
  }else if(intent.view==='signals'&&intent.ticker){
   refresh(true);
   el.refreshSignals?.({ticker:intent.ticker});
  }
 };
 refresh(true);
 // Only refresh an active research workspace. Never send symbols or filters.
 let lastCheck=Date.now();
 const timer=setInterval(()=>{
  if(!el.isConnected){clearInterval(timer);return;}
  if(document.hidden||(!el.getClientRects().length&&!signals?.getClientRects().length)||Date.now()-lastCheck<3600000||
     !groups.some((g,j)=>monitor.watch.tickers(g.market).length||books[j].data.screens.length||
      books[j].data.runs.some(r=>r.anchor.sessions<60))||$('.watch-settings[open]')||
      el.contains(document.activeElement)&&document.activeElement.matches('input,select'))return;
  lastCheck=Date.now();
  update();
 },60000);
}
