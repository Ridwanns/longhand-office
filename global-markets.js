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
const label=date=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date));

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
let preferred;
export function globalTape(tape){
 tape.innerHTML=funds.slice(0,6).map(([id])=>`<button type="button" data-fund="${id}" disabled><span>${id}</span><strong>—</strong><b></b><time></time></button>`).join('');
 [...tape.children].forEach(async (b,i)=>{
  const [id,name]=funds[i],bars=await daily(id);
  if(!b.isConnected)return;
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
  <path d="${line}V60H0Z" fill="url(#fund-${id})"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}
export function mountGlobalMarket(host,onStop){
 const initial=preferred||'ACWI';preferred=null;
 let symbol=initial,count=63,mode='Candles',stock=null,stockBars,series=null,request=0;
 const overlays=new Set(['SMA 20','Volume']),data=new Map();
 host.innerHTML=`<nav class="fund-strip" aria-label="Global ETFs, 30 sessions"></nav>
 <div class="market-window"><div class="ticker-chart">
 <h2 aria-live="polite"></h2>
 <div class="bar-tools"><div>${buttons('window',[21,63,126,252],[63])}</div>
 <div>${buttons('mode',['Candles','Line','Area'],['Candles'])}</div>
 <div>${buttons('study',['SMA 20','SMA 50','Volume'],[...overlays])}</div></div>
 <output></output><div class="candle-price"><svg aria-hidden="true"></svg><input type="range" min="0" aria-label="Inspect trading day"></div>
 <p class="price-summary" hidden></p><small data-chart-source>US-listed ETFs · Daily bars in USD · Unadjusted prices · Yahoo Finance</small></div>
 <aside><div class="market-scope" role="group" aria-label="Market"><button data-scope="funds" aria-pressed="true">Global ETFs</button><button data-scope="US" aria-pressed="false">US</button><button data-scope="IDX" aria-pressed="false">Indonesia</button></div>
 <input type="search" placeholder="Search region or ETF" aria-label="Search region or ETF"><div class="fund-key"><span>Symbol</span><span>Last</span><span>1D</span></div><small role="status"></small>
 <div class="fund-list"></div><div class="stock-list" hidden></div><button type="button" data-more-stocks hidden>Show more</button></aside></div>`;
 const $=s=>host.querySelector(s);
 host.querySelectorAll('[data-window]').forEach((b,i)=>b.textContent=['1M','3M','6M','1Y'][i]);
 const svg=$('svg'),plot=$('.candle-price'),slider=$('input[type=range]');
 const chartPrice=n=>stock&&(n<1||['5m','session'].includes(series?.frequency))?Number(n.toPrecision(7)).toString():n.toFixed(stock?.currency==='IDR'&&Number.isInteger(n)?0:2);
 const market=mountDirectory($('aside'),async q=>{
  const ticket=++request;
  stock=q;stockBars=null;series=null;symbol=null;update();
  if(matchMedia('(max-width:860px)').matches)$('.ticker-chart').scrollIntoView({block:'start',behavior:'instant'});
  try{
   const extra=q.series?await chartSeries('quote:us:'+q.symbol,q.publication):null;
   const result=extra?priceBars(extra):await historyFor(q);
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
  const selected=one&&candles?'Candles':!candles&&mode==='Candles'?'Line':mode;
  const dateLabel=d=>intraday?new Date(d).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/New_York'}):label(d);
  for(const btn of host.querySelectorAll('[data-mode]')){
   btn.disabled=!!(btn.dataset.mode==='Candles'&&!candles||one);
   btn.setAttribute('aria-pressed',String(selected===btn.dataset.mode));
  }
  for(const btn of host.querySelectorAll('[data-study]')){
   const name=btn.dataset.study;
   btn.disabled=name==='Volume'?!bars?.some(r=>Number.isFinite(r.volume)&&r.volume>0):!(bars?.length>=+name.slice(4))||sparse;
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
  const title=$('h2'),out=$('output');
  if(brief){
   title.textContent=stock.symbol+'   '+stock.currency+' '+chartPrice(stock.price);
   out.textContent=stock.marketDate+(Number.isFinite(stock.change?.percent)?' · '+pct(stock.change.percent):'');
   summary.textContent=bars===null?'Loading daily bars…':(bars.length?'One complete session.':'Quote only.')+
    ' Two complete sessions are required to chart a change.'+(Number.isFinite(stock.volume)?' Volume '+pretty(stock.volume)+'.':'');
   svg.replaceChildren();
   return;
  }
  const w=plot.clientWidth,h=plot.clientHeight;
  if(!bars?.length||w<80||h<100){
   svg.replaceChildren();slider.hidden=true;out.textContent='';
   title.textContent=symbol+(bars?' · History unavailable':' · Loading…');return;
  }
  const {value,move}=quote(bars),rows=intraday||sparse?bars:bars.slice(-count),offset=bars.length-rows.length;
  const name=stock?stock.market+' · '+stock.symbol:badge(symbol)+funds.find(x=>x[0]===symbol)[1]+' · '+symbol;
  title.innerHTML=`<b>${name}</b> ${chartPrice(value)}${sessions?' · Global session':''} <span class="${color(move)}">${move==null||sparse?'':pct(move)}</span>`;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  const studies=(sparse?[]:[20,50]).filter(n=>overlays.has('SMA '+n)).map(n=>({
   n,values:rows.map((r,i)=>i+offset+1<n?null:bars.slice(i+offset+1-n,i+offset+1).reduce((t,b)=>t+b.rawClose,0)/n)
  }));
  const extra=studies.flatMap(s=>s.values).filter(Number.isFinite);
  let high=Math.max(...rows.map(b=>b.high??b.rawClose),...extra),low=Math.min(...rows.map(b=>b.low??b.rawClose),...extra);
  if(high===low){const pad=Math.max(high*.02,.000001);high+=pad;low-=pad;}
  const vol=overlays.has('Volume')&&rows.some(r=>r.volume>0),maxVol=Math.max(1,...rows.map(r=>Number.isFinite(r.volume)?r.volume:0));
  const end=w-56,bottom=h-26,step=(end-4)/rows.length,range=high-low||1;
  const x=i=>4+(i+.5)*step,y=v=>14+(high-v)/range*(bottom*(vol?.81:1)-26);
  const path=series=>series.map((n,i)=>n==null?'':(i&&series[i-1]!=null?'L':'M')+x(i).toFixed(2)+' '+y(n).toFixed(2)).join('');
  let markup='';
  for(let t=0;t<=4;t++){
   const v=low+range*t/4;
   markup+=`<path d="M4 ${y(v)}H${end}" class="grid-line"/><text x="${end+6}" y="${y(v)+4}">${chartPrice(v)}</text>`;
  }
  const ticks=Math.min(rows.length,Math.max(2,Math.floor(end/98)));
  for(let i=0;i<ticks;i++){
   const j=one?0:Math.round((rows.length-1)*i/(ticks-1));
   markup+=`<text x="${x(j)}" y="${h-6}" text-anchor="${i===0?'start':i===ticks-1?'end':'middle'}">${dateLabel(rows[j].date)}</text>`;
  }
  const bw=Math.min(46,Math.max(.8,step*.67));
  rows.forEach((r,i)=>{
   const px=x(i),a=y(r.open??r.rawClose),b=y(r.rawClose),barHeight=bottom*.15*r.volume/maxVol;
   markup+='<g class="'+color(r.rawClose-r.open)+'" fill="currentColor">';
   if(selected==='Candles')markup+=`<path stroke="currentColor" d="M${px} ${y(r.high)}V${y(r.low)}"/><rect x="${px-bw/2}" y="${Math.min(a,b)}" width="${bw}" height="${Math.max(1,Math.abs(a-b))}"/>`;
   if(vol&&Number.isFinite(barHeight)&&barHeight>0)markup+=`<rect opacity=".52" x="${px-bw/2}" y="${bottom-barHeight}" height="${barHeight}" width="${bw}"/>`;
   markup+='</g>';
  });
  if(sparse){
   for(const [i,r] of rows.entries())markup+='<circle class="observed" fill="currentColor" r="4" cx="'+x(i)+'" cy="'+y(r.rawClose)+'"/>';
  }else if(selected!=='Candles'){
   const line=path(rows.map(r=>r.rawClose)),base=y(low)+6;
   markup+=`<path d="${line}" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
   if(selected==='Area')markup+=`<path d="${line}V${base}H${x(0)}Z" fill="currentColor" opacity=".1"/>`;
  }
  for(const {n,values} of studies)markup+=`<path fill="none" stroke="${n===20?'#b49e5f':'#849fed'}" stroke-width="1.25" d="${path(values)}"/>`;
  svg.innerHTML=markup+'<path class="cursor"/><circle fill="currentColor" r="3.5"/>';
  slider.hidden=false;slider.max=String(rows.length-1);
  const inspect=i=>{
   const r=rows[i];slider.value=String(i);
   svg.querySelector('.cursor').setAttribute('d',`M${x(i)} 0V${bottom}M0 ${y(r.rawClose)}H${end}`);
   const dot=svg.querySelector('circle:last-child');dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(r.rawClose));
   out.textContent=(intraday?new Date(r.date).toLocaleDateString('sv-SE',{timeZone:'America/New_York'})+' '+dateLabel(r.date)+' ET':r.date)+(candles?'　 O '+chartPrice(r.open)+'　H '+chartPrice(r.high)+'　L '+chartPrice(r.low)+'　C ':sessions?' · '+['Intraday','Regular close','Global session'][i]+' ':sparse?' · Quote ':' · Close ')+chartPrice(r.rawClose)+(vol&&Number.isFinite(r.volume)?'　 Vol '+pretty(r.volume):'');
   slider.setAttribute('aria-valuetext',out.textContent);
  };
  slider.oninput=()=>inspect(+slider.value);
  slider.onpointermove=e=>{if(e.pointerType==='mouse')inspect(Math.max(0,Math.min(rows.length-1,Math.floor((e.clientX-plot.getBoundingClientRect().left-4)/step))))};
  slider.onpointerleave=()=>{if(document.activeElement!==slider)inspect(rows.length-1)};
  inspect(rows.length-1);
 }
 function update(){
  for(const b of host.querySelectorAll('[data-fund],.bar-tools button')){
   const d=b.dataset;
   b.setAttribute('aria-pressed',String(d.fund===symbol||+d.window===count||d.mode===mode||overlays.has(d.study)));
  }
  draw();
 }
 host.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.fund){request++;stock=null;series=null;market.clear();symbol=d.fund;}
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
   }
  }else if(symbol===id&&initial==='ACWI'){
   const fallback=funds.find(([key])=>data.get(key)?.length);
   if(fallback){symbol=fallback[0];update();}
  }
  if(symbol==='ACWI'&&data.get('ACWI')?.length===0&&bars.length)symbol=id;
  if(!stock&&(symbol===id||!data.get(symbol)?.length))update();
 });
 const observer=new ResizeObserver(draw);observer.observe(plot);
 onStop(()=>{request++;observer.disconnect();});update();
 return async id=>{
  await market.open(id);
  $('.ticker-chart').scrollIntoView({behavior:'instant',block:'start'});
 };
}
