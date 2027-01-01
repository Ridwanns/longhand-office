import {MAP_COUNTRIES} from './macro-map-data.js';

// The overview map wraps at Greenwich, while the original land polygons
// wrap at the date line. Convert each one back to geographic coordinates.
const tau=Math.PI*2;
function sphere(lon,lat){
 return [Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)];
}
export function globeLocation({x,y}){
 return {lon:x*tau/1000,lat:(250-y)*tau/1000};
}
export function projection(lon,lat){
 const c=Math.cos(lon),s=Math.sin(lon),u=Math.cos(lat),v=Math.sin(lat);
 return ([a,b,d])=>{
  const depth=a*s+d*c;
  return [a*c-d*s,depth*v-b*u,depth*u+b*v];
 };
}

// Rasterise the public Natural Earth outlines once to build a spherical
// point mesh. No marker represents a city, transaction or capital flow.
let earth;
function geography(){
 if(earth)return earth;
 const surface=document.createElement('canvas');
 surface.width=1000;surface.height=500;
 const ctx=surface.getContext('2d');
 MAP_COUNTRIES.forEach(({d},i)=>{
  ctx.fillStyle=`rgb(${i+1},0,0)`;
  ctx.fill(new Path2D(d),'evenodd');
 });
 const mask=ctx.getImageData(0,0,1000,500).data;
 const points=[];
 for(let y=3;y<497;y+=2.25){
  const lat=(250-y)*tau/1000;
  const count=Math.round(440*Math.cos(lat));
  for(let n=0;n<count;n++){
   const x=1000*n/count,offset=4*(Math.floor(y)*1000+Math.floor(x));
   if(mask[offset+3]<180)continue;
   const country=MAP_COUNTRIES[mask[offset]-1]?.id;
   const edge=mask[offset+3-8]!==255||mask[offset+3+8]!==255||mask[offset+3-8000]!==255;
   points.push({pos:sphere((x-500)*tau/1000,lat),country,edge});
  }
 }
 earth=points;
 return points;
}
const format=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

export function openGlobe(root,nodes,initial,prices,onSelect){
 const land=geography();
 const markers=nodes.map(n=>{
  const {lon,lat}=globeLocation(n);
  return {...n,lon,lat,pos:sphere(lon,lat)};
 });
 const dialog=document.createElement('dialog');
 dialog.className='lh-world';
 dialog.setAttribute('aria-labelledby','lh-world-title');
 dialog.innerHTML=`<header><h2 id="lh-world-title">World markets</h2>
  <button type="button" class="world-close" aria-label="Close globe">×</button></header>
  <div class="world-body">
   <div class="world-stage">
    <canvas tabindex="0" aria-label="Globe of covered economies. Drag or use the arrow keys to rotate. Choose a country using the menu."></canvas>
    <output class="world-hover"></output>
    <div class="world-turn"><button type="button" aria-label="Rotate west">←</button><span>Drag to rotate</span><button type="button" aria-label="Rotate east">→</button></div>
   </div>
   <section><label>Economy <select></select></label>
    <div class="world-detail" aria-live="polite"></div>
    <p class="world-credit">Index points from Yahoo Finance. Observation dates vary by market. Boundaries from Natural Earth.</p>
    <button class="world-return" type="button">Show on map</button>
   </section>
  </div>`;
 const q=s=>dialog.querySelector(s);
 const canvas=q('canvas'),ctx=canvas.getContext('2d'),select=q('select'),hint=q('output');
 for(const n of markers)select.add(new Option(n.name,n.id));
 let selected=markers.find(n=>n.id===initial)||markers.find(n=>n.id==='USA')||markers[0];
 let lon=selected.lon,lat=selected.lat,width=0,height=0,drag,frame;
 let visible=[];
 const landPlate=document.createElement('canvas'),landCtx=landPlate.getContext('2d');
 let landFrame;
 function renderDetails(){
  select.value=selected.id;
  const {gdp}=selected;
  const detail=q('.world-detail');
  detail.innerHTML='<h3>Real GDP growth</h3><strong></strong><p></p><h3>Equity indices</h3>';
  detail.querySelector('strong').textContent=format.format(gdp.v)+'%';
  detail.querySelector('p').textContent=[gdp.per,gdp.src,gdp.stale?'Outdated':''].filter(Boolean).join(' · ');
  const rows=prices.filter(p=>p.country===selected.id);
  for(const item of rows){
   const line=document.createElement('div');
   line.innerHTML='<a target="_blank" rel="noopener noreferrer"></a><b></b><small></small>';
   const link=line.querySelector('a');
   link.href='https://finance.yahoo.com/quote/'+encodeURIComponent(item.symbol)+'/';
   link.textContent=item.name;
   line.querySelector('b').textContent=format.format(item.price);
   const older=Date.now()-Date.parse(item.date)>7*864e5;
   const stamp=line.querySelector('small');
   stamp.textContent=date.format(new Date(item.date))+(item.retained?' · Retained':'')+(older?' · Over 7 days old':'');
   stamp.classList.toggle('world-older',older);
   detail.append(line);
  }
  if(!rows.length)detail.append('No published index for this economy.');
 }
 function draw(){
  frame=0;
  const r=Math.min(width,height)*.435,cx=width/2,cy=height/2;
  if(!r)return;
  const project=projection(lon,lat);
  ctx.clearRect(0,0,width,height);
  ctx.save();
  ctx.translate(cx,cy);
  const edge=ctx.createRadialGradient(0,0,0,0,0,r*1.14);
  for(const [p,c] of [[0,'#0a1421'],[.63,'#030812'],[.78,'#101d2c'],[.86,'#314965'],[.875,'#a7caff'],[.882,'#4566ac99'],[.91,'#23488d42'],[1,'#2455aa00']])edge.addColorStop(p,c);
  ctx.fillStyle=edge;ctx.fillRect(-r*1.14,-r*1.14,2.28*r,2.28*r);
  const light=ctx.createRadialGradient(-.35*r,-.93*r,0,-.35*r,-.93*r,r*.47);
  light.addColorStop(0,'#fff9');light.addColorStop(.14,'#b4e1ff4a');light.addColorStop(1,'#8fceff00');
  ctx.fillStyle=light;ctx.fillRect(-cx,-cy,width,height);
  ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.clip();
  const size=Math.max(1.9,r*.0114),half=size/2,ratio=canvas.width/width||1;
  if(landPlate.width!==canvas.width||landPlate.height!==canvas.height){
   landPlate.width=canvas.width;landPlate.height=canvas.height;
   landFrame=landCtx.createImageData(canvas.width,canvas.height);
  }else landFrame.data.fill(0);
  const pixels=landFrame.data,pw=landPlate.width,ph=landPlate.height,pix=Math.max(1,Math.round(size*ratio));
  const stamp=(x,y,red,green,blue,alpha)=>{
   const x0=Math.round((cx+x)*ratio),y0=Math.round((cy+y)*ratio),a=alpha/255,ia=1-a;
   for(let j=0;j<pix;j++){
    const yy=y0+j;if(yy<0||yy>=ph)continue;
    for(let i=0;i<pix;i++){
     const xx=x0+i;if(xx<0||xx>=pw)continue;
     const p=4*(yy*pw+xx);
     pixels[p]=red*a+pixels[p]*ia;pixels[p+1]=green*a+pixels[p+1]*ia;pixels[p+2]=blue*a+pixels[p+2]*ia;
     pixels[p+3]=alpha+pixels[p+3]*ia;
    }
   }
  };
  for(const point of land){
   const [x,y,z]=project(point.pos);
   if(z<=0)continue;
   if(point.country===selected.id)stamp(x*r-half,y*r-half,255,218,140,255);
   else stamp(x*r-half,y*r-half,193,225,255,Math.round(255*Math.min(.94,(point.edge?.64:.4)+.24*z-.2*y-.12*x)));
  }
  landCtx.putImageData(landFrame,0,0);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(landPlate,0,0);ctx.restore();
  visible=[];
  for(const node of markers){
   const [x,y,z]=project(node.pos);
   if(z<.025)continue;
   const active=node===selected;
   const px=x*r,py=y*r;
   visible.push({x:cx+px,y:cy+py,node});
   ctx.fillStyle=active?'#ffdb91':'white';
   ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=active?18:8;
   ctx.beginPath();ctx.arc(px,py,active?5:2.8,0,tau);ctx.fill();
   if(active){
    ctx.strokeStyle='#ffda90';ctx.lineWidth=1.3;
    ctx.beginPath();ctx.arc(px,py,11,0,tau);ctx.stroke();
   }
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();ctx.arc(cx,cy,r,0,tau);
  ctx.strokeStyle='#9ec4ffcc';ctx.lineWidth=1.35;ctx.stroke();
  ctx.restore();
  const pin=visible.find(p=>p.node===selected);
  if(pin){
   ctx.font='560 14px "Hanken Grotesk",sans-serif';
   const length=ctx.measureText(selected.name).width;
   const x=Math.max(10,Math.min(width-length-10,pin.x+18));
   ctx.fillStyle='#050912e6';
   ctx.beginPath();
   if(ctx.roundRect)ctx.roundRect(x-8,pin.y-14,length+16,28,5);
   else ctx.rect(x-8,pin.y-14,length+16,28);
   ctx.fill();
   ctx.fillStyle='#ffde9e';ctx.fillText(selected.name,x,pin.y+5);
  }
 }
 const redraw=()=>{if(!frame)frame=requestAnimationFrame(draw)};
 function focus(node){
  selected=node;lon=node.lon;lat=node.lat;hint.textContent='';
  renderDetails();redraw();
 }
 function rotate(dx,dy=0){
  lon+=dx;lat=Math.max(-1.36,Math.min(1.36,lat+dy));
  hint.textContent='';
  redraw();
 }
 function nearest(e){
  const box=canvas.getBoundingClientRect();
  let best,distance=e.pointerType==='touch'?19:12;
  for(const point of visible){
   const d=Math.hypot(e.clientX-box.left-point.x,e.clientY-box.top-point.y);
   if(d<distance){best=point.node;distance=d;}
  }
  return best;
 }
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,lon,lat,id:e.pointerId,moved:false};
 };
 canvas.onpointermove=e=>{
  if(drag&&drag.id===e.pointerId){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(Math.hypot(dx,dy)>4)drag.moved=true;
   if(drag.moved){
    lon=drag.lon;lat=drag.lat;
    rotate(-dx*3/width,dy*3/height);
   }
  }else if(!drag)hint.textContent=nearest(e)?.name||'';
 };
 canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const node=!drag.moved&&nearest(e);
  drag=null;
  if(node)focus(node);
 };
 canvas.onlostpointercapture=()=>{drag=null};
 canvas.onpointerleave=()=>{hint.textContent=''};
 canvas.onkeydown=e=>{
  const step={ArrowRight:[.22],ArrowLeft:[-.22],ArrowUp:[0,.16],ArrowDown:[0,-.16]}[e.key];
  if(step){e.preventDefault();rotate(...step);}
 };
 select.onchange=()=>focus(markers.find(n=>n.id===select.value));
 const turn=q('.world-turn');
 turn.firstElementChild.onclick=()=>rotate(-.39);
 turn.lastElementChild.onclick=()=>rotate(.39);
 q('.world-close').onclick=()=>dialog.close();
 q('.world-return').onclick=()=>{
  dialog.close();onSelect(selected.id);
  const map=root.querySelector('.cc-hero');
  map.scrollIntoView({block:'center',behavior:'instant'});
  map.querySelector('[data-global-country]').focus({preventScroll:true});
 };
 const resize=new ResizeObserver(()=>{
  const ratio=Math.min(2,devicePixelRatio||1);
  width=canvas.clientWidth;height=canvas.clientHeight;
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);redraw();
 });
 dialog.onclose=()=>{
  resize.disconnect();cancelAnimationFrame(frame);
  dialog.remove();
 };
 root.append(dialog);
 renderDetails();dialog.showModal();resize.observe(canvas);
 return {
  get open(){return dialog.open},
  refresh(rows){if(dialog.open){prices=rows;renderDetails()}},
  close(){if(dialog.open)dialog.close()}
 };
}
