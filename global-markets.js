import {probe,setReading} from './office-trace.js';
import {completeBars,mountDirectory,historyFor,chartSeries,priceBars} from './market-directory.js';
// Daily bars from the public Longhand snapshot. ETF prices are in USD. They
// are not local index levels, exchange returns or streaming quotes.
export const funds=[
 ['ACWI','Global'],['SPY','US'],['EWG','Germany'],['EWJ','Japan'],['EWZ','Brazil'],['GLD','Gold'],
 ['EWU','UK'],['EWA','Australia'],['MCHI','China'],['INDA','India'],['VWO','Emerging markets'],['TLT','US Treasuries']
];
const money=n=>n.toFixed(2);
const badge=id=>'<i class="fund-mark" data-region="'+id+'" aria-hidden="true"></i>';
const pretty=n=>n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1});
const color=n=>n>0?'positive':n<0?'negative':'';
const pct=n=>(n>0?'+':'')+money(n)+'%';
const prices=new Map();
const shortDay=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const label=date=>shortDay.format(new Date(date));

export function fundBars(series,symbol){
 const rows=completeBars(series,symbol,'US');
 return rows.length<2?[]:rows;
}
export function daily(symbol){
 if(!funds.some(([id])=>id===symbol))return Promise.resolve([]);
 if(!prices.has(symbol)){
  const task=fetch(new URL('./data/history/US-'+symbol+'.json',import.meta.url),{credentials:'omit',signal:AbortSignal.timeout(15000)})
   .then(r=>r.ok?r.json():null).then(data=>fundBars(data,symbol)).catch(()=>[])
   .then(rows=>{if(!rows.length)prices.delete(symbol);return rows;});
  prices.set(symbol,task);
 }
 return prices.get(symbol);
}
const quote=bars=>{
 const last=bars.at(-1);
 return {date:last.date,value:last.rawClose,move:bars.length>1?100*(last.rawClose/bars.at(-2).rawClose-1):null};
};
// Pages injects the last two verified closes of each strip instrument.
// The source preview and any missing entry keep the full-history path.
const publishedTape={};
let preferred;
export function globalTape(tape){
 tape.innerHTML=funds.slice(0,6).map(([id])=>`<button type="button" data-fund="${id}" disabled><span>${id}</span><strong>—</strong><b></b><time></time></button>`).join('');
 [...tape.children].forEach(async (b,i)=>{
  const [id,name]=funds[i],bars=publishedTape[id]||await daily(id);
  if(!tape.contains(b))return;
  if(!bars.length){b.title=name+' ETF unavailable';return;}
  const {date,value,move}=quote(bars);
  b.disabled=false;
  b.title=name+' ETF · USD · '+date;
  b.querySelector('strong').textContent=money(value);
  b.querySelector('b').textContent=pct(move);
  b.querySelector('b').className=color(move);
  const when=b.querySelector('time');when.dateTime=date;when.textContent=label(date);
  b.onclick=()=>{preferred=id;location.hash='#markets';};
 });
}

const buttons=(key,values,initial)=>values.map(v=>`<button type="button" data-${key}="${v}" aria-pressed="${initial.includes(v)}">${v}</button>`).join('');
function spark(bars,id,tone){
 const v=bars.slice(-30).map(b=>b.rawClose),lo=Math.min(...v),hi=Math.max(...v);
 const line=v.map((n,i)=>`${i?'L':'M'}${(200*i/(v.length-1)).toFixed(2)} ${(54-(n-lo)/(hi-lo||1)*48).toFixed(2)}`).join('');
 return `<svg class="${tone}" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="fund-${id}" x2="0%" y2="100%"><stop stop-color="currentColor" stop-opacity=".38"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
  <path d="${line}V60H0Z" fill="url(#fund-${id})"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
  <g visibility="hidden"><path d="M0 0V60" fill="none" stroke="currentColor" stroke-width=".7"/><circle r="3.5" fill="currentColor"/></g></svg>`;
}
// Scrub all six tiles by the same trading date, never by calendar offset.
function linkTiles(){
 const views=new Map();
 let active;
 function inspect(date){
  if(active===date)return;
  active=date;
  for(const view of views.values())view(date);
 }
 return {
  add(tile,bars,id){
   const {rows,show}=inspectTile(tile,bars,id,inspect);
   const index=new Map(rows.map((r,i)=>[r.date,i]));
   const view=date=>{
    const i=index.get(date);
    show(i??rows.length-1,i!==undefined);
    const missing=!!date&&i===undefined;
    tile.classList.toggle('date-missing',missing);
    if(missing){
     setReading(tile.querySelector('small'),id+' · '+label(date));
     setReading(tile.querySelector('b'),'—');setReading(tile.children[2],'');
    }
   };
   views.set(id,view);
   if(active)view(active);
  }
 };
}
function inspectTile(tile,bars,id,inspect){
 const rows=bars.slice(-30),last=rows.length-1,values=rows.map(b=>b.rawClose);
 const low=Math.min(...values),range=Math.max(...values)-low||1;
 const svg=tile.querySelector('svg'),cursor=svg.querySelector('g'),value=tile.querySelector('b');
 const date=tile.querySelector('small'),delta=tile.children[2];
 let selected=last,visible=false;
 function show(i,active){
  if(i===selected&&visible===active&&!tile.classList.contains('date-missing'))return;
  visible=active;
  const row=rows[i],prior=bars.at(i-last-2);
  const move=prior?100*(row.rawClose/prior.rawClose-1):null;
  setReading(date,id+' · '+label(row.date));
  setReading(value,money(row.rawClose));
  setReading(delta,move===null?'':pct(move));
  delta.className=move===null?'':color(move);
  cursor.setAttribute('transform','translate('+(200*i/last)+',0)');
  cursor.lastElementChild.setAttribute('cy',54-(row.rawClose-low)/range*48);
  cursor.setAttribute('visibility',active?'visible':'hidden');
  selected=i;
 }
 tile.onpointermove=e=>{
  if(e.pointerType!=='mouse')return;
  const box=svg.getBoundingClientRect();
  if(e.clientY<box.top){inspect();return}
  inspect(rows[Math.max(0,Math.min(last,Math.round((e.clientX-box.left)*last/box.width)))].date);
 };
 tile.onkeydown=e=>{
  const index={ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:last}[e.key];
  if(typeof index==='number'){e.preventDefault();inspect(rows[Math.max(0,Math.min(last,index))].date)}
 };
 tile.onblur=tile.onpointerleave=()=>inspect();
 return {rows,show};
}
// Compare price returns only where both exchanges published a close.
export function commonReturns(bars,benchmark,count){
 const other=new Map(benchmark.map(b=>[b.date,b.rawClose]));
 const rows=bars.slice(-count).filter(b=>b.rawClose>0&&other.get(b.date)>0);
 return rows.map(b=>({date:b.date,left:100*(b.rawClose/rows[0].rawClose-1),right:100*(other.get(b.date)/other.get(rows[0].date)-1)}));
}

// Endpoints always use real observations. For an ETF comparison, rebase
// both returns to the earlier shared close rather than subtracting two levels.
export function measuredReturns(rows,a,b){
 const start=rows[Math.min(a,b)],end=rows[Math.max(a,b)];
 const change=(x,y)=>Number.isFinite(x)&&x>0&&Number.isFinite(y)?100*(y/x-1):null;
 return {
  start:start.date,end:end.date,intervals:Math.abs(a-b),
  left:'left' in start?change(100+start.left,100+end.left):change(start.rawClose,end.rawClose),
  right:'right' in start?change(100+start.right,100+end.right):null
 };
}

function priceMeasure(host,plot,slider){
 const control=host.querySelector('[data-measure]'),info=host.querySelector('.measure-result');
 const [date,primary,other]=info.children;
 let anchor=null,index=0,chart,band,edges,startDot,drag;
 const text=n=>n===null?'Unavailable':pct(n);
 function measure(){
  if(anchor===null||!chart)return;
  const {rows,x,y,base,main,reference}=chart;
  const a=x(anchor),b=x(index),cy=y(anchor),m=measuredReturns(rows,anchor,index);
  const delta=text(m.left);
  chart.gap?.(index,m.left-m.right,true);
  band.setAttribute('d',`M${a} 0H${b}V${base}H${a}Z`);
  edges.setAttribute('d',`M${a} 0V${base} M${a} ${cy}L${b} ${y(index)}`);
  startDot.setAttribute('cx',a);startDot.setAttribute('cy',cy);
  plot.dataset.direction=reference?'pair':color(m.left);
  const stamp=anchor===index?m.start+' · Pick a second date':m.start+' – '+m.end;
  setReading(date,stamp);
  setReading(primary,main+' '+delta);
  primary.className=reference?'':color(m.left);
  setReading(other,reference?reference+' '+text(m.right):'');
  slider.setAttribute('aria-valuetext',[stamp,primary.textContent,other.textContent,m.intervals+' price intervals'].filter(Boolean).join(' · '));
 }
 function set(value){
  anchor=value;
  const active=anchor!==null;
  host.classList.toggle('measuring',active);
  control.setAttribute('aria-pressed',String(active));
  setReading(control.lastElementChild,active?'Clear':'Measure');
  if(!active){
   drag=null;
   chart?.gap?.(index,chart.rows[index].left-chart.rows[index].right,false);
   delete plot.dataset.direction;
   slider.setAttribute('aria-valuetext',host.querySelector('.ticker-chart output').textContent);
  }else measure();
 }
 const toggle=()=>{if(chart)set(anchor===null?index:null)};
 control.onclick=()=>{
  toggle();
  slider.focus({preventScroll:true});
 };
 slider.onkeydown=e=>{
  if(e.key==='Escape'&&anchor!==null){e.preventDefault();e.stopPropagation();set(null);return}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)toggle();return}
  if(e.shiftKey&&anchor===null&&chart&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key))set(index);
 };
 function closest(e){
  const {rows,x}=chart;
  const px=e.clientX-plot.getBoundingClientRect().left,top=rows.length-1;
  return Math.max(0,Math.min(top,Math.round((px-x(0))*top/(x(top)-x(0)))));
 }
 slider.onpointerdown=e=>{
  if(!chart||!e.isPrimary||e.button!==0||(!e.shiftKey&&anchor===null))return;
  e.preventDefault();
  slider.focus({preventScroll:true});
  slider.setPointerCapture(e.pointerId);
  const at=closest(e);
  drag={id:e.pointerId,at,down:e.clientX};
  if(anchor===null)set(at);
  chart.inspect(at);
 };
 slider.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  if(Math.abs(e.clientX-drag.down)>4&&anchor!==drag.at)set(drag.at);
  chart.inspect(closest(e));
 });
 slider.onlostpointercapture=slider.onpointercancel=()=>{drag=null};
 return {
  reset(){
   chart=null;control.hidden=true;slider.removeAttribute('aria-description');
   if(anchor!==null)set(null);
  },
  bind(next){
   if(next.rows.length<2){this.reset();return 0}
   const previous=chart?.rows[index]?.date,start=anchor===null?null:chart?.rows[anchor]?.date;
   chart=next;control.hidden=false;
   slider.setAttribute('aria-description','Enter to measure, arrow keys to choose another date, Escape to clear.');
   const svg=plot.querySelector('svg');
   svg.insertAdjacentHTML('beforeend','<g class="measure-ink"><path/><path/><circle r="4"/></g>');
   [band,edges,startDot]=svg.lastElementChild.children;
   const from=start?next.rows.findIndex(r=>r.date===start):-1;
   const to=previous?next.rows.findIndex(r=>r.date===previous):-1;
   if(anchor!==null){index=Math.max(0,to);set(from<0||to<0?null:from)}
   return anchor!==null?to:next.rows.length-1;
  },
  read(i){index=i;measure()},
  get active(){return anchor!==null},
  get dragging(){return !!drag}
 };
}

function compareChart(svg,plot,slider,output,rows,primary,other,ruler){
 const w=plot.clientWidth,h=plot.clientHeight,end=w-62,base=h-28,n=rows.length;
 const values=rows.flatMap(r=>[r.left,r.right]),hi=Math.max(...values),lo=Math.min(...values);
 const x=i=>6+(end-14)*i/(n-1),y=v=>16+(hi===lo?.5:(hi-v)/(hi-lo))*(base-33);
 const line=key=>rows.map((r,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(r[key]).toFixed(2)).join('');
 const ticks=Math.min(n,Math.max(2,Math.floor(end/100)));
 let marks='';
 for(let t=0;t<5;t++){
  if(!t||hi!==lo){
   const v=lo+t*(hi-lo)/4;
   marks+=`<path class="grid-line" d="M4 ${y(v)}H${end}"/><text x="${end+5}" y="${y(v)+4}">${v.toFixed(1)}%</text>`;
  }
 }
 for(let t=0;t<ticks;t++){
  const i=Math.round((n-1)*t/(ticks-1));
  marks+=`<text x="${x(i)}" y="${h-6}" text-anchor="${t===0?'start':t===ticks-1?'end':'middle'}">${label(rows[i].date)}</text>`;
 }
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 svg.innerHTML=marks+`<path class="cursor" d="M4 ${y(0)}H${end}"/>`+
  ['left','right'].map(key=>`<path stroke="var(--compare-${key})" stroke-width="2" fill="none" stroke-linejoin="round" d="${line(key)}"/><circle fill="var(--compare-${key})" r="4"/>`).join('')+'<path class="cursor"/>';
 const dots=svg.querySelectorAll('circle'),tip=probe(plot),cross=svg.lastElementChild;
 const gap=(i,value,measured)=>tip(100*x(i)/w,100*y(rows[i].left)/h,rows[i].date,
  (measured?'Interval ':'Gap ')+(value>0?'+':'')+value.toFixed(2)+' pp');
 slider.max=n-1;slider.hidden=false;
 output.innerHTML='<time></time><b></b><b></b>';
 let lastIndex=-1;
 const inspect=i=>{
  if(i===lastIndex)return;
  lastIndex=i;
  const r=rows[i];slider.value=i;
  cross.setAttribute('d','M'+x(i)+' 4V'+base);
  dots.forEach((el,k)=>{el.setAttribute('cx',x(i));el.setAttribute('cy',y(k?r.right:r.left))});
  if(!ruler.active)gap(i,r.left-r.right,false);
  setReading(output.children[0],r.date);
  setReading(output.children[1],primary+' '+pct(r.left));
  setReading(output.children[2],other+' '+pct(r.right));
  slider.setAttribute('aria-valuetext',Array.from(output.children,el=>el.textContent).join(' · '));
  ruler.read(i);
 };
 slider.oninput=()=>inspect(+slider.value);
 slider.onpointermove=e=>{
  if(e.pointerType==='mouse'&&!ruler.dragging)inspect(Math.max(0,Math.min(n-1,Math.round((e.clientX-plot.getBoundingClientRect().left-6)*(n-1)/(end-14)))));
 };
 slider.onpointerleave=()=>{if(!ruler.active&&document.activeElement!==slider)inspect(n-1)};
 inspect(ruler.bind({rows,x,y:i=>y(rows[i].left),base,main:primary,reference:other,inspect,gap}));
}

export function mountGlobalMarket(host,onStop){
 const initial=preferred||'ACWI';preferred=null;
 let symbol=initial,count=63,mode='Candles',stock=null,stockBars,series=null,request=0;
 const overlays=new Set(['SMA 20','Volume']),data=new Map();
 host.innerHTML=`<nav class="fund-strip" aria-label="Global ETFs, 30 sessions"></nav>
 <div class="market-window"><div class="ticker-chart">
 <div class="market-heading"><h2 aria-live="polite"></h2>
 <select aria-label="Compare price returns with an ETF" data-benchmark><option value="">Compare with…</option>${funds.map(([id,name])=>`<option value="${id}">${id} · ${name}</option>`).join('')}</select></div>
 <div class="bar-tools"><div>${buttons('window',[21,63,126,252],[63])}</div>
 <div>${buttons('mode',['Candles','Line','Area'],['Candles'])}</div>
 <div>${buttons('study',['SMA 20','SMA 50','Volume'],[...overlays])}</div></div>
 <div class="price-read"><output></output>
 <span class="measure-result" aria-live="polite" aria-atomic="true"><span></span><b></b><b></b></span>
 <button type="button" data-measure hidden aria-pressed="false" title="Measure a return between two closes. Drag across the chart or use Shift and arrow keys. Escape clears.">
 <svg width="17" height="16" viewBox="0 0 18 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path d="M1.5 3v10m15-10v10M2 8h14M5 8v3m4-3v4m4-4v3"/></svg><span>Measure</span></button></div>
 <div class="candle-price"><svg aria-hidden="true"></svg><input type="range" min="0" aria-label="Inspect trading day"></div>
 <p class="price-summary" hidden></p><small data-chart-source>US-listed ETFs · Daily bars in USD · Unadjusted prices · Yahoo Finance</small><div class="fund-feed"></div></div>
 <aside><div class="market-scope" role="group" aria-label="Market"><button data-scope="funds" aria-pressed="true">ETFs</button><button data-scope="Index" aria-pressed="false">Indices</button><button data-scope="US" aria-pressed="false">US</button><button data-scope="IDX" aria-pressed="false">Indonesia</button></div>
 <input type="search" placeholder="Search region or ETF" aria-label="Search region or ETF"><div class="fund-key"><span>Symbol</span><span>Last</span><span>1D</span></div><small role="status"></small>
 <div class="fund-list"></div><div class="stock-list" hidden></div><button type="button" data-more-stocks hidden>Show more</button></aside></div>`;
 const $=s=>host.querySelector(s);
 host.querySelectorAll('[data-window]').forEach((b,i)=>b.textContent=['1M','3M','6M','1Y'][i]);
 const svg=$('.candle-price svg'),plot=$('.candle-price'),slider=$('input[type=range]');
 const ruler=priceMeasure(host,plot,slider),tiles=linkTiles();
 let plotKey,entrance;
 function reveal(key){
  if(key===plotKey)return;
  plotKey=key;
  entrance?.cancel();
  if(document.body.classList.contains('lh-still')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  // Only a new instrument or a different view gets an entrance. Scrubbing
  // and remeasuring the viewport must not interrupt the active cursor.
  entrance=svg.animate?.([{opacity:.42},{opacity:1}],{duration:190,easing:'ease-out'});
 }
 const benchmark=$('[data-benchmark]');benchmark.onchange=()=>update();
 const chartPrice=n=>stock&&(n<1||['5m','session'].includes(series?.frequency))?Number(n.toPrecision(7)).toString():n.toFixed(stock?.currency==='IDR'&&Number.isInteger(n)?0:2);
 const market=mountDirectory($('aside'),async q=>{
  const ticket=++request;
  ruler.reset();stock=q;benchmark.value='';stockBars=null;series=null;symbol=null;update();
  if(matchMedia('(max-width:860px)').matches)$('.ticker-chart').scrollIntoView({block:'start',behavior:'instant'});
  try{
   let extra=q.series?await chartSeries('quote:us:'+q.symbol,q.publication):null;
   let result=q.market==='Index'?q.history.map(([date,rawClose])=>({date,rawClose})):extra?priceBars(extra):await historyFor(q);
   // The hosted edition keeps long OHLC histories for a subset of stocks.
   // For other listings use the exact symbol's validated daily source series.
   if(!result.length&&q.market==='US'&&!q.archived){
    const {readNativePrices}=await import('./native-prices.js');
    const feed=await readNativePrices('us',q.symbol);
    const source=feed?.quotes?.['us:'+q.symbol]?.quote;
    if(source?.symbol===q.symbol&&source.currency==='USD'&&source.provider==='yahoo'&&source.history?.length>=2){
     extra={frequency:'D',source:'Yahoo Finance',note:'Reported daily prices',points:source.history.map(r=>[r.date,r.close])};
     result=priceBars(extra);
    }
   }
   if(ticket!==request||!host.isConnected)return;
   stockBars=result;series=extra;
  }catch{
   if(ticket!==request||!host.isConnected)return;
   stockBars=[];
  }
  update();
 });
 function draw(){
  const bars=stock?stockBars:data.get(symbol);
  const sessions=series?.frequency==='session';
  const intraday=sessions||series?.frequency==='5m',sparse=sessions||series?.frequency==='S';
  const brief=!!stock&&!(bars?.length>=2||series&&bars?.length===1);
  const candles=!!bars?.length&&bars.every(r=>Number.isFinite(r.open)),one=bars?.length===1;
  const selected=one&&candles?'Candles':!candles&&mode==='Candles'?(stock?.market==='Index'?'Area':'Line'):mode;
  const sameFund=symbol||(stock?.market==='US'?stock.symbol:null);
  const sessionLabels=['Intraday','Regular close','Global session'];
  const dateLabel=d=>intraday?new Date(d).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/New_York'}):label(d);
  for(const btn of host.querySelectorAll('[data-mode]')){
   btn.disabled=!!(btn.dataset.mode==='Candles'&&!candles||one);
   btn.setAttribute('aria-pressed',String(selected===btn.dataset.mode));
  }
  for(const btn of host.querySelectorAll('[data-study]')){
   const name=btn.dataset.study;
   btn.disabled=name==='Volume'?!bars?.some(r=>Number.isFinite(r.volume)&&r.volume>0):!(bars?.length>+name.slice(4))||sparse;
   btn.setAttribute('aria-pressed',String(!btn.disabled&&overlays.has(name)));
  }
  $('.bar-tools').firstElementChild.hidden=!!(intraday||sparse);
  $('.bar-tools').hidden=!!(brief||one||sparse);
  plot.hidden=brief;
  const summary=$('.price-summary');
  summary.hidden=!brief;
  $('[data-chart-source]').textContent=(stock?(stock.name||stock.symbol)+' · '+stock.market+' · '+stock.currency:'US-listed ETFs · Daily bars in USD')+' · Unadjusted prices · Yahoo Finance';
  if(series){
   const stamp=stock.marketDate>bars.at(-1).date.slice(0,10)?' · Later quote '+stock.marketDate+' · '+chartPrice(stock.price):'';
   $('[data-chart-source]').textContent=(stock.archived?'Archive · ':'')+(stock.name||stock.symbol)+' · '+stock.currency+' · '+series.source+' · '+series.note+stamp;
  }
  const title=$('h2'),out=$('output'),index=stock?.market==='Index';
  if(index&&bars){
   const source=stock.historySource;
   $('[data-chart-source]').textContent=stock.name+' · '+stock.exchange+' · Index points · '+(source?source.name+' through '+source.through+' · ':'')+'Yahoo Finance · '+bars.length+' observations';
  }
  for(const opt of benchmark.options)if(opt.value)opt.disabled=opt.value===sameFund||!data.get(opt.value)?.length;
  benchmark.disabled=brief||intraday||sparse;
  const windowSize=index?bars?.length:count;
  const reference=benchmark.value,comparison=reference&&!benchmark.disabled?commonReturns(bars||[],data.get(reference)||[],windowSize):[];
  const paired=comparison.length>=2;
  host.classList.toggle('market-paired',paired);
  for(const btn of host.querySelectorAll('[data-window]')){
   btn.hidden=index&&+btn.dataset.window>21;
   btn.setAttribute('aria-pressed',String(+btn.dataset.window===(index?21:count)));
  }
  for(const btn of host.querySelectorAll('[data-mode],[data-study]'))btn.hidden=index&&btn.disabled;
  $('.bar-tools').children[1].hidden=paired;
  $('.bar-tools').children[2].hidden=paired||index&&!host.querySelector('[data-study]:enabled');
  if(brief){
   ruler.reset();
   title.textContent=stock.symbol+'   '+stock.currency+' '+chartPrice(stock.price);
   out.textContent=stock.marketDate+(Number.isFinite(stock.change?.percent)?' · '+pct(stock.change.percent):'');
   summary.textContent=bars===null?'Loading daily bars…':(bars.length?'One complete session.':'Quote only.')+
    ' Two complete sessions are required to chart a change.'+(Number.isFinite(stock.volume)?' Volume '+pretty(stock.volume)+'.':'');
   svg.replaceChildren();
   return;
  }
  const w=plot.clientWidth,h=plot.clientHeight;
  if(!bars?.length||w<80||h<100){
   ruler.reset();
   svg.replaceChildren();slider.hidden=true;out.textContent='';
   title.textContent=symbol+(bars?' · History unavailable':' · Loading…');return;
  }
  const {value,move}=quote(bars),rows=intraday||sparse?bars:bars.slice(-windowSize),offset=bars.length-rows.length;
  const name=index?stock.name:stock?stock.market+' · '+stock.symbol:badge(symbol)+funds.find(x=>x[0]===symbol)[1]+' · '+symbol;
  title.innerHTML=`<b>${index?'':name}</b> ${chartPrice(value)}${sessions?' · Global session':''} <span class="${color(move)}">${move==null||sparse?'':pct(move)}</span>`;
  if(index){
   title.querySelector('b').textContent=name;
  }
  reveal([stock?.symbol||symbol,stock?.market,selected,windowSize,reference,...overlays].join(':'));
  if(paired){
   const main=stock?.symbol||symbol;
   title.innerHTML='<b></b><span>Price return</span>';title.querySelector('b').textContent=main+' vs '+reference;
   $('[data-chart-source]').textContent='From '+comparison[0].date+' · '+comparison.length+' shared trading dates · Local prices, excluding distributions and FX conversion. '+$('[data-chart-source]').textContent;
   compareChart(svg,plot,slider,out,comparison,main,reference,ruler);
   return;
  }
  if(reference&&!benchmark.disabled)$('[data-chart-source]').textContent='Insufficient common dates for comparison. '+$('[data-chart-source]').textContent;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  const studies=(sparse?[]:[20,50]).filter(n=>bars.length>n&&overlays.has('SMA '+n)).map(n=>({
   n,values:rows.map((r,i)=>i+offset+1<n?null:bars.slice(i+offset+1-n,i+offset+1).reduce((t,b)=>t+b.rawClose,0)/n)
  }));
  const extra=studies.flatMap(s=>s.values).filter(Number.isFinite);
  let high=Math.max(...rows.map(b=>b.high??b.rawClose),...extra),low=Math.min(...rows.map(b=>b.low??b.rawClose),...extra);
  if(high===low){const pad=Math.max(high*.02,.000001);high+=pad;low-=pad;}
  const vol=overlays.has('Volume')&&rows.some(r=>r.volume>0),maxVol=Math.max(1,...rows.map(r=>Number.isFinite(r.volume)?r.volume:0));
  const end=w-Math.max(56,16+chartPrice(high).length*6.7),bottom=h-26,step=(end-4)/rows.length,range=high-low||1;
  const x=i=>4+(i+.5)*step,y=v=>14+(high-v)/range*(bottom*(vol?.81:1)-26);
  const path=series=>series.map((n,i)=>n==null?'':(i&&series[i-1]!=null?'L':'M')+x(i).toFixed(2)+' '+y(n).toFixed(2)).join('');
  let markup='<path class="session-focus"/>';
  for(let t=0;t<=4;t++){
   const v=low+range*t/4;
   markup+=`<path d="M4 ${y(v)}H${end}" class="grid-line"/><text x="${end+6}" y="${y(v)+4}">${chartPrice(v)}</text>`;
  }
  const ticks=sessions?rows.length:Math.min(rows.length,Math.max(2,Math.floor(end/98)));
  for(let i=0;i<ticks;i++){
   const j=one?0:Math.round((rows.length-1)*i/(ticks-1));
   markup+=`<text x="${x(j)}" y="${h-6}" text-anchor="${sessions?'middle':i===0?'start':i===ticks-1?'end':'middle'}">${dateLabel(rows[j].date)}</text>`;
  }
  const bw=Math.min(46,Math.max(.8,step*.67));
  rows.forEach((r,i)=>{
   const px=x(i),a=y(r.open??r.rawClose),b=y(r.rawClose),barHeight=bottom*.15*r.volume/maxVol;
   markup+='<g class="'+color(r.rawClose-r.open)+'" fill="currentColor">';
   if(selected==='Candles')markup+=`<path stroke="currentColor" d="M${px} ${y(r.high)}V${y(r.low)}"/><rect x="${px-bw/2}" y="${Math.min(a,b)}" width="${bw}" height="${Math.max(1,Math.abs(a-b))}"/>`;
   if(vol&&Number.isFinite(barHeight)&&barHeight>0)markup+=`<rect opacity=".52" x="${px-bw/2}" y="${bottom-barHeight}" height="${barHeight}" width="${bw}"/>`;
   markup+='</g>';
  });
  if(sessions){
   // These three quotes are discrete events. Do not draw an implied price path.
   for(const [i,r] of rows.entries()){
    const px=x(i),py=y(r.rawClose),top=py<64?py+30:py-38;
    const label=step>=90?sessionLabels[i]:['Intraday','Close','Global'][i];
    markup+=`<g class="session-label" text-anchor="middle">
     <path d="M${px} ${py<64?py+10:py-10}V${py<64?top-15:top+22}" stroke="var(--geo-blue)" opacity=".65"/>
     <circle class="observed" cx="${px}" cy="${py}" r="5" fill="var(--geo-blue)"/>
     <text x="${px}" y="${top}">${label}</text>
     <text x="${px}" y="${top+16}">$${r.rawClose.toFixed(4)}</text></g>`;
   }
  }else if(sparse){
   for(const [i,r] of rows.entries())markup+='<circle class="observed" fill="currentColor" r="4" cx="'+x(i)+'" cy="'+y(r.rawClose)+'"/>';
  }else if(selected!=='Candles'){
   const line=path(rows.map(r=>r.rawClose)),base=y(low)+6;
   if(selected==='Area')markup+=`<defs><linearGradient id="market-fill" x2="0%" y2="100%"><stop stop-color="var(--geo-blue)" stop-opacity=".29"/><stop offset="1" stop-color="var(--geo-blue)" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}V${base}H${x(0)}Z" fill="url(#market-fill)"/>`;
   markup+=`<path d="${line}" fill="none" stroke="${selected==='Area'?'var(--geo-blue)':'currentColor'}" stroke-width="1.8" stroke-linejoin="round"/>`;
  }
  for(const {n,values} of studies)markup+=`<path fill="none" stroke="${n===20?'#b28ff3':'#849fed'}" stroke-width="1.25" d="${path(values)}"/>`;
  svg.innerHTML=markup+'<path class="cursor"/><circle fill="currentColor" r="3.5"/>';
  const tip=probe(plot),cross=svg.querySelector('.cursor'),dot=svg.lastElementChild;
  const highlight=svg.querySelector('.session-focus');
  highlight.setAttribute('d','M0 0V'+bottom);
  highlight.setAttribute('stroke-width',Math.min(54,Math.max(4,step)));
  slider.hidden=false;slider.max=String(rows.length-1);
  // Keep each label with its price on a narrow plot. Reuse the nodes
  // while scrubbing instead of rebuilding the readout on pointer moves.
  const fields=[];
  function showValues(values){
   if(fields.length!==values.length){
    fields.length=0;
    for(const value of values)fields.push(document.createElement('span'));
    out.replaceChildren(...fields.flatMap((node,i)=>i?[' ',node]:[node]));
   }
   values.forEach((value,i)=>setReading(fields[i],value));
  }
  let lastIndex=-1;
  const inspect=i=>{
   if(i===lastIndex)return;
   lastIndex=i;
   const r=rows[i];slider.value=String(i);
   highlight.setAttribute('transform','translate('+x(i)+' 0)');
   tip(100*x(i)/w,100*y(r.rawClose)/h,intraday?dateLabel(r.date)+' ET':r.date,chartPrice(r.rawClose));
   cross.setAttribute('d',sessions?'':`M${x(i)} 0V${bottom}M0 ${y(r.rawClose)}H${end}`);
   dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(r.rawClose));
   const stamp=intraday?new Date(r.date).toLocaleDateString('sv-SE',{timeZone:'America/New_York'})+' '+dateLabel(r.date)+' ET':r.date;
   const values=[stamp];
   if(candles)values.push('O '+chartPrice(r.open),'H '+chartPrice(r.high),'L '+chartPrice(r.low),'C '+chartPrice(r.rawClose));
   else values.push((sessions?sessionLabels[i]:sparse?'Quote':'Close')+' '+chartPrice(r.rawClose));
   if(vol&&Number.isFinite(r.volume))values.push('Vol '+pretty(r.volume));
   showValues(values);
   slider.setAttribute('aria-valuetext',out.textContent);
   ruler.read(i);
  };
  slider.oninput=()=>inspect(+slider.value);
  slider.onpointermove=e=>{if(e.pointerType==='mouse'&&!ruler.dragging)inspect(Math.max(0,Math.min(rows.length-1,Math.floor((e.clientX-plot.getBoundingClientRect().left-4)/step))))};
  slider.onpointerleave=()=>{if(!ruler.active&&document.activeElement!==slider)inspect(rows.length-1)};
  if(intraday||sparse||one){
   ruler.reset();inspect(rows.length-1);
  }else{
   inspect(ruler.bind({rows,x,y:i=>y(rows[i].rawClose),base:bottom,main:stock?.symbol||symbol,inspect}));
  }
 }
 const life=new AbortController();
 let refreshPrice=()=>{};
 import('./office-live.js').then(({liveStrip,instrument})=>{
  if(life.signal.aborted)return;
  const stream=liveStrip($('.fund-feed'),life.signal);
  refreshPrice=()=>stream(stock
   ?stock.archived?null:instrument(stock.market.toLowerCase(),stock.symbol,stock)
   :instrument('us',symbol));
  refreshPrice();
 }).catch(()=>{});
 function update(){
  refreshPrice();
  for(const b of host.querySelectorAll('[data-fund],.bar-tools button')){
   const d=b.dataset;
   b.setAttribute('aria-pressed',String(d.fund===symbol||+d.window===count||d.mode===mode||overlays.has(d.study)));
  }
  draw();
 }
 host.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.fund){ruler.reset();benchmark.value='';request++;stock=null;series=null;market.clear();symbol=d.fund;}
  if(!d.fund&&!d.study&&!d.mode&&!d.window)return;
  if(d.mode)mode=d.mode;
  if(d.window)count=+d.window;
  if(d.study)overlays.has(d.study)?overlays.delete(d.study):overlays.add(d.study);
  update();
 };
 funds.forEach(async ([id,name],i)=>{
  const item=document.createElement('button');item.type='button';item.dataset.fund=id;
  item.dataset.key=(id+' '+name).toLowerCase();item.disabled=true;
  item.innerHTML='<span>'+badge(id)+id+'<small>'+name+'</small></span><span>—</span><span>—</span>';
  $('.fund-list').append(item);
  const tile=i<6?item.cloneNode(true):null;
  if(tile)$('.fund-strip').append(tile);
  const bars=await daily(id);
  if(!host.isConnected)return;
  data.set(id,bars);
  if(bars.length){
   const {date,value,move}=quote(bars),tone=color(move);
   const change='<span class="'+tone+'">'+pct(move)+'</span>';
   item.disabled=false;item.title=date+' · USD';
   item.children[1].textContent=money(value);item.lastElementChild.outerHTML=change;
   if(tile){
    tile.disabled=false;
    tile.innerHTML=`<span>${badge(id)}${name} <small>${id} · ${label(date)}</small></span><b>${money(value)}</b> ${change}${spark(bars,id,tone)}`;
    tiles.add(tile,bars,id);
   }
  }else if(symbol===id&&initial==='ACWI'){
   const fallback=funds.find(([key])=>data.get(key)?.length);
   if(fallback){symbol=fallback[0];update();}
  }
  if(symbol==='ACWI'&&data.get('ACWI')?.length===0&&bars.length)symbol=id;
  if(!stock&&(symbol===id||!data.get(symbol)?.length))update();
  else if(id!==symbol&&!(stock?.market==='US'&&id===stock.symbol)&&bars.length)benchmark.querySelector('[value="'+id+'"]').disabled=false;
 });
 const observer=new ResizeObserver(draw);observer.observe(plot);
 onStop(()=>{life.abort();request++;observer.disconnect();});update();
 return async id=>{
  await market.open(id);
  $('.ticker-chart').scrollIntoView({behavior:'instant',block:'start'});
 };
}
