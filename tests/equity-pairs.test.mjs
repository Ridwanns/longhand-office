import test from 'node:test';
import assert from 'node:assert/strict';
import {shrinkageForecast,shrinkageComparison} from '../shrinkage-forecast.js';
import {origins,pairedRows,returns,probabilities} from '../scripts/equity-pairs.mjs';
import {benchmark} from '../equity-benchmark.js';
import {comparisonData,ranking,stability,comparisonCSV} from '../model-comparison.js';

const near=(a,b,t=2e-10)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' vs '+b);
const rows=Array.from({length:532},(_,i)=>({
 date:new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10),
 price:Math.exp(5+Math.sin(i*.01)+.05*Math.cos(i*.842)+.01*Math.sin(i*.129))
}));

test('Shrinkage has bounded estimates and strictly prefix-only arithmetic at both horizons',()=>{
 const p=rows.map(r=>r.price);
 for(const h of [5,20]){
  assert.equal(shrinkageForecast(Array(500).fill(10),499,h).prediction,0);
  for(const t of [60,325,500]){
   const fit=shrinkageForecast(p,t,h);
   assert.deepEqual(shrinkageForecast(p.slice(0,t+1),t,h),fit);
   assert.deepEqual(shrinkageForecast(p.map((x,i)=>i>t?NaN:x),t,h),fit);
   assert.ok(Math.abs(fit.prediction)<=fit.bound);
   const d=p.slice(1,t+1).map((x,i)=>Math.log(x/p[i]));
   const second=a=>a.reduce((s,x)=>s+x*x,0)/a.length;
   near(fit.variance,(second(d)+second(d.slice(-60)))/2);
   near(fit.drift,(Math.log(p[t]/p[0])-252*fit.variance)/(t+504));
  }
  assert.throws(()=>shrinkageForecast(p,59,h));
  assert.throws(()=>shrinkageForecast(p,p.length,h));
  assert.throws(()=>shrinkageForecast(p.with(61,0),370,h));
 }
 assert.throws(()=>shrinkageForecast(p,471,7));
});
test('Ticker estimates use archived return indices and leave the saved study intact',()=>{
 const audit=[{origin:480,targetEnd:500},{origin:500,targetEnd:520}];
 const snapshot=JSON.stringify({rows,audit});
 const f=shrinkageComparison(rows,{horizon:20,audit});
 const p=rows.map(r=>r.price);
 near(f.rmse,Math.sqrt([481,501].reduce((s,t)=>s+(Math.log(p[t+20]/p[t])-shrinkageForecast(p,t,20).prediction)**2,0)/2));
 assert.equal(f.count,2);
 assert.throws(()=>shrinkageComparison(rows,{horizon:5,audit}));
 assert.equal(JSON.stringify({rows,audit}),snapshot);
});
test('Forecast pairs share origins and ignore future outcomes across all model families',()=>{
 const points=[...origins(rows)];
 assert.deepEqual(points,[511,491,471]);
 const a=pairedRows(rows),b=pairedRows(rows.map((r,i)=>i<=491?r:{...r,price:r.price*2}));
 assert.equal(a.results.length,6);
 assert.equal(a.results.length,b.results.length);
 for(const r of a.results.filter(x=>x.origin===rows[491].date)){
  const other=b.results.find(x=>x.origin===r.origin&&x.h===r.h);
  near(other.actual-r.actual,Math.log(2));
  for(const k of [...returns,...probabilities])assert.equal(r[k],other[k]);
 }
 const flat=pairedRows(rows.map(r=>({...r,price:1})));
 assert.deepEqual(flat.singular,{5:3,20:3});
 assert.equal(flat.results.length,0);
});
test('Annual errors are weighted by matched windows and ranks follow the metric direction',()=>{
 assert.deepEqual(benchmark.returns,returns);
 assert.deepEqual(benchmark.probabilities,probabilities);
 const cohorts=Object.values(benchmark.cohorts);
 assert.equal(cohorts.length,8);
 assert.equal(benchmark.observations,cohorts.reduce((n,g)=>n+g.n,0));
 assert.equal(benchmark.histories,Object.values(benchmark.coverage).reduce((n,c)=>n+c,0));
 for(const g of cohorts){
  assert.equal(g.monthly.reduce((n,m)=>n+m.n,0),g.n);
  assert.ok(g.stocks>0&&g.dates>1&&g.start<g.end);
  near(g.brier[0],.25);
  near(g.loss[0],Math.log(2));
  for(const k of ['rmse','mae','direction','brier','loss']){
   const p=k==='rmse'?2:1;
   for(const [i,v] of g[k].entries()){
    near(v,(g.monthly.reduce((n,m)=>n+m[k][i]**p*m.n,0)/g.n)**(1/p));
   }
   const scores=ranking(g,k);
   assert.equal(scores[0].score,k==='direction'?Math.max(...g[k]):Math.min(...g[k]));
   assert.ok(scores.every(r=>Number.isFinite(r.score)&&r.rank>=1&&r.rank<=g[k].length));
  }
 }
 const csv=comparisonCSV().trim().split('\r\n');
 assert.equal(csv.length,1+cohorts.reduce((s,g)=>s+(g.monthly.length+1)*(3*comparisonData.returns.length+2*probabilities.length),0));
 assert.ok(csv.every(line=>line.split(',').length===14));
 assert.equal(csv.some(line=>/NaN|undefined|Infinity/.test(line)),false);
});
test('Leaving out a target month recombines squared errors before taking roots',()=>{
 const block={monthly:[{n:2,rmse:[3,1]},{n:1,rmse:[1,5]},{n:1,rmse:[3,1]}]};
 assert.deepEqual(stability(block,'rmse','Mean','Zero'),{months:3,wins:2,omitted:1});
});
