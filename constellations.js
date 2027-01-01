import {texture} from './office-textures.js';
// Only the Markets path uses quotes. The other chapters use illustrations.
import {daily} from './global-markets.js';
import {mountPlanet} from './office-planet.js';

function sequence(seed){
 return ()=>((seed=seed*16807%2147483647)/2147483647);
}
function haze(ctx,x,y,r,rgb,alpha=1){
 const halo=ctx.createRadialGradient(x,y,0,x,y,r);
 for(const [at,a] of [[0,1],[.09,.58],[.3,.18],[1,0]])halo.addColorStop(at,`rgba(${rgb},${a*alpha})`);
 ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function plate(canvas,w,h,scale=2){
 canvas.width=w*scale;canvas.height=h*scale;
 const ctx=canvas.getContext('2d');
 ctx.scale(scale,scale);ctx.globalCompositeOperation='lighter';
 return ctx;
}

// Start on the inner arm, then place each new report in the largest gap.
// The distances are measured before projection so rotation preserves separation.
export function reportPositions(count){
 const points=[];
 const candidates=Array.from({length:Math.max(400,count*2)},(_,i)=>{
  const r=.21+.74*((i*.381966+.13)%1),angle=arm(r,i%4)+.38*Math.sin(i*8.14);
  return {xy:[45*r*Math.cos(angle),45*r*Math.sin(angle)],distance:Infinity};
 });
 for(let i=0;i<count;i++){
  const next=candidates.reduce((best,c)=>c.distance>best.distance?c:best);
  const [x,y]=next.xy;
  points.push(next.xy);
  for(const c of candidates)c.distance=Math.min(c.distance,(x-c.xy[0])**2+(y-c.xy[1])**2);
 }
 return points;
}
const arm=(r,i)=>i*Math.PI/2-3.55*r+.73;

// Project four arms of a spiral galaxy onto an inclined disc. The links and
// stellar clouds use the same transform, including during a pointer rotation.
export function galaxy(field,links){
 const bitmap=document.createElement('canvas');
 bitmap.className='star-disc';bitmap.setAttribute('aria-hidden','true');
 field.prepend(bitmap);
 const ctx=plate(bitmap,900,900,1.5);
 const coords=reportPositions(links.length);
 texture('disc').then(image=>{
  if(!bitmap.isConnected)return;
  ctx.drawImage(image,0,0,900,900);
  ctx.lineWidth=.65;ctx.strokeStyle='rgba(176,205,255,.28)';
  for(const [i,[x,y]] of coords.entries()){
   const near=coords.map(([a,b],j)=>({j,a,b,d:Math.hypot(x-a,y-b)}))
    .filter(p=>p.j!==i&&p.d<22).sort((p,q)=>p.d-q.d).slice(0,2);
   for(const p of near){
    ctx.beginPath();ctx.moveTo(450+9*x,450+9*y);ctx.lineTo(450+9*p.a,450+9*p.b);ctx.stroke();
   }
   haze(ctx,450+9*x,450+9*y,19,'140,186,255',.78);
  }
  bitmap.classList.add('disc-ready');
 });
 const points=coords.map(([x,y],i)=>({a:links[i],x,y}));
 const bar=document.createElement('div');
 bar.className='disc-controls';
 field.append(bar);
 let zoom=1,angle=0,dx=0,dy=0,drag;
 const clamp=(v,max)=>Math.min(max,Math.max(-max,v));
 const project=()=>{
  const c=Math.cos(angle)*zoom,s=Math.sin(angle)*zoom;
  bitmap.style.transform=`translate(${dx}%,${dy}%) scaleY(.71) rotate(${angle}rad) scale(${zoom})`;
  for(const p of points){
   p.left=50+dx+p.x*c-p.y*s;
   p.top=50+dy+.71*(p.x*s+p.y*c);
   p.a.style.setProperty('--left',p.left+'%');
   p.a.style.setProperty('--top',p.top+'%');
  }
 };
 project();
 if(!points.length)return;
 const caption=document.createElement('div');
 caption.className='disc-caption';caption.hidden=true;
 caption.setAttribute('aria-hidden','true');
 field.append(caption);
 bar.innerHTML=`<button type="button" data-action="expand" aria-pressed="false">Expand</button>
  <button type="button" data-action="out" aria-label="Zoom out">−</button>
  <button type="button" data-action="reset" aria-label="Reset galaxy view">100%</button>
  <button type="button" data-action="in" aria-label="Zoom in">+</button>
  <button type="button" data-action="rotate" aria-label="Rotate galaxy">Rotate</button>`;
 const button=id=>bar.querySelector('[data-action="'+id+'"]');
 const update=()=>{
  dx=clamp(dx,46*zoom);dy=clamp(dy,32*zoom);
  button('reset').textContent=Math.round(zoom*100)+'%';
  button('out').disabled=zoom<=.8;
  button('in').disabled=zoom>=3;
  caption.hidden=true;
  project();
 };
 const scale=(factor,x=0,y=0)=>{
  const next=Math.max(.8,Math.min(3,zoom*factor));
  dx=x-(x-dx)*next/zoom;dy=y-(y-dy)*next/zoom;
  zoom=next;update();
 };
 const reset=()=>{dx=dy=angle=0;zoom=1;update()};
 const expand=()=>{
  const expanded=field.closest('.research-galaxy').classList.toggle('disc-wide');
  button('expand').setAttribute('aria-pressed',String(expanded));
  button('expand').textContent=expanded?'Compact':'Expand';
  reset();
 };
 bar.onclick=e=>{
  const id=e.target.dataset.action;
  if(id==='expand')expand();
  if(id==='in'||id==='out')scale(id==='in'?1.25:.8);
  if(id==='reset')reset();
  if(id==='rotate'){angle+=Math.PI/6;update()}
 };
 field.title='Drag to rotate · Zoom and drag to pan · Right-drag to rotate';
 field.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||e.target.closest('button'))return;
  const {left,top,width,height}=field.getBoundingClientRect();
  if(!field.closest('.disc-wide')&&!e.shiftKey)return;
  e.preventDefault();
  scale(Math.exp(-.0016*(e.deltaY||e.deltaX)),100*(e.clientX-left)/width-50,100*(e.clientY-top)/height-50);
 },{passive:false});
 field.oncontextmenu=e=>{if(!e.target.closest('a,button'))e.preventDefault()};
 field.onpointerdown=e=>{
  if(!e.isPrimary||e.target.closest('a,button')||![0,2].includes(e.button))return;
  drag={x:e.clientX,y:e.clientY,angle,dx,dy,rotate:e.button===2||e.shiftKey||zoom<=1};
  field.setPointerCapture(e.pointerId);
 };
 field.onpointermove=e=>{
  if(!drag||!field.hasPointerCapture(e.pointerId))return;
  if(drag.rotate)angle=drag.angle+(e.clientX-drag.x)*.007;
  else{
   dx=drag.dx+100*(e.clientX-drag.x)/field.clientWidth;
   dy=drag.dy+100*(e.clientY-drag.y)/field.clientHeight;
  }
  update();
 };
 field.onlostpointercapture=()=>{drag=null};
 field.onkeydown=e=>{
  if(e.key==='Escape'&&field.closest('.disc-wide')){expand();button('expand').focus()}
  if(e.key==='Home')reset();
  if(['+','=','-'].includes(e.key)){e.preventDefault();scale(e.key==='-'?.8:1.25)}
 };
 for(const p of points){
  const label=()=>{
   caption.textContent=p.a.title;
   caption.hidden=false;
   caption.style.left=Math.max(6,Math.min(field.clientWidth-caption.offsetWidth-6,field.clientWidth*p.left/100+18))+'px';
   caption.style.top=Math.max(5,Math.min(field.clientHeight-caption.offsetHeight-58,field.clientHeight*p.top/100-caption.offsetHeight-8))+'px';
  };
  p.a.addEventListener('pointerenter',label);
  p.a.addEventListener('pointerleave',()=>{caption.hidden=true});
  p.a.addEventListener('blur',()=>{caption.hidden=true});
  p.a.addEventListener('focus',()=>{reveal(p.a);label()});
 }
 function reveal(link){
  const p=points.find(p=>p.a===link);
  if(!p)return;
  if(p.left<5||p.left>95||p.top<6||p.top>85){
   dx+=50-p.left;dy+=47-p.top;update();
  }
 }
 return reveal;
}

// A textured, illuminated limb. The terminator follows the angle of the local
// surface normal. Only the visible cap is rasterised.
function limb(canvas,topic){
 const top=topic==='Research',left=topic==='Tools'||topic==='Practice';
 const w=960,h=480,ctx=plate(canvas,w,h,1);
 const rand=sequence(4373),grain=Float32Array.from({length:65536},rand);
 const smooth=t=>t*t*(3-2*t);
 function cloud(x,y){
  const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j);
  const p=(j&255)*256,q=((j+1)&255)*256,u=i&255,v=(i+1)&255;
  return ((1-a)*grain[p+u]+a*grain[p+v])*(1-b)+((1-a)*grain[q+u]+a*grain[q+v])*b-.5;
 }
 const hue=topic==='Practice'?[102,221,208]:topic==='Workspace'?[157,149,241]:top?[204,202,201]:left?[249,132,99]:[222,201,175];
 const frame=ctx.createImageData(w,h),pixels=frame.data;
 for(let j=0;j<h;j++){
  const y=(top?1390-j:830-j)/(top?1320:810);
  for(let i=0;i<w;i++){
   const x=(i-(top?480:806))/(top?1320:810),z2=1-x*x-y*y;
   if(z2<0)continue;
   const z=Math.sqrt(z2),k=4*(j*w+i);
   const u=Math.atan2(x,z)*4,v=Math.asin(y)*6;
   const facing=(top?.55:.28)*y-(top?.16:.79)*x-(top?.86:.94)*z;
   const limb=(1-z)**9;
   let l=0;
   if(facing>-.08){
    const d=cloud(u,v),t=cloud(u*3+d,v*3);
    const f=d*.25+t*.15+cloud(u*9,v*9+d)*.1+cloud(u*28,v*28+t)*.09+cloud(u*64,v*72)*.075+(rand()-.5)*.063;
    l=(top?1.25:1)*Math.max(0,facing+.08)**.83*(.99+f*(top?2.3:1.26));
   }
   for(let b=0;b<3;b++)pixels[k+b]=3+hue[b]*l+limb*78*Math.max(0,facing+.18);
   pixels[k+3]=Math.min(255,z2*100000);
  }
 }
 ctx.putImageData(frame,0,0);
}
const caps=new Map();
function trace(canvas,topic,rows){
 const ctx=plate(canvas,640,440),rand=sequence(5757);
 const prices=rows.map(r=>r.rawClose),min=Math.min(...prices),span=Math.max(...prices)-min;
 const curve=t=>{
  if(topic==='Research')return [20+600*t,338-268*Math.exp(-((t-.5)**2)*31)];
  if(topic==='Tools')return [96+423*(2*t-1)**2,20+400*t];
  if(topic==='Practice')return [320+205*Math.sin((t-.5)*Math.PI*2),24+392*t];
  if(topic==='Workspace'){
   const a=2*t*Math.PI;
   return [320+247*Math.cos(a)+28*Math.sin(a),220-78*Math.cos(a)+92*Math.sin(a)];
  }
  const y=span?(prices[Math.round(t*(prices.length-1))]-min)/span:.5;
  return [38+558*t,367-295*y];
 };
 const length=rows.length||541,points=Array.from({length},(_,i)=>curve(i/(length-1)));
 const path=new Path2D();points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
 // A mirrored wave in Practice and a tilted orbit in Workspace. The
 // secondary trails are fixed, so only the moving point needs compositing.
 if(topic==='Practice'||topic==='Workspace'){
  const waves=topic==='Practice';
  const tint=waves?'97,233,212':'179,150,255';
  ctx.save();
  ctx.translate(320,220);
  for(let j=0;j<9;j++){
   const mirror=new Path2D();
   points.forEach(([x,y],i)=>{
    const u=x-320,v=y-220;
    const a=waves?u*(-1+j*.07):u*(.78+.028*j);
    const b=waves?v:v*(.95-.041*j)+u*(.55+j*.042);
    if(i)mirror.lineTo(a,b);else mirror.moveTo(a,b);
   });
   ctx.strokeStyle='rgba('+tint+','+(j===0?.88:.22-j*.019)+')';
   ctx.lineWidth=j===0?1.45:.85;ctx.stroke(mirror);
  }
  haze(ctx,0,0,waves?92:172,tint,.48);
  for(let i=0;i<1800;i++){
   const t=rand()*2*Math.PI,r=rand()**2.3*154;
   ctx.fillStyle='rgba('+tint+','+(rand()*.73)+')';
   ctx.fillRect(Math.cos(t)*r,Math.sin(t)*r*.52,1,1);
  }
  haze(ctx,0,0,35,tint,.9);haze(ctx,0,0,15,'255,255,255',1);
  ctx.restore();
 }
 const glow=ctx.createLinearGradient(0,0,640,0);
 glow.addColorStop(0,'#899dd800');glow.addColorStop(.45,'#cad6ffb5');
 glow.addColorStop(.87,topic==='Markets'?'#f3f4ff':'#dce8ff50');glow.addColorStop(1,topic==='Markets'?'#ffffff':'#909aff00');
 ctx.strokeStyle=glow;ctx.lineJoin='round';
 for(const [size,alpha] of [[17,.035],[9,.09],[5,.21],[2.4,.86],[.95,1]]){
  ctx.globalAlpha=alpha;ctx.lineWidth=size;ctx.stroke(path);
 }
 ctx.fillStyle='#dee6ff';
 for(let i=0;i<5700;i++){
  const [x,y]=points[Math.floor(rand()*points.length)],r=rand()**2.8*49;
  ctx.globalAlpha=rand()*.52;const s=.36+rand()*.99;
  ctx.fillRect(x+r*(rand()-.5),y+r*(rand()-.38),s,s);
 }
 ctx.globalAlpha=1;
 const [x,y]=points[rows.length?length-1:270];
 haze(ctx,x,y,Math.min(87,638-x,y-1),'101,134,237',.53);haze(ctx,x,y,27,'182,201,255',.79);haze(ctx,x,y,8,'255,255,255');
 return points;
}

async function pathCursor(host,path,topic,signal){
 const market=topic==='Markets',vertical=topic==='Tools'||topic==='Practice';
 const rows=market?(await daily('ACWI')).slice(-120):[];
 if(signal.aborted||market&&rows.length<2)return;
 const points=trace(path,topic,rows),last=points.length-1;
 const scene=host.closest('.portal-body'),links=[...scene.querySelectorAll('a')];
 const cursor=document.createElement('div');
 cursor.className='trace-dot';host.append(cursor);
 let position=market?last:last/2,goal=position,raf=0;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function draw(){
  const i=topic==='Workspace'?(Math.round(position)%last+last)%last:Math.round(position),[x,y]=points[i],r=path.getBoundingClientRect(),h=host.getBoundingClientRect();
  const scale=Math.min(r.width/640,r.height/440);
  cursor.style.left=(r.left-h.left+r.width/2+(x-320)*scale)+'px';
  cursor.style.top=(r.top-h.top+r.height/2+(y-220)*scale)+'px';
  cursor.classList.toggle('align-right',x>435);
  if(market){
   const text='ACWI · '+rows[i].date+' · $'+rows[i].rawClose.toFixed(2);
   cursor.textContent=text;
   path.setAttribute('aria-valuenow',i);path.setAttribute('aria-valuetext',text);
  }
 }
 let previous=0;
 function step(now){
  raf=0;
  const elapsed=previous?Math.min(80,now-previous):16.7;
  previous=now;
  if(Math.abs(goal-position)<.6||reduce.matches||market||document.body.classList.contains('lh-still'))position=goal;
  else position+=(goal-position)*-Math.expm1(-elapsed/84);
  draw();
  if(position!==goal)raf=requestAnimationFrame(step);else previous=0;
 }
 function seek(index){
  cursor.classList.add('active');goal=Math.max(0,Math.min(last,Math.round(index)));
  if(topic==='Workspace')position+=last*Math.round((goal-position)/last);
  if(!raf)raf=requestAnimationFrame(step);
 }
 function hide(){cursor.classList.remove('active');}
 function inspect(e){
  const r=path.getBoundingClientRect(),scale=Math.min(r.width/640,r.height/440);
  if(!scale)return;
  const x=(e.clientX-r.left-r.width/2)/scale+320,y=(e.clientY-r.top-r.height/2)/scale+220;
  if(market&&(x<0||x>640||y<0||y>440)){hide();return;}
  if(topic==='Workspace'){
   // Invert the projected ellipse to recover the angle under the pointer.
   const u=x-320,v=y-220;
   const angle=Math.atan2(78*u+247*v,92*u-28*v);
   const fraction=(angle/(Math.PI*2)+1)%1;
   seek(fraction*last);return;
  }
  seek(last*(vertical?(y-20)/400:(x-points[0][0])/(points[last][0]-points[0][0])));
 }
 scene.addEventListener('pointermove',inspect,{signal,passive:true});
 scene.addEventListener('pointerdown',inspect,{signal,passive:true});
 scene.addEventListener('pointerleave',hide,{signal});
 if(market){
  host.removeAttribute('aria-hidden');path.tabIndex=0;
  path.setAttribute('role','slider');path.setAttribute('aria-label','ACWI daily close in US dollars');
  path.setAttribute('aria-valuemin',0);path.setAttribute('aria-valuemax',last);draw();
  path.addEventListener('keydown',e=>{
   const k={ArrowLeft:goal-1,ArrowRight:goal+1,Home:0,End:last}[e.key];
   if(typeof k==='number'){e.preventDefault();seek(k);}
  },{signal});
  path.addEventListener('focus',()=>seek(goal),{signal});path.addEventListener('blur',hide,{signal});
 }else{
  scene.addEventListener('focusin',e=>{const i=links.indexOf(e.target);if(i>=0)seek(last*(i+.5)/links.length);},{signal});
 }
 const resize=new ResizeObserver(draw);resize.observe(path);
 signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);resize.disconnect();},{once:true});
}

export function chapterArt(host,topic,signal){
 if(topic==='Crypto'||topic==='Signals'){
  host.removeAttribute('aria-hidden');
  host.innerHTML='<div class="orb-earth"><canvas></canvas><button type="button" aria-pressed="false">City lights</button></div>';
  const globe=mountPlanet(host.firstChild,{longitude:topic==='Crypto'?70:-32,latitude:14,phase:-1.07,interactive:true},signal);
  const toggle=host.querySelector('button');
  toggle.addEventListener('click',()=>{
   const on=toggle.getAttribute('aria-pressed')!=='true';
   toggle.setAttribute('aria-pressed',String(on));globe?.setNight(on);
  },{signal});
  return;
 }
 const path=document.createElement('canvas'),body=document.createElement('canvas');
 body.className='planet-cap';path.className='light-trace';
 body.setAttribute('aria-hidden','true');
 host.append(path,body);pathCursor(host,path,topic,signal);
 const key=topic;
 if(!caps.has(key)){limb(body,key);caps.set(key,body);}
 else host.replaceChild(caps.get(key),body);
}

// About Longhand uses the same linked star points as the Research galaxy:
// pale cores, blue haze, and thin rgba(176,205,255) traces.
const ABOUT_FIELD=[[42,38],[96,72],[148,28],[210,54],[268,22],[332,48],[398,18],[456,62],[518,34],[574,78],[612,46],[28,128],[78,168],[124,214],[62,268],[118,318],[176,292],[188,348],[246,332],[304,356],[368,318],[424,348],[486,312],[542,338],[598,286],[622,214],[548,188],[492,142],[438,168],[372,128],[318,156],[256,118],[198,146],[154,98],[86,108],[36,198],[48,332],[132,42],[560,128],[600,352]];
const ABOUT_FIGURE=[
 {id:'meissa',x:248,y:46,r:2.1},
 {id:'bellatrix',x:292,y:92,r:2.6},
 {id:'betelgeuse',x:188,y:108,r:3.1},
 {id:'mintaka',x:268,y:168,r:2.3},
 {id:'alnilam',x:246,y:186,r:2.5},
 {id:'alnitak',x:224,y:204,r:2.4},
 {id:'saiph',x:198,y:292,r:2.7},
 {id:'rigel',x:304,y:308,r:3.2},
 {id:'hatysa',x:238,y:236,r:1.8},
 {id:'nair',x:232,y:258,r:1.6}
];
const ABOUT_LINKS=[['meissa','bellatrix'],['meissa','betelgeuse'],['bellatrix','mintaka'],['betelgeuse','alnitak'],['mintaka','alnilam'],['alnilam','alnitak'],['alnitak','saiph'],['mintaka','rigel'],['saiph','rigel'],['alnilam','hatysa'],['hatysa','nair']];
export function aboutConstellation(){
 const stars=Object.fromEntries(ABOUT_FIGURE.map(star=>[star.id,star]));
 const field=ABOUT_FIELD.map(([x,y],i)=>`<circle class="about-field-star" cx="${x}" cy="${y}" r="${i%7===0?1.15:.7}"/>`).join('');
 const links=ABOUT_LINKS.map(([a,b])=>`<line class="about-constellation-link" x1="${stars[a].x}" y1="${stars[a].y}" x2="${stars[b].x}" y2="${stars[b].y}"/>`).join('');
 const figure=ABOUT_FIGURE.map(star=>`<g class="about-constellation-star"><circle class="about-star-haze" cx="${star.x}" cy="${star.y}" r="${star.r*6.2}"/><circle class="about-star-core" cx="${star.x}" cy="${star.y}" r="${star.r}"/></g>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" role="img" aria-labelledby="about-constellation-title"><title id="about-constellation-title">A constellation of linked stars</title><defs><radialGradient id="about-star-haze" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#8cbaff" stop-opacity=".78"/><stop offset=".3" stop-color="#8cbaff" stop-opacity=".18"/><stop offset="1" stop-color="#8cbaff" stop-opacity="0"/></radialGradient></defs>${field}${links}${figure}</svg>`;
}
