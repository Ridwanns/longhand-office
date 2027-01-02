import {texture} from './office-textures.js';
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
 canvas.id='office-sky';
 canvas.setAttribute('aria-hidden','true');
 document.body.prepend(canvas);
 // Native canvas creation can block behind the first GPU command buffer.
 // Present the public cover first. Background tabs paint when visible again.
 // Let Chrome commit its first text and raster layers before starting
 // the canvas worker. Its setup runs between frames, outside the paint callback.
 const begin=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  setTimeout(()=>startSky(canvas),0);
 })));
 if(!('PerformanceObserver' in window)||!PerformanceObserver.supportedEntryTypes?.includes('paint')||
    performance.getEntriesByType('paint').length){begin();return}
 const observer=new PerformanceObserver(()=>{observer.disconnect();begin()});
 observer.observe({type:'paint',buffered:true});
}

// One renderer for the background thread and the compatibility path.
function skyRenderer(canvas){
 const ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true});
 const camera=skyCamera(1),view=new Matrix4(),point=new Vector3();
 // Composite a distant, cached dust field with separately projected moving stars.
 let seed=87123;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const stars=Array.from({length:5300},(_,i)=>({
  u:random(),v:random(),z:random()*5-3,size:i%125===0?1.55+random()*.93:.47+random()**3*1.21
 }));
 const flare=typeof OffscreenCanvas==='function'?new OffscreenCanvas(80,80):document.createElement('canvas');
 flare.width=flare.height=80;
 const glow=flare.getContext('2d',{willReadFrequently:true});
 const halo=glow.createRadialGradient(40,40,0,40,40,40);
 for(const [t,c] of [[0,'#fff'],[.055,'#fffffff5'],[.12,'#edefef85'],[.23,'#e4e7ff36'],[.5,'#dae2ff0f'],[1,'#dae2ff00']])halo.addColorStop(t,c);
 glow.fillStyle=halo;glow.fillRect(0,0,80,80);
 for(const vertical of [true,false]){
  const beam=glow.createLinearGradient(0,40,80,40);
  beam.addColorStop(0,'#fff0');beam.addColorStop(.5,'#fffc');beam.addColorStop(1,'#fff0');
  glow.fillStyle=beam;glow.globalAlpha=.32;glow.fillRect(9,39.25,62,1.5);
  if(vertical){glow.translate(80,0);glow.rotate(Math.PI/2);}
 }
 return function paint({w,h,ratio,x,y,time,bearing,scroll,dark,density},dust){
  const width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  ctx.setTransform(ratio,0,0,ratio,0,0);
  if(camera.aspect!==w/h){camera.aspect=w/h;camera.updateProjectionMatrix()}
  const span=camera.aspect*5;
  camera.position.set(.46*x*Math.min(1,camera.aspect)+.08*Math.sin(time*.18),-.35*y+scroll*.46,10+.12*Math.sin(time*.24));
  camera.lookAt(.17*x*Math.min(1,camera.aspect),-.13*y+scroll*.19,0);
  camera.rotateZ(bearing);
  camera.updateMatrixWorld();
  view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  ctx.clearRect(0,0,w,h);
  if(dark&&dust){
   const width=Math.max(w*1.24,h*1.46);
   ctx.save();ctx.translate(w/2,h/2);ctx.rotate(bearing*.85);
   ctx.globalAlpha=.83*density;
   ctx.drawImage(dust,-width/2+x*11+Math.sin(time*.052)*13,-h*.66+y*10-scroll*18,width,h*1.31);
   ctx.scale(-1,1);ctx.globalAlpha=.44*density;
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
}

// The worker owns the projection and raster surface. The visible canvas stays
// on the page so pausing can discard an in-flight frame without a final jump.
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 // Keep module evaluation cheap. Building gradients and all projected
 // points can stall other startup tasks until the worker is ready.
 const surface=new OffscreenCanvas(1,1);
 let render;
 let cloud,loading=false;
 self.onmessage=({data})=>{
  render??=skyRenderer(surface);
  render(data.view,cloud);
  const image=surface.transferToImageBitmap();
  self.postMessage(image,[image]);
  // Present stars first. Decode the background in the renderer that uses
  // it, without cloning a full texture through the window's event loop.
  if(data.view.dark&&!loading){
   loading=true;
   texture('dust').then(bitmap=>{cloud=bitmap;self.postMessage('dust-ready')});
  }
 };
}

function startSky(canvas){
 if(!canvas.isConnected)return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const opaque=matchMedia('(prefers-reduced-transparency: reduce)');
 let dust=null,density=0,requested=false,ratio=1;
 let w=0,h=0,x=0,y=0,aimX=0,aimY=0,scroll=0,time=0,last=0,raf=0;
 let bearing=skyBearing(location.hash),destination=bearing;
 let dark=true,nextPaint=0,activeUntil=0;
 const wake=()=>{activeUntil=performance.now()+650};
 // Reading scrollY while the desk is mounting forces a synchronous style
 // update. The first resize delivery already runs after that layout.
 let offset=0;
 window.addEventListener('scroll',()=>{offset=window.scrollY;wake()},{passive:true});
 // Financial tables and forms use a stationary sky. Keep a single canvas
 // across navigation so returning to the overview can resume the scene.
 const reading=()=>/^#(?:quant|markets|portfolio|portfolios|records|theses|decisions|library|data-sources)(?:\/|$)/.test(location.hash);
 const paused=()=>reading()||document.body.classList.contains('lh-still')||Boolean(document.querySelector('dialog[open]'));

 // Coalesce pointer and resize updates. At most one bitmap can be in flight.
 let worker,output,render,pending=false,dirty=false,cloudReady=false,revision=0,sent=0;
 function local(){
  worker?.terminate();worker=null;
  if(!render){
   if(output){
    const surface=new OffscreenCanvas(1,1),draw=skyRenderer(surface);
    render=(view,cloud)=>{draw(view,cloud);present(surface.transferToImageBitmap())};
   }else render=skyRenderer(canvas);
  }
  sync();
 }
 function present(image){
  if(canvas.width!==image.width||canvas.height!==image.height){
   canvas.width=image.width;canvas.height=image.height;
  }
  output.transferFromImageBitmap(image);
  if(!canvas.classList.contains('sky-lit'))canvas.classList.add('sky-lit');
 }
 if(typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&
    typeof ImageBitmapRenderingContext==='function'){
  try{
   worker=new Worker(import.meta.url,{type:'module',name:'Longhand sky'});
   worker.onerror=e=>{e.preventDefault();local()};
   worker.onmessage=({data:image})=>{
    if(image==='dust-ready'){cloudReady=true;wake();return}
    pending=false;
    if(sent!==revision||document.hidden||!canvas.isConnected)image.close();
    else{
     output??=canvas.getContext('bitmaprenderer');
     if(!output){image.close();local();return}
     present(image);
    }
    if(dirty)paint();
   };
  }catch{worker?.terminate();worker=null}
 }
 function paint(){
  if(!w||!h||document.hidden||opaque.matches||!canvas.isConnected)return;
  if(worker&&pending){dirty=true;return}
  const view={w,h,ratio,x,y,time,bearing,scroll,dark,density};
  if(worker){
   pending=true;dirty=false;sent=revision;
   try{
    worker.postMessage({view});
   }catch{local()}
  }else{
   render??=skyRenderer(canvas);
   render(view,dust);
   if(!canvas.classList.contains('sky-lit'))canvas.classList.add('sky-lit');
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
   if(dust||cloudReady)density=Math.min(1,density+dt*2.6);
   time+=dt;last=now;paint();
  }
  raf=requestAnimationFrame(frame);
 }
 function sync(){
  cancelAnimationFrame(raf);raf=0;last=0;revision++;dirty=false;
  if(document.hidden||opaque.matches||!w||!h)return;
  // Freeze the last displayed frame immediately. A pending frame must not
  // drift into view after Pause or a change to the OS motion setting.
  if((paused()||reduce.matches)&&canvas.classList.contains('sky-lit')&&
     dark===(document.documentElement.dataset.theme==='dark')&&
     canvas.width===Math.round(w*ratio)&&canvas.height===Math.round(h*ratio))return;
  dark=document.documentElement.dataset.theme==='dark';
  if(!worker&&dark&&!dust&&!requested){
   requested=true;
   texture('dust').then(image=>{
    dust=image;
    if(!reduce.matches&&!paused())wake();
   });
  }
  if((dust||cloudReady)&&(reduce.matches||paused()))density=1;
  if(reduce.matches){
   bearing=destination;
   x=y=aimX=aimY=scroll=time=0;
  }
  // The first animation frame already draws the current view. A separate
  // synchronous paint here would queue the same full-size bitmap twice.
  if(reduce.matches||paused())paint();
  else raf=requestAnimationFrame(frame);
 }
 function resize([{contentRect}]){
  if(!w)offset=window.scrollY;
  const width=Math.max(1,Math.round(contentRect.width)),height=Math.max(1,Math.round(contentRect.height));
  const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1900000/(width*height)));
  if(w===width&&h===height&&ratio===scale)return;
  w=width;h=height;ratio=scale;sync();
 }
 window.addEventListener('hashchange',()=>{
  wake();destination=skyBearing(location.hash);
  sync();
 });
 window.addEventListener('pointermove',e=>{
  if(!w||!h||e.pointerType==='touch'||paused()||reduce.matches)return;
  wake();aimX=2*e.clientX/w-1;aimY=2*e.clientY/h-1;
 },{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{aimX=aimY=0});
 document.addEventListener('visibilitychange',sync);
 for(const type of ['toggle','close'])document.addEventListener(type,sync,true);
 window.addEventListener('pageshow',sync);
 window.addEventListener('pagehide',()=>cancelAnimationFrame(raf));
 reduce.addEventListener('change',sync);opaque.addEventListener('change',sync);
 const changes=new MutationObserver(sync);
 changes.observe(document.body,{attributes:true,attributeFilter:['class']});
 changes.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 // Let the first resize notification supply the settled viewport after layout.
 new ResizeObserver(resize).observe(canvas);
}
