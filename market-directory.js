// The public archive is read independently of the user's local watchlists.
const ticker=/^[A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI|WI))?$/;
const currency={US:'USD',IDX:'IDR'};
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:7});
const files=new Map();
async function readJson(file){
 const r=await fetch(new URL('./data/'+file+'.json',import.meta.url),{credentials:'omit',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Public file unavailable');
 return r.json();
}
function once(file,transform){
 if(!files.has(file))files.set(file,readJson(file).then(transform).catch(err=>{files.delete(file);throw err;}));
 return files.get(file);
}
export function snapshot(){return once('market',data=>data);}

export function directory(data){
 const rows=[];
 for(const [key,item] of Object.entries({...data?.quotes,...data?.supplement?.prices})){
  const [region,symbol]=key.split(':'),market=region.toUpperCase(),q=item?.quote;
  if(!['US','IDX'].includes(market)||!ticker.test(symbol)||key!==region+':'+symbol)continue;
  if(!q||q.symbol!==symbol||q.market!==market||q.currency!==currency[market]||!Number.isFinite(q.price)||q.price<=0||!q.marketDate)continue;
  const series=data?.supplement?.charts?.[key];
  rows.push(series?{...q,series,archived:!!item.archived,publication:data.supplement.publishedAt}:q);
 }
 return rows.sort((a,b)=>a.symbol.localeCompare(b.symbol,'en'));
}

export function completeBars(series,symbol,market){
 if(!ticker.test(symbol)||!['US','IDX'].includes(market)||series?.metadata?.ticker!==symbol||
  series.metadata.market!==market||series.metadata.currency!==currency[market]||!Array.isArray(series.rows))return [];
 const rows=series.rows.filter(r=>r?.complete===true&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&
  [r.open,r.high,r.low,r.rawClose].every(n=>Number.isFinite(n)&&n>0)&&
  r.low<=Math.min(r.rawClose,r.open)&&r.high>=Math.max(r.rawClose,r.open));
 return rows.some((r,i)=>i&&r.date<=rows[i-1].date)?[]:rows;
}

export async function chartSeries(id,publication){
 const feed=await once('series-recovery',data=>data);
 if(feed.version!==1||publication&&publication!==feed.generatedAt){
  files.delete('series-recovery');files.delete('market');
  throw Error('Chart publication changed');
 }
 return feed.series[id];
}

export function priceBars(series){
 return series.points.map(([date,rawClose,open,high,low,volume])=>({date,rawClose,open,high,low,volume}));
}

export async function listingHistory(symbol){
 if(!/^[A-Z]{4}$/.test(symbol))return;
 const market=await snapshot(),q=market.supplement?.listings?.[symbol],row=market.quotes?.['idx:'+symbol]?.quote;
 if(q?.symbol===symbol&&q.market==='IDX'&&q.provider==='yahoo'&&q.currency==='IDR'&&q.sourceUrl===row?.sourceUrl&&
    q.price===row?.price&&q.marketDate===row?.marketDate&&q.history?.length>1)return q;
}
export async function historyFor(q){
 const id=q.market+'-'+q.symbol;
 if(!['US','IDX'].includes(q.market)||!ticker.test(q.symbol))return [];
 const known=await once('manifest',m=>new Set(m.histories.map(r=>r.market+'-'+r.ticker)));
 if(!known.has(id))return [];
 const bars=completeBars(await readJson('history/'+id),q.symbol,q.market);
 if(q.market==='IDX'&&bars.length<2){
  const listing=await listingHistory(q.symbol);
  if(listing)return listing.history.map(o=>({date:o.date,rawClose:o.close}));
 }
 return bars;
}

export function mountDirectory(aside,choose){
 const search=aside.querySelector('input'),list=aside.querySelector('.fund-list'),status=aside.querySelector('[role=status]');
 const tabs=aside.querySelector('.market-scope'),results=aside.querySelector('.stock-list');
 const more=aside.querySelector('[data-more-stocks]');
 let scope='funds',rows=null,indices=null,limit=40,active=null;
 function show(){
  const term=search.value.trim().toLowerCase();
  const funds=scope==='funds';
  list.hidden=!funds;results.hidden=funds;more.hidden=true;
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.scope===scope));
  search.placeholder=funds?'Search region or ETF':scope==='Index'?'Search index or market':'Search ticker or company';
  aside.querySelector('.fund-key span:last-child').textContent=scope==='Index'?'Move':'1D';
  search.setAttribute('aria-label',search.placeholder);
  if(funds){
   let matches=0;
   for(const row of list.children){
    row.hidden=!row.dataset.key.includes(term);
    if(!row.hidden)matches++;
   }
   status.textContent=matches?'':'No matching ETFs';
   return;
  }
  results.replaceChildren();
  if(scope==='Index'&&!indices){
   status.textContent='Loading indices…';
   once('world-indices',items=>items.filter(i=>Array.isArray(i.history)&&i.history.length>=2).map(q=>{
    const prior=q.history.at(-2)[1];
    return {...q,market:'Index',marketDate:q.date,change:{percent:100*(q.price/prior-1)}};
   })).then(data=>{indices=data;if(scope==='Index')show()}).catch(()=>{
    if(scope==='Index')status.textContent='Select Indices to retry.';
   });
   return;
  }
  if(scope!=='Index'&&!rows){
   status.textContent='Loading published prices…';
   snapshot().then(data=>{rows=directory(data);show();}).catch(()=>{
    if(scope!=='funds')status.textContent='Prices unavailable. Select the market to retry.';
   });
   return;
  }
  const matches=(scope==='Index'?indices:rows).filter(q=>q.market===scope&&(q.symbol+' '+(q.name||'')+' '+(q.country||'')).toLowerCase().includes(term));
  if(term)matches.sort((a,b)=>Number(b.symbol===term.toUpperCase())-Number(a.symbol===term.toUpperCase()));
  status.textContent=matches.length?number.format(matches.length)+(matches.length===1?' match · ':' matches · ')+(scope==='Index'?'local index levels':currency[scope]):'No matching tickers';
  more.hidden=matches.length<=limit;
  for(const q of matches.slice(0,limit)){
   const b=document.createElement('button'),move=q.change?.percent;
   b.type='button';b.dataset.ticker=q.symbol;
   b.innerHTML='<span><b></b><small></small></span><span></span><span></span>';
   b.querySelector('b').textContent=scope==='Index'?q.country+' · '+q.symbol:q.symbol;
   b.querySelector('small').textContent=(q.archived?'Archive · ':'')+(q.name||q.exchange||q.symbol);
   b.title=(q.name||q.symbol)+' · '+q.marketDate+' · '+(scope==='Index'?'Index points':q.currency);
   b.children[1].textContent=number.format(q.price);
   b.children[2].textContent=Number.isFinite(move)?(move>0?'+':'')+move.toFixed(2)+'%':'—';
   b.children[2].className=move>0?'positive':move<0?'negative':'';
   b.setAttribute('aria-pressed',String(active===q));
   b.onclick=()=>{mark(q);choose(q);};
   results.append(b);
  }
 }
 function mark(q){
  active=q;
  for(const b of results.children)b.setAttribute('aria-pressed',String(q?.market===scope&&b.dataset.ticker===q.symbol));
 }
 tabs.onclick=e=>{
  const id=e.target.dataset.scope;if(!id)return;
  scope=id;limit=40;search.value='';show();
 };
 search.oninput=()=>{limit=40;show();};
 more.onclick=()=>{limit+=40;show();};
 return {
  clear:()=>mark(null),
  open:async symbol=>{
   rows??=directory(await snapshot());
   const q=rows.find(row=>row.market==='US'&&row.symbol===symbol);
   if(!q)return;
   scope='US';search.value=symbol;limit=40;active=q;show();choose(q);
  }
 };
}
