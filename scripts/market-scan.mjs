// Public research only. The ticker directory contains no predictions, portfolios or prices.
import {readFile,writeFile,mkdir,rename,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {acquireUS,publication} from './ensemble-cloud.mjs';
import {requireState,sha} from './ensemble-state.mjs';
import {intelligenceSnapshot} from './intelligence-data.mjs';
import {relativeWindow} from '../market-intelligence.js';
import {validDate} from '../quant-contract.js';
import {addMetrics} from './stock-metrics.mjs';
import {checkMetrics} from '../stock-tools.js';
import {attachPrevious} from '../daily-changes.js';
import {addSectors} from './market-sectors.mjs';
import {collectStatements,fetchRates} from './scorecard-statements.mjs';
import {addFinancialScores,reviewTargets} from './scorecard-finance.mjs';
import {fillExchangeRates,supplementStatements} from './scorecard-sources.mjs';
import {addActivity} from './stock-metrics.mjs';

const horizon=[5,20,60],positive=x=>Number.isFinite(x)&&x>0;
const round=x=>Number.isFinite(x)?+x.toFixed(7):null;
const clock=()=>new Date().toISOString();
const directory=new URL('../sources/intelligence-us.txt',import.meta.url);
export async function usDirectory(){
 const symbols=(await readFile(directory,'utf8')).trim().split(/\r?\n/);
 requireState(symbols.length===5798&&sha(JSON.stringify(symbols))==='6e8b55561329e5039d59a73418a18b19b974433c73807f8945d6daf2366f9e01','Unexpected US intelligence universe.');
 return symbols;
}

// An intraday index observation must never be compared with a final stock close.
export function commonHistory(c,entries){
 const references=c.market==='US'?['AAPL','MSFT','AMZN','NVDA','SPY']:['BBCA','BBRI','BMRI','TLKM','ASII'];
 const dates=entries.filter(e=>references.includes(e.ticker)&&validDate(e.latestCompleted)).map(e=>e.latestCompleted).sort().reverse();
 requireState(dates.length>=3,'Missing completed market reference dates.');
 const history=c.history.filter(p=>p.date<=dates[2]).slice(-61).map(({date,close})=>({date,close}));
 requireState(history.length>=2&&history.every(({date,close},i)=>validDate(date)&&positive(close)&&(!i||date>history[i-1].date)),'Invalid benchmark dates.');
 return history;
}

// Keep only the consecutive suffix common to both instruments. A gap in the
// 60-session window need not suppress a shorter comparison that is complete.
export function projectSeries(data,context,ticker){
 const {metadata:m,rows}=data,{history,market,currency}=context;
 requireState(m.market===market&&m.ticker===ticker&&m.instrumentType==='EQUITY'&&m.provider==='yahoo'&&m.currency===currency,'Incompatible listing.');
 const date=history.at(-1).date,stock=rows.filter(r=>r.complete&&r.date<=date).slice(-61);
 const last=stock.at(-1),prev=stock.at(-2);
 if(!last||last.date!==date||!positive(last.rawClose))return null;
 const day=prev?.date===history.at(-2).date&&positive(prev.rawClose)?round(100*(last.rawClose/prev.rawClose-1)):null;
 const path=[];
 for(let i=1;i<=Math.min(history.length,stock.length);i++){
  const p=stock.at(-i);
  if(p.date!==history.at(-i).date||!positive(p.adjustedClose))break;
  path.unshift(+(100*p.adjustedClose/last.adjustedClose).toPrecision(11));
 }
 return {day,path,retrievedAt:m.retrievedAt,close:last.rawClose};
}

export function measure(c,ticker,series){
 const path=series?.path||[],rows=path.map((price,i)=>({price,date:c.history.at(i-path.length).date}));
 const instrument={ticker,market:c.market,currency:c.currency};
 const study={instrument,series:{basis:'adjusted',symbol:ticker,currency:c.currency,rows}};
 return horizon.map(h=>{
  const end=relativeWindow(study,c,h)?.at(-1);
  return end?[round(end.stock),round(end.spread)]:null;
 });
}

export function sameSession(cache,context){
 if(cache?.market!=='US'||context.market!=='US'||cache.index!==context.index||
    !Array.isArray(cache.history)||!Array.isArray(cache.rows)||cache.rows.length!==5798||
    cache.history.map(r=>r?.date).join()!==context.history.map(r=>r.date).join())return new Map();
 const usable=new Map();
 for(const item of cache.rows){
  if(!item||typeof item.retrievedAt!=='string')continue;
  const {ticker,day,path,retrievedAt}=item;
  if(usable.has(ticker))return new Map();
  if(!Array.isArray(path)||!path.length||path.length>context.history.length||path.at(-1)!==100||!path.every(positive)||
     !(day===null||Number.isFinite(day)&&day>=-100)||!Number.isFinite(Date.parse(retrievedAt))||
     Date.parse(retrievedAt)>Date.now()||retrievedAt.slice(0,10)<context.history.at(-1).date)continue;
  usable.set(ticker,{day,path,retrievedAt,source:['trading','archive'].includes(item.source)?item.source:undefined});
 }
 return usable;
}

// Only whole, date-matched series may supplement an absent or shorter history.
// Never patch a missing close with the last trade or combine two price windows.
export function projectTrading(tuples,context,ticker,published){
 const {market,currency,history}=context;
 requireState(Array.isArray(tuples)&&tuples.length>0&&tuples.length<=10000&&
  published.slice(0,10)>=history.at(-1).date&&Date.parse(published)<=Date.now());
 let last='';
 const rows=tuples.slice(-61).map(tuple=>{
  requireState(Array.isArray(tuple)&&tuple.length===7&&validDate(tuple[0])&&tuple[0]>last&&
   positive(tuple[4])&&(tuple[5]===null||positive(tuple[5])));
  last=tuple[0];
  return {date:last,complete:true,rawClose:tuple[4],adjustedClose:tuple[5]};
 });
 requireState(last===history.at(-1).date);
 const metadata={market,currency,ticker,provider:'yahoo',instrumentType:'EQUITY',retrievedAt:published};
 const series=projectSeries({rows,metadata},context,ticker);
 return {...series,source:'trading'};
}

export async function retainedSeries(dir){
 const read=async name=>JSON.parse(await readFile(join(dir,name+'.json'),'utf8'));
 const [manifest,screen,original]=await Promise.all([read('manifest'),read('screener'),
  readFile(new URL('../sources/intelligence-returns.json',import.meta.url),'utf8').then(JSON.parse)]);
 requireState(sha(JSON.stringify(original))==='4ad76e604bfae3b84631eece03919521509f13b185e5a620414a6ee48660d043','Unexpected reference performance paths.');
 const index=new Map(manifest.tradingHistories.map(e=>[e.market+':'+e.ticker,e]));
 return async (context,ticker)=>{
  const {market,currency,history}=context,date=history.at(-1).date;
  const entry=index.get(market+':'+ticker);
  if(entry&&entry.modelCutoff===date&&screen.dates[market]===date){
   requireState(entry.currency===currency&&/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/.test(ticker)&&
    entry.file==='trading-bars/'+market+'-'+ticker+'.bin');
   const buf=await readFile(join(dir,entry.file));
   requireState(buf.length<2000000);
   const tuples=JSON.parse(gunzipSync(buf,{maxOutputLength:2000000}));
   return projectTrading(tuples,context,ticker,screen.published);
  }
  if(market===original.market&&context.index===original.index&&date===original.date&&
     sha(JSON.stringify(history.map(p=>p.date)))===original.datesHash){
   const profile=original.profiles.find(r=>r.ticker===ticker);
   if(profile)return {...profile,source:'archive'};
  }
  return null;
 };
}

export async function scanGroup(c,instruments,tickers,pub,{prior,getUS,retainedPath,closes,delay=210,budget=24*60000}={}){
 const {market,index,currency,indicators,indexRetrievedAt,retained}=c;
 const entries=pub.entries(market),history=commonHistory(c,entries);
 const context={market,index,currency,history},date=history.at(-1).date;
 const cached=sameSession(prior,context);
 const listed=new Map(instruments.filter(x=>x.market===market).map(x=>[x.ticker,x]));
 const byTicker=new Map(entries.map(e=>[e.ticker,e]));
 const start=Date.now(),rows=Array(tickers.length);
 let cursor=0,limited=false,requests=0,reused=0;
 async function collect(i){
  const ticker=tickers[i],info=listed.get(ticker),entry=byTicker.get(ticker);
  const eligible=info?.currency===currency&&info.instrumentType==='EQUITY';
  let data=null;
  if(eligible&&entry&&entry.latestCompleted>=date){
   try{data=projectSeries(await pub.history(entry),context,ticker);}catch{ /* Unverified history stays out of the comparison. */ }
  }
  if(eligible&&!data&&cached.has(ticker)){data=cached.get(ticker);reused++;}
  if(eligible&&!data&&market==='US'&&getUS&&!limited&&Date.now()-start<budget){
   await pause(delay);
   if(!limited)try{
    requests++;
    data=projectSeries(await getUS(ticker,history[0].date,date),context,ticker);
   }catch(error){if([401,403,429].includes(error.status))limited=true;}
  }
  if(eligible&&retainedPath&&(!data||data.path.length<61)){
   let priorPath;
   try{priorPath=await retainedPath(context,ticker);}catch{priorPath=null;}
   if(priorPath&&(!data||priorPath.path.length>data.path.length&&
      data.path.every((v,j)=>Math.abs(v-priorPath.path.at(j-data.path.length))<=1e-6)))data=priorPath;
  }
  if(positive(data?.close))closes?.set(market+':'+ticker,data.close);
  const f=eligible&&c.breadth.date===date&&Object.hasOwn(c.multiples,ticker)?c.multiples[ticker]:null;
  const pe=positive(f?.pe)?f.pe:null;
  rows[i]={ticker,name:eligible?String(info.name||ticker).slice(0,150):ticker,
   day:data?.day??null,path:data?.path||[],retrievedAt:data?.retrievedAt??null,returns:measure(context,ticker,data),
   source:data?.source,pe,earningsAt:pe?f.retrievedAt:null};
 }
 await Promise.all(Array.from({length:3},async()=>{while(cursor<tickers.length)await collect(cursor++);}));
 const breadth={date,reference:history.at(-2).date,up:0,down:0,flat:0,universe:rows.length};
 for(const {day} of rows)if(Number.isFinite(day))breadth[Math.abs(day)<=0.00001?'flat':day>0?'up':'down']++;
 const pes=rows.map(x=>x.pe).filter(positive).sort((a,b)=>a-b),count=pes.length;
 const median=count?(pes[Math.floor((count-1)/2)]+pes[Math.floor(count/2)])/2:null;
 const coverage=horizon.map((h,i)=>rows.filter(r=>r.returns[i]).length);
 console.log('Market intelligence',market,date,JSON.stringify({stocks:rows.length,requests,reused,limited,coverage,breadth,count}));
 return {...context,breadth,median,count,indicators,indexRetrievedAt,retained,coverage,rows};
}

// Trading Lab computes volume / mean of the preceding 20 bars, rounded to
// four decimals. Do not substitute the three-month liquidity input.
export function attachRelativeVolume(group,feed){
 const {market,breadth,rows}=group;
 if(feed?.schema!==5||!Array.isArray(feed.rows)||feed.dates?.[market]!==breadth.date||
    typeof feed.published!=='string'||!(Date.parse(feed.published)<=Date.now())||feed.published.slice(0,10)<breadth.date)return;
 const byTicker=new Map();
 for(const item of feed.rows){
  if(item?.market!==market||item.date!==breadth.date||item.key!==market+':'+item.ticker)continue;
  const valid=Number.isFinite(item.volume)&&item.volume>=0&&Number.isFinite(item.rvol)&&item.rvol>=0;
  byTicker.set(item.ticker,valid&&!byTicker.has(item.ticker)?item.rvol:null);
 }
 for(const row of rows){
  const ratio=byTicker.get(row.ticker);
  if(Number.isFinite(ratio)&&row.path.length)row.rvol=ratio;
 }
}

export async function buildScan(dir,options={}){
 const [pub,raw,snapshot,us]=await Promise.all([publication(dir),readFile(join(dir,'manifest.json'),'utf8'),intelligenceSnapshot(dir),usDirectory()]);
 requireState(sha(raw)===pub.source.manifestHash,'Publication changed during scan.');
 const manifest=JSON.parse(raw);
 const facts=JSON.parse(await readFile(join(dir,'fundamentals.json'),'utf8'));
 requireState(snapshot.publishedAt===pub.source.publishedAt&&facts.publishedAt===snapshot.publishedAt&&
  facts.format==='longhand-public-fundamentals'&&facts.version===1&&Array.isArray(facts.records),'Mismatched financial data.');
 const ids=manifest.instruments.filter(x=>x.market==='IDX'&&x.instrumentType==='EQUITY'&&x.currency==='IDR').map(x=>x.ticker).sort();
 requireState(ids.length>0&&new Set(ids).size===ids.length&&ids.every(t=>/^[A-Z]{4}$/.test(t)),'Invalid IDX universe.');
 const quotes=JSON.parse(await readFile(join(dir,'market.json'),'utf8'));
 requireState(quotes.publishedAt===snapshot.publishedAt&&quotes.quotes,'Mismatched financial quotes.');
 const groups=[],closes=new Map();
 const trading=await readFile(join(options.tradingDir||dir,'screener.json'),'utf8').then(JSON.parse).catch(()=>null);
 for(const [market,tickers] of [['US',us],['IDX',ids]]){
  const group=await scanGroup(snapshot[market],manifest.instruments,tickers,pub,{...options,closes});
  requireState(group.coverage[0]>0,'No matching '+market+' histories.');
  addMetrics(group,facts.records,snapshot.publishedAt);
  checkMetrics(group,snapshot.publishedAt);
  console.log('Stock scorecard, breakout and risk coverage',market,JSON.stringify(group.metrics));
  groups.push(group);
 }
 let extra=options.extra||new Map();
 let rates=options.rates||new Map(),statements=options.statements||new Map();
 if(options.collect){
  const fx=fetchRates().catch(()=>{console.warn('No ECB rates. Foreign totals remain unconverted.');return new Map();});
  const review=reviewTargets(groups,quotes.quotes,snapshot.publishedAt,closes);
  let stopYahoo=false;
  statements=await collectStatements(groups,options.previous,{review,onStop:()=>{stopYahoo=true;}});
  await supplementStatements(groups,facts.records,statements,options.previous,{stopYahoo});
  rates=await fx;
  extra=await fillExchangeRates(groups,statements,rates);
 }
 for(const g of groups){
  addFinancialScores(g,facts.records,quotes.quotes,snapshot.publishedAt,closes,statements,rates,Date.now(),extra.get(g.market));
  addActivity(g,facts.records,snapshot.publishedAt);
  attachRelativeVolume(g,trading);
  console.log('Market activity cards',g.market,g.activity.complete,'of',g.rows.length);
  checkMetrics(g,snapshot.publishedAt);
  const prior=options.previous?.find(p=>p?.market===g.market);
  attachPrevious(g,prior);
  addSectors(g,manifest.instruments,prior);
  console.log('Sector coverage and previous scorecard',g.market,g.sectors?.covered,g.previous?.date??'pending');
  console.log('Financial coverage',g.market,JSON.stringify(g.financials));
 }
 requireState(sha(await readFile(join(dir,'manifest.json')))===pub.source.manifestHash,'Publication changed during scan.');
 return {version:1,publishedAt:snapshot.publishedAt,at:clock(),groups};
}

// Keep one local, public-data-only scan across server restarts. Local and
// published scans have different coverage and must never share a baseline.
export async function localScan(dir,cacheDir,build=buildScan){
 const file=join(cacheDir,'latest.json');
 let previous;
 try{
  if((await stat(file)).size<=26000000){
   const old=JSON.parse(await readFile(file,'utf8'));
   if(old?.version===1&&Array.isArray(old.groups)&&old.groups.length===2)previous=old.groups;
  }
 }catch{ /* First local visit, or an unreadable cache. */ }
 const scan=await build(dir,{previous}),body=JSON.stringify(scan);
 if(!scan.groups.some(g=>previous?.find(p=>p?.market===g.market)?.breadth?.date>g.breadth.date)){
  try{
   await mkdir(cacheDir,{recursive:true});
   const temp=join(cacheDir,'pending-'+process.pid+'.json');
   await writeFile(temp,body);
   await rename(temp,file);
  }catch{console.warn('Previous local market scan could not be saved.');}
 }
 return body;
}

async function priorScan(){
 try{
  const r=await fetch('https://ridwanns.github.io/longhand-office/data/market-scan.json',{redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!r.ok)return;
  const parts=[];let size=0;
  for await(const chunk of r.body){
   size+=chunk.length;
   if(size>26000000)return;
   parts.push(chunk);
  }
  const cache=JSON.parse(Buffer.concat(parts).toString('utf8'));
  if(cache.version===1&&Array.isArray(cache.groups)&&cache.groups.length===2&&cache.groups.every(g=>g?.market))return cache.groups;
 }catch{console.warn('Previous public scan unavailable. Refreshing from source.');}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const previous=await priorScan(),prior=previous?.find(g=>g.market==='US');
 const retainedPath=await retainedSeries('dist/office/data');
 const data=await buildScan('.pages-data',{prior,getUS:acquireUS,retainedPath,previous,tradingDir:'dist/office/data',collect:process.argv.includes('--financials')});
 const {priorHistory,publishLedger}=await import('./publish-signal-history.mjs');
 const archive=await priorHistory();
 for(const prior of previous||[]){
  if(prior.signalArchive&&!archive.some(r=>r.market===prior.market&&r.date===prior.breadth.date)){
   throw Error('Published signal history is missing or stale');
  }
 }
 await publishLedger('dist/office/data',data,archive);
 for(const group of data.groups)group.signalArchive=1;
 await writeFile('dist/office/data/market-scan.json',JSON.stringify(data));
}
