// Yahoo PricingData v2. Only quote identity, exchange, price and trade time enter the UI.
// This transient view never writes to the close series, portfolio or research model.
const venues=new Set(['NMS','NGM','NCM','NYQ','ASE','PCX','BTS','BATS','NYS','NAS']);
function packetFields(message){
 if(typeof message!=='string'||message.length>8192)return null;
 try{
  const packet=JSON.parse(message);
  if(packet.type!=='pricing'||typeof packet.message!=='string')return null;
  const bytes=Uint8Array.from(atob(packet.message),c=>c.charCodeAt(0)),data=new DataView(bytes.buffer);
  let pos=0;
  function vint(){
   let n=0;
   for(let shift=0;shift<70;shift+=7){
    const b=data.getUint8(pos++);n+=(b&127)*2**shift;
    if(!(b&128))return n;
   }
   throw Error('Invalid integer');
  }
  const fields=new Map(),types=[null,2,5,0,2,2,0,0];
  while(pos<bytes.length){
   const key=vint(),id=Math.floor(key/8),wire=key%8;
   if(!Number.isSafeInteger(key)||!id||id<types.length&&(wire!==types[id]||fields.has(id)))return null;
   let value;
   if(wire===0)value=vint();
   else if(wire===5){value=data.getFloat32(pos,true);pos+=4}
   else if(wire===1)pos+=8;
   else if(wire===2){
    const size=vint();if(size>bytes.length-pos)return null;
    if(id<types.length)value=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(pos,pos+size));
    pos+=size;
   }else return null;
   if(pos>bytes.length)return null;
   if(id<types.length)fields.set(id,value);
  }
  return fields;
 }catch{return null}
}

// Validate identity against the actual subscription before accepting a price.
// CCY messages can omit the currency, so the requested pair supplies its unit.
export function readQuote(message,subscriptions,now=Date.now()){
 const fields=packetFields(message);
 if(!fields)return null;
 const symbol=fields.get(1),spec=subscriptions.get(symbol);
 if(!spec)return null;
 const {market,currency}=spec,price=fields.get(2),time=fields.get(3)/2,exchange=fields.get(5),type=fields.get(6);
 if(!Number.isFinite(price)||price<=0||!Number.isSafeInteger(time)||time<=0||time>now+30000)return null;
 if(fields.has(4)&&fields.get(4)!==currency)return null;
 if(market==='crypto'){
  if(type!==41||exchange!=='CCC'||currency!=='USD')return null;
 }else if(market==='fx'){
  if(type!==14||exchange!=='CCY')return null;
 }else if(market==='index'||market==='future'){
  if(type!==(market==='index'?9:18)||!spec.exchange||exchange!==spec.exchange)return null;
 }else if(market==='idx'||market==='us'){
  if(![8,20].includes(type)||(market==='idx'?exchange!=='JKT':!venues.has(exchange)))return null;
 }else return null;
 return {symbol,price,time,currency,exchange,session:fields.get(7)};
}

export function readTrade(message,market,ticker,now=Date.now()){
 if(!['us','idx'].includes(market))return null;
 const idx=market==='idx',symbol=ticker+(idx?'.JK':''),currency=idx?'IDR':'USD';
 return readQuote(message,new Map([[symbol,{market,currency}]]),now);
}

const active=new Map();
let enabled=true;
function redraw(el,rows,fmt,clock){
 const canvas=el.querySelector('canvas'),last=rows.at(-1);
 if(!last)return;
 el.querySelector('strong').textContent=fmt.format(last.price)+' '+last.currency;
 const stamp=el.querySelector('time');
 stamp.dateTime=new Date(last.time).toISOString();
 stamp.textContent=clock.format(last.time)+' WIB';
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.min(devicePixelRatio||1,2),ctx=canvas.getContext('2d');
 if(!ctx)return;
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const min=Math.min(...rows.map(q=>q.price)),max=Math.max(...rows.map(q=>q.price)),span=last.time-rows[0].time;
 ctx.fillStyle=getComputedStyle(canvas).color;
 ctx.font='11px system-ui';ctx.textBaseline='middle';
 const gutter=Math.ceil(ctx.measureText(fmt.format(max)).width)+10;
 ctx.fillText(fmt.format(max),0,max>min?7:h/2);
 if(max>min)ctx.fillText(fmt.format(min),0,h-7);
 for(const q of rows){
  const x=span?gutter+(w-gutter-5)*(q.time-rows[0].time)/span:w-5;
  const y=max>min?6+(h-12)*(max-q.price)/(max-min):h/2;
  ctx.globalAlpha=.13;ctx.fillRect(x,y,1,h-y);ctx.globalAlpha=1;
  ctx.beginPath();ctx.arc(x,y,q===last?3.5:1.9,0,Math.PI*2);ctx.fill();
 }
 el.querySelector('[data-tape-start]').textContent=clock.format(rows[0].time)+' WIB';
 canvas.setAttribute('aria-label',last.symbol+' · '+rows.length+' observations · '+fmt.format(min)+' to '+fmt.format(max)+' '+last.currency);
}

export function mountTape(host,market,ticker,before=null){
 if(!['us','idx'].includes(market)||!(/^[A-Z][A-Z0-9-]{0,11}$/).test(ticker))return;
 const symbol=ticker+(market==='idx'?'.JK':'');
 const old=host.querySelector('.trade-tape');
 if(old?.dataset.instrument===symbol)return;
 old?.remove();
 const el=document.createElement('section');
 el.className='trade-tape';el.dataset.instrument=symbol;
 el.innerHTML='<div class="tape-head"><b></b><strong></strong><time></time><button type="button"></button></div><figure hidden><canvas role="img"></canvas><figcaption><span data-tape-start></span><span>Recent quotes in this view</span></figcaption></figure><div class="tape-caption"><span role="status"></span><span></span></div>';
 host.insertBefore(el,before);
 el.querySelector('b').textContent=symbol+' · Intraday';
 const source=el.querySelector('.tape-caption span:last-child');
 const attribution='Yahoo Finance · '+(market==='idx'?'IDX':'US')+' data may be delayed';
 source.textContent=attribution;
 const button=el.querySelector('button'),status=el.querySelector('[role=status]');
 const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:4});
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 const rows=[];
 let socket=null,retry=0,check=0,frame=0,attempt=0,received=0,opening=0,sized=false;
 function historical(){
  delete el.dataset.receiving;
  el.querySelector('b').textContent=symbol+(rows.length?' · Last stream quote':' · Intraday');
 }
 function say(message){if(status.textContent!==message)status.textContent=message}
 const visible=()=>enabled&&sized&&el.isConnected&&!document.hidden&&!el.closest('[hidden],.view-off,[inert]');
 function paint(){
  if(frame||!rows.length||!sized||document.hidden)return;
  frame=requestAnimationFrame(()=>{frame=0;if(el.isConnected)redraw(el,rows,fmt,clock)});
 }
 function stop(){
  historical();clearTimeout(opening);
  const ws=socket;socket=null;ws?.close();clearTimeout(retry);retry=0;clearInterval(check);
  cancelAnimationFrame(frame);frame=0;
 }
 function sync(){
  if(!el.isConnected){stop();size.disconnect();theme.disconnect();active.delete(el);return}
  const label=enabled?'Pause stream':'Start stream';
  if(button.textContent!==label)button.textContent=label;
  if(!visible()){stop();say('Paused');return}
  if(!navigator.onLine){stop();say('Offline · waiting for network');return}
  if(socket)return;
  clearTimeout(retry);
  say('Connecting…');
  let ws;
  function lost(){
   stop();say('Stream unavailable · retrying');
   retry=setTimeout(sync,Math.min(60000,2000*2**Math.min(5,attempt++)));
  }
  try{ws=new WebSocket('wss://streamer.finance.yahoo.com/?version=2')}catch{lost();return}
  socket=ws;
  opening=setTimeout(()=>{if(socket===ws)lost()},15000);
  const subscription=JSON.stringify({subscribe:[symbol]});
  function subscribe(){
   if(socket!==ws)return false;
   if(!visible()||!navigator.onLine){sync();return false}
   try{ws.send(subscription);return true}catch{lost();return false}
  }
  ws.onopen=()=>{
   if(ws!==socket)return;
   clearTimeout(opening);
   if(!subscribe())return;
   say('Waiting for a trade · market may be closed');
   received=0;
   const connected=Date.now();
   check=setInterval(()=>{
    // Renew the Yahoo subscription even during quiet sessions. Only a
    // validated, distinct trade advances the observation clock.
    if(!subscribe())return;
    const idle=Date.now()-(received||connected);
    if(received&&idle>=120000){lost();return}
    if(idle>=60000){
     if(el.dataset.receiving)historical();
     say('No recent trades · market may be closed');
    }
   },15000);
  };
  ws.onclose=()=>{if(socket===ws)lost()};
  ws.onerror=()=>{if(socket===ws)lost()};
  ws.onmessage=e=>{
   if(socket!==ws)return;
   const now=Date.now(),q=readTrade(e.data,market,ticker,now),prev=rows.at(-1);
   if(!q||now-q.time>1800000||prev&&(q.time<prev.time||q.time===prev.time&&q.price===prev.price))return;
   if(prev&&q.time-prev.time>1800000)rows.length=0;
   rows.push(q);if(rows.length>480)rows.shift();
   attempt=0;received=now;
   if(!el.dataset.receiving){
    el.dataset.receiving='true';
    el.querySelector('b').textContent=symbol+' · Intraday';
   }
   // Compare source and device clocks once per observation. Keep the measured
   // lag outside the live region so every second isn't announced on updates.
   const seconds=Math.floor((received-q.time)/1000),delayed=seconds>=60;
   const lag=delayed?' · '+Math.floor(seconds/60)+'m '+seconds%60+'s behind at receipt':'';
   const caption=(delayed?'Yahoo Finance':attribution)+' · '+q.exchange+lag;
   if(source.textContent!==caption)source.textContent=caption;
   const session=['Pre-market','Regular session','After hours'][q.session];
   say((delayed?'Delayed quotes':'Receiving quotes')+(session?' · '+session:''));
   el.querySelector('figure').hidden=false;paint();
  };
 }
 button.onclick=()=>{enabled=!enabled;for(const refresh of active.values())refresh()};
 const size=new ResizeObserver(([entry])=>{
  sized=entry.contentRect.width>0;
  if(!retry||!sized)sync();
  paint();
 });
 const theme=new MutationObserver(paint);
 theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 size.observe(el);
 active.set(el,sync);
}
if(typeof document!=='undefined'){
 const update=()=>{for(const sync of active.values())sync()};
 document.addEventListener('visibilitychange',update);
 window.addEventListener('offline',update);
 window.addEventListener('online',update);
 window.addEventListener('pagehide',()=>{const prior=enabled;enabled=false;update();enabled=prior});
 window.addEventListener('pageshow',update);
 new MutationObserver(()=>{for(const [el,sync] of active)if(!el.isConnected)sync()}).observe(document.body,{childList:true,subtree:true});
}
