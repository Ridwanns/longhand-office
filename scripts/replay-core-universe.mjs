// Run from the project root after replay-published-models.mjs. Each worker reads only published rows.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {readFileSync,writeFileSync} from 'node:fs';
import {forecast} from '../quant-math.js';
const root='validation/market-replay/';
if(isMainThread){
 const samples=JSON.parse(readFileSync(root+'risk.json'));
 const count=Math.min(6,availableParallelism());
 const groups=await Promise.all(Array.from({length:count},(_,i)=>new Promise((resolve,reject)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:samples.filter((_,j)=>j%count===i)});
  worker.once('message',resolve);
  worker.once('error',reject);
  worker.once('exit',code=>{if(code)reject(Error('Forecast worker failed'));});
 })));
 const rows=groups.flat().sort((a,b)=>a.localeCompare(b));
 if(rows.length!==samples.length*8)throw Error('Incomplete replay');
 writeFileSync(root+'core-universe.csv',['market,ticker,start,cutoff,horizon,model,count,rmse_log,mae_log',...rows].join('\n')+'\n');
 console.log(samples.length,'histories',rows.length,'model scores');
}else{
 const rows=[];
 for(const {market,ticker,start,cutoff,n} of workerData){
  const file=JSON.parse(readFileSync('.pages-data/history/'+market+'-'+ticker+'.json'));
  const p=file.rows.filter(r=>r.complete&&r.date>=start&&r.date<=cutoff).map(r=>r.adjustedClose);
  if(p.length!==n||!p.every(v=>Number.isFinite(v)&&v>0))throw Error('Unexpected price sample '+ticker);
  const returns=p.slice(1).map((v,i)=>Math.log(v/p[i]));
  for(const h of [5,20]){
   const f=forecast(returns,h);
   for(const m of f.models){
    let sq=0,absolute=0,previous=-1;
    for(const row of m.scores){
     const {origin:o,targetEnd:t}=row;
     if(o<previous||t!==o+h||t>=returns.length)throw Error('Unordered forecasts');
     const actual=Math.log(p[t+1]/p[o+1]),e=actual-row.prediction;
     if(!Number.isFinite(e)||Math.abs(row.actual-actual)>1e-10)throw Error('Return mismatch');
     previous=t;sq+=e*e;absolute+=Math.abs(e);
    }
    if(!m.count||m.scores.length!==m.count||Math.abs(Math.sqrt(sq/m.count)-m.rmse)>1e-10||Math.abs(absolute/m.count-m.mae)>1e-10)throw Error('Score mismatch');
    rows.push([market,ticker,start,cutoff,h,m.name,m.count,m.rmse,m.mae].join(','));
   }
  }
 }
 parentPort.postMessage(rows);
}
