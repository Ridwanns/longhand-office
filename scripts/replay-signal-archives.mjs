// Offline build only. Supply the extraction directory, an outcome scan and
// the destination file. Never read the outcome feed until all picks are frozen.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {commonHistory,projectTrading,measure,attachRelativeVolume} from './market-scan.mjs';
import {addMetrics,addActivity} from './stock-metrics.mjs';
import {addFinancialScores} from './scorecard-finance.mjs';
import {freezeSelection,measureRecord,evaluate} from '../signal-performance.js';

const [dir,scanFile,destination]=process.argv.slice(2);
const read=(folder,key)=>JSON.parse(readFileSync(join(dir,folder,key+'.json'),'utf8'));
const hash=x=>createHash('sha256').update(x).digest('hex');
function input(folder){
 const meta=read(folder,'source');
 for(const [file,digest] of Object.entries(meta.digests))assert.equal(hash(readFileSync(join(dir,folder,file))),digest);
 const bars=new Map(readFileSync(join(dir,folder,'bars.ndjson'),'utf8').trim().split('\n').map(line=>JSON.parse(line)));
 return {meta,bars,feed:read(folder,'screener')};
}
const records=[],sources=[];
for(const folder of ['2026-12-18','2026-12-26']){
 const {meta,bars,feed}=input(folder);
 assert.ok(meta.stamp*1000<=Date.now());
 const historyFeed=read(folder,'market-history'),manifest=read(folder,'manifest'),facts=read(folder,'fundamentals');
 assert.equal(manifest.publishedAt,facts.publishedAt);
 const stamp=new Date(Math.max(meta.stamp*1000,...[historyFeed,manifest,facts].map(x=>Date.parse(x.publishedAt)),Date.parse(feed.published))).toISOString();
 assert.equal(stamp.slice(0,10),folder);
 sources.push({...meta,decisionAt:stamp});
 for(const [market,index,currency] of [['US','^GSPC','USD'],['IDX','^JKSE','IDR']]){
  const benchmark=historyFeed.entries.find(e=>e.category==='macro'&&e.symbol===index).quote;
  const date=feed.dates[market],history=commonHistory({market,history:benchmark.history},manifest.instruments.filter(x=>x.market===market).map(x=>({ticker:x.ticker,latestCompleted:x.modelCutoff})));
  assert.equal(history.at(-1).date,date);
  assert.equal(history.length,61);
  assert.ok(Date.parse(benchmark.retrievedAt)<=Date.parse(stamp));
  const g={market,index,currency,history,breadth:{date},rows:[]};
  const closes=new Map();
  const recordsAtCut=facts.records.filter(f=>f.market===market&&Date.parse(f.retrievedAt)<=Date.parse(stamp));
  assert.equal(new Set(recordsAtCut.map(r=>r.ticker)).size,recordsAtCut.length);
  const tickers=manifest.instruments.filter(f=>f.market===market&&f.instrumentType==='EQUITY'&&f.currency===currency).map(f=>f.ticker).sort();
  assert.equal(new Set(tickers).size,tickers.length);
  const byTicker=new Map(recordsAtCut.map(f=>[f.ticker,f]));
  for(const ticker of tickers){
   const tuples=bars.get(market+'-'+ticker);
   // Some archived adjusted closes are negative. Break the price path at
   // the invalid observation, retaining only later consecutive valid bars.
   for(const bar of tuples||[])if(!(bar[5]>0))bar[5]=null;
   const data=tuples?.at(-1)?.[0]===date?projectTrading(tuples,g,ticker,feed.published):null;
   const f=byTicker.get(ticker);
   const pe=data?.close>0&&f?.provider==='yahoo'&&f.instrumentType==='EQUITY'&&f.currency===currency&&
    f.financialCurrency===currency&&f.epsTtm>0?data.close/f.epsTtm:null;
   if(data)closes.set(market+':'+ticker,data.close);
   g.rows.push({ticker,pe,path:data?.path||[],returns:measure(g,ticker,data)});
  }
  addMetrics(g,recordsAtCut,stamp);
  addActivity(g,recordsAtCut,stamp);
  attachRelativeVolume(g,feed);
  // No sector labels or later statements are joined to these vintages.
  addFinancialScores(g,recordsAtCut,{},stamp,closes,new Map(),new Map(),Date.parse(stamp));
  const frozen=freezeSelection(g,stamp,'replay');
  records.push(frozen);
  console.log(folder,market,stamp,date,tickers.length,frozen.coverage[1],frozen.members.length);
 }
}
const marks=input('marks'),scan=JSON.parse(readFileSync(scanFile,'utf8'));
assert.ok(marks.meta.stamp*1000<=Date.parse(scan.at));
const prices=new Map([...marks.bars].map(([symbol,tuples])=>[symbol,new Map(tuples.map(b=>[b[0],b]))]));
for(const record of records){
 const g=scan.groups.find(g=>g.market===record.market);
 assert.equal(marks.feed.dates[record.market],g.breadth.date);
 assert.ok(Date.parse(marks.feed.published)<=Date.parse(scan.at));
 measureRecord(record,g.history,prices,scan.at);
 console.log(record.market,record.entry,Object.keys(record.points));
}
for(const market of ['US','IDX']){
 const {rows}=evaluate(records.filter(r=>r.market===market),1,1,0);
 console.table(rows.map(r=>({key:r.key,matches:r.runs.map(v=>v.measured+'/'+v.n).join(' '),excess:r.excess})));
}
const source={sources,marks:marks.meta,scan:hash(readFileSync(scanFile))};
writeFileSync(destination,JSON.stringify({version:1,source,records})+'\n');
