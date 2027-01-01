import test from 'node:test';
import assert from 'node:assert/strict';
import {addMetrics,priceWindow,percentiles} from '../scripts/stock-metrics.mjs';
import {narrow,checkMetrics} from '../stock-tools.js';
import {selectStocks} from '../market-scan.js';

test('Strict breakouts exclude the current close and leave equal highs and lows in range',()=>{
 const w=priceWindow([3,2,1,3,5,6],5);
 assert.equal(w.signal,1);
 assert.equal(w.turn,1);
 assert.equal(w.toHigh,20);
 assert.equal(w.toLow,500);
 assert.equal(priceWindow([2,3,4,3,2,1],5).signal,-1);
 assert.equal(priceWindow([2,3,4,3,2,1],5).turn,-1);
 for(const last of [2,4])assert.equal(priceWindow([2,3,4,3,2,last],5).signal,0);
 assert.equal(priceWindow([2,3,4,3,2,1],20),null);
 assert.equal(priceWindow([1,2,null,4,5,6],5),null);
});
test('Daily volatility uses sample variance, downside includes zeroes and a drawdown respects order',()=>{
 const w=priceWindow([100,110,99,99,99,99],5);
 assert.equal(w.vol,7.071068);
 assert.equal(w.downside,4.472136);
 assert.equal(w.dd,10);
 assert.equal(w.maxDD,10);
 assert.equal(w.worst,-10);
 const r=priceWindow([64,100,80,70,96,120],5);
 assert.equal(r.maxDD,30);
 assert.equal(r.dd,0);
 assert.equal(r.flat,false);
});
test('Ranks are exchange-specific, ignore nulls and split tied positions',()=>{
 assert.deepEqual(percentiles([2,2,1,null,4],x=>x),[50,50,0,null,100]);
 assert.deepEqual(percentiles([1,2,3],x=>x,true),[100,50,0]);
 assert.deepEqual(percentiles([1,null],x=>x),[null,null]);
 assert.deepEqual(percentiles([12,12,12],x=>x),[50,50,50]);
});
const stamp='2026-12-31T22:00:00Z';
const fact={market:'US',provider:'yahoo',instrumentType:'EQUITY',currency:'USD',financialCurrency:'USD',bookValue:2,epsTtm:1,retrievedAt:stamp};
function report(){
 const rows=[['ONE',[1,2,3,4,5,6],10,25],['TWO',[6,5,4,3,2,1],20,-20],['FLAT',[3,3,3,3,3,3],null,0],
 ['NEW',[2,3],null,null],['GAP',[2,3,4,3,4,5],null,15]].map(([ticker,path,pe,spread])=>({
  ticker,name:ticker,path,pe,returns:[spread===null?null:[spread,spread],null,null]}));
 const records=[{...fact,ticker:'ONE'}, {...fact,ticker:'TWO',epsTtm:-1}, {...fact,ticker:'FLAT',financialCurrency:'EUR'},
  {...fact,ticker:'NEW',bookValue:-3},{...fact,ticker:'GAP',retrievedAt:'2027-02-12T00:00:00Z'},
  {...fact,ticker:'ONE',market:'IDX',epsTtm:700}];
 return addMetrics({market:'US',currency:'USD',rows},records,stamp);
}
test('Factor scores keep the same weights, withhold missing factors and exclude flat paths from risk',()=>{
 const g=report(),[a,b,flat,ipo,gap]=g.rows;
 checkMetrics(g);
 assert.equal(a.profit.ratio,50);
 assert.equal(a.quality,100);
 assert.equal(b.quality,0);
 assert.equal(a.value,100);
 assert.equal(b.value,0);
 const w=a.windows[0];
 assert.equal(w.score,+((100+w.stability+100+100)/4).toFixed(2));
 assert.equal(w.momentum,100);
 assert.equal(w.price,+((w.momentum+w.stability)/2).toFixed(2));
 assert.equal(flat.windows[0].risk,null);
 assert.equal(flat.windows[0].price,null);
 assert.equal(flat.quality,null);
 assert.equal(ipo.windows[0],null);
 assert.equal(ipo.profit,null);
 assert.equal(gap.profit,null);
 assert.equal(gap.windows[0].score,null);
 assert.ok(Number.isFinite(gap.windows[0].price));
 assert.equal(g.metrics.scans[0].risk,3);
 assert.equal(g.metrics.scans[0].full,2);
 assert.equal(g.metrics.scans[0].flat,1);
 assert.equal(g.metrics.scans[1].risk,0);
});
test('Filters and sorting preserve original ranks, missing values sort last and invalid reports fail',()=>{
 const g=report(),before=JSON.stringify(g);
 assert.deepEqual(narrow(g.rows,'breakouts','high',0).map(r=>r.ticker),['ONE','GAP']);
 assert.equal(narrow(g.rows,'breakouts','low',0).length,1);
 assert.equal(narrow(g.rows,'scorecard','full',0).length,2);
 assert.equal(narrow(g.rows,'risk','missing',0).length,2);
 assert.equal(narrow(g.rows,'risk','quiet',0).some(r=>r.ticker==='FLAT'),false);
 assert.equal(selectStocks(g.rows,'','risk',false,0).at(-1).ticker,'NEW');
 assert.equal(JSON.stringify(g),before);
 const bad=report();bad.metrics.scans[0].risk++;
 assert.throws(()=>checkMetrics(bad));
 g.rows[0].windows[0].vol=-1;
 assert.throws(()=>checkMetrics(g));
});
test('Reject altered scores and inconsistent profitability before publication',()=>{
 for(const mutate of [
  r=>r.profit.book++,
  r=>r.profit.at='2030-01-01',
  r=>r.windows[0].score=17,
  r=>r.windows[0].price=52,
  r=>r.windows[0].risk=21
 ]){
  const g=report();
  mutate(g.rows[0]);
  assert.throws(()=>checkMetrics(g,stamp));
 }
});
