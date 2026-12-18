// Canvas renderer. CSS size and pointer coordinates always stay in CSS pixels.
export function mountChart(canvas,readout,notify){
 const ctx=canvas.getContext('2d'),container=canvas.parentElement;
 const opt={style:'candles',overlay:'ema',lower:'rsi',count:126};
 let bars=[],values=[],events=[],end=0,hover=null,pending=0,drag=null;
 const pointers=new Map();
 let anchors=[],geometry=null,armed=false;
 function tool(active){
  armed=active;anchors=[];notify('line',armed);schedule();
 }
 function anchor(i,value){
  if(!armed)return;
  anchors.push({i,value});
  if(anchors.length===2){armed=false;notify('line',false)}
  schedule();
 }
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—';
 const day=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{month:'short',day:'numeric',year:'2-digit',timeZone:'UTC'});
 const size=()=>Math.min(bars.length,opt.count);
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
 function schedule(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;draw()})}
 function draw(){
  if(!canvas.isConnected||!canvas.clientWidth||!bars.length)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(3,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const style=getComputedStyle(canvas),color=key=>style.getPropertyValue('--trade-'+key).trim();
  const ink=style.color,muted=color('muted'),up=color('up'),down=color('down'),gold=color('gold'),blue=color('blue'),bg=color('bg');
  const left=4,right=w-(w<460?56:76),top=18,bottom=h*(opt.lower==='none'?.88:.64),lowTop=bottom+28,lowEnd=h-30;
  const start=end-size(),slice=bars.slice(start,end),dx=(right-left)/slice.length;
  const x=i=>left+dx*(i+.5);
  const keys=opt.overlay==='ema'?['short','long']:opt.overlay==='bands'?['upper','mid','lower']:[];
  const price=slice.flatMap((r,i)=>[r.high??r.close,r.low??r.close,...keys.map(k=>values[start+i][k])]).filter(Number.isFinite);
  const lo=Math.min(...price),hi=Math.max(...price),span=hi-lo||hi*.01;
  const y=v=>bottom-((v-lo)/span+.06)/1.12*(bottom-top);
  geometry={top,bottom,priceAt:b=>lo+((bottom-b)/(bottom-top)*1.12-.06)*span};
  function line(x1,y1,x2,y2,c,width=1){
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=width;ctx.strokeStyle=c;ctx.stroke();
  }
  function label(t,a,b,c=muted,align='left',max=right){
   ctx.fillStyle=c;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,a,b,max);
  }
  function path(series,project,c,width=1.45){
   let started=false;ctx.beginPath();
   series.forEach((v,i)=>{
    if(!Number.isFinite(v)){started=false;return}
    if(started)ctx.lineTo(x(i),project(v));else ctx.moveTo(x(i),project(v));started=true;
   });
   ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
  }
  ctx.font='500 12px '+style.fontFamily;
  const selected=clamp(hover?.i??end-1,start,end-1),r=bars[selected],v=values[selected],last=slice.at(-1);
  const grid=color('grid'),series=k=>values.slice(start,end).map(row=>row[k]);
  const lastY=y(last.close);
  for(let j=0;j<=4;j++){
   const t=lo+span*j/4;
   line(left,y(t),right,y(t),grid);
   if(Math.abs(y(t)-lastY)>17)label(fmt(t),w-4,y(t),muted,'right',w-right-4);
  }
  const ticks=Math.max(2,Math.floor(right/124));
  for(let j=0;j<ticks;j++){
   const i=Math.round((slice.length-1)*j/(ticks-1));
   line(x(i),top,x(i),lowEnd,grid);
   label(day(slice[i].date),x(i),h-12,muted,j===0?'left':j===ticks-1?'right':'center');
  }
  const maxVol=Math.max(1,...slice.map(r=>r.volume??0));
  const candleWidth=clamp(dx*.68,1,14);
  slice.forEach((r,i)=>{
   const a=x(i),c=r.close>=(r.open??bars[start+i-1]?.close??r.close)?up:down;
   if(r.volume!==null){
    ctx.globalAlpha=.24;ctx.fillStyle=c;ctx.fillRect(a-candleWidth/2,bottom+12,candleWidth,-r.volume/maxVol*42);ctx.globalAlpha=1;
   }
   if(opt.style!=='candles')return;
   if(r.open===null){line(a-candleWidth/2,y(r.close),a+candleWidth/2,y(r.close),muted,2);return}
   line(a,y(r.high),a,y(r.low),c,Math.min(dx,1));
   ctx.fillStyle=c;ctx.fillRect(a-candleWidth/2,Math.min(y(r.close),y(r.open)),candleWidth,Math.max(1,Math.abs(y(r.close)-y(r.open))));
  });
  if(opt.style==='line')path(slice.map(r=>r.close),y,ink,1.8);
  keys.forEach((k,j)=>path(series(k),y,j===1?blue:gold,k==='mid'?1:1.5));
  for(const mark of events)if(mark.index>=start&&mark.index<end){
   const i=mark.index-start,r=slice[i],buy=mark.side==='Entry',sign=buy?1:-1;
   const center=y(buy?r.low??r.close:r.high??r.close)+sign*7;
   ctx.beginPath();ctx.moveTo(x(i),center);ctx.lineTo(x(i)-4,center+sign*7);ctx.lineTo(x(i)+4,center+sign*7);ctx.closePath();ctx.fillStyle=buy?up:down;ctx.fill();
  }
  ctx.setLineDash([3,5]);line(left,lastY,right,lastY,gold);ctx.setLineDash([]);
  ctx.fillStyle=gold;ctx.fillRect(right,lastY-10,w-right,20);label(fmt(last.close),w-4,lastY,bg,'right',w-right-7);
  if(opt.lower!=='none'){
   const isRsi=opt.lower==='rsi',isMacd=opt.lower==='macd';
   const range=isRsi?[0,100]:[0,...(isMacd?['macd','signal','hist']:['atr']).flatMap(series).filter(Number.isFinite)];
   const min=Math.min(...range),max=Math.max(...range);
   const z=t=>lowEnd-(t-min)/(max-min||1)*(lowEnd-lowTop);
   for(const tick of isRsi?[30,70]:[min,max]){
    line(left,z(tick),right,z(tick),grid);
    label(fmt(tick),w-4,z(tick),muted,'right',w-right-4);
   }
   if(isMacd){
    series('hist').forEach((t,i)=>{if(t!==null){ctx.fillStyle=t>=0?up:down;ctx.fillRect(x(i)-candleWidth/2,z(0),candleWidth,z(t)-z(0))}});
    path(series('signal'),z,blue);
   }
   path(series(opt.lower),z,gold);
   label((isRsi?'RSI 14':isMacd?'MACD':'ATR 14')+'   '+fmt(v[opt.lower]),left,bottom+23,ink);
  }
  if(anchors.length){
   const from=anchors[0];
   const to=anchors[1]??(hover?{i:selected,value:geometry.priceAt(hover.y??y(r.close))}:from);
   ctx.save();ctx.beginPath();ctx.rect(0,0,right,bottom+8);ctx.clip();
   line(x(from.i-start),y(from.value),x(to.i-start),y(to.value),ink,1.6);
   for(const a of anchors){ctx.fillStyle=gold;ctx.beginPath();ctx.arc(x(a.i-start),y(a.value),4,0,Math.PI*2);ctx.fill()}
   ctx.restore();
  }
  if(hover){
   const a=x(selected-start),b=clamp(hover.y??y(r.close),top,bottom);
   ctx.setLineDash([4,4]);line(a,top,a,lowEnd,muted);line(left,b,right,b,muted);ctx.setLineDash([]);
   ctx.fillStyle=ink;ctx.fillRect(right,b-10,w-right,20);label(fmt(geometry.priceAt(b)),w-4,b,bg,'right',w-right-7);
   const pos=clamp(a,44,right-42);
   ctx.fillStyle=ink;ctx.fillRect(pos-42,h-24,84,24);label(day(r.date),pos,h-12,bg,'center');
  }
  const parts=[day(r.date),'O '+fmt(r.open),'H '+fmt(r.high),'L '+fmt(r.low),'C '+fmt(r.close),'Vol '+fmt(r.volume)];
  if(opt.overlay==='ema')parts.push('EMA 20  '+fmt(v.short),'EMA 50  '+fmt(v.long));
  if(opt.overlay==='bands')parts.push('BB 20  '+fmt(v.lower)+' / '+fmt(v.mid)+' / '+fmt(v.upper));
  readout.replaceChildren(...parts.map(t=>{const span=document.createElement('span');span.textContent=t;return span}));
 }
 function move(next){end=clamp(Math.round(next),size(),bars.length);hover=null;schedule()}
 function zoom(factor,at=.5){
  notify('zoom');
  const n=size(),point=end-(1-at)*n;
  opt.count=clamp(Math.round(n*factor),Math.min(20,bars.length),bars.length);
  move(end===bars.length&&at===.5?end:point+(1-at)*size());
 }
 const fraction=e=>clamp((e.clientX-canvas.getBoundingClientRect().left-4)/(canvas.clientWidth-(canvas.clientWidth<460?60:80)),0,1);
 function aim(e){hover={i:Math.min(end-1,end-size()+Math.floor(fraction(e)*size())),y:e.clientY-canvas.getBoundingClientRect().top};schedule()}
 function distance(){return Math.abs([...pointers.values()][0]-[...pointers.values()][1])}
 canvas.addEventListener('pointerdown',e=>{
  if(armed&&geometry){
   const b=e.clientY-canvas.getBoundingClientRect().top;
   if(b>=geometry.top&&b<=geometry.bottom){aim(e);anchor(hover.i,geometry.priceAt(b))}
   return;
  }
  if(!bars.length)return;
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e.clientX);
  drag={x:e.clientX,end,distance:distance()};aim(e);
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag){if(e.pointerType!=='touch')aim(e);return}
  pointers.set(e.pointerId,e.clientX);
  if(pointers.size===2){
   const d=distance();
   if(d>15&&drag.distance>15)zoom(drag.distance/d);
   drag.distance=d;return;
  }
  if(Math.abs(e.clientX-drag.x)>4)move(drag.end-(e.clientX-drag.x)*size()/(canvas.clientWidth-60));
  else aim(e);
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
  pointers.delete(e.pointerId);drag=pointers.size?{x:[...pointers.values()][0],end}:null;
 });
 canvas.addEventListener('pointerleave',()=>{if(!drag){hover=null;schedule()}});
 canvas.addEventListener('wheel',e=>{
  if(!e.deltaY||e.ctrlKey||!bars.length)return;
  e.preventDefault();zoom(e.deltaY>0?1.17:.85,fraction(e));
 },{passive:false});
 canvas.addEventListener('keydown',e=>{
  if(!bars.length)return;
  if(e.key==='Enter'&&armed){const i=hover?.i??end-1;anchor(i,bars[i].close)}
  else if(e.key==='Escape'&&armed)tool(false);
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   const i=clamp((hover?.i??end-1)+(e.key==='ArrowLeft'?-1:1),0,bars.length-1);
   if(i<end-size())move(i+size());else if(i>=end)move(i+1);
   hover={i};schedule();
  }else if(e.key==='+'||e.key==='=')zoom(.75);
  else if(e.key==='-')zoom(1.35);
  else if(e.key==='Home')move(size());
  else if(e.key==='End'||e.key==='Escape')move(bars.length);
  else return;
  e.preventDefault();
 });
 const resize=new ResizeObserver(schedule);resize.observe(container);
 const theme=new MutationObserver(schedule);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 return {
  set(data,studies,marks,options){
   if(data!==bars)tool(false);
   bars=data;values=studies;events=marks;Object.assign(opt,options);move(data.length);
  },
  change(changes){Object.assign(opt,changes);if(changes.count)move(bars.length);else schedule()},
  zoom,tool,latest:()=>move(bars.length),
  destroy(){resize.disconnect();theme.disconnect();cancelAnimationFrame(pending)}
 };
}
