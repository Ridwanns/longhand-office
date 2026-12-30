import test from 'node:test';
import assert from 'node:assert/strict';
import {monthlyCloses} from '../scripts/atlas-yields.mjs';
import {indexReading,refreshIndices} from '../scripts/world-indices.mjs';
import {materialGap,prepareHistory} from '../quant-history.js';
import {historical} from '../quant-math.js';

test('Only exact IDX closures preserve adjacent observed prices',()=>{
 for(const [a,b] of [['2022-04-28','2022-05-09'],['2024-04-05','2024-04-16'],['2025-03-27','2025-04-08']]){
  assert.equal(materialGap('IDX',a,b),false);
  assert.equal(materialGap('US',a,b),true);
 }
 assert.equal(materialGap('IDX','2025-03-26','2025-04-08'),true);
 const config={market:'IDX',basis:'adjusted',cutoff:'2025-04-08'};
 const rows=['2025-03-27','2025-04-08'].map(date=>({date,complete:true,adjustedClose:10}));
 assert.equal(prepareHistory(rows,config,{}).observations.length,2);
 assert.equal(prepareHistory([...rows,{date:'2025-03-28',complete:true,adjustedClose:null}],config,{}).observations.length,1);
});

test('Equal end-to-end losses stay together at the VaR cutoff despite differing paths',()=>{
 const prices=[100,101,90,100,100,98,90,100,100,99,90];
 const h=historical(prices,2);
 const loss=prices.slice(2).map((price,i)=>1-price/prices[i]);
 assert.equal(h.risk.tailCount,3);
 const tail=loss.filter(v=>v>=h.risk.var);
 assert.equal(h.risk.tailCount,tail.length);
 assert.equal(h.risk.expectedShortfall,tail.reduce((a,b)=>a+b)/tail.length);
});

const time='2026-01-06T02:00:00Z';
const meta={symbol:'^N225',instrumentType:'INDEX',currency:'JPY',exchangeName:'OSA',exchangeTimezoneName:'Asia/Tokyo',regularMarketPrice:123,regularMarketTime:Date.parse('2026-01-05T23:59:00Z')/1000};
test('Index labels use exchange dates and reject mismatched or missing prices',()=>{
 assert.equal(indexReading(meta,time).date,'2026-01-06');
 for(const patch of [{symbol:'^JKSE'},{exchangeName:'NYQ'},{currency:'USD'},{regularMarketPrice:null},{regularMarketTime:Date.parse(time)/1000+301},{instrumentType:'ETF'}]){
  assert.throws(()=>indexReading({...meta,...patch},time));
 }
});
test('Index source outage retains only verified dated readings and stops on rate limit',async()=>{
 const old=indexReading(meta,time);
 let calls=0;
 const result=await refreshIndices([old],async()=>{calls++;return new Response('',{status:429})});
 assert.equal(calls,1);
 assert.deepEqual(result,[{...old,retained:true}]);
});

test('Index traces keep dated exchange observations and end at the verified reading',async()=>{
 const t=meta.regularMarketTime;
 const result={meta:{...meta,dataGranularity:'1d'},timestamp:[t-5*86400,t-3*86400,t-86400,t-3500,t+86400],
  indicators:{quote:[{close:[null,0,112,126,900]}]}};
 const fetcher=async url=>Response.json({spark:{result:url.searchParams.get('symbols').includes(meta.symbol)?
  [{symbol:meta.symbol,response:[result]}]:[]}});
 const [row]=await refreshIndices([],fetcher);
 assert.deepEqual(row.history,[['2026-01-05',112],['2026-01-06',123]]);
 result.meta.dataGranularity='1h';
 assert.equal((await refreshIndices([],fetcher))[0].history,undefined);
});

test('Sovereign charts sample the last actual date per month and reject ambiguous series',()=>{
 const data=Array.from({length:12},(_,month)=>[Date.UTC(2025,month,4),2.5]);
 data.push([Date.UTC(2025,11,23),3],[Date.UTC(2025,11,24),null]);
 const row={data,name:'MY'},cut=Date.UTC(2026,0,1);
 assert.deepEqual(monthlyCloses([row],'MY',cut).at(-1),['2025-12-23',3]);
 assert.throws(()=>monthlyCloses([row,row],'MY',cut));
 assert.throws(()=>monthlyCloses([row],'SG',cut));
 assert.throws(()=>monthlyCloses([row],'MY',cut-86400000*10));
});

test('All 40 indices have distinct ordered dates, a verified last price and credited supplementary histories',async()=>{
 const {readFile}=await import('node:fs/promises');
 const all=JSON.parse(await readFile(new URL('../sources/world-indices.json',import.meta.url),'utf8'));
 assert.equal(new Set(all.map(q=>q.symbol)).size,40);
 for(const q of all){
  assert.ok(q.history.length>=15,q.symbol);
  assert.deepEqual(q.history.at(-1),[q.date,q.price]);
  for(const [i,[d,v]] of q.history.entries()){
   assert.ok(d>(q.history[i-1]?.[0]||'')&&new Date(d).toISOString().slice(0,10)===d&&v>0);
  }
  if(q.historySource)assert.ok(/^https:\/\/(?:www\.biznesradar\.pl|(?:www|ca)\.investing\.com)\//.test(q.historySource.url));
 }
 const prior=all.find(q=>q.symbol==='WIG20.WA');
 const result={meta:{symbol:prior.symbol,instrumentType:'INDEX',exchangeName:prior.exchange,currency:'PLN',
   regularMarketTime:Date.parse(prior.observedAt)/1000,regularMarketPrice:prior.price,exchangeTimezoneName:'Europe/Warsaw'}};
 const refreshed=await refreshIndices([prior],async url=>Response.json({spark:{result:url.searchParams.get('symbols').includes(prior.symbol)?
  [{symbol:prior.symbol,response:[result]}]:[]}}));
 assert.deepEqual(refreshed[0].history,prior.history);
 assert.deepEqual(refreshed[0].historySource,prior.historySource);
});
