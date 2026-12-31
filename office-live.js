import {coinIds,latestSales} from './office-sources.js';
import {readQuote} from './market-stream.js';
import {setReading} from './office-trace.js';

// These are public Yahoo instruments. Keep streamed observations separate
// from verified closing bars, ECB fixings, portfolio marks and model inputs.
const coins=new Set('BTC ETH USDT USDC BNB XRP SOL TRX ZEC XMR DOGE LINK ADA DAI XLM BCH LTC NEAR UNI AVAX SUI HBAR SHIB QNT CRO PEPE PAXG AAVE'.split(' '));
export function instrument(market,code,unit){
 if(typeof code!=='string')return null;
 if(market==='fx'){
  if(!/^[A-Z]{3}$/.test(code)||!/^[A-Z]{3}$/.test(unit)||code===unit)return null;
  const symbol=(code==='USD'&&['JPY','CAD','CHF','IDR','CNY','INR','HKD','SGD'].includes(unit)?unit:code+unit)+'=X';
  return {symbol,market,currency:unit,label:code+'/'+unit};
 }
 if(market==='crypto'&&coinIds.has(code))return {symbol:code+'-USD',code,market,currency:'USD',label:code+'/USD',pollOnly:!coins.has(code)};
 if((market==='index'||market==='future')&&/^[A-Z0-9^.=-]{1,18}$/.test(code)&&/^[A-Z]{3}$/.test(unit?.currency)&&/^[A-Z0-9]{2,6}$/.test(unit?.exchange)){
  return {symbol:code,market,currency:unit.currency,exchange:unit.exchange,label:code+' · '+(market==='index'?'points':unit.currency)};
 }
 if((market==='us'||market==='idx')&&/^[A-Z][A-Z0-9-]{0,11}$/.test(code)){
  const idx=market==='idx';
  return {symbol:code+(idx?'.JK':''),market,currency:idx?'IDR':'USD',label:code+(idx?' · IDR':' · USD')};
 }
 return null;
}

const maxAge=30*60*1000;
export function quoteState(tick,now){
 if(!Number.isSafeInteger(tick?.time)||tick.time<=0||tick.time>now+30000||now-tick.time>maxAge)return 'waiting';
 return now-tick.time>=60000?'delayed':'streaming';
}

// One socket per visible surface, irrespective of the number of symbols.
// Do not reuse callbacks or last prices across instruments.
function listen(specs,paint){
 const wanted=new Map(specs.filter(spec=>!spec.pollOnly).map(spec=>[spec.symbol,spec]));
 const buffers=new Map();
 const life=new AbortController(),options={signal:life.signal};
 let socket,timeout,frame=0,attempts=0,lastMessage=0,status='waiting',started=0;
 function invalidate(){
  if(!frame)frame=requestAnimationFrame(()=>{
   frame=0;
   paint(buffers,status,Date.now());
  });
 }
 function stop(){
  clearTimeout(timeout);
  const old=socket;socket=null;
  old?.close();
 }
 function retry(){
  stop();
  status='retrying';invalidate();
  timeout=setTimeout(connect,Math.min(60000,3000*2**Math.min(attempts++,5)));
 }
 function connect(){
  stop();
  if(life.signal.aborted)return;
  if(document.hidden||!navigator.onLine){
   status=document.hidden?'paused':'offline';invalidate();return;
  }
  status='waiting';started=Date.now();invalidate();
  if(!wanted.size)return;
  let ws;
  try{ws=socket=new WebSocket('wss://streamer.finance.yahoo.com/?version=2')}catch{retry();return}
  const subscription=JSON.stringify({subscribe:[...wanted.keys()]});
  timeout=setTimeout(retry,14000);
  function subscribe(){
   if(ws!==socket)return;
   clearTimeout(timeout);
   if(Date.now()-lastMessage>120000){retry();return}
   try{ws.send(subscription)}catch{retry();return}
   timeout=setTimeout(subscribe,20000);
  }
  ws.onopen=()=>{
   if(socket!==ws)return;
   lastMessage=Date.now();subscribe();
  };
  ws.onmessage=e=>{
   if(socket!==ws||document.hidden)return;
   const now=Date.now(),tick=readQuote(e.data,wanted,now);
   if(quoteState(tick,now)==='waiting')return;
   const rows=buffers.get(tick.symbol)||[],last=rows.at(-1);
   if(last&&tick.time<last.time)return;
   if(last&&tick.time===last.time){
    if(last.price===tick.price){
     lastMessage=now;
     if(status!=='connected'){attempts=0;status='connected';invalidate()}
     return;
    }
    rows.pop();
   }
   if(last&&tick.time-last.time>=60000)rows.length=0;
   rows.push(tick);
   if(rows.length>120)rows.shift();
   buffers.set(tick.symbol,rows);
   lastMessage=now;attempts=0;status='connected';invalidate();
  };
  ws.onclose=ws.onerror=()=>{if(ws===socket)retry()};
 }
 document.addEventListener('visibilitychange',connect,options);
 for(const event of ['online','offline','pageshow'])window.addEventListener(event,connect,options);
 window.addEventListener('pagehide',stop,options);
 const ageTimer=setInterval(()=>{
  if(document.hidden)return;
  if(status==='waiting'&&Date.now()-started>=15000){status='quiet';invalidate()}
  else if(buffers.size)invalidate();
 },5000);
 connect();
 return ()=>{life.abort();stop();clearInterval(ageTimer);cancelAnimationFrame(frame)};
}

const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const dateStamp=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric'});
const formatters=new Map();
function price(spec,tick){
 const n=tick.price;
 const digits=spec.market==='fx'?(n>=100?3:n<.01?8:5):n<1?Math.min(9,4-Math.floor(Math.log10(n))):n<10?4:2;
 if(!formatters.has(digits))formatters.set(digits,new Intl.NumberFormat('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}));
 return formatters.get(digits).format(n);
}
const words={snapshot:'Last reported',quiet:'No recent quotes',waiting:'Waiting for quotes',offline:'Offline',retrying:'Reconnecting',paused:'Paused',streaming:'Streaming',delayed:'Delayed'};
function stateOf(tick,status,now){
 return status==='connected'?quoteState(tick,now):status;
}

let pendingPair;
export function takeFx(){
 const pair=pendingPair;pendingPair=null;
 return pair;
}
export function watchHorizon(cover,signal){
 const specs=[instrument('crypto','BTC'),instrument('fx','EUR','USD'),instrument('fx','USD','JPY')];
 const band=document.createElement('nav');
 band.className='horizon-ticks';band.setAttribute('aria-label','Yahoo Finance streaming quotes, may be delayed');
 const links=specs.map(spec=>{
  const a=document.createElement('a');
  a.hidden=true;a.href=spec.market==='crypto'?'#market/crypto':'#market/currencies';
  a.innerHTML='<span></span><b></b>';a.firstChild.textContent=spec.label;
  if(spec.market==='fx')a.addEventListener('click',e=>{
   if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)pendingPair=spec.label.split('/');
  });
  band.append(a);return a;
 });
 const source=document.createElement('small');
 band.append(source);band.hidden=true;cover.append(band);
 const paint=(buffers,status,now)=>{
  let count=0;
  specs.forEach((spec,i)=>{
   const tick=buffers.get(spec.symbol)?.at(-1),link=links[i];
   link.hidden=stateOf(tick,status,now)!=='streaming';
   if(link.hidden)return;
   count++;
   setReading(link.lastChild,price(spec,tick));
   link.title='Yahoo Finance · '+clock.format(tick.time)+' WIB · May be delayed';
  });
  band.hidden=!count;
  if(count)setReading(source,'Streaming · Yahoo Finance');
 };
 let close;
 // Suspend this channel while the user explores the chapters below it.
 const observer=new IntersectionObserver(entries=>{
  if(signal.aborted)return;
  if(entries.at(-1).isIntersecting)close??=listen(specs,paint);
  else{close?.();close=null;band.hidden=true}
 });
 observer.observe(cover);
 signal.addEventListener('abort',()=>{observer.disconnect();close?.()},{once:true});
}

// The readout can stay pinned to a specific source timestamp while the
// right edge advances. New messages never steal pointer or keyboard focus.
export function liveStrip(host,signal){
 const box=document.createElement('section');
 box.hidden=true;box.className='quote-strip';
 box.innerHTML=`<div><span></span> <b></b><time></time></div>
  <div class="quote-trail" hidden><svg aria-hidden="true" viewBox="0 0 200 40" preserveAspectRatio="none"><path data-fill fill="currentColor"/><path fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg><i></i>
  <input type="range" min="0" aria-label="Inspect streamed prices"></div>
  <div><small></small><span>Yahoo Finance · May be delayed</span></div><button type="button">Pause</button>`;
 host.append(box);
 const [name,value,stamp]=box.firstChild.children;
 const trail=box.querySelector('.quote-trail'),path=trail.querySelector('path[stroke]'),fill=trail.querySelector('[data-fill]'),dot=trail.querySelector('i');
 const range=trail.querySelector('input'),button=box.querySelector('button'),status=box.querySelector('small');
 const provider=status.nextElementSibling;
 let fallback=[],primary=[],connection='waiting',revision=0;
 let spec,stop,rows=[],last,selected,paused=false,positions=[];
 function display(){
  const i=selected==null?rows.length-1:rows.findIndex(r=>r.time===selected);
  if(i<0){selected=null;if(rows.length)display();return}
  trail.toggleAttribute('data-reading',selected!=null);
  const tick=rows[i],when=(tick.source?dateStamp.format(tick.time)+' · ':'')+clock.format(tick.time)+' WIB';
  setReading(value,price(spec,tick));setReading(stamp,when);
  stamp.dateTime=new Date(tick.time).toISOString();
  range.value=String(i);range.setAttribute('aria-valuetext',price(spec,tick)+' · '+when);
  const [x,y]=positions[i];
  dot.style.left=x/2+'%';dot.style.top=y*2.5+'%';
 }
 // Keep the venue, timestamp, scale and samples together. Never splice a
 // delayed or aggregated quote into a trade-by-trade line from another venue.
 function update(now){
  const recent=primary.at(-1),backup=fallback.at(-1);
  const useBackup=backup&&(!recent||backup.time>recent.time||quoteState(recent,now)==='waiting');
  rows=useBackup?fallback:primary;
  const tick=rows.at(-1);
  const state=useBackup?(connection==='offline'?'offline':'snapshot'):stateOf(tick,connection,now);
  const stale=!useBackup&&quoteState(tick,now)==='waiting';
  const source=tick?.source||(spec.pollOnly?'CoinGecko':'Yahoo Finance');
  setReading(provider,source+' · May be delayed');
  if(box.dataset.state!==state)box.dataset.state=state;
  setReading(status,words[state]+(!stale&&state!=='streaming'&&state!=='snapshot'?' · Last quote':''));
  if(stale){if(last)reset();return}
  if(tick===last)return;
  last=tick;
  const rates=rows.map(r=>r.price),min=Math.min(...rates),max=Math.max(...rates);
  const span=tick.time-rows[0].time;
  positions=rows.map(r=>[span?4+192*(r.time-rows[0].time)/span:196,max===min?20:36-32*(r.price-min)/(max-min)]);
  const line=positions.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join('');
  path.setAttribute('d',line);
  fill.setAttribute('d',line+'V40H4Z');
  trail.hidden=rows.length<2;
  range.max=String(rows.length-1);display();
 }
 function follow(){selected=null;display()}
 range.oninput=()=>{selected=rows[+range.value]?.time;display()};
 // Pixel positions follow actual timestamps, including irregular gaps.
 function inspect(e){
  if(!rows.length)return;
  const rect=range.getBoundingClientRect(),x=200*(e.clientX-rect.left)/rect.width;
  let i=0;
  while(i<positions.length-1&&x>(positions[i][0]+positions[i+1][0])/2)i++;
  if(selected===rows[i].time)return;
  selected=rows[i].time;display();
 }
 range.onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();range.focus({preventScroll:true});
  range.setPointerCapture(e.pointerId);inspect(e);
 };
 range.onpointermove=e=>{if(e.pointerType==='mouse'||range.hasPointerCapture(e.pointerId))inspect(e)};
 range.onpointerleave=e=>{if(e.pointerType==='mouse')follow()};
 range.onblur=follow;
 range.onkeydown=e=>{if(e.key==='Escape')follow()};
 function reset(){
  rows=[];last=selected=null;positions=[];trail.hidden=true;
  trail.removeAttribute('data-reading');
  path.removeAttribute('d');fill.removeAttribute('d');range.removeAttribute('aria-valuetext');
  value.textContent='';stamp.textContent='';stamp.removeAttribute('datetime');
 }
 function open(){
  reset();
  if(!spec)return;
  name.textContent=spec.label;
  box.dataset.state=paused?'paused':'waiting';
  setReading(status,words[box.dataset.state]);
  setReading(provider,(spec.pollOnly?'CoinGecko':'Yahoo Finance')+' · May be delayed');
  if(paused)return;
  const current=++revision;
  primary=[];fallback=[];connection='waiting';
  let loading=false;
  async function refresh(){
   if(loading||document.hidden||!navigator.onLine||current!==revision||spec.market==='fx')return;
   loading=true;
   try{
    const samples=await latestSales(spec);
    if(current!==revision||!samples.length)return;
    const next=samples.at(-1),previous=fallback.at(-1);
    if(previous&&(next.time<previous.time||next.time===previous.time&&next.price===previous.price&&next.source===previous.source))return;
    fallback=samples.length===1&&previous?.source===next.source&&next.time>previous.time&&next.time-previous.time<maxAge?
     [...fallback.slice(-119),next]:samples;
    update(Date.now());
   }catch{/* The stream and published bars remain independent. */}
   finally{loading=false}
  }
  const close=listen([spec],(buffers,network,now)=>{
   if(current!==revision)return;
   connection=network;primary=buffers.get(spec.symbol)||[];
   update(now);
  });
  const poll=setInterval(refresh,60000);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  refresh();
  stop=()=>{
   revision++;close();clearInterval(poll);
   document.removeEventListener('visibilitychange',refresh);
   window.removeEventListener('online',refresh);
  };
 }
 button.onclick=()=>{
  paused=!paused;button.textContent=paused?'Resume':'Pause';
  if(paused){stop?.();box.dataset.state='paused';setReading(status,'Paused')}
  else open();
 };
 // Sheets keep inactive panels mounted. Release their socket and timers.
 let hidden=false;
 function visibility(){
  const off=!!host.closest('[hidden],.view-off,[inert]');
  if(hidden===off)return;
  hidden=off;
  if(hidden)stop?.();else open();
 }
 const view=new MutationObserver(visibility);
 for(let p=host;p&&p.tagName!=='BODY';p=p.parentElement)view.observe(p,{attributes:true,attributeFilter:['class','hidden','inert']});
 signal.addEventListener('abort',()=>{stop?.();view.disconnect()},{once:true});
 return next=>{
  if(next?.symbol===spec?.symbol||signal.aborted)return;
  stop?.();spec=next;box.hidden=!next;hidden=!!host.closest('[hidden],.view-off,[inert]');if(!hidden)open();
 };
}
