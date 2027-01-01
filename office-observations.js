import {liveStrip,instrument,takeFx} from './office-live.js';
import {probe,trace,setReading} from './office-trace.js';
import {rangeFinder} from './office-range.js';
import {desks,title,change,episodes,attentionOn,matches,esc,num,compact,utc,tone,diff,stat,ext,spark,sparkPath,delta,policySeries} from './observation-model.js';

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
import {rooms,roomData,showRoom,attribution,introduce,cycleTimeline} from './office-desks.js';
const dataset={brief:'cycle',history:'cycle'};
const get=async(key,signal,update=false)=>{
 if(rooms.includes(key))return roomData(key,signal,get);
 if(key==='banks'){
  const [{CONTEXT_COUNTRIES},response]=await Promise.all([import('./macro-context-contract.js'),fetch(new URL('data/macro-extended.json',import.meta.url),{signal})]);
  if(!response.ok)throw Error('BIS archive unavailable');
  const data=await response.json(),rows=policySeries(data,CONTEXT_COUNTRIES);
  if(!rows.length)throw Error('BIS archive empty');
  return {rows,at:data.generatedAt};
 }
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
 banks:ext('https://data.bis.org/topics/CBPOL','BIS central bank policy rates')+' · Daily reported observations. Definitions vary by economy. Changes use the last available report at or before the comparison date. A basis point is 0.01 percentage point.',
 companies:'Yahoo Finance · Published US and Indonesian instruments, including funds. Daily moves use each instrument’s own previous close. Size ranks within the selected market only.',
 filings:ext('https://www.sec.gov/edgar/search/','SEC EDGAR')+' · Annual company facts as filed. Missing figures are omitted. Fiscal years may differ.',
 currencies:ext('https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html','European Central Bank')+' · Reference rates. Currency crosses use the same EUR fixing date. Indicative only.',
 ships:'Baltic commercial AIS · Fintraffic / '+ext('https://www.digitraffic.fi/en/marine-traffic/','Digitraffic')+' · '+ext('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · Filtered positions from the past 24 hours. Trails join recorded fixes. For research only.',
 traffic:ext('https://portwatch.imf.org/','IMF PortWatch')+' · Daily ship transits. Locations are approximate. Change compares the same passage seven days earlier.',
 jets:ext('https://www.adsb.lol/','adsb.lol')+' · '+ext('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')+' · Selected jet models with recent position reports. Snapshot identifiers are anonymous and reset on update. '+ext('./observations-jets.json','Download adapted snapshot'),
 orbit:ext('https://firms.modaps.eosdis.nasa.gov/','NASA FIRMS')+' · NOAA-20 VIIRS 24h · Nominal and high confidence hotspots aggregated by 1° cell. Heat can come from fire or industry. Night filters observations taken in darkness.',
 predictions:'Data aggregated by '+ext('https://pdata.world/data','pdata.world')+' from Polymarket and Kalshi · '+ext('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · Filtered and grouped two-sided quotes. Source data © each venue. Volume units differ across venues. '+ext('https://manifold.markets/','Manifold')+' uses virtual Mana. Research only. No orders.',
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
 host.innerHTML=`<nav class="obs-nav" aria-label="Market research">${link('signals','All signals')}<select aria-label="All research pages"><option disabled value="">More pages</option>${pages.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select></nav>
 <header><h1>${title(key)}</h1><div class="obs-info"><span role="status">Loading observations…</span><button data-reload>Refresh</button></div></header>
 ${key==='ships'?'<div class="obs-pills" data-sea></div>':''}<div class="obs-surface"></div><footer></footer>`;
 const $=s=>host.querySelector(s),surface=$('.obs-surface'),status=$('[role=status]'),reload=$('[data-reload]');
 const here=$('a[href="#market/'+key+'"]'),jump=$('.obs-nav select');
 here?.setAttribute('aria-current','page');
 jump.value=here&&host.clientWidth>1070?'':key;
 jump.onchange=()=>{if(jump.value)location.hash='#market/'+jump.value;};
 const local=!!document.querySelector('meta[name="office-source-preview"]')||['4173','4174'].includes(location.port)&&['127.0.0.1','localhost'].includes(location.hostname);
 let active;
 signal.addEventListener('abort',()=>active?.abort(),{once:true});
 async function show(id,global=false){
  active?.abort();active=new AbortController();reload.disabled=false;
  const job=active.signal;
  surface.onclick=null;surface.replaceChildren();
  let data,revise,checking=false,cleanup;
  const remote=local&&!rooms.includes(id)&&!['power','filings','companies','banks'].includes(id);
  reload.hidden=id==='lab';
  reload.textContent=remote?'Refresh':'Reload';
  const notify=(prefix='')=>{
   const mana=id==='predictions'&&surface.querySelector('[data-venues] [aria-pressed=true]')?.dataset.option==='Manifold';
   status.textContent=prefix+(id==='lab'?'Illustrative inputs':data?(id==='calendar'?'BLS · ':id==='map'?'BIS · ':'Snapshot · ')+utc(mana?data.predictions.at:data.at):'');
  };
  let decoration;
  job.addEventListener('abort',()=>decoration?.abort(),{once:true});
  async function render(){
   decoration?.abort();decoration=new AbortController();
   const scene=decoration.signal,helpers={plot,tabs,stats,signal:scene};
   if(id==='challenge'||id==='lab'){
    const {practice}=await import('./office-practice.js');
    if(!job.aborted)practice(surface,id,data,helpers);
    return;
   }
   if(id==='banks'){cleanup?.();cleanup=banks(surface,data);return;}
   if(rooms.includes(id))showRoom(surface,id,data,helpers);
   else if(geoKeys.includes(id))revise=geography(surface,id,data,job);
   else ({predictions,attention,crypto,cycle,brief,history:historyDesk,insiders,power,currencies,companies,filings})[id](surface,data,scene);
   introduce(surface,id,data,scene);
  }
  async function load(refresh){
   if(checking||job.aborted)return;
   checking=true;reload.disabled=true;notify(refresh?'Updating · ':'Loading…');
   try{
    let next;
    if(id==='predictions'){
     const community=surface.querySelector('[data-venues] [aria-pressed=true]')?.dataset.option==='Manifold';
     const [exchanges,mana]=await Promise.all([['venues',!community],['predictions',community]].map(([key,chosen])=>
      data&&!chosen?data[key]:get(key,job,refresh&&remote&&chosen)));
     next={venues:exchanges,predictions:mana,at:exchanges.at,rows:[...exchanges.rows,...mana.rows.map(m=>({...m,venue:'Manifold'}))]};
    }else next=await get(id,job,refresh&&remote);
    if(job.aborted)return;
    if(data&&Date.parse(next.at)<Date.parse(data.at))throw Error('Older snapshot');
    data=next;
    if(revise)revise(data);else await render();
    if(job.aborted)return;
    notify();
   }catch(error){
    if(job.aborted)return;
    notify('Update unavailable · ');
    if(!data){
     surface.innerHTML='<p role="alert">No observations available. Retry with the button above.</p>';
     try{
      if(id==='map'){
       showRoom(surface,id,{rows:[],policy:[]},{plot,tabs,stats,signal:job});
       surface.insertAdjacentHTML('afterbegin','<p role="alert">No observations available. Retry with the button above.</p>');
      }else if(['fed','currencies','crypto','companies'].includes(id))introduce(surface,id,{rows:[]},job);
     }catch(error){console.warn(error);}
    }
    else if(!(error instanceof TypeError||error.message==='Source unavailable'))console.warn(error);
   }finally{checking=false;if(!job.aborted)reload.disabled=false;}
  }
  job.addEventListener('abort',()=>cleanup?.(),{once:true});
  let geography;
  if(geoKeys.includes(id))({geography}=await import('./office-geography.js'));
  if(job.aborted)return;
  $('footer').innerHTML=(attribution[id]||refs[id]||refs.cycle)+(geography?' Map by '+ext('https://www.naturalearthdata.com/','Natural Earth')+' · '+ext('https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/','NASA Black Marble 2016')+'.':'');
  if(global){
   $('footer').innerHTML='Filtered commercial vessel reports via '+ext('https://openwaters.io/ais/#license','Open Waters AIS')+' · Coverage depends on local receivers. Overview positions are approximate and sampled. Zoom in for individual reports. Personal research only. Unsuitable for navigation. Base map by Natural Earth and NASA.';
   reload.textContent='Refresh';
   geography(surface,id,{rows:[],global:true},job,{status,reload});
   return;
  }
  reload.onclick=()=>load(true);
  await load(false);
  if(job.aborted||!remote||id!=='ships')return;
  const tick=()=>{if(!document.hidden)load(true);};
  tick();const timer=setInterval(tick,60000);
  job.addEventListener('abort',()=>clearInterval(timer),{once:true});
 }
 if(key==='ships')tabs($('[data-sea]'),['Vessels','Baltic archive','Chokepoints'],label=>show(label==='Chokepoints'?'traffic':'ships',label==='Vessels'));
 else await show(key);
}

function hub(root,pages,signal){
 const markers=[['ships',78,28],['orbit',87,7],['jets',58,13],['attention',20,32],['predictions',46,36],['power',37,17],['insiders',14,9],['crypto',66,47]];
 root.innerHTML=`<div class="obs-hub"><div class="obs-intro"><h1>Hedge Fund Data</h1>
 <p>Trace shipping, activity and expectations across markets.</p><div>${link('managers','Fund holdings')}${link('positioning','Futures positioning')}</div></div>
 <div class="obs-scene"><canvas aria-hidden="true"></canvas>
 ${markers.map(([id])=>link(id)).join('')}</div></div>
 <nav class="obs-decks" aria-label="Data explorer">${pages.map(([id,label])=>`<a href="#market/${id}"><strong>${label}</strong><div>Loading…</div></a>`).join('')}</nav>`;
 const canvas=root.querySelector('canvas'),out=canvas.getContext('2d'),img=new Image();
 const plate=document.createElement('canvas'),ctx=plate.getContext('2d');
 const links=[...root.querySelectorAll('.obs-scene a')];
 const tones=['#92e0e1','#f0ce9a','#afbfe6','#e2a4be','#d8c3f3','#8bd3b8','#ffe3af','#88b7ed'];
 let focus=-1,raf,last=0,clock=0,seen=true;
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 const paths=[];
 // Each trail is a decorative link to a research page, independent of the AIS map.
 function render(){
  out.setTransform(1,0,0,1,0,0);out.clearRect(0,0,canvas.width,canvas.height);out.drawImage(plate,0,0);
  out.setTransform(2,0,0,2,0,0);out.globalCompositeOperation='lighter';
  for(const {i,x,y,bx,by,cx,cy,color} of paths){
   const active=focus===i;
   const pos=t=>[(1-t)**2*x+2*t*(1-t)*cx+t*t*bx,(1-t)**2*y+2*t*(1-t)*cy+t*t*by];
   for(let n=0;n<6;n++){
    const t=(clock*(.105+.014*(i%4))+.125*i+n*.164)%1;
    const [a,b]=pos(t);
    out.globalAlpha=Math.sin(t*Math.PI)*(active?1:.64);
    out.strokeStyle=color;out.lineWidth=active?1.55:.88;
    out.beginPath();out.moveTo(...pos(Math.max(0,t-.028)));out.lineTo(a,b);out.stroke();
    out.fillStyle='#fff';out.beginPath();out.arc(a,b,active?2:1,0,Math.PI*2);out.fill();
   }
   const pulse=(clock*.34+i*.19)%1;
   out.globalAlpha=.8*(1-pulse);out.strokeStyle=color;out.lineWidth=.95;
   out.beginPath();out.ellipse(bx,by,9+28*pulse,3+11*pulse,-.08,0,7);out.stroke();
  }
  out.globalAlpha=1;out.globalCompositeOperation='source-over';
 }
 function animate(now){
  raf=0;
  if(signal.aborted||document.hidden||!seen||still.matches||document.body.classList.contains('lh-still')||document.querySelector('dialog[open]'))return;
  if(now-last>=1000/30-1){clock+=Math.min(.08,(now-last)/1000);last=now;render();}
  raf=requestAnimationFrame(animate);
 }
 function resume(){if(!raf&&seen&&!signal.aborted)raf=requestAnimationFrame(animate);}
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||signal.aborted)return;
  plate.width=canvas.width=w*2;plate.height=canvas.height=h*2;ctx.scale(2,2);paths.length=0;
  const project=(u,v)=>[w*(.5+(u-.5)*(.72+.61*v)),h*(.24+.46*v+.27*v*v)];
  if(img.naturalWidth){
   ctx.save();ctx.globalAlpha=.64;
   for(let i=0;i<300;i++){
    const t=i/300,[x,y]=project(0,t);
    ctx.drawImage(img,0,t*img.height,img.width,img.height/300,x,y,w-2*x,h*(.46+.54*t)/300+.5);
   }
   ctx.restore();
  }
  ctx.globalCompositeOperation='lighter';
  const cities=[[-74,40],[2,49],[139,36],[-122,38],[104,1],[107,-6],[77,20],[15,44],[-46,-23],[31,30],[116,40],[29,-27],[145,-37]];
  const nodes=cities.map(([a,b])=>project(.5+a/360,.5-b/180));
  nodes.forEach(([x,y],i)=>{
   for(const jump of [1,3]){
    const [a,b]=nodes[(i+jump)%nodes.length];
    ctx.strokeStyle='#bac7df29';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo((x+a)/2,(y+b)/2-.12*Math.abs(x-a),a,b);ctx.stroke();
   }
   ctx.fillStyle='#ffffffe0';ctx.beginPath();ctx.arc(x,y,1.25,0,7);ctx.fill();
  });
  markers.forEach(([,a,b],i)=>{
   const anchors=[[82,41],[83,10],[59,24],[15,48],[42,62],[33,27],[13,7],[76,70]];
   const [mx,my]=w<540?anchors[i]:[a,b],x=w*mx/100,y=h*my/100,color=tones[i];
   const [bx,bottom]=nodes[[5,6,7,8,11,1,0,12][i]],cx=x*.86+bx*.14,cy=(y+bottom)/2+h*.062;
   paths.push({i,x,y,bx,by:bottom,cx,cy,color});
   const link=links[i];link.style.left=x/w*100+'%';link.style.top=y/h*100+'%';
   const size=focus===i?23:13;
   for(let j=-9;j<=9;j++){
    ctx.beginPath();ctx.strokeStyle=color+(focus===i?'55':'24');ctx.lineWidth=.75;ctx.moveTo(x+j*.7,y);
    ctx.quadraticCurveTo(cx+j*3.45,cy-j*2.1,bx+j*1.48,bottom);ctx.stroke();
   }
   for(const [u,v,r] of [[bx,bottom,21],[x,y,size]]){
    const g=ctx.createRadialGradient(u,v,0,u,v,r*2.8);g.addColorStop(0,'#fff');g.addColorStop(.08,color+'84');g.addColorStop(.33,color+'2a');g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(u-r*3,v-r*3,r*6,r*6);
    ctx.strokeStyle=color+'bb';ctx.beginPath();ctx.ellipse(u,v,r,r*.3,-.15,0,7);ctx.stroke();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(u,v,2.05,0,7);ctx.fill();
   }
  });
  render();resume();
 }
 links.forEach((a,i)=>{a.onmouseenter=a.onfocus=()=>{focus=i;draw();};a.onmouseleave=a.onblur=()=>{focus=-1;draw();};});
 const observer=new ResizeObserver(draw);observer.observe(canvas);
 const view=new IntersectionObserver(([entry])=>{
  seen=entry.isIntersecting&&entry.intersectionRatio>=.08;
  if(seen)resume();
  else{cancelAnimationFrame(raf);raf=0;}
 },{threshold:[0,.08,.2,1]});
 view.observe(canvas);
 img.onload=draw;img.src=new URL('office-night.webp',import.meta.url);
 const pause=new MutationObserver(resume);pause.observe(document.body,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',resume,{signal});still.addEventListener('change',resume,{signal});
 for(const type of ['toggle','close'])document.addEventListener(type,resume,{capture:true,signal});
 signal.addEventListener('abort',()=>{observer.disconnect();view.disconnect();pause.disconnect();cancelAnimationFrame(raf);},{once:true});
 const samples={currencies:r=>[Object.keys(r.at(-1)[1]).length+' currencies','ECB'],filings:r=>[r.length+' filings','SEC'],orbit:r=>[num(r.reduce((a,x)=>a+x.n,0))+' detections','Satellite heat'],jets:r=>[r.length+' jets','ADS-B'],predictions:r=>[r.length+' contracts','Kalshi · Polymarket'],insiders:r=>[r.length+' issuers','Nasdaq'],attention:r=>[r.length+' topics','Wikimedia'],power:r=>[compact(r.at(-1)[1])+' MWh','US Lower 48'],crypto:r=>[r.length+' assets','CoinGecko'],cycle:r=>[r[0].series.at(-1)[1].toLocaleString()+' claims','Initial claims'],history:r=>['S&P 500','Peak to trough'],brief:r=>['US session','FRED']};
 const trends={
  ships:r=>[r.find(p=>p.id===5)?.series.slice(-42).map(x=>x[1]),'Malacca transits · 42d'],
  predictions:r=>{
   const m=r.find(m=>/fed decision in/i.test(m.event)&&m.chart?.length>1&&m.outcome==='No change');
   return [m?.chart,m?m.event.replace('Fed Decision in ','Fed ').replace('?','')+' · Hold · 24h':''];
  },
  power:r=>[r.slice(-42).map(x=>x[1]),'US power · 42d'],
  orbit:r=>[Array.from({length:36},(_,i)=>r.reduce((total,p)=>total+(Math.floor((180+p.lon)/10)===i?p.n:0),0)),'Hotspots · west to east'],
  jets:r=>[Array.from({length:20},(_,i)=>r.filter(p=>Number.isFinite(p.alt)&&Math.floor(p.alt/3000)===i).length),'Altitude · 3,000 ft bins'],
  crypto:r=>[r.find(m=>m.sym==='BTC')?.series,'BTC · 7d'],
  attention:r=>[r[0].series.slice(-42).map(x=>x[1]),r[0].name+' views · 42d'],
  insiders:r=>{
   const flow=Object.groupBy(r.flatMap(x=>x.trades),t=>t.day);
   return [Object.keys(flow).sort().slice(-42).map(date=>flow[date].reduce((s,t)=>s+t.flow,0)),'Net USD · trading days'];
  }
 };
 const pending=new Map();
 pages.forEach(async([id],i)=>{
  const out=root.querySelectorAll('.obs-decks a div')[i],key=id==='predictions'?'venues':id==='ships'?'traffic':dataset[id]||id;
  if(key==='companies'){out.innerHTML='<b>US &amp; Indonesia</b><small>Quotes and market map</small>';return;}
  if(key==='banks'){out.innerHTML='<b>Policy rates</b><small>BIS · Indonesia and peers</small>';return;}
  if(rooms.includes(key)){
   const [top,sub]=({fed:['Policy & yields','US rates and Treasury curve'],calendar:['US releases','Fed and BLS'],dashboards:['9 dashboards','Cross-asset charts'],map:['World indices','Exchange and policy map'],lab:['4 calculators','Pricing, risk and growth'],challenge:['10 rounds','Historical S&P 500'],chart:['FX ranking','ECB reference rates']})[key];
   out.innerHTML='<b>'+top+'</b><small>'+sub+'</small>';return;
  }
  if(!pending.has(key))pending.set(key,get(key,signal));
  try{
   const {rows,at}=await pending.get(key);if(signal.aborted)return;
   const [a,b]=id==='ships'?['Global AIS','World · Indonesia']:samples[id](rows);
   const [values,label]=trends[id]?.(rows)||[];
   out.innerHTML=`<b>${esc(a)}</b><small>${esc(b)}${id==='ships'?'':' · '+dateOnly(at)}</small>
   ${values?.length>1?spark(values,'accent',true)+'<small>'+esc(label)+'</small>':''}`;
   if(id==='ships')out.title='IMF PortWatch · Through '+rows[0].series.at(-1)[0];
  }catch{if(!signal.aborted)out.textContent='No snapshot';}
 });
}
function predictions(root,data){
 const labels=new Map();
 for(const row of data.rows)labels.set(row.name,(labels.get(row.name)||0)+1);
 const rows=data.rows.map(m=>m.outcome&&labels.get(m.name)>1?{...m,name:m.outcome+' · '+m.name}:m).sort((a,b)=>b.volume24-a.volume24||b.volume-a.volume);
 const pressed=where=>root.querySelector(where+' [data-option][aria-pressed=true]')?.dataset.option;
 const saved=root.querySelector('.obs-orders')?{venue:pressed('[data-venues]'),category:pressed('.obs-filter'),query:root.querySelector('input').value,order:root.querySelector('select').value,id:root.querySelector('.obs-contract')?.dataset.id}:null;
 let category=saved?.category||'All',venue=saved?.venue||'Both venues',q=saved?.query||'',selected=rows.find(m=>m.id===saved?.id),order=saved?.order||'volume24';
 root.innerHTML=`<div class="obs-venue-bar"><div class="obs-pills" data-venues></div><small></small></div><div class="obs-filter"><div class="obs-pills"></div>
 <input type="search" aria-label="Search contracts" placeholder="Filter contracts…">
 <select aria-label="Rank contracts"><option value="volume24">24h volume</option><option value="change">Largest moves</option><option value="close">Closing soon</option><option value="p">Highest chance</option></select></div>
 <div class="obs-forecast"><div class="obs-book"><div class="obs-caption">Contract <span>Yes / Δ 24h</span></div><div class="obs-orders"></div></div>
 <div><div class="obs-caption">Market map <span>24h change · pp</span></div><div class="obs-heat"></div><div class="obs-contract" aria-live="polite"></div></div>
 <div class="obs-moves"></div></div>`;
 const $=s=>root.querySelector(s);
 const vol=(m,value)=>(m.venue==='Manifold'?'M':'')+compact(value);
 const item=(m,i)=>`<button data-contract="${i}" title="${esc(m.name)}"><span><small data-source="${esc(m.venue)}">${esc(m.venue)} · ${esc(m.type)} · ${vol(m,m.volume24)} / 24h</small>${esc(m.name)}</span><span>${num(100*m.p,2)}%<small>${diff(change(m),'')}</small></span></button>`;
 function choose(m){
  selected=m;$('.obs-contract').dataset.id=m?.id||'';
  root.querySelectorAll('[data-contract]').forEach(b=>b.setAttribute('aria-pressed',String(rows[+b.dataset.contract]===m)));
  if(!m){$('.obs-contract').innerHTML='<p>No matches. Try another topic or search.</p>';return;}
  const closed=m.close<=Date.now();
  const mana=m.venue==='Manifold';
  const related=mana?[]:rows.filter(o=>o.url===m.url&&o.outcome).sort((a,b)=>b.p-a.p);
  $('.obs-contract').innerHTML=`<div class="obs-caption"><span data-source="${esc(m.venue)}">${esc(m.venue)}</span> ${closed?'Close time passed':'Closes'} ${utc(m.close)}</div><h2>${esc(m.name)}</h2>
  <div class="obs-price"><strong>${num(m.p*100,2)}%</strong> Yes ${diff(change(m),' pp')}<span> No ${num((1-m.p)*100,2)}%</span></div>
  <div class="obs-meter" aria-hidden="true"><i></i></div>
  ${m.chart?.length>1?spark(m.chart.map(v=>v*100),tone(change(m)),true)+'<small>24h probability · '+m.chart.length+' samples</small>':m.series?.length>1?spark(m.series.map(t=>t[1]),tone(change(m)),true)+'<small>Last '+m.series.length+' observations · '+dateOnly(m.series[0][0])+' to '+utc(m.series.at(-1)[0])+'</small>':'<small>Limited history</small>'}
  ${stats([['24h volume',vol(m,m.volume24)],['Total volume',vol(m,m.volume)],mana?['Participants',num(m.count)]:['Bid / ask',num(m.bid*100,2)+' / '+num(m.ask*100,2)+'¢']])}
  <small>${mana?'Last activity':'Midpoint via pdata'} · ${utc(m.updated)}</small>
  ${/^https:\/\/manifold\.markets\/[\w.-]+\/[\w.-]+$/.test(m.url)?ext(m.url,'Read resolution rules on Manifold'):/^https:\/\/pdata\.world\/events\/(?:kalshi|polymarket)\/[\w.-]+$/.test(m.url)?ext(m.url,'View '+esc(m.venue)+' event on pdata'):''}
  ${related.length>1?'<div class="obs-related"><h3>'+esc(m.event)+'</h3><small>Selected contracts · Outcomes may overlap</small>'+related.map(o=>'<button data-contract="'+rows.indexOf(o)+'" aria-pressed="'+(o===m)+'"><span>'+esc(o.outcome)+'</span><i><em></em></i><b>'+num(o.p*100,2)+'%</b>'+diff(change(o),' pp')+'</button>').join('')+'</div>':''}`;
  root.querySelectorAll('.obs-related em').forEach((el,i)=>el.style.width=related[i].p*100+'%');
  $('.obs-meter i').style.width=100*m.p+'%';
 }
 function paint(){
  const both=venue==='Both venues',fed=category==='Fed meetings';
  const filtered=matches(rows,q,fed||category==='All'?'':category).filter(m=>(both?m.venue!=='Manifold':m.venue===venue)&&(!fed||/^Fed decision in /i.test(m.event)))
   .sort((a,b)=>order==='close'?a.close-b.close:order==='change'?(Math.abs(change(b)??0)-Math.abs(change(a)??0)):b[order]-a[order]);
  if(both&&order==='volume24'){
   const ranks=new Map(),seen=new Map();
   for(const m of filtered){const i=seen.get(m.venue)||0;ranks.set(m,i);seen.set(m.venue,i+1);}
   filtered.sort((a,b)=>ranks.get(a)-ranks.get(b));
  }
  $('.obs-venue-bar small').textContent=(venue==='Manifold'?'Mana · '+utc(data.predictions.at):'pdata · '+utc(data.venues.at))+(both&&order==='volume24'?' · Ranked within each venue':'');
  $('.obs-orders').scrollTop=0;
  $('.obs-orders').innerHTML=filtered.map(m=>item(m,rows.indexOf(m))).join('');
  const moves=filtered.filter(m=>change(m)!=null).sort((a,b)=>Math.abs(change(b))-Math.abs(change(a)));
  const meetings=Object.values(Object.groupBy(filtered.filter(m=>/^Fed decision in /i.test(m.event)),m=>m.url))
   .filter(group=>group.length>=3).map(group=>group.sort((a,b)=>b.p-a.p)[0]).sort((a,b)=>a.close-b.close);
  $('.obs-moves').innerHTML=`<div class="obs-caption">${esc(venue)} · ${filtered.length} contracts</div>
  ${stats([['Rising',moves.filter(m=>change(m)>0).length],['Falling',moves.filter(m=>change(m)<0).length]])}
  ${meetings.length?'<h3>Fed decisions</h3><small>Highest Yes quote in each sample</small>'+meetings.slice(0,4).map(m=>'<button data-contract="'+rows.indexOf(m)+'"><span><small data-source="'+esc(m.venue)+'">'+esc(m.venue)+' · '+esc(m.event.replace(/^Fed decision in /i,'').replace(/\?$/,''))+'</small>'+esc(m.outcome)+'</span><b>'+num(m.p*100,2)+'%</b></button>').join(''):''}
  <h3>Largest moves</h3>${moves.filter(m=>change(m)!==0).slice(0,6).map(m=>item(m,rows.indexOf(m))).join('')}
  <small>24h change in percentage points. A dash means no baseline. Prices and closing times are specific to each contract.</small>`;
  $('.obs-heat').innerHTML=filtered.slice(0,24).map((m,i)=>`<button class="${tone(change(m))}" title="${esc(m.name)}" data-contract="${rows.indexOf(m)}"><span>${esc(m.name)}</span><b>${num(100*m.p)}% &nbsp;${diff(change(m),'')}</b></button>`).join('');
  $('.obs-heat').querySelectorAll('button').forEach(b=>b.style.setProperty('--intensity',Math.min(63,14+Math.sqrt(Math.abs(change(rows[+b.dataset.contract])||0))*12)+'%'));
  choose(filtered.includes(selected)?selected:filtered[0]);
 }
 root.querySelector('.obs-forecast').onclick=e=>{const b=e.target.closest('[data-contract]');if(b)choose(rows[+b.dataset.contract]);};
 $('input').oninput=e=>{q=e.target.value;paint();};$('select').onchange=e=>{order=e.target.value;paint();};
 $('input').value=q;$('select').value=order;
 tabs($('[data-venues]'),['Both venues','Polymarket','Kalshi','Manifold'],v=>{
  venue=v;
  root.closest('.obs').querySelector('[role=status]').textContent='Snapshot · '+utc(v==='Manifold'?data.predictions.at:data.at);
  const available=rows.filter(m=>v==='Both venues'?m.venue!=='Manifold':m.venue===v);
  const categories=['All','Fed meetings','Rates','Economy','Markets','Crypto','Technology','World'].filter(k=>k==='All'||available.some(m=>k==='Fed meetings'?/^Fed decision in /i.test(m.event):m.type===k));
  tabs($('.obs-filter .obs-pills'),categories,v=>{category=v;paint();},categories.includes(category)?category:'All');
 },venue);
}

// Preserve the reported values. The focus point is clamped to the nearest
// observation even for a sparse series or a chart resized during inspection.
function cursor(plot,values,onRead,pair){
 const input=plot.querySelector('input[type=range]');
 let min=pair?.min??Math.min(...values),max=pair?.max??Math.max(...values);
 const dot=document.createElement('span');dot.className='obs-dot';plot.append(dot);
 const i=plot.querySelector('i'),tip=probe(plot);
 const second=pair?dot.cloneNode():null;
 if(second){second.classList.add('second-point');plot.append(second)}
 function inspect(n){
  input.value=String(n);
  const x=100*n/(values.length-1),y=max===min?50:96-92*(values[n]-min)/(max-min);
  i.style.left=dot.style.left=x+'%';dot.style.top=y+'%';
  plot.style.setProperty('--point-y',y+'%');
  const [date,display]=onRead(n);
  tip(x,y,date,display);
  if(second){
   second.style.left=x+'%';
   second.style.top=(max===min?50:96-92*(pair.value(n)-min)/(max-min))+'%';
  }
 }
 let restore=+input.value;
 input.oninput=()=>{restore=+input.value;inspect(restore)};
 input.onpointermove=e=>{
  if(e.pointerType!=='mouse'||e.buttons)return;
  const b=plot.getBoundingClientRect();
  const at=Math.max(0,Math.min(values.length-1,Math.round((e.clientX-b.left)*(values.length-1)/b.width)));
  if(at!==+input.value)inspect(at);
 };
 input.onpointerup=()=>{restore=+input.value};
 const reset=()=>{if(+input.value!==restore)inspect(restore)};
 input.onpointerleave=reset;
 input.onblur=reset;
 input.oninput();
 return {reset,window(next,lo,hi){
  values=next;min=lo;max=hi;
  input.max=next.length-1;
  restore=next.length-1;inspect(restore);
 },move(n,preview){
  if(!preview)restore=n;
  if(+input.value!==n)inspect(n);
 }};
}

function plot(root,series,label,unit='',digits=2,options={}){
 const clean=series.filter(([,n])=>Number.isFinite(n));
 if(clean.length<2){root.textContent='Insufficient history';return;}
 const vals=clean.map(x=>x[1]);
 const chart=document.createElement('div');chart.className='obs-chart';
 const allowRange=clean.length>35&&!root.closest('.quiz,.study-curve');
 const range=allowRange?[Math.ceil(clean.length/4),Math.ceil(clean.length/2),clean.length]:[];
 chart.innerHTML=`<div class="obs-caption"><span>${esc(label)}</span><output></output></div>
 <div class="chart-actions">${range.map((n,i)=>'<button type="button" data-range="'+n+'">'+(i===2?'All':'Last '+n)+'</button>').join('')}
 <button type="button" data-anchor aria-pressed="false">Set reference</button>
 <button type="button" data-enlarge aria-pressed="false">Expand</button></div><div class="plot-window"></div>`;
 root.replaceChildren(chart);
 const area=chart.lastChild,out=chart.querySelector('output'),mark=chart.querySelector('[data-anchor]'),wide=chart.querySelector('[data-enlarge]');
 let anchor=null,selected,start,finish,control;
 const fmt=value=>num(value,digits)+(unit?' '+unit:'');
 function read(n){
  selected=n;
  const [d,v]=clean[n];
  options.onRead?.(d);
  const change=anchor===null?'':' · '+(v>=clean[anchor][1]?'+':'')+fmt(v-clean[anchor][1])+' vs '+clean[anchor][0];
  setReading(out,d+' · '+fmt(v)+(options.extra?' · '+options.extra(n):'')+change);
  area.querySelector('input').setAttribute('aria-valuetext',out.textContent);
  return [d,fmt(v)];
 }
 function sync(){
  const pin=area.querySelector('.obs-anchor');
  pin.hidden=anchor===null||anchor<start||anchor>finish;
  if(!pin.hidden)pin.style.left=(anchor-start)*100/(finish-start)+'%';
 }
 mark.onclick=()=>{
  anchor=anchor===null?selected:null;
  mark.textContent=anchor===null?'Set reference':'Clear reference';
  mark.setAttribute('aria-pressed',String(anchor!==null));
  sync();read(selected);
 };
 function draw(offset,end){
  const count=end-offset+1,subset=vals.slice(offset,end+1);
  start=offset;finish=end;
  const lo=Math.min(...subset),hi=Math.max(...subset);
  for(const b of chart.querySelectorAll('[data-range]'))b.setAttribute('aria-pressed',String(end===clean.length-1&&+b.dataset.range===count));
  if(!control){
   area.innerHTML=`<div class="obs-canvas">${spark(subset,'accent',true)}<i></i><em></em><em></em>
    <input type="range" aria-label="Inspect observations" min="0" max="${count-1}" value="${count-1}"><span class="obs-anchor" hidden></span></div>
    <div class="obs-caption"><span></span><span></span></div>`;
   control=cursor(area.firstChild,subset,i=>read(i+start));
  }else{
   // Keep the live SVG, tooltip and slider mounted throughout a pan.
   const [fill,line]=area.querySelectorAll('svg.obs-line path');
   const path=sparkPath(subset,[lo,hi]);
   fill.setAttribute('d',path+'V100H0Z');line.setAttribute('d',path);
   control.window(subset,lo,hi);
  }
  const [high,low]=area.querySelectorAll('em');
  setReading(high,num(hi,digits));setReading(low,num(lo,digits));
  setReading(area.lastChild.firstChild,clean[start][0]);setReading(area.lastChild.lastChild,clean[finish][0]);
  options.decorate?.(area.firstChild,offset,end,subset);
  sync();
 }
 const zoom=allowRange?rangeFinder(chart,clean,draw):()=>draw(0,clean.length-1);
 for(const b of chart.querySelectorAll('[data-range]'))b.onclick=()=>zoom(+b.dataset.range);
 wide.onclick=()=>{
  const on=chart.classList.toggle('plot-large');
  wide.textContent=on?'Compact':'Expand';wide.setAttribute('aria-pressed',String(on));
  if(on)chart.scrollIntoView({block:'center',behavior:'instant'});
 };
 chart.onkeydown=e=>{if(e.key==='Escape'&&chart.classList.contains('plot-large')){wide.click();wide.focus()}};
 zoom(clean.length,options.range);
 return {
  select(index,preview=false){
   if(index<start||index>finish){
    if(preview){control.reset();return}
    zoom(clean.length);
   }
   control.move(index-start,preview);
  },
  restore:()=>control.reset()
 };
}
function attention(root,{rows}){
 const dates=rows[0].series.map(x=>x[0]),last=dates.length-1;
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><input placeholder="Find a topic…" aria-label="Find a topic" type="search"></div>
 <div class="obs-two topic-layout"><section class="topic-feature">
  <div class="obs-caption"><select aria-label="Featured topic"></select><time class="attention-date"></time></div>
  <div class="topic-reading" id="topic-reading"><b></b><span></span></div>
  <div class="topic-plot"></div>
  <div class="topic-key"><span>Daily views</span><span>Prior 28-day mean</span><button data-peak>Peak</button><button data-last>Latest</button></div>
 </section><section class="topic-rank"><div class="obs-caption"><span>Above average</span><output></output></div>
 <small>Views relative to the prior 28 days</small><div class="obs-leaders"></div></section></div>
 <div class="obs-caption">Daily article views <span>Wikipedia · English</span></div><div class="obs-traces"></div>`;
 const $=s=>root.querySelector(s),search=$('[type=search]'),picker=$('.topic-feature select'),feature=$('.topic-feature');
 const tracks=$('.obs-traces'),leaders=$('.obs-leaders'),date=$('.attention-date'),readout=$('.topic-rank output');
 const total=$('.topic-reading b'),change=$('.topic-reading span'),plot=$('.topic-plot');
 let category='All',chosen,visible=[],numbers=[],drag=null,moved=false,control,index=last;
 const message=document.createElement('p'),ranks=[],lookup=new Map();
 leaders.append(message);
 // Cache each topic's published dates and baseline once. Horizontal drags
 // only update text and markers, leaving the chart and list in place.
 function series(m){
  if(!lookup.has(m)){
   const days=dates.map(day=>attentionOn(m.series,day));
   lookup.set(m,days);
  }
  return lookup.get(m);
 }
 function paint(i){
  index=i;
  const day=dates[i],reading=series(chosen)[i],ratio=reading.ratio;
  const items=visible.map((m,k)=>{
   const r=series(m)[i];
   setReading(numbers[k],compact(r.views));
   return {name:m.name,ratio:r.ratio,views:r.views};
  });
  setReading(readout,day);setReading(date,day);date.dateTime=day;
  setReading(total,num(reading.views,0)+' views');
  change.className=ratio===null?'':tone(ratio-1);
  setReading(change,ratio===null?'No prior 28-day mean':(ratio>1?'+':'')+num(100*(ratio-1),1)+'% vs mean');
  plot.querySelector('input').setAttribute('aria-valuetext',day);
  tracks.style.setProperty('--cursor',(100*i/last)+'%');
  const early=i<28;
  const above=early?items.filter(x=>Number.isFinite(x.views)).sort((a,b)=>b.views-a.views)
   :items.filter(x=>x.ratio>1).sort((a,b)=>b.ratio-a.ratio);
  setReading($('.topic-rank .obs-caption span'),early?'Most viewed':'Above average');
  setReading($('.topic-rank small'),early?'Daily views · fewer than 28 prior days':'Views relative to the prior 28 days');
  message.hidden=above.length>0;
  if(!above.length)setReading(message,'No observations above the 28-day average.');
  while(ranks.length<above.length){
   const row=document.createElement('button');
   row.className='obs-simple';
   row.innerHTML='<span></span><i aria-hidden="true"></i><b class="pos"></b>';
   leaders.append(row);ranks.push(row);
  }
  ranks.forEach((row,k)=>{
   const item=above[k];row.hidden=!item;
   if(!item)return;
   setReading(row.firstChild,item.name);
   setReading(row.lastChild,early?compact(item.views):num(item.ratio,2)+'×');
   row.setAttribute('aria-pressed',String(chosen.name===item.name));
   row.children[1].style.setProperty('--share',early?item.views/(above[0].views||1):item.ratio/above[0].ratio);
  });
  return [day,total.textContent];
 }
 function select(topic){
  if(!topic)return;
  chosen=topic;picker.value=topic.name;
  const values=series(topic).map(p=>p.views),hi=Math.max(...values),lo=Math.min(...values);
  // The dashed line begins only when 28 preceding daily values exist.
  let mean='',connected=false;
  for(let i=28;i<values.length;i++){
   const history=values.slice(i-28,i);
   if(!history.every(Number.isFinite)){connected=false;continue}
   const value=history.reduce((sum,n)=>sum+n,0)/28;
   mean+=(connected?'L':'M')+(1000*i/last).toFixed(1)+' '+(hi===lo?50:96-92*(value-lo)/(hi-lo)).toFixed(2);
   connected=true;
  }
  plot.innerHTML=`<div class="obs-canvas">${spark(values,'accent',true)}<i></i>
   <input aria-label="Reading date" aria-describedby="topic-reading" type="range" min="0" max="${last}" value="${index}"></div>
   <div class="topic-axis"><span>${dates[0]}</span><span>${dates[last]}</span></div>`;
  if(mean)plot.querySelector('svg').insertAdjacentHTML('beforeend',`<path class="topic-mean" d="${mean}" stroke="currentColor" stroke-dasharray="5 4" vector-effect="non-scaling-stroke" stroke-width="1.6" fill="none"/>`);
  control=cursor(plot.firstChild,values,paint);
  $('[data-peak]').onclick=()=>control.move(values.indexOf(hi));
  $('[data-last]').onclick=()=>control.move(last);
  tracks.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(visible[i]===chosen)));
 }
 function filter(){
  visible=matches(rows,search.value,category==='All'?'':category);
  feature.hidden=!visible.length;
  $('.topic-rank').hidden=!visible.length;
  tracks.innerHTML=visible.map((m,i)=>`<div class="topic-row"><a draggable="false" href="https://en.wikipedia.org/wiki/${encodeURIComponent(m.name.replaceAll(' ','_'))}" target="_blank" rel="noopener noreferrer">${esc(m.name)}</a>
   <button data-topic="${i}" aria-label="Inspect ${esc(m.name)}">${spark(series(m).map(x=>x.views),'accent',true)}<b></b></button></div>`).join('')||'<p>No matching articles.</p>';
  numbers=tracks.querySelectorAll('b');
  picker.innerHTML=visible.map(t=>'<option>'+esc(t.name)+'</option>').join('');
  select(visible.includes(chosen)?chosen:visible[0]);
 }
 function move(e){
  const line=drag?.line||e.target.closest('.obs-line');
  if(!line||!control)return;
  const rect=line.getBoundingClientRect();
  const next=Math.max(0,Math.min(last,Math.round((e.clientX-rect.left)*last/rect.width)));
  if(next!==index)control.move(next);
 }
 tracks.onpointerdown=e=>{
  moved=false;
  const line=e.target.closest('.obs-line');
  if(!e.isPrimary||e.button!==0||!line)return;
  // Keep a tap on its original button. Reordering the ranking on touch
  // down would move the target before the browser dispatches click.
  drag={line,x:e.clientX};line.setPointerCapture(e.pointerId);
  if(e.pointerType==='mouse')move(e);
 };
 tracks.onpointermove=e=>{
  if(drag&&Math.abs(e.clientX-drag.x)>6)moved=true;
  if((moved&&drag)||e.pointerType==='mouse')move(e);
 };
 tracks.onlostpointercapture=()=>{drag=null};
 tracks.onclick=e=>{
  if(moved&&e.detail){moved=false;return}
  const b=e.target.closest('button');
  if(b){
   if(e.detail)move(e);
   select(visible[+b.dataset.topic]);
   if(feature.getBoundingClientRect().bottom<130){
    feature.scrollIntoView({block:'start',behavior:document.body.classList.contains('lh-still')||matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
   }
  }
 };
 leaders.onclick=e=>{
  const name=e.target.closest('button')?.firstChild.textContent;
  if(name)select(visible.find(m=>m.name===name));
 };
 picker.onchange=()=>select(visible[picker.selectedIndex]);
 search.oninput=filter;
 tabs($('.obs-pills'),['All',...new Set(rows.map(a=>a.type))],v=>{category=v;filter()});
}
const insiderRoles=['Officer','Director','Other'];
function roleFlow(trades){
 const parts=insiderRoles.map(role=>{
  const list=trades.filter(t=>t.role===role);
  return [role,...[1,-1].map(s=>list.reduce((a,t)=>a+Math.max(0,s*t.flow),0))];
 });
 const bought=parts.reduce((a,x)=>a+x[1],0),sold=parts.reduce((a,x)=>a+x[2],0);
 if(!(bought+sold))return '<p>No matching transactions.</p>';
 const k=122/(bought+sold),ends=[0,14,56+k*bought];
 let source=11,line='',options='';
 for(const [role,buy,sell] of parts){
  if(!(buy+sell))continue;
  const y=source+.5*(buy+sell)*k;
  line+=`<text x="0" y="${y+4}" data-label-role="${role}">${role}</text>`;
  for(const [i,value] of [[1,buy],[2,sell]]){
   if(!value)continue;
   const h=value*k,end=ends[i],side=i===1?'Buys':'Sales';
   const label=role+' · '+side+' · $'+num(value,0);
   options+='<option value="'+role+'-'+side+'">'+role+' · '+side+'</option>';
   line+=`<g class="${i===1?'pos':'neg'}" data-role="${role}" data-side="${side}" data-flow="${role}-${side}" tabindex="0" role="button" aria-label="${label}" aria-pressed="false">
    <path d="M77 ${source} C166 ${source} 181 ${end} 291 ${end} v${h} C181 ${end+h} 166 ${source+h} 77 ${source+h}Z" fill="currentColor"/>
    <rect x="72" y="${source}" width="5" height="${h}" fill="currentColor"/><rect x="291" y="${end}" width="5" height="${h}" fill="currentColor"/>
    <path d="M77 ${source+h/2} C166 ${source+h/2} 181 ${end+h/2} 291 ${end+h/2}" stroke="currentColor" stroke-width="1" stroke-opacity=".64" fill="none"/>
   </g>`;
   source+=h;ends[i]+=h;
  }
  source+=22;
 }
 return `<div class="obs-caption">Insider flows <select aria-label="Insider flow"><option value="">All roles · USD</option>${options}</select></div><svg viewBox="0 0 420 188" role="group" aria-label="Filter transactions by role and direction">${line}
 <text x="305" y="${18+k*bought/2}" class="pos">Buys · $${compact(bought)}</text><text x="305" y="${60+k*(bought+sold/2)}" class="neg">Sales · $${compact(sold)}</text></svg>
 <div class="flow-read"><output></output><button data-clear-flow disabled>Clear</button></div>`;
}

// Use one column per reported trading date. The baseline is shared by
// purchases and sales, and selecting a date narrows the ledger below it.
function tradeDays(host,subset){
 const days=Object.entries(Object.groupBy(subset,t=>t.day)).sort(([a],[b])=>a.localeCompare(b)).map(([day,trades])=>({
  day,trades,buys:trades.reduce((s,t)=>s+Math.max(0,t.flow),0),sales:trades.reduce((s,t)=>s-Math.min(0,t.flow),0)
 }));
 const max=Math.max(...days.map(t=>Math.max(t.buys,t.sales)),1);
 const axis=host.querySelector('.trade-days'),out=host.querySelector('output'),reset=host.querySelector('[data-all-days]');
 const ledger=host.querySelector('.obs-transactions');
 const dates=host.querySelector('.trade-axis');
 dates.firstChild.textContent=days[0].day;
 dates.lastChild.textContent=days.length>1?days.at(-1).day:'';
 let selected=-1;
 const label=({day,buys,sales})=>day+' · '+[buys?'Buy $'+compact(buys):'',sales?'Sell $'+compact(sales):''].filter(Boolean).join(' · ');
 const bars=days.map((d,i)=>{
  const b=document.createElement('button');
  b.dataset.tradeDay=d.day;b.setAttribute('aria-label',label(d));b.setAttribute('aria-pressed','false');
  b.tabIndex=i===days.length-1?0:-1;
  for(const key of ['buys','sales']){
   const bar=document.createElement('i');bar.className=key;
   if(d[key])bar.style.height='max(2px,'+(46*d[key]/max)+'%)';
   b.append(bar);
  }
  axis.append(b);return b;
 });
 const read=i=>setReading(out,i<0?days.length+' trading '+(days.length===1?'date':'dates')+' · '+subset.length+' trades':label(days[i]));
 function choose(i){
  if(selected>=0)bars[selected].setAttribute('aria-pressed','false');
  selected=selected===i?-1:i;
  reset.disabled=selected<0;
  if(selected>=0)bars[selected].setAttribute('aria-pressed','true');
  read(selected);
  const list=selected<0?subset:days[selected].trades;
  ledger.innerHTML=list.map(t=>`<div class="obs-simple"><span>${esc(t.action)} · ${esc(t.role)}<small>${t.day} · ${num(t.shares)} × $${num(t.price,2)}</small></span>${signDollar(t.flow)}</div>`).join('');
  ledger.scrollTop=0;
 }
 for(const [i,b] of bars.entries()){
  b.onfocus=b.onpointerenter=()=>read(i);
  b.onblur=b.onpointerleave=()=>read(selected);
  b.onclick=()=>choose(i);
  b.onkeydown=e=>{
   if(e.key==='Escape'){choose(-1);return}
   const n={Home:0,End:days.length-1,ArrowLeft:i-1,ArrowRight:i+1}[e.key];
   if(!bars[n])return;
   e.preventDefault();axis.querySelector('[tabindex="0"]').tabIndex=-1;
   bars[n].tabIndex=0;bars[n].focus();
  };
 }
 reset.onclick=()=>choose(-1);choose(-1);
}
function insiders(root,{rows,missing}){
 const trades=rows.flatMap(r=>r.trades.map(t=>({...t,sym:r.sym})));
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><input type="search" aria-label="Find an issuer" placeholder="Ticker…"></div><div class="obs-totals"></div>
 <div class="obs-two trade-layout"><section><div class="obs-caption">Net activity by issuer <span>USD · 90 days</span></div><div class="obs-flows"></div></section>
 <section><div class="obs-money"></div><div class="obs-issuer"></div></section></div><small>${rows.length} issuers sampled. No qualifying trade appears as a blank. ${missing.length?'Unavailable · '+esc(missing.join(', ')):''}</small>`;
 const $=s=>root.querySelector(s),money=$('.obs-money'),flows=$('.obs-flows'),result=$('.obs-issuer');
 let view='All',filtered=[],visible=[],active,issuer;
 const inspect=sym=>{
  issuer=sym;
  const subset=visible.filter(x=>x.sym===sym).sort((a,b)=>b.day.localeCompare(a.day));
  result.innerHTML=sym?`<div class="obs-caption">${esc(sym)} <span>${ext('https://www.nasdaq.com/market-activity/stocks/'+encodeURIComponent(sym.toLowerCase())+'/insider-activity','Source filing data')}</span></div>
  <h2>${signDollar(subset.reduce((a,t)=>a+t.flow,0))} net</h2>
  <div class="trade-days" role="group" aria-label="Filter ledger by trading date"></div>
  <div class="trade-axis"><span></span><span></span></div><div class="trade-read"><output></output><button data-all-days>All dates</button></div>
  <div class="obs-transactions"></div>`:'';
  if(sym)tradeDays(result,subset);
  flows.querySelectorAll('[data-sym]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sym===sym));
 };
 function list(){
  visible=active?filtered.filter(t=>t.role===active.dataset.role&&(active.dataset.side==='Buys'?t.flow>0:t.flow<0)):filtered;
  const totals=Object.entries(Object.groupBy(visible,t=>t.sym)).map(([sym,list])=>({sym,n:list.length,flow:list.reduce((a,t)=>a+t.flow,0)})).sort((a,b)=>Math.abs(b.flow)-Math.abs(a.flow));
  const buys=visible.reduce((s,t)=>s+Math.max(0,t.flow),0),sells=visible.reduce((s,t)=>s+Math.min(0,t.flow),0);
  $('.obs-totals').innerHTML=stats([['Net value',signDollar(buys+sells)],['Bought',signDollar(buys)],['Sold',signDollar(sells)],['Transactions',visible.length],['Issuers',totals.length]]);
  flows.innerHTML=totals.map(x=>`<button data-sym="${esc(x.sym)}"><b>${esc(x.sym)}</b><span>${x.n} trades</span><i class="${tone(x.flow)}"></i>${signDollar(x.flow)}</button>`).join('');
  flows.querySelectorAll('i').forEach((el,i)=>el.style.width=100*Math.abs(totals[i].flow)/(Math.abs(totals[0].flow)||1)+'%');
  inspect(totals.some(x=>x.sym===issuer)?issuer:totals[0]?.sym);
 }
 function highlight(node){
  const output=money.querySelector('output');
  if(!output)return;
  setReading(output,node?.getAttribute('aria-label')||'Select a flow to filter issuers');
  for(const group of money.querySelectorAll('g[data-role]'))group.classList.toggle('muted',!!node&&node!==group);
 }
 function choose(node){
  active?.setAttribute('aria-pressed','false');
  active=node===active?null:node;
  active?.setAttribute('aria-pressed','true');
  money.querySelector('[data-clear-flow]').disabled=!active;
  money.querySelector('select').value=active?.dataset.flow||'';
  highlight(active);list();
 }
 function paint(){
  const query=$('input').value.toUpperCase().trim();
  filtered=trades.filter(t=>t.sym.includes(query)&&(view==='All'||(view==='Buys'?t.flow>0:view==='Sales'?t.flow<0:!t.action.includes('Automatic'))));
  active=null;money.innerHTML=roleFlow(filtered);
  highlight(null);list();
 }
 const group=e=>e.target.closest('g[data-role]');
 money.onpointerover=e=>highlight(group(e)||active);
 money.onpointerleave=()=>highlight(active);
 money.addEventListener('focusin',e=>highlight(group(e)||active));
 money.addEventListener('focusout',()=>highlight(active));
 money.onchange=e=>choose(money.querySelector('g[data-flow="'+e.target.value+'"]'));
 money.onclick=e=>{if(group(e)||e.target.closest('[data-clear-flow]'))choose(group(e))};
 money.onkeydown=e=>{
  if(e.key==='Escape'&&active){choose(null);return}
  if(group(e)&&['Enter',' '].includes(e.key)){e.preventDefault();choose(group(e))}
 };
 flows.onclick=e=>{const b=e.target.closest('[data-sym]');if(b)inspect(b.dataset.sym)};
 $('input').oninput=paint;tabs($('.obs-pills'),['All','Buys','Sales','Exclude automatic'],v=>{view=v;paint()});
}
// Keep the actual calendar offsets, including empty days, and compare the
// same weekday across weeks. A missing observation never becomes zero.
function power(root,{rows}){
 const last=rows.at(-1),week=rows.slice(-7),mean=week.reduce((a,b)=>a+b[1],0)/week.length;
 const dates=new Map(rows.map(([date],i)=>[date,i])),day=86400000;
 const first=Date.parse(rows[0][0]),monday=first-(new Date(first).getUTCDay()+6)%7*day;
 const weeks=1+Math.floor((Date.parse(last[0])-monday)/(7*day));
 const values=rows.map(r=>r[1]),low=Math.min(...values),high=Math.max(...values);
 const back=(d,n)=>rows[dates.get(dateOnly(Date.parse(d)-n*day))]?.[1];
 const changeOn=([d,v],n)=>delta([back(d,n),v]);
 root.innerHTML=stats([['Latest · '+last[0],num(last[1],0)+' MWh'],['7-day mean',num(mean,0)],['Daily change',diff(changeOn(last,1))],['7 days',diff(changeOn(last,7))]])+
  `<div class="obs-two data-lens"><div class="obs-plot"></div><section class="power-days">
   <div class="obs-caption">Demand by weekday<span>US Lower 48</span></div>
   <div class="energy-scale"><span>${num(low/1e6,2)} TWh</span><i></i><span>${num(high/1e6,2)} TWh</span></div>
   <div class="energy-grid" role="group" aria-label="Daily demand. Arrow keys move by day or week."></div>
   <div class="energy-detail"><time></time><b></b><span></span></div>
   <div class="energy-extremes"><button data-jump="${values.indexOf(low)}">Lowest day</button><button data-jump="${values.indexOf(high)}">Peak day</button><button data-jump="${rows.length-1}">Latest day</button></div>
  </section></div>`;
 const grid=root.querySelector('.energy-grid'),detail=root.querySelector('.energy-detail');
 grid.style.setProperty('--weeks',weeks);
 const dayLabel=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
 const month=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'});
 const label=(text,x,y)=>{
  const s=document.createElement('span');s.textContent=text;
  s.style.gridArea=y+' / '+x;grid.append(s);
 };
 ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach((name,i)=>label(name,1,i+2));
 let prev=-3;
 const cells=rows.map(([d,v],i)=>{
  const stamp=Date.parse(d),index=(stamp-monday)/day,x=2+Math.floor(index/7);
  if((i===0||d.slice(0,7)!==rows[i-1][0].slice(0,7))&&x-prev>=2&&x<=weeks){
   label(month.format(stamp),x,1);prev=x;
  }
  const b=document.createElement('button');
  b.type='button';b.dataset.day=d;b.tabIndex=-1;
  b.setAttribute('aria-label',d+' · '+num(v,0)+' MWh');
  b.style.gridArea=(index%7+2)+' / '+x;
  b.style.setProperty('--weight',Math.round(100*(v-low)/(high-low||1))+'%');
  grid.append(b);return b;
 });
 let active,pinned=rows.length-1;
 function highlight(d){
  const n=dates.get(d);
  if(active===n)return;
  cells[active]?.removeAttribute('aria-current');
  active=n;cells[n].setAttribute('aria-current','date');
  const change=changeOn(rows[n],7),[time,value,move]=detail.children;
  time.dateTime=d;setReading(time,dayLabel.format(Date.parse(d)));
  setReading(value,num(values[n],0)+' MWh');
  move.className=tone(change);
  setReading(move,change===null?'No prior week':(change>0?'+':'')+num(change,2)+'% vs prior week');
 }
 const chart=plot(root.querySelector('.obs-plot'),rows,'Daily electricity demand','MWh',0,{onRead:highlight});
 function jump(n,focus=false){
  if(!cells[n])return;
  cells[pinned].tabIndex=-1;
  pinned=n;cells[n].tabIndex=0;
  chart.select(n);
  if(focus)cells[n].focus({preventScroll:true});
 }
 cells[pinned].tabIndex=0;
 grid.onpointerover=e=>{
  if(e.pointerType==='mouse'&&e.target.dataset.day)chart.select(dates.get(e.target.dataset.day),true);
 };
 // Scrub horizontally through the same weekday without trapping page scroll.
 let touchDay;
 grid.onpointerdown=e=>{
  if(e.pointerType!=='mouse'&&e.isPrimary&&e.target.dataset.day){
   touchDay=e.target;grid.setPointerCapture(e.pointerId);
  }
 };
 grid.onpointermove=e=>{
  if(!touchDay||!grid.hasPointerCapture(e.pointerId))return;
  const target=document.elementFromPoint(e.clientX,e.clientY);
  if(target?.dataset.day&&grid.contains(target)&&touchDay!==target){
   touchDay=target;chart.select(dates.get(target.dataset.day),true);
  }
 };
 grid.onpointerup=e=>{
  if(touchDay&&grid.hasPointerCapture(e.pointerId))jump(dates.get(touchDay.dataset.day));
 };
 grid.onlostpointercapture=()=>{touchDay=null;chart.restore()};
 grid.onpointerleave=()=>{if(!touchDay)chart.restore()};
 grid.onclick=e=>jump(dates.get(e.target.dataset.day));
 grid.onkeydown=e=>{
  const d=e.target.dataset.day;
  if(!d)return;
  const step={ArrowUp:-1,ArrowDown:1,ArrowLeft:-7,ArrowRight:7}[e.key];
  if(!step&&!['Home','End'].includes(e.key))return;
  e.preventDefault();
  jump(step?dates.get(dateOnly(Date.parse(d)+step*day)):e.key==='Home'?0:rows.length-1,true);
 };
 root.querySelector('.energy-extremes').onclick=e=>jump(Number(e.target.dataset.jump));
}
function banks(root,{rows}){
 const previous=root.querySelector('[data-bank][aria-pressed=true]')?.dataset.bank;
 let chosen=rows.find(x=>x.id===(previous||'USA'))||rows[0];
 let focus='All',order='Region',list;
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><small>Change over one year · basis points</small>
 <select aria-label="Order policy rates"><option>Region</option><option>Highest rate</option><option>Largest move</option></select>
 ${link('cycle','Fed &amp; rates')}${link('predictions','Meeting contracts')}</div>
 <div class="bank-field"><div class="bank-links"></div><div class="bank-focus" aria-live="polite"></div><div class="bank-links"></div>
 <svg aria-hidden="true" class="bank-arcs" preserveAspectRatio="none"></svg></div>
 <div class="obs-two bank-detail"><div class="obs-plot"></div><div class="bank-events"></div></div>`;
 const $=s=>root.querySelector(s),field=$('.bank-field'),svg=$('.bank-arcs'),sides=root.querySelectorAll('.bank-links');
 function lines(){
  if(!field.clientWidth||getComputedStyle(svg).display==='none')return;
  const bounds=field.getBoundingClientRect(),w=bounds.width,h=bounds.height;
  svg.setAttribute('viewBox','0 0 '+w+' '+h);
  svg.innerHTML=[...field.querySelectorAll('[data-bank]')].map(b=>{
   const box=b.getBoundingClientRect(),left=box.x<bounds.x+w/2;
   const x=(left?box.right:box.left)-bounds.x,y=box.y-bounds.y+box.height/2;
   const dest=w*(left?.365:.635),mid=h*.5;
   return `<g data-arc="${b.dataset.bank}" class="${b.getAttribute('aria-pressed')==='true'?'chosen':''}"><path d="M${x} ${y} C${x+(dest-x)*.54} ${y} ${x+(dest-x)*.7} ${mid} ${dest} ${mid}"/><circle cx="${x}" cy="${y}" r="2"/></g>`;
  }).join('');
 }
 function select(bank){
  chosen=bank;
  for(const b of root.querySelectorAll('[data-bank]'))b.setAttribute('aria-pressed',String(b.dataset.bank===bank.id));
  const {name,series,date,rate,url,move,events}=bank;
  $('.bank-focus').innerHTML=`<small>${list.length} economies · BIS</small><h2>${esc(name)}</h2><strong>${num(rate,3)}%</strong>
   <p>${diff(move,' bp')} · 1Y</p><div class="office-trace"></div><small class="bank-date">${date}</small>
   ${/^https:\/\/data\.bis\.org\/topics\/CBPOL\//.test(url)?ext(url,'BIS series'):''}`;
  const amount=$('.bank-focus strong'),stamp=$('.bank-date'),change=$('.bank-focus p');
  const currentChange=change.innerHTML;
  const format=v=>num(v,3)+'%';
  trace($('.bank-focus .office-trace'),series,{
   name:name+' policy rate',format,axis:false,step:true,stamps:series.map(([d])=>Date.parse(d)),
   read:point=>{
    setReading(amount,point?.text??format(rate));
    setReading(stamp,point?.date??date);
    if(point&&point.i!==series.length-1)change.textContent='Historical rate';
    else change.innerHTML=currentChange;
   }
  });
  plot($('.obs-plot'),series,name+' · policy rate','%',3);
  $('.bank-events').innerHTML='<div class="obs-caption">Changes in reported rate<span>Latest first</span></div>'+
   (events.length?events.slice(-12).reverse().map(e=>`<div class="obs-simple"><time>${e.date}</time><b>${num(e.rate,3)}%</b>${diff(e.bp,' bp')}</div>`).join(''):'<p>No changes during this period.</p>');
  lines();
 }
 function paint(){
  list=rows.filter(m=>focus==='All'||(focus==='Higher'?m.move>0:focus==='Lower'?m.move<0:m.move===0));
  if(order==='Highest rate')list.sort((a,b)=>b.rate-a.rate);
  if(order==='Largest move')list.sort((a,b)=>Math.abs(b.move)-Math.abs(a.move));
  const mid=Math.ceil(list.length/2);
  sides.forEach((side,i)=>side.innerHTML=list.slice(i*mid,(i+1)*mid).map(bank=>`<button data-bank="${bank.id}"><span>${esc(bank.name)}</span><b>${num(bank.rate,3)}%</b>${diff(bank.move,'')}</button>`).join(''));
  if(list.length)select(list.includes(chosen)?chosen:list[0]);
  else{svg.replaceChildren();$('.bank-focus').textContent='No matching economies.';$('.obs-plot').replaceChildren();$('.bank-events').replaceChildren();}
 }
 function highlight(e){
  const id=e.target.closest('[data-bank]')?.dataset.bank;
  const old=svg.querySelector('.preview');
  if(old?.dataset.arc===id)return;
  old?.classList.remove('preview');
  if(id)svg.querySelector('[data-arc="'+id+'"]')?.classList.add('preview');
 }
 field.onpointerover=field.onfocusin=highlight;
 field.onpointerleave=field.onfocusout=()=>svg.querySelector('.preview')?.classList.remove('preview');
 field.onclick=e=>{const id=e.target.closest('[data-bank]')?.dataset.bank;if(id)select(rows.find(m=>m.id===id));};
 $('select').onchange=e=>{order=e.target.value;paint();};
 tabs($('.obs-pills'),['All','Higher','Lower','Unchanged'],v=>{focus=v;paint();});
 const observer=new ResizeObserver(lines);observer.observe(field);
 return ()=>observer.disconnect();
}
function cycle(root,{rows}){
 const metrics=rows.filter(m=>!['SP500','USREC'].includes(m.id));
 tabsShell(root,['Compare over time','Recession watch','Fed & rates','Inflation and jobs'],(area,label)=>{
  if(label==='Compare over time')return cycleTimeline(area,rows,tabs);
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
// Bands use the same session index as the line. Clip both ends when a range
// crosses a recovery, without moving the trough to the edge of the window.
function drawEpisodes(chart,from,to,values,intervals){
 const high=Math.max(...values),low=Math.min(...values);
 const map=document.createElement('div');
 map.className='history-bands';map.setAttribute('aria-hidden','true');
 for(const [i,p] of intervals.entries()){
  if(p.start>=to||p.finish<=from)continue;
  const band=document.createElement('div');
  band.dataset.band=i;
  band.style.left=100*(Math.max(p.start,from)-from)/(to-from)+'%';
  band.style.right=100*(to-Math.min(p.finish,to))/(to-from)+'%';
  band.style.setProperty('--strength',Math.min(.32,.09-p.depth*.007));
  map.append(band);
  if(p.trough<from||p.trough>to)continue;
  const dot=document.createElement('div');
  dot.className='history-low';dot.dataset.band=i;
  dot.style.left=100*(p.trough-from)/(to-from)+'%';
  dot.style.top=(high===low?50:96-92*(values[p.trough-from]-low)/(high-low))+'%';
  map.append(dot);
 }
 const previous=chart.querySelector('.history-bands');
 if(previous)previous.replaceWith(map);else chart.prepend(map);
}

function historyDesk(root,{rows}){
 const series=rows.find(x=>x.id==='SP500').series;
 const {line,periods}=episodes(series);
 const index=new Map(series.map(([day],i)=>[day,i]));
 const dips=periods.filter(p=>p.depth<=-2).map(p=>({...p,start:index.get(p.peak[0]),trough:index.get(p.low[0]),finish:p.end?index.get(p.end[0]):series.length-1}));
 let level=true,limit=2,visible=[],chosen=null,windowRange;
 root.innerHTML=`<div class="history-view obs-two"><section>
  <div class="obs-pills" role="group" aria-label="Chart measure"><button data-measure="level">Index level</button><button data-measure="loss">Drawdown</button>
  <button data-all>Show full sample</button></div>
  <div class="obs-plot"></div><div class="obs-episode"></div>
 </section><section>
  <div class="obs-pills" role="group" aria-label="Minimum drawdown"><span>Declines</span>
  ${[2,5,10,20].map(n=>'<button data-depth="'+n+'">'+n+'%+</button>').join('')}</div>
  <div class="obs-caption"><span>Peak to trough</span><span class="history-count"></span></div>
  <div class="obs-periods"></div></section></div>`;
 const $=s=>root.querySelector(s),list=$('.obs-periods'),area=$('.obs-plot');
 let highlighted=[];
 function highlight(i){
  for(const el of highlighted)el.classList.remove('preview');
  highlighted=i==null?[]:root.querySelectorAll(`[data-band="${i}"],[data-period="${i}"]`);
  for(const el of highlighted)el.classList.add('preview');
 }
 function show(){
  const start=chosen?.start??0,end=chosen?.finish??series.length-1;
  const intervals=chosen?[{...chosen,start:0,trough:chosen.trough-start,finish:end-start}]:visible;
  for(const b of root.querySelectorAll('[data-period]'))b.setAttribute('aria-pressed',String(visible[b.dataset.period]===chosen));
  for(const b of root.querySelectorAll('[data-measure]'))b.setAttribute('aria-pressed',String((b.dataset.measure==='level')===level));
  $('[data-all]').hidden=!chosen;
  area.dataset.view=level?'index':'loss';
  plot(area,(level?series:line).slice(start,end+1),'S&P 500 · '+(level?'Daily close':'Below running peak'),level?'':'%',2,{
   range:windowRange,
   decorate:(canvas,a,b,values)=>{
    windowRange=[a,b];
    drawEpisodes(canvas,a,b,values,intervals);
    if(chosen)canvas.querySelectorAll('[data-band]').forEach(el=>el.dataset.band=visible.indexOf(chosen));
   },
   extra:i=>level?num(line[start+i][1],2)+'% from peak':num(series[start+i][1],2)+' pts'
  });
  $('.obs-episode').innerHTML=chosen?stats([['Peak',num(chosen.peak[1],2)],['Low',num(chosen.low[1],2)],['Drawdown',diff(chosen.depth)],['Recovery',chosen.end?.[0]||'Open']]):
   '<p>Shaded from the previous high to recovery or the last close. Dots mark the lowest close in each decline.</p>';
 }
 function filter(){
  visible=dips.filter(x=>x.depth<=-limit);
  if(chosen&&!visible.includes(chosen)){chosen=null;windowRange=undefined}
  for(const b of root.querySelectorAll('[data-depth]'))b.setAttribute('aria-pressed',String(+b.dataset.depth===limit));
  $('.history-count').textContent=visible.length+(visible.length===1?' decline':' declines');
  list.innerHTML=visible.map((x,i)=>`<button class="obs-simple" data-period="${i}"><span>${x.peak[0]} – ${x.low[0]}<small>${x.end?'Recovered '+x.end[0]:'Open at sample end'}</small></span>${diff(x.depth)}</button>`).join('')||'<p>No declines of this size.</p>';
  list.scrollTop=0;show();
 }
 root.querySelectorAll('[data-depth]').forEach(b=>b.onclick=()=>{limit=+b.dataset.depth;filter()});
 root.querySelectorAll('[data-measure]').forEach(b=>b.onclick=()=>{level=b.dataset.measure==='level';show()});
 $('[data-all]').onclick=()=>{chosen=null;windowRange=undefined;show();$('[data-measure][aria-pressed=true]').focus({preventScroll:true})};
 list.onclick=e=>{
  const b=e.target.closest('[data-period]');if(!b)return;
  const item=visible[b.dataset.period];
  chosen=item===chosen?null:item;windowRange=undefined;show();
  if(matchMedia('(max-width:850px)').matches)area.scrollIntoView({block:'center'});
 };
 const preview=e=>highlight(e.target.closest('[data-period]')?.dataset.period);
 list.onpointerover=preview;
 list.onpointerleave=()=>highlight();
 list.addEventListener('focusin',preview);
 list.addEventListener('focusout',()=>highlight());
 filter();
}
function brief(root,{rows}){
 const instruments=['BAA10Y','T10Y3M','DGS2','DGS10','DFII10','SP500'].map(id=>rows.find(m=>m.id===id));
 // Restrict the note and all changes to dates published for all six series.
 const maps=instruments.map(m=>new Map(m.series));
 const days=instruments.at(-1).series.map(([d])=>d).filter(d=>maps.every(m=>Number.isFinite(m.get(d)))).slice(-90);
 if(days.length<2){root.textContent='No common sessions to compare.';return}
 const recent=days.slice(1).reverse(),$=s=>root.querySelector(s);
 let selected=5;
 root.innerHTML=`<div class="obs-two brief-layout"><section>
 <div class="obs-caption"><span>Daily closes</span><div class="session-nav">
 <button type="button" data-prev-day aria-label="Previous shared session">‹</button>
 <select aria-label="Session">${recent.map(d=>'<option>'+d+'</option>').join('')}</select>
 <button type="button" data-next-day aria-label="Next shared session">›</button></div></div>
 <label class="brief-picker">Chart<select aria-label="Daily chart indicator">${instruments.map((m,i)=>'<option value="'+i+'">'+esc(m.name)+'</option>').join('')}</select></label>
 <div class="obs-plot"></div></section><div class="obs-note"><small></small><h2></h2><p></p>
 <div class="brief-caption"><span>Indicators</span><span></span></div>
 <div class="brief-list" role="group" aria-label="Chart a market indicator">
 ${instruments.map((m,i)=>`<button type="button" data-indicator="${i}"><span>${esc(m.name)}</span><span></span><b></b></button>`).join('')}
 </div><small class="brief-previous"></small>
 <p>${link('history','Market history')} &nbsp; ${link('cycle','Fed & rates')}</p></div></div>`;
 const picker=$('.session-nav select'),buttons=[...root.querySelectorAll('[data-indicator]')],area=$('.obs-plot');
 const selector=$('.brief-picker select'),list=$('.brief-list'),caption=$('.brief-caption span:last-child');
 const changes=buttons.map(()=>({}));
 // The note stays on the chosen date. During inspection, report actual
 // readings for the crosshair date, leaving gaps when an exchange was closed.
 const footer=$('.brief-previous');
 let inspected,previous;
 function readings(day){
  if(day===inspected)return;
  inspected=day;
  const latest=day===picker.value;
  setReading(caption,latest?'Change · '+day:'Level · '+day);
  setReading(footer,latest?'Changes since '+previous+' · Previous common date':'Levels on '+day+' · A dash means no observation on this date.');
  list.classList.toggle('reading',!latest);
  buttons.forEach((button,i)=>{
   const v=maps[i].get(day),m=instruments[i],{text,style,dates}=changes[i];
   const value=button.lastChild;
   value.className=latest?style:'';
   setReading(value,latest?text:Number.isFinite(v)?num(v,2)+(m.unit==='points'?'':' '+m.unit):'—');
   const pos=dates.indexOf(day),line=button.children[1];
   line.classList.toggle('located',!latest&&pos>=0);
   if(!latest&&pos>=0)line.style.setProperty('--at',100*pos/(dates.length-1)+'%');
  });
 }
 function show(k){
  selected=k;selector.value=String(k);
  const m=instruments[k],series=m.series.filter(([d])=>d<=picker.value).slice(-60);
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===k)));
  plot(area,series,series.length+' sessions · '+m.name,m.unit,2,{onRead:readings});
 }
 function render(){
  const i=days.indexOf(picker.value),day=days[i],prev=days[i-1];
  const moves=maps.map(m=>[m.get(prev),m.get(day)]);
  const ret=delta(moves[5]),spread=(moves[3][1]-moves[2][1])*100;
  $('[data-prev-day]').disabled=i===1;$('[data-next-day]').disabled=i===days.length-1;
  $('.obs-note small').textContent='US markets · '+day;
  $('.obs-note h2').textContent='S&P 500 '+(ret>0?'gains':ret<0?'falls':'flat')+' '+num(Math.abs(ret),2)+'%';
  $('.obs-note p').textContent='The index closed at '+num(moves[5][1],2)+'. The 10-year Treasury yielded '+num(moves[3][1],2)+'%, '+num(Math.abs(spread))+' bp '+(spread>=0?'above':'below')+' the 2-year.';
  previous=prev;
  buttons.forEach((b,k)=>{
   const index=instruments[k].id==='SP500',change=index?ret:(moves[k][1]-moves[k][0])*100;
   const sample=instruments[k].series.filter(([d])=>d<=day).slice(-60);
   b.children[1].innerHTML=spark(sample.map(r=>r[1]),tone(change));
   changes[k]={dates:sample.map(r=>r[0]),style:tone(change),text:(change>0?'+':'')+num(change,2)+(index?'%':' bp')};
   b.title=instruments[k].name+' · '+num(moves[k][1],2)+' '+instruments[k].unit+' · '+day;
  });
  inspected=null;show(selected);
 }
 selector.onchange=()=>show(+selector.value);
 $('.brief-list').onclick=e=>{
  const b=e.target.closest('[data-indicator]');if(!b)return;
  show(+b.dataset.indicator);
  if(matchMedia('(max-width:850px)').matches)area.scrollIntoView({block:'center'});
 };
 $('[data-prev-day]').onclick=()=>{picker.selectedIndex++;render()};
 $('[data-next-day]').onclick=()=>{picker.selectedIndex--;render()};
 picker.onchange=render;render();
}
// Length encodes a single published metric. Clicking the column or using
// the picker changes the metric without disturbing the source table.
function ranking(host,rows,metrics,title){
 if(!rows.length)return;
 const panel=document.createElement('section');panel.className='rank-figure';
 panel.innerHTML=`<div class="rank-legend"><select aria-label="Rank by">${metrics.map(([name],i)=>'<option value="'+i+'">'+esc(name)+'</option>').join('')}</select>
 <input type="search" aria-label="Filter ranked names" placeholder="Filter names"></div>
 <div class="rank-track"></div><output></output>`;
 host.prepend(panel);
 const picker=panel.querySelector('select'),search=panel.querySelector('input'),track=panel.querySelector('.rank-track'),read=panel.lastChild;
 function render(){
  const [label,get,fmt]=metrics[picker.value],query=search.value.trim().toLowerCase();
  const ranked=rows.map((r,i)=>({i,name:title(r),v:get(r)})).filter(r=>Number.isFinite(r.v)&&r.name.toLowerCase().includes(query)).sort((a,b)=>b.v-a.v);
  const list=ranked.slice(0,8),peak=Math.max(1e-12,...list.map(r=>Math.abs(r.v)));
  track.replaceChildren();
  read.textContent=list.length?'':'No matching names';
  for(const r of list){
   const b=document.createElement('button');b.type='button';
   b.innerHTML='<span></span><i></i><strong></strong>';
   b.firstChild.textContent=r.name;b.lastChild.textContent=fmt(r.v);
   b.style.setProperty('--amount',Math.abs(r.v)/peak*100+'%');
   b.classList.toggle('below-zero',r.v<0);b.title=r.name+' · '+fmt(r.v);
   b.onclick=()=>{
    for(const el of track.children)el.setAttribute('aria-pressed',String(b===el));
    read.replaceChildren();const name=document.createElement('strong');name.textContent=r.name;read.append(name);
    for(const [key,value,format] of metrics){
     const span=document.createElement('span'),v=value(rows[r.i]);
     span.textContent=key+'  '+(Number.isFinite(v)?format(v):'Unavailable');read.append(span);
    }
   };
   track.append(b);
  }
  track.firstChild?.click();
  for(const [i,row] of [...host.querySelectorAll('tbody tr')].entries())row.hidden=!title(rows[i]).toLowerCase().includes(query);
  track.setAttribute('aria-label',label+' · Top '+list.length);
 }
 picker.onchange=search.oninput=render;render();
}

function network(area,chain){
 area.innerHTML=stats([['Block height',num(chain.height)],['Pending transactions',num(chain.pending)],['Medium fee',num(chain.fee)+' sat/kB']])+
 `<div class="chain-study"><div><small>Fee estimate · snapshot</small><output></output>
  <label>Transaction size <b></b><input type="range" min="100" max="2000" step="10" value="250" aria-label="Transaction size in bytes"></label>
  <small>Uses the published medium fee per 1,000 bytes. Actual fees may vary.</small></div>
  <svg viewBox="0 0 540 240" aria-hidden="true"></svg></div><p>BlockCypher · ${utc(chain.t)}</p>`;
 const input=area.querySelector('input'),size=input.previousElementSibling,out=area.querySelector('output'),svg=area.querySelector('svg');
 svg.innerHTML=Array.from({length:20},(_,i)=>{
  const col=i%5,row=Math.floor(i/5),x=67+63*col+52*row,y=94-17*col+34*row;
  return `<g transform="translate(${x} ${y})" stroke="currentColor" stroke-width="1.4">
  <path d="M-50 0 6 -16 50 0 -6 16Z" fill="currentColor" fill-opacity=".3"/>
  <path d="M-50 0v22l44 16 56-16V0M-6 16V38" fill="none"/></g>`;
 }).join('');
 const blocks=[...svg.children],opacity=[];
 input.oninput=()=>{
  const bytes=+input.value;
  setReading(size,bytes+' bytes');setReading(out,num(Math.ceil(bytes*chain.fee/1000))+' sat');
  input.setAttribute('aria-valuetext',bytes+' bytes');
  for(const [i,node] of blocks.entries()){
   const alpha=.1+.9*Math.min(1,Math.max(0,bytes/100-i));
   if(opacity[i]!==alpha){node.setAttribute('opacity',alpha);opacity[i]=alpha}
  }
 };
 input.oninput();
}
function crypto(root,data,signal){
 let current;
 signal.addEventListener('abort',()=>current?.abort(),{once:true});
 const {rows,sentiment,chain,stable,exchanges,deriv}=data;
 const score=sentiment.at(-1);
 tabsShell(root,['Prices','Compare','Where it trades','Derivatives','Stablecoins','DeFi','Bitcoin network','Fear & Greed'],(area,label)=>{
  current?.abort();
  root.dataset.cryptoView=label;
  const usd=v=>'$'+compact(v);
  // Small funding rates need significant digits even below 0.001%.
  const pc=v=>v.toLocaleString('en-US',Math.abs(v)<1?{maximumSignificantDigits:4}:{maximumFractionDigits:3})+'%';
  const percentCell=v=>Number.isFinite(v)?`<span class="${tone(v)}">${v>0?'+':''}${pc(v)}</span>`:'—';
  const table=(head,items)=>{
   area.innerHTML=`<div class="obs-table"><table><thead><tr>${head.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${items.map(xs=>'<tr>'+xs.map((x,i)=>'<td data-field-name="'+esc(head[i])+'">'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  };
  if(label==='Prices'){
   area.innerHTML=`<div class="obs-two"><section><div class="obs-totals"></div><div class="coin-feed"></div><div class="obs-plot"></div></section><div class="obs-series">${rows.map((c,i)=>`<button data-coin="${i}"><span>${esc(c.sym)}<small>$${num(c.price,c.price<1?6:2)}</small></span>${spark(c.series,tone(c.change))}${diff(c.change)}</button>`).join('')}</div></div>`;
   current=new AbortController();
   const realtime=liveStrip(area.querySelector('.coin-feed'),current.signal);
   const list=area.querySelector('.obs-series');
   list.onkeydown=e=>{
    const button=e.target.closest('[data-coin]');
    if(!button||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    e.preventDefault();
    const i=+button.dataset.coin;
    const next=e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1)));
    if(next===i)return;
    list.children[next].focus();pick(next);
   };
   function pick(i){
    const c=rows[i];
    realtime(instrument('crypto',c.sym));
    area.querySelectorAll('[data-coin]').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    area.querySelector('.obs-totals').innerHTML=stats([[c.name+' · '+dateOnly(c.t),'$'+num(c.price,c.price<1?6:2)],['24h',diff(c.change)],['Market cap','$'+compact(c.cap)],['Volume','$'+compact(c.volume)]]);
    plot(area.querySelector('.obs-plot'),c.series.map((v,j)=>['Sample '+(j+1),v]),c.sym+' · 7 days through '+dateOnly(c.t),'USD',c.price<1?6:2);
   }
   list.onclick=e=>{const b=e.target.closest('button');if(b)pick(+b.dataset.coin);};pick(0);
  }else if(label==='Compare'){
   const options=rows.map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join('');
   area.innerHTML='<div class="obs-filter"><select aria-label="First asset">'+options+'</select><select aria-label="Second asset">'+options+'</select></div><div class="obs-pair"></div>';
   const [a,b]=area.querySelectorAll('select');b.value=1;
   function pair(){
    if(a.value===b.value)b.selectedIndex=(a.selectedIndex+1)%rows.length;
    const x=rows[a.value],y=rows[b.value];
    const vals=[x,y].map(m=>m.series.map(n=>100*(n/m.series[0]-1)));
    const min=Math.min(...vals.flat()),max=Math.max(...vals.flat());
    area.lastChild.innerHTML=stats([[x.name,diff(vals[0].at(-1))],[y.name,diff(vals[1].at(-1))],['Difference',diff(vals[0].at(-1)-vals[1].at(-1),' pp')]])+'<div class="obs-canvas">'+vals.map((v,i)=>spark(v,i?'second':'accent',false,[min,max])).join('')+'</div><small>Sampled 7-day change from each starting price. The second asset is shown in mint.</small>';
    const box=area.querySelector('.obs-canvas'),out=document.createElement('output');
    const n=Math.min(...vals.map(v=>v.length));
    if(n<2)return;
    box.before(out);out.className='pair-read';
    box.insertAdjacentHTML('beforeend','<i></i><input type="range" min="0" max="'+(n-1)+'" value="'+(n-1)+'" aria-label="Compare samples">');
    const slider=box.querySelector('input');
    cursor(box,Array.from({length:n},(_,i)=>vals[0][Math.round(i*(vals[0].length-1)/(n-1))]),i=>{
     const value=k=>vals[k][Math.round(i*(vals[k].length-1)/(n-1))];
     const l=value(0),r=value(1);
     setReading(out,'Sample '+(i+1)+' · '+x.sym+' '+num(l,2)+'% · '+y.sym+' '+num(r,2)+'% · '+num(l-r,2)+' pp');
     slider.setAttribute('aria-valuetext',out.textContent);
     return ['Sample '+(i+1),'Gap '+num(l-r,2)+' pp'];
    },{min,max,value:i=>vals[1][Math.round(i*(vals[1].length-1)/(n-1))]});
   }
   a.onchange=b.onchange=pair;pair();
  }else if(label==='Where it trades')exchangeEarth(area,exchanges,signal);
  else if(label==='DeFi'){
   area.innerHTML='<p>Loading protocols…</p>';
   const active=area.firstChild;
   get('protocols',signal).then(feed=>{
    if(!active.isConnected)return;
    table(['Protocol','Sector','Chains','TVL · USD','24h'],feed.rows.map(x=>[esc(x.name),esc(x.type),num(x.chains),compact(x.tvl),percentCell(x.change)]));
    ranking(area,feed.rows,[['TVL',r=>r.tvl,usd],['24h change',r=>r.change,pc],['Chains',r=>r.chains,v=>num(v)]],r=>r.name);
    area.insertAdjacentHTML('afterbegin','<small>DefiLlama · '+utc(feed.at)+'</small>');
   }).catch(()=>{if(active.isConnected)active.textContent='Protocol data unavailable.';});
  }
  else if(label==='Derivatives'){
   table(['Perpetual','Market','Open interest · USD','Funding','Volume · USD'],deriv.map(x=>[esc(x.sym),esc(x.market),compact(x.oi),percentCell(x.rate),compact(x.vol)]));
   ranking(area,deriv,[['Open interest',r=>r.oi,usd],['Volume',r=>r.vol,usd],['Funding',r=>r.rate,pc]],r=>r.sym+' · '+r.market);
  }else if(label==='Stablecoins'){
   table(['USD token','Price · USD','Circulating','7-day supply'],stable.map(x=>[esc(x.name),num(x.price,5),compact(x.amount),percentCell(delta([x.week,x.amount]))]));
   ranking(area,stable,[['Circulating',r=>r.amount,v=>compact(v)],['7-day supply',r=>delta([r.week,r.amount]),pc],['Price',r=>r.price,v=>'$'+num(v,5)]],r=>r.name);
  }else if(label==='Bitcoin network')network(area,chain);
  else{
   area.innerHTML='<h2>'+num(score[1])+' / 100 · '+esc(score[2])+'</h2><div class="obs-plot"></div>';plot(area.lastChild,sentiment,'Alternative.me · Bitcoin sentiment','/ 100');
  }
 });
}

function currencies(root,{rows},signal){
 const keys=Object.keys(rows.at(-1)[1]).filter(k=>/^[A-Z]{3}$/.test(k)).sort();
 const majors=['USD','EUR','JPY','GBP','CHF','CAD','AUD'].filter(k=>keys.includes(k));
 let base='USD',quote=keys.includes('JPY')?'JPY':keys.find(key=>key!==base),period=1;
 const entry=takeFx();
 if(entry?.every(code=>keys.includes(code)))[base,quote]=entry;
 const opts=keys.map(v=>'<option>'+v+'</option>').join('');
 root.innerHTML=`<div class="obs-filter"><div>Base <select aria-label="Base currency">${opts}</select> <button data-flip aria-label="Swap currencies">Swap</button> Quote <select aria-label="Quote currency">${opts}</select></div><small>ECB · ${esc(rows.at(-1)[0])}</small></div>
 <div class="obs-two data-lens">
 <section><div class="obs-totals"></div><div class="fx-feed"></div><div class="obs-plot"></div></section>
 <section class="fx-heat"><div class="obs-caption">Cross rates · %<div class="fx-spans" role="group" aria-label="Change in trading sessions">
 ${[1,5,20].map(n=>'<button data-period="'+n+'" aria-label="'+n+' sessions">'+n+'D</button>').join('')}</div></div>
 <div class="fx-preview"><b></b><output></output><span></span></div>
 <div class="fx-grid" role="group" aria-label="Currency returns. Base in rows, quote in columns. Use the arrow keys to inspect a pair."></div>
 <small>Base in rows · Quote in columns · <span></span></small></section></div>
 <div class="obs-caption">All pairs <span>Daily change</span></div><div class="obs-series fx-all"></div>`;
 const $=s=>root.querySelector(s),[a,b]=root.querySelectorAll('select'),list=$('.fx-all'),matrix=$('.fx-grid');
 const realtime=liveStrip($('.fx-feed'),signal);
 const [symbol,fixing,move]=$('.fx-preview').children;
 const memo=new Map();
 function rate(from,to){
  const id=from+'/'+to;
  if(memo.has(id))return memo.get(id);
  const series=rows.filter(([,r])=>r[from]>0&&r[to]>0).map(([d,r])=>[d,r[to]/r[from]]);
  const price=series.at(-1)[1],digits=price<.01?8:5;
  const changes={};
  for(const n of [1,5,20])changes[n]=series.length>n?delta([series.at(-1-n)[1],price]):null;
  const data={id,from,to,series,price,digits,changes};
  memo.set(id,data);return data;
 }
 const signed=n=>n==null?'—':(n>0?'+':'')+n.toFixed(2);
 let active,columns=[],highlight;
 function preview(pair){
  const value=pair.changes[period];
  setReading(symbol,pair.id);setReading(fixing,num(pair.price,pair.digits));
  setReading(move,value===null?'No baseline':signed(value)+'%');move.className=tone(value);
  if(highlight===pair.id)return;
  highlight=pair.id;
  for(const node of matrix.querySelectorAll('[data-axis]'))node.classList.toggle('lit',node.dataset.axis===(node.dataset.row?pair.from:pair.to));
 }
 function matrixView(){
  const focus=matrix.contains(document.activeElement)?document.activeElement.dataset.cross:null;
  columns=majors.slice();
  for(const k of [base,quote])if(!columns.includes(k)){
   const index=columns.findLastIndex(x=>x!==base&&x!==quote);
   if(index<0)columns.push(k);else columns[index]=k;
  }
  const pairs=columns.flatMap(x=>columns.filter(y=>x!==y).map(y=>rate(x,y)));
  const peak=Math.max(.01,...pairs.map(p=>Math.abs(p.changes[period])));
  const header=(k,row=false)=>'<span data-axis="'+k+'"'+(row?' data-row="1"':'')+'>'+k+'</span>';
  matrix.style.setProperty('--cols',columns.length);
  // Keep the same buttons when only the period or the selected pair
  // changes. CSS transitions can now interpolate each cell in place.
  if(matrix.dataset.axes!==columns.join()){
   matrix.dataset.axes=columns.join();
   matrix.innerHTML='<span></span>'+columns.map(k=>header(k)).join('')+columns.map(x=>header(x,true)+columns.map(y=>{
    if(x===y)return '<i aria-hidden="true"></i>';
    return '<button data-cross="'+x+'/'+y+'"></button>';
   }).join('')).join('');
  }
  for(const button of matrix.querySelectorAll('[data-cross]')){
   const {id,changes}=memo.get(button.dataset.cross),n=changes[period],selected=id===active.id;
   const label=n===null?'no baseline':signed(n)+' percent';
   button.setAttribute('aria-label',id+' '+label+', '+period+(period===1?' session':' sessions'));
   button.tabIndex=selected?0:-1;
   button.setAttribute('aria-pressed',String(selected));
   button.className=tone(n);
   button.style.setProperty('--weight',Math.round(10+45*Math.sqrt(Math.abs(n)/peak))+'%');
   setReading(button,signed(n));
  }
  for(const t of root.querySelectorAll('[data-period]'))t.setAttribute('aria-pressed',String(+t.dataset.period===period));
  setReading($('.fx-heat small span'),period+(period===1?' session':' sessions'));
  highlight=null;preview(active);
  if(focus)matrix.querySelector('[aria-pressed=true]').focus({preventScroll:true});
 }
 function paint(){
  a.value=base;b.value=quote;
  realtime(instrument('fx',base,quote));
  const rates=keys.filter(x=>x!==base).map(x=>rate(base,x)).sort((x,y)=>y.changes[1]-x.changes[1]);
  active=rate(base,quote);
  if(list.dataset.base!==base){
   list.dataset.base=base;
   list.innerHTML=rates.map(m=>`<button data-pair="${m.to}"><b>${m.id}</b>${spark(m.series.map(v=>v[1]),tone(m.changes[1]))}<span>${num(m.price,m.digits)}</span>${diff(m.changes[1])}</button>`).join('');
  }
  for(const item of list.children)item.setAttribute('aria-pressed',String(item.dataset.pair===quote));
  $('.obs-totals').innerHTML=stats([[active.id+' · ECB',num(active.price,active.digits)],['1 session',diff(active.changes[1])],['5 sessions',diff(active.changes[5])],['20 sessions',diff(active.changes[20])]]);
  plot($('.obs-plot'),active.series,quote+' per '+base,quote,active.digits);
  matrixView();
 }
 a.onchange=()=>{if(a.value===quote)quote=base;base=a.value;paint()};
 b.onchange=()=>{if(b.value===base)base=quote;quote=b.value;paint()};
 $('[data-flip]').onclick=()=>{[base,quote]=[quote,base];paint()};
 $('.fx-spans').onclick=e=>{if(e.target.dataset.period){period=+e.target.dataset.period;matrixView()}};
 const inspectCross=e=>{
  const id=e.target.dataset.cross;
  if(id)preview(memo.get(id));
 };
 matrix.addEventListener('focusin',inspectCross);
 matrix.addEventListener('pointerover',inspectCross);
 matrix.addEventListener('focusout',e=>{if(!matrix.contains(e.relatedTarget))preview(active)});
 matrix.onpointerleave=()=>preview(active);
 matrix.onkeydown=e=>{
  const id=e.target.dataset.cross;
  const dir={ArrowRight:[0,1],ArrowLeft:[0,-1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];
  if(!id||!dir)return;
  e.preventDefault();
  let [i,j]=id.split('/').map(k=>columns.indexOf(k));
  do{i+=dir[0];j+=dir[1]}while(i===j);
  const target=matrix.querySelector('[data-cross="'+columns[i]+'/'+columns[j]+'"]');
  if(target){matrix.querySelector('[tabindex="0"]').tabIndex=-1;target.tabIndex=0;target.focus()}
 };
 matrix.onclick=e=>{
  if(e.target.dataset.cross){[base,quote]=e.target.dataset.cross.split('/');paint()}
 };
 list.onclick=e=>{const k=e.target.closest('button')?.dataset.pair;if(k){quote=k;paint()}};
 paint();
}
const factLabel=key=>({
 revenue:'Revenue',netIncome:'Net income',eps:'Diluted EPS',dilutedShares:'Diluted shares',
 operatingCashflow:'Operating cash flow',capex:'Capital expenditure',assets:'Assets',equity:'Equity'
}[key]||key.replace(/([A-Z])/g,' $1'));

// Only like-for-like USD disclosures share a scale. A missing SEC fact is
// never replaced by zero, or inferred from an unrelated tag.
function filingCompare(host,row,others,sign){
 if(!others.length)return;
 const left=row.annual.facts.filter(f=>f.unit==='USD'&&Number.isFinite(f.value));
 host.innerHTML=`<div class="obs-caption">Compare filings<select aria-label="Comparison filing">
 ${others.map(o=>'<option>'+esc(o.ticker)+'</option>').join('')}</select></div>
 <div class="filing-periods"></div><div class="filing-bars"></div><output></output>
 <small>Fiscal years may end on different dates. Bar lengths compare absolute USD values within each row. Only shared facts are shown.</small>`;
 const selector=host.querySelector('select'),head=host.querySelector('.filing-periods'),bars=host.querySelector('.filing-bars'),read=host.querySelector('output');
 let metric='netIncome';
 function draw(){
  const other=others[selector.selectedIndex];
  const right=new Map(other.annual.facts.filter(f=>f.unit==='USD'&&Number.isFinite(f.value)).map(f=>[f.key,f.value]));
  const shared=left.filter(f=>right.has(f.key));
  head.innerHTML=[row,other].map(r=>`<div><b>${esc(r.ticker)}</b><small>FY end · ${r.annual.end}</small></div>`).join('');
  bars.onpointerleave=null;bars.replaceChildren();
  if(!shared.length){read.textContent='No shared dollar figures.';return}
  if(!shared.some(f=>f.key===metric))metric=shared[0].key;
  function display(key){
   const f=shared.find(f=>f.key===key),value=right.get(key),gap=f.value-value;
   read.textContent=factLabel(key)+' · '+row.ticker+' minus '+other.ticker+'   '+(gap>0?'+':'')+sign(gap);
   for(const b of bars.children)b.setAttribute('aria-pressed',String(b.dataset.fact===key));
  }
  for(const {key,value} of shared){
   const peer=right.get(key),peak=Math.max(1,Math.abs(value),Math.abs(peer));
   const button=document.createElement('button');button.type='button';button.dataset.fact=key;
   button.innerHTML='<span>'+esc(sign(value))+'</span><b>'+esc(factLabel(key))+'</b><span>'+esc(sign(peer))+'</span><i></i><i></i>';
   button.setAttribute('aria-label',factLabel(key)+' · '+row.ticker+' '+sign(value)+' · '+other.ticker+' '+sign(peer));
   button.style.setProperty('--first',100*Math.abs(value)/peak+'%');
   button.style.setProperty('--second',100*Math.abs(peer)/peak+'%');
   button.onclick=()=>{metric=key;display(key)};
   button.onfocus=()=>{metric=key;display(key)};
   button.onpointerenter=e=>{if(e.pointerType==='mouse')display(key)};
   bars.append(button);
  }
  bars.onpointerleave=()=>display(metric);
  display(metric);
 }
 selector.onchange=draw;draw();
}
function filings(root,{rows}){
 tabsShell(root,rows.map(r=>r.ticker),(area,ticker)=>{
  const row=rows.find(r=>r.ticker===ticker),a=row.annual;
  const facts=a.facts.filter(f=>Number.isFinite(f.value)),byKey=Object.fromEntries(facts.map(f=>[f.key,f.value]));
  const n=byKey.netIncome,rev=byKey.revenue,free=byKey.operatingCashflow-byKey.capex;
  const url='https://www.sec.gov/Archives/edgar/data/'+Number(row.cik)+'/'+a.accession.replaceAll('-','')+'/'+a.accession+'-index.html';
  area.innerHTML=`<div class="obs-two filing-view"><div>
  <h2>${ticker} · ${esc(a.form)}</h2><p>${a.start} — ${a.end} · Filed ${a.filed}</p>
  ${stats([['Revenue',rev?'$'+compact(rev):'—'],['Net income',Number.isFinite(n)?signDollar(n):'—'],['Net margin',rev&&Number.isFinite(n)?num(n*100/rev,2)+'%':'—'],['Free cash flow',Number.isFinite(free)?signDollar(free):'—']])}
  <p>Net margin divides net income by revenue. Free cash flow subtracts capital expenditure from operating cash flow.</p>
  <div class="filing-figure"></div>
  ${ext(url,'Open filing on EDGAR')} &nbsp; ${link('insiders','Insider transactions')}
  </div><section class="filing-compare"></section></div><div class="filing-facts"><div class="obs-caption">Reported facts <span>Value</span></div>${facts.map(f=>`<div class="obs-simple"><span>${esc(factLabel(f.key))}<small>${esc(f.tag)}</small></span><b>${num(f.value,3)}<small>${esc(f.unit)}</small></b></div>`).join('')}</div>`;
  const usd=facts.filter(f=>f.unit==='USD');
  ranking(area.querySelector('.filing-figure'),usd,[['Reported value',f=>f.value,sign],['Absolute value',f=>Math.abs(f.value),sign]],f=>factLabel(f.key));
  filingCompare(area.querySelector('.filing-compare'),row,rows.filter(r=>r!==row),sign);
  function sign(v){return (v<0?'−':'')+'$'+compact(Math.abs(v))}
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
  ctx.shadowColor='#7eb5ff';ctx.shadowBlur=18;ctx.drawImage(sphere,cx-radius,cy-radius);ctx.shadowBlur=0;
  ctx.beginPath();ctx.arc(cx,cy,radius,0,7);ctx.strokeStyle='#9ec4ffaa';ctx.lineWidth=1.4;ctx.stroke();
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
   ctx.font='560 20px "Hanken Grotesk",sans-serif';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle='#08111d';ctx.fillStyle='#fff4d4';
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
