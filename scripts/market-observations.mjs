// These collectors only request fixed public datasets. Never forward browser input or account state.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const root=new URL('../',import.meta.url);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const round=n=>Math.round(n*10000)/10000;
const finite=Number.isFinite;
const point=(lon,lat)=>finite(lon)&&finite(lat)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
const now=()=>new Date().toISOString();
const clean=s=>String(s||'').replace(/@+$/,'').trim().slice(0,160);
async function request(url,text=false){
 const headers={'User-Agent':'LonghandOffice/1.0 (https://github.com/Ridwanns/longhand-office)'};
 if(url.startsWith('https://meri.digitraffic.fi/'))headers['Digitraffic-User']='LonghandOffice/1.0';
 const response=await fetch(url,{headers,signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error(new URL(url).hostname+' '+response.status);
 return text?response.text():response.json();
}
function pack(rows,extra={}){
 if(!rows.length)throw Error('Empty series');
 return {at:now(),rows,...extra};
}
export function vessels(locations,metadata,previous){
 const ships=new Map(metadata.map(s=>[s.mmsi,s]));
 const old=new Map(previous?.rows.map(s=>[s.id,s]));
 const labels={60:'Passenger',70:'Cargo',80:'Tanker',52:'Tug',31:'Tug',32:'Tug'};
 const rows=[];
 for(const f of locations.features){
  const m=ships.get(f.mmsi),p=f.properties,[lon,lat]=f.geometry.coordinates;
  const type=labels[m?.shipType],t=p.timestampExternal;
  if(!type||!point(lon,lat)||!finite(t)||t<Date.now()-86400000||t>Date.now()+60000||!clean(m.name))continue;
  const last=old.get(f.mmsi);
  const track=(last?.track||[]).filter(a=>a[0]<t&&t-a[0]<21600000).slice(-79);
  track.push([t,lon,lat]);
  rows.push({id:f.mmsi,name:clean(m.name),type,lon,lat,t,track,destination:clean(m.destination),
   speed:finite(p.sog)&&p.sog>=0&&p.sog<102.3?p.sog:null,course:finite(p.cog)&&p.cog>=0&&p.cog<360?p.cog:null,imo:m.imo||null});
 }
 return pack(rows.sort((a,b)=>b.speed-a.speed),{observed:locations.dataUpdatedTime});
}
async function ships(prev){
 const url='https://meri.digitraffic.fi/api/ais/v1/';
 const [locations,metadata]=await Promise.all(['locations','vessels'].map(key=>request(url+key)));
 return vessels(locations,metadata,prev);
}
// Approximate map anchors. Daily counts are the observations, never reconstructed from nearby AIS.
const gates=[[32.35,30.52],[-79.7,9.1],[29.06,41.14],[43.33,12.6],[100.4,4.25],[56.45,26.58],
 [18.5,-34.7],[-5.54,35.97],[1.44,51],[12.68,55.93],[119.5,24],[129.1,34],[140.4,41.5],
 [121,20],[115.73,-8.65],[125,-8.05],[120.84,38.17],[142.3,-10.57],[105.86,-5.96],[118.5,-2.5],
 [-71.2,-53.6],[-85.6,21.6],[-74.1,19.95],[-67.9,18.3],[117.1,7.63],[-168.95,65.8],[120.6,12.3],[36.54,45.32]];
export function passages(csv){
 const groups=new Map();
 for(const line of csv.trim().split(/\r?\n/).slice(1)){
  const a=line.split(','),id=Number(a[4]?.replace('chokepoint','')),anchor=gates[id-1];
  if(!anchor||!a[12]||!a[10]||!a[11]||!finite(Date.parse(a[0]))||![+a[10],+a[11],+a[12]].every(n=>finite(n)&&n>=0))continue;
  const [lon,lat]=anchor;
  if(!groups.has(id))groups.set(id,{name:a[5],lon,lat,type:'Passage',id,series:[]});
  groups.get(id).series.push([a[0].replaceAll('/','-'),+a[12],+a[10],+a[11]]);
 }
 return pack([...groups.values()].map(g=>({...g,series:g.series.sort((a,b)=>a[0].localeCompare(b[0])).slice(-90)})).sort((a,b)=>b.series.at(-1)[1]-a.series.at(-1)[1]));
}
async function traffic(){
 return passages(await request('https://hub.arcgis.com/api/download/v1/items/3da2b9ca97684916b75c4013f95d18ab/csv?redirect=true&layers=0',true));
}
async function orbit(){
 const raw=await request('https://firms.modaps.eosdis.nasa.gov/data/active_fire/viirs-noaa20/csv/J1_VIIRS_C2_Global_24h.csv',true);
 const grid=new Map();
 for(const line of raw.trim().split(/\r?\n/).slice(1)){
  const f=line.split(','),lon=+f[1],lat=+f[0],power=+f[11],night=f[12]==='N',stamp=f[5]+'T'+f[6]?.slice(0,2)+':'+f[6]?.slice(2)+'Z';
  if(!point(lon,lat)||!finite(power)||!finite(Date.parse(stamp))||!['nominal','high'].includes(f[8]))continue;
  const x=Math.floor(lon)+.5,y=Math.floor(lat)+.5,id=[x,y].join(',');
  if(!grid.has(id))grid.set(id,{id,lon:x,lat:y,night:0,n:0,frp:0,nfrp:0,t:0});
  const cell=grid.get(id);cell.n++;cell.frp+=power;cell.t=Math.max(cell.t,Date.parse(stamp));
  if(night){cell.night++;cell.nfrp+=power;}
 }
 return pack([...grid.values()].map(c=>({...c,frp:round(c.frp),nfrp:round(c.nfrp)})).sort((a,b)=>b.frp-a.frp));
}
async function jets(){
 const rows=[];
 for(const type of ['GLF6','C56X','GLF5','CL60','GLEX','E55P','LJ45','FA7X']){
  const data=await request('https://api.adsb.lol/v2/type/'+type);
  for(const p of data.ac){
   if(!point(p.lon,p.lat)||p.seen_pos>120||!finite(p.seen_pos)||!finite(data.now))continue;
   rows.push({type,lon:round(p.lon),lat:round(p.lat),alt:p.alt_baro==='ground'?0:p.alt_baro,speed:p.gs,course:p.track,t:data.now-Math.round(1000*p.seen_pos)});
  }
  await wait(450);
 }
 // No registrations, owner identities, hex codes or callsigns.
 return pack(rows.sort((a,b)=>b.alt-a.alt).map((p,i)=>({...p,id:i,name:p.type+' · '+String(i+1).padStart(2,'0')})));
}
const themes=[
 ['Rates',/interest rate|federal reserve|rate cut|fed funds|fed rate|basis points|inflation|treasury yield|fomc/i],
 ['Economy',/gdp|unemployment|recession|economy|tariff|trade deficit|debt ceiling|oil price|brent crude/i],
 ['Crypto',/\b(btc|ethereum|bitcoin|eth|crypto|solana)\b/i],
 ['Markets',/s&p|nasdaq|stock market|dow jones|market cap|ipo\b|gold price|share price/i],
 ['Technology',/\b(ai|agi|openai|spacex|anthropic|nvidia|datacenter|artificial intelligence)\b/i],
 ['World',/\b(election|president|ukraine|nato|china|indonesia|ceasefire|congress|senate)\b/i]
];
export function contracts(feed,time){
 const chosen=new Map();
 for(const m of feed){
  const type=themes.find(([,pattern])=>pattern.test(m.question))?.[0];
  if(/give me|understand why|milky way|this question|minecraft|show me|before 2026\?|in 2024\?|end of 2025\?|video games/i.test(m.question))continue;
  if(!type||m.token!=='MANA'||m.outcomeType!=='BINARY'||m.isResolved||!(m.closeTime>time)||!finite(m.probability)||m.probability<0||m.probability>1||
    !/^[a-zA-Z0-9_-]+$/.test(m.id)||!/^https:\/\/manifold\.markets\/[\w.-]+\/[\w.-]+$/.test(m.url)||!finite(m.volume)||m.uniqueBettorCount<8)continue;
  chosen.set(m.id,{id:m.id,type,name:m.question.slice(0,300),close:m.closeTime,p:round(m.probability),url:m.url,
   count:m.uniqueBettorCount,volume:Math.round(m.volume),volume24:Math.round(m.volume24Hours||0),updated:m.lastBetTime||m.createdTime});
 }
 const sorted=[...chosen.values()].sort((a,b)=>b.volume24-a.volume24||b.volume-a.volume);
 return themes.flatMap(([key])=>sorted.filter(m=>m.type===key).slice(0,12));
}
export function probabilities(bets,time){
 const series=bets.filter(b=>finite(b.createdTime)&&b.createdTime<=time&&finite(b.probAfter)&&b.probAfter>=0&&b.probAfter<=1&&b.amount!==0&&!b.isRedemption)
 .map(b=>[b.createdTime,round(b.probAfter)]).sort((a,b)=>a[0]-b[0]);
 const baseline=series.findLast(x=>x[0]<=time-86400000);
 return {baseline:baseline?.[1]??null,series:series.slice(-72)};
}
async function predictions(prev){
 const url='https://api.manifold.markets/v0/',list=[];
 for(const term of ['','recession','federal reserve','inflation','S&P','bitcoin','GDP','interest rate','AI','election']){
  const sort=term?'liquidity':'24-hour-vol';
  list.push(...await request(url+'search-markets?contractType=BINARY&filter=open&limit='+(term?40:150)+'&sort='+sort+'&term='+encodeURIComponent(term)));
  await wait(200);
 }
 const time=Date.now(),rows=contracts(list,time);
 for(const m of rows){
  const older=prev?.rows.find(x=>x.id===m.id);
  if(older?.series?.length&&older.updated===m.updated&&older.p===m.p){
   const ref=older.series.findLast(x=>x[0]<=time-86400000);
   m.series=older.series;m.baseline=ref?.[1]??null;continue;
  }
  try{
   Object.assign(m,probabilities(await request(url+'bets?limit=120&contractId='+m.id),time));
  }catch{m.series=[];m.baseline=null;}
  await wait(200);
 }
 return pack(rows,{at:new Date(time).toISOString()});
}
import {insiders,attention,cycle,crypto,currencies,protocols} from './research-observations.mjs';
const venuesById={polymarket:'Polymarket',kalshi:'Kalshi'};
const categoryMap={Economy:'Economy',Finance:'Markets',Business:'Markets',Crypto:'Crypto','Science and Technology':'Technology',Commodities:'Markets',World:'World',Elections:'World',Politics:'World','Climate and Weather':'World'};
const probability=p=>finite(p)&&p>=0&&p<=1;
export function venueContracts(feed,time){
 const unique=new Map();
 for(const m of feed){
  if(!Object.hasOwn(venuesById,m.source)||!m.active||m.closed||!m.quotable||m.quote_tier!=='firm'||m.price_basis!=='midpoint'||m.price_warning||
   m.outcomes?.length!==2||m.outcomes[0]!=='Yes'||m.outcomes[1]!=='No'||!probability(m.probability)||
   !probability(m.best_bid)||!probability(m.best_ask)||m.best_bid>m.best_ask||
   !/^[\w.-]+$/.test(m.id||'')||!/^[\w.-]+$/.test(m.event_id||'')||m.pdata_url!=='https://pdata.world/events/'+m.source+'/'+m.event_id)continue;
  const close=Date.parse(m.end_date),updated=Date.parse(m.updated_at||m.fetched_at);
  if(!(close>time)||!finite(updated)||!m.question||!finite(m.volume_24hr)||!finite(m.volume))continue;
  const id=m.source+':'+m.id;
  if(unique.has(id)&&unique.get(id).updated>=updated)continue;
  const name=m.question.trim().slice(0,360);
  const type=themes.find(([,pattern])=>pattern.test(name))?.[0]||m.categories?.map(k=>categoryMap[k]).find(Boolean);
  if(!type)continue;
  const baseline=finite(m.prob_24h_change)?round(m.probability-m.prob_24h_change):null;
  unique.set(id,{id,venue:venuesById[m.source],type,name,close,updated,url:m.pdata_url,
   event:clean(m.event_title),outcome:clean(m.group_item_title),p:round(m.probability),baseline:probability(baseline)?baseline:null,
   bid:m.best_bid,ask:m.best_ask,volume24:Math.round(m.volume_24hr),volume:Math.round(m.volume),
   chart:Array.isArray(m.chart_24h)&&m.chart_24h.every(probability)?m.chart_24h.slice(-60).map(round):[]});
 }
 const all=[...unique.values()].sort((a,b)=>b.volume24-a.volume24);
 const totals=new Map();
 return all.filter(m=>{
  const many=totals.get(m.url)||0;
  if(many>=6)return false;
  totals.set(m.url,many+1);return true;
 });
}
async function venues(){
 const api='https://api.pdata.world/api/v1/markets?active=true&hide_ended=true&categories_exclude=Sports,Esports&sort=-volume_24hr&limit=200&source=';
 const bundles=await Promise.all(Object.keys(venuesById).map(async source=>{
  const pages=await Promise.all(['','&categories=Economics,Financials,Economy,Finance'].map(extra=>request(api+source+extra)));
  const all=venueContracts(pages.flatMap(p=>p.items).filter(m=>m.source===source),Date.now());
  if(!all.length)throw Error('No firm quotes for '+source);
  return themes.flatMap(([key])=>all.filter(m=>m.type===key).slice(0,key==='Rates'?36:24));
 }));
 return pack(bundles.flat());
}
export const collectors={ships,traffic,predictions,venues,jets,orbit,insiders,attention,cycle,crypto,currencies,protocols};
const cache=new Map();
export async function current(key){
 if(!Object.hasOwn(collectors,key))throw Error('Unknown dataset');
 const age=({ships:55000,jets:1800000,predictions:900000,venues:60000,traffic:21600000,orbit:3600000})[key]||3600000;
 let entry=cache.get(key);
 if(entry?.pending)return entry.pending;
 if(entry&&Date.now()-entry.checked<age){if(entry.failed)throw Error('Source cooling down');return entry.value;}
 if(!entry){entry={};cache.set(key,entry);}
 entry.pending=(async()=>{
  const file=new URL('observations-'+key+'.json',root);
  const prior=entry.value||await readFile(file,'utf8').then(JSON.parse).catch(()=>null);
  const next=await collectors[key](prior);
  if(prior&&key==='ships'&&Date.parse(next.observed)<Date.parse(prior.observed))throw Error('Older ship observations');
  entry.value=next;entry.failed=false;
  return next;
 })().catch(error=>{entry.failed=true;throw error;}).finally(()=>{entry.checked=Date.now();entry.pending=null;});
 return entry.pending;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const keys=process.argv.slice(2);
 await Promise.all((keys.length?keys:Object.keys(collectors)).map(async key=>{
  try{
   const value=await current(key),file=new URL('observations-'+key+'.json',root),tmp=new URL(file.href+'.tmp');
   await writeFile(tmp,JSON.stringify(value)+'\n');await rename(tmp,file);
   console.log(key,value.at,value.rows.length);
  }catch(e){console.error(key,e.message);process.exitCode=1;}
 }));
}
