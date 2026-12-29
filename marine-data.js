// Open Waters point tiles. Decode only the vessel layer, never executable styles or markup.
const utf8=new TextDecoder();
function reader(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 let i=0;
 function integer(){
  let n=0;
  for(let shift=0;shift<56;shift+=7){
   const b=view.getUint8(i++);
   n+=(b&127)*2**shift;
   if(b<128&&Number.isSafeInteger(n))return n;
  }
  throw Error('Invalid tile number');
 }
 function value(wire){
  if(wire===0)return integer();
  if(wire===2){
   const end=integer()+i;
   if(end>bytes.length)throw Error('Invalid tile length');
   const data=bytes.subarray(i,end);i=end;return data;
  }
  if(wire===1){i+=8;return view.getFloat64(i-8,true);}
  if(wire===5){i+=4;return view.getFloat32(i-4,true);}
  throw Error('Invalid tile field');
 }
 return {integer,more:()=>i<bytes.length,fields(fn){
  while(i<bytes.length){const tag=integer();fn(Math.floor(tag/8),value(tag%8));}
 }};
}
const signed=n=>n%2?-(n+1)/2:n/2;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const allowed=new Set(['kystverket','barentswatch','digitraffic','aishub','udp','volunteer','community','receiver','station']);
const types={31:'Tug',32:'Tug',52:'Tug',6:'Passenger',7:'Cargo',8:'Tanker'};
function vessel(p,lon,lat,t,approx){
 const type=types[p.type>=60?Math.floor(p.type/10):p.type];
 if(!type||!allowed.has(p.source)||!Number.isInteger(p.mmsi)||p.mmsi<=0||p.mmsi>999999999||
  ![lon,lat,t].every(Number.isFinite)||Math.abs(lon)>180||Math.abs(lat)>90)return null;
 return {id:p.mmsi,name:p.name?.trim()||String(p.mmsi),source:p.source,flag:p.flag||'',type,t,lon,lat,approx,
  speed:Number.isFinite(p.sog)&&p.sog>=0&&p.sog<102.3?p.sog:null,course:Number.isFinite(p.cog)&&p.cog>=0&&p.cog<360?p.cog:null,
  imo:p.imo||null,destination:p.destination||'',track:approx?[]:[[t,lon,lat]]};
}
export function decodeTile(bytes,z,x,y,now){
 if(bytes.length>5000000)throw Error('Oversized tile');
 const rows=[];
 reader(bytes).fields((id,layer)=>{
  if(id!==3)return;
  let name,extent=4096;
  const keys=[],values=[],features=[];
  reader(layer).fields((field,val)=>{
   if(field===1)name=utf8.decode(val);
   if(field===2)features.push(val);
   if(field===3)keys.push(utf8.decode(val));
   if(field===4)reader(val).fields((k,v)=>values.push(k===1?utf8.decode(v):k===6?signed(v):v));
   if(field===5)extent=val;
  });
  if(name!=='vessels'||!Number.isInteger(extent)||extent<1)return;
  for(const feature of features){
   const p=Object.create(null);
   let g,point;
   reader(feature).fields((field,v)=>{
    if(field===2){
     const tags=reader(v);
     while(tags.more()){const key=tags.integer(),index=tags.integer();p[keys[key]]=values[index];}
    }
    if(field===3)point=v===1;
    if(field===4)g=reader(v);
   });
   if(!point||!g||g.integer()!==9||!Number.isFinite(p.position_age_s)||p.position_age_s<0||p.position_age_s>7200)continue;
   const u=(x+signed(g.integer())/extent)/2**z,v=(y+signed(g.integer())/extent)/2**z;
   const row=vessel(p,u*360-180,Math.atan(Math.sinh(Math.PI*(1-2*v)))*180/Math.PI,now-p.position_age_s*1000,true);
   if(row)rows.push(row);
  }
 });
 return rows;
}
export function positions(json,previous=[]){
 const old=new Map(previous.filter(p=>!p.approx).map(p=>[p.id,p.track]));
 const rows=[];
 for(const f of json.features||[]){
  const point=f.geometry?.coordinates,p=f.properties;
  if(!point||!p||p.kind!=='vessel')continue;
  const row=vessel(p,point[0],point[1],Date.parse(p.position_at),false);
  if(!row)continue;
  const past=(old.get(row.id)||[]).filter(([ts])=>ts<row.t&&row.t-ts<21600000).slice(-79);
  row.track=past.concat(row.track);
  rows.push(row);
 }
 return rows;
}
const api='https://ais.openwaters.io/v1/vessels';
export function trackPoints(json,id){
 const props=json?.properties;
 if(String(props?.mmsi)!==String(id)||Object.keys(json.attribution||{}).some(s=>!allowed.has(s)))throw Error('Unknown track');
 if(json.geometry?.type!=='LineString')return [];
 const result=[];
 for(const [i,xy] of json.geometry.coordinates.entries()){
  const t=Date.parse(props.times[i]),[lon,lat]=xy;
  if(![t,lon,lat].every(Number.isFinite)||Math.abs(lon)>180||Math.abs(lat)>90||t<=result.at(-1)?.[0])continue;
  result.push([t,lon,lat]);
 }
 return result;
}
export async function dailyTrack(id,signal){
 if(!/^\d{9}$/.test(String(id)))throw Error('Invalid vessel');
 const r=await fetch(api+'/'+id+'/track?interval=5m&limit=288',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(16000)])});
 if(!r.ok)throw Error('Track unavailable');
 return trackPoints(await r.json(),id);
}
const typesQuery='kind=vessel&type=31,32,52,60-89&max_age=2h&max_age_moving=30m';
const mercator=lat=>(1-Math.asinh(Math.tan(clamp(lat,-85,85)*Math.PI/180))/Math.PI)/2;
export function coverage(lon,lat,width,height){
 const south=Math.max(-85,lat-height/2),north=Math.min(85,lat+height/2);
 const west=lon-width/2,east=lon+width/2;
 if(width*height<=86&&west>=-180&&east<=180){
  return ['?bbox='+[south,west,north,east].map(n=>n.toFixed(5)).join(',')];
 }
 const z=clamp(Math.floor(Math.log2(2.8/Math.max(width/360,mercator(south)-mercator(north)))),0,12);
 const n=2**z,paths=new Set();
 for(let i=Math.floor((west+180)/360*n);i<Math.ceil((east+180)/360*n);i++){
  for(let j=Math.floor(mercator(north)*n);j<Math.ceil(mercator(south)*n);j++)paths.add('/tiles/'+z+'/'+((i%n+n)%n)+'/'+j);
 }
 return [...paths];
}
export function waterFeed(){
 const cache=new Map();
 let blocked=0,nextArea=0;
 return async function load(paths,signal,previous=[],force=false){
  const now=Date.now();
  if(now<blocked)throw Error('Retry later');
  const jobs=paths.map(async path=>{
   if(!force&&cache.has(path)&&now-cache.get(path).at<28000)return cache.get(path);
   const tile=path.startsWith('/tiles/');
   if(!tile&&nextArea>now){
    await new Promise(resolve=>setTimeout(resolve,nextArea-now));
    signal.throwIfAborted();
   }
   if(!tile)nextArea=Date.now()+3200;
   const r=await fetch(api+path+(tile?'?':'&')+typesQuery,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])});
   if(r.status===429)blocked=Date.now()+1000*(Number(r.headers.get('Retry-After'))||60);
   if(!r.ok)throw Error('AIS '+r.status);
   const at=Date.now();
   const rows=tile?decodeTile(new Uint8Array(await r.arrayBuffer()),...path.split('/').slice(2).map(Number),at):positions(await r.json(),previous);
   const result={rows,at,tile};
   if(cache.size>32)cache.delete(cache.keys().next().value);
   cache.set(path,result);return result;
  });
  const settled=await Promise.allSettled(jobs);
  signal.throwIfAborted();
  const results=settled.filter(r=>r.status==='fulfilled').map(r=>r.value);
  if(!results.length)throw Error('AIS unavailable');
  const latest=new Map();
  for(const {rows} of results)for(const row of rows)if(!latest.has(row.id)||row.t>latest.get(row.id).t)latest.set(row.id,row);
  return {rows:[...latest.values()].sort((a,b)=>b.t-a.t),at:Math.min(...results.map(r=>r.at)),tile:results[0].tile,partial:results.length!==paths.length};
 };
}
