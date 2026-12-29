// These illustrations are separate from price charts. No samples are used as quotes.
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
 const ctx=plate(bitmap,900,900,1.5),rand=sequence(1027);
 function orbit(r,a){
  return [450+405*r*Math.cos(a),450+405*r*Math.sin(a)];
 }
 const colors=['255,214,246','255,137,225','194,113,255','124,166,255','91,166,255'];
 haze(ctx,450,450,414,'56,33,103',.74);
 haze(ctx,450,450,209,'234,72,164',.75);
 for(let i=0;i<44000;i++){
  const r=rand()**.78,theta=arm(r,i%4)+(rand()+rand()+rand()-1.5)*(.39+.22*r);
  const [x,y]=orbit(r+(rand()+rand()-1)*.08,theta);
  const rgb=colors[Math.min(4,Math.floor(r*4.6+rand()*.6))];
  if(i%14===0)haze(ctx,x,y,8+rand()*41,rgb,.028);
  const size=.45+rand()**4*1.8,lum=(.19+rand()*.73)*(1-.84*r**4);
  ctx.fillStyle=`rgba(${rgb},${lum})`;ctx.fillRect(x,y,size,size);
  if(i%69===0)haze(ctx,x,y,3+rand()*13,rgb,lum);
  if(i%220===0)haze(ctx,x,y,5,'242,249,255',.94);
 }
 haze(ctx,450,450,60,'255,159,219');
 haze(ctx,450,450,27,'254,255,255');
 const points=reportPositions(links.length).map(([x,y],i)=>({a:links[i],x,y}));
 let zoom=1,angle=0,drag;
 const project=()=>{
  const c=Math.cos(angle)*zoom,s=Math.sin(angle)*zoom;
  bitmap.style.transform=`scaleY(.69) rotate(${angle}rad) scale(${zoom})`;
  for(const {a,x,y} of points){
   a.style.setProperty('--left',(50+x*c-y*s)+'%');
   a.style.setProperty('--top',(50+.69*(x*s+y*c))+'%');
  }
 };
 project();
 field.onpointerdown=e=>{
  if(e.target.closest('a,button')||e.button!==0)return;
  drag={x:e.clientX,angle};field.setPointerCapture(e.pointerId);
 };
 field.onpointermove=e=>{
  if(!drag||!field.hasPointerCapture(e.pointerId))return;
  angle=drag.angle+(e.clientX-drag.x)*.007;project();
 };
 field.onlostpointercapture=()=>{drag=null;};
 const bar=document.createElement('div');
 bar.className='disc-controls';
 bar.innerHTML='<button type="button" aria-label="Rotate left">↶</button><button type="button" aria-label="Rotate right">↷</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Zoom in">+</button>';
 field.append(bar);
 const controls=[...bar.children];
 controls.forEach((b,i)=>b.onclick=()=>{
  if(i<2)angle+=i?.32:-.32;
  else zoom=Math.max(.72,Math.min(1.1,zoom+(i===2?-.1:.1)));
  controls[2].disabled=zoom<=.72;controls[3].disabled=zoom>=1.1;
  project();
 });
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
 const hue=top?[204,202,201]:left?[249,132,99]:[222,201,175];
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
function trace(canvas,topic){
 const ctx=plate(canvas,640,440),rand=sequence(5757);
 const anchors=[.02,.12,.14,.27,.25,.5,.43,.58,.52,.31,.39,.36,.48,.59,.52,.72,.68,.76,.7,.81,.83,.97];
 const curve=t=>{
  if(topic==='Research')return [20+600*t,338-268*Math.exp(-((t-.5)**2)*31)];
  if(topic==='Tools'||topic==='Practice')return [96+423*(2*t-1)**2,20+400*t];
  if(topic==='Workspace')return [25+590*t,325-260*t*t];
  const u=t*(anchors.length-1),n=Math.floor(u);
  const y=anchors[n]+(u-n)*((anchors[n+1]??1)-anchors[n]);
  return [38+558*t,376-316*y+5*Math.sin(t*170)+2.2*Math.sin(t*367)+rand()*4.7];
 };
 const points=Array.from({length:541},(_,i)=>curve(i/540));
 const path=new Path2D();points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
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
 const [x,y]=points[topic==='Markets'?540:270];
 haze(ctx,x,y,Math.min(87,638-x,y-1),'101,134,237',.53);haze(ctx,x,y,27,'182,201,255',.79);haze(ctx,x,y,8,'255,255,255');
}

export function chapterArt(host,topic,signal){
 if(topic==='Crypto'||topic==='Signals'){
  host.innerHTML='<div class="orb-earth"><canvas></canvas></div>';
  mountPlanet(host.firstChild,{longitude:topic==='Crypto'?70:-32,latitude:14,phase:-1.07},signal);
  return;
 }
 const path=document.createElement('canvas'),body=document.createElement('canvas');
 body.className='planet-cap';path.className='light-trace';
 host.append(path,body);trace(path,topic);
 const key=topic==='Practice'?'Tools':topic==='Workspace'?'Markets':topic;
 if(!caps.has(key)){limb(body,key);caps.set(key,body);}
 else host.replaceChild(caps.get(key),body);
}
