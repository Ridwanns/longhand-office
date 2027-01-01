import {validDate} from './quant-contract.js';
import {materialGap} from './quant-history.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(x,d=2)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=x=>(x>0?'+':'')+number(x)+'%';
const positive=x=>Number.isFinite(x)&&x>0;
export const peLabel=x=>!positive(x)?'—':x<.05?'&lt;0.1×':number(x,1)+'×';
const windows=[5,20,60];
const label=market=>market==='IDX'?'IDX Composite':'S&P 500';
const tone=x=>x>0?'mi-up':x<0?'mi-down':'';
const fmt=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});

// Use an identical close on every date. Never bridge a missing stock or index
// observation by selecting a more convenient pair of endpoints.
export function relativeWindow(study,context,h){
 const {market,ticker,currency}=study.instrument,series=study.series;
 if((h!==3&&!windows.includes(h))||market!==context.market||currency!==context.currency||
    context.index!==(market==='IDX'?'^JKSE':'^GSPC')||series?.basis!=='adjusted'||
    series.symbol!==ticker||series.currency!==currency||!Array.isArray(series.rows))return null;
 const stock=series.rows.slice(-h-1);
 if(stock.length!==h+1)return null;
 const index=context.history.filter(r=>r.date<=stock.at(-1).date).slice(-h-1);
 if(index.length!==stock.length)return null;
 const points=[];
 for(const [i,r] of stock.entries()){
  if(!validDate(r.date)||r.date!==index[i].date||!positive(r.price)||!positive(index[i].close)||
     i&&(r.date<=stock[i-1].date||materialGap(market,stock[i-1].date,r.date)))return null;
  const change=100*(r.price/stock[0].price-1),benchmark=100*(index[i].close/index[0].close-1);
  if(!Number.isFinite(change)||!Number.isFinite(benchmark))return null;
  points.push({date:r.date,stock:change,index:benchmark,spread:change-benchmark});
 }
 return points;
}

export function drawComparison(el,study,context,h,scan=false){
 const points=relativeWindow(study,context,h),ticker=esc(study.instrument.ticker),index=label(context.market);
 if(!points){
  el.innerHTML='<p>Comparison unavailable. This window needs '+(h+1)+' matching stock and index closes. '+(scan?'Try a shorter window or another stock.':'Try a shorter window or refresh the study.')+'</p>';
  return;
 }
 const end=points.at(-1),values=points.flatMap(p=>[p.stock,p.index]);
 const low=Math.min(...values),high=Math.max(...values),span=high-low||1;
 const x=i=>600*i/h,y=v=>high===low?75:10+130*(high-v)/span;
 const path=key=>points.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(p[key]).toFixed(2)).join('');
 const gap=Math.abs(end.spread);
 const result=gap<.005?'was within 0.01 pp of':(end.spread>0?'led':'trailed');
 el.innerHTML=`<p class="mi-lead">${ticker} ${result} ${index}${gap<.005?'':' by '+number(gap)+' pp'} over ${h} sessions.</p>
  <div class="mi-readings"><span>${ticker} <b data-stock></b></span><span>${index} <b data-index></b></span><time></time></div>
  <div class="mi-plot" role="slider" tabindex="0" aria-label="Inspect cumulative returns by session" aria-valuemin="0" aria-valuemax="${h}">
   <svg viewBox="0 0 600 150" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 ${y(0)}H600" class="mi-zero"/>
    <path d="${path('index')}" class="mi-index"/>
    <path d="${path('stock')}" class="mi-stock"/>
    <line y1="0" y2="150"/><circle r="4" class="mi-index"/><circle r="4" class="mi-stock"/>
   </svg>
  </div>
  <div class="mi-axis"><span>${fmt(points[0].date)}</span><span>${fmt(end.date)}</span></div>`;
 const plot=el.querySelector('.mi-plot'),marker=plot.querySelector('line');
 let cursor=h;
 const inspect=i=>{
  cursor=Math.min(h,Math.max(0,i));
  const p=points[cursor],date=fmt(p.date);
  for(const k of ['stock','index']){
   el.querySelector('[data-'+k+']').textContent=pct(p[k]);
   const dot=plot.querySelector('circle.mi-'+k);
   dot.setAttribute('cx',x(cursor));dot.setAttribute('cy',y(p[k]));
  }
  for(const attr of ['x1','x2'])marker.setAttribute(attr,x(cursor));
  el.querySelector('time').textContent=date;
  plot.setAttribute('aria-valuenow',cursor);
  plot.setAttribute('aria-valuetext',date+', '+study.instrument.ticker+' '+pct(p.stock)+', '+index+' '+pct(p.index));
 };
 const move=e=>{
  const rect=plot.getBoundingClientRect();
  if(rect.width)inspect(Math.round((e.clientX-rect.left)/rect.width*h));
 };
 plot.onpointermove=move;
 plot.onpointerdown=move;
 plot.onpointerleave=e=>{if(e.pointerType==='mouse')inspect(h);};
 plot.onkeydown=e=>{
  const steps={ArrowLeft:cursor-1,ArrowDown:cursor-1,ArrowRight:cursor+1,ArrowUp:cursor+1,Home:0,End:h};
  if(Object.hasOwn(steps,e.key)){e.preventDefault();inspect(steps[e.key]);}
 };
 inspect(h);
}

export function contextMarkup(study,c,computed){
 const {ticker}=study.instrument,b=c.breadth,n=b.up+b.down+b.flat;
 const q=study.quote,f=c.multiples&&Object.hasOwn(c.multiples,ticker)?c.multiples[ticker]:null;
 const valid=f&&q?.market===c.market&&q.symbol===ticker&&q.currency===c.currency&&q.marketDate===b.date&&
  q.price===f.price&&positive(f.eps)&&positive(f.pe)&&Math.abs(q.price/f.eps-f.pe)<1e-8;
 const multiple=computed===undefined?(valid?f.pe:null):computed;
 const breadth=validDate(b.date)&&validDate(b.reference)&&b.reference<b.date&&n>0&&n<=b.universe&&
  [b.up,b.flat,b.down,b.universe].every(v=>Number.isSafeInteger(v)&&v>=0);
 const meter=breadth?`<div class="mi-fact"><div>Market breadth <strong class="${tone(b.up-b.down)}">${number(100*Math.max(b.up,b.down)/n,1)}% ${b.up>=b.down?'up':'down'}</strong></div>
  <svg viewBox="0 0 ${n} 6" preserveAspectRatio="none" role="img" aria-label="${b.up} rising, ${b.flat} flat, ${b.down} falling">
   <rect width="${b.up}" height="6" class="mi-up"/><rect x="${b.up}" width="${b.flat}" height="6"/>
   <rect x="${b.up+b.flat}" width="${b.down}" height="6" class="mi-down"/></svg>
  <small>${number(b.up,0)} up · ${number(b.flat,0)} flat · ${number(b.down,0)} down · ${fmt(b.date)}</small></div>`:
  '<div class="mi-fact">Breadth unavailable. No common quote and reference dates.</div>';
 const pe=`<div class="mi-fact"><div>Trailing P/E <strong>${positive(multiple)?peLabel(multiple):'Unavailable'}</strong></div>
  <small>${positive(multiple)&&positive(c.median)?'Market median '+number(c.median,1)+'× across '+number(c.count,0)+' stocks · '+fmt(b.date):'Requires a matching quote and positive earnings in '+esc(c.currency)+'.'}</small></div>`;
 const macro=c.indicators.map(({key,latest,prior,retained})=>{
  const title=key==='gdp'?'Real GDP growth':'CPI inflation';
  const change=Number.isFinite(prior?.value)&&Number.isFinite(latest?.value)?latest.value-prior.value:null;
  return `<div class="mi-fact"><div>${title} <strong>${Number.isFinite(latest?.value)?number(latest.value)+'%':'Unavailable'}</strong></div>
   <small>${latest?esc(latest.period)+' YoY'+(change===null?'':' · '+(change>0?'+':'')+number(change)+' pp since '+esc(prior.period))+(retained?' · retained':''):'No reported or derived reading.'}</small></div>`;
 }).join('');
 return `<div class="mi-context">${meter}${pe}${macro}</div>`;
}

function notes(study,c,publishedAt){
 const b=c.breadth,n=b.up+b.down+b.flat;
 const f=c.multiples[study.instrument.ticker];
 const observed=t=>Number.isFinite(Date.parse(t))?fmt(new Date(t).toISOString().slice(0,10)):'unavailable';
 return `<details><summary>Sources and coverage</summary>
  <p>Yahoo Finance publication of ${observed(publishedAt)}. The solid line uses adjusted stock closes. The dashed line uses the ${label(c.market)} price index, which excludes dividends. Both start at zero. Index history retrieved ${observed(c.indexRetrievedAt)}${c.retained?' (retained)':''}. Differences are in percentage points (pp).</p>
  <p>Breadth is a sentiment proxy. It counts equal-weight moves from the previous close${validDate(b.reference)?' on '+fmt(b.reference):''} for ${number(n,0)} of ${number(b.universe,0)} covered equities with common dates. It does not measure investor opinions.</p>
  <p>Trailing P/E divides the published price by positive trailing 12-month earnings per share in the same currency. The median covers qualifying equities across sectors.${f&&positive(f.eps)?' Yahoo earnings retrieved '+observed(f.retrievedAt)+'.':''}</p>
  <p>${c.market==='US'?'US growth and seasonally adjusted CPI are derived from BEA and BLS data via FRED.':'Indonesian growth and headline inflation are reported by BPS.'} Readings are year over year and can lag prices. ${c.indicators.map(i=>(i.key==='gdp'?'GDP':'CPI')+' retrieved '+observed(i.retrievedAt)).join(' · ')}.</p>
  <p>Context only. These readings do not enter the forecasts or their scores.</p></details>`;
}

let request;
function snapshot(publication){
 if(request?.publication!==publication||Date.now()-request.time>300000){
  const promise=fetch(new URL('./data/market-intelligence.json',import.meta.url),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(18000)})
   .then(async r=>{
    if(!r.ok)throw Error('Unavailable context');
    const data=await r.json();
    if(data?.version!==1||data.publishedAt!==publication)throw Error('Publication changed');
    return data;
   });
  request={publication,time:Date.now(),promise};
  promise.catch(()=>{if(request?.promise===promise)request=null;});
 }
 return request.promise;
}

export async function mountIntelligence(el,study){
 const {market,currency,ticker}=study.instrument;
 try{
  const data=await snapshot(study.publishedAt),c=data[market];
  if(!el.isConnected)return;
  if(c?.market!==market||c.currency!==currency||c.index!==(market==='US'?'^GSPC':'^JKSE'))throw Error('Mismatched market');
  el.innerHTML=`<div class="mi-heading"><h3>Market intelligence</h3>
   <div role="group" aria-label="Momentum window">${windows.map(h=>`<button type="button" aria-pressed="${h===20}" data-mi-window="${h}">${h} sessions</button>`).join('')}</div></div>
   <div class="mi-body"><div class="mi-chart" aria-label="${esc(ticker)} relative momentum"></div>${contextMarkup(study,c)}</div>
   ${notes(study,c,data.publishedAt)}
   <a class="mi-browse" data-scan-stock="${esc(market+':'+ticker)}" href="#quant/view/intelligence">Explore Market Intelligence across US and IDX stocks →</a>`;
  const select=h=>{
   for(const b of el.querySelectorAll('[data-mi-window]'))b.setAttribute('aria-pressed',String(+b.dataset.miWindow===h));
   drawComparison(el.querySelector('.mi-chart'),study,c,h);
  };
  for(const b of el.querySelectorAll('[data-mi-window]'))b.onclick=()=>select(+b.dataset.miWindow);
  select(20);
 }catch{
  if(el.isConnected)el.textContent='Market intelligence unavailable for this publication. Refresh the instrument to check for matching data.';
 }
}
