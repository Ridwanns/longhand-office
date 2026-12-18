// Node-only offline replay of the same return models used by Research Lab.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {acquirePublishedHistory} from './quant-data.mjs';
import {forecastSuite,dampedAR,normalizedAdvancedSource} from '../advanced-math.js';

const root='validation/advanced-replay/';
const read=name=>readFileSync('.pages-data/'+name,'utf8');
const names=['Zero','Mean','AR1','Ridge','OLS','KNN50','Boosting','DampedAR'];
const pilot=new Set(['US:AAPL','US:MSFT','US:NVDA','US:SPY','IDX:ASII','IDX:BBCA','IDX:BBRI','IDX:TLKM']);
if(isMainThread){
 mkdirSync(root,{recursive:true});
 const {format,version,publishedAt,histories}=JSON.parse(read('manifest.json'));
 const workers=Math.min(10,Math.max(1,availableParallelism()-2));
 let done=0;
 const parts=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{entries:histories.filter((_,j)=>j%workers===i),manifest:{format,version,publishedAt}}});
  w.on('message',msg=>{
   if(msg.tick){if(++done%100===0)console.log('Processed',done,'of',histories.length);}
   else resolve(msg);
  });
  w.on('error',reject);
  w.on('exit',code=>{if(code)reject(Error('Worker stopped '+code));});
 })));
 const coverage=parts.flatMap(x=>x.coverage).sort(),predictions=parts.flatMap(x=>x.predictions).sort();
 if(coverage.length!==2*histories.length||done!==histories.length)throw Error('Replay incomplete');
 writeFileSync(root+'coverage.csv',['market,ticker,type,pilot,horizon,observations,targets,status,cutoff,source_hash',...coverage].join('\n')+'\n');
 writeFileSync(root+'predictions.csv',['market,ticker,type,pilot,horizon,origin,target,last_training_target,actual,'+names.join(','),...predictions].join('\n')+'\n');
 console.log('Completed',coverage.length,'instrument horizons and',predictions.length,'targets');
}else{
 const coverage=[],predictions=[];
 for(const entry of workerData.entries){
  const {market,ticker,modelCutoff:cutoff}=entry;
  const meta=JSON.parse(read(entry.file)).metadata;
  const key=[market,ticker,meta.instrumentType,Number(pilot.has(market+':'+ticker))];
  const report=(h,n,targets,status)=>coverage.push([...key,h,n,targets,status,cutoff,meta.sourceHash].join(','));
  if(!cutoff){
   if(entry.rows>=350)throw Error('Unexpected unpublished cutoff '+ticker);
   for(const h of [5,20])report(h,null,0,'no model cutoff');
  }else{
   const d=await acquirePublishedHistory({market,ticker,cutoff,horizon:20,basis:'adjusted',historySource:'published-yahoo'},
    file=>file==='manifest.json'?JSON.stringify({...workerData.manifest,histories:[entry]}):read(file));
   const source=normalizedAdvancedSource({market,ticker,cutoff,currency:meta.currency,basis:'adjusted',provider:meta.source,retrievedAt:meta.retrievedAt,rows:d.observations});
   const prices=source.rows.map(x=>x.price),dates=source.rows.map(x=>x.date);
   if(prices.some((p,i)=>i&&Math.abs(Math.log(p/prices[i-1]))>=5)){
    for(const h of [5,20])report(h,prices.length,0,'extreme log return');
   }else for(const f of forecastSuite(prices,dates)){
    report(f.horizon,prices.length,f.rows.length,f.rows.length?'evaluated':'insufficient mature targets');
    let last=-1;
    for(const row of f.rows){
     if(row.audit.lastTrainingTarget>row.origin||row.origin<last||row.target!==row.origin+f.horizon||row.target>=prices.length)throw Error('Invalid chronology '+ticker);
     last=row.target;
     const pred={...row.predictions,DampedAR:dampedAR(prices,row.origin,f.horizon).prediction};
     if(names.some(k=>!Number.isFinite(pred[k])&&!(k==='OLS'&&pred[k]===null)))throw Error('Invalid predictions '+ticker);
     predictions.push([...key,f.horizon,row.date,row.targetDate,dates[row.audit.lastTrainingTarget],row.actual,...names.map(k=>pred[k])].join(','));
    }
   }
  }
  parentPort.postMessage({tick:true});
 }
 parentPort.postMessage({coverage,predictions});
}
