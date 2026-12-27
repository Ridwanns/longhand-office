import {adaptYahooPublication,adaptLegacyQuote,adaptSec} from './market-data-adapters.js';
const cache=new Map();
export const MARKET_PROVIDERS=[
 {id:'yahoo',name:'Yahoo Finance',markets:'US / IDX',datasets:'Published quotes, daily OHLCV, selected fundamental snapshots',connection:'Existing dated publication',authorization:'Existing public-source pipeline; not a new data licence',refresh:'Reloads published files; no real-time entitlement'},
 {id:'pluang',name:'Pluang',markets:'US / IDX where supplied',datasets:'Validated JSON / CSV imports; supplied intervals only',connection:'Direct Office connection not authorized',authorization:'Official MCP documented; a separate Office grant and permitted data use remain unresolved',refresh:'Manual imports only; the chat connector is not an Office background feed'},
 {id:'flowless',name:'Flowless',markets:'IDX · local edition',datasets:'Existing daily-close reference read',connection:'Checked only when selected',authorization:'Owner-operated local source; no new ingestion',refresh:'Reads the existing local service; no silent Yahoo substitution'},
 {id:'sec',name:'SEC filings',markets:'US · existing filing subset',datasets:'Annual same-filing evidence where available',connection:'Existing dated publication',authorization:'Official filing evidence; annual is not TTM',refresh:'Reloads existing evidence files; does not acquire new filings'}
];
async function json(path,signal){
 const response=await fetch(path,{credentials:'omit',cache:'no-store',signal:signal||AbortSignal.timeout(25000)});
 if(!response.ok)throw Error('Selected source unavailable (HTTP '+response.status+'). No other provider was substituted.');
 // The full US + IDX price file includes all quotes. Keep individual sources
 // at their existing limit and count decoded bytes even on compressed feeds.
 const mb=path.href===new URL('./data/market.json',import.meta.url).href?32:12;
 const limit=mb*1_000_000,reader=response.body?.getReader();
 if(!reader)throw Error('Selected source returned an empty response.');
 async function oversized(){
  await reader.cancel().catch(()=>{});
  throw Error('Source response exceeds '+mb+' MB.');
 }
 try{
  if(Number(response.headers.get('content-length'))>limit)return await oversized();
  const decoder=new TextDecoder(),parts=[];
  let bytes=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>limit)return await oversized();
   parts.push(decoder.decode(value,{stream:true}));
  }
  parts.push(decoder.decode());
  return JSON.parse(parts.join(''));
 }finally{reader.releaseLock()}
}
export async function loadMarketSource(provider,market,symbol,{signal,force=false}={}){
 if(!['US','IDX'].includes(market)||!(market==='US'?/^[A-Z]{1,6}(?:-[A-Z])?$/:/^[A-Z]{4}$/).test(symbol))throw Error('Choose a valid US or IDX ticker and market.');const key=provider+'|'+market+'|'+symbol;if(!force&&cache.has(key))return cache.get(key);let dataset;
 if(provider==='yahoo'){
  const [directory,prices,fundamentals]=await Promise.all(['manifest.json','market.json','fundamentals.json'].map(f=>json(new URL('./data/'+f,import.meta.url),signal)));if(directory.format!=='longhand-public-market-data'||directory.version!==1||!Array.isArray(directory.histories)||fundamentals.format!=='longhand-public-fundamentals'||fundamentals.version!==1||!Array.isArray(fundamentals.records))throw Error('Invalid existing publication directory.');const entry=directory.histories.find(h=>h.market===market&&h.ticker===symbol),quote=prices.quotes?.[(market==='US'?'us':'idx')+':'+symbol]?.quote||null,fundamental=fundamentals.records.find(f=>f.market===market&&f.ticker===symbol)||null;let history=null;
  if(entry){if(entry.file!=='history/'+market+'-'+symbol+'.json')throw Error('Unexpected published history path.');history=await json(new URL('./data/'+entry.file,import.meta.url),signal);if(history.metadata?.retrievedAt!==entry.retrievedAt)throw Error('Directory and history acquisition vintages differ.');}dataset=adaptYahooPublication({history,quote,fundamental,publishedAt:prices.publishedAt});
 }else if(provider==='flowless'){
  if(market!=='IDX')throw Error('Flowless supports the existing IDX source only.');if(location.pathname!=='/'||document.querySelector('.browser-notice'))throw Error('Flowless requires the local Node.js edition. Static Pages cannot access the owner service.');const q=await json('/api/market/flowless/price?'+new URLSearchParams({symbol,asOf:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}),signal);dataset=adaptLegacyQuote(q,'idx');
 }else if(provider==='sec'){
  if(market!=='US')throw Error('The existing SEC evidence feed supports US filings only.');const feed=await json(new URL('./data/sec-fundamentals.json',import.meta.url),signal),record=feed.records?.find(r=>r.ticker===symbol);if(!record)throw Error('This issuer is not in the existing SEC publication. No substitute fundamentals were used.');dataset=adaptSec(record);
 }else if(provider==='pluang')throw Error('Direct Pluang access is not authorized in Office. Inspect an authorized market-only JSON/CSV file instead. No connector credentials are inherited.');else throw Error('Select an implemented provider or import a normalized dataset.');cache.set(key,dataset);return dataset;
}
