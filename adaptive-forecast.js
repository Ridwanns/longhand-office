// Supplemental research. No writes to the immutable core or advanced results.
import {dampedAR} from './advanced-math.js';
import {riseForecaster,riseScores} from './rise-probability.js';
import {mean} from './quant-math.js';

export const ADAPTIVE_VERSION='longhand-adaptive-1.0.0';
const prior={Zero:.2,'Damped AR':.2,Reversal:.2,Trend:.1,'Log drift':.3};
const names=Object.keys(prior);
const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x));
const sign=x=>Math.abs(x)<=1e-12?0:Math.sign(x);

// Prices are indexed by completed session, unlike core audit indices (daily returns).
// Separate caches for the inputs and fitted points keep interval calibration causal.
// Use one instance per immutable history and horizon.
export function adaptiveForecaster(prices,horizon){
 if(!Array.isArray(prices)||![5,20].includes(horizon))throw Error('Invalid adaptive history or horizon.');
 const inputs=new Map(),points=new Map();
 function components(t){
  if(inputs.has(t))return inputs.get(t);
  const ar=dampedAR(prices,t,horizon).prediction; // also validates the price window
  const n=Math.min(t,252);
  let squares=0,total=0,ewma=0;
  for(let i=t-n+1;i<=t;i++){
   const r=Math.log(prices[i]/prices[i-1]);
   total+=r;
   squares+=r*r;
   if(i===t-59)ewma=r*r;
   else if(i>t-59)ewma=.94*ewma+.06*r*r;
  }
  const scale=Math.sqrt(horizon*(ewma+squares/n)/2);
  const raw={Zero:0,'Damped AR':ar,Reversal:-.15*Math.log(prices[t]/prices[t-5]),
   Trend:.25*horizon*total/n,'Log drift':-.5*scale*scale};
  const values=names.map(name=>clamp(raw[name],.5*scale));
  if(!Number.isFinite(scale)||!values.every(Number.isFinite))throw Error('Invalid adaptive model scale.');
  const row={scale,values};
  inputs.set(t,row);
  return row;
 }
 function history(t,visit){
  const count=Math.min(60,Math.floor((t-60)/horizon));
  for(let i=1;i<=count;i++){
   const origin=t-i*horizon;
   const {scale,values}=components(origin);
   if(!scale)continue;
   const actual=Math.log(prices[origin+horizon]/prices[origin]);
   if(!Number.isFinite(actual))throw Error('Invalid adaptive outcome.');
   visit(origin,actual,scale,values,i-1);
  }
 }
 function point(t){
  if(points.has(t))return points.get(t);
  const {scale,values}=components(t),loss=names.map(()=>0);
  let updates=0;
  history(t,(_,actual,s,p,age)=>{
   const discount=.95**age;
   for(let j=0;j<p.length;j++){
    // Expand (actual - p)^2 - actual^2 before normalizing.
    const relative=(p[j]/s)*((p[j]-2*actual)/s);
    loss[j]+=discount*clamp(relative,2);
   }
   updates++;
  });
  const mass=names.map((name,j)=>prior[name]*Math.exp(-.5*loss[j]));
  const sum=mass.reduce((a,b)=>a+b,0);
  const weights=mass.map(m=>m/sum);
  const prediction=values.reduce((v,x,j)=>v+x*weights[j],0);
  if(!Number.isFinite(prediction))throw Error('Invalid adaptive forecast.');
  const result={scale,values,weights,prediction,updates};
  points.set(t,result);
  return result;
 }
 return function forecastAt(origin){
  if(!Number.isInteger(origin)||origin<60||origin>=prices.length)throw Error('Invalid adaptive origin.');
  const {prediction,scale,values,weights,updates}=point(origin),errors=[];
  history(origin,(t,y,s)=>errors.push(Math.abs(y-point(t).prediction)/s));
  let interval=null;
  if(scale>0&&errors.length>=20){
   const rank=Math.ceil(.9*(errors.length+1));
   const radius=errors.sort((a,b)=>a-b)[rank-1]*scale;
   if(Number.isFinite(radius)&&radius>0)interval={lower:prediction-radius,upper:prediction+radius,level:.9,rank,errors:errors.length};
  }
  return {origin,horizon,prediction,scale,updates,interval,
   components:names.map((name,j)=>({name,prediction:values[j],weight:weights[j]}))};
 };
}

// Use only the origin schedule. Stored predictions, outcomes and rankings are never inputs.
export function adaptiveComparison(run,forecast){
 if(!forecast.audit?.length)return null;
 const prices=run.dataset.observations.map(x=>x.price),h=forecast.horizon;
 const at=adaptiveForecaster(prices,h),probability=riseForecaster(prices,h),trail=[];
 let previous=0,covered=0,intervalCount=0;
 const errors=[],hits=[];
 for(const {origin,targetEnd} of forecast.audit){
  const t=origin+1,end=targetEnd+1;
  if(t<previous||end!==t+h||end>=prices.length)throw Error('Unmatched adaptive evaluation window.');
  const {prediction,interval}=at(t);
  const actual=Math.log(prices[end]/prices[t]);
  if(!Number.isFinite(actual))throw Error('Invalid adaptive evaluation outcome.');
  const odds=probability(t);
  trail.push({date:run.dataset.observations[t].date,end:run.dataset.observations[end].date,
   prediction,interval,actual,odds:odds&&{...odds,rose:Number(prices[end]>prices[t])}});
  errors.push(actual-prediction);
  hits.push(Number(sign(actual)===sign(prediction)));
  if(interval){
   intervalCount++;
   if(actual>=interval.lower&&actual<=interval.upper)covered++;
  }
  previous=end;
 }
 const current=at(prices.length-1);
 const odds=probability(prices.length-1);
 return {...current,trail,odds,probabilityScores:riseScores(trail.map(r=>r.odds).filter(Boolean)),name:'Adaptive',version:ADAPTIVE_VERSION,count:errors.length,priceReturn:Math.expm1(current.prediction),
  rmse:Math.sqrt(mean(errors.map(e=>e*e))),mae:mean(errors.map(Math.abs)),directionAccuracy:mean(hits),
  intervalCount,coverage:intervalCount?covered/intervalCount:null};
}

// The model view and validation chart share the same immutable, completed run.
// Registration and backup verification always recompute from the original prices.
const displayed=new WeakMap();
export function adaptiveForDisplay(run,forecast){
 if(!displayed.has(run))displayed.set(run,new WeakMap());
 const cache=displayed.get(run);
 if(!cache.has(forecast))cache.set(forecast,adaptiveComparison(run,forecast));
 return cache.get(forecast);
}
