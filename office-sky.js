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
 // Composite a distant, cached dust field with separately projected moving stars.
 let seed=87123;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const stars=Array.from({length:5300},(_,i)=>({
  u:random(),v:random(),z:random()*5-3,size:i%125===0?1.55+random()*.93:.47+random()**3*1.21
 }));
 const dust=document.createElement('canvas');
 dust.width=840;dust.height=540;
 const cloud=dust.getContext('2d');
 const texture=cloud.createImageData(dust.width,dust.height);
 const grain=Float32Array.from({length:256*256},()=>random()-.5);
 const smooth=t=>t*t*(3-2*t);
 function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
  const a=(j&255)*256,b=((j+1)&255)*256,left=i&255,right=(i+1)&255;
  return (grain[a+left]*(1-u)+grain[a+right]*u)*(1-v)+(grain[b+left]*(1-u)+grain[b+right]*u)*v;
 }
 for(let row=0;row<dust.height;row++){
  for(let col=0;col<dust.width;col++){
   const u=col/dust.width,v=row/dust.height;
   // Curl the dust lanes at large scales, then erode the bright band with finer channels.
   const a=u+noise(u*4,v*3)*.105,b=v+noise(3*u+57,v*4)*.15;
   const off=b-.94+a*.79+noise(a*6,b*4)*.24;
   let f=0,lanes=0;
   for(let k=1,amount=1;k<=128;k*=2,amount*=.64){
    const sample=noise(k*(a*7+b*2),k*(b*5-a));
    f+=amount*sample;lanes+=amount*Math.abs(sample);
   }
   // Thin, torn curtains of dust. Leave dark windows between the filaments.
   const band=Math.exp(-off*off*5);
   const holes=Math.max(0,.34+noise(4*u,4*v)*.84+noise(9*a,9*b)*.6);
   const density=holes*(.45+.55*band)*Math.max(0,.34+.89*f+.2*lanes)**2;
   const offset=(row*dust.width+col)*4;
   texture.data[offset]=180;
   texture.data[offset+1]=182;
   texture.data[offset+2]=189;
   texture.data[offset+3]=Math.min(68,density*(86+random()*18));
  }
 }
 cloud.putImageData(texture,0,0);
 for(let i=0;i<12000;i++){
  const u=random(),v=.91-u*.79+(random()+random()+random()-1.5)*.23;
  const sample=(Math.floor(v*dust.height)*dust.width+Math.floor(u*dust.width))*4;
  const light=texture.data[sample+3];
  if(!light||random()*72>light)continue;
  cloud.fillStyle='rgba(255,255,255,'+(.06+random()**4*.53)+')';
  cloud.fillRect(u*dust.width,v*dust.height,.55,.55);
 }
 const flare=document.createElement('canvas');
 flare.width=flare.height=80;
 const glow=flare.getContext('2d');
 const halo=glow.createRadialGradient(40,40,0,40,40,40);
 for(const [t,c] of [[0,'#fff'],[.055,'#fffffff5'],[.12,'#edefef85'],[.23,'#e4e7ff36'],[.5,'#dae2ff0f'],[1,'#dae2ff00']])halo.addColorStop(t,c);
 glow.fillStyle=halo;glow.fillRect(0,0,80,80);
 for(const vertical of [true,false]){
  const beam=glow.createLinearGradient(0,40,80,40);
  beam.addColorStop(0,'#fff0');beam.addColorStop(.5,'#fffc');beam.addColorStop(1,'#fff0');
  glow.fillStyle=beam;glow.globalAlpha=.32;glow.fillRect(9,39.25,62,1.5);
  if(vertical){glow.translate(80,0);glow.rotate(Math.PI/2);}
 }
 let w=0,h=0,x=0,y=0,aimX=0,aimY=0,scroll=0,time=0,last=0,raf=0;
 let bearing=skyBearing(location.hash),destination=bearing;
 let dark=true,nextPaint=0,activeUntil=0;
 const wake=()=>{activeUntil=performance.now()+650};
 let offset=window.scrollY;
 window.addEventListener('scroll',()=>{offset=window.scrollY;wake()},{passive:true});
 const paused=()=>document.body.classList.contains('lh-still');
 function paint(){
  const span=camera.aspect*5;
  camera.position.set(.46*x*Math.min(1,camera.aspect)+.08*Math.sin(time*.18),-.35*y+scroll*.46,10+.12*Math.sin(time*.24));
  camera.lookAt(.17*x*Math.min(1,camera.aspect),-.13*y+scroll*.19,0);
  camera.rotateZ(bearing);
  camera.updateMatrixWorld();
  view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  ctx.clearRect(0,0,w,h);
  if(dark){
   const width=Math.max(w*1.24,h*1.46);
   ctx.save();ctx.translate(w/2,h/2);ctx.rotate(bearing*.85);
   ctx.globalAlpha=.83;
   ctx.drawImage(dust,-width/2+x*11+Math.sin(time*.052)*13,-h*.66+y*10-scroll*18,width,h*1.31);
   ctx.scale(-1,1);ctx.globalAlpha=.44;
   ctx.drawImage(dust,-width*.49-x*5,-h*.63-y*7+Math.cos(time*.037)*11,width,h*1.27);
   ctx.restore();
  }
  const count=Math.min(stars.length,Math.max(620,Math.round(w*h/233)));
  for(let i=0;i<count;i++){
   const s=stars[i],depth=1-s.z*.1;
   const v=(s.v+time*.001+scroll*.032)%1;
   point.set((s.u-.5)*2.55*span*depth,(.5-v)*12.4*depth,s.z).applyMatrix4(view);
   const a=(point.x+1)*w*.5,b=(1-point.y)*h*.5;
   if(a<-15||a>w+15||b<-15||b>h+15)continue;
   const twinkle=.74+.25*Math.sin(i+time*(.48+s.size*.57));
   if(dark&&s.size>1.43){
    const radius=s.size**2*3.35;
    ctx.globalAlpha=twinkle*(s.size>1.62?.94:.5);
    ctx.drawImage(flare,a-radius,b-radius,radius*2,radius*2);
   }
   ctx.globalAlpha=twinkle*(dark?Math.min(.92,s.size*.72):.39);
   ctx.fillStyle=dark?(i%5?'#f7f7f7':'#e2e3e6'):'#586988';
   // A subpixel speck needs only antialiased coverage. Match the area of
   // its circular footprint and keep the full flare for larger stars.
   if(s.size<1.36){
    const edge=s.size*1.028;
    ctx.fillRect(a-edge/2,b-edge/2,edge,edge);
   }else{
    ctx.beginPath();ctx.arc(a,b,s.size*.58,0,Math.PI*2);ctx.fill();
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
  dark=document.documentElement.dataset.theme==='dark';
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
