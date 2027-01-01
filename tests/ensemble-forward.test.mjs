import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './quant-fixture.mjs';
import {createPrediction,validatePrediction,PREDICTION_VERSION,forwardPoints} from '../prediction-math.js';
import {frozenForecastIdentity} from '../prediction-review.js';
import {predictionAccountability,renderAccountability} from '../model-accountability.js';
import {freezeWave,reviewMember,summarize} from '../scripts/ensemble-forward.mjs';
import {combineReturns,ensembleFit} from '../ensemble-forecast.js';
import {adaptiveForecaster} from '../adaptive-forecast.js';
import {shrinkageForecast} from '../shrinkage-forecast.js';

const cutoff='2026-12-31',at='2026-12-31T23:30:00Z',publishedAt='2026-12-31T23:00:00Z';
function sample(){
 const dataset=fixture();
 const rows=dataset.observations;
 let t=Date.parse(cutoff);
 for(let i=rows.length-1;i>=0;i--){
  while([0,6].includes(new Date(t).getUTCDay()))t-=86400000;
  rows[i].date=new Date(t).toISOString().slice(0,10);
  rows[i].complete=true;
  t-=86400000;
 }
 Object.assign(dataset.metadata,{market:'US',ticker:'TEST',provider:'yahoo',listing:'NMS',lastCompletedSession:cutoff,
  sourceUrl:'https://finance.yahoo.com/quote/TEST/',sourceHash:'a'.repeat(64),corporateActions:{},retrievedAt:'2026-12-31T22:00:00Z'});
 const config={market:'US',ticker:'TEST',basis:'adjusted',cutoff};
 const forecasts=[5,20].map(horizon=>({horizon,models:['AR1','Ridge','Mean','Zero'].map(name=>({name,prediction:0}))}));
 return {id:crypto.randomUUID(),status:'completed',dataset,config,results:{forecasts},resultHash:'b'.repeat(64)};
}
test('A separate eight-model cohort freezes the same values as the last research fit on both horizons',()=>{
 const run=sample(),prices=run.dataset.observations.map(r=>r.price);
 for(const h of [5,20]){
  const p=createPrediction(run,h,at),old=createPrediction(run,h,at,crypto.randomUUID(),'longhand-prospective-1.2.0');
  assert.equal(p.mathVersion,PREDICTION_VERSION);
  assert.equal(validatePrediction(p),p);
  assert.equal(p.forecasts.length,8);
  assert.deepEqual(p.forecasts.slice(0,5),old.forecasts);
  assert.deepEqual(p.probability,old.probability);
  assert.equal(predictionAccountability([p,old]).length,2);
  assert.match(renderAccountability([p]),/Ensemble v1/);
  const t=prices.length-1,{prediction:shrinkage,ar,variance}=shrinkageForecast(prices,t,h);
  const adaptive=adaptiveForecaster(prices,h)(t).prediction;
  const {prediction}=combineReturns({ar,shrinkage,variance,adaptive},h,ensembleFit('US',h,cutoff));
  assert.equal(p.forecasts.at(-1).logReturn,prediction);
  for(const mutate of [r=>r.forwardFit.coefficients[0]+=.01,r=>r.forecasts.at(-1).logReturn+=.01,r=>r.basis='raw']){
   const bad=structuredClone(p);mutate(bad);
   assert.throws(()=>validatePrediction(bad));
   assert.notEqual(frozenForecastIdentity(p),frozenForecastIdentity(bad));
  }
  assert.throws(()=>validatePrediction({...old,forwardFit:p.forwardFit}));
 }
});
test('ETF, raw and non-Yahoo analyses keep earlier registration semantics',()=>{
 for(const mutate of [r=>r.dataset.metadata.instrumentType='ETF',r=>r.config.basis='raw',r=>delete r.dataset.metadata.provider]){
  const r=sample();mutate(r);
  assert.equal(createPrediction(r,5,at).forecasts.length,5);
  assert.throws(()=>createPrediction(r,5,at,crypto.randomUUID(),PREDICTION_VERSION));
 }
 assert.throws(()=>forwardPoints([1,2,3],'US',5));
});
test('A wave freezes both horizons only if still eligible when calculations finish',async()=>{
 const {dataset:{observations:rows,metadata}}=sample(),entry={...metadata,latestCompleted:cutoff,latestCompletedUsable:true,
  modelCutoff:cutoff,modelObservations:rows.length,rows:rows.length};
 const read=()=>JSON.stringify({rows,metadata});
 const wave=await freezeWave('US',[entry],{publishedAt},read,()=>at);
 assert.equal(wave.members[0].points.length,2);
 const times=[at,'2027-01-01T14:30:00Z'];
 assert.match((await freezeWave('US',[entry],{publishedAt},read,()=>times.shift())).waiting,/session/);
 assert.ok((await freezeWave('IDX',[{latestCompleted:'2026-12-30'}],{publishedAt},read,()=>at)).waiting);
 await assert.rejects(freezeWave('US',[entry],{publishedAt},()=>JSON.stringify({rows,metadata:{...metadata,currency:'IDR'}}),()=>at));
});
test('Only full matched windows score. First settlements survive revisions and later recovery',t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-03-01T00:00:00Z')});
 const {dataset:{observations,metadata}}=sample(),basePrice=observations.at(-1).price;
 const member={ticker:'TEST',basePrice,points:[5,20].map(h=>forwardPoints(observations.map(r=>r.price),'US',h))};
 const wave={market:'US',registeredAt:at,cutoff};
 const checked='2027-02-10T23:00:00Z';
 const rows=[{date:cutoff,adjustedClose:basePrice,complete:true}];
 for(let d=Date.parse('2027-01-04');rows.length<=20;d+=86400000){
  if(![0,6].includes(new Date(d).getUTCDay()))rows.push({date:new Date(d).toISOString().slice(0,10),complete:true,adjustedClose:basePrice*1.1});
 }
 const check=(h,n,previous)=>reviewMember(wave,member,h,{metadata:{...metadata,retrievedAt:checked},rows:rows.slice(0,n+1)},checked,checked,previous);
 for(const h of [5,20]){
  const pending=check(h,h-1),first=check(h,h);
  assert.equal(pending.state,'pending');
  assert.equal(first.state,'scored');
  assert.equal(first.outcome.rows.length,h);
  const actual=Math.log(rows[h].adjustedClose/basePrice);
  rows[2].adjustedClose*=1.2;
  const revised=check(h,h,first.outcome);
  assert.equal(revised.state,'withheld');
  rows[2].adjustedClose=basePrice*1.1;
  assert.equal(check(h,h,first.outcome).outcome,first.outcome);
  const s=summarize([first,pending,revised]);
  assert.deepEqual([s.scored,s.pending,s.withheld],[1,1,1]);
  assert.equal(s.models.length,4);
  for(const m of s.models)assert.equal(m.rmse,Math.abs(actual-member.points[h===5?0:1].values[m.name]));
  assert.deepEqual(summarize([pending]).models,[]);
 }
});
