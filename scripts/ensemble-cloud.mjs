import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {assertPatchedNode} from './node-security.mjs';
import {openState,requireState,sha} from './ensemble-state.mjs';
import {freezeWave,reviewMember,summarize} from './ensemble-forward.mjs';
import {projectPagesHistory} from './pages-data.mjs';
import {validateClosingHistory} from '../portfolio-close-prices.js';
import {validDate} from '../quant-contract.js';
import {publicReview} from './ensemble-report.mjs';

const now=()=>new Date().toISOString(),horizons=[5,20];
const day=86400000;
const references={US:['AAPL','MSFT','AMZN','NVDA','SPY'],IDX:['BBCA','BBRI','BMRI','TLKM','ASII']};

export async function publication(dir){
 const raw=await readFile(join(dir,'manifest.json'),'utf8'),m=JSON.parse(raw);
 requireState(m.format==='longhand-public-market-data'&&m.version===1&&Array.isArray(m.histories)&&
  Number.isFinite(Date.parse(m.publishedAt))&&Date.parse(m.publishedAt)<=Date.now()&&
  new Set(m.histories.map(e=>e.file)).size===m.histories.length,'Invalid public source directory.');
 for(const e of m.histories)requireState(['US','IDX'].includes(e.market)&&/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/.test(e.ticker)&&
  e.file==='history/'+e.market+'-'+e.ticker+'.json','Invalid source path.');
 const read=e=>readFile(join(dir,e.file),'utf8');
 const source={publishedAt:m.publishedAt,manifestHash:sha(raw)};
 async function history(entry){
  const data=validateClosingHistory(JSON.parse(await read(entry)),entry);
  requireState(Date.parse(data.metadata.retrievedAt)<=Date.parse(source.publishedAt)+300000);
  return data;
 }
 return {source,read,history,entries:market=>m.histories.filter(e=>e.market===market)};
}

// A progress indicator, never a substitute for a constituent's own prices.
// Do not launch a full scan until at least three reference listings agree.
export async function progress(wave,pub){
 const {market,cutoff}=wave,dates=new Map();
 const entries=pub.entries(market).filter(e=>references[market].includes(e.ticker));
 let available=0;
 for(const entry of entries){
  const data=await pub.history(entry);
  if(!data.rows.some(r=>r.complete&&r.date===cutoff))continue;
  available++;
  for(const row of data.rows)if(row.complete&&row.date>cutoff&&Number.isFinite(row.adjustedClose)&&row.adjustedClose>0)
   dates.set(row.date,(dates.get(row.date)||0)+1);
 }
 requireState(available>=3,'Insufficient reference histories.');
 const days=[...dates.keys()].filter(d=>dates.get(d)>=3).sort();
 return {asOf:days.at(-1)||cutoff,sessions:days.length};
}

// The public chart subset cannot represent the complete US wave. Acquire each
// remaining symbol from the same daily Yahoo source, retaining the original anchor.
export async function acquireUS(ticker,cutoff,asOf,fetcher=fetch){
 requireState(/^[A-Z]{1,6}(?:-[A-Z]{1,3})?$/.test(ticker)&&validDate(cutoff)&&validDate(asOf)&&asOf>=cutoff);
 const params=new URLSearchParams({interval:'1d',period1:String(Date.parse(cutoff)/1000-86400),
  period2:String((Date.parse(asOf)+day)/1000),events:'div,splits'});
 const response=await fetcher('https://query1.finance.yahoo.com/v8/finance/chart/'+ticker+'?'+params,{
  signal:AbortSignal.timeout(18000),redirect:'error',headers:{Accept:'application/json','User-Agent':'LonghandOffice-public-market-snapshots/1.0'}});
 if(!response.ok)throw Object.assign(Error('Daily data unavailable.'),{status:response.status});
 const chunks=[];let size=0;
 for await(const chunk of response.body){
  size+=chunk.byteLength;
  requireState(size<=4000000,'US source exceeds limit.');
  chunks.push(chunk);
 }
 const raw=JSON.parse(Buffer.concat(chunks).toString('utf8')),retrievedAt=now();
 const data=projectPagesHistory(raw,{market:'US',ticker},retrievedAt);
 return validateClosingHistory(data,{market:'US',ticker,currency:'USD',retrievedAt,rows:data.rows.length});
}

export async function runGroup(record,pub,{getUS=acquireUS,clock=now,delay=220}={}){
 const {wave,previous,prior}=record,{market,cutoff,members}=wave;
 const {asOf,sessions}=await progress(wave,pub);
 const index=new Map(pub.entries(market).map(e=>[e.ticker,e]));
 requireState(!previous||asOf>=previous.group.asOf,'Refusing a regressed market date.');
 const same=previous?.group.asOf===asOf&&Date.parse(clock())-Date.parse(previous.group.checkedAt)<day;
 if(same&&!previous.retry.length)return previous.group;
 const retry=new Set(previous?.retry||[]),status={},added=[],missing=[];
 const queue=members.filter(member=>!same||retry.has(member.ticker));
 queue.sort((a,b)=>Number(retry.has(b.ticker))-Number(retry.has(a.ticker)));
 let next=0,backoffUntil=0,limits=0,loaded=0;
 const start=Date.now();
 async function obtain(ticker){
  const entry=index.get(ticker);
  if(entry&&entry.latestCompleted>=asOf)return pub.history(entry);
  if(market==='IDX')return entry?pub.history(entry):null;
  if(limits>=3||Date.now()-start>25*60000)return null;
  for(let n=0;n<2;n++){
   await pause(Math.max(delay,backoffUntil-Date.now()));
   if(limits>=3)return null;
   try{return await getUS(ticker,cutoff,asOf);}
   catch(e){
    if(e.status!==429)throw e;
    backoffUntil=Date.now()+60000;
    limits++;
   }
  }
  return null;
 }
 async function check(member){
  const {ticker}=member;
  if(sessions<5){status[ticker]=['pending','pending'];return;}
  let data;
  try{data=await obtain(ticker);}catch{data=null;}
  if(!data)missing.push(ticker);
  else loaded++;
  const checkedAt=clock();
  const history=data&&{...data,rows:data.rows.filter(r=>r.date<=asOf)};
  const publishedAt=index.get(ticker)?.retrievedAt===data?.metadata?.retrievedAt?pub.source.publishedAt:checkedAt;
  status[ticker]=horizons.map(h=>{
   const id=ticker+':'+h,old=prior.get(id);
   if(sessions<h)return 'pending';
   const result=reviewMember(wave,member,h,history,publishedAt,checkedAt,old);
   if(result.state==='scored'&&!old){
    added.push([id,result.outcome]);
    prior.set(id,result.outcome);
   }
   return result.state;
  });
 }
 await Promise.all(Array.from({length:3},async()=>{while(next<queue.length)await check(queue[next++]);}));
 if(sessions>=5&&!loaded&&!same)throw Error('Source outage. The last verified review is retained.');
 if(same){
  for(const {ticker} of members)if(!status[ticker])status[ticker]=previous.status[ticker];
 }
 const windows=horizons.map((h,i)=>{
  const rows=members.map(({ticker})=>({state:status[ticker][i],outcome:prior.get(ticker+':'+h)}));
  const {scored,pending,withheld,models}=summarize(rows);
  requireState(scored+pending+withheld===members.length);
  return {h,scored,pending,withheld,scores:models};
 });
 const group={market,registeredAt:wave.registeredAt,cutoff,asOf,sessions,checkedAt:clock(),windows};
 await record.save(added,{group,status,retry:missing});
 return group;
}

export async function reviewCloud(state,pub,options={}){
 const groups=[];
 for(const market of ['IDX','US']){
  let record=await state.load(market);
  if(!record){
   requireState(market==='IDX','The original US cohort cannot be replaced.');
   const entries=pub.entries('IDX');
   requireState(entries.length>0,'Missing IDX directory.');
   const wave=await freezeWave('IDX',entries,pub.source,pub.read,options.clock);
   if(wave.waiting){
    groups.push({market,cutoff:wave.cutoff||null,windows:[]});
    continue;
   }
   await state.register(wave,sha(JSON.stringify(wave)));
   record=await state.load('IDX');
  }
  groups.push(await runGroup(record,pub,options));
 }
 return publicReview({version:1,at:now(),publishedAt:pub.source.publishedAt,groups});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 assertPatchedNode();
 requireState(process.env.GITHUB_REPOSITORY==='Ridwanns/longhand-office'&&process.env.GITHUB_REF==='refs/heads/main');
 const dir=resolve('.tools/ensemble-data');
 const key=Buffer.from(process.env.ENSEMBLE_WAVE_KEY||'','base64');
 delete process.env.ENSEMBLE_WAVE_KEY;
 const state=await openState(dir,key),pub=await publication('.pages-data');
 const lastReport=publicReview(JSON.parse(await readFile(join(dir,'ensemble-review.json'),'utf8')));
 for(const group of lastReport.groups){
  if(!group.registeredAt)continue;
  const frozen=await state.load(group.market);
  requireState(frozen?.wave.registeredAt===group.registeredAt&&frozen.wave.cutoff===group.cutoff&&
   frozen.previous?.group.asOf===group.asOf,'Cloud checkpoint differs from the last public registration.');
 }
 const report=await reviewCloud(state,pub);
 await writeFile(join(dir,'ensemble-review.json'),JSON.stringify(report)+'\n');
 for(const group of report.groups){
  console.log(group.market,group.cutoff,group.windows.map(({h,scored,pending,withheld})=>({h,scored,pending,withheld})));
 }
}
