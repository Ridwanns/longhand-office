import {quill} from './quill-points.js';

// Coordinates in model space. All artwork is decorative and independent of observations.
const tau=2*Math.PI;
export function particleShapes(){
 const xyz=atob(quill),count=xyz.length/3;
 const points=()=>new Float32Array(xyz.length);
 const Research=points(),Markets=points(),Tools=points(),Workspace=points(),Macro=points(),Portfolio=points();
 for(let i=0;i<count;i++){
  const j=i*3;
  for(let k=0;k<3;k++)Research[j+k]=(xyz.charCodeAt(j+k)-128)/126;
  const u=i%109/108,v=Math.floor(i/109)/57;
  // Pleated wave with a curling edge.
  const x=(u-.5)*1.8;
  Markets[j]=x;
  Markets[j+1]=.32*Math.sin(x*5+v*1.8)+.38*(v-.5)+.08*Math.sin(10*x);
  Markets[j+2]=(v-.5)*.92;
  // A trefoil winds around three intersecting planes.
  const a=tau*((i%218)/218),b=tau*Math.floor(i/218)/29,r=.48+.20*Math.cos(3*a)+.065*Math.cos(b);
  Tools[j]=r*Math.cos(2*a);
  Tools[j+1]=r*Math.sin(2*a);
  Tools[j+2]=.26*Math.sin(3*a)+.084*Math.sin(b);
  // An open ledger. Paired leaves share a spine, with separate curved fore-edges.
  const side=i%2?1:-1,leaf=Math.floor(i/2)%5;
  const span=Math.floor(i/10)%31/30,along=Math.floor(i/310)/20-.5;
  const rise=span*(.06+.10*leaf)+.105*Math.sin(Math.PI*span);
  Workspace[j]=side*span*(.93-.052*leaf)+along*.21;
  Workspace[j+1]=rise+along*.56-.21;
  Workspace[j+2]=along*.93+span*.12;
  // Latitude rings on a tilted axis, with a separate equatorial orbit.
  const orbit=i%29<3,latitude=orbit?0:Math.PI*(Math.floor(i/218)/28-.5);
  const radius=orbit ? .98 : .64*Math.cos(latitude);
  const gx=radius*Math.cos(a),gy=orbit?0:.64*Math.sin(latitude);
  Macro[j]=gx*.94-gy*.34;
  Macro[j+1]=gy*.94+gx*.34;
  Macro[j+2]=radius*Math.sin(a);
  // A half twist exposes the inside edge of the band.
  const band=(v-.5)*.39,loop=.69+band*Math.cos(a/2);
  Portfolio[j]=loop*Math.cos(a);
  Portfolio[j+1]=.72*loop*Math.sin(a)+band*Math.sin(a/2)+.18*Math.cos(a);
  Portfolio[j+2]=.56*loop*Math.sin(a);
 }
 return {Research,Markets,Tools,Workspace,Macro,Portfolio};
}

// Share immutable XYZ buffers. Only the Explore morph needs mutable copies.
let models;
export function mountSwarm(nav,room){
 const frame=nav.querySelector(room?'.lh-room-art':'.lh-sculpture'),canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx)return;
 const shapes=models??=particleShapes(),count=shapes.Research.length/3;
 const current=room?null:shapes.Research.slice(),origin=current?.slice();
 let target=shapes[room||'Research'],progress=1,elapsed=0,tick=0,id=0,seen=false,disposed=false;
 let w=0,h=0,pixel=1,brass,ink,tilt=0,pitch=0;
 let pointer=null,nextDraw=0,scrollTop=0,activeUntil=0;
 const onScroll=()=>{
  scrollTop=window.scrollY;
  activeUntil=performance.now()+400;
 };
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const paused=()=>reduce.matches||document.body.classList.contains('lh-still');
 const colors=()=>{
  const style=getComputedStyle(frame);
  brass=style.getPropertyValue('--cc-brass').trim();
  ink=getComputedStyle(nav.querySelector(room?'h1':'.lh-links a')).color;
 };
 const stretch=room==='Markets'?1.7:1;
 const unit=()=>Math.min(w*.46/stretch,h*(room==='Markets' ? .65 : .58));
 // A graduated brass limb frames the sculpture. Its two half orbits pass
 // behind and in front of the particles, sharing their clock and tilt.
 function limb(front){
  const r=Math.min(w*.31,h*.47);
  if(r<18)return;
  const angle=(room==='Markets' ? .12 : room==='Workspace' ? -.08 : -.28)+tilt*.24;
  const a=Math.min(w*.46,r*1.68),b=r*(.31+.13*Math.sin(elapsed*.26+pitch));
  ctx.save();
  ctx.translate(w/2,h/2);
  ctx.rotate(angle);
  ctx.strokeStyle=ctx.fillStyle=brass;
  if(!front){
   ctx.globalAlpha=.28;
   ctx.lineWidth=.75;
   ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.stroke();
   ctx.setLineDash([1,Math.PI*r*.955/24-1]);
   ctx.lineWidth=3;
   ctx.beginPath();ctx.arc(0,0,r*.955,0,2*Math.PI);ctx.stroke();
   ctx.setLineDash([]);
  }
  ctx.globalAlpha=front ? .51 : .32;
  ctx.lineWidth=.85;
  ctx.beginPath();ctx.ellipse(0,0,a,b,0,front?0:Math.PI,front?Math.PI:2*Math.PI);ctx.stroke();
  const phase=elapsed*.32+.42;
  if((Math.sin(phase)>=0)===front){
   ctx.translate(a*Math.cos(phase),b*Math.sin(phase));
   ctx.globalAlpha=.96;
   ctx.beginPath();ctx.arc(0,0,Math.min(3,r*.045),0,Math.PI*2);ctx.fill();
   ctx.globalAlpha=.28;
   ctx.beginPath();ctx.arc(0,0,Math.min(7,r*.09),0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
 }
 // A travelling glint follows the projected edge of each personal object.
 // These curves use the same camera and time as the corresponding particles.
 function edgeLight(scale,cy,sy,cx,sx){
  if(room!=='Portfolio'&&room!=='Workspace'&&room!=='Research')return;
  const book=room==='Workspace',band=room==='Portfolio';
  const path=(t,k)=>{
   if(band){
    const a=t*tau*2,r=.69+k*.195*Math.cos(a/2);
    return [r*Math.cos(a),.72*r*Math.sin(a)+k*.195*Math.sin(a/2)+.18*Math.cos(a),.56*r*Math.sin(a)];
   }
   if(book){
    const span=Math.abs(2*t-1),x=(2*t-1)*(.93-.052*k)-.105,z=-.465+span*.12;
    return [x,span*(.06+.10*k)+.105*Math.sin(Math.PI*span)-.49+.058*Math.abs(x)*Math.sin(elapsed*1.45+k*.72+z),z];
   }
   // Trace the spine along the centre of the feather.
   return [-.83+1.63*t,-.62+1.21*t+.175*Math.sin(Math.PI*t)+.035*Math.sin(tau*t),.018+.13*Math.sin(Math.PI*t)];
  };
  const project=([x,y,z])=>{
   const d=z*cy-x*sy,zoom=scale*3.6/(3.6-d*cx-y*sx);
   return [w*.5+(x*cy+z*sy)*zoom,h*.5-(y*cx-d*sx)*zoom];
  };
  ctx.save();
  ctx.strokeStyle=ctx.fillStyle=brass;
  const pos=.5-.49*Math.cos(elapsed*.58+(band?1.46:book?2.1:.32));
  for(const k of book?[0,1,2,3,4]:[1]){
   ctx.beginPath();
   for(let j=0;j<=144;j++)ctx.lineTo(...project(path(j/144,k)));
   ctx.lineWidth=w<220?.65:1;
   ctx.globalAlpha=book?.56:.74;
   ctx.stroke();
  }
  const [x,y]=project(path(pos,book?4:1)),size=Math.max(7,scale*.22);
  const glow=ctx.createRadialGradient(x,y,0,x,y,size);
  glow.addColorStop(0,brass);glow.addColorStop(1,'transparent');
  ctx.globalAlpha=.48;ctx.fillStyle=glow;
  ctx.fillRect(x-size,y-size,size*2,size*2);
  ctx.fillStyle=ink;ctx.globalAlpha=1;
  ctx.beginPath();ctx.arc(x,y,Math.max(1,size*.07),0,tau);ctx.fill();
  ctx.restore();
 }
 function draw(dt){
  if(!w||!h)return;
  const still=reduce.matches;
  elapsed+=dt;
  const morphing=progress<1;
  progress=still?1:Math.min(1,progress+dt/1.18);
  if(morphing&&progress===1)current.set(target);
  const settle=1-Math.exp(-dt*6);
  tilt+=((pointer?.x||0)*.46-tilt)*settle;
  // Let the sculpture turn as the reader leaves the masthead, on its existing clock.
  const turn=still?0:Math.min(1,Math.max(0,scrollTop)/(2*h));
  pitch+=((pointer?.y||0)*.33+turn*(room==='Markets'?-.22:.32)-pitch)*settle;
  const yaw=tilt+.24*Math.sin(elapsed*.68),angle=pitch+.22*Math.cos(elapsed*.52);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(angle),sx=Math.sin(angle);
  const scale=unit();
  ctx.clearRect(0,0,w,h);
  limb(false);
  const small=room?w<170:w<300;
  for(let layer=0;layer<4;layer++){
   ctx.fillStyle=layer===3?ink:brass;
   ctx.globalAlpha=[.33,.62,.93,.76][layer];
   ctx.beginPath();
   for(let i=layer;i<count;i+=small?8:4){
    const j=i*3,seed=i*2.399963;
    let x=target[j],y=target[j+1],z=target[j+2];
    if(progress<1){
     const t=Math.max(0,Math.min(1,(progress-.18*(i%41)/41)/.82)),ease=t*t*(3-2*t);
     const scatter=.34*4*ease*(1-ease);
     x=origin[j]+(x-origin[j])*ease+scatter*Math.sin(seed+elapsed*2);
     y=origin[j+1]+(y-origin[j+1])*ease+scatter*Math.cos(seed*1.37+elapsed*2);
     z=origin[j+2]+(z-origin[j+2])*ease+scatter*Math.sin(seed*3);
     current[j]=x;current[j+1]=y;current[j+2]=z;
    }
    if(i%23===0){
     const float=.055*(1+Math.sin(seed+elapsed*1.5));
     x+=float*Math.cos(seed);y+=float*Math.sin(seed);
    }
    if(room==='Workspace'||target===shapes.Workspace){
     // Lift just the free edges. The binding stays fixed.
     const leaf=Math.floor(i/2)%5;
     y+=progress*.058*Math.abs(x)*Math.sin(elapsed*1.45+leaf*.72+z);
    }
    if(room==='Markets')y+=.082*Math.sin(4*x+elapsed*1.65+z);
    const depth=z*cy-x*sy,rotY=y*cx-depth*sx,rotZ=depth*cx+y*sx;
    const perspective=3.6/(3.6-rotZ);
    let px=(x*cy+z*sy)*perspective,py=rotY*perspective;
    if(pointer){
     const dx=px-pointer.x,dy=py-pointer.y,d2=dx*dx+dy*dy;
     if(d2<.075){
      const force=(1-d2/.075)**2;
      px+=force*(dx*.95+dy*.66);py+=force*(dy*.95-dx*.66);
     }
    }
    const size=(.004*scale+.48)*perspective*(i%13===0?1.65:1);
    ctx.rect(w*.5+px*scale*stretch,h*.5-py*scale,size,size);
   }
   ctx.fill();
  }
  edgeLight(scale,cy,sy,cx,sx);
  limb(true);
 }
 function loop(now){
  id=0;
  if(!nav.isConnected)return dispose();
  if(!seen||document.hidden||paused())return;
  // Follow input at 60 Hz, carrying fractional frame time on high refresh displays.
  const interval=1000/(pointer||now<activeUntil||progress<1?60:30);
  if(!tick||now+.5>=nextDraw){
   nextDraw=(!tick||now-nextDraw>interval?now:nextDraw)+interval;
   draw(tick?Math.min(.06,(now-tick)/1000):0);tick=now;
  }
  id=requestAnimationFrame(loop);
 }
 function sync(){
  cancelAnimationFrame(id);id=0;tick=0;
  if(!nav.isConnected)return dispose();
  if(!seen||document.hidden)return;
  colors();
  if(reduce.matches){pointer=null;tilt=pitch=0;elapsed=0;}
  if(paused())draw(0);
  else id=requestAnimationFrame(loop);
 }
 function resize(){
  const width=frame.clientWidth,height=frame.clientHeight;
  if(w===width&&h===height&&pixel===Math.min(2,window.devicePixelRatio||1))return;
  w=width;h=height;
  pixel=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);
  ctx.setTransform(pixel,0,0,pixel,0,0);sync();
 }
 function change(){
  const next=shapes[nav.querySelector('.lh-topics [aria-pressed=true]').textContent];
  if(next===target)return;
  origin.set(current);target=next;progress=paused()?1:0;
  if(progress===1)current.set(target);
  sync();
 }
 if(paused())progress=1;
 const listeners=new AbortController(),options={signal:listeners.signal};
 window.addEventListener('scroll',onScroll,{...options,passive:true});
 const size=new ResizeObserver(resize);
 const visible=new IntersectionObserver(entries=>{seen=entries.at(-1).isIntersecting;if(seen)onScroll();sync();});
 const theme=new MutationObserver(sync);
 const topics=new MutationObserver(change);
 const detach=new MutationObserver(()=>{if(!nav.isConnected)dispose();});
 function dispose(){
  if(disposed)return;
  disposed=true;cancelAnimationFrame(id);listeners.abort();
  for(const observer of [size,visible,theme,topics,detach])observer.disconnect();
  canvas.remove();
 }
 canvas.setAttribute('aria-hidden','true');
 frame.append(canvas);
 size.observe(frame);visible.observe(frame);
 theme.observe(document.body,{attributes:true,attributeFilter:['class']});
 theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 if(!room)topics.observe(nav.querySelector('.lh-topics'),{attributes:true,subtree:true,attributeFilter:['aria-pressed']});
 detach.observe(document.querySelector('#main'),{childList:true,subtree:true});
 document.addEventListener('visibilitychange',sync,options);
 reduce.addEventListener('change',sync,options);
 canvas.addEventListener('pointermove',e=>{
  if(paused())return;
  const box=canvas.getBoundingClientRect(),scale=unit();
  pointer={x:(e.clientX-box.left-w/2)/(scale*stretch),y:(h/2-e.clientY+box.top)/scale};
 },options);
 const release=()=>{pointer=null;activeUntil=performance.now()+400;};
 canvas.addEventListener('pointerleave',release,options);
 canvas.addEventListener('pointercancel',release,options);
 canvas.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')release();},options);
}
