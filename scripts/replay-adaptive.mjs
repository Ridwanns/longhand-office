// Offline, fixed-vintage experiment. See docs/adaptive-protocol.md.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {availableParallelism} from 'node:os';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {acquirePublishedHistory} from './quant-data.mjs';
import {adaptiveForecaster,ADAPTIVE_VERSION} from '../adaptive-forecast.js';
import {fitAR,fitRidge,mean,MIN_OBSERVATIONS} from '../quant-math.js';
import {riseForecaster,RISE_VERSION} from '../rise-probability.js';
import {dampedAR} from '../advanced-math.js';

const read=file=>readFileSync('.pages-data/'+file,'utf8');
const pilot=new Set(['US:AAPL','US:MSFT','US:NVDA','US:SPY','IDX:ASII','IDX:BBCA','IDX:BBRI','IDX:TLKM']);
const probability=isMainThread?process.argv.includes('--probability'):workerData.probability;
const first=probability?'2025-01-01':'2026-01-01',split='2026-12-11',last='2026-12-30';
const columns=probability?['market','ticker','group','horizon','origin','target','up','frequency','rose','count']:['market','ticker','group','horizon','origin','target','actual','Adaptive','lower','upper','Zero','Mean','AR1','Ridge','DampedAR'];
const root='validation/adaptive/';
const countBy=items=>Object.fromEntries(Object.entries(Object.groupBy(items,x=>x)).map(([k,a])=>[k,a.length]));

async function replay(entry,manifest){
 const {ticker,market,modelCutoff:cutoff}=entry;
 if(!cutoff)return {status:'no model cutoff',rows:[]};
 if(cutoff>last)throw Error('Cutoff exceeds protocol date');
 const dataset=await acquirePublishedHistory({ticker,market,cutoff,horizon:20,basis:'adjusted',historySource:'published-yahoo'},
  file=>file==='manifest.json'?JSON.stringify({...manifest,histories:[entry]}):read(file));
 const history=dataset.observations;
 if(history.at(-1).date!==cutoff||history.length!==entry.modelObservations)throw Error('Unmatched model segment');
 const group=pilot.has(market+':'+ticker)?'pilot':dataset.metadata.instrumentType;
 const prices=history.map(r=>r.price),returns=prices.slice(1).map((p,i)=>Math.log(p/prices[i]));
 const rows=[];
 for(const horizon of [5,20]){
  const at=probability?riseForecaster(prices,horizon):adaptiveForecaster(prices,horizon);
  for(let end=prices.length-1;end-horizon>=MIN_OBSERVATIONS-1&&history[end].date>=first;end-=horizon){
   const t=end-horizon,origin=history[t].date,target=history[end].date;
   if(probability){
    const {up,frequency,count}=at(t);
    if(!(up>0&&up<1&&frequency>=0&&frequency<=1))throw Error('Invalid probability');
    rows.push([market,ticker,group,horizon,origin,target,up,frequency,Number(prices[end]>prices[t]),count].join(','));
    continue;
   }
   const {prediction,interval}=at(t);
   const row={market,ticker,group,horizon,origin,target,actual:Math.log(prices[end]/prices[t]),Adaptive:prediction,
    lower:interval?.lower??null,upper:interval?.upper??null,Zero:0,Mean:horizon*mean(returns.slice(0,t))};
   if(target>split){
    row.AR1=fitAR(returns,t-1,horizon).prediction;
    row.Ridge=fitRidge(returns,t-1,horizon).prediction;
    row.DampedAR=dampedAR(prices,t,horizon).prediction;
   }
   if(Object.values(row).some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Non-finite replay');
   rows.push(columns.map(k=>row[k]).join(','));
  }
 }
 return {status:rows.length?'evaluated':'no mature target in evaluation period',rows};
}

if(!isMainThread){
 const lines=[],statuses=[];
 for(const entry of workerData.entries){
  try{
   const {status,rows}=await replay(entry,workerData.manifest);
   statuses.push(status);
   lines.push(...rows);
  }catch(e){throw Error(entry.market+' '+entry.ticker+' · '+e.message,{cause:e});}
 }
 parentPort.postMessage({lines,statuses});
}else{
 const raw=read('manifest.json'),sha256=createHash('sha256').update(raw).digest('hex');
 if(sha256!=='71d34e67504b0eff3d97029a5131911c10071ab7b4ce28100a97555d7a046e24')throw Error('Snapshot differs from the precommitted experiment.');
 const {format,version,publishedAt,histories}=JSON.parse(raw);
 const workers=Math.min(6,Math.max(1,availableParallelism()-2));
 const parts=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{probability,manifest:{format,version,publishedAt},entries:histories.filter((_,j)=>j%workers===i)}});
  worker.on('message',resolve);
  worker.on('error',reject);
  worker.on('exit',code=>{if(code)reject(Error('Worker stopped '+code));});
 })));
 const status=parts.flatMap(p=>p.statuses),lines=parts.flatMap(p=>p.lines).sort();
 if(lines.some(row=>row.split(',').length!==columns.length))throw Error('Worker output format mismatch');
 if(status.length!==histories.length)throw Error('Incomplete replay');
 mkdirSync(root,{recursive:true});
 writeFileSync(root+(probability?'probability.csv':'paired.csv'),columns.join(',')+'\n'+lines.join('\n')+'\n');
 console.log({version:probability?RISE_VERSION:ADAPTIVE_VERSION,publishedAt,sha256,histories:status.length,coverage:countBy(status),pairs:lines.length});
}
