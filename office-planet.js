// Orthographic Earth. Project rays onto a sphere once and rotate longitude in texture space.
// The day and night textures are the same attributed rasters as the observation maps.
const tau=2*Math.PI,W=2048,H=W/2;
let loading;
async function texture(name){
 const image=new Image();
 image.src=new URL('office-'+name+'.webp',import.meta.url);
 await image.decode();
 await new Promise(resolve=>requestAnimationFrame(resolve));
 const scratch=document.createElement('canvas');scratch.width=W;scratch.height=H;
 const ctx=scratch.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(image,0,0,W,H);
 return ctx.getImageData(0,0,W,H).data;
}
function pixels(size,latitude,phase){
 const count=size*size,lat=latitude*tau/360,c=Math.cos(lat),s=Math.sin(lat);
 const col=new Int16Array(count),row=new Int32Array(count),day=new Uint8Array(count);
 const rim=new Uint8Array(count),edge=new Uint8Array(count),live=[];
 for(let j=0;j<size;j++){
  const y=1-2*(j+.5)/size;
  for(let i=0;i<size;i++){
   const x=2*(i+.5)/size-1,z2=1-x*x-y*y;
   if(z2<=0)continue;
   const z=Math.sqrt(z2),k=j*size+i;
   col[k]=Math.floor(W*(.5+Math.atan2(x,z*c-y*s)/tau));
   row[k]=W*Math.min(H-1,Math.floor(H*(.5-Math.asin(Math.max(-1,Math.min(1,y*c+z*s)))/Math.PI)));
   const facing=.83*x+.52*y+phase*z;
   day[k]=Math.min(255,Math.max(0,Math.round(255*(facing+.1)/.78)));
   rim[k]=Math.round(255*Math.min(1,(.23+.85*Math.max(0,facing))*(.62*Math.pow(1-z,3)+.75*Math.pow(1-z,13))));
   edge[k]=Math.min(255,Math.ceil(60*size*z2));
   live.push(k);
  }
 }
 return {col,row,day,rim,edge,live:Uint32Array.from(live)};
}
export function mountPlanet(root,options,signal){
 const {longitude=112,latitude=14,phase=-.25,speed=2.1}=options;
 const canvas=root.querySelector('canvas');
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx)return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const portal=document.getElementById('office-portal');
 const covered=()=>{
  const modal=document.querySelector('dialog[open]');
  return Boolean(modal&&!modal.contains(root));
 };
 const quiet=()=>covered()||portal?.open&&!portal.contains(root)||reduce.matches||document.body.classList.contains('lh-still');
 let nightView=Boolean(options.nightView),velocity=0;
 let maps,projection,frame,size=0,spin=longitude,offset=0,target=0,last=0,raf=0,visible=false,drag,prev=-1;
 function paint(){
  if(!maps||!size||!visible||signal.aborted||document.hidden)return;
  const angle=Math.floor((spin+offset)*W/360)&(W-1);
  if(prev===angle)return;
  prev=angle;
  const {col,row,day,rim,edge,live}=projection,[land,night]=maps,data=frame.data;
  for(let n=0;n<live.length;n++){
   const k=live[n];
   const p=4*k,q=4*(row[k]+((col[k]+angle)&(W-1))),a=day[k]/255,d=1-a,b=rim[k];
   if(nightView){
    const city=Math.max(0,(night[q]+night[q+1]*.86-42)*1.12);
    data[p]=3+city+b*.34;data[p+1]=6+city+b*.64;data[p+2]=night[q+2]*.21+city*1.1+b*1.37;
    data[p+3]=edge[k];continue;
   }
   const light=Math.max(0,(night[q]+night[q+1]*.6-56)*.9)*d;
   data[p]=land[q]*a*.95+light+b*.67+3*d;
   data[p+1]=land[q+1]*a*.99+light*.87+b*.89+6*d;
   data[p+2]=land[q+2]*a+light*.76+b*1.34+(10+night[q+2]*.18)*d;
   data[p+3]=edge[k];
  }
  ctx.putImageData(frame,0,0);
 }
 function animate(now){
  raf=0;
  if(!visible||!maps||signal.aborted||quiet()||document.hidden)return;
  if(now-last>48){
   const dt=Math.min(.09,(now-last)/1000);
   if(!drag){
    spin+=(speed+velocity)*dt;
    velocity*=Math.exp(-dt*4.8);
    if(Math.abs(velocity)<.03)velocity=0;
   }
   offset+=(target-offset)*(1-Math.exp(-dt*8));
   last=now;paint();
  }
  raf=requestAnimationFrame(animate);
 }
 function sync(){
  cancelAnimationFrame(raf);raf=0;
  if(!visible||!maps||document.hidden||signal.aborted)return;
  velocity=0;paint();last=performance.now();
  if(!quiet())raf=requestAnimationFrame(animate);
 }
 function resize(){
  if(!visible)return;
  const n=Math.min(810,2*Math.round(canvas.clientWidth*Math.min(1.55,devicePixelRatio||1)/2));
  if(n<2||n===size)return;
  size=canvas.width=canvas.height=n;
  projection=pixels(n,latitude,phase);frame=ctx.createImageData(n,n);prev=-1;sync();
 }
 const observer=new ResizeObserver(resize),motion=new MutationObserver(sync);
 const view=new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if(visible){
   resize();
   if(!maps)(loading??=Promise.all([texture('earth'),texture('night')])).then(value=>{
    if(signal.aborted)return;
    maps=value;sync();
   }).catch(()=>{loading=null;root.classList.add('planet-unavailable');});
  }
  sync();
 });
 if(portal&&!portal.contains(root))motion.observe(portal,{attributes:true,attributeFilter:['open']});
 observer.observe(canvas);view.observe(canvas);motion.observe(document.body,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync,{signal});reduce.addEventListener('change',sync,{signal});
 for(const type of ['toggle','close'])document.addEventListener(type,sync,{capture:true,signal});
 if(options.interactive){
  canvas.tabIndex=0;canvas.setAttribute('aria-label','Rotate Earth using the left and right arrow keys or drag horizontally.');
  canvas.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   velocity=0;
   canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,start:spin+offset,time:e.timeStamp};
  };
  canvas.onpointermove=e=>{
   if(!drag||!e.isPrimary)return;
   const angle=drag.start-(e.clientX-drag.x)*115/canvas.clientWidth;
   const dt=Math.max(8,e.timeStamp-drag.time);
   const instant=Math.max(-150,Math.min(150,1000*(angle-spin-offset)/dt));
   velocity=quiet()?0:velocity*.45+instant*.55;
   drag.time=e.timeStamp;spin=angle;target=offset=0;paint();
  };
  canvas.onlostpointercapture=e=>{
   if(!drag||e.timeStamp-drag.time>85||quiet())velocity=0;
   drag=null;
  };
  canvas.onpointercancel=()=>{velocity=0;drag=null};
  canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
   e.preventDefault();velocity=0;spin=e.key==='Home'?longitude:spin+(e.key==='ArrowLeft'?-12:12);paint();
  };
 }else{
  root.parentElement.addEventListener('pointermove',e=>{
   if(!quiet())target=12*(e.clientX/innerWidth-.5);
  },{signal,passive:true});
 }
 signal.addEventListener('abort',()=>{
  observer.disconnect();view.disconnect();motion.disconnect();cancelAnimationFrame(raf);
  canvas.onpointermove=canvas.onpointerdown=canvas.onkeydown=canvas.onpointercancel=canvas.onlostpointercapture=null;
 },{once:true});
 return {setNight(on){nightView=on;prev=-1;paint();}};
}
