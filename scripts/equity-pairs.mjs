import {advancedFeatures,dampedAR,fitAdvancedForecast} from '../advanced-math.js';
import {adaptiveForecaster} from '../adaptive-forecast.js';
import {riseForecaster} from '../rise-probability.js';
import {shrinkageForecast} from '../shrinkage-forecast.js';
import {fitAR,fitRidge,mean} from '../quant-math.js';

export const returns=['Zero','Mean','AR1','Ridge','RollingMean','RollingAR','AdvancedRidge','OLS','KNN50','Boosting','DampedAR','Adaptive','Shrinkage'];
export const probabilities=['Even','Frequency','Logistic'];
export const columns=['market','ticker','h','origin','target','actual','rose',...returns,...probabilities];

export function* origins(rows){
 for(const year of ['2025','2026']){
  const last=rows.findLastIndex(r=>r.date.startsWith(year));
  for(let t=last-20;t>=471&&rows[t].date.startsWith(year);t-=20)yield t;
 }
}

// Use the application's own estimators. Precomputed feature rows are causal by index.
// Withhold an entire forecast tuple if an unregularized fit has insufficient rank.
export function pairedRows(rows){
 const prices=rows.map(r=>r.price),features=advancedFeatures(prices);
 const daily=prices.slice(1).map((x,i)=>Math.log(x/prices[i]));
 const results=[],singular={5:0,20:0};
 for(const h of [5,20]){
  const adaptive=adaptiveForecaster(prices,h),odds=riseForecaster(prices,h);
  for(const t of origins(rows)){
   const {predictions:p,audit}=fitAdvancedForecast(prices,features,t,h,252);
   if(p.OLS===null){singular[h]++;continue;}
   const ridge=fitRidge(daily,t-1,h),ar=fitAR(daily,t-1,h);
   if(audit.lastTrainingTarget!==t||ridge.training.lastLabelEnd!==t-1||ar.training.lastLabelEnd!==t-1)
    throw Error('Unmatched training cutoff');
   const {up,frequency}=odds(t);
   const forecasts={Zero:0,Mean:mean(daily.slice(0,t))*h,AR1:ar.prediction,Ridge:ridge.prediction,
    RollingMean:p.Mean,RollingAR:p.AR1,AdvancedRidge:p.Ridge,OLS:p.OLS,KNN50:p.KNN50,Boosting:p.Boosting,
    DampedAR:dampedAR(prices,t,h).prediction,Adaptive:adaptive(t).prediction,Shrinkage:shrinkageForecast(prices,t,h).prediction,
    Even:.5,Frequency:frequency,Logistic:up};
   const actual=Math.log(prices[t+h]/prices[t]),rose=Number(prices[t+h]>prices[t]);
   if(!Number.isFinite(actual)||returns.some(k=>!Number.isFinite(forecasts[k]))||
    probabilities.some(k=>!(forecasts[k]>=0&&forecasts[k]<=1)))throw Error('Bad forecast');
   results.push({h,origin:rows[t].date,target:rows[t+h].date,actual,rose,...forecasts});
  }
 }
 return {results,singular};
}
