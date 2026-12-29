import {desks,title,change,episodes,attentionOn,matches,esc,num,compact,utc,tone,diff,stat,ext,spark,delta} from './observation-model.js';

const link=(key,label=title(key))=>`<a href="#market/${key}">${label}</a>`;
const buttons=(choices,active=choices[0])=>choices.map(x=>`<button type="button" aria-pressed="${x===active}" data-option="${esc(x)}">${esc(x)}</button>`).join('');
function tabs(root,labels,select,initial=labels[0]){
 root.innerHTML=buttons(labels,initial);
 root.onclick=e=>{
  if(!e.target.dataset.option)return;
  [...root.children].forEach(b=>b.setAttribute('aria-pressed',String(b===e.target)));
  select(e.target.dataset.option);
 };
 select(initial);
}
const dataset={brief:'cycle',history:'cycle'};
const get=async(key,signal,update=false)=>{
 if(key==='filings'||key==='companies'){
  const file=key==='filings'?'sec-fundamentals':'market';
  const response=await fetch(new URL('data/'+file+'.json',import.meta.url),{signal});
  if(!response.ok)throw Error('Snapshot unavailable');
  const result=await response.json();
  const rows=key==='filings'?result.records.filter(r=>r.annual?.facts?.length):Object.values(result.quotes).map(r=>r.quote).filter(q=>['US','IDX'].includes(q?.market)&&q.marketDate&&q.price>0);
  if(!rows.length)throw Error('Missing data');
  return {at:result.publishedAt,rows};
 }
 if(key==='power'){
  const {default:t}=await import('./office-signals.js');return {at:t.retrieved,rows:t.series.Power.rows};
 }
 const r=await fetch(new URL('observations-'+(dataset[key]||key)+'.json'+(update?'?refresh=1':''),import.meta.url),{cache:'no-store',signal});
 if(!r.ok)throw Error('Source unavailable');
 const data=await r.json();
 if(!data.rows?.length||!Number.isFinite(Date.parse(data.at)))throw Error('Invalid observation file');
 return data;
};
const refs={
 companies:'Yahoo Finance · Published US and Indonesian instruments, including funds. Daily moves use each instrument’s own previous close. Size ranks within the selected market only.',
 filings:ext('https://www.sec.gov/edgar/search/','SEC EDGAR')+' · Annual company facts as filed. Missing figures are omitted. Fiscal years may differ.',
 currencies:ext('https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html','European Central Bank')+' · Reference rates. Currency crosses use the same EUR fixing date. Indicative only.',
 ships:'Baltic commercial AIS · Fintraffic / '+ext('https://www.digitraffic.fi/en/marine-traffic/','Digitraffic')+' · '+ext('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · Filtered positions from the past 24 hours. Trails join recorded fixes. For research only.',
 traffic:ext('https://portwatch.imf.org/','IMF PortWatch')+' · Daily ship transits. Locations are approximate. Change compares the same passage seven days earlier.',
 jets:ext('https://www.adsb.lol/','adsb.lol')+' · '+ext('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')+' · Selected jet models with recent position reports. Snapshot identifiers are anonymous and reset on update. '+ext('./observations-jets.json','Download adapted snapshot'),
 orbit:ext('https://firms.modaps.eosdis.nasa.gov/','NASA FIRMS')+' · NOAA-20 VIIRS 24h · Nominal and high confidence hotspots aggregated by 1° cell. Heat can come from fire or industry. Night filters observations taken in darkness.',
 predictions:ext('https://manifold.markets/','Manifold')+' · Binary community markets. Mana is a virtual currency. Participant estimates can change. No orders or real-money trading.',
 insiders:ext('https://www.nasdaq.com/market-activity/insiders','Nasdaq')+' · Up to 30 recent records per sampled issuer. Priced purchases and sales within 90 days, including automatic sales. Values equal shares × reported price.',
 attention:ext('https://wikimedia.org/api/rest_v1/','Wikimedia')+' · English Wikipedia daily user views, all access methods. Relative to the preceding 28 observations.',
 power:ext('https://www.eia.gov/electricity/gridmonitor/','US EIA')+' · Daily US Lower 48 electricity demand. Eastern time. Recent observations may be revised.',
 crypto:ext('https://www.coingecko.com/','CoinGecko')+' · '+ext('https://alternative.me/crypto/fear-and-greed-index/','Fear & Greed by Alternative.me')+' · '+ext('https://defillama.com/stablecoins','DefiLlama')+' · '+ext('https://www.blockcypher.com/','BlockCypher'),
 cycle:ext('https://fred.stlouisfed.org/','FRED, Federal Reserve Bank of St. Louis')+' · Series have separate reporting dates. Current data can include revisions.'
};
const geoKeys=['ships','traffic','orbit','jets'];
const dateOnly=t=>new Date(t).toISOString().slice(0,10);
const stats=entries=>'<div class="obs-stats">'+entries.map(([k,v])=>stat(k,v)).join('')+'</div>';
const signDollar=n=>'<span class="'+tone(n)+'">'+(n<0?'−':'')+'$'+compact(Math.abs(n))+'</span>';
function tabsShell(host,labels,fn){
 host.innerHTML='<div class="obs-pills"></div><section class="obs-panel"></section>';
 tabs(host.firstChild,labels,label=>fn(host.lastChild,label));
}
export async function mountObservations(host,key,signal){
 host.className='obs';host.dataset.desk=key;
 const pages=desks.filter(([id])=>id!=='signals');
 if(key==='signals')return hub(host,pages,signal);
 host.innerHTML=`<nav class="obs-nav" aria-label="Market research">${link('signals','All signals ↗')}${pages.slice(0,8).map(([id])=>link(id)).join('')}<select aria-label="All research pages"><option disabled value="">More pages</option>${pages.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select></nav>
 <header><h1>${title(key)}</h1><div class="obs-info"><span role="status">Loading observations…</span><button data-reload>Refresh ↻</button></div></header>
 ${key==='ships'?'<div class="obs-pills" data-sea></div>':''}<div class="obs-surface"></div><footer></footer>`;
 const $=s=>host.querySelector(s),surface=$('.obs-surface'),status=$('[role=status]'),reload=$('[data-reload]');
 const here=$('a[href="#market/'+key+'"]'),jump=$('.obs-nav select');
 here?.setAttribute('aria-current','page');
 jump.value=here&&host.clientWidth>1070?'':key;
 jump.onchange=()=>{if(jump.value)location.hash='#market/'+jump.value;};
 const local=!!document.querySelector('meta[name="office-source-preview"]')||['4173','4174'].includes(location.port)&&['127.0.0.1','localhost'].includes(location.hostname);
 let active;
 signal.addEventListener('abort',()=>active?.abort(),{once:true});
 async function show(id){
  active?.abort();active=new AbortController();
  const job=active.signal;
  surface.onclick=null;surface.replaceChildren();
  let data,revise,checking=false;
  const remote=local&&!['power','filings','companies'].includes(id);
  reload.textContent=remote?'Refresh ↻':'Reload ↻';
  const notify=(prefix='')=>status.textContent=prefix+(data?'Snapshot · '+utc(data.at):'');
  function render(){
   if(geoKeys.includes(id))revise=geography(surface,id,data,job);
   else ({predictions,attention,crypto,cycle,brief,history:historyDesk,insiders,power,currencies,companies,filings})[id](surface,data,job);
  }
  async function load(refresh){
   if(checking||job.aborted)return;
   checking=true;reload.disabled=true;notify(refresh?'Updating · ':'Loading…');
   try{
    const next=await get(id,job,refresh&&remote);
    if(job.aborted)return;
    if(data&&Date.parse(next.at)<Date.parse(data.at))throw Error('Older snapshot');
    data=next;
    if(revise)revise(data);else render();
    notify();
   }catch(error){
    if(job.aborted)return;
    notify('Update unavailable · ');
    if(!data)surface.innerHTML='<p role="alert">No observations available. Retry with the button above.</p>';
    else if(!(error instanceof TypeError||error.message==='Source unavailable'))console.warn(error);
   }finally{checking=false;if(!job.aborted)reload.disabled=false;}
  }
  let geography;
  if(geoKeys.includes(id))({geography}=await import('./office-geography.js'));
  if(job.aborted)return;
  $('footer').innerHTML=(refs[id]||refs.cycle)+(geography?' Map by '+ext('https://www.naturalearthdata.com/','Natural Earth')+' · '+ext('https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/','NASA Black Marble 2016')+'.':'');
  reload.onclick=()=>load(true);
  await load(false);
  if(job.aborted||!remote||id!=='ships')return;
  const tick=()=>{if(!document.hidden)load(true);};
  tick();const timer=setInterval(tick,60000);
  job.addEventListener('abort',()=>clearInterval(timer),{once:true});
 }
 if(key==='ships')tabs($('[data-sea]'),['Vessels','Chokepoints'],label=>show(label==='Vessels'?'ships':'traffic'));
 else await show(key);
}

function hub(root,pages,signal){
 const markers=[['ships',73,26],['orbit',84,9],['jets',58,15],['attention',23,34],['predictions',47,44],['power',36,20],['insiders',13,16],['crypto',70,56]];
 root.innerHTML=`<div class="obs-hub"><div class="obs-intro"><small>Longhand Office / Markets</small><h1>Alternative data</h1>
 <p>Trace shipping, activity and expectations across markets.</p><div>${link('managers','Fund holdings ↗')}${link('positioning','Futures positioning ↗')}</div></div>
 <div class="obs-scene"><canvas aria-hidden="true"></canvas>
 ${markers.map(([id])=>link(id)).join('')}</div></div>
 <nav class="obs-decks" aria-label="Data explorer">${pages.map(([id,label])=>`<a href="#market/${id}"><strong>${label} <span>↗</span></strong><div>Loading…</div></a>`).join('')}</nav>`;
 const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d'),img=new Image();
 const links=[...root.querySelectorAll('.obs-scene a')];
 const tones=['#92e0e1','#f0ce9a','#afbfe6','#e2a4be','#d8c3f3','#8bd3b8','#ffe3af','#88b7ed'];
 let focus=-1;
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||signal.aborted)return;
  canvas.width=w*2;canvas.height=h*2;ctx.scale(2,2);
  if(img.naturalWidth){
   ctx.save();ctx.globalAlpha=.92;
   for(let i=0;i<300;i++){
    const t=i/300,wide=(.83+.65*t)*w,y=h*(.14+.84*t*t*.32+.55*t);
    ctx.drawImage(img,0,t*img.height,img.width,img.height/300,(w-wide)/2,y,wide,h*(.55+.54*t)/300+.6);
   }
   ctx.restore();
  }
  ctx.globalCompositeOperation='lighter';
  markers.forEach(([,a,b],i)=>{
   const anchors=[[82,41],[83,10],[59,24],[15,48],[42,62],[33,27],[13,7],[76,70]];
   const [mx,my]=w<540?anchors[i]:[a,b],x=w*mx/100,y=h*my/100,bottom=h*Math.max(my/100+.18,.52+(i%5)*.077),color=tones[i];
   const link=links[i];link.style.left=x/w*100+'%';link.style.top=y/h*100+'%';
   const size=focus===i?23:14;
   for(let j=-6;j<=6;j++){
    ctx.beginPath();ctx.strokeStyle=color+'25';ctx.lineWidth=.75;ctx.moveTo(x+j*.55,y);
    ctx.quadraticCurveTo(x+j*1.4,(y+bottom)/2,x+j*4.3,bottom);ctx.stroke();
   }
   for(const [v,r] of [[bottom,21],[y,size]]){
    const g=ctx.createRadialGradient(x,v,0,x,v,r*2.5);g.addColorStop(0,color+'e0');g.addColorStop(.15,color+'55');g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(x-r*2.5,v-r*2.5,r*5,r*5);
    ctx.strokeStyle=color+'bb';ctx.beginPath();ctx.ellipse(x,v,r,r*.3,-.15,0,7);ctx.stroke();
   }
  });
 }
 links.forEach((a,i)=>{a.onmouseenter=a.onfocus=()=>{focus=i;draw();};a.onmouseleave=a.onblur=()=>{focus=-1;draw();};});
 const observer=new ResizeObserver(draw);observer.observe(canvas);
 img.onload=draw;img.src=new URL('office-night.webp',import.meta.url);
 signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
 const samples={currencies:r=>[Object.keys(r.at(-1)[1]).length+' currencies','ECB'],filings:r=>[r.length+' filings','SEC'],ships:r=>[r.length+' vessels','Baltic AIS'],orbit:r=>[num(r.reduce((a,x)=>a+x.n,0))+' detections','Satellite heat'],jets:r=>[r.length+' jets','ADS-B'],predictions:r=>[r.length+' contracts','Manifold'],insiders:r=>[r.length+' issuers','Nasdaq'],attention:r=>[r.length+' topics','Wikimedia'],power:r=>[compact(r.at(-1)[1])+' MWh','US Lower 48'],crypto:r=>[r.length+' assets','CoinGecko'],cycle:r=>[r[0].series.at(-1)[1].toLocaleString()+' claims','Initial claims'],history:r=>['S&P 500','Peak to trough'],brief:r=>['US session','FRED']};
 const pending=new Map();
 pages.forEach(async([id],i)=>{
  const out=root.querySelectorAll('.obs-decks a div')[i],key=dataset[id]||id;
  if(key==='companies'){out.innerHTML='<b>US &amp; Indonesia</b><small>Quotes and market map</small>';return;}
  if(!pending.has(key))pending.set(key,get(key,signal));
  try{
   const {rows,at}=await pending.get(key);if(signal.aborted)return;
   const [a,b]=samples[id](rows);
   out.innerHTML=`<b>${esc(a)}</b><small>${esc(b)} · ${dateOnly(at)}</small>`;
  }catch{if(!signal.aborted)out.textContent='No snapshot';}
 });
}
function predictions(root,data){
 const rows=data.rows.slice().sort((a,b)=>b.volume24-a.volume24||b.volume-a.volume);
 const saved=root.querySelector('.obs-orders')?{category:root.querySelector('[data-option][aria-pressed=true]')?.dataset.option,query:root.querySelector('input').value,order:root.querySelector('select').value,id:root.querySelector('.obs-contract')?.dataset.id}:null;
 let category='',q=saved?.query||'',selected=rows.find(m=>m.id===saved?.id),order=saved?.order||'volume24';
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div>
 <input type="search" aria-label="Search contracts" placeholder="Filter contracts…">
 <select aria-label="Rank contracts"><option value="volume24">24h volume</option><option value="change">Largest moves</option><option value="close">Closing soon</option><option value="p">Highest chance</option></select></div>
 <div class="obs-forecast"><div class="obs-book"><div class="obs-caption">Contract <span>Yes / Δ 24h</span></div><div class="obs-orders"></div></div>
 <div><div class="obs-caption">Market map <span>24h change · pp</span></div><div class="obs-heat"></div><div class="obs-contract" aria-live="polite"></div></div>
 <div class="obs-moves"></div></div>`;
 const $=s=>root.querySelector(s);
 const item=(m,i)=>`<button data-contract="${i}" title="${esc(m.name)}"><span>${esc(m.name)}<small>${esc(m.type)} · M${compact(m.volume24)} in 24h</small></span><span>${num(100*m.p)}%<small>${diff(change(m),'')}</small></span></button>`;
 function choose(m){
  selected=m;$('.obs-contract').dataset.id=m?.id||'';
  root.querySelectorAll('[data-contract]').forEach(b=>b.setAttribute('aria-pressed',String(rows[+b.dataset.contract]===m)));
  if(!m){$('.obs-contract').innerHTML='<p>No matches. Try another topic or search.</p>';return;}
  const closed=m.close<=Date.now();
  $('.obs-contract').innerHTML=`<div class="obs-caption">${m.type} · ${closed?'Close time passed':'Closes'} ${utc(m.close)}</div><h2>${esc(m.name)}</h2>
  <div class="obs-price"><strong>${num(m.p*100)}%</strong> Yes ${diff(change(m),' pp')}<span> No ${num((1-m.p)*100)}%</span></div>
  <div class="obs-meter" aria-hidden="true"><i></i></div>
  ${m.series?.length>1?spark(m.series.map(t=>t[1]),tone(change(m)),true)+'<small>Last '+m.series.length+' observations · '+dateOnly(m.series[0][0])+' to '+utc(m.series.at(-1)[0])+'</small>':'<small>Limited trade history</small>'}
  ${stats([['24h volume','M'+compact(m.volume24)],['Total volume','M'+compact(m.volume)],['Participants',num(m.count)]])}
  ${/^https:\/\/manifold\.markets\/[\w.-]+\/[\w.-]+$/.test(m.url)?ext(m.url,'Read resolution rules on Manifold'):''}`;
  $('.obs-meter i').style.width=100*m.p+'%';
 }
 function paint(){
  const filtered=matches(rows,q,category).sort((a,b)=>order==='close'?a.close-b.close:order==='change'?(Math.abs(change(b)??0)-Math.abs(change(a)??0)):b[order]-a[order]);
  $('.obs-orders').innerHTML=filtered.map(m=>item(m,rows.indexOf(m))).join('');
  const moves=filtered.filter(m=>change(m)!=null).sort((a,b)=>Math.abs(change(b))-Math.abs(change(a)));
  $('.obs-moves').innerHTML=`<div class="obs-caption">Manifold · ${filtered.length} contracts</div>
  ${stats([['Rising',moves.filter(m=>change(m)>0).length],['Falling',moves.filter(m=>change(m)<0).length]])}
  <h3>Largest moves</h3>${moves.filter(m=>change(m)!==0).slice(0,6).map(m=>item(m,rows.indexOf(m))).join('')}
  <small>Change in percentage points since the last observation at or before the 24h cutoff. A dash means no baseline.</small>`;
  $('.obs-heat').innerHTML=filtered.slice(0,24).map((m,i)=>`<button class="${tone(change(m))}" title="${esc(m.name)}" data-contract="${rows.indexOf(m)}"><span>${esc(m.name)}</span><b>${num(100*m.p)}% &nbsp;${diff(change(m),'')}</b></button>`).join('');
  $('.obs-heat').querySelectorAll('button').forEach(b=>b.style.setProperty('--intensity',Math.min(63,14+Math.sqrt(Math.abs(change(rows[+b.dataset.contract])||0))*12)+'%'));
  choose(filtered.includes(selected)?selected:filtered[0]);
 }
 root.querySelector('.obs-forecast').onclick=e=>{const b=e.target.closest('[data-contract]');if(b)choose(rows[+b.dataset.contract]);};
 $('input').oninput=e=>{q=e.target.value;paint();};$('select').onchange=e=>{order=e.target.value;paint();};
 $('input').value=q;$('select').value=order;
 const categories=['All','Rates','Economy','Markets','Crypto','Technology','World'].filter(k=>k==='All'||rows.some(m=>m.type===k));
 tabs($('.obs-pills'),categories,v=>{category=v==='All'?'':v;paint();},categories.includes(saved?.category)?saved.category:'All');
}

function plot(root,series,label,unit='',digits=2){
 const clean=series.filter(([,n])=>Number.isFinite(n));
 if(clean.length<2){root.textContent='Insufficient history';return;}
 const vals=clean.map(x=>x[1]),lo=Math.min(...vals),hi=Math.max(...vals);
 root.innerHTML=`<div class="obs-chart"><div class="obs-caption">${esc(label)} <output></output></div>
 <div class="obs-canvas">${spark(vals,'accent',true)}<i></i><em>${num(hi,digits)}</em><em>${num(lo,digits)}</em>
 <input type="range" aria-label="Inspect observations" min="0" max="${clean.length-1}" value="${clean.length-1}"></div>
 <div class="obs-caption">${esc(clean[0][0])}<span>${esc(clean.at(-1)[0])}</span></div></div>`;
 const input=root.querySelector('input');
 input.oninput=()=>{
  const [d,v]=clean[input.value],value=d+' · '+num(v,digits)+' '+unit;
  root.querySelector('output').textContent=value;
  input.setAttribute('aria-valuetext',value);
  root.querySelector('i').style.left=100*input.value/(clean.length-1)+'%';
 };
 input.oninput();
}
function attention(root,{rows}){
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><input placeholder="Find a topic…" aria-label="Find a topic" type="search"></div>
 <div class="obs-two"><div><div class="obs-caption">Daily article views <span>120 days</span></div><div class="obs-traces"></div></div>
 <div><div class="obs-caption">Reading date <output></output></div><input type="range" aria-label="Reading date" min="28">
 <h2>Above average</h2><div class="obs-leaders"></div></div></div>`;
 const dates=rows[0].series.map(x=>x[0]),slider=root.querySelector('input[type=range]'),search=root.querySelector('[type=search]');
 let category='All';
 slider.max=dates.length-1;slider.value=dates.length-1;
 function paint(){
  const index=+slider.value,day=dates[index];
  const items=matches(rows,search.value,category==='All'?'':category).map(m=>({...m,...attentionOn(m.series,day)}));
  root.querySelector('output').textContent=day;
  root.querySelector('.obs-traces').innerHTML=items.map(m=>`<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(m.name.replaceAll(' ','_'))}" target="_blank" rel="noopener noreferrer"><span>${esc(m.name)}</span>${spark(m.series.map(x=>x[1]),'accent')}<b>${compact(m.views)}</b></a>`).join('')||'<p>No matching articles.</p>';
  root.querySelector('.obs-traces').style.setProperty('--cursor',(100*index/(dates.length-1))+'%');
  root.querySelector('.obs-leaders').innerHTML=items.filter(x=>x.ratio>1).sort((a,b)=>b.ratio-a.ratio).map(x=>`<div class="obs-simple"><span>${esc(x.name)}</span><b class="pos">${num(x.ratio,2)}×</b></div>`).join('')||'<p>No observations above the 28-day average.</p>';
 }
 slider.oninput=search.oninput=paint;
 tabs(root.querySelector('.obs-pills'),['All',...new Set(rows.map(a=>a.type))],v=>{category=v;paint();});
}
function insiders(root,{rows,missing}){
 const trades=rows.flatMap(r=>r.trades.map(t=>({...t,sym:r.sym})));
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><input type="search" aria-label="Find an issuer" placeholder="Ticker…"></div><div class="obs-totals"></div>
 <div class="obs-two"><section><div class="obs-caption">Net activity by issuer <span>USD · 90 days</span></div><div class="obs-flows"></div></section>
 <section class="obs-issuer"></section></div><small>${rows.length} issuers sampled. No qualifying trade appears as a blank. ${missing.length?'Unavailable · '+esc(missing.join(', ')):''}</small>`;
 const $=s=>root.querySelector(s);
 let view='All',visible=[];
 const inspect=sym=>{
  const subset=visible.filter(x=>x.sym===sym).sort((a,b)=>b.day.localeCompare(a.day));
  const result=$('.obs-issuer');
  result.innerHTML=sym?`<div class="obs-caption">${sym} <span>${ext('https://www.nasdaq.com/market-activity/stocks/'+sym.toLowerCase()+'/insider-activity','Source filing data')}</span></div>
  <h2>${signDollar(subset.reduce((a,t)=>a+t.flow,0))} net</h2>
  <div class="obs-transactions">${subset.map(t=>`<div class="obs-simple"><span>${esc(t.action)} · ${esc(t.role)}<small>${t.day} · ${num(t.shares)} × $${num(t.price,2)}</small></span>${signDollar(t.flow)}</div>`).join('')}</div>`:'<p>No matching transactions.</p>';
  root.querySelectorAll('[data-sym]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sym===sym));
 };
 function paint(){
  const query=$('input').value.toUpperCase().trim();
  visible=trades.filter(t=>t.sym.includes(query)&&(view==='All'||(view==='Buys'?t.flow>0:view==='Sales'?t.flow<0:!t.action.includes('Automatic'))));
  const totals=Object.entries(Object.groupBy(visible,t=>t.sym)).map(([sym,list])=>({sym,n:list.length,flow:list.reduce((a,t)=>a+t.flow,0)})).sort((a,b)=>Math.abs(b.flow)-Math.abs(a.flow));
  const buys=visible.reduce((s,t)=>s+Math.max(0,t.flow),0),sells=visible.reduce((s,t)=>s+Math.min(0,t.flow),0);
  $('.obs-totals').innerHTML=stats([['Net value',signDollar(buys+sells)],['Bought',signDollar(buys)],['Sold',signDollar(sells)],['Transactions',visible.length],['Issuers',totals.length]]);
  $('.obs-flows').innerHTML=totals.map(x=>`<button data-sym="${x.sym}"><b>${x.sym}</b><span>${x.n} trades</span><i class="${tone(x.flow)}"></i>${signDollar(x.flow)}</button>`).join('');
  $('.obs-flows').querySelectorAll('i').forEach((el,i)=>el.style.width=100*Math.abs(totals[i].flow)/(Math.abs(totals[0].flow)||1)+'%');
  inspect(totals[0]?.sym);
 }
 $('.obs-flows').onclick=e=>inspect(e.target.closest('button')?.dataset.sym);
 $('input').oninput=paint;tabs($('.obs-pills'),['All','Buys','Sales','Exclude automatic'],v=>{view=v;paint();});
}
function power(root,{rows}){
 const last=rows.at(-1),mean=rows.slice(-7).reduce((a,b)=>a+b[1],0)/7;
 root.innerHTML=stats([['Latest · '+last[0],num(last[1],0)+' MWh'],['7-day mean',num(mean,0)],['Daily change',diff(delta(rows.slice(-2).map(x=>x[1])))],['7 days',diff(delta(rows.slice(-8).map(x=>x[1]))) ]])+'<div class="obs-plot"></div>';
 plot(root.lastChild,rows,'Lower 48 · US electricity demand','MWh',0);
}
function cycle(root,{rows}){
 const metrics=rows.filter(m=>!['SP500','USREC'].includes(m.id));
 tabsShell(root,['Recession watch','Fed & rates','Inflation and jobs'],(area,label)=>{
  const items=label==='Recession watch'?metrics.slice(0,4):label==='Fed & rates'?metrics.slice(5,9):[metrics[4],...metrics.slice(9)];
  area.innerHTML=`<div class="obs-two"><section><div class="obs-plot"></div><div class="obs-pills"></div><p></p></section><div class="obs-series"></div></div>`;
  area.querySelector('.obs-series').innerHTML=items.map((m,i)=>`<button data-index="${i}"><span>${m.name}<small>${m.series.at(-1)[0]}</small></span>${spark(m.series.map(x=>x[1]),'accent')}<b>${num(m.series.at(-1)[1],2)} ${m.unit}</b></button>`).join('');
  function select(i){
   const m=items[i];
   area.querySelectorAll('[data-index]').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
   area.querySelector('p').innerHTML=ext('https://fred.stlouisfed.org/series/'+m.id,'Method and data · '+m.id)+' · '+(label==='Recession watch'?'No single indicator establishes a recession.':'Use the observation date when comparing releases.');
   tabs(area.querySelector('.obs-pills'),['1Y','3Y','5Y','Full sample'],range=>{
    const since=Date.parse(m.series.at(-1)[0])-(parseInt(range)||100)*365.25*86400000;
    plot(area.querySelector('.obs-plot'),m.series.filter(([d])=>Date.parse(d)>=since),m.name,m.unit);
   });
  }
  area.querySelector('.obs-series').onclick=e=>{const b=e.target.closest('button');if(b)select(+b.dataset.index);};select(0);
 });
}
function historyDesk(root,{rows}){
 const series=rows.find(x=>x.id==='SP500').series;
 const {line,periods}=episodes(series);
 const visible=periods.filter(x=>x.depth<=-2);
 root.innerHTML=`<div class="obs-two"><section><div class="obs-plot"></div><div class="obs-episode"></div><button data-all>Show full sample ↗</button></section>
 <section><div class="obs-caption">Drawdowns of 2% or more <span>Peak to trough</span></div>
 <div class="obs-periods">${visible.map((x,i)=>`<button class="obs-simple" data-period="${i}"><span>${x.peak[0]} → ${x.low[0]}<small>${x.end?'Recovered '+x.end[0]:'Open at sample end'}</small></span>${diff(x.depth)}</button>`).join('')}</div></section></div>`;
 function show(i){
  const p=visible[i],end=p?.end?.[0]||line.at(-1)[0];
  root.querySelectorAll('[data-period]').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  plot(root.querySelector('.obs-plot'),p?line.filter(([d])=>d>=p.peak[0]&&d<=end):line,'S&P 500 · Below running peak','%');
  root.querySelector('.obs-episode').innerHTML=p?stats([['Peak',num(p.peak[1],2)],['Low',num(p.low[1],2)],['Drawdown',diff(p.depth)]]):'<p>Daily closes. Each episode starts at the previous high and ends at recovery or the last observation.</p>';
 }
 root.querySelector('[data-all]').onclick=()=>show(-1);root.querySelector('.obs-periods').onclick=e=>show(+e.target.closest('button')?.dataset.period);show(-1);
}
function brief(root,{rows}){
 const sp=rows.find(x=>x.id==='SP500').series;
 const instruments=['BAA10Y','T10Y3M','DGS2','DGS10','DFII10','SP500'].map(id=>rows.find(m=>m.id===id));
 const days=sp.filter(([d])=>instruments.every(m=>m.series.some(x=>x[0]===d))).slice(-90);
 root.innerHTML=`<div class="obs-two"><section><div class="obs-caption">Chart of the day <select aria-label="Session">${days.slice(1).reverse().map(([d])=>'<option>'+d+'</option>').join('')}</select></div>
 <div class="obs-plot"></div></section><div class="obs-note"></div></div>`;
 function render(){
  const i=days.findIndex(d=>d[0]===root.querySelector('select').value),day=days[i][0];
  const moves=instruments.map(m=>m.series.filter(([d])=>d===day||d===days[i-1][0]).map(x=>x[1]));
  const ret=delta(moves[5]),spread=(moves[3][1]-moves[2][1])*100;
  root.querySelector('.obs-note').innerHTML=`<small>US markets · ${day}</small><h2>S&P 500 ${ret>0?'gains':ret<0?'falls':'flat'} ${num(Math.abs(ret),2)}%</h2>
   <p>The index closed at ${num(days[i][1],2)}. The 10-year Treasury yielded ${num(moves[3][1],2)}%, ${num(Math.abs(spread))} bp ${spread>=0?'above':'below'} the 2-year.</p>
   ${instruments.map((m,k)=>`<div class="obs-simple"><span>${m.name}</span>${m.id==='SP500'?diff(ret):diff((moves[k][1]-moves[k][0])*100,' bp')}</div>`).join('')}
   <small>Calculated from common dates · Previous session ${days[i-1][0]}</small>
   <p>${link('history','Market history →')} &nbsp; ${link('cycle','Fed & rates →')}</p>`;
  plot(root.querySelector('.obs-plot'),sp.filter(x=>x[0]<=day).slice(-60),'60 sessions · S&P 500','points');
 }
 root.querySelector('select').onchange=render;render();
}
function crypto(root,data,signal){
 const {rows,sentiment,chain,stable,exchanges,deriv}=data;
 const score=sentiment.at(-1);
 tabsShell(root,['Prices','Compare','Where it trades','Derivatives','Stablecoins','DeFi','Bitcoin network','Fear & Greed'],(area,label)=>{
  const table=(head,items)=>{
   area.innerHTML=`<div class="obs-table"><table><thead><tr>${head.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${items.map(xs=>'<tr>'+xs.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  };
  if(label==='Prices'){
   area.innerHTML=`<div class="obs-two"><section><div class="obs-totals"></div><div class="obs-plot"></div></section><div class="obs-series">${rows.map((c,i)=>`<button data-coin="${i}"><span>${esc(c.sym)}<small>$${num(c.price,c.price<1?6:2)}</small></span>${spark(c.series,tone(c.change))}${diff(c.change)}</button>`).join('')}</div></div>`;
   function pick(i){
    const c=rows[i];area.querySelectorAll('[data-coin]').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    area.querySelector('.obs-totals').innerHTML=stats([[c.name,'$'+num(c.price,c.price<1?6:2)],['24h',diff(c.change)],['Market cap','$'+compact(c.cap)],['Volume','$'+compact(c.volume)]]);
    plot(area.querySelector('.obs-plot'),c.series.map((v,j)=>['Sample '+(j+1),v]),c.sym+' · 7 days through '+dateOnly(c.t),'USD',c.price<1?6:2);
   }
   area.querySelector('.obs-series').onclick=e=>{const b=e.target.closest('button');if(b)pick(+b.dataset.coin);};pick(0);
  }else if(label==='Compare'){
   const options=rows.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('');
   area.innerHTML='<div class="obs-filter"><select aria-label="First asset">'+options+'</select><select aria-label="Second asset">'+options+'</select></div><div class="obs-pair"></div>';
   const [a,b]=area.querySelectorAll('select');b.value=1;
   function pair(){
    const x=rows[a.value],y=rows[b.value];
    const vals=[x,y].map(m=>m.series.map(n=>100*(n/m.series[0]-1)));
    const min=Math.min(...vals.flat()),max=Math.max(...vals.flat());
    area.lastChild.innerHTML=stats([[x.name,diff(vals[0].at(-1))],[y.name,diff(vals[1].at(-1))],['Difference',diff(vals[0].at(-1)-vals[1].at(-1),' pp')]])+'<div class="obs-canvas">'+vals.map((v,i)=>spark(v,i?'second':'accent',false,[min,max])).join('')+'</div><small>Sampled 7-day change from each starting price. Gold is the first asset, blue the second.</small>';
   }
   a.onchange=b.onchange=pair;pair();
  }else if(label==='Where it trades')exchangeEarth(area,exchanges,signal);
  else if(label==='DeFi'){
   area.innerHTML='<p>Loading protocols…</p>';
   const active=area.firstChild;
   get('protocols',signal).then(feed=>{
    if(!active.isConnected)return;
    table(['Protocol','Sector','Chains','TVL · USD','24h'],feed.rows.map(x=>[esc(x.name),esc(x.type),num(x.chains),compact(x.tvl),diff(x.change)]));
    area.insertAdjacentHTML('afterbegin','<small>DefiLlama · '+utc(feed.at)+'</small>');
   }).catch(()=>{if(active.isConnected)active.textContent='Protocol data unavailable.';});
  }
  else if(label==='Derivatives')table(['Perpetual','Market','Open interest · USD','Funding','Volume · USD'],deriv.map(x=>[esc(x.sym),esc(x.market),compact(x.oi),diff(x.rate),compact(x.vol)]));
  else if(label==='Stablecoins')table(['USD token','Price · USD','Circulating','7-day supply'],stable.map(x=>[esc(x.name),num(x.price,5),compact(x.amount),diff(delta([x.week,x.amount]))]));
  else if(label==='Bitcoin network')area.innerHTML=stats([['Block height',num(chain.height)],['Pending transactions',num(chain.pending)],['Medium fee',num(chain.fee)+' sat/kB']])+'<p>BlockCypher · '+utc(chain.t)+'</p>';
  else{
   area.innerHTML='<h2>'+num(score[1])+' / 100 · '+esc(score[2])+'</h2><div class="obs-plot"></div>';plot(area.lastChild,sentiment,'Alternative.me · Bitcoin sentiment','/ 100');
  }
 });
}

function currencies(root,{rows}){
 const keys=Object.keys(rows.at(-1)[1]).sort();
 let base='USD',quote='IDR';
 const opts=keys.map(v=>'<option>'+v+'</option>').join('');
 root.innerHTML=`<div class="obs-filter"><div>Base <select aria-label="Base currency">${opts}</select> <button data-flip aria-label="Swap currencies">⇄</button> Quote <select aria-label="Quote currency">${opts}</select></div><small>ECB · ${rows.at(-1)[0]}</small></div>
 <div class="obs-two"><section><div class="obs-totals"></div><div class="obs-plot"></div></section><section><div class="obs-caption">Day change by pair <span>Reference rates</span></div><div class="obs-series"></div></section></div>`;
 const [a,b]=root.querySelectorAll('select'),list=root.querySelector('.obs-series');
 function paint(){
  a.value=base;b.value=quote;
  const rates=keys.filter(x=>x!==base).map(x=>{
   const series=rows.filter(([,r])=>r[base]&&r[x]).map(([d,r])=>[d,r[x]/r[base]]);
   return {x,series,day:delta(series.slice(-2).map(v=>v[1]))};
  }).sort((x,y)=>y.day-x.day);
  const selected=rates.find(m=>m.x===quote);
  if(!selected)return;
  list.innerHTML=rates.map(m=>`<button data-pair="${m.x}" aria-pressed="${m.x===quote}">${base}/${m.x}${spark(m.series.map(v=>v[1]),tone(m.day))}${diff(m.day)}</button>`).join('');
  const values=selected.series.map(v=>v[1]),digits=values.at(-1)<.01?8:5;
  root.querySelector('.obs-totals').innerHTML=stats([[base+'/'+quote,num(values.at(-1),digits)],['1 session',diff(selected.day)],['5 sessions',diff(delta(values.slice(-6)))],['20 sessions',diff(delta(values.slice(-21)))]]);
  plot(root.querySelector('.obs-plot'),selected.series,quote+' per '+base,quote,digits);
 }
 a.onchange=()=>{if(a.value===quote)quote=base;base=a.value;paint();};
 b.onchange=()=>{if(b.value===base)base=quote;quote=b.value;paint();};
 root.querySelector('[data-flip]').onclick=()=>{[base,quote]=[quote,base];paint();};
 list.onclick=e=>{const k=e.target.closest('button')?.dataset.pair;if(k){quote=k;paint();}};paint();
}
function filings(root,{rows}){
 tabsShell(root,rows.map(r=>r.ticker),(area,ticker)=>{
  const row=rows.find(r=>r.ticker===ticker),a=row.annual;
  const facts=a.facts.filter(f=>Number.isFinite(f.value)),byKey=Object.fromEntries(facts.map(f=>[f.key,f.value]));
  const n=byKey.netIncome,rev=byKey.revenue,free=byKey.operatingCashflow-byKey.capex;
  const url='https://www.sec.gov/Archives/edgar/data/'+Number(row.cik)+'/'+a.accession.replaceAll('-','')+'/'+a.accession+'-index.html';
  area.innerHTML=`<div class="obs-two"><div>
  <h2>${ticker} · ${esc(a.form)}</h2><p>${a.start} — ${a.end} · Filed ${a.filed}</p>
  ${stats([['Revenue',rev?'$'+compact(rev):'—'],['Net income',Number.isFinite(n)?signDollar(n):'—'],['Net margin',rev&&Number.isFinite(n)?num(n*100/rev,2)+'%':'—'],['Free cash flow',Number.isFinite(free)?signDollar(free):'—']])}
  <p>Net margin divides net income by revenue. Free cash flow subtracts capital expenditure from operating cash flow.</p>
  ${ext(url,'Open filing on EDGAR')} &nbsp; ${link('insiders','Insider transactions →')}
  </div><div><div class="obs-caption">Reported facts <span>Value</span></div>${facts.map(f=>`<div class="obs-simple"><span>${esc(f.key.replace(/([A-Z])/g,' $1'))}<small>${esc(f.tag)}</small></span><b>${num(f.value,3)}<small>${esc(f.unit)}</small></b></div>`).join('')}</div></div>`;
 });
}
function companies(root,{rows}){
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><input type="search" aria-label="Company or ticker" placeholder="Company or ticker…"><select aria-label="Sort companies"><option>Market cap</option><option>Gainers</option><option>Decliners</option><option>Volume</option></select></div>
 <div class="obs-two"><div><div class="obs-caption">Market map <span></span></div><div class="obs-heat"></div><div class="obs-totals"></div><div class="obs-plot"></div></div><div><div class="obs-caption">Instrument <span>Price · 1 session</span></div><div class="obs-series"></div><button data-more>Show more ↓</button></div></div>`;
 const $=s=>root.querySelector(s);
 let market='US',items=[],limit=80;
 function show(i){
  const q=items[i];
  root.querySelectorAll('[data-equity]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.equity===i)));
  if(!q){$('.obs-totals').innerHTML='<p>No matches.</p>';$('.obs-plot').replaceChildren();return;}
  $('.obs-totals').innerHTML=`<h2>${esc(q.name||q.symbol)}</h2>`+stats([[q.symbol+' · '+q.currency,num(q.price,3)],['Daily',diff(q.change?.percent)],['Capitalization',compact(q.marketCap)],['Volume',compact(q.volume)]]);
  plot($('.obs-plot'),(q.history||[]).map(x=>[x.date,x.close]),q.symbol+' · Published closes',q.currency);
 }
 function more(){
  $('.obs-series').innerHTML=items.slice(0,limit).map((q,i)=>`<button data-equity="${i}"><span>${esc(q.symbol)}<small>${esc(q.name)}</small></span><span>${num(q.price,3)}<small>${esc(q.marketDate)}</small></span>${diff(q.change?.percent)}</button>`).join('');
  $('[data-more]').hidden=limit>=items.length;
 }
 function paint(){
  const search=$('input').value.toLowerCase().trim(),order=$('select').value;
  const rank=q=>order==='Market cap'?q.marketCap:order==='Volume'?q.volume:q.change?.percent==null?null:q.change.percent*(order==='Gainers'?1:-1);
  items=rows.filter(q=>q.market===market&&(q.symbol+' '+q.name).toLowerCase().includes(search)).sort((x,y)=>(rank(y)??-Infinity)-(rank(x)??-Infinity));
  $('.obs-caption span').textContent=num(items.length)+' instruments';
  $('.obs-heat').innerHTML=items.slice(0,24).map((q,i)=>`<button data-equity="${i}" class="${tone(q.change?.percent)}" title="${esc(q.name)}"><span>${esc(q.symbol)}</span>${diff(q.change?.percent)}</button>`).join('');
  $('.obs-heat').querySelectorAll('button').forEach((b,i)=>b.style.setProperty('--intensity',Math.min(63,18+Math.abs(items[i].change?.percent||0)*7)+'%'));
  limit=80;more();show(0);
 }
 $('.obs-two').onclick=e=>{const b=e.target.closest('[data-equity]');if(b)show(+b.dataset.equity);};
 $('[data-more]').onclick=()=>{limit+=80;more();};
 $('input').oninput=$('select').onchange=paint;
 tabs($('.obs-pills'),['United States','Indonesia'],label=>{market=label==='Indonesia'?'IDX':'US';paint();});
}

// Country anchors indicate legal registration, never the physical location of a trade.
const capitals={
 'United States':[-77,39],Seychelles:[55.45,-4.62],'Cayman Islands':[-81.4,19.3],Panama:[-79.52,8.98],
 'British Virgin Islands':[-64.62,18.42],Luxembourg:[6.1,49.6],Malta:[14.5,35.89],Netherlands:[4.9,52.37],
 'Hong Kong':[114.17,22.3],Comoros:[43.26,-11.7],'Saint Vincent and the Grenadines':[-61.2,13.16],
 Thailand:[100.5,13.75],'South Korea':[127,37.56],Lithuania:[25.3,54.7],Gibraltar:[-5.35,36.14],Spain:[-3.7,40.4],
 Singapore:[103.85,1.29],Japan:[139.7,35.7],'Costa Rica':[-84.08,9.93],Estonia:[24.75,59.44],
 'South Africa':[28.2,-25.75],Taiwan:[121.56,25],Philippines:[121,14.6],'Isle of Man':[-4.48,54.15],
 Indonesia:[106.84,-6.18],Turkey:[32.86,39.93],Italy:[12.5,41.9],India:[77.2,28.6],Bahamas:[-77.35,25.05],
 'United Kingdom':[-.13,51.5],Austria:[16.37,48.2],Samoa:[-171.75,-13.84]
};
function exchangeEarth(root,exchanges,signal){
 const groups=Object.entries(Object.groupBy(exchanges,x=>x.country||'Unreported')).map(([name,venues])=>({
  name,venues,point:Object.hasOwn(capitals,name)?capitals[name]:null,volume:venues.reduce((a,x)=>a+(x.volume||0),0)
 })).sort((a,b)=>b.volume-a.volume);
 const total=groups.reduce((a,x)=>a+x.volume,0);
 root.innerHTML=`<div class="obs-two"><section><canvas class="exchange-earth" tabindex="0" aria-label="Exchange registration globe. Drag or use arrow keys to rotate."></canvas>
 <div class="obs-caption">Drag to rotate <span>Country of registration · Natural Earth</span></div>
 <div class="obs-venue"></div></section><div><div class="obs-caption">Reported 24h volume <span>BTC · ${exchanges.length} venues</span></div>
 <div class="obs-series">${groups.map((g,i)=>`<button class="obs-simple" data-country="${i}"><span>${esc(g.name)}<small>${g.venues.length} venues</small></span><span>${compact(g.volume)} BTC</span><b>${num(100*g.volume/total)}%</b></button>`).join('')}</div></div></div>`;
 const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d'),img=new Image(),radian=Math.PI/180;
 let spin=0,tilt=0,drag,focus,frame,source,pins=[];
 canvas.width=760;canvas.height=610;
 const cx=380,cy=300,radius=278;
 const sphere=document.createElement('canvas');sphere.width=sphere.height=radius*2;
 const sc=sphere.getContext('2d'),target=sc.createImageData(radius*2,radius*2);
 const pixels=[];
 for(let y=0;y<radius*2;y++)for(let x=0;x<radius*2;x++){
  const a=(x-radius)/radius,b=(radius-y)/radius,d=1-a*a-b*b;
  if(d<0)continue;
  const z=Math.sqrt(d),shine=Math.max(.12,z*.68+b*.37+a*.38);
  pixels.push(4*(y*radius*2+x),a,b,z,shine,Math.pow(1-z,3));
 }
 function draw(){
  frame=0;if(!source||!canvas.isConnected||signal.aborted)return;
  const c=Math.cos(tilt),s=Math.sin(tilt),dest=target.data,ox=spin*1080/Math.PI;
  for(let i=0;i<pixels.length;i+=6){
   const j=pixels[i],a=pixels[i+1],b=pixels[i+2],z=pixels[i+3],lit=pixels[i+4],rim=pixels[i+5];
   const col=Math.floor(3240+Math.atan2(a,z*c-b*s)*1080/Math.PI+ox)%2160;
   const row=Math.max(0,Math.min(1079,Math.floor(540-Math.asin(Math.max(-1,Math.min(1,b*c+z*s)))*1080/Math.PI)));
   const u=(row*2160+col)*4;
   dest[j]=source[u]*lit*.86+100*rim;dest[j+1]=source[u+1]*lit*.94+158*rim;
   dest[j+2]=source[u+2]*lit+245*rim;dest[j+3]=255;
  }
  sc.putImageData(target,0,0);ctx.clearRect(0,0,760,610);
  ctx.shadowColor='#7eb5ff';ctx.shadowBlur=24;ctx.drawImage(sphere,cx-radius,cy-radius);ctx.shadowBlur=0;
  pins=[];
  for(const g of groups)if(g.point){
   const lam=g.point[0]*radian-spin,phi=g.point[1]*radian,depth=Math.cos(phi)*Math.cos(lam);
   if(depth*c+Math.sin(phi)*s<=0)continue;
   const x=cx+radius*Math.cos(phi)*Math.sin(lam),y=cy-radius*(Math.sin(phi)*c-depth*s);
   pins.push({x,y,g});
   ctx.fillStyle=g===focus?'#fff6b2':'#ffdf9a';ctx.strokeStyle='#101725';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.arc(x,y,g===focus?8:4,0,7);ctx.fill();ctx.stroke();
  }
  const mark=pins.find(v=>v.g===focus);
  if(mark){
   const {x,y,g}=mark,h=y>135?-74:75;
   ctx.strokeStyle='#ffe2ad';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+h);ctx.stroke();
   ctx.font='bold 21px sans-serif';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle='#08111d';ctx.fillStyle='#fff4d4';
   ctx.strokeText(g.name,x,y+h+(h<0?-8:24));ctx.fillText(g.name,x,y+h+(h<0?-8:24));
  }
 }
 const request=()=>{if(!frame)frame=requestAnimationFrame(draw);};
 function pick(g){
  focus=g;
  if(g.point){spin=g.point[0]*radian;tilt=g.point[1]*radian;}
  root.querySelectorAll('[data-country]').forEach(b=>b.setAttribute('aria-pressed',String(groups[b.dataset.country]===g)));
  root.querySelector('.obs-venue').innerHTML=`<h2>${esc(g.name)} · ${num(g.volume*100/total)}% of sample</h2>
  ${g.venues.map(v=>`<div class="obs-simple"><span>${esc(v.name)}</span><b>${num(v.volume,0)} BTC</b></div>`).join('')}`;
  request();
 }
 root.querySelector('.obs-series').onclick=e=>{const b=e.target.closest('button');if(b)pick(groups[b.dataset.country]);};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,spin,tilt];};
 canvas.onpointermove=e=>{
  if(!drag)return;
  spin=(drag[2]-(e.clientX-drag[0])*3/canvas.clientWidth)%(Math.PI*2);
  tilt=Math.max(-1.5,Math.min(1.5,drag[3]+(e.clientY-drag[1])*3/canvas.clientHeight));request();
 };
 canvas.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){
   const x=e.offsetX*canvas.width/canvas.clientWidth,y=e.offsetY*canvas.height/canvas.clientHeight;
   const hit=pins.find(p=>Math.hypot(x-p.x,y-p.y)<13);if(hit)pick(hit.g);
  }
  drag=null;
 };
 canvas.onpointercancel=()=>drag=null;
 canvas.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return;e.preventDefault();
  spin=(spin+({ArrowRight:.22,ArrowLeft:-.22}[e.key]||0))%(2*Math.PI);
  tilt=Math.max(-1.5,Math.min(1.5,tilt+({ArrowDown:-.16,ArrowUp:.16}[e.key]||0)));request();
 };
 img.onload=()=>{
  const tex=document.createElement('canvas');tex.width=2160;tex.height=1080;
  const brush=tex.getContext('2d');brush.drawImage(img,0,0,2160,1080);
  source=brush.getImageData(0,0,2160,1080).data;request();
 };
 img.src=new URL('office-earth.webp',import.meta.url);pick(groups.find(g=>g.name==='Singapore')||groups[0]);
}
