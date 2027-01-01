// The training grid advances from each stock's first retained price. Evaluation
// uses the original paired protocol. Every feature is recomputed from prices.
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {availableParallelism} from 'node:os';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {acquirePublishedHistory} from './quant-data.mjs';
import {adaptiveForecaster} from '../adaptive-forecast.js';
import {shrinkageForecast} from '../shrinkage-forecast.js';
import {origins} from './equity-pairs.mjs';

const shift=isMainThread?process.argv.includes('--shift'):workerData.shift;
const root=shift?'validation/ensemble/shift/':'validation/ensemble/';
const dir=isMainThread?(process.argv.slice(2).find(a=>a!=='--shift')||'.pages-data'):workerData.dir;
const read=file=>readFileSync(dir+'/'+file,'utf8');
const header='market,ticker,h,origin,target,actual,DampedAR,Adaptive,Shrinkage,variance,train,test\n';
const hash='71d34e67504b0eff3d97029a5131911c10071ab7b4ce28100a97555d7a046e24';
if(isMainThread){
 const raw=read('manifest.json');
 if(createHash('sha256').update(raw).digest('hex')!==hash)throw Error('Expected the original paired snapshot');
 const {histories,format,version,publishedAt}=JSON.parse(raw);
 mkdirSync(root,{recursive:true});
 const jobs=Math.min(8,Math.max(1,availableParallelism()-2));
 let done=0;
 const counts=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
  const entries=histories.filter((_,j)=>j%jobs===i);
  const worker=new Worker(new URL(import.meta.url),{workerData:{i,dir,entries,shift,manifest:{format,version,publishedAt}}});
  worker.on('message',msg=>{
   if(msg.total!==undefined)return resolve(msg.total);
   if(++done%500===0)console.log(done,'/',histories.length);
  });
  worker.on('error',reject);
  worker.on('exit',code=>{if(code)reject(Error('Input worker failed '+code));});
 })));
 if(done!==histories.length)throw Error('Incomplete universe');
 writeFileSync(root+'inputs.csv',header);
 for(let i=0;i<jobs;i++)appendFileSync(root+'inputs.csv',readFileSync(root+i+'.csv'));
 writeFileSync(root+'source.json',JSON.stringify({hash,publishedAt,done,rows:counts.reduce((a,b)=>a+b,0)}));
 console.log(readFileSync(root+'source.json','utf8'));
}else{
 const {entries,i,manifest}=workerData,file=root+i+'.csv';
 let total=0;
 writeFileSync(file,'');
 for(const entry of entries){
  const {market,ticker,modelCutoff:cutoff}=entry;
  if(cutoff){
   const data=await acquirePublishedHistory({market,ticker,cutoff,horizon:20,basis:'adjusted',historySource:'published-yahoo'},
    name=>name==='manifest.json'?JSON.stringify({...manifest,histories:[entry]}):read(name));
   const rows=data.observations;
   if(rows.at(-1).date!==cutoff||rows.length!==entry.modelObservations||ticker.includes(','))throw Error('Invalid segment '+ticker);
   if(data.metadata.instrumentType==='EQUITY'){
    const prices=rows.map(r=>r.price),test=new Set(origins(rows)),lines=[];
    for(const h of [5,20]){
     const at=adaptiveForecaster(prices,h);
     const train=new Set();
     const selected=new Set();
     if(shift){
      for(const start of test)for(const offset of (h===5?[5,10,15]:[10])){
       const t=start+offset;
       if(rows[t+h]?.date.slice(0,4)!==rows[start].date.slice(0,4))continue;
       if(test.has(t)||selected.has(t))throw Error('Repeated shifted origin');
       selected.add(t);
      }
     }else{
      for(let t=252;t+h<rows.length;t+=20){train.add(t);selected.add(t);}
      for(const t of test)selected.add(t);
     }
     for(const t of selected){
      const {ar,prediction,variance}=shrinkageForecast(prices,t,h);
      const adaptive=at(t).prediction;
      const actual=Math.log(prices[t+h]/prices[t]);
      lines.push([market,ticker,h,rows[t].date,rows[t+h].date,actual,ar,adaptive,prediction,
       variance,Number(train.has(t)),Number(test.has(t))].join(',')+'\n');
     }
    }
    total+=lines.length;
    appendFileSync(file,lines.join(''));
   }
  }
  parentPort.postMessage({});
 }
 parentPort.postMessage({total});
}
