import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastCSV} from '../forecast-panel.js';
import {fixture} from './quant-fixture.mjs';
import {forecast} from '../quant-math.js';
import {adaptiveForecaster,adaptiveComparison,adaptiveForDisplay,ADAPTIVE_VERSION} from '../adaptive-forecast.js';
import {createPrediction,predictionOutcome,validatePrediction} from '../prediction-math.js';
import {predictionAccountability,renderAccountability} from '../model-accountability.js';

const dataset=fixture('TEST',600),prices=dataset.observations.map(x=>x.price);
const returns=prices.slice(1).map((p,i)=>Math.log(p/prices[i]));
const run={id:crypto.randomUUID(),status:'completed',config:{market:'US',ticker:'TEST',basis:'adjusted'},
 resultHash:'a'.repeat(64),dataset,results:{modelVersion:'longhand-core-1.0.1',forecasts:[5,20].map(h=>forecast(returns,h))}};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+' != '+b);

test('Adaptive uses completed prices only, including weights and calibration, even after later forecasts',()=>{
 for(const h of [5,20]){
  const at=adaptiveForecaster(prices,h);
  at(599);
  const prefix=prices.slice(0,501),point=at(500);
  assert.deepEqual(point,adaptiveForecaster(prefix,h)(500));
  assert.deepEqual(point,adaptiveForecaster([...prefix,NaN,1e30],h)(500));
  assert.equal(point.updates,Math.min(60,Math.floor((500-60)/h)));
  close(point.components.reduce((s,x)=>s+x.weight,0),1);
  close(point.prediction,point.components.reduce((s,x)=>s+x.weight*x.prediction,0));
  assert.ok(point.components.every(x=>x.weight>0&&Math.abs(x.prediction)<=point.scale/2));
  assert.deepEqual(point,adaptiveForecaster(prices.map(x=>x*2),h)(500));
 }
});

test('First forecast uses the prior and exactly one completed horizon supplies the first update',()=>{
 const at=adaptiveForecaster(prices,5),p=at(60);
 assert.equal(p.updates,0);
 assert.deepEqual(p.components.map(c=>c.weight),[.2,.2,.2,.1,.3]);
 const q=at(65),y=Math.log(prices[65]/prices[60]);
 const mass=p.components.map(c=>c.weight*Math.exp(-.5*Math.max(-2,Math.min(2,((y-c.prediction)**2-y*y)/p.scale**2))));
 assert.equal(q.updates,1);
 q.components.forEach((c,j)=>close(c.weight,mass[j]/mass.reduce((a,b)=>a+b)));
});

test('The twentieth matured standardized error enables a ranked interval at each horizon',()=>{
 for(const h of [5,20]){
  const at=adaptiveForecaster(prices,h),t=60+20*h;
  assert.equal(at(t-1).interval,null);
  const p=at(t),errors=[];
  for(let i=60;i<t;i+=h){
   const old=adaptiveForecaster(prices.slice(0,i+1),h)(i);
   errors.push(Math.abs(Math.log(prices[i+h]/prices[i])-old.prediction)/old.scale);
  }
  const radius=errors.sort((a,b)=>a-b)[18]*p.scale;
  assert.equal(p.interval.rank,19);
  close(p.interval.upper,p.prediction+radius);
  close(p.interval.lower,p.prediction-radius);
 }
});

test('Bad inputs fail closed and flat histories have no artificial precision',()=>{
 for(const h of [1,10,null])assert.throws(()=>adaptiveForecaster(prices,h));
 for(const t of [-1,59,60.5,600])assert.throws(()=>adaptiveForecaster(prices,5)(t));
 for(const x of [0,NaN,Infinity,-1])assert.throws(()=>adaptiveForecaster([...prices.slice(0,500),x],20)(500));
 const p=adaptiveForecaster(Array(600).fill(15),5)(599);
 assert.equal(p.prediction,0);
 assert.equal(p.interval,null);
 assert.equal(p.updates,0);
});

test('Adaptive historical scores match core dates without modifying or reading stored model predictions',()=>{
 const before=JSON.stringify(run);
 for(const f of run.results.forecasts){
  const m=adaptiveComparison(run,f),rows=f.models[0].scores;
  const errors=rows.map(r=>r.actual-adaptiveForecaster(prices.slice(0,r.origin+2),f.horizon)(r.origin+1).prediction);
  assert.equal(m.count,rows.length);
  close(m.rmse,Math.sqrt(errors.reduce((s,x)=>s+x*x,0)/rows.length));
  close(m.mae,errors.reduce((s,x)=>s+Math.abs(x),0)/rows.length);
  assert.deepEqual(m,adaptiveComparison(run,{...f,models:[]}));
  assert.throws(()=>adaptiveComparison(run,{...f,audit:[f.audit[0],f.audit[0]]}));
 }
 assert.equal(JSON.stringify(run),before);
});

test('CSV exports every forecast window with consistent dates, scores and unscored future row',()=>{
 for(const f of run.results.forecasts){
  const m=adaptiveComparison(run,f),cutoff=dataset.observations.at(-1).date;
  const [header,...rows]=forecastCSV(m,cutoff).trim().split('\r\n').map(line=>line.split(','));
  assert.equal(rows.length,m.count+1);
  assert.ok(rows.every(r=>r.length===header.length));
  const pending=rows.pop();
  assert.deepEqual(pending.slice(0,4),['open',cutoff,'',String(f.horizon)]);
  for(const k of [5,11,12,13])assert.equal(pending[k],'');
  assert.equal(Number(pending[8]),m.odds.up);
  const valid=rows.filter(r=>r[12]!=='');
  close(valid.reduce((s,r)=>s+Number(r[12]),0)/valid.length,m.probabilityScores.brier);
  for(const [i,row] of rows.entries()){
   assert.equal(row[1],dataset.observations[f.audit[i].origin+1].date);
   assert.equal(row[2],dataset.observations[f.audit[i].targetEnd+1].date);
   close(Number(row[5]),f.models[0].scores[i].actual);
  }
 }
});

test('Display reuses a completed run without sharing its score with another history or horizon',()=>{
 const [short,long]=run.results.forecasts;
 const first=adaptiveForDisplay(run,short);
 assert.equal(first,adaptiveForDisplay(run,short));
 assert.notEqual(first,adaptiveForDisplay(run,long));
 const copy=structuredClone(run);
 copy.dataset.observations.at(-1).price*=1.05;
 assert.notEqual(first.prediction,adaptiveForDisplay(copy,short).prediction);
});

test('Prospective Adaptive forecasts are reproducible, scored and kept separate from four-model records',()=>{
 const cutoff=dataset.observations.at(-1).date;
 const live={...run,dataset:{...dataset,metadata:{...dataset.metadata,retrievedAt:cutoff+'T21:00:00Z'}}};
 const at=cutoff+'T22:00:00Z';
 const fresh=createPrediction(live,5,at),old=createPrediction(live,5,at,crypto.randomUUID(),'longhand-prospective-1.0.0');
 assert.equal(fresh.adaptiveVersion,ADAPTIVE_VERSION);
 assert.equal(old.forecasts.length,4);
 const five=createPrediction(live,5,at,crypto.randomUUID(),'longhand-prospective-1.1.0');
 assert.equal(five.probability,undefined);
 assert.deepEqual(five.forecasts,fresh.forecasts);
 assert.equal(validatePrediction(five),five);
 assert.equal(predictionAccountability([old,five,fresh]).length,3);
 assert.throws(()=>validatePrediction({...fresh,probability:{...fresh.probability,up:2}}));
 assert.throws(()=>validatePrediction({...five,probability:fresh.probability}));
 assert.deepEqual(fresh.forecasts.slice(0,4),old.forecasts);
 const expected=adaptiveComparison(run,run.results.forecasts[0]);
 assert.equal(fresh.forecasts[4].logReturn,expected.prediction);
 assert.equal(fresh.forecasts[4].interval.lower,expected.interval.lower);
 for(const p of [fresh,old]){
  assert.deepEqual(createPrediction(live,5,at,p.id,p.mathVersion),p);
  validatePrediction(p);
 }
 const day=new Date(cutoff),rows=[{date:cutoff,complete:true,adjustedClose:fresh.basePrice}];
 while(rows.length<6){
  day.setUTCDate(day.getUTCDate()+1);
  if(![0,6].includes(day.getUTCDay()))rows.push({date:day.toISOString().slice(0,10),complete:true,adjustedClose:100+rows.length});
 }
 const checked=rows.at(-1).date+'T23:00:00Z',history={metadata:{ticker:'TEST',market:'US',currency:'USD',retrievedAt:checked},rows};
 const outcome=predictionOutcome(fresh,history,checked);
 const settled=validatePrediction({...fresh,status:'settled',outcome});
 const groups=predictionAccountability([old,settled]);
 assert.equal(groups.length,2);
 const adaptive=groups.find(g=>g.settled).models.find(m=>m.name==='Adaptive');
 close(adaptive.rmse,Math.abs(Math.log(105/fresh.basePrice)-expected.prediction));
 assert.equal(adaptive.intervalCount,1);
 const event=Number(105>fresh.basePrice);
 close(groups.find(g=>g.settled).odds.brier,(fresh.probability.up-event)**2);
 assert.equal(outcome.probabilityScore.rose,event);
 assert.throws(()=>validatePrediction({...settled,probability:{...fresh.probability,up:.98}}));
 assert.match(renderAccountability([old,settled],live),/Adaptive/);
 for(const mutation of [{mathVersion:old.mathVersion},{adaptiveVersion:'unknown'},{forecasts:old.forecasts},{forecasts:[...old.forecasts,old.forecasts[0]]}]){
  assert.throws(()=>validatePrediction({...fresh,...mutation}));
 }
 assert.throws(()=>validatePrediction({...old,adaptiveVersion:ADAPTIVE_VERSION}));
 assert.throws(()=>createPrediction(live,5,at,crypto.randomUUID(),'future'));
});
