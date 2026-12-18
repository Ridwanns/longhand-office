import {createDrawings} from './trading-drawings.js';

const overlays={ema:['short','long'],sma:['mid','sma50','sma200'],bands:['upper','mid','lower'],
 channel:['channelHigh','channelLow'],keltner:['kcHigh','basis','kcLow'],vwma:['vwma'],none:[]};
const panels={rv:'Realized vol 20 · annual %',rvol:'Relative volume 20 ×',zscore:'Z-score 20',dd63:'Drawdown 63 %',rsi:'RSI 14',macd:'MACD',atr:'ATR 14',adx:'ADX 14',stoch:'Stoch 14 / 3',obv:'OBV',mfi:'MFI 14',cci:'CCI 20',roc:'ROC 12 %'};
const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
// Canvas renderer. CSS size and pointer coordinates always stay in CSS pixels.
export function mountChart(canvas,readout,notify){
 const ctx=canvas.getContext('2d'),container=canvas.parentElement;
 const opt={style:'candles',overlay:'ema',lower:'rsi',count:126};
 let bars=[],values=[],events=[],end=0,hover=null,pending=0,drag=null;
 const pointers=new Map();
 let geometry=null;
 const drawings=createDrawings(state=>{notify('drawing',state);schedule()});
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:Math.abs(n)<1?4:2}):'—';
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
  const keys=overlays[opt.overlay];
  const scale=opt.log?Math.log:v=>v,inverse=opt.log?Math.exp:v=>v;
  const price=slice.flatMap((r,i)=>[r.high??r.close,r.low??r.close,...keys.map(k=>values[start+i][k])])
   .filter(v=>Number.isFinite(v)&&(!opt.log||v>0)).map(scale);
  const lo=Math.min(...price),hi=Math.max(...price),span=hi-lo||.01;
  const y=v=>bottom-((scale(v)-lo)/span+.09)/1.21*(bottom-top);
  const project=p=>[x(p.i-start),y(p.value)];
  geometry={top,bottom,right,project,priceAt:b=>inverse(lo+((bottom-b)/(bottom-top)*1.21-.09)*span)};
  function line(x1,y1,x2,y2,c,width=1){
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=width;ctx.strokeStyle=c;ctx.stroke();
  }
  function label(t,a,b,c=muted,align='left',max=right){
   ctx.fillStyle=c;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,a,b,max);
  }
  function path(series,project,c,width=1.45){
   let started=false;ctx.beginPath();
   series.forEach((v,i)=>{
    if(!Number.isFinite(v)||!Number.isFinite(project(v))){started=false;return}
    if(started)ctx.lineTo(x(i),project(v));else ctx.moveTo(x(i),project(v));started=true;
   });
   ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
  }
  ctx.font='500 12px '+style.fontFamily;
  const selected=clamp(hover?.i??end-1,start,end-1),r=bars[selected],v=values[selected],last=slice.at(-1);
  const grid=color('grid'),series=k=>values.slice(start,end).map(row=>row[k]);
  const lastY=y(last.close);
  const crossY=hover?clamp(hover.y??y(r.close),top,bottom):null;
  for(let j=0;j<=4;j++){
   const t=inverse(lo+span*j/4);
   line(left,y(t),right,y(t),grid);
   if(Math.abs(y(t)-lastY)>17&&(crossY===null||Math.abs(y(t)-crossY)>18))label(fmt(t),w-4,y(t),muted,'right',w-right-4);
  }
  const ticks=Math.max(2,Math.floor(right/124));
  for(let j=0;j<ticks;j++){
   const i=Math.round((slice.length-1)*j/(ticks-1));
   line(x(i),top,x(i),lowEnd,grid);
   const l=x(i)-(j===0?0:j===ticks-1?65:32),at=clamp(x(selected-start),44,right-42);
   if(!hover||at+46<l||at-46>l+65)label(day(slice[i].date),x(i),h-12,muted,j===0?'left':j===ticks-1?'right':'center');
  }
  const maxVol=Math.max(1,...slice.map(r=>r.volume??0));
  const candleWidth=clamp(dx*.68,1,14);
  slice.forEach((r,i)=>{
   const a=x(i),c=r.close>=(r.open??bars[start+i-1]?.close??r.close)?up:down;
   if(opt.volume!==false&&r.volume!==null){
    ctx.globalAlpha=.24;ctx.fillStyle=c;ctx.fillRect(a-candleWidth/2,bottom+12,candleWidth,-r.volume/maxVol*42);ctx.globalAlpha=1;
   }
   if(!['bars','candles'].includes(opt.style))return;
   if(r.open===null){line(a-candleWidth/2,y(r.close),a+candleWidth/2,y(r.close),muted,2);return}
   line(a,y(r.high),a,y(r.low),c,Math.min(dx,1));
   if(opt.style==='bars'){
    line(a-candleWidth/2,y(r.open),a,y(r.open),c,1.5);line(a,y(r.close),a+candleWidth/2,y(r.close),c,1.5);return;
   }
   ctx.fillStyle=c;ctx.fillRect(a-candleWidth/2,Math.min(y(r.close),y(r.open)),candleWidth,Math.max(1,Math.abs(y(r.close)-y(r.open))));
  });
  if(opt.style==='area'){
   const fill=ctx.createLinearGradient(0,top,0,bottom);
   fill.addColorStop(0,gold);fill.addColorStop(1,bg);
   ctx.beginPath();ctx.moveTo(x(0),bottom);
   slice.forEach((bar,i)=>ctx.lineTo(x(i),y(bar.close)));
   ctx.lineTo(x(slice.length-1),bottom);ctx.closePath();ctx.fillStyle=fill;ctx.globalAlpha=.27;ctx.fill();ctx.globalAlpha=1;
  }
  if(['line','area'].includes(opt.style))path(slice.map(r=>r.close),y,ink,1.8);
  keys.forEach((k,j)=>path(series(k),y,j===1?blue:j===2&&opt.overlay==='sma'?ink:gold,k==='mid'?1:1.5));
  if(opt.fills!==false)for(const mark of events)if(mark.index>=start&&mark.index<end){
   const i=mark.index-start,r=slice[i],buy=['Entry','Add'].includes(mark.side),sign=buy?1:-1;
   const center=y(buy?r.low??r.close:r.high??r.close)+sign*7;
   ctx.beginPath();ctx.moveTo(x(i),center);ctx.lineTo(x(i)-4,center+sign*7);ctx.lineTo(x(i)+4,center+sign*7);ctx.closePath();ctx.fillStyle=buy?up:down;ctx.fill();
  }
  ctx.setLineDash([3,5]);line(left,lastY,right,lastY,gold);ctx.setLineDash([]);
  if(crossY===null||Math.abs(crossY-lastY)>20||hover.y>bottom){
   ctx.fillStyle=gold;ctx.fillRect(right,lastY-10,w-right,20);label(fmt(last.close),w-4,lastY,bg,'right',w-right-7);
  }
  const tag=(b,t)=>{
   ctx.fillStyle=ink;ctx.fillRect(right,b-10,w-right,20);label(t,w-4,b,bg,'right',w-right-7);
  };
  if(opt.lower!=='none'){
   const k=opt.lower,macd=k==='macd',stoch=k==='stoch';
   const bounded=['rsi','mfi','adx','stoch'].includes(k);
   const lines=macd?[k,'signal','hist']:stoch?[k,'d']:[k];
   const range=bounded?[0,100]:lines.flatMap(series).filter(Number.isFinite);
   if(k!=='obv'||!range.length)range.push(0);
   if(k==='zscore')range.push(-2,2);
   if(k==='rvol')range.push(1);
   const min=Math.min(...range),max=Math.max(...range);
   const z=t=>lowEnd-(t-min)/(max-min||1)*(lowEnd-lowTop);
   const number=t=>k==='obv'&&Number.isFinite(t)?compact.format(t):fmt(t);
   const ticks=k==='rsi'?[30,70]:k==='adx'?[25,75]:bounded?[20,80]:[min,max];
   if(bounded&&k!=='adx'){
    ctx.fillStyle=blue;ctx.globalAlpha=.052;ctx.fillRect(left,z(ticks[1]),right-left,z(ticks[0])-z(ticks[1]));ctx.globalAlpha=1;
   }
   for(const tick of new Set(ticks)){
    line(left,z(tick),right,z(tick),grid);label(number(tick),w-4,z(tick),muted,'right',w-right-4);
   }
   if(min<0&&max>0)line(left,z(0),right,z(0),grid);
   for(const level of k==='zscore'?[-2,2]:k==='rvol'?[1]:[]){
    if(level===min||level===max)continue;
    ctx.setLineDash([3,5]);line(left,z(level),right,z(level),muted);ctx.setLineDash([]);
    if(Math.min(lowEnd-z(level),z(level)-lowTop)>15)label(fmt(level),w-4,z(level),muted,'right');
   }
   if(macd)series('hist').forEach((t,i)=>{if(t!==null){ctx.fillStyle=t>=0?up:down;ctx.fillRect(x(i)-candleWidth/2,z(0),candleWidth,z(t)-z(0))}});
   if(stoch||macd)path(series(lines[1]),z,blue);
   if(k==='rvol'){
    series(k).forEach((t,i)=>{
     if(t===null)return;
     ctx.fillStyle=t>=1?gold:muted;ctx.fillRect(x(i)-candleWidth/2,z(0),candleWidth,z(t)-z(0));
    });
   }else path(series(k),z,gold);
   label(panels[k]+'   '+lines.map(name=>number(v[name])).join('   '),left,bottom+23,ink);
   if(hover?.y>=lowTop&&hover.y<=lowEnd){
    ctx.setLineDash([4,4]);line(left,hover.y,right,hover.y,muted);ctx.setLineDash([]);
    tag(hover.y,number(min+(lowEnd-hover.y)/(lowEnd-lowTop)*(max-min)));
   }
  }
  const preview=hover&&(hover.y===undefined||hover.y<=bottom)?point():null;
  drawings.paint({ctx,bars,end,top,right,bottom,project,preview,line,label,fmt,gold,blue,ink,bg});
  if(hover){
   const a=x(selected-start),b=clamp(hover.y??y(r.close),top,bottom);
   ctx.setLineDash([4,4]);line(a,top,a,lowEnd,muted);
   if(hover.y===undefined||hover.y<=bottom){
    line(left,b,right,b,muted);tag(b,fmt(geometry.priceAt(b)));
   }
   ctx.setLineDash([]);
   const pos=clamp(a,44,right-42);
   ctx.fillStyle=ink;ctx.fillRect(pos-42,h-24,84,24);label(day(r.date),pos,h-12,bg,'center');
  }
  const parts=[day(r.date),'O '+fmt(r.open),'H '+fmt(r.high),'L '+fmt(r.low),'C '+fmt(r.close),'Vol '+fmt(r.volume)];
  if(opt.overlay==='ema')parts.push('EMA '+opt.fast+'  '+fmt(v.short),'EMA '+opt.slow+'  '+fmt(v.long));
  else if(keys.length)parts.push(opt.overlayTitle+'   '+keys.map(k=>fmt(v[k])).join(' / '));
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
 function point(){
  const {i,y}=hover,bar=bars[i];
  return drawings.point(i,y===undefined?bar.close:Math.max(Number.EPSILON,geometry.priceAt(clamp(y,geometry.top,geometry.bottom))),bar);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!bars.length||!geometry||e.button!==0||drag?.editing!=null)return;
  aim(e);
  const left=e.clientX-canvas.getBoundingClientRect().left;
  if(drawings.active){
   if(left<=geometry.right&&hover.y>=geometry.top&&hover.y<=geometry.bottom)drawings.pick(point());
   return;
  }
  if(!pointers.size&&drawings.grab(left,hover.y,geometry.project)){
   canvas.setPointerCapture(e.pointerId);drag={editing:e.pointerId};return;
  }
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e.clientX);
  drag={x:e.clientX,end,distance:distance()};aim(e);
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag){if(e.pointerType!=='touch')aim(e);return}
  if(drag.editing!=null){if(e.pointerId===drag.editing){aim(e);drawings.adjust(point())}return}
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
  if(drag?.editing!=null&&drag.editing!==e.pointerId)return;
  if(drag?.editing===e.pointerId){
   if(e.type==='pointerup'){aim(e);drawings.adjust(point(),true)}
   else{drawings.cancelEdit();schedule()}
  }
  pointers.delete(e.pointerId);drag=pointers.size?{x:[...pointers.values()][0],end}:null;
 });
 canvas.addEventListener('pointerleave',()=>{if(!drag){hover=null;schedule()}});
 canvas.addEventListener('wheel',e=>{
  if(!e.deltaY||e.ctrlKey||!bars.length)return;
  e.preventDefault();zoom(e.deltaY>0?1.17:.85,fraction(e));
 },{passive:false});
 canvas.addEventListener('keydown',e=>{
  if(!bars.length)return;
  if(e.key==='Enter'&&drawings.active){hover={i:hover?.i??end-1};drawings.pick(point())}
  else if(e.key==='Escape'&&drawings.active)drawings.tool('cursor');
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')drawings.tool(e.shiftKey?'redo':'undo');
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
   const changed=options.key!==opt.key||options.count!==undefined;
   if(changed){geometry=null;drag=null;pointers.clear();drawings.select(options.key)}
   bars=data;values=studies;events=marks;Object.assign(opt,options);if(changed)move(data.length);else schedule();
  },
  change(changes){Object.assign(opt,changes);if(changes.count)move(bars.length);else schedule()},
  fills(marks){events=marks;schedule()},
  snapshot(){
   if(!bars.length)return;
   hover=null;draw();
   const out=document.createElement('canvas'),style=getComputedStyle(canvas),d=canvas.width/canvas.clientWidth;
   out.width=canvas.width;out.height=canvas.height+Math.round(40*d);
   const c=out.getContext('2d');
   c.fillStyle=style.getPropertyValue('--trade-bg');c.fillRect(0,0,out.width,out.height);
   c.fillStyle=style.color;c.font=14*d+'px '+style.fontFamily;
   c.fillText('Longhand   '+opt.key+'   '+bars[end-1].date,6*d,26*d,out.width-12*d);
   c.drawImage(canvas,0,Math.round(40*d));
   const link=document.createElement('a');link.download=opt.key.replace(':','-')+'.png';link.href=out.toDataURL();link.click();
  },
  zoom,tool:drawings.tool,latest:()=>move(bars.length),
  destroy(){resize.disconnect();theme.disconnect();cancelAnimationFrame(pending)}
 };
}
