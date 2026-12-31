import {dampedAR} from './advanced-math.js';

export const SHRINKAGE_VERSION='longhand-shrinkage-1.0.0';

// Origin t is a price index. The last innovation available ends exactly at t.
export function shrinkageForecast(prices,t,h){
 if(!Array.isArray(prices)||!Number.isInteger(t)||t<60||t>=prices.length||![5,20].includes(h))
  throw Error('Invalid shrinkage origin or horizon.');
 const ar=dampedAR(prices,t,h).prediction; // validates all n + 1 prices
 const n=Math.min(756,t);
 let sum=0,squares=0,recent=0;
 for(let i=t-n+1;i<=t;i++){
  const r=Math.log(prices[i]/prices[i-1]);
  sum+=r;
  squares+=r*r;
  if(i>t-60)recent+=r*r;
 }
 const variance=(squares/n+recent/60)/2;
 const drift=(sum-252*variance)/(n+504);
 const bound=.5*Math.sqrt(h*variance);
 const prediction=Math.max(-bound,Math.min(bound,h*drift+ar));
 if(!Number.isFinite(prediction))throw Error('Non-finite shrinkage forecast.');
 return {prediction,drift,variance,ar,bound,observations:n};
}

// Match the archived core origins, without writing back into historical scores.
export function shrinkageComparison(rows,forecast){
 const prices=rows.map(r=>r.price),h=forecast.horizon;
 const current=shrinkageForecast(prices,prices.length-1,h);
 const sign=x=>Math.abs(x)<=1e-12?0:Math.sign(x);
 let squared=0,hits=0,n=0,previous=0;
 for(const {origin,targetEnd} of forecast.audit??[]){
  const t=origin+1,end=targetEnd+1;
  if(t<previous||end!==t+h||end>=prices.length)throw Error('Unmatched shrinkage test window.');
  const {prediction}=shrinkageForecast(prices,t,h),actual=Math.log(prices[end]/prices[t]);
  if(!Number.isFinite(actual))throw Error('Invalid shrinkage outcome.');
  squared+=(actual-prediction)**2;
  hits+=Number(sign(actual)===sign(prediction));
  previous=end;
  n++;
 }
 return {...current,count:n,rmse:n?Math.sqrt(squared/n):null,direction:n?hits/n:null};
}
