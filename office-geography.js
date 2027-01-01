import coast from './office-baltic.js';
import {esc,num,diff,utc,stat,gateChange,spark,matches,ext} from './observation-model.js';
import {coverage,waterFeed,dailyTrack} from './marine-data.js';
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
const harbors=[
 ['Global',0,10,1],['Indonesia',118,-2.5,6.8],['Batam',104.04,1.19,340],['Jakarta',106.88,-6,360],['Surabaya',112.73,-7.12,330],
 ['Makassar',119.35,-5.1,320],['Balikpapan',116.87,-1.32,330],['Belawan',98.72,3.81,320],['Bali',115.23,-8.75,300],
 ['Lombok',115.94,-8.65,185],['Ambon',128.13,-3.7,280],['Sorong',131.23,-.92,280],['Merak',105.92,-5.93,290],
 ['Malacca Strait',101.9,2.75,45],['East Asia',126,32,6],['Indian Ocean',70,-6,4],['Arabian Gulf',52.6,26.1,26],
 ['Suez',32.4,30.6,77],['Mediterranean',16.65,37.4,8],['North Sea',3.5,56,16],['Africa',20,0,2.7],
 ['North America',-94,35,2.9],['South America',-61,-20,2.9],['Panama',-79.7,9,165],['Australia',134,-26,5.9]
];
const credits=()=>[
 ext('https://openwaters.io/ais/#license','Open Waters AIS'),ext('https://www.aishub.net/','AISHub contributors'),
 'Volunteer database · '+ext('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0'),
 ext('https://www.digitraffic.fi/en/','Fintraffic / Digitraffic')+' · '+ext('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'),
 'Delivered by '+ext('https://www.barentswatch.no/','BarentsWatch')+' · AIS from '+ext('https://www.kystverket.no/en/','Norwegian Coastal Administration')+' · '+ext('https://data.norge.no/nlod/en/2.0','NLOD 2.0'),
 ext('https://openwaters.io/ais/faq/license/','Source terms')
].join(' · ');
export function geography(root,key,data,signal,controls){
 const fleet=key==='ships',gates=key==='traffic',heat=key==='orbit',flight=key==='jets';
 const world=!!data.global;
 const choices=fleet?['Cargo','Passenger','Tanker','Tug']:heat?['Night only']:flight?[...new Set(data.rows.map(x=>x.type))].sort():[];
 let layer=heat?'night':'earth',filter='',query='',moving=false,rows=[],selected=null,drag,points=[],zoom,lon,lat,lanes=world;
 let initial=world?harbors[0].slice(1):fleet?[23.4,60.25,14]:gates?[57,18,1.33]:[5,20,1];
 function reset(){[lon,lat,zoom]=initial;}
 reset();
 root.innerHTML=`${world?`<div class="sea-zones"><div class="obs-pills">${harbors.slice(0,6).map(([s],i)=>'<button data-zone="'+i+'" aria-pressed="'+(i===0)+'">'+s+'</button>').join('')}</div>
 <select aria-label="Shipping region"><option value="" disabled>Other regions</option>${harbors.map(([s],i)=>'<option value="'+i+'">'+s+'</option>').join('')}</select></div>`:''}<div class="geo">
 <aside>
 <div class="geo-head">
 <p class="obs-label"></p>
 <div class="sea-lookup"><input type="search" aria-label="Filter observations" placeholder="${world?'Vessel name or MMSI':fleet?'Vessel, MMSI or destination':gates?'Find a strait or canal':heat?'Latitude or longitude':'Find a jet type'}">
 ${world?'<button data-lookup title="Search Open Waters worldwide" disabled>Search AIS</button>':''}</div>
 <div class="obs-pills">${choices.map(c=>`<button data-kind="${esc(c)}" aria-pressed="false"><i></i>${esc(c)}</button>`).join('')}${fleet?'<button data-moving aria-pressed="false">Under way ≥ 1 kn</button>':''}</div>
 <div class="obs-caption"></div></div><div class="geo-results"></div></aside>
 <div class="geo-view">
 <canvas tabindex="0" aria-label="Geographic view. Pan with arrow keys, zoom with plus or minus. Use the list to select an observation."></canvas>
 <div class="geo-layer">${[['earth','Relief'],['night','Night'],['chart','Chart']].map(([k,v])=>`<button data-layer="${k}">${v}</button>`).join('')}${world?'<button data-lanes aria-pressed="true">Routes</button>':''}</div>
 ${world?'<div class="geo-density">Commercial AIS density · 2015–21</div>':''}
 <div class="geo-tools"><button data-move="1" aria-label="Zoom in">+</button><button data-move="-1" aria-label="Zoom out">−</button><button data-move="0" aria-label="Reset map">⌖</button></div>
 <output class="geo-tip" hidden></output><div class="geo-detail" aria-live="polite"></div><div class="geo-coord"></div>
 </div></div>${world?'<div class="sea-attribution">'+ext('https://datacatalog.worldbank.org/search/dataset/0037580/global-shipping-traffic-density','World Bank / IMF')+' · Commercial traffic density · Jan 2015 – Feb 2021 · Aggregated · CC BY 4.0 · '+credits()+'</div>':''}`;
 const $=s=>root.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),list=$('.geo-results'),detail=$('.geo-detail'),tip=$('.geo-tip');
 const geo=coord;
 let raf=0,width,height,px,py,coasts,loadingCoast=false,requestArea=()=>{},limit=120;
 const plate=document.createElement('canvas'),plateCtx=plate.getContext('2d');
 let plateKey='',plateLon=0,plateLat=0,platePy=0;
 let trail,trailJob,player,index=0,refreshArea=()=>{};
 function clearTrail(){
  clearInterval(player);player=null;trailJob?.abort();trailJob=trail=null;
 }
 function request(){
  if(!raf&&!signal.aborted)raf=requestAnimationFrame(()=>{raf=0;if(root.isConnected&&!document.hidden)draw();});
 }
 const shoreline=new Path2D(coast);
 const polygons=MAP_COUNTRIES.map(c=>new Path2D(c.d));
 const bounds=MAP_COUNTRIES.map(({d})=>{
  const nums=d.match(/-?\d+(?:\.\d+)?/g)||[],box=[Infinity,Infinity,-Infinity,-Infinity];
  for(let i=0;i<nums.length;i+=2){
   const x=+nums[i],y=+nums[i+1];
   if(x<box[0])box[0]=x;if(y<box[1])box[1]=y;if(x>box[2])box[2]=x;if(y>box[3])box[3]=y;
  }
  return box;
 });
 const rasters={};
 function raster(layer){
  const img=texture(layer);
  if(!img.naturalWidth)return img;
  const want=Math.min(img.naturalWidth,Math.max(2048,Math.ceil(360*px)));
  if(want>=img.naturalWidth)return img;
  const hit=rasters[layer];
  if(hit&&hit.width===want)return hit;
  const canvas=document.createElement('canvas');
  canvas.width=want;canvas.height=Math.round(want*img.naturalHeight/img.naturalWidth);
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return rasters[layer]=canvas;
 }
 function blit(img,dx,dy,dw,dh){
  if(!img?.width&&!img?.naturalWidth)return;
  const x0=Math.max(0,dx),y0=Math.max(0,dy),x1=Math.min(width,dx+dw),y1=Math.min(height,dy+dh);
  if(x1<=x0||y1<=y0)return;
  const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;
  ctx.drawImage(img,(x0-dx)/dw*sw,(y0-dy)/dh*sh,(x1-x0)/dw*sw,(y1-y0)/dh*sh,x0,y0,x1-x0,y1-y0);
 }
 function fillVisible(dx,dy,dw,dh){
  const x0=Math.max(0,dx),y0=Math.max(0,dy),x1=Math.min(width,dx+dw),y1=Math.min(height,dy+dh);
  if(x1>x0&&y1>y0)ctx.fillRect(x0,y0,x1-x0,y1-y0);
 }
 for(const mode of world?['earth','night','lanes']:['earth','night'])texture(mode).addEventListener('load',request,{signal});
 function draw(){
  const scale=Math.min(2,devicePixelRatio||1);
  width=canvas.clientWidth;height=canvas.clientHeight;if(!width||!height)return;
  if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
   canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  px=(world?width/360:Math.max(width/360,height/180))*zoom;
  py=px/Math.max(.41,Math.cos(lat*Math.PI/180));
  if(world)py=Math.max(py,height/180);
  const X=v=>width/2+wrap(v-lon)*px,Y=v=>height/2+(lat-v)*py;
  const key=[width,height,scale,zoom,layer,lanes,world,texture('earth').naturalWidth,texture('night').naturalWidth,texture('lanes').naturalWidth,coasts?.length||0].join();
  const span=Math.round(360*px*scale);
  const yShift=(plateLat-lat)*py;
  if(plateKey===key&&plate.width===canvas.width&&plate.height===canvas.height&&span>0&&Math.abs(yShift)<36&&Math.abs(py-platePy)<=Math.max(.02,platePy*.004)){
   const shift=Math.round(wrap(plateLon-lon)*px*scale),rise=Math.round(yShift*scale);
   ctx.setTransform(1,0,0,1,0,0);
   ctx.fillStyle='#071320';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(plate,shift,rise);
   if(shift>0)ctx.drawImage(plate,shift-span,rise);
   else if(shift<0)ctx.drawImage(plate,shift+span,rise);
   ctx.setTransform(scale,0,0,scale,0,0);
  }else{
  ctx.fillStyle='#071320';ctx.fillRect(0,0,width,height);
  for(const offset of [-360,0,360]){
   const x=width/2+(offset-180-lon)*px;
   if(x>width||x+360*px<0)continue;
   const img=layer!=='chart'&&raster(layer);
   if(img?.naturalWidth||img?.width){
    ctx.save();ctx.globalAlpha=layer==='earth'?(world?.49:.78):1;
    blit(img,x,Y(90),360*px,180*py);ctx.restore();
    if(layer==='earth'){
     ctx.fillStyle=world?'rgba(1,17,20,.5)':'rgba(3,19,32,.43)';fillVisible(x,Y(90),360*px,180*py);
    }
   }
   ctx.save();ctx.translate(x,Y(90));ctx.scale(.36*px,.36*py);
   ctx.lineWidth=.65/(.36*py);ctx.strokeStyle=layer==='earth'?'#f6fdff45':'#a3c8eb4c';ctx.fillStyle='#183347';
   const sx=.36*px,sy=.36*py,left=(-x)/sx,top=(-Y(90))/sy,right=(width-x)/sx,bottom=(height-Y(90))/sy;
   for(let i=0;i<polygons.length;i++){
    const box=bounds[i];
    if(box[2]<left||box[0]>right||box[3]<top||box[1]>bottom)continue;
    if(!img?.naturalWidth&&!img?.width)ctx.fill(polygons[i],'evenodd');
    if(zoom<6||(layer==='chart'&&!fleet))ctx.stroke(polygons[i]);
   }
   ctx.restore();
   if(lanes&&texture('lanes').naturalWidth&&zoom<70){
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=.82*clamp((70-zoom)/55,0,1);
    blit(raster('lanes'),x,Y(90),360*px,180*py);ctx.restore();
   }
   if(world&&zoom>=5){
    if(!loadingCoast){
     loadingCoast=true;import('./office-coasts.js').then(m=>{coasts=m.default;request();}).catch(()=>{loadingCoast=false;});
    }
    ctx.save();ctx.translate(x+180*px,Y(0));ctx.scale(px/1000,-py/1000);
    ctx.strokeStyle=layer==='night'?'#96b9d495':'#c0e7ee98';ctx.lineWidth=750/px;
    for(const cell of coasts||[]){
     const [a,b,path]=cell;
     if(x+(a+192)*px<0||x+(a+178)*px>width||Y(b+12)>height||Y(b-2)<0)continue;
     cell[3]??=new Path2D(path);ctx.stroke(cell[3]);
    }
    ctx.restore();
   }else if(zoom>=6&&lon>3&&lon<37&&lat>=50&&lat<72){
    ctx.save();ctx.translate(x+180*px,Y(0));ctx.scale(px/1000,-py/1000);
    ctx.strokeStyle=layer==='night'?'#b2cfe871':'#bfd8e17a';ctx.lineWidth=500/px;ctx.stroke(shoreline);ctx.restore();
   }
  }
  ctx.lineWidth=.5;ctx.strokeStyle='#b5deff26';ctx.beginPath();
  const step=zoom<3?30:zoom<10?10:zoom<30?2:zoom<160?1:zoom<500?.2:.05;
  for(let x=Math.floor((lon-width/2/px)/step)*step;x<=lon+width/2/px;x+=step){ctx.moveTo(X(x),0);ctx.lineTo(X(x),height);}
  for(let y=Math.floor((lat-height/2/py)/step)*step;y<=lat+height/2/py;y+=step){ctx.moveTo(0,Y(y));ctx.lineTo(width,Y(y));}
  ctx.stroke();
  if(plate.width!==canvas.width||plate.height!==canvas.height){plate.width=canvas.width;plate.height=canvas.height;}
  plateCtx.setTransform(1,0,0,1,0,0);plateCtx.drawImage(canvas,0,0);
  plateKey=key;plateLon=lon;plateLat=lat;platePy=py;
  }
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
  const fixes=trail?.points||selected?.track;
  if(selected&&fleet&&fixes.length>1){
   ctx.beginPath();ctx.strokeStyle='#fff3c6';ctx.lineWidth=2.5;
   let last;
   for(const [t,x,y] of fixes){
    if(!last||t-last.t>1800000||Math.abs(X(x)-last.x)>180*px)ctx.moveTo(X(x),Y(y));
    else ctx.lineTo(X(x),Y(y));
    last={t,x:X(x)};
   }
   ctx.stroke();
  }
  for(const p of rows){
   const x=X(p.lon),y=Y(p.lat);
   if(x<0||x>width||y<0||y>height)continue;
   points.push({p,x,y});
   const color=heat?'#ffb552':inks[p.type]||'#9ce7ec',r=heat?clamp(.35+Math.log10(1+p.power)*.67,.7,4):gates?4.5:world&&zoom<20?2.7:4;
   ctx.fillStyle=color;ctx.strokeStyle='#05121c';ctx.lineWidth=1;
   if(heat||gates){
    const glow=ctx.createRadialGradient(x,y,0,x,y,r*3.5);
    glow.addColorStop(0,heat?'#ff9b3899':'#69defb88');glow.addColorStop(1,'#ffb35000');
    ctx.fillStyle=glow;ctx.fillRect(x-r*4,y-r*4,r*8,r*8);ctx.fillStyle=color;
   }
   ctx.beginPath();
   if(gates){
    const cs=Math.cos(.7854),sn=Math.sin(.7854);
    [[-r,-r],[r,-r],[r,r],[-r,r]].forEach(([a,b],n)=>{
     const px=x+a*cs-b*sn,py=y+a*sn+b*cs;
     if(n)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    });
    ctx.closePath();
   }else if(heat||!Number.isFinite(p.course)||p.speed<1)ctx.arc(x,y,heat?r:r*.8,0,2*Math.PI);
   else{
    const rad=p.course*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad),sc=world&&zoom<20?.56:1;
    const shape=flight?[[0,-8],[2,-2],[7,2],[2,2],[2,5],[4,7],[-4,7],[-2,5],[-2,2],[-7,2],[-2,-2]]:[[0,-7],[4,5],[0,3],[-4,5]];
    shape.forEach(([a,b],n)=>{
     const px=x+(a*cs-b*sn)*sc,py=y+(a*sn+b*cs)*sc;
     if(n)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    });
    ctx.closePath();
   }
   ctx.fill();if(!heat)ctx.stroke();
  }
  if(selected){
   const x=X(selected.lon),y=Y(selected.lat);
   ctx.strokeStyle='#ffe3ab';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();
   label(selected.name,x+16,y-7,'#ffe0a6',true);
  }
  if(trail){
   const [,a,b]=fixes[index];
   ctx.beginPath();ctx.arc(X(a),Y(b),6,0,7);ctx.fillStyle='#ffde8a';ctx.fill();
   ctx.lineWidth=2;ctx.strokeStyle='#070a0d';ctx.stroke();
  }
  for(const {p,x,y} of points)if(p!==selected&&(gates||(!heat&&((zoom>=30&&points.length<60)||points.length<12))))label(p.name,x+9,y-6,'#fff');
  ctx.font='500 11px "Instrument Sans",sans-serif';
   if(world&&zoom>=4)for(const [name,a,b] of harbors.slice(2,13))if(X(a)>0&&X(a)<width)label(name,X(a),Y(b),'#fee0ad');
  for(const [name,a,b] of cities)if(X(a)>0&&X(a)<width)label(name,X(a),Y(b),'#d0dae5');
  $('.geo-coord').textContent=geo(lon,lat)+'   ·   '+num(zoom)+'×   ·   '+(layer==='night'?'NASA Black Marble 2016':'Natural Earth');
  if(world){
   $('.geo-density').hidden=!lanes||zoom>=70;
   $('[data-lanes]').disabled=zoom>=70;
   if(!drag)requestArea();
  }
 }
 function scaleMap(factor,x=width/2,y=height/2){
  const next=clamp(zoom*factor,1,world?1400:96),k=1-zoom/next;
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
  drag=null;request();
 };
 function summary(p){return heat?num(p.power)+' MW':gates?num(count(p))+' transits':num(p.speed)+' kn';}
 function select(p,recenter=false,scroll=false){
  if(world&&selected?.id!==p?.id)clearTrail();
  selected=p;
  if(recenter&&p){lon=p.lon;lat=clamp(p.lat-(world?0:20/zoom),-80,80);}
  if(world&&p&&rows.indexOf(p)>=limit){limit=rows.indexOf(p)+1;renderList();}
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
   note=(p.approx?'≈ ':'')+utc(p.t)+' · '+geo(p.lon,p.lat)+(world?' · '+[p.flag,p.source].filter(Boolean).join(' / '):'');
   facts=stat('Speed',summary(p))+stat('Course',num(p.course)+'°')+(fleet?
    stat('MMSI',p.id)+(p.approx?stat('Position','Sampled'):stat('Destination',esc(p.destination)||'—')+stat('Track fixes',num(p.track.length))):
    stat('Barometric altitude',num(p.alt)+' ft')+stat('Type',esc(p.type)));
  }
  detail.innerHTML=`<div><strong>${esc(p.name)}</strong><small>${esc(note)}</small></div><div class="obs-stats">${facts}</div>${world?'<div class="geo-history"><button data-trail>24h trail</button><span></span></div>':''}`;
  if(trail)showTrail();
  request();
 }
 function showTrail(){
  const area=$('.geo-history');
  area.innerHTML='<div><button data-play>Play</button><output></output><button data-close>Back to AIS</button></div><input aria-label="Track time" type="range" min="0" max="'+(trail.points.length-1)+'"><small>24h · '+trail.points.length+' reports · 5 min samples · gaps over 30 min omitted</small>';
  const scrub=area.querySelector('input'),play=area.querySelector('[data-play]');
  function stop(){clearInterval(player);player=null;play.textContent='Play';}
  function move(n){
   index=n;scrub.value=String(index);
   area.querySelector('output').textContent=utc(trail.points[index][0]);request();
   if(index===trail.points.length-1)stop();
  }
  scrub.oninput=()=>{stop();move(+scrub.value);};
  play.onclick=()=>{
   if(player)return stop();
   if(index===trail.points.length-1)move(0);
   play.textContent='Pause';
   player=setInterval(()=>{if(document.hidden||!trail)stop();else move(index+1);},120);
  };
  area.querySelector('[data-close]').onclick=()=>{clearTrail();reset();select(selected);refreshArea();};
  stop();move(index);
 }
 async function inspectTrail(b){
  if(!selected||trailJob)return;
  const p=selected;
  b.disabled=true;b.textContent='Loading trail…';
  const job=trailJob=new AbortController();
  try{
   const points=await dailyTrack(p.id,job.signal);
   if(job.signal.aborted)return;
   if(points.length<2){b.textContent='No 24h trail';return;}
   trail={points};index=points.length-1;
   const xs=points.map(pt=>wrap(pt[1]-p.lon)),ys=points.map(pt=>pt[2]);
   const l=Math.min(0,...xs),r=Math.max(0,...xs),s=Math.min(p.lat,...ys),n=Math.max(p.lat,...ys);
   const scale=Math.min(width*.77/Math.max(.1,r-l),height*.46*Math.max(.41,Math.cos(p.lat*Math.PI/180))/Math.max(.1,n-s));
   zoom=clamp(scale*360/width,1,1350);
   lon=wrap(p.lon+(r+l)/2);lat=clamp((n+s)/2-height*.12*Math.cos(p.lat*Math.PI/180)/scale,-80,80);
   showTrail();request();
  }catch{if(!job.signal.aborted){b.textContent='Retry trail';b.disabled=false;}}
  finally{if(job===trailJob)trailJob=null;}
 }
 function paint(preserve=false){
  const input=heat?data.rows.map(p=>({...p,name:geo(p.lon,p.lat),power:filter?p.nfrp:p.frp,readings:filter?p.night:p.n})).filter(p=>p.readings).sort((a,b)=>b.power-a.power):data.rows;
  rows=matches(input,query,heat?'':filter).filter(p=>!moving||p.speed>=1);
  $('.geo-head .obs-label').textContent=fleet?num(rows.length)+(rows.length===1?' vessel · ':' vessels · ')+(world?(data.tile?'Sampled AIS':data.search?'AIS search':'Area AIS'):'Baltic AIS'):gates?rows.length+' maritime passages':heat?num(sum(rows,'readings'))+' detections · NOAA-20':rows.length+' aircraft · selected models';
  $('.obs-caption').textContent=gates?'Daily transits  /  7-day change':heat?'Grid cell  /  radiative power':flight?'Jet type  /  speed':'Vessel  /  speed';
  if(!preserve){limit=120;list.scrollTop=0;}
  renderList();
  const p=(preserve&&rows.find(x=>x.id===selected?.id))||rows[0];
  select(p,!world&&!preserve&&!!query);
 }
 function renderList(){
  list.innerHTML=rows.slice(0,world?limit:rows.length).map((p,i)=>`<button data-entry="${i}" aria-pressed="${p===selected}"><span>${esc(p.name)}<small>${fleet?esc(p.type)+' · '+p.id+(p.flag?' · '+esc(p.flag):''):flight?geo(p.lon,p.lat):gates?p.series.at(-1)[0]:num(p.readings)+' detections'}</small></span>
  <span>${gates?num(count(p))+'<small>'+diff(gateChange(p.series))+'</small>':summary(p)}</span>${gates?spark(p.series.map(a=>a[1])):''}</button>`).join('')||'<p>No matching observations.</p>';
  if(world&&rows.length>limit)list.insertAdjacentHTML('beforeend','<button data-more>Show more vessels ↓</button>');
 }
 $('input').oninput=e=>{query=e.target.value;paint();};
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const {entry,kind,layer:mode,move}=b.dataset;
  if(b.hasAttribute('data-more')){limit+=120;renderList();}
  if(b.hasAttribute('data-trail'))inspectTrail(b);
  if(entry!=null)select(rows[entry],true);
  if(kind||b.hasAttribute('data-moving')){
   if(kind)filter=filter===kind?'':kind;else moving=!moving;
   root.querySelectorAll('[data-kind]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.kind===filter)));
   if(fleet)$('[data-moving]').setAttribute('aria-pressed',String(moving));
   paint();
  }
  if(b.hasAttribute('data-lanes')){lanes=!lanes;b.setAttribute('aria-pressed',String(lanes));request();}
  if(mode){layer=mode;updateMode();}
  if(move){if(+move)scaleMap(+move>0?1.55:1/1.55);else{reset();request();}}
 };
 function updateMode(){
  root.querySelectorAll('[data-layer]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layer===layer)));request();
 }
 const observer=new ResizeObserver(request);observer.observe(canvas);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)request();},{signal});
 signal.addEventListener('abort',()=>{observer.disconnect();cancelAnimationFrame(raf);root.onclick=null;},{once:true});
 if(world){
  const feed=waterFeed(),{status,reload}=controls,region=$('.sea-zones select'),lookup=$('[data-lookup]');
  let desired='',pending,timeout,search='',previous=[],zone=0;
  const fields=()=>[lon,lat,width/px,height/py];
  const inView=p=>Math.abs(wrap(p.lon-lon))<=width/px/2&&Math.abs(p.lat-lat)<=height/py/2;
  function chooseArea(i){
   clearTrail();
   zone=i;
   region.value=i<6?'':String(i);
   root.querySelectorAll('[data-zone]').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.zone===i)));
   initial=harbors[i].slice(1);
   query=search=$('input').value='';lookup.disabled=true;
   desired='';reset();request();
  }
  region.onchange=()=>chooseArea(+region.value);
  root.querySelectorAll('[data-zone]').forEach(el=>el.onclick=()=>chooseArea(+el.dataset.zone));
  async function update(force=false){
   if(!px||!py||signal.aborted||document.hidden||trail||trailJob)return;
   const paths=search?['?'+(/^\d{9}$/.test(search)?'mmsi':'q')+'='+encodeURIComponent(search)]:coverage(...fields());
   const target=search?'lookup:'+search:fields().map(n=>n.toFixed(5)).join();
   if(!force&&target===desired)return;
   const moved=target!==desired;
   desired=target;clearTimeout(timeout);pending?.abort();pending=new AbortController();
   const job=pending.signal;
   if(moved){
    data={rows:[],tile:paths[0]?.startsWith('/tiles/'),search};selected=null;
    paint();
   }
   reload.disabled=true;status.textContent='Loading AIS · '+(search?'Worldwide search':harbors[zone][0]);
   try{
    const reports=await feed(paths,job,previous,force);
    if(job.aborted||trail||trailJob)return;
    if(!reports.tile)previous=reports.rows;
    data={...reports,search,rows:search?reports.rows:reports.rows.filter(inView)};
    const area=reports.tile?'Sampled world feed':search?'Search · up to 50':'Local reports';
    status.textContent=(reports.partial?'Partial · ':'')+area+' · '+utc(data.at);
    const y=list.scrollTop;paint(!moved);if(!moved)list.scrollTop=y;
    if(search&&selected){if(moved)zoom=Math.max(zoom,125);select(selected,true);}
    if(!data.rows.length)list.innerHTML='<p>No recent vessel reports here. Try another region or zoom out.</p>';
   }catch{
    if(job.aborted)return;
    status.textContent='AIS unavailable'+(data.at?' · Last update '+utc(data.at):' · Retry or use Baltic archive');
    if(!data.rows.length)list.innerHTML='<p>Unable to reach Open Waters. Retry or open the Baltic archive.</p>';
   }finally{if(!job.aborted)reload.disabled=false;}
  }
  requestArea=()=>{
   if(trail||trailJob)return;
   clearTimeout(timeout);
   timeout=setTimeout(()=>update(),desired?390:0);
  };
  $('input').oninput=e=>{
   query=e.target.value.trim();lookup.disabled=query.length<2||query.length>48;
   if(search&&query!==search){search='';desired='';request();}
   paint();
  };
  lookup.onclick=()=>{if(!lookup.disabled){search=query;update(true);}};
  $('input').onkeydown=e=>{if(e.key==='Enter')lookup.click();};
  refreshArea=()=>{desired='';request();};
  reload.onclick=()=>{if(trail||trailJob){clearTrail();reset();refreshArea();}else update(true);};
  const timer=setInterval(()=>update(true),60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){request();update(true);}},{signal});
  signal.addEventListener('abort',()=>{clearInterval(timer);clearTimeout(timeout);pending?.abort();clearTrail();},{once:true});
  chooseArea(0);
 }
 paint();updateMode();
 return next=>{data=next;const y=list.scrollTop;paint(true);list.scrollTop=y;};
}
