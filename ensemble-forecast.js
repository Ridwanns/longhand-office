// Frozen, retrospective research fits. Never substitute a later month's fit.
import {schedule} from './ensemble-schedule.js';
import {shrinkageForecast} from './shrinkage-forecast.js';
import {adaptiveForecaster} from './adaptive-forecast.js';

export const ENSEMBLE_VERSION='longhand-ensemble-1.0.0';

export function ensembleFit(market,h,date){
 if(!['IDX','US'].includes(market)||![5,20].includes(h)||typeof date!=='string'||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
    new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid ensemble market, date or horizon.');
 const month=date.slice(0,7),fit=schedule[market+'-'+h]?.[month];
 if(!fit||date>'2026-12-30')return null;
 if(fit.last>=month+'-01'||fit.n<=0)throw Error('Unsettled ensemble training data.');
 return fit;
}

export function combineReturns({ar,adaptive,shrinkage,variance},h,fit){
 const points=[ar,adaptive,shrinkage];
 if(![5,20].includes(h)||!points.every(Number.isFinite)||!Number.isFinite(variance)||variance<0)
  throw Error('Invalid ensemble inputs.');
 const s2=variance*h,z=Math.min(s2,.5*Math.sqrt(s2));
 const combine=coefficients=>{
  const weights=coefficients.slice(0,3),b=coefficients[3];
  if(!Number.isFinite(b)||Math.abs(b)>1+1e-12||weights.some(w=>!Number.isFinite(w)||w<.05-1e-12)||
     Math.abs(weights.reduce((a,x)=>a+x,0)-1)>1e-12)throw Error('Invalid ensemble coefficients.');
  return weights.reduce((a,w,i)=>a+w*points[i],0)+b*z;
 };
 const prediction=combine(fit.Ensemble),stack=combine(fit.Stack),equal=(ar+adaptive+shrinkage)/3;
 if(![prediction,stack,equal].every(Number.isFinite)||fit.Stack[3]!==0)throw Error('Invalid ensemble output.');
 return {prediction,stack,equal,weights:fit.Ensemble.slice(0,3),correction:fit.Ensemble[3]*z};
}

// One instance per immutable market history. Every estimate uses only its own prefix.
export function ensembleForecaster(rows,market,h){
 const prices=rows.map(r=>r.price),at=adaptiveForecaster(prices,h);
 return t=>{
  if(!Number.isInteger(t)||t<60||t>=rows.length)throw Error('Invalid ensemble origin.');
  const fit=ensembleFit(market,h,rows[t].date);
  if(!fit)return null;
  const {ar,prediction:shrinkage,variance}=shrinkageForecast(prices,t,h);
  const mix=combineReturns({ar,adaptive:at(t).prediction,shrinkage,variance},h,fit);
  return {...mix,origin:t,horizon:h,trainedThrough:fit.last,trainingCount:fit.n};
 };
}
