import {validatePublicQuote,usAlternateListing} from '../public-quote-contract.js';
import {parseAlternateClose,warrantHistory} from './us-close-sources.mjs';

const valid=v=>Number.isFinite(v)&&v>0;
const asc=(a,b)=>a[0].localeCompare(b[0]);
const num=s=>/^\$?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s)?Number(s.replace(/[$,]/g,'')):null;
const testSymbol=/^(?:[AMNP]TEST(?:-[AHIXZ])?|ZTST)$/;
export const publicSymbol=ticker=>ticker.replace(/-WTA$/,'.WSA').replace(/-WT$/,'.WS').replace(/-RI$/,'.RT').replace(/-P([A-Z])$/,'.PR$1').replace(/-UN$/,'.U').replace('-','.');
function bar(date,close,o,h,l,vol){
 if(!valid(close))return [];
 if([o,h,l].every(valid)&&l<=Math.min(close,o)&&Math.max(close,o)<=h)
  return [[date,close,o,h,l,Number.isSafeInteger(vol)&&vol>=0?vol:null]];
 return [[date,close]];
}
export function nasdaqHistory(text,symbol){
 const {data,status}=JSON.parse(text);
 if(!/^[A-Z]{1,6}$/.test(symbol)||data?.symbol!==symbol||status?.rCode!==200||data.tradesTable?.headers?.close!=='Close/Last')return [];
 return data.tradesTable.rows.flatMap(r=>{
  const parts=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec(r.date);
  if(!parts||!r.close.startsWith('$'))return [];
  return bar(parts[3]+'-'+parts[1]+'-'+parts[2],num(r.close),num(r.open),num(r.high),num(r.low),num(r.volume));
 }).sort(asc);
}
export function stockAnalysisHistory(html,symbol){
 const code=publicSymbol(symbol);
 if(!html.includes('('+code+') Stock Price History')||!html.includes('uid:"'+code+'"')||
  !html.includes('curr:{main:"USD",price:"USD"')||!html.includes('bu:"/stocks/'+code.toLowerCase()+'/"'))return [];
 if(/-WTA?$/.test(symbol)&&!html.includes('· Warrants</div>'))return [];
 if(symbol.endsWith('-RI')&&!html.includes('· Rights</div>'))return [];
 const body=html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)?.[1]||'';
 return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([,row])=>{
  const cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(([,s])=>s.replace(/<[^>]*>/g,'').trim());
  if(cells.length!==8||!/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(cells[0]))return [];
  const date=new Date(cells[0]+' UTC').toISOString().slice(0,10);
  return bar(date,num(cells[4]),num(cells[1]),num(cells[2]),num(cells[3]),num(cells[7]));
 }).sort(asc);
}
export function intraday(text,symbol,at){
 const r=JSON.parse(text).chart?.result?.[0],m=r?.meta;
 if(m?.symbol!==symbol||m.currency!=='USD'||!['NMS','NGM','NCM','NYQ','ASE','PCX','BTS','BATS'].includes(m.exchangeName)||
    m.exchangeTimezoneName!=='America/New_York'||m.dataGranularity!=='5m')return [];
 const q=r.indicators.quote[0],p=m.currentTradingPeriod.regular;
 return r.timestamp.flatMap((t,i)=>t>=p.start&&t<=p.end&&t*1000<=Date.parse(at)?
  bar(new Date(t*1000).toISOString(),q.close[i],q.open[i],q.high[i],q.low[i],q.volume[i]):[]);
}
export function indexPrices(snapshots){
 const bySymbol=new Map();
 for(const data of snapshots)for(const [k,{quote:q}] of Object.entries(data.quotes)){
  if(!q||!k.startsWith('us:')||!/^us:[A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI|WI))?$/.test(k))continue;
  const t=k.slice(3);
  try{validatePublicQuote(q,'us',t,data.publishedAt||data.generatedAt);}catch{continue;}
  if(!bySymbol.has(t))bySymbol.set(t,[]);
  bySymbol.get(t).push(q);
 }
 return bySymbol;
}
export async function priceSeries(symbol,quotes,load){
 const spec=usAlternateListing(symbol);
 let last=quotes.at(-1);
 const sourceUrl='https://finance.yahoo.com/quote/'+symbol+'/';
 function pack(source,url,at,note,points,frequency='D'){
  if(!points.length)return;
  return {label:last?.name||symbol,source,sourceUrl:url,retrievedAt:at,note,points,unit:'USD',frequency};
 }
 const candidates=[];let history;
 if(spec?.provider==='massive'){
  const q=quotes.findLast(q=>q.provider==='massive');
  if(q)candidates.push(q);
  try{const {text,retrievedAt}=await load(spec.url);
   candidates.push(parseAlternateClose(text,symbol,retrievedAt).quote);
   history=warrantHistory(text,symbol,retrievedAt);}catch{}
 }
 const close=candidates.sort((a,b)=>a.marketDate.localeCompare(b.marketDate)).at(-1);
 if(close?.history.length>=2){
  last=close;
  const points=history?.at(-1)[0]===close.marketDate&&history.at(-1)[1]===close.price?history:close.history.map(r=>[r.date,r.close]);
  return {...pack('Massive',close.sourceUrl,close.retrievedAt,'Warrant · '+close.sourceSymbol+' · published daily prices.',points),quote:close};
 }
 if(!last)return;
 if(!testSymbol.test(symbol)){
  const until=new Date(),start=new Date(until);start.setUTCFullYear(start.getUTCFullYear()-1);
  const day=d=>d.toISOString().slice(0,10);
  if(!symbol.includes('-')){
   try{
    const {text,retrievedAt}=await load('https://api.nasdaq.com/api/quote/'+symbol+'/historical?assetclass=stocks&fromdate='+day(start)+'&todate='+day(until)+'&limit=260');
    const rows=nasdaqHistory(text,symbol);
    if(rows.length>=2)return pack('Nasdaq','https://www.nasdaq.com/market-activity/stocks/'+symbol.toLowerCase()+'/historical',retrievedAt,'Daily prices as published. A close does not imply trading volume.',rows);
   }catch{}
  }
  try{
   const url='https://stockanalysis.com/stocks/'+publicSymbol(symbol).toLowerCase()+'/history/';
   const {text,retrievedAt}=await load(url);
   const rows=stockAnalysisHistory(text,symbol);
   if(rows.length>=2)return pack('Stock Analysis',url,retrievedAt,'Daily prices as published, adjusted for stock splits.',rows);
  }catch{}
 }
 const yahoo=quotes.filter(q=>q.provider==='yahoo'&&q.sourceUrl===sourceUrl);
 const days=new Map();
 for(const q of yahoo)days.set(q.marketDate,q.price);
 if(days.size>=2){
  const at=yahoo.map(q=>q.retrievedAt).sort().at(-1);
  return pack('Yahoo Finance',sourceUrl,at,(testSymbol.test(symbol)?'Test symbol · ':'')+'Archived session snapshots. Gaps between dates are unobserved.',[...days].sort(asc),'S');
 }
 try{
  const {text,retrievedAt}=await load('https://query1.finance.yahoo.com/v8/finance/chart/'+symbol+'?interval=5m&range=1d');
  const points=intraday(text,symbol,retrievedAt);
  if(points.length)return pack('Yahoo Finance',sourceUrl,retrievedAt,'Intraday · 5-minute intervals, New York time. Only reported bars are shown.',points,'5m');
 }catch{}
 return pack('Yahoo Finance',sourceUrl,last.retrievedAt,'One reported session. No change can be inferred.',[[last.marketDate,last.price]],'S');
}
