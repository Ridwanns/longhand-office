import coast from './office-baltic.js';
import {esc,num,diff,utc,stat,gateChange,spark,matches} from './observation-model.js';
import {MAP_COUNTRIES} from './macro-map-data.js';

const inks={Cargo:'#7fded5',Passenger:'#cbc1ff',Tanker:'#ffcb76',Tug:'#f998ab',Passage:'#f6db9e'};
const cities=[['London',-.1,51.51],['New York',-74,40.7],['Tokyo',139.7,35.6],['Cape Town',18.42,-33.9],['Sydney',151,-34],['Singapore',103.8,1.3],['Jakarta',106.85,-6.2],['Dakar',-17,14.7],['Mumbai',72.8,19],['Shanghai',121.5,31.2],['Helsinki',24.94,60.17],['Tallinn',24.75,59.4],['Stockholm',18.06,59.33],['Turku',22.27,60.45],['Riga',24.1,56.9],['Gdańsk',18.6,54.4],['Oulu',25.46,65],['Hanko',22.98,59.83],['Rauma',21.5,61.13],['Oslo',10.75,59.91],['Copenhagen',12.6,55.7],['Athens',23.7,37.97],['Cairo',31.2,30],['Rio de Janeiro',-43,-23],['San Francisco',-122,37.8],['Chicago',-87,41.8],['Dubai',55,25.2],['Melbourne',145,-37.8]];
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const coord=(x,y)=>num(Math.abs(y),2)+'°'+(y<0?'S':'N')+'  '+num(Math.abs(x),2)+'°'+(x<0?'W':'E');
const wrap=x=>((x+180)%360+360)%360-180;
const sum=(arr,field)=>arr.reduce((s,a)=>s+a[field],0);
const count=x=>x.series.at(-1)[1];
const images={};
function texture(layer){
 if(!images[layer]){
  const image=new Image();image.src=new URL('office-'+layer+'.webp',import.meta.url);images[layer]=image;
 }
 return images[layer];
}
export function geography(root,key,data,signal){
 const fleet=key==='ships',gates=key==='traffic',heat=key==='orbit',flight=key==='jets';
 const choices=fleet?['Cargo','Passenger','Tanker','Tug']:heat?['Night only']:flight?[...new Set(data.rows.map(x=>x.type))].sort():[];
 let layer=heat?'night':'earth',filter='',query='',moving=false,rows=[],selected=null,drag,points=[],zoom,lon,lat;
 const initial=fleet?[23.4,60.25,14]:gates?[57,18,1.33]:[5,20,1];
 function reset(){[lon,lat,zoom]=initial;}
 reset();
 root.innerHTML=`<div class="geo">
 <aside>
 <div class="geo-head">
 <p class="obs-label"></p>
 <input type="search" aria-label="Filter observations" placeholder="${fleet?'Vessel, MMSI or destination':gates?'Find a strait or canal':heat?'Latitude or longitude':'Find a jet type'}">
 <div class="obs-pills">${choices.map(c=>`<button data-kind="${esc(c)}" aria-pressed="false"><i></i>${esc(c)}</button>`).join('')}${fleet?'<button data-moving aria-pressed="false">Under way ≥ 1 kn</button>':''}</div>
 <div class="obs-caption"></div></div><div class="geo-results"></div></aside>
 <div class="geo-view">
 <canvas tabindex="0" aria-label="Geographic view. Pan with arrow keys, zoom with plus or minus. Use the list to select an observation."></canvas>
 <div class="geo-layer">${[['earth','Relief'],['night','Night'],['chart','Chart']].map(([k,v])=>`<button data-layer="${k}">${v}</button>`).join('')}</div>
 <div class="geo-tools"><button data-move="1" aria-label="Zoom in">+</button><button data-move="-1" aria-label="Zoom out">−</button><button data-move="0" aria-label="Reset map">⌖</button></div>
 <output class="geo-tip" hidden></output><div class="geo-detail" aria-live="polite"></div><div class="geo-coord"></div>
 </div></div>`;
 const $=s=>root.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),list=$('.geo-results'),detail=$('.geo-detail'),tip=$('.geo-tip');
 const geo=coord;
 let raf=0,width,height,px,py;
 function request(){
  if(!raf&&!signal.aborted)raf=requestAnimationFrame(()=>{raf=0;if(root.isConnected)draw();});
 }
 const shoreline=new Path2D(coast);
 const polygons=MAP_COUNTRIES.map(c=>new Path2D(c.d));
 for(const mode of ['earth','night'])texture(mode).addEventListener('load',request,{signal});
 function draw(){
  const scale=Math.min(2,devicePixelRatio||1);
  width=canvas.clientWidth;height=canvas.clientHeight;if(!width||!height)return;
  if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
   canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  px=Math.max(width/360,height/180)*zoom;
  py=px/Math.max(.41,Math.cos(lat*Math.PI/180));
  const X=v=>width/2+wrap(v-lon)*px,Y=v=>height/2+(lat-v)*py;
  ctx.fillStyle='#071320';ctx.fillRect(0,0,width,height);
  for(const offset of [-360,0,360]){
   const x=width/2+(offset-180-lon)*px;
   if(x>width||x+360*px<0)continue;
   const img=layer!=='chart'&&texture(layer);
   if(img?.naturalWidth){
    ctx.save();ctx.globalAlpha=layer==='earth'?.8:1;
    ctx.drawImage(img,x,Y(90),360*px,180*py);ctx.restore();
    if(layer==='earth'){
     ctx.fillStyle='rgba(3,19,32,.43)';ctx.fillRect(x,Y(90),360*px,180*py);
    }
   }
   ctx.save();ctx.translate(x,Y(90));ctx.scale(.36*px,.36*py);
   ctx.lineWidth=.65/(.36*py);ctx.strokeStyle=layer==='earth'?'#f6fdff45':'#a3c8eb4c';ctx.fillStyle='#183347';
   for(const path of polygons){if(!img?.naturalWidth)ctx.fill(path,'evenodd');if(zoom<6||(layer==='chart'&&!fleet))ctx.stroke(path);}
   ctx.restore();
   if(zoom>=6&&lon>3&&lon<37&&lat>=50&&lat<72){
    ctx.save();ctx.translate(x+180*px,Y(0));ctx.scale(px/1000,-py/1000);
    ctx.strokeStyle=layer==='night'?'#b2cfe871':'#bfd8e17a';ctx.lineWidth=500/px;ctx.stroke(shoreline);ctx.restore();
   }
  }
  ctx.lineWidth=.5;ctx.strokeStyle='#b5deff26';ctx.beginPath();
  const step=zoom<3?30:zoom<10?10:zoom<30?2:1;
  for(let x=-180;x<180;x+=step){ctx.moveTo(X(x),0);ctx.lineTo(X(x),height);}
  for(let y=-90;y<=90;y+=step){ctx.moveTo(0,Y(y));ctx.lineTo(width,Y(y));}
  ctx.stroke();
  points=[];
  const labels=[];
  function label(name,x,y,color,priority=false){
   const w=ctx.measureText(name).width+14;
   if(x+w>width)x-=w+18;
   if(x<4||y<12||y>height-26)return;
   if(!priority&&labels.some(([l,t,r])=>x<r&&x+w>l&&Math.abs(y-t)<18))return;
   ctx.strokeStyle='#07121def';ctx.fillStyle=color;ctx.lineWidth=3.2;ctx.lineJoin='round';
   ctx.strokeText(name,x,y);ctx.fillText(name,x,y);labels.push([x,y,x+w]);
  }
  ctx.font='600 12px "Instrument Sans",sans-serif';
  if(selected&&fleet&&selected.track.length>1){
   ctx.beginPath();ctx.strokeStyle='#fff3c6';ctx.lineWidth=2.5;
   for(const [,x,y] of selected.track)ctx.lineTo(X(x),Y(y));
   ctx.stroke();
  }
  for(const p of rows){
   const x=X(p.lon),y=Y(p.lat);
   if(x<0||x>width||y<0||y>height)continue;
   points.push({p,x,y});
   const color=heat?'#ffb552':inks[p.type]||'#9ce7ec',r=heat?clamp(.35+Math.log10(1+p.power)*.67,.7,4):gates?4.5:4;
   ctx.save();ctx.translate(x,y);ctx.fillStyle=color;ctx.strokeStyle='#05121c';ctx.lineWidth=1;
   if(heat||gates){
    const glow=ctx.createRadialGradient(0,0,0,0,0,r*3.5);
    glow.addColorStop(0,heat?'#ff9b3899':'#69defb88');glow.addColorStop(1,'#ffb35000');
    ctx.fillStyle=glow;ctx.fillRect(-r*4,-r*4,r*8,r*8);ctx.fillStyle=color;
   }
   ctx.beginPath();
   if(gates){ctx.rotate(.7854);ctx.rect(-r,-r,r*2,r*2);}
   else if(heat||!Number.isFinite(p.course)||p.speed<1)ctx.arc(0,0,heat?r:r*.8,0,2*Math.PI);
   else{
    ctx.rotate(p.course*Math.PI/180);
    const shape=flight?[[0,-8],[2,-2],[7,2],[2,2],[2,5],[4,7],[-4,7],[-2,5],[-2,2],[-7,2],[-2,-2]]:[[0,-7],[4,5],[0,3],[-4,5]];
    shape.forEach(([a,b])=>ctx.lineTo(a,b));ctx.closePath();
   }
   ctx.fill();if(!heat)ctx.stroke();ctx.restore();
  }
  if(selected){
   const x=X(selected.lon),y=Y(selected.lat);
   ctx.strokeStyle='#ffe3ab';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();
   label(selected.name,x+16,y-7,'#ffe0a6',true);
  }
  for(const {p,x,y} of points)if(p!==selected&&(gates||(!heat&&(zoom>=30||points.length<12))))label(p.name,x+9,y-6,'#fff');
  ctx.font='500 11px "Instrument Sans",sans-serif';
  for(const [name,a,b] of cities)label(name,X(a),Y(b),'#d0dae5');
  $('.geo-coord').textContent=geo(lon,lat)+'   ·   '+num(zoom)+'×   ·   '+(layer==='night'?'NASA Black Marble 2016':'Natural Earth');
 }
 function scaleMap(factor,x=width/2,y=height/2){
  const next=clamp(zoom*factor,1,96),k=1-zoom/next;
  lon=wrap(lon+(x-width/2)*k/px);lat=clamp(lat-(y-height/2)*k/py,-80,80);zoom=next;request();
 }
 canvas.onwheel=e=>{if(!e.ctrlKey){e.preventDefault();scaleMap(e.deltaY<0?1.22:1/1.22,e.offsetX,e.offsetY);}};
 canvas.onkeydown=e=>{
  if(!['+','=','-','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
  e.preventDefault();
  if(e.key==='Home')reset();
  else if(e.key.startsWith('Arrow')){
   lon=wrap(lon+({ArrowLeft:-60,ArrowRight:60}[e.key]||0)/px);
   lat=clamp(lat+({ArrowUp:60,ArrowDown:-60}[e.key]||0)/py,-80,80);
  }else scaleMap(e.key==='-'?.8:1.25);
  request();
 };
 function near(e){
  let hit=null,d=15;
  for(const a of points){
   const r=Math.hypot(a.x-e.offsetX,a.y-e.offsetY);
   if(r<d){hit=a.p;d=r;}
  }
  return hit;
 }
 canvas.onpointerdown=e=>{
  if(!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,lon,lat,px,py};tip.hidden=true;
 };
 canvas.onpointermove=e=>{
  if(!e.isPrimary)return;
  if(drag){
   lon=wrap(drag.lon-(e.clientX-drag.x)/drag.px);lat=clamp(drag.lat+(e.clientY-drag.y)/drag.py,-80,80);
   request();return;
  }
  const hit=near(e);tip.hidden=!hit;canvas.style.cursor=hit?'pointer':'grab';
  if(hit){
   tip.textContent=hit.name+' · '+summary(hit);
   tip.style.left=clamp(e.offsetX+12,6,width-tip.offsetWidth-6)+'px';tip.style.top=Math.max(4,e.offsetY-44)+'px';
  }
 };
 canvas.onpointerleave=()=>tip.hidden=true;
 canvas.onpointercancel=()=>drag=null;
 canvas.onpointerup=e=>{
  if(!drag||!e.isPrimary)return;
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){const p=near(e);if(p)select(p,true,true);}
  drag=null;
 };
 function summary(p){return heat?num(p.power)+' MW':gates?num(count(p))+' transits':num(p.speed)+' kn';}
 function select(p,recenter=false,scroll=false){
  selected=p;
  if(recenter&&p){lon=p.lon;lat=clamp(p.lat-20/zoom,-80,80);}
  list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
  const row=list.querySelector('[data-entry="'+rows.indexOf(p)+'"]');
  if(row){
   row.setAttribute('aria-pressed','true');
   if(scroll)list.scrollTop=row.offsetTop-list.offsetTop-list.clientHeight*.35;
  }
  detail.hidden=!p;
  if(!p){request();return;}
  let note,facts;
  if(gates){
   const [day,n,tank,cargo]=p.series.at(-1);
   note=day+' · IMF PortWatch · '+p.series.length+' days';
   facts=stat('Transits',num(n))+stat('7 days',diff(gateChange(p.series)))+stat('Tankers',num(tank))+stat('Cargo',num(cargo))+spark(p.series.map(x=>x[1]),'accent',true);
  }else if(heat){
   note='1° cell · Latest detection '+utc(p.t);
   facts=stat('Detections',num(p.readings))+stat('Radiative power',summary(p))+stat('Night detections',num(p.night));
  }else{
   note=utc(p.t)+' · '+geo(p.lon,p.lat);
   facts=stat('Speed',summary(p))+stat('Course',num(p.course)+'°')+(fleet?
    stat('MMSI',p.id)+stat('Destination',esc(p.destination)||'—')+stat('Track fixes',num(p.track.length)):
    stat('Barometric altitude',num(p.alt)+' ft')+stat('Type',esc(p.type)));
  }
  detail.innerHTML=`<div><strong>${esc(p.name)}</strong><small>${esc(note)}</small></div><div class="obs-stats">${facts}</div>`;
  request();
 }
 function paint(preserve=false){
  const input=heat?data.rows.map(p=>({...p,name:geo(p.lon,p.lat),power:filter?p.nfrp:p.frp,readings:filter?p.night:p.n})).filter(p=>p.readings).sort((a,b)=>b.power-a.power):data.rows;
  rows=matches(input,query,heat?'':filter).filter(p=>!moving||p.speed>=1);
  $('.geo-head .obs-label').textContent=fleet?num(rows.length)+' vessels · Baltic AIS':gates?rows.length+' maritime passages':heat?num(sum(rows,'readings'))+' detections · NOAA-20':rows.length+' aircraft · selected models';
  $('.obs-caption').textContent=gates?'Daily transits  /  7-day change':heat?'Grid cell  /  radiative power':flight?'Jet type  /  speed':'Vessel  /  speed';
  list.innerHTML=rows.map((p,i)=>`<button data-entry="${i}" aria-pressed="false"><span>${esc(p.name)}<small>${fleet?esc(p.type)+' · '+p.id:flight?geo(p.lon,p.lat):gates?p.series.at(-1)[0]:num(p.readings)+' detections'}</small></span>
  <span>${gates?num(count(p))+'<small>'+diff(gateChange(p.series))+'</small>':summary(p)}</span>${gates?spark(p.series.map(a=>a[1])):''}</button>`).join('')||'<p>No matching observations.</p>';
  const p=(preserve&&rows.find(x=>x.id===selected?.id))||rows[0];
  select(p,!preserve&&!!query);
 }
 $('input').oninput=e=>{query=e.target.value;paint();};
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const {entry,kind,layer:mode,move}=b.dataset;
  if(entry!=null)select(rows[entry],true);
  if(kind||b.hasAttribute('data-moving')){
   if(kind)filter=filter===kind?'':kind;else moving=!moving;
   root.querySelectorAll('[data-kind]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.kind===filter)));
   if(fleet)$('[data-moving]').setAttribute('aria-pressed',String(moving));
   paint();
  }
  if(mode){layer=mode;updateMode();}
  if(move){if(+move)scaleMap(+move>0?1.55:1/1.55);else{reset();request();}}
 };
 function updateMode(){
  root.querySelectorAll('[data-layer]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layer===layer)));request();
 }
 const observer=new ResizeObserver(request);observer.observe(canvas);
 signal.addEventListener('abort',()=>{observer.disconnect();cancelAnimationFrame(raf);root.onclick=null;},{once:true});
 paint();updateMode();
 return next=>{data=next;const y=list.scrollTop;paint(true);list.scrollTop=y;};
}
