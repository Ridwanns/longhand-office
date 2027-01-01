import {contextMarkup,drawComparison,peLabel} from './market-intelligence.js';
import {validDate} from './quant-contract.js';

const windows=[5,20,60],pageSize=15;
const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const count=n=>n.toLocaleString('en-US');
const stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
const date=t=>new Date(t+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const tone=x=>x>0?'mi-up':x<0?'mi-down':'';
const pct=(v,unit='%')=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+unit:'—';
const metric=(row,key,i)=>key==='return'?row.returns[i]?.[0]:key==='spread'?row.returns[i]?.[1]:row[key];
export function selectStocks(rows,search,key,ascending,i){
 const term=search.trim().toUpperCase().replace(/^(US|IDX):/,'').replace(/\.JK$/,'').replace(/^([A-Z]{1,6})\.([A-Z])$/,'$1-$2');
 const filtered=rows.filter(r=>!term||r.ticker.includes(term)||r.name.toUpperCase().includes(term));
 return filtered.sort((a,b)=>{
  const match=Number(b.ticker===term)-Number(a.ticker===term);
  if(match)return match;
  const left=metric(a,key,i),right=metric(b,key,i);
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
     c.breadth?.universe!==c.rows.length||c.breadth.date!==c.history.at(-1).date||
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
 }
 return data;
}

function spark(row,i){
 if(!row.returns[i])return '—';
 const h=windows[i],values=row.path.slice(-h-1),low=Math.min(...values),range=Math.max(...values)-low;
 const points=values.map((v,j)=>(j/h*96).toFixed(1)+','+(range?24-22*(v-low)/range:13).toFixed(1)).join(' ');
 return `<svg class="scan-spark ${tone(row.returns[i][0])}" viewBox="0 0 96 26" aria-hidden="true"><polyline points="${points}"/></svg>`;
}

export async function mountScan(el){
 const response=await fetch(new URL('./data/market-scan.json',import.meta.url),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(90000)});
 if(!response.ok)throw Error('No market scan.');
 const {at,publishedAt,groups}=verifyScan(await response.json());
 if(!el.isConnected)return;
 const local=['127.0.0.1','localhost'].includes(location.hostname);
 let market=0,i=1,sort='spread',ascending=false,page=0,stock,results;
 const $=s=>el.querySelector(s);
 el.innerHTML=`<div class="scan-bar">
   <div class="scan-switch" role="group" aria-label="Equity market">${groups.map((g,j)=>`<button type="button" data-scan-market="${j}">${g.market} <span>${count(g.rows.length)}</span></button>`).join('')}</div>
   <label class="scan-search"><span>Find a stock</span><input type="search" placeholder="Ticker or company" autocomplete="off" maxlength="100"></label>
   <div class="scan-switch" role="group" aria-label="Momentum window">${windows.map((h,j)=>`<button type="button" data-scan-window="${j}">${h}<span> sessions</span></button>`).join('')}</div>
  </div>
  <div class="scan-stamp"><span data-coverage></span><span>${local?'Last scan':'Cloud scan'} · ${stamp(at)}${Date.now()-Date.parse(at)>86400000?' · Over 24 hours ago':''}</span></div>
  <section class="scan-detail" aria-label="Selected stock"></section>
  <div class="scan-list">
   <div class="scan-meta"><strong data-matches role="status"></strong><span>Select a stock to inspect its chart</span></div>
   <table aria-label="Stock comparisons"><thead></thead><tbody></tbody></table>
   <div class="scan-pager"><button type="button" data-page="-1">Previous</button><span></span><button type="button" data-page="1">Next</button></div>
  </div>
  <details class="scan-notes"><summary>Sources and coverage</summary><div></div></details>`;
 const search=$('input'),detail=$('.scan-detail');
 const group=()=>groups[market],benchmark=()=>market?'IDX Composite':'S&P 500';
 function showStock(){
  const c=group();
  if(!stock){
   detail.innerHTML='<p>No matching stocks. Try another ticker or company, or switch markets.</p>';
   return;
  }
  const {ticker,name,path,pe,day,retrievedAt,earningsAt}=stock;
  const instrument={ticker,market:c.market,currency:c.currency};
  const rows=path.map((price,j)=>({price,date:c.history.at(j-path.length).date}));
  const study={instrument,series:{basis:'adjusted',symbol:ticker,currency:c.currency,rows}};
  detail.innerHTML=`<div class="scan-identity"><h3>${esc(ticker)}</h3><span>${esc(name)}</span>
   <strong class="${tone(day)}">${pct(day)} <small>1 day</small></strong></div>
   <div class="mi-body"><div class="mi-chart" aria-label="${esc(ticker)} relative momentum"></div>${contextMarkup(study,c,pe)}</div>
   <div class="scan-source">${retrievedAt?(stock.source==='trading'?'Trading Lab history published ':stock.source==='archive'?'Archived Yahoo history retrieved ':'History retrieved ')+stamp(retrievedAt):'No matching completed history'}${earningsAt?' · Earnings retrieved '+stamp(earningsAt):''}</div>`;
  drawComparison($('.mi-chart'),study,c,windows[i],true);
 }
 function showTable(){
  const first=page*pageSize,visible=results.slice(first,first+pageSize),h=windows[i];
  $('[data-matches]').textContent=results.length?count(first+1)+'–'+count(first+visible.length)+' of '+count(results.length)+' stocks':'0 stocks';
  const cols=[['ticker','Stock'],['','Trend'],['day','1 day'],['return',h+' sessions'],['spread','vs '+benchmark()],['pe','P/E']];
  $('thead').innerHTML='<tr>'+cols.map(([k,title])=>`<th scope="col" ${k===sort?'aria-sort="'+(ascending?'ascending':'descending')+'"':''}>${k?`<button type="button" data-sort="${k}">${title}${k===sort?(ascending?' ↑':' ↓'):''}</button>`:title}</th>`).join('')+'</tr>';
  $('tbody').innerHTML=visible.map((r,j)=>{
   const [change,gap]=r.returns[i]||[];
   return `<tr data-rank="${j+first}" ${stock===r?'data-selected':''}>
    <th scope="row"><button type="button" aria-pressed="${stock===r}" title="${esc(r.name)}"><b>${esc(r.ticker)}</b><span>${esc(r.name)}</span></button></th>
    <td>${spark(r,i)}</td><td class="${tone(r.day)}">${pct(r.day)}</td>
    <td class="${tone(change)}">${pct(change)}</td><td class="${tone(gap)}">${pct(gap,' pp')}</td>
    <td>${peLabel(r.pe)}</td></tr>`;
  }).join('');
  $('table').hidden=!results.length;
  $('.scan-pager').hidden=results.length<=pageSize;
  $('.scan-pager span').textContent='Page '+(page+1)+' of '+Math.ceil(results.length/pageSize);
  $('[data-page="-1"]').disabled=!page;
  $('[data-page="1"]').disabled=first+pageSize>=results.length;
 }
 function refresh(reset=false){
  const c=group(),b=c.breadth;
  for(const btn of el.querySelectorAll('[data-scan-market]'))btn.setAttribute('aria-pressed',+btn.dataset.scanMarket===market);
  for(const btn of el.querySelectorAll('[data-scan-window]'))btn.setAttribute('aria-pressed',+btn.dataset.scanWindow===i);
  $('[data-coverage]').textContent=date(b.date)+' · '+count(c.coverage[i])+' of '+count(c.rows.length)+' matched over '+windows[i]+' sessions';
  results=selectStocks(c.rows,search.value,sort,ascending,i);
  page=0;
  if(reset||!results.includes(stock))stock=search.value.trim()?results[0]:c.rows.find(r=>r.ticker===(market?'BBCA':'AAPL'))||results[0];
  showStock();showTable();
  $('.scan-notes div').innerHTML=`<p>The cloud checks all 5,798 registered US stocks and the published IDX equity directory with each scheduled Office release. The catalogue and fundamentals were published ${stamp(publishedAt)}. Each market uses its own completed date.</p>
   <p>A missing or short chart can use a previously verified Yahoo history for exactly the same closing date. Yahoo Finance adjusted returns are compared with the ${benchmark()} price index, which excludes dividends. The difference is in percentage points (pp). A dash means that a matching window or input was unavailable. Missing values are excluded from comparisons and sort last.</p>
   <p>One-day moves and breadth use raw closes on ${date(b.reference)} and ${date(b.date)}. Trailing P/E uses the same-day published quote and positive earnings in ${c.currency}. The median covers ${count(c.count)} eligible stocks.</p>
   <p>${market?'BPS reports Indonesian GDP and CPI.':'US GDP and seasonally adjusted CPI come from BEA and BLS via FRED.'} Growth and inflation are year over year. This scan does not change the <a href="#quant/view/validation">forward test</a>.</p>`;
 }
 search.oninput=()=>{
  const value=search.value.trim().toUpperCase();
  if(value.startsWith('IDX:')||value.endsWith('.JK'))market=1;
  else if(value.startsWith('US:'))market=0;
  refresh(true);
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
  }else if(btn?.hasAttribute('data-scan-market')){
   market=+btn.dataset.scanMarket;search.value='';refresh(true);
  }else if(btn?.hasAttribute('data-scan-window')){
   i=+btn.dataset.scanWindow;refresh();
  }else if(btn?.dataset.sort){
   const key=btn.dataset.sort;
   ascending=sort===key?!ascending:key==='ticker'||key==='pe';
   sort=key;refresh();
   $('[data-sort="'+key+'"]').focus({preventScroll:true});
  }else if(btn?.dataset.page){
   page+=+btn.dataset.page;showTable();
   $('.scan-list').scrollIntoView({block:'start'});
  }
 };
 refresh(true);
}
