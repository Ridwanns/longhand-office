// Usage: node scripts/backtest-trading.mjs [output] [snapshot] [--parallel] [--publish]
// Outputs are derived statistics. No account data or raw price files are exported.
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {sessions,forecasts,backtest,strategies,riskStats} from '../trading-math.js';

import {setupIds,setups,setupSeries} from '../quant-setups.js';
const modelIds=[...Object.keys(strategies),...setupIds];
const [dest='validation/trading',base='dist/office/data']=process.argv.slice(2).filter(a=>!a.startsWith('--'));
const read=async file=>JSON.parse(await readFile(join(base,file),'utf8'));
const manifest=await read('manifest.json');
const instruments=new Map(manifest.instruments.map(r=>[r.market+':'+r.ticker,r.instrumentType]));
const fee=5,slip=5;
const report={cutoff:manifest.cutoff,published:manifest.historyRevision||manifest.publishedAt,fee,slip,setups,markets:{}};
const rows=[],excluded=[],extra=[];
const average=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{if(!a.length)return null;const s=a.toSorted((a,b)=>a-b);return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2};
const round=x=>Number.isFinite(x)?+x.toFixed(6):null;
function summary(group){
 const n=group.length;
 const metrics={excess:median(group.map(r=>r.net-r.hold)),sortino:median(group.map(r=>r.sortino).filter(Number.isFinite)),mean:average(group.map(r=>r.net)),median:median(group.map(r=>r.net)),beat:group.filter(r=>r.net-r.hold>1e-12).length/n,
  positive:group.filter(r=>r.net>0).length/n,drawdown:median(group.map(r=>r.drawdown)),sharpe:median(group.map(r=>r.sharpe).filter(Number.isFinite)),
  active:group.filter(r=>r.trades>0).length,stress:median(group.map(r=>r.stress)),exposure:average(group.map(r=>r.exposure))};
 return Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,round(v)]));
}
const load=async r=>sessions(await read(r.file),r);
async function simulate(entry,offsets,output){
 const bars=await load(entry),signals=forecasts(bars),rules=setupSeries(bars);
 const mapped=Object.fromEntries(setupIds.map(k=>[k,rules.map(r=>({momentum:Number(!!r?.[k].active),riskWeight:1}))]));
 // Check the two evaluation boundaries against forecasts without any future bars.
 for(const offset of [252,504]){
  const end=bars.length-offset;
  if(end>=382&&JSON.stringify(setupSeries(bars.slice(0,end)).at(-1))!==JSON.stringify(rules[end-1]))throw Error('Setup prefix changed '+entry.ticker);
  if(end>=382&&JSON.stringify(forecasts(bars.slice(0,end)).at(-1))!==JSON.stringify(signals[end-1]))throw Error('Forecast prefix changed '+entry.ticker);
 }
 for(const offset of offsets){
  if(offset&&bars.length-offset<574)continue;
  const end=bars.length-offset,period=bars.slice(0,end);
  const available=signals.slice(0,end);

  for(const model of modelIds){
   // Managed multiplies momentum by riskWeight. Binary states use unit riskWeight.
   const r=mapped[model]?backtest(period,mapped[model].slice(0,end),'managed',fee,slip):backtest(period,available,model,fee,slip);
   if(!Number.isFinite(r.net)||r.path.length!==Math.min(253,end-321))throw Error('Invalid result for '+entry.ticker);
   let peak=1,holdDrawdown=0;
   for(const p of r.path){
    peak=Math.max(peak,p.hold);
    holdDrawdown=Math.min(holdDrawdown,p.hold/peak-1);
   }
   if(r.events.some(e=>!(period[e.index].volume>0)))throw Error('Blocked fill');
   const holdStress=r.holdStress,holdRisk=riskStats(r.path,'hold');
   output.push({market:entry.market,ticker:entry.ticker,start:r.path[0].date,end:r.path.at(-1).date,model,net:r.net,hold:r.hold,drawdown:r.drawdown,
    sortino:r.stats.sortino,holdSharpe:holdRisk.sharpe,holdSortino:holdRisk.sortino,sharpe:r.sharpe,trades:r.trades,turnover:r.turnover,exposure:r.exposure,stress:r.stress,holdDrawdown,holdStress,positiveVolumeBars:period.slice(r.start).filter(b=>b.volume>0).length,
    sessions:r.path.length-1,blocked:r.blocked,openWeight:r.openWeight,holdExposure:r.holdExposure,holdOpen:r.holdOpen,
    holdEntry:r.holdEntry===null?'':period[r.holdEntry].date});
  }
 }
}

async function runBatch(eligible,output){
 if(!isMainThread||!process.argv.includes('--parallel')){
  for(const e of eligible)await simulate(e,[252,0,504],output);
  return;
 }
 const {Worker}=await import('node:worker_threads');
 const parts=Array.from({length:6},()=>[]);
 eligible.forEach((entry,i)=>parts[i%parts.length].push(entry));
 const results=await Promise.all(parts.map(batch=>new Promise((resolve,reject)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:batch,argv:[dest,base]});
  worker.once('message',resolve);
  worker.once('error',reject);
  worker.once('exit',code=>{if(code)reject(Error('Backtest worker exit '+code))});
 })));
 for(const part of results)for(const row of part)output.push(row);
}
const {workerData,isMainThread,parentPort}=await import('node:worker_threads');
if(!isMainThread){
 await runBatch(workerData,rows);
 parentPort.postMessage(rows);
}else{
for(const market of ['US','IDX']){
 const universe=manifest.histories.filter(r=>r.market===market),dates=new Map(),omit={};
 const skip=(r,reason)=>{omit[reason]=(omit[reason]||0)+1;excluded.push({market,ticker:r.ticker,reason})};
 // Use the modal completed equity close in each timezone.
 const counts=new Map();
 for(const e of universe)if(e.modelCutoff&&e.modelCutoff<=manifest.cutoff&&instruments.get(market+':'+e.ticker)==='EQUITY')counts.set(e.modelCutoff,(counts.get(e.modelCutoff)||0)+1);
 const cutoff=[...counts].sort((a,b)=>b[1]-a[1]||b[0].localeCompare(a[0]))[0]?.[0];
 for(const r of universe){
  if(instruments.get(market+':'+r.ticker)!=='EQUITY'){skip(r,'Not a confirmed equity');continue}
  if(!r.modelCutoff||r.modelCutoff>manifest.cutoff){skip(r,'Missing or stale cutoff');continue}
  if(r.file!=='history/'+market+'-'+r.ticker+'.json'||!/^[A-Z0-9.-]+$/.test(r.ticker))throw Error('Invalid listing path');
  let bars;
  try{bars=await load(r)}catch(e){
   if(e.message!=='Invalid closing price or session order.')throw e;
   skip(r,'Invalid closing history');continue;
  }
  if(!bars.every(b=>Number.isFinite(b.adjusted)&&b.adjusted>0)){skip(r,'Missing adjusted price');continue}
  if(r.modelCutoff!==cutoff){
   if(bars.length>=382)await simulate(r,[0],extra);
   skip(r,'Missing or stale cutoff');continue;
  }
  if(bars.length<826){
   if(bars.length>=382)await simulate(r,[0],extra);
   skip(r,'Under 826 sessions');continue;
  }
  const key=bars.slice(-505).map(b=>b.date).join(',');
  if(!dates.has(key))dates.set(key,[]);
  dates.get(key).push(r);
 }
 // A common observed calendar per market (the mode, selected without returns).
 if(!dates.size)throw Error('No eligible historical sample for '+market);
 const [[calendar,eligible],...others]=[...dates].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 for(const [,entries] of others)for(const r of entries)skip(r,'Different session calendar');
 console.log(market,eligible.length,'eligible',omit);
 const result={cutoff,available:universe.length,count:eligible.length,omit,periods:[]};
 report.markets[market]=result;
 await runBatch(eligible,rows);
 const starts=calendar.split(',');
 const early=rows.filter(r=>r.market===market&&r.end===starts[0]);
 const startsByDate=Object.groupBy(early,r=>r.start);
 const prior=Object.keys(startsByDate).sort((a,b)=>startsByDate[b].length-startsByDate[a].length||a.localeCompare(b))[0];
 for(const start of [starts[0],starts[252],prior].filter(Boolean)){
  const group=rows.filter(r=>r.market===market&&r.start===start);
  const sample=group.filter(r=>r.model==='blend');
  const benchmark={mean:round(average(sample.map(r=>r.hold))),median:round(median(sample.map(r=>r.hold)))};
  benchmark.sharpe=round(median(sample.map(r=>r.holdSharpe).filter(Number.isFinite)));
  benchmark.sortino=round(median(sample.map(r=>r.holdSortino).filter(Number.isFinite)));
  benchmark.exposure=round(average(sample.map(r=>r.holdExposure)));
  benchmark.drawdown=round(median(sample.map(r=>r.holdDrawdown)));
  benchmark.stress=round(median(sample.map(r=>r.holdStress)));
  const models=Object.fromEntries(modelIds.map(m=>[m,summary(group.filter(r=>r.model===m))]));
  const liquid=group.filter(r=>r.positiveVolumeBars>=240);
  const sensitivity=Object.fromEntries(modelIds.map(m=>[m,round(median(liquid.filter(r=>r.model===m).map(r=>r.net)))]));
  sensitivity.hold=round(median(liquid.filter(r=>r.model==='blend').map(r=>r.hold)));
  result.periods.push({start,count:sample.length,blocked:group.reduce((s,r)=>s+r.blocked,0),
   open:group.filter(r=>r.openWeight>0).length,end:group[0].end,benchmark,models,sensitivity,thin:sample.filter(r=>r.positiveVolumeBars<240).length});
 }
}
const earlier=rows.filter(r=>r.end<=report.markets[r.market].periods[0].start);
const main=rows.filter(r=>r.end>report.markets[r.market].periods[0].start);
await mkdir(dest,{recursive:true});
const csv=(items,cols=Object.keys(rows[0]))=>items.length===0?cols.join(',')+'\r\n':[Object.keys(items[0]),...items.map(r=>Object.values(r))].map(line=>line.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
await writeFile(join(dest,'strategy-results.csv'),csv(main));
await writeFile(join(dest,'earlier.csv'),csv(earlier));
await writeFile(join(dest,'short.csv'),csv(extra));
await writeFile(join(dest,'excluded.csv'),csv(excluded,['market','ticker','reason']));
await writeFile(join(dest,'market-study.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(join(dest,'trading-study.js'),'// Generated by scripts/backtest-trading.mjs from a dated, local snapshot.\nexport const marketStudy='+JSON.stringify(report,null,2)+';\n');
if(process.argv.includes('--publish')){
 const file=join(base,'leaderboard.json');
 await writeFile(file+'.tmp',JSON.stringify(report));
 await rename(file+'.tmp',file);
}
console.log(main.length,earlier.length,extra.length,'comparisons',excluded.length,'exclusions');
}
