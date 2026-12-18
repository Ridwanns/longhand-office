import {PerspectiveCamera,Matrix4,Vector3} from './three-camera.js';

// Independent of the financial charts. Camera space is ten units high at z=0.
export function skyCamera(aspect){
 const camera=new PerspectiveCamera(2*Math.atan(.5)*180/Math.PI,aspect,.1,50);
 camera.position.z=10;
 camera.updateMatrixWorld();
 return camera;
}

// Slow exponential tracking, invariant to the display refresh rate.
export function trackSky(current,goal,dt){
 return current+(goal-current)*-Math.expm1(-5.4*dt);
}

// The horizon changes inclination between rooms without restarting the sky.
export function skyBearing(route){
 const room=route.replace(/^#/,'').split('/')[0];
 switch(room){
  case 'macro':return -.085;
  case 'markets':case 'market':return .095;
  case 'quant':return -.045;
  case 'portfolio':case 'portfolios':case 'decisions':case 'theses':return .055;
  case 'records':case 'library':case 'data-sources':return -.115;
  default:return 0;
 }
}

export function mountSky(){
 if(document.getElementById('office-sky'))return;
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx)return;
 canvas.id='office-sky';
 canvas.setAttribute('aria-hidden','true');
 document.body.prepend(canvas);
 const camera=skyCamera(1),view=new Matrix4(),point=new Vector3();
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const opaque=matchMedia('(prefers-reduced-transparency: reduce)');
 const stars=Array.from({length:640},(_,i)=>({
  u:(i*.754877666)%1,v:(i*.569840291)%1,z:(i*.438579)%1*5-3,
  size:i%31===0?1.7:i%5===0?1:.58
 }));
 let w=0,h=0,x=0,y=0,aimX=0,aimY=0,scroll=0,time=0,last=0,raf=0;
 let bearing=skyBearing(location.hash),destination=bearing;
 let brass,ink,nextPaint=0,activeUntil=0;
 const wake=()=>{activeUntil=performance.now()+650};
 // Reading scrollY on every frame forces layout during route changes.
 let offset=window.scrollY;
 window.addEventListener('scroll',()=>{offset=window.scrollY;wake()},{passive:true});
 // Cache the soft light on a small surface instead of shading the viewport each frame.
 const light=document.createElement('canvas');
 light.width=light.height=320;
 const soft=light.getContext('2d');
 // A small reusable engraving of a planet's lit edge. The offscreen cache
 // changes with the ink, not with pointer movement or the market feed.
 const plate=document.createElement('canvas');
 plate.width=1024;plate.height=440;
 const etch=plate.getContext('2d');
 let plateColor;
 function engrave(){
  if(plateColor===brass)return;
  plateColor=brass;
  etch.clearRect(0,0,1024,440);
  etch.save();
  etch.translate(512,776);
  const halo=etch.createRadialGradient(0,0,414,0,0,750);
  for(const [stop,alpha] of [[0,0],[.48,.07],[.66,.22],[.7,.7],[.71,.33],[.8,.05],[1,0]]){
   halo.addColorStop(stop,brass+Math.round(alpha*255).toString(16).padStart(2,'0'));
  }
  etch.fillStyle=halo;etch.fillRect(-512,-776,1024,440);
  etch.strokeStyle=brass;
  for(let i=0;i<36;i++){
   etch.globalAlpha=i===0 ? .86 : .26*(1-i/36);
   etch.lineWidth=i===0?1.6:.8;
   etch.beginPath();etch.arc(0,0,650-i*(2+i*.09),-2.5,-.6);etch.stroke();
  }
  etch.restore();
  const fade=etch.createRadialGradient(512,150,20,512,150,480);
  fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');
  etch.globalCompositeOperation='destination-in';
  etch.fillStyle=fade;etch.fillRect(0,0,1024,440);
  etch.globalCompositeOperation='source-over';
 }
 const paused=()=>document.body.classList.contains('lh-still');
 function paint(){
  const span=camera.aspect*5;
  camera.position.set(.46*x*Math.min(1,camera.aspect)+.08*Math.sin(time*.18),-.35*y+scroll*.46,10+.12*Math.sin(time*.24));
  camera.lookAt(.17*x*Math.min(1,camera.aspect),-.13*y+scroll*.19,0);
  camera.rotateZ(bearing);
  camera.updateMatrixWorld();
  view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  ctx.clearRect(0,0,w,h);
  const r=Math.max(w,h)*.48;
  ctx.globalAlpha=.05;
  ctx.drawImage(light,w*(.72+x*.09)-r,h*(.09+y*.09)-r,2*r,2*r);
  // Stars are distributed over several depth planes. Wrap only beyond the viewport.
  for(let i=0;i<(w<600?300:stars.length);i++){
   const s=stars[i],depth=1-s.z*.1;
   const v=(s.v+time*.002+scroll*.032)%1;
   point.set((s.u-.5)*2.55*span*depth,(.5-v)*12.4*depth,s.z).applyMatrix4(view);
   const a=(point.x+1)*w*.5,b=(1-point.y)*h*.5;
   if(a<-2||a>w||b<-2||b>h)continue;
   ctx.globalAlpha=(.28+.15*Math.sin(i+time*.86))*(s.size>1?1.45:1);
   ctx.fillStyle=i%3?brass:ink;
   ctx.fillRect(a,b,s.size,s.size);
  }
  const width=Math.min(w*1.12,1280);
  ctx.save();
  ctx.translate(w*.83+x*12,Math.min(h*.22,172)+y*12-scroll*100);
  ctx.rotate(-.34+bearing*2);
  ctx.globalAlpha=(w<600 ? .16 : .32)*Math.max(0,1-scroll*2);
  if(ctx.globalAlpha>0)ctx.drawImage(plate,-width/2,-width*.17,width,width*440/1024);
  ctx.restore();
  // Curves traverse the entire field, including the masthead. Slowly changing
  // inclination moves the near rim against the more distant meridians.
  const lines=w<600?9:15;
  ctx.strokeStyle=brass;ctx.fillStyle=brass;
  const segments=Math.min(100,Math.max(48,Math.ceil(w/14)));
  for(let i=0;i<lines;i++){
   const f=i/(lines-1),outer=i%4===0;
   const phase=.13*time+f*1.7+scroll*.4;
   const bend=Math.sin(phase)*.063+x*.04;
   const slope=.48+.18*f+.075*y;
   const orbit=t=>{
    const z=1.45*Math.sin(3.3*t+f*.94+phase*.42)-.58;
    const height=.06+f*.56+slope*t+.19*Math.sin(t*3.3+f*1.3+bend)+bend;
    return point.set(t*span,height*5-scroll*.39,z).applyMatrix4(view);
   };
   ctx.beginPath();
   for(let j=0;j<=segments;j++){
    const p=orbit(j/segments*2.8-1.4);
    ctx.lineTo((1+p.x)*w*.5,(1-p.y)*h*.5);
   }
   ctx.globalAlpha=outer ? .135 : .052;
   ctx.lineWidth=outer ? .9 : .7;
   ctx.stroke();
   if(!outer)continue;
   for(let k=0;k<8;k++){
    const t=((k/8+i*.36+time*.015)%1-.5)*2.8;
    const p=orbit(t),a=(1+p.x)*w*.5,b=(1-p.y)*h*.5;
    const big=k%4===0;
    ctx.globalAlpha=big ? .5 : .36;
    ctx.beginPath();ctx.arc(a,b,big?2.25:1,0,2*Math.PI);
    if(big){
     ctx.stroke();
     // The glint runs along the projected curve, never across the chart data.
     const tail=orbit(t-.045);
     const tx=(1+tail.x)*w*.5,ty=(1-tail.y)*h*.5;
     const trail=ctx.createLinearGradient(tx,ty,a,b);
     trail.addColorStop(0,'transparent');trail.addColorStop(1,brass);
     ctx.strokeStyle=trail;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(a,b);ctx.stroke();
     ctx.strokeStyle=brass;
    }else ctx.fill();
   }
  }
 }
 function frame(now){
  raf=0;
  if(document.hidden||paused()||reduce.matches||opaque.matches||!canvas.isConnected)return;
  const dt=last?Math.min(.08,(now-last)/1000):0;
  // Keep the idle cadence. During direct interaction, use elapsed-time
  // deadlines so 90/120/165 Hz displays don't quantize the rate to 30 Hz.
  const interval=now<activeUntil?1000/60:1000/32;
  if(!last||now+.6>=nextPaint){
   nextPaint=(!last||now-nextPaint>interval?now:nextPaint)+interval;
   x=trackSky(x,aimX,dt);y=trackSky(y,aimY,dt);
   scroll=trackSky(scroll,Math.log1p(Math.max(0,offset)/h),dt);
   bearing=trackSky(bearing,destination,dt*.57);
   time+=dt;last=now;paint();
  }
  raf=requestAnimationFrame(frame);
 }
 function sync(){
  cancelAnimationFrame(raf);raf=0;last=0;
  if(document.hidden||opaque.matches)return;
  const style=getComputedStyle(document.body);
  brass=style.getPropertyValue('--cc-brass').trim();
  ink=style.getPropertyValue('--cc-ink').trim();
  if(!brass||!ink)return;
  engrave();
  const glow=soft.createRadialGradient(160,160,0,160,160,160);
  glow.addColorStop(0,brass);glow.addColorStop(1,'transparent');
  soft.clearRect(0,0,320,320);soft.fillStyle=glow;soft.fillRect(0,0,320,320);
  if(reduce.matches){
   bearing=destination;
   x=y=aimX=aimY=scroll=time=0;
  }
  paint();
  if(!reduce.matches&&!paused())raf=requestAnimationFrame(frame);
 }
 function resize(){
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
  const ratio=Math.min(devicePixelRatio||1,1.5,Math.sqrt(2800000/(width*height)));
  if(w===width&&h===height&&canvas.width===Math.round(w*ratio)&&canvas.height===Math.round(h*ratio)){
   return;
  }
  w=width;h=height;
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  camera.aspect=w/h;camera.updateProjectionMatrix();sync();
 }
 window.addEventListener('hashchange',()=>{
  wake();destination=skyBearing(location.hash);
  if(reduce.matches)sync();
 });
 window.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||paused()||reduce.matches)return;
  wake();aimX=2*e.clientX/w-1;aimY=2*e.clientY/h-1;
 },{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{aimX=aimY=0});
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pageshow',sync);
 window.addEventListener('pagehide',()=>cancelAnimationFrame(raf));
 reduce.addEventListener('change',sync);opaque.addEventListener('change',sync);
 const changes=new MutationObserver(sync);
 changes.observe(document.body,{attributes:true,attributeFilter:['class']});
 changes.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 new ResizeObserver(resize).observe(canvas);
 resize();
}
