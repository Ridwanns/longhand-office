// Public, timestamped Nasdaq market data for the ETF watchlists.
// Keep extended-session trades separate from daily closes and model inputs.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {funds} from '../global-markets.js';

const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
function localText(ms){
 const p=Object.fromEntries(eastern.formatToParts(ms).map(({type,value})=>[type,value]));
 return p.month+' '+p.day+', '+p.year+' '+p.hour+':'+p.minute+' '+p.dayPeriod+' ET';
}
// The x coordinate is the exchange wall clock encoded as UTC. Confirm it
// against the provider's two text fields, including the DST offset.
export function session(data,symbol,now=Date.now()){
 if(!/^[A-Z]{1,6}$/.test(symbol)||data?.symbol!==symbol||!data.exchange||!Array.isArray(data.chart)||!data.chart.length||data.chart.length>2000)throw Error('Unexpected Nasdaq chart');
 const points=[];
 for(const {x,y,z} of data.chart){
  if(!Number.isSafeInteger(x)||x<=0||x>now||!Number.isFinite(y)||y<=0||Number(z?.value)!==y||!/^\d{1,2}:\d\d [AP]M ET$/.test(z.dateTime))throw Error('Invalid Nasdaq sample');
  const date=new Date(x).toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
  const hit=[4,5].map(offset=>x+offset*3600000).filter(ms=>localText(ms)===date+' '+z.dateTime);
  if(hit.length!==1||hit[0]>now+30000||hit[0]<=points.at(-1)?.[0])throw Error('Invalid exchange clock');
  points.push([hit[0],y]);
 }
 const [time,price]=points.at(-1);
 if(localText(time)!==data.timeAsOf||!data.lastSalePrice?.startsWith('$')||Number(data.lastSalePrice.slice(1).replaceAll(',',''))!==price)throw Error('Nasdaq last sale mismatch');
 return {symbol,currency:'USD',source:'Nasdaq',points};
}

// For illiquid funds the chart can contain a placeholder at the request
// time. Accept only separately identified Nasdaq sales in that case.
export function sales(info,symbol,now=Date.now()){
 if(!/^[A-Z]{1,6}$/.test(symbol)||info?.symbol!==symbol||info.assetClass!=='ETF'||!info.exchange)throw Error('Unexpected Nasdaq instrument');
 const points=[];
 for(const row of [info.secondaryData,info.primaryData]){
  if(!row)continue;
  const stamp=row.lastTradeTimestamp?.replace(/^Closed at /,'');
  if(!stamp||!row.lastSalePrice?.startsWith('$')||row.currency&&row.currency!=='USD')continue;
  const price=Number(row.lastSalePrice.slice(1).replaceAll(',',''));
  const times=['-0400','-0500'].map(off=>Date.parse(stamp.replace(/ ET$/,' '+off))).filter(ms=>Number.isFinite(ms)&&localText(ms)===stamp);
  if(times.length!==1||times[0]>now+30000||!Number.isFinite(price)||price<=0)continue;
  if(row===info.primaryData&&points.length&&times[0]<=points[0][0])points.length=0;
  points.push([times[0],price]);
 }
 if(!points.length)throw Error('No timestamped sales');
 return {symbol,currency:'USD',source:'Nasdaq',points};
}

export async function collect(directory){
 const file=directory+'/quote-sessions.json';
 const market=JSON.parse(await readFile(directory+'/market.json','utf8'));
 const ids=new Set(funds.map(([id])=>id));
 for(const key of Object.keys(market.quotes))if(/^bonds:[A-Z]{1,6}$/.test(key))ids.add(key.slice(6));
 let old={};
 try{old=JSON.parse(await readFile(file,'utf8')).items||{}}catch(e){if(e.code!=='ENOENT')throw e}
 const items={};
 let refreshed=0,blocked=false;
 for(const symbol of ids){
  const prior=old[symbol];
  if(prior?.symbol===symbol&&prior.source==='Nasdaq'&&prior.points?.length)items[symbol]=prior;
  if(blocked)continue;
  try{
   const url='https://api.nasdaq.com/api/quote/'+symbol+'/chart?assetclass=etf';
   const response=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6500)});
   blocked=[401,403,429].includes(response.status);
   if(!response.ok)throw Error('HTTP '+response.status);
   const raw=await response.text();
   if(raw.length>2000000)throw Error('Chart too large');
   let next;
   try{next=session(JSON.parse(raw).data,symbol)}
   catch(error){
    if(error.message!=='Nasdaq last sale mismatch')throw error;
    await new Promise(done=>setTimeout(done,350));
    const r=await fetch(url.replace('/chart?','/info?'),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6500)});
    blocked=[401,403,429].includes(r.status);
    if(!r.ok)throw Error('HTTP '+r.status);
    next=sales((await r.json()).data,symbol);
   }
   if(!items[symbol]||next.points.at(-1)[0]>=items[symbol].points.at(-1)[0]){items[symbol]=next;refreshed++}
  }catch(e){console.warn(symbol,e.message.slice(0,85))}
  await new Promise(done=>setTimeout(done,350));
 }
 const feed={version:1,checkedAt:new Date().toISOString(),items};
 const temp=file+'.tmp';
 await writeFile(temp,JSON.stringify(feed));await rename(temp,file);
 console.log('Nasdaq ETF charts',refreshed,'new,',Object.keys(items).length,'available of',ids.size);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await collect(process.argv[2]||'dist/office/data');
