// Supplementary public prices and macro histories. Underlying snapshots remain immutable.
import {readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {withSnapshotLock} from './pages-snapshot.mjs';
import {macroAlternatives} from './alternate-macro.mjs';
import {indexPrices,priceSeries} from './alternate-prices.mjs';
import {completeBars} from '../market-directory.js';
import {validatePublicQuote} from '../public-quote-contract.js';

const read=async file=>JSON.parse(await readFile(file,'utf8'));
const optional=file=>read(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
const urlHosts=new Set(['data.worldbank.org','www.imf.org','api.imf.org','www.bi.go.id','massive.com','stockanalysis.com','www.nasdaq.com','finance.yahoo.com']);
const macroKeys=/^(?:macro-indicators:id-retail-gem|macro-releases:gem-(?:(?:AUS|ARG|NZL)-inflation|(?:BRN|KHM|LAO|MMR|TLS)-gdp)|macro-context:wdi-(?:(?:EMU|WLD)-currentAccount|WLD-reserves))$/;
const stockKey=/^quote:us:([A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI|WI))?)$/;
export function verifySeries(id,s,now=Date.now()){
 const symbol=stockKey.exec(id)?.[1],date=Date.parse(s.retrievedAt);
 if(!symbol&&!macroKeys.test(id)||!Number.isFinite(date)||date>now+300000||!Array.isArray(s.points)||!s.points.length||s.points.length>1000||
   ![s.label,s.note,s.source,s.unit,s.sourceUrl].every(x=>typeof x==='string'&&x.length<=550)||!s.sourceUrl.startsWith('https://')||
   !urlHosts.has(new URL(s.sourceUrl).hostname)||!(symbol?['D','S','5m','session']:['A','M','Q']).includes(s.frequency))throw Error('Invalid supplemental source '+id);
 if(symbol){
  if(s.frequency==='session'&&(id!=='quote:us:CBIF'||s.source!=='Nasdaq'||s.sourceUrl!=='https://www.nasdaq.com/market-activity/etf/cbif'||
     s.points.length!==3||s.points.some((p,i)=>p.length!==2||p[0]!==['2026-12-29T19:44:00.000Z','2026-12-29T21:00:00.000Z','2026-12-30T01:32:00.000Z'][i])))
    throw Error('Invalid session identity or timestamp');
  if(s.unit!=='USD'||s.quote&&s.quote.market!=='US')throw Error('Invalid US series '+id);
  if(s.quote){
   validatePublicQuote(s.quote,'us',symbol,new Date(now).toISOString());
   if(s.quote.provider==='massive'&&(s.points.at(-1)[1]!==s.quote.price||s.points.at(-1)[0]!==s.quote.marketDate))throw Error('Warrant and price series disagree '+id);
  }
 }
 let prior='';
 for(const point of s.points){
  const [day,close,o,h,l,v]=point;
  if(!Number.isFinite(Date.parse(day))||Date.parse(day)>date+300000||prior>=day||
   new Date(day).toISOString().slice(0,['5m','session'].includes(s.frequency)?24:10)!==day||!Number.isFinite(close)||symbol&&close<=0||
   point.length!==2&&(!symbol||point.length!==6||![o,h,l].every(x=>Number.isFinite(x)&&x>0)||l>Math.min(close,o)||h<Math.max(close,o)||v!==null&&(!Number.isSafeInteger(v)||v<0)))throw Error('Invalid price or observation '+id+' '+day);
  prior=day;
 }
 return s;
}
const stopped=new Set();
export async function download(url){
 const host=new URL(url).hostname;
 if(stopped.has(host))throw Error('Source paused');
 const r=await fetch(url,{signal:AbortSignal.timeout(35000),redirect:'error',headers:{
  Accept:host==='api.imf.org'?'application/vnd.sdmx.data+csv;version=2.0.0;labels=both':'*/*',
  'User-Agent':'Mozilla/5.0 Longhand-Office/1.0'}});
 if([403,429].includes(r.status))stopped.add(host);
 if(!r.ok)throw Error(host+' HTTP '+r.status);
 let bytes=0;const parts=[];
 for await(const chunk of r.body){bytes+=chunk.length;if(bytes>5e6)throw Error('Response too large');parts.push(chunk);}
 return {text:Buffer.concat(parts).toString('utf8'),retrievedAt:new Date().toISOString()};
}
export async function refreshSeries({input='.pages-data',baseline='.pages-data-previous',archives=[],load=download,delay=550,gapsOnly=false}={}){
 const file=path.join(input,'series-recovery.json'),old=(await optional(file))?.series||{};
 const current=await read(path.join(input,'market.json')),base=await optional(path.join(baseline,'market.json'));
 const feeds=[...await Promise.all(archives.map(read)),base,await optional(path.join(input,'native-prices.json')),current].filter(Boolean);
 const index=indexPrices(feeds),series={};
 const macro=await macroAlternatives(load,await read(path.join(input,'macro-context.json')),await read(path.join(input,'macro-indicators.json')));
 for(const [id,s] of Object.entries({...old,...macro}))if(macroKeys.test(id)){
  const prev=old[id];series[id]=verifySeries(id,prev?.points.at(-1)[0]>s.points.at(-1)[0]?prev:s);
 }
 // Preserve earlier listings, with their original observation and retrieval dates.
 for(const [id,item] of Object.entries(old)){
  const symbol=stockKey.exec(id)?.[1];
  if(symbol&&item.archived&&item.quote&&!current.quotes['us:'+symbol]&&!base?.quotes?.['us:'+symbol])series[id]=verifySeries(id,item);
 }
 const symbols=Object.keys({...base?.quotes,...current.quotes}).filter(k=>k.startsWith('us:')&&(!gapsOnly||!current.quotes[k]?.quote||current.quotes[k]?.quote?.history?.length===1)&&
  (!current.quotes[k]||!(current.quotes[k].quote?.history?.length>=2)||base?.quotes[k]&&!(base.quotes[k].quote?.history?.length>=2)));
 let position=0;
 async function worker(){
  while(position<symbols.length){
   const key=symbols[position++],id='quote:'+key,ticker=key.slice(3),list=index.get(ticker)||[];
   const archived=!current.quotes[key],original=current.quotes[key]?.quote||base?.quotes[key]?.quote;
   let result=old[id],recovered;
   // Some catalogue entries lack a reported price currency. Never infer
   // it. Request the same listing independently and require a complete
   // validated USD chart before looking up supplementary price history.
   if(gapsOnly&&!original&&!list.length&&/^[A-Z]{1,6}$/.test(ticker)){
    try{
     const {text,retrievedAt}=await load('https://query1.finance.yahoo.com/v8/finance/chart/'+ticker+'?range=1mo&interval=1d');
     const {projectNativePrice}=await import('./native-prices-data.mjs');
     recovered=projectNativePrice(JSON.parse(text),'us',ticker,retrievedAt);
     list.push(recovered);
    }catch{/* Other reviewed sources can still provide a quote. */}
   }
   if(archived&&original?.history?.length>=2&&list.includes(original)&&original.provider==='yahoo'){
    let rows=original.history.map(r=>[r.date,r.close]);
    const file=await optional(path.join(baseline,'history','US-'+ticker+'.json'));
    const bars=completeBars(file,ticker,'US').slice(-252);
    if(bars.length>=2)rows=bars.map(r=>[r.date,r.rawClose,r.open,r.high,r.low,Number.isSafeInteger(r.volume)?r.volume:null]);
    result={label:original.name||ticker,source:'Yahoo Finance',sourceUrl:original.sourceUrl,unit:'USD',frequency:'D',
     retrievedAt:original.retrievedAt,note:'Daily prices from a prior publication.',points:rows};
   }else{
    const next=await priceSeries(ticker,list,load);
    if(next&&(!result||result.frequency==='5m'||next.frequency!=='5m'&&next.points.at(-1)[0]>=result.points.at(-1)[0]))result=next;
    if(delay)await wait(delay);
   }
   if(!result){console.warn('No history for '+ticker);continue;}
   const item={...result,archived};
   if(archived&&!item.quote&&original&&list.includes(original))item.quote=original;
   if(!archived&&item.quote?.provider==='yahoo'&&original)delete item.quote;
   if(recovered&&!item.quote)item.quote=recovered;
   try{series[id]=verifySeries(id,item);}catch(e){console.warn(e.message);}
  }
 }
 await Promise.all([worker(),worker()]);
 const feed={version:1,generatedAt:new Date().toISOString(),series};
 const tmp=file+'.'+process.pid+'.tmp';
 await writeFile(tmp,JSON.stringify(feed));await rename(tmp,file);
 return feed;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 await withSnapshotLock('.',async()=>{
  const args=process.argv.slice(2);
  const feed=await refreshSeries({archives:args.filter(a=>a!=='--gaps'),gapsOnly:args.includes('--gaps')});
  console.log('Supplementary series',Object.keys(feed.series).length);
 });
}
