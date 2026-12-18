// Run after building Pages: node scripts/backtest-trading.mjs [output directory]
// Outputs are derived statistics. No account data or raw price files are exported.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {sessions,forecasts,backtest,strategies} from '../trading-math.js';

const dest=process.argv[2]||'validation/trading';
const read=async file=>JSON.parse(await readFile(join('dist/office/data',file),'utf8'));
const manifest=await read('manifest.json');
const instruments=new Map(manifest.instruments.map(r=>[r.market+':'+r.ticker,r.instrumentType]));
const fee=5,slip=5;
const report={cutoff:manifest.cutoff,published:manifest.publishedAt,fee,slip,markets:{}};
const rows=[],excluded=[];
const average=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{if(!a.length)return null;const s=a.toSorted((a,b)=>a-b);return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2};
const round=x=>Number.isFinite(x)?+x.toFixed(6):null;
function summary(group){
 const n=group.length;
 const metrics={mean:average(group.map(r=>r.net)),median:median(group.map(r=>r.net)),beat:group.filter(r=>r.net>r.hold).length/n,
  positive:group.filter(r=>r.net>0).length/n,drawdown:median(group.map(r=>r.drawdown)),sharpe:median(group.map(r=>r.sharpe).filter(Number.isFinite)),
  active:group.filter(r=>r.trades>0).length,stress:median(group.map(r=>r.stress)),exposure:average(group.map(r=>r.exposure))};
 return Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,round(v)]));
}
for(const market of ['US','IDX']){
 const universe=manifest.histories.filter(r=>r.market===market),dates=new Map(),omit={};
 const skip=(r,reason)=>{omit[reason]=(omit[reason]||0)+1;excluded.push({market,ticker:r.ticker,reason})};
 const load=async r=>sessions(await read(r.file),r);
 for(const r of universe){
  if(instruments.get(market+':'+r.ticker)!=='EQUITY'){skip(r,'Not a confirmed equity');continue}
  if(r.modelCutoff!==manifest.cutoff){skip(r,'Missing or stale cutoff');continue}
  if(r.file!=='history/'+market+'-'+r.ticker+'.json'||!/^[A-Z0-9.-]+$/.test(r.ticker))throw Error('Invalid listing path');
  const bars=await load(r);
  if(bars.length<826){skip(r,'Under 826 sessions');continue}
  if(!bars.every(b=>Number.isFinite(b.adjusted)&&b.adjusted>0)){skip(r,'Missing adjusted price');continue}
  const key=bars.slice(-505).map(b=>b.date).join(',');
  if(!dates.has(key))dates.set(key,[]);
  dates.get(key).push(r);
 }
 // A common observed calendar per market (the mode, selected without returns).
 const [[calendar,eligible],...others]=[...dates].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 for(const [,entries] of others)for(const r of entries)skip(r,'Different session calendar');
 console.log(market,eligible.length,'eligible',omit);
 const result={available:universe.length,count:eligible.length,omit,periods:[]};
 report.markets[market]=result;
 for(const entry of eligible){
  const bars=await load(entry),signals=forecasts(bars);
  for(const offset of [252,0]){
   const end=bars.length-offset,period=bars.slice(0,end);
   const active=period.slice(-253).filter(r=>r.volume>0).length;
   for(const model of Object.keys(strategies)){
    const r=backtest(period,signals.slice(0,end),model,fee,slip);
    if(!Number.isFinite(r.net)||r.path.length!==253)throw Error('Invalid result for '+entry.ticker);
    let peak=1,holdDrawdown=0;
    for(const p of r.path){
     peak=Math.max(peak,p.hold);
     holdDrawdown=Math.min(holdDrawdown,p.hold/peak-1);
    }
    const c=(fee+slip)/10000,holdStress=(1+r.hold)*(1+c)/(1-c)*(1-2*c)/(1+2*c)-1;
    rows.push({market,ticker:entry.ticker,start:r.path[0].date,end:r.path.at(-1).date,model,net:r.net,hold:r.hold,drawdown:r.drawdown,
     sharpe:r.sharpe,trades:r.trades,turnover:r.turnover,exposure:r.exposure,stress:r.stress,holdDrawdown,holdStress,positiveVolumeBars:active});
   }
  }
 }
 for(const start of [calendar.split(',')[0],calendar.split(',')[252]]){
  const group=rows.filter(r=>r.market===market&&r.start===start);
  const sample=group.filter(r=>r.model==='blend');
  const benchmark={mean:round(average(sample.map(r=>r.hold))),median:round(median(sample.map(r=>r.hold)))};
  benchmark.drawdown=round(median(sample.map(r=>r.holdDrawdown)));
  benchmark.stress=round(median(sample.map(r=>r.holdStress)));
  const models=Object.fromEntries(Object.keys(strategies).map(m=>[m,summary(group.filter(r=>r.model===m))]));
  const liquid=group.filter(r=>r.positiveVolumeBars>=240);
  const sensitivity=Object.fromEntries(Object.keys(strategies).map(m=>[m,round(median(liquid.filter(r=>r.model===m).map(r=>r.net)))]));
  sensitivity.hold=round(median(liquid.filter(r=>r.model==='blend').map(r=>r.hold)));
  result.periods.push({start,end:group[0].end,benchmark,models,sensitivity,thin:sample.filter(r=>r.positiveVolumeBars<240).length});
 }
}
await mkdir(dest,{recursive:true});
const csv=items=>items.length===0?'market,ticker,reason\r\n':[Object.keys(items[0]),...items.map(r=>Object.values(r))].map(line=>line.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
await writeFile(join(dest,'strategy-results.csv'),csv(rows));
await writeFile(join(dest,'excluded.csv'),csv(excluded));
await writeFile(join(dest,'market-study.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(join(dest,'trading-study.js'),'// Generated by scripts/backtest-trading.mjs from a dated, local snapshot.\nexport const marketStudy='+JSON.stringify(report,null,2)+';\n');
console.log(rows.length,'comparisons',excluded.length,'exclusions');
