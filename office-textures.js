// These deterministic textures never contain prices or personal data.
// Rasterize off the UI thread and share a single decoded bitmap per scene.
function sequence(seed){
 return ()=>((seed=seed*16807%2147483647)/2147483647);
}
function haze(ctx,x,y,r,rgb,alpha=1){
 const halo=ctx.createRadialGradient(x,y,0,x,y,r);
 for(const [at,a] of [[0,1],[.09,.58],[.3,.18],[1,0]])halo.addColorStop(at,`rgba(${rgb},${a*alpha})`);
 ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,r*2,r*2);
}

function paintDust(dust){
 const random=sequence(83177);
 const cloud=dust.getContext('2d',{willReadFrequently:true});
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
}
function paintDisc(bitmap){
 const ctx=bitmap.getContext('2d',{willReadFrequently:true}),rand=sequence(1027);
 ctx.scale(1.5,1.5);ctx.globalCompositeOperation='lighter';
 const arm=(r,i)=>i*Math.PI/2-3.55*r+.73;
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
}
const renderers={dust:[840,540,paintDust],disc:[1350,1350,paintDisc]};
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data:name})=>{
  const [w,h,paint]=renderers[name],canvas=new OffscreenCanvas(w,h);
  paint(canvas);
  const image=canvas.transferToImageBitmap();
  self.postMessage(image,[image]);
 };
}
const textures=new Map();
// The dust is invariant. Decode its lossless raster instead of starting a
// second worker, rebuilding its noise field and stopping that worker at entry.
async function loadDust(){
 const response=await fetch(new URL('./office-dust.webp',import.meta.url),{credentials:'omit',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Dust texture unavailable');
 const bitmap=await createImageBitmap(await response.blob());
 if(bitmap.width!==840||bitmap.height!==540){bitmap.close();throw Error('Unexpected dust dimensions')}
 return bitmap;
}
export function texture(name){
 if(textures.has(name))return textures.get(name);
 const generate=()=>new Promise(resolve=>{
  const [w,h,paint]=renderers[name];
  if(typeof document==='undefined'){
   const canvas=new OffscreenCanvas(w,h);
   paint(canvas);resolve(canvas.transferToImageBitmap());return;
  }
  let worker;
  const fallback=()=>{
   worker?.terminate();
   const canvas=document.createElement('canvas');
   canvas.width=w;canvas.height=h;
   paint(canvas);resolve(canvas);
  };
  if(typeof OffscreenCanvas==='undefined'||typeof Worker==='undefined'){setTimeout(fallback,0);return}
  try{
   worker=new Worker(import.meta.url,{type:'module',name:'Longhand '+name});
   worker.onmessage=e=>{worker.terminate();resolve(e.data)};
   worker.onerror=e=>{e.preventDefault();fallback()};
   worker.postMessage(name);
  }catch{fallback()}
 });
 const pending=name==='dust'&&typeof createImageBitmap==='function'?loadDust().catch(generate):generate();
 textures.set(name,pending);
 return pending;
}
