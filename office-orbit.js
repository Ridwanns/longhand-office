// A satellite vista drawn with the same Three.js camera as the Office sky.
// Natural Earth coordinates become a rotating sphere, never a flat map transform.
import {Matrix4} from './three-camera.js';
import {skyCamera} from './office-sky.js';
import {MAP_COUNTRIES} from './macro-map-data.js';

let earth;
function geography(){
 if(earth)return earth;
 const map=document.createElement('canvas');
 map.width=1000;map.height=500;
 const c=map.getContext('2d',{willReadFrequently:true});
 for(const country of MAP_COUNTRIES)c.fill(new Path2D(country.d),'evenodd');
 const rgba=c.getImageData(0,0,1000,500).data;
 const land=[];
 // Fibonacci lattice keeps the surface density even at both poles.
 for(let i=0,n=48000;i<n;i++){
  const y=1-(i+.5)*2/n,t=i*2.399963229728653%(Math.PI*2)-Math.PI;
  const lat=Math.asin(y),r=Math.sqrt(1-y*y);
  const u=Math.floor(500+t*500/Math.PI),v=Math.floor(250-lat*500/Math.PI);
  if(rgba[4*(u+1000*v)+3]>110)land.push(Math.sin(t)*r,y,Math.cos(t)*r);
 }
 return earth=Float32Array.from(land);
}
function apply(m,x,y,z,out){
 const w=m[3]*x+m[7]*y+m[11]*z+m[15]||1;
 out[0]=(m[0]*x+m[4]*y+m[8]*z+m[12])/w;
 out[1]=(m[1]*x+m[5]*y+m[9]*z+m[13])/w;
 out[2]=(m[2]*x+m[6]*y+m[10]*z+m[14])/w;
}
function halo(ctx,x,y,r,color,opacity){
 const light=ctx.createRadialGradient(x,y,0,x,y,r);
 light.addColorStop(0,color);light.addColorStop(1,'transparent');
 ctx.globalAlpha=opacity;ctx.fillStyle=light;ctx.fillRect(x-r,y-r,2*r,2*r);
}
export function mountOrbit(host,signal){
 if(signal.aborted||!host.isConnected)return;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return;
 canvas.className='lh-orbit';canvas.setAttribute('aria-hidden','true');
 host.prepend(canvas);
 const relief=new Image(),moon=document.createElement('canvas');
 // Map the Blender relief to the same brass highlights and ink shadows as Earth.
 relief.addEventListener('load',()=>{
  moon.width=relief.naturalWidth;moon.height=relief.naturalHeight;
  const pigment=moon.getContext('2d');
  pigment.drawImage(relief,0,0);
  const frame=pigment.getImageData(0,0,moon.width,moon.height),pixels=frame.data;
  for(let i=0;i<pixels.length;i+=4){
   const l=pixels[i]/255;
   pixels[i]=26+253*l;pixels[i+1]=21+208*l;pixels[i+2]=14+134*l;
  }
  pigment.putImageData(frame,0,0);sync();
 },{once:true,signal});
 relief.src=new URL('./lunar-relief.webp',import.meta.url).href;
 const camera=skyCamera(1),model=new Matrix4(),view=new Matrix4(),tilt=new Matrix4();
 camera.position.z=6;camera.updateMatrixWorld();
 const land=geography();
 const moving=matchMedia('(prefers-reduced-motion: reduce)');
 const still=()=>moving.matches||document.body.classList.contains('lh-still')||Boolean(document.querySelector('dialog[open]')&&!document.querySelector('dialog[open]').contains(canvas));
 let frame=0,last=0,time=0,inside=false,w=0,h=0,aim=0,sway=0;
 const stars=Array.from({length:425},(_,i)=>[(i*.7548776662)%1,(i*.569840296)%1,.4+.6*Math.sin(i*136.211)**2]);
 function draw(){
  if(!w||!h)return;
  const dark=document.documentElement.dataset.theme==='dark';
  const light=dark?'#ffdf9d':'#af7d32';
  ctx.clearRect(0,0,w,h);
  const small=w<730,wide=w>950;
  const radius=Math.min(w*(small?.49:.275),h*(small?.96:1.29));
  const cx=w*(small?.85:wide?.775:.813)+sway*5,cy=h*(small?1.34:1.43);
  const glowX=cx-radius*.42,glowY=cy-radius*.907;
  ctx.fillStyle=dark?'#fff7dc':'#775323';
  stars.forEach(([u,t,k],i)=>{
   ctx.globalAlpha=k*(dark?.65:.24)*Math.min(1,u*2)*(.76+.24*Math.sin(i+time*.9));
   ctx.fillRect(w*u,h*t,k*1.55,k*1.55);
  });
  halo(ctx,glowX,glowY,radius*.9,light,dark?.36:.15);
  ctx.globalAlpha=1;
  const surface=ctx.createRadialGradient(glowX,glowY,0,glowX,glowY,radius*1.7);
  for(const [p,c] of (dark?[[0,'#8a7146'],[.09,'#393023'],[.4,'#141618'],[1,'#060709']]:[[0,'#f9ecce'],[.12,'#cbb68f'],[.54,'#dad5c8'],[1,'#eeeae2']]))surface.addColorStop(p,c);
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);
  ctx.fillStyle=surface;ctx.fill();ctx.clip();
  model.makeRotationY(-1.9+time*.035+sway*.08);
  tilt.makeRotationX(.64).multiply(model);
  model.makeRotationZ(-.34).multiply(tilt);
  view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const scale=radius*Math.sqrt(35)/2;
  ctx.fillStyle=dark?'#ffe6ae':'#4e3518';
  const buckets=Array.from({length:256},()=>null),m=model.elements,p=view.elements,modelPt=[0,0,0],viewPt=[0,0,0];
  for(let i=0;i<land.length;i+=3){
   apply(m,land[i],land[i+1],land[i+2],modelPt);
   const vx=modelPt[0],vy=modelPt[1],vz=modelPt[2];
   if(vz<1/6||cy-vy*radius*1.18>h+3)continue;
   const lightLevel=Math.max(0,-vx*.48+vy*.73-vz*.12);
   const size=Math.max(.92,radius*.0071)*(.58+vz*.56);
   apply(p,vx,vy,vz,viewPt);
   const alpha=Math.round(255*((dark?.34:.48)+.58*lightLevel));
   (buckets[alpha]??=[]).push(cx+viewPt[0]*scale,cy-viewPt[1]*scale,size);
  }
  for(let alpha=1;alpha<256;alpha++){
   const batch=buckets[alpha];
   if(!batch)continue;
   ctx.globalAlpha=alpha/255;ctx.beginPath();
   for(let i=0;i<batch.length;i+=3)ctx.rect(batch[i],batch[i+1],batch[i+2],batch[i+2]);
   ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle=light;ctx.globalAlpha=dark?.88:.72;ctx.lineWidth=dark?1.05:.95;
  ctx.beginPath();ctx.arc(cx,cy,radius,Math.PI,2*Math.PI);ctx.stroke();
  // A shallow inclined orbit passes behind the Moon.
  ctx.globalAlpha=.26;ctx.lineWidth=.65;ctx.beginPath();
  ctx.ellipse(cx,cy-radius*.43,radius*1.53,radius*.56,-.32,Math.PI*.92,Math.PI*1.99);
  ctx.stroke();
  const mx=cx+radius*((small?-.93:.63)+.05*Math.sin(.083*time))-sway*11,my=cy-radius*((small?.78:.96)+.025*Math.cos(.083*time));
  const diam=radius*(small?.25:.216);
  if(relief.naturalWidth&&moon.width===relief.naturalWidth){
   halo(ctx,mx,my,diam*.8,light,.17);
   ctx.globalAlpha=1;ctx.drawImage(moon,mx-diam/2,my-diam/2,diam,diam);
  }
  if(dark){
   ctx.globalCompositeOperation='lighter';
   halo(ctx,glowX,glowY,radius*.24,'#edac58',.48);
   halo(ctx,glowX,glowY,12,'#fffbeb',.94);
   ctx.save();ctx.translate(glowX,glowY);ctx.rotate(-.43);ctx.scale(1,.023);
   halo(ctx,0,0,radius*.39,'#fff4d8',.83);ctx.restore();
   ctx.globalCompositeOperation='source-over';
  }
  ctx.globalAlpha=1;
 }
 function animate(now){
  if(still()||!inside||document.hidden||signal.aborted){frame=0;return}
  if(now-last>=1000/24){
   const dt=Math.min(.1,(now-last)/1000);
   last=now;time+=dt;sway+=(aim-sway)*(1-Math.exp(-dt*3.5));draw();
  }
  frame=requestAnimationFrame(animate);
 }
 function sync(){
  cancelAnimationFrame(frame);
  if(!inside||document.hidden||signal.aborted)return;
  draw();
  if(!still()){last=performance.now();frame=requestAnimationFrame(animate)}
 }
 const size=new ResizeObserver(()=>{
  const ratio=Math.min(devicePixelRatio,1.6);
  w=canvas.clientWidth;h=canvas.clientHeight;
  canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(h*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);sync();
 });
 const visible=new IntersectionObserver(([entry])=>{inside=entry.isIntersecting;sync()});
 const style=new MutationObserver(sync);
 size.observe(canvas);visible.observe(canvas);
 style.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 style.observe(document.body,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync,{signal});
 moving.addEventListener('change',sync,{signal});
 for(const type of ['toggle','close'])document.addEventListener(type,sync,{capture:true,signal});
 host.addEventListener('pointermove',e=>{aim=e.clientX/innerWidth-.5},{passive:true,signal});
 signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);size.disconnect();visible.disconnect();style.disconnect();canvas.remove()},{once:true});
}
