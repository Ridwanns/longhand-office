import test from 'node:test';
import assert from 'node:assert/strict';
import {ensembleForecaster,ensembleFit,combineReturns} from '../ensemble-forecast.js';
import {ensembleResults as extra} from '../ensemble-results.js';
import {matchup,ranking,comparisonData,weightsCSV,calendarMonths} from '../model-comparison.js';
import {shifted} from '../ensemble-shift.js';
import {benchmark as old} from '../equity-benchmark.js';
import {adaptiveForecaster} from '../adaptive-forecast.js';
import {shrinkageForecast} from '../shrinkage-forecast.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<2e-10,a+' vs '+b);

test('Every ensemble fit uses two preceding calendar years of settled labels and bounded coefficients',()=>{
 for(const market of ['IDX','US'])for(const h of [5,20]){
  for(const y of [2025,2026])for(let i=1;i<=12;i++){
   const date=y+'-'+String(i).padStart(2,'0')+'-01';
   const f=ensembleFit(market,h,date);
   assert.ok(f.n>0&&f.first>=(y-2)+date.slice(4)&&f.first<=f.last&&f.last<date);
   for(const w of [f.Ensemble,f.Stack]){
    near(w[0]+w[1]+w[2],1);
    assert.ok(w.slice(0,3).every(x=>x>=.05-1e-12)&&Math.abs(w[3])<=1);
   }
   assert.equal(f.Stack[3],0);
  }
  assert.ok(ensembleFit(market,h,'2026-12-31').last<'2026-12-01');
  for(const date of ['2024-12-31','2027-01-01'])assert.equal(ensembleFit(market,h,date),null);
 }
 assert.throws(()=>ensembleFit('IDX',5,'2025-02-30'));
 assert.throws(()=>ensembleFit('UK',5,'2025-02-20'));
 assert.throws(()=>ensembleFit('US',7,'2025-02-20'));
});

test('Ensemble matches component math and cannot see a future shock',()=>{
 const rows=Array.from({length:800},(_,i)=>({date:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),
  price:100*Math.exp(.02*Math.sin(i/2)+.01*Math.cos(i)+i*.001)}));
 const t=740,prices=rows.map(r=>r.price);
 for(const market of ['IDX','US'])for(const h of [5,20]){
  const r=ensembleForecaster(rows,market,h)(t);
  assert.deepEqual(r,ensembleForecaster(rows.slice(0,t+1),market,h)(t));
  assert.deepEqual(r,ensembleForecaster(rows.map((row,i)=>i>t?{...row,price:NaN}:row),market,h)(t));
  const f=ensembleFit(market,h,rows[t].date),w=f.Ensemble;
  const {ar,prediction:s,variance:v}=shrinkageForecast(prices,t,h),a=adaptiveForecaster(prices,h)(t).prediction;
  near(r.equal,(ar+a+s)/3);
  near(r.prediction,ar*w[0]+a*w[1]+s*w[2]+w[3]*Math.min(h*v,.5*Math.sqrt(h*v)));
  assert.ok(r.trainedThrough<rows[t].date);
  assert.equal(ensembleForecaster(rows.map(row=>({...row,price:5})),market,h)(t).prediction,0);
  assert.throws(()=>combineReturns({adaptive:a,ar,shrinkage:s,variance:-1},h,f));
  assert.throws(()=>combineReturns({adaptive:a,ar,shrinkage:s,variance:v},h,{...f,Ensemble:[1,0,0,0]}));
  near(Math.abs(combineReturns({adaptive:a,ar,shrinkage:s,variance:1},h,f).correction),Math.abs(w[3])*.5*Math.sqrt(h));
 }
});

test('The original and prior-year benchmarks never include a new model or leak a later score',()=>{
 for(const [id,g] of Object.entries(old.cohorts)){
  const group=id.slice(0,-5),year=id.slice(-4),all=comparisonData.cohorts[id];
  assert.equal(g.rmse.length,13);
  assert.equal(all.rmse.length,16);
  assert.deepEqual(all.brier,g.brier);
  for(const k of ['rmse','mae','direction']){
   const head=matchup(group,year,k),prior=matchup(group,year,k,'prior');
   assert.equal(head.base,ranking(g,k)[0].name);
   assert.equal(prior.base,ranking(old.cohorts[group+'-2025'],k)[0].name);
   assert.equal(prior.control,g[k][old.returns.indexOf(prior.base)]);
   near(head.gain,k==='direction'?(head.score-head.control)*100:100*(1-head.score/head.control));
  }
 }
 const csv=weightsCSV().trim().split('\r\n');
 assert.equal(csv.length,193);
 assert.ok(csv.every(row=>row.split(',').length===11));
 assert.ok(csv.slice(1).every(row=>row.split(',')[5]<row.split(',')[2]+'-01'));
});

test('Ensemble scores stay paired with the frozen field. Shifted origins stay separate',()=>{
 assert.equal(extra.observations,old.observations);
 assert.equal(extra.fingerprint,old.fingerprint);
 let n=0,shiftN=0;
 for(const [id,g] of Object.entries(old.cohorts)){
  const a=extra.cohorts[id],other=shifted[id];
  assert.equal(a.n,g.n);
  assert.equal(a.incumbent,old.returns[g.rmse.indexOf(Math.min(...g.rmse))]);
  assert.equal(other.incumbent,a.incumbent);
  assert.ok(other.model>0&&other.base>0&&other.n>0);
  n+=a.n;shiftN+=other.n;
  assert.equal(a.monthly.length,g.monthly.length);
  assert.ok(a.range[0]<=a.range[1]&&a.sensitivity.every(x=>x>0));
  for(const [j,m] of a.monthly.entries()){
   assert.equal(m.n,g.monthly[j].n);
   assert.equal(m.end,g.monthly[j].end);
   near(m.mix[0]+m.mix[1]+m.mix[2],1);
  }
  for(const k of ['rmse','mae','direction','mix']){
   const p=k==='rmse'?2:1;
   a[k].forEach((v,i)=>near(v,(a.monthly.reduce((s,m)=>s+m.n*m[k][i]**p,0)/a.n)**(1/p)));
  }
 }
 assert.equal(n,289978);
 assert.equal(shiftN,567513);
});

test('Calendar gaps preserve month positions and matched sample counts in all eight cohorts',()=>{
 for(const row of Object.values(comparisonData.cohorts)){
  const months=calendarMonths(row);
  assert.equal(months.length,12);
  assert.deepEqual(months.filter(Boolean),row.monthly);
  assert.equal(months.reduce((n,m)=>n+(m?.n??0),0),row.n);
  months.forEach((m,i)=>{if(m)assert.equal(Number(m.end.slice(5,7)),i+1);});
 }
 assert.equal(calendarMonths(comparisonData.cohorts['IDX-20-2025'])[3],null);
});
