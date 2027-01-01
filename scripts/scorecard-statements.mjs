// Public issuer totals only. Share-class and ADR ratios are never inferred.
import {setTimeout as pause} from 'node:timers/promises';
import {validDate} from '../quant-contract.js';

const day=86400000,finite=Number.isFinite;
const fields=['trailingNetIncomeCommonStockholders','quarterlyCommonStockEquity','quarterlyTotalAssets'];
const stamp=()=>new Date().toISOString();
const money=x=>typeof x==='string'&&/^[A-Z]{3}$/.test(x);
const symbolFor=(market,ticker)=>market==='IDX'?ticker+'.JK':ticker;
const issued=(at,now)=>typeof at==='string'&&finite(Date.parse(at))&&Date.parse(at)<=now;
export function validStatement(s,market,ticker,date,now=Date.now()){
 return s?.symbol===symbolFor(market,ticker)&&s.market===market&&money(s.currency)&&
  validDate(s.end)&&s.end<=date&&Date.parse(date)-Date.parse(s.end)<=400*day&&
  issued(s.at,now)&&s.end<=s.at.slice(0,10)&&now-Date.parse(s.at)<=30*day&&
  finite(s.income)&&finite(s.equity)&&finite(s.assets)&&s.assets>0&&s.equity<=s.assets;
}
export function readStatement(payload,market,ticker,date,at=stamp()){
 const symbol=symbolFor(market,ticker),feed=payload?.timeseries;
 if(!Array.isArray(feed?.result)||feed.error)throw Error('Statement response unavailable.');
 const rows=new Map();
 for(const entry of feed.result){
  const field=entry.meta?.type?.[0];
  if(entry.meta?.symbol?.length!==1||entry.meta.symbol[0]!==symbol||!fields.includes(field)||rows.has(field))throw Error('Statement identity mismatch.');
  const items=entry[field]??[];
  if(!Array.isArray(items))throw Error('Invalid statement series.');
  const latest=items.filter(v=>validDate(v?.asOfDate)&&v.asOfDate<=date).sort((a,b)=>b.asOfDate.localeCompare(a.asOfDate));
  if(latest.length>1&&latest[0].asOfDate===latest[1].asOfDate)throw Error('Ambiguous statement period.');
  rows.set(field,latest[0]);
 }
 const [profit,equity,assets]=fields.map(k=>rows.get(k));
 if(!profit||profit.periodType!=='TTM'||![equity,assets].every(v=>v?.periodType==='3M'&&
  v.asOfDate===profit.asOfDate&&v.currencyCode===profit.currencyCode))return null;
 const s={market,symbol,end:profit.asOfDate,at,currency:profit.currencyCode,income:profit.reportedValue?.raw,
  equity:equity.reportedValue?.raw,assets:assets.reportedValue?.raw};
 return validStatement(s,market,ticker,date,Date.parse(at))?s:null;
}

export async function request(url,max,fetcher){
 const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000),
  headers:{'User-Agent':'LonghandOffice-public-market-snapshots/1.0'}});
 if(!r.ok)throw Object.assign(Error('Public source unavailable.'),{status:r.status});
 const parts=[];let size=0;
 for await(const chunk of r.body){
  size+=chunk.byteLength;
  if(size>max)throw Error('Oversized public response.');
  parts.push(chunk);
 }
 return Buffer.concat(parts).toString('utf8');
}
export async function fetchStatement(market,ticker,date,fetcher=fetch){
 if(!(market==='US'?/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/.test(ticker):market==='IDX'&&/^[A-Z]{4}$/.test(ticker))||!validDate(date))throw Error('Invalid statement target.');
 const symbol=symbolFor(market,ticker),end=Date.parse(date)/1000+86400;
 const url='https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/'+symbol+
  '?symbol='+symbol+'&type='+fields.join(',')+'&period1='+(end-86400*440)+'&period2='+end;
 return readStatement(JSON.parse(await request(url,300000,fetcher)),market,ticker,date);
}

// Each reference rate is units per euro. No carried-forward rate on holidays.
export function ecbRates(xml){
 const rates=new Map();
 if(!xml.includes('http://www.ecb.int/vocabulary/2002-08-01/eurofxref')||!xml.includes('European Central Bank'))throw Error('Unrecognized FX source.');
 for(const [,date,items] of xml.matchAll(/<Cube\s+time=["']([\d-]+)["']\s*>([\s\S]*?)<\/Cube>/g)){
  if(!validDate(date)||rates.has(date))throw Error('Invalid FX day.');
  const values=new Map([['EUR',1]]);
  for(const [,code,raw] of items.matchAll(/<Cube\s+currency=["']([A-Z]{3})["']\s+rate=["']([0-9.]+)["']\s*\/>/g)){
   if(values.has(code)||!finite(+raw)||+raw<=0)throw Error('Invalid FX rate.');
   values.set(code,+raw);
  }
  rates.set(date,values);
 }
 return rates;
}
export async function fetchRates(fetcher=fetch){
 return ecbRates(await request('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml',750000,fetcher));
}

// Recheck statements weekly, retry empty results daily. Untried listings go
// first after a partial run. Interleave markets so an interruption serves both.
export async function collectStatements(groups,previous=[],options={}){
 const {get=fetchStatement,clock=Date.now,interval=245,budget=720000,review=new Set()}=options;
 const start=clock(),result=new Map(),queues=[];
 if(!Array.isArray(previous))previous=[];
 for(const {market,breadth,rows} of groups){
  const prior=previous.find(c=>c?.market===market&&Array.isArray(c.rows));
  const records=new Map((prior?.rows||[]).map(r=>[r?.ticker,r?.finance]));
  const queue=[];
  for(const {ticker,profit} of rows){
   const key=market+':'+ticker,old=records.get(ticker),date=breadth.date;
   if(profit&&!review.has(key))continue;
   const s=old?.statement,ok=!s?.origin&&validStatement(s,market,ticker,date,start);
   const checked=ok?s.at:(!s||s.origin)&&issued(old?.checked,start)?old.checked:null;
   if(ok){
    const {symbol,end,at,currency,income,equity,assets}=s;
    result.set(key,{statement:{market,symbol,end,at,currency,income,equity,assets},status:'retained'});
   }else if(checked)result.set(key,{checked,status:'empty'});
   const last=checked?Date.parse(checked):0;
   if(start-last>=(ok?7:1)*day)queue.push({market,ticker,key,date,last});
  }
  queues.push(queue.sort((a,b)=>a.last-b.last));
 }
 const tasks=[];
 for(let i=0;queues.some(q=>q.length>i);i++)for(const q of queues)if(q[i])tasks.push(q[i]);
 let next=0,failed=0,consecutive=0,halt=false;
 // Stagger requests across both markets. Stop on an access restriction.
 async function worker(){
  while(!halt&&next<tasks.length&&clock()-start<budget){
   const {market,ticker,key,date}=tasks[next++];
   try{
    const statement=await get(market,ticker,date);
    if(statement&&!validStatement(statement,market,ticker,date,clock()))throw Error('Invalid public statement.');
    if(statement)result.set(key,{statement,status:'collected'});
    else if(!result.has(key))result.set(key,{status:'empty',checked:new Date(clock()).toISOString()});
    consecutive=0;
   }catch(error){
    failed++;consecutive++;
    if(!result.has(key))result.set(key,{status:'failed'});
    if([401,403,429].includes(error.status)||consecutive>=6){halt=true;options.onStop?.();}
   }
   if(interval&&!halt&&next<tasks.length)await pause(interval*3);
  }
 }
 await Promise.all([worker(),pause(interval).then(worker),pause(interval*2).then(worker)]);
 console.log('Statement collection',JSON.stringify({due:tasks.length,attempted:next,failed,halt,remaining:tasks.length-next}));
 return result;
}
