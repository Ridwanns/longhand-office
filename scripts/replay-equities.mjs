// Offline. Run from the repository root with the retained December snapshot.
import {readFileSync,mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {availableParallelism} from 'node:os';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {acquirePublishedHistory} from './quant-data.mjs';
import {columns,pairedRows,origins} from './equity-pairs.mjs';

const root='validation/paired-equities/';
const dataDir=(isMainThread?process.argv.includes('--previous'):workerData.previous)?'.pages-data-previous':'.pages-data';
const read=file=>readFileSync(dataDir+'/'+file,'utf8');
const fingerprint='71d34e67504b0eff3d97029a5131911c10071ab7b4ce28100a97555d7a046e24';
if(isMainThread){
 const raw=read('manifest.json');
 if(createHash('sha256').update(raw).digest('hex')!==fingerprint)throw Error('Wrong snapshot');
 const {histories,format,version,publishedAt}=JSON.parse(raw);
 if(new Set(histories.map(x=>x.market+':'+x.ticker)).size!==histories.length)throw Error('Duplicate entry');
 const n=Math.min(10,Math.max(1,availableParallelism()-2));
 mkdirSync(root,{recursive:true});
 let done=0,count=0;
 const parts=await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
  const entries=histories.filter((_,j)=>j%n===i);
  const worker=new Worker(new URL(import.meta.url),{workerData:{i,entries,previous:dataDir==='.pages-data-previous',manifest:{format,version,publishedAt}}});
  worker.on('message',m=>{
   if(m.part)return resolve(m);
   done++;
   count+=m.count;
   if(done%250===0)console.log(new Date().toISOString(),done,'/',histories.length,count,'pairs');
  });
  worker.on('error',reject);
  worker.on('exit',code=>{if(code)reject(Error('Worker failed '+code));});
 })));
 if(done!==histories.length)throw Error('Incomplete universe');
 const report=parts.flatMap(p=>p.part).sort((a,b)=>(a.market+a.ticker).localeCompare(b.market+b.ticker));
 writeFileSync(root+'coverage.json',JSON.stringify({fingerprint,publishedAt,count,report}));
 // Keep memory bounded and use a stable order even when worker completion order varies.
 writeFileSync(root+'pairs.csv',columns.join(',')+'\n');
 for(let i=0;i<n;i++)appendFileSync(root+'pairs.csv',readFileSync(root+i+'.csv'));
 console.log({done,count,publishedAt,fingerprint});
}else{
 const {entries,i,manifest}=workerData,file=root+i+'.csv',part=[];
 writeFileSync(file,'');
 for(const entry of entries){
  const {market,ticker,modelCutoff:cutoff}=entry;
  const record={market,ticker,status:'noCutoff',origins:0,singular:{5:0,20:0}};
  let count=0;
  if(cutoff){
   if(cutoff>'2026-12-30')throw Error('Cutoff exceeds protocol');
   const data=await acquirePublishedHistory({ticker,market,cutoff,horizon:20,basis:'adjusted',historySource:'published-yahoo'},
    name=>name==='manifest.json'?JSON.stringify({...manifest,histories:[entry]}):read(name));
   const rows=data.observations;
   if(rows.at(-1).date!==cutoff||rows.length!==entry.modelObservations)throw Error('Mismatched segment '+ticker);
   if(data.metadata.instrumentType!=='EQUITY')record.status='ETF';
   else if(!(record.origins=[...origins(rows)].length))record.status='short';
   else{
    const {results,singular}=pairedRows(rows);
    count=results.length;
    if(count+singular[5]+singular[20]!==2*record.origins)throw Error('Lost targets');
    record.singular=singular;
    record.status=count?'scored':'rank';
    appendFileSync(file,results.map(r=>{
     const row={market,ticker,...r};
     return columns.map(k=>row[k]).join(',')+'\n';
    }).join(''));
   }
  }
  part.push(record);
  parentPort.postMessage({count});
 }
 parentPort.postMessage({part});
}
