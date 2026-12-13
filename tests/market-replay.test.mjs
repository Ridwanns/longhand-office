import test from 'node:test';
import assert from 'node:assert/strict';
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
