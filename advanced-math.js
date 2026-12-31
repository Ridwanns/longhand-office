import {materialGap} from './quant-history.js';
// Office-owned causal models. Separate contract: immutable core-v1 runs are unchanged.
import {mean,variance,quantile} from './quant-math.js';
export const ADVANCED_VERSION='longhand-advanced-1.0.0';
const need=(v,s)=>{if(!v)throw Error(s);},finite=Number.isFinite;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sum=a=>a.reduce((s,v)=>s+v,0),sign=x=>Math.abs(x)<=1e-12?0:Math.sign(x);
export function normalizedAdvancedSource(input){
 need(input&&['US','IDX'].includes(input.market)&&/^[A-Z]{1,6}(-[A-Z])?$/.test(input.ticker),'Invalid advanced instrument identity.');
 need(input.currency===(input.market==='US'?'USD':'IDR')&&['raw','adjusted'].includes(input.basis),'Incompatible advanced currency / price basis.');
 const normalize=rows=>{need(Array.isArray(rows)&&rows.length>=350&&rows.length<=10000,'Advanced models need 350–10000 actual completed prices.');return rows.map((r,i)=>{need(r&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&finite(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date&&r.date<=input.cutoff&&(!i||r.date>rows[i-1].date)&&finite(r.price)&&r.price>0,'Invalid, missing, duplicate or future advanced price.');need(!i||!materialGap(input.market,rows[i-1].date,r.date),'Advanced history contains a gap longer than ten calendar days.');const x={date:r.date,price:r.price};if(r.ohlc!==undefined){const o=r.ohlc;need(o&&['open','high','low','close'].every(k=>finite(o[k])&&o[k]>0)&&o.low<=Math.min(o.open,o.close)&&o.high>=Math.max(o.open,o.close)&&o.low<=o.high,'Invalid observed OHLC.');x.ohlc={open:o.open,high:o.high,low:o.low,close:o.close};}return x;});};
 need(/^\d{4}-\d{2}-\d{2}$/.test(input.cutoff)&&finite(Date.parse(input.cutoff))&&input.cutoff<=new Date().toISOString().slice(0,10),'Invalid or future cutoff.');
 need(typeof input.provider==='string'&&input.provider.length<=2000&&finite(Date.parse(input.retrievedAt))&&Date.parse(input.retrievedAt)<=Date.now()+300000,'Invalid source provenance.');
 const out={ticker:input.ticker,market:input.market,currency:input.currency,basis:input.basis,cutoff:input.cutoff,provider:input.provider,retrievedAt:input.retrievedAt,rows:normalize(input.rows)};
 need(out.rows.at(-1).date===out.cutoff,'Advanced cutoff must equal the last retained completed price.');
 if(input.benchmark){const b=input.benchmark;need(input.market==='US'&&b.ticker==='SPY'&&b.currency==='USD'&&b.basis===input.basis&&finite(Date.parse(b.retrievedAt))&&Date.parse(b.retrievedAt)<=Date.now()+300000,'Benchmark identity / currency / basis mismatch.');out.benchmark={ticker:'SPY',currency:'USD',basis:b.basis,retrievedAt:b.retrievedAt,rows:normalize(b.rows)};}
 return out;
}
export function advancedFeatures(prices){
 const r=prices.slice(1).map((p,i)=>Math.log(p/prices[i])),rsi=Array(prices.length).fill(50);let gain=0,loss=0;
 for(let i=1;i<=14;i++){gain+=Math.max(prices[i]-prices[i-1],0)/14;loss+=Math.max(prices[i-1]-prices[i],0)/14;}
 rsi[14]=loss?100-100/(1+gain/loss):gain?100:50;
 for(let i=15;i<prices.length;i++){gain=(gain*13+Math.max(prices[i]-prices[i-1],0))/14;loss=(loss*13+Math.max(prices[i-1]-prices[i],0))/14;rsi[i]=loss?100-100/(1+gain/loss):gain?100:50;}
 return prices.map((p,t)=>t<200?null:[...[1,5,20,60].map(h=>Math.log(p/prices[t-h])),Math.sqrt(variance(r.slice(t-20,t))),Math.sqrt(variance(r.slice(t-60,t))),p/mean(prices.slice(t-49,t+1))-1,p/mean(prices.slice(t-199,t+1))-1,rsi[t]/100,p/Math.max(...prices.slice(t-199,t+1))-1]);
}
function linear(X,y,penalty=10){
 const n=X.length,k=X[0].length,ym=mean(y),means=Array.from({length:k},(_,j)=>mean(X.map(x=>x[j]))),scales=means.map((m,j)=>Math.sqrt(mean(X.map(x=>(x[j]-m)**2)))||1),z=X.map(x=>x.map((v,j)=>(v-means[j])/scales[j]));
 // Modified Gram-Schmidt QR on an augmented Ridge system; rank failure withholds OLS.
 const A=Array.from({length:k},(_,j)=>[...z.map(x=>x[j]),...Array.from({length:k},(_,i)=>i===j?Math.sqrt(penalty):0)]),target=[...y.map(v=>v-ym),...Array(k).fill(0)],Q=[],R=Array.from({length:k},()=>Array(k).fill(0));
 for(let j=0;j<k;j++){
  // Each column is private. Preserve the projection order without copying it for each step.
  const v=A[j];
  for(let i=0;i<j;i++){
   const q=Q[i];
   let projection=0;
   for(let t=0;t<v.length;t++)projection+=q[t]*v[t];
   R[i][j]=projection;
   for(let t=0;t<v.length;t++)v[t]-=projection*q[t];
  }
  R[j][j]=Math.sqrt(dot(v,v));
  if(R[j][j]<1e-9)return null;
  Q.push(v.map(a=>a/R[j][j]));
 }
 const b=Q.map(q=>dot(q,target)),coef=Array(k).fill(0);for(let j=k-1;j>=0;j--)coef[j]=(b[j]-sum(coef.slice(j+1).map((c,i)=>c*R[j][j+1+i])))/R[j][j];
 return {predict:x=>ym+dot(coef,x.map((v,j)=>(v-means[j])/scales[j])),parameters:{penalty,means,scales,coefficients:coef,intercept:ym,labels:n},z,query:x=>x.map((v,j)=>(v-means[j])/scales[j])};
}
export function fitStumps(X,y){
 const k=X[0].length,bins=32,rounds=80,rate=.05,l2=10,minLeaf=40,intercept=mean(y),pred=Array(y.length).fill(intercept),sorted=Array.from({length:k},(_,j)=>X.map((_,i)=>i).sort((a,b)=>X[a][j]-X[b][j]||a-b)),cuts=sorted.map((ids,j)=>{const values=[...new Set(Array.from({length:bins-1},(_,i)=>X[ids[Math.floor((i+1)*ids.length/bins)]][j]))];let n=0;return values.map(cut=>{while(n<ids.length&&X[ids[n]][j]<=cut)n++;return {cut,count:n};});});
 const stumps=[],prefix=new Float64Array(X.length+1),residual=new Float64Array(X.length);
 // No change in row order or summation. Reuse the buffers for every boosting round.
 for(let iter=0;iter<rounds;iter++){
  let total=0;
  for(let i=0;i<X.length;i++){
   residual[i]=y[i]-pred[i];
   total+=residual[i];
  }
  let best=null,bestScore=0;
  for(let j=0;j<k;j++){let partial=0;
   const ids=sorted[j];
   for(let pos=0;pos<ids.length;pos++){
    partial+=residual[ids[pos]];
    prefix[pos+1]=partial;
   }
   for(const {cut,count} of cuts[j]){const left=prefix[count],rightCount=X.length-count;if(count<minLeaf||rightCount<minLeaf)continue;const right=total-left,score=left*left/(count+l2)+right*right/(rightCount+l2);if(score>bestScore){bestScore=score;best={j,cut,left:rate*left/(count+l2),right:rate*right/(rightCount+l2)};}}}
  if(!best)break;stumps.push(best);for(let i=0;i<X.length;i++)pred[i]+=X[i][best.j]<=best.cut?best.left:best.right;
 }
 return {predict:x=>intercept+sum(stumps.map(s=>x[s.j]<=s.cut?s.left:s.right)),parameters:{intercept,rounds:stumps.length,learningRate:rate,bins,minLeaf,l2,stumps}};
}
export function fitAdvancedForecast(prices,features,origin,h,minimum){
 const origins=[];for(let i=200;i+h<=origin;i++)origins.push(i);need(origins.length>=minimum,'Insufficient matured labels.');const retained=origins.slice(-756),X=retained.map(i=>features[i]),y=retained.map(i=>Math.log(prices[i+h]/prices[i])),ridge=linear(X,y,10),ols=linear(X,y,0),boost=fitStumps(X,y);need(ridge,'Ridge fit failed.');const query=ridge.query(features[origin]),nearest=ridge.z.map((x,i)=>({i,d:sum(x.map((v,j)=>(v-query[j])**2))})).sort((a,b)=>a.d-b.d||a.i-b.i).slice(0,50);
 const r=prices.slice(Math.max(0,origin-756),origin+1).slice(1).map((p,i)=>Math.log(p/prices[Math.max(0,origin-756)+i])),x=r.slice(0,-1),yy=r.slice(1),xm=mean(x),ym=mean(yy),den=sum(x.map(v=>(v-xm)**2)),phi=den?sum(x.map((v,i)=>(v-xm)*(yy[i]-ym)))/den:0,intercept=ym-phi*xm;let current=r.at(-1),ar=0;for(let i=0;i<h;i++){current=intercept+phi*current;ar+=current;}
 const predictions={Ridge:ridge.predict(features[origin]),OLS:ols?.predict(features[origin])??null,KNN50:mean(nearest.map(v=>y[v.i])),Boosting:boost.predict(features[origin]),AR1:ar,Mean:mean(y),Zero:0};
 need(Object.values(predictions).every(v=>v===null||finite(v)),'Forecast overflow.');return {predictions,audit:{origin,lastTrainingTarget:retained.at(-1)+h,firstTrainingOrigin:retained[0],labels:retained.length},parameters:{ridge:ridge.parameters,ols:ols?.parameters??null,boosting:boost.parameters,ar:{phi,intercept}}};
}
// Experimental candidate. No future rows are inspected, even for scale estimation.
export function dampedAR(prices,origin,horizon){
 need(Number.isInteger(origin)&&origin>=2&&origin<prices.length&&[5,20].includes(horizon),'Invalid damped AR origin or horizon.');
 let last,xy=0,xx=0;
 for(let i=Math.max(1,origin-755);i<=origin;i++){
  need(finite(prices[i])&&prices[i]>0&&finite(prices[i-1])&&prices[i-1]>0,'Missing AR observation.');
  const r=Math.log(prices[i]/prices[i-1]);
  need(finite(r),'Invalid log return.');
  if(last!==undefined){xy+=last*r;xx+=last*last;}
  last=r;
 }
 const phi=xx?Math.max(-.25,Math.min(.25,.5*xy/xx)):0;
 let prediction=0;
 for(let i=0;i<horizon;i++){last*=phi;prediction+=last;}
 return {phi,prediction};
}

// Supplemental comparison for existing archived studies. Keep saved predictions and
// hashes untouched. A missing outcome cannot be silently dropped from the baseline.
export function dampedReplay(sourceRows,forecast){
 if(!forecast?.rows?.length)return null;
 const rows=sourceRows.slice(-3000),prices=rows.map(r=>r.price),h=forecast.horizon;
 let squared=0,zero=0,absolute=0,last=-1;
 for(const row of forecast.rows){
  const o=row.origin,t=row.target;
  need(o>=last&&t===o+h&&rows[o]?.date===row.date&&rows[t]?.date===row.targetDate,'Unmatched forecast dates.');
  const actual=Math.log(prices[t]/prices[o]);
  need(finite(actual)&&Math.abs(actual-row.actual)<1e-10,'Invalid forecast outcome.');
  const error=dampedAR(prices,o,h).prediction-actual;
  squared+=error*error;
  absolute+=Math.abs(error);
  zero+=actual*actual;
  last=t;
 }
 const count=forecast.rows.length;
 return {count,rmse:Math.sqrt(squared/count),mae:absolute/count,zeroRMSE:Math.sqrt(zero/count),
  improvement:zero>0?1-Math.sqrt(squared/zero):null,
  prediction:dampedAR(prices,prices.length-1,h).prediction};
}

export function forecastSuite(prices,dates,stage=()=>{}){
 const features=advancedFeatures(prices),minimum=prices.length<1200?252:756,out=[];
 for(const h of [5,20]){stage('Return models · '+h+' sessions');const first=Math.max(200+minimum-1+h,prices.length-1-40*h),rows=[],errors=Object.fromEntries(['Ridge','OLS','KNN50','Boosting','AR1','Mean','Zero'].map(k=>[k,[]]));
  for(let o=first;o+h<prices.length;o+=h){const fit=fitAdvancedForecast(prices,features,o,h,minimum),actual=Math.log(prices[o+h]/prices[o]),intervals={};for(const [k,p]of Object.entries(fit.predictions)){intervals[k]=p!==null&&errors[k].length>=30?{lower:p+quantile(errors[k],.05),upper:p+quantile(errors[k],.95),calibrationErrors:errors[k].length}:null;if(p!==null)errors[k].push(actual-p);}rows.push({origin:o,date:dates[o],target:o+h,targetDate:dates[o+h],actual,predictions:fit.predictions,intervals,audit:fit.audit});}
  if(200+minimum-1+h>prices.length-1){out.push({horizon:h,available:false,reason:'Needs '+minimum+' matured labels after the 200-session feature warmup.',rows:[],models:[],conformal:null});continue;}
  const final=fitAdvancedForecast(prices,features,prices.length-1,h,minimum),scoreBaseline=sample=>sample.length?Math.sqrt(mean(sample.map(r=>(r.actual-r.predictions.Mean)**2))):null;
  const models=Object.entries(final.predictions).map(([name,prediction])=>{const valid=rows.filter(r=>r.predictions[name]!==null),e=valid.map(r=>r.actual-r.predictions[name]),rmse=e.length?Math.sqrt(mean(e.map(v=>v*v))):null,covered=valid.filter(r=>r.intervals[name]),baseline=scoreBaseline(valid);return {name,prediction,simpleReturn:prediction===null?null:Math.expm1(prediction),rmse,mae:e.length?mean(e.map(Math.abs)):null,count:e.length,direction:e.length?mean(valid.map(r=>Number(sign(r.actual)===sign(r.predictions[name])))):null,improvementVsMean:baseline>0&&rmse!==null?1-rmse/baseline:null,coverage:covered.length?mean(covered.map(r=>Number(r.actual>=r.intervals[name].lower&&r.actual<=r.intervals[name].upper))):null,coverageCount:covered.length,interval:prediction!==null&&e.length>=30?{lower:prediction+quantile(e,.05),upper:prediction+quantile(e,.95),errors:e.length}:null};});
  const o=prices.length-1,cal=Array.from({length:20},(_,i)=>o-20*h+i*h),proper=[];for(let i=200;i+h<cal[0];i++)proper.push(i);let conformal=null;
  if(proper.length>=minimum){const kept=proper.slice(-756),fit=fitStumps(kept.map(i=>features[i]),kept.map(i=>Math.log(prices[i+h]/prices[i]))),res=cal.map(i=>Math.abs(Math.log(prices[i+h]/prices[i])-fit.predict(features[i]))).sort((a,b)=>a-b),q=res[18],pred=fit.predict(features[o]);conformal={prediction:pred,lower:pred-q,upper:pred+q,rank:19,calibrationOrigins:cal,lastProperTarget:kept.at(-1)+h,firstCalibration:cal[0],calibrationCount:20,level:.9};}
  out.push({horizon:h,available:true,minimumLabels:minimum,training:final.audit,parameters:final.parameters,models,rows,conformal,ranking:[...models].filter(m=>m.rmse!==null).sort((a,b)=>a.rmse-b.rmse).map(m=>m.name)});
 }
 return out;
}
export function garchFilter(r,parameters){const {omega,alpha,beta,backcast}=parameters;need(Array.isArray(r)&&r.length>0&&r.every(finite)&&[omega,alpha,beta,backcast].every(finite),'Invalid GARCH sample.');need(omega>0&&alpha>=0&&beta>=0&&alpha+beta<=.999000001&&backcast>0,'Invalid stationary GARCH parameters.');const values=[backcast];for(let t=1;t<r.length;t++)values.push(omega+alpha*r[t-1]**2+beta*values[t-1]);need(values.every(finite),'GARCH variance overflow.');return values;}
export function fitGarch(returns){
 const r=returns.map(v=>v*100),backcast=Math.max(mean(r.map(v=>v*v)),1e-8),loss=p=>{if(p[1]<0||p[2]<0||p[1]+p[2]>.999)return Infinity;const params={omega:Math.exp(p[0])*(1-p[1]-p[2]),alpha:p[1],beta:p[2],backcast},h=garchFilter(r,params);return mean(h.map((v,i)=>.5*(Math.log(v)+r[i]*r[i]/v)));};let best=null;
 for(const start of [[.05,.9],[.15,.75],[.02,.97]]){let p=[Math.log(backcast),...start],score=loss(p),steps=[.5,.05,.05],iterations=0;for(;iterations<240;iterations++){let improved=false;for(let j=0;j<3;j++)for(const direction of [-1,1]){const q=[...p];q[j]+=direction*steps[j];if(q[0]<Math.log(backcast)-5||q[0]>Math.log(backcast)+5)continue;const value=loss(q);if(value<score-1e-10){p=q;score=value;improved=true;}}if(!improved)steps=steps.map(s=>s*.5);if(Math.max(...steps)<1e-5)break;}const candidate={omega:Math.exp(p[0])*(1-p[1]-p[2])/10000,alpha:p[1],beta:p[2],backcast:backcast/10000,objective:score,iterations,converged:Math.max(...steps)<1e-5};if(!best||score<best.objective)best=candidate;}
 return best;
}
function volatilitySuite(r,dates){const first=Math.max(252,r.length-252),rows=[],refits=[];let params,h,ew=mean(r.slice(0,60).map(v=>v*v));for(let t=60;t<first;t++)ew=.94*ew+.06*r[t]*r[t];
 for(let t=first;t<r.length;t++){if((t-first)%63===0){params=fitGarch(r.slice(Math.max(0,t-756),t));const filtered=garchFilter(r.slice(Math.max(0,t-756),t),params);h=params.omega+params.alpha*r[t-1]**2+params.beta*filtered.at(-1);refits.push({informationThrough:dates[t],parameters:params});}rows.push({date:dates[t+1],informationThrough:dates[t],garch:h,ewma:ew,rolling60:mean(r.slice(t-60,t).map(v=>v*v)),actual:r[t]*r[t]});h=params.omega+params.alpha*r[t]**2+params.beta*h;ew=.94*ew+.06*r[t]**2;}
 const current=fitGarch(r.slice(-756)),last=garchFilter(r.slice(-756),current).at(-1),scores=Object.fromEntries(['garch','ewma','rolling60'].map(k=>[k,{qlike:mean(rows.map(row=>{const h=Math.max(row[k],1e-14);return Math.log(h)+row.actual/h;})),varianceMse:mean(rows.map(row=>(row[k]-row.actual)**2))}]));
 return {rows,refits,scores,current:{garch:current.omega+current.alpha*r.at(-1)**2+current.beta*last,ewma:ew,rolling60:mean(r.slice(-60).map(v=>v*v))},parameters:current,protocol:'Zero-mean Gaussian QML; bounded deterministic multi-start pattern search, not the Atlas SLSQP optimizer. Rolling 756-return training, causal refit every 63 sessions; last 252 eligible sessions scored. Current fit is excluded from evaluation.'};
}
const emission=(x,m,v)=>Math.exp(-.5*(x-m)**2/v)/Math.sqrt(2*Math.PI*v);
export function fitRegime(values){
 const r=values.map(v=>v*100),mu=mean(r),v=Math.max(variance(r),.001);let means=[mu,mu],vars=[v*.5,v*1.5],A=[[.95,.05],[.05,.95]],pi=[.5,.5],previous=-Infinity,iterations=0,converged=false,filtered;
 for(;iterations<60;iterations++){const emissions=r.map(x=>means.map((m,k)=>Math.max(emission(x,m,vars[k]),1e-200))),alpha=[],scales=[];let likelihood=0;
  for(let t=0;t<r.length;t++){const prior=t?A[0].map((_,k)=>alpha[t-1][0]*A[0][k]+alpha[t-1][1]*A[1][k]):pi,raw=prior.map((p,k)=>p*emissions[t][k]),scale=sum(raw);scales.push(scale);alpha.push(raw.map(x=>x/scale));likelihood+=Math.log(scale);}
  filtered=alpha.at(-1);if(iterations>0&&Math.abs(likelihood-previous)<.001){converged=true;break;}previous=likelihood;
  const beta=Array(r.length);beta[r.length-1]=[1,1];for(let t=r.length-2;t>=0;t--)beta[t]=A.map(row=>sum(row.map((a,k)=>a*emissions[t+1][k]*beta[t+1][k]))/scales[t+1]);const gamma=alpha.map((a,t)=>{const raw=a.map((p,k)=>p*beta[t][k]),total=sum(raw);return raw.map(p=>p/total);}),counts=[[0,0],[0,0]];
  for(let t=0;t<r.length-1;t++){const raw=A.map((row,j)=>row.map((a,k)=>alpha[t][j]*a*emissions[t+1][k]*beta[t+1][k])),den=sum(raw.flat());for(let j=0;j<2;j++)for(let k=0;k<2;k++)counts[j][k]+=raw[j][k]/den;}
  pi=gamma[0];A=counts.map(row=>{const total=sum(row)+2e-6;return row.map(v=>(v+1e-6)/total);});means=[0,1].map(k=>sum(r.map((x,t)=>x*gamma[t][k]))/sum(gamma.map(g=>g[k])));vars=[0,1].map(k=>Math.max(.001,sum(r.map((x,t)=>(x-means[k])**2*gamma[t][k]))/sum(gamma.map(g=>g[k]))));
 }
 // Refilter using the final parameters, including after an iteration-limit stop.
 let prob=pi;for(let t=0;t<r.length;t++){const prior=t?[prob[0]*A[0][0]+prob[1]*A[1][0],prob[0]*A[0][1]+prob[1]*A[1][1]]:prob,raw=prior.map((p,k)=>p*Math.max(emission(r[t],means[k],vars[k]),1e-200));prob=raw.map(x=>x/sum(raw));}
 return {means,variances:vars,transition:A,probabilities:prob,iterations,converged,stressState:vars[0]>vars[1]?0:1};
}
function regimeSuite(r,dates){const first=Math.max(252,r.length-252),rows=[],refits=[];let fit,prob;
 for(let t=first;t<r.length;t++){if((t-first)%126===0){fit=fitRegime(r.slice(Math.max(0,t-756),t));prob=fit.probabilities;refits.push({informationThrough:dates[t],fit});}const prior=[prob[0]*fit.transition[0][0]+prob[1]*fit.transition[1][0],prob[0]*fit.transition[0][1]+prob[1]*fit.transition[1][1]],raw=prior.map((p,k)=>p*Math.max(emission(r[t]*100,fit.means[k],fit.variances[k]),1e-200));prob=raw.map(x=>x/sum(raw));rows.push({date:dates[t+1],stressProbability:prob[fit.stressState],fitThrough:refits.at(-1).informationThrough});}
 return {rows,refits,current:rows.at(-1),protocol:'Two-state Gaussian EM, variance floor 0.001 percent-squared; causal rolling training / refit every 126 sessions. Forward filtered after each observed return, no future smoothing. Stress means higher fitted variance, not an economic recession or buy/sell signal.'};
}
function* scenarioPathStream(prices,h,seed){
 const r=prices.slice(1).map((p,i)=>Math.log(p/prices[i])).slice(-756),sigma=Math.sqrt(variance(r.slice(-60)));let state=seed>>>0;const uniform=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return ((state>>>0)+.5)/4294967296;},normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
 for(const kind of ['blockBootstrap','zeroLogDrift'])for(let n=0;n<5000;n++){let log=0,start=0;const path=[prices.at(-1)];for(let t=0;t<h;t++){if(t%5===0&&kind==='blockBootstrap')start=Math.floor(uniform()*r.length);log+=kind==='blockBootstrap'?r[(start+t%5)%r.length]:sigma*normal();const price=prices.at(-1)*Math.exp(log);need(finite(price)&&price>0,'Scenario overflow.');path.push(price);}yield {kind,path};}
}
// Deterministically replay the same generator, including the first model's RNG
// consumption. More display paths do not change a stored study or its 5,000 draws.
export function scenarioDisplayPaths(prices,h,seed,kind,count=120){
 need([5,20].includes(h)&&Number.isInteger(seed)&&seed>0&&seed<=4294967295&&['blockBootstrap','zeroLogDrift'].includes(kind)&&Number.isInteger(count)&&count>=1&&count<=5000,'Invalid display replay.');const out=[];
 for(const draw of scenarioPathStream(prices,h,seed)){if(draw.kind===kind)out.push(draw.path);if(out.length===count)break;}return out;
}
export function bootstrapScenarios(prices,h,seed,paths=5000){
 need([5,20].includes(h)&&Number.isInteger(seed)&&seed>0&&seed<=4294967295&&paths===5000,'Invalid simulation settings.');const r=prices.slice(1).map((p,i)=>Math.log(p/prices[i])).slice(-756),sigma=Math.sqrt(variance(r.slice(-60))),models={},stream=scenarioPathStream(prices,h,seed);
 for(const kind of ['blockBootstrap','zeroLogDrift']){const all=Array.from({length:paths},()=>stream.next().value.path);const terminal=all.map(p=>p.at(-1)),lo=Math.min(...terminal),hi=Math.max(...terminal),width=(hi-lo)/32||1,bins=Array.from({length:32},(_,i)=>({lower:lo+i*width,upper:lo+(i+1)*width,count:0}));terminal.forEach(x=>bins[Math.min(31,Math.floor((x-lo)/width))].count++);models[kind]={bands:Array.from({length:h+1},(_,t)=>({session:t,p05:quantile(all.map(p=>p[t]),.05),p50:quantile(all.map(p=>p[t]),.5),p95:quantile(all.map(p=>p[t]),.95)})),selectedPaths:all.slice(0,12),histogram:bins,negativeFraction:mean(terminal.map(p=>Number(p<prices.at(-1))))};}
 return {seed,paths,horizon:h,window:r.length,blockSessions:5,gaussianSigma:sigma,models,protocol:'Five-session circular historical block bootstrap versus IID Gaussian zero-log-drift / last-60 sample volatility. xorshift32 and Box–Muller; not NumPy-identical draws. Pointwise bands are process assumptions, not calibrated market probabilities.'};
}
function tailRisk(r,dates){const out=[];for(const confidence of [.95,.99]){const losses=r.slice(-756).map(v=>-Math.expm1(v)),v=quantile(losses,confidence),tail=losses.filter(x=>x>=v),first=Math.max(252,r.length-252),exceptions=[];for(let t=first;t<r.length;t++){const threshold=quantile(r.slice(Math.max(0,t-756),t).map(v=>-Math.expm1(v)),confidence);exceptions.push({date:dates[t+1],informationThrough:dates[t],threshold,loss:-Math.expm1(r[t]),breach:-Math.expm1(r[t])>threshold});}out.push({confidence,var:v,es:mean(tail),window:losses.length,tailCount:tail.length,exceptionCount:exceptions.filter(x=>x.breach).length,exceptionRate:mean(exceptions.map(x=>Number(x.breach))),exceptions});}return out;}
function harSuite(rows){if(rows.some(r=>!r.ohlc))return {available:false,reason:'Actual OHLC was not retained in this run. HAR requires observed OHLC; close prices are not substituted.'};const v=rows.map(({ohlc:o})=>Math.sqrt(Math.max(0,.5*Math.log(o.high/o.low)**2-(2*Math.log(2)-1)*Math.log(o.close/o.open)**2)*252)),first=Math.max(274,v.length-252),records=[];
 const feature=t=>[v[t-1],mean(v.slice(t-5,t)),mean(v.slice(t-22,t))];for(let t=first;t<v.length;t++){const origins=Array.from({length:t-22},(_,i)=>i+22).slice(-756),fit=linear(origins.map(feature),origins.map(i=>v[i]),0);if(fit)records.push({date:rows[t].date,informationThrough:rows[t-1].date,forecast:Math.max(0,fit.predict(feature(t))),actual:v[t]});}const indices=Array.from({length:v.length-22},(_,i)=>i+22),fit=linear(indices.map(feature),indices.map(i=>v[i]),0);return {available:!!fit,reason:fit?null:'Rank-deficient OHLC HAR fit.',current:fit?Math.max(0,fit.predict([v.at(-1),mean(v.slice(-5)),mean(v.slice(-22))])):null,records,rmse:records.length?Math.sqrt(mean(records.map(r=>(r.forecast-r.actual)**2))):null,protocol:'HAR of annualized daily Garman–Klass OHLC volatility; not intraday realized variance. Causal daily refitting with up to 756 labels.'};}
function benchmarkStudy(source){if(!source.benchmark)return {available:false,reason:source.market==='IDX'?'No matched local index / currency-compatible benchmark history. US factors are not substituted.':'Matching SPY history is unavailable; no benchmark beta is invented.'};const map=new Map(source.benchmark.rows.map(r=>[r.date,r.price])),aligned=source.rows.filter(r=>map.has(r.date));if(aligned.length<350)return {available:false,reason:'Needs at least 350 common observed source / benchmark prices.'};const x=aligned.slice(1).map((r,i)=>Math.log(map.get(r.date)/map.get(aligned[i].date))),y=aligned.slice(1).map((r,i)=>Math.log(r.price/aligned[i].price)),xm=mean(x.slice(0,252)),ym=mean(y.slice(0,252)),den=sum(x.slice(0,252).map(v=>(v-xm)**2));if(den<1e-14)return {available:false,reason:'Benchmark training variance is zero.'};let beta=sum(x.slice(0,252).map((v,i)=>(v-xm)*(y[i]-ym)))/den,intercept=ym-beta*xm,stateVariance=1,noise=Math.max(variance(y.slice(0,252).map((v,i)=>v-intercept-beta*x[i])),1e-10);const records=[];for(let t=252;t<x.length;t++){stateVariance+=.0001;const gain=stateVariance*x[t]/(x[t]*x[t]*stateVariance+noise);beta+=gain*(y[t]-intercept-beta*x[t]);stateVariance*=1-gain*x[t];records.push({date:aligned[t+1].date,beta,stateVariance});}return {available:true,benchmark:'SPY',count:aligned.length,first:aligned[0].date,last:aligned.at(-1).date,records,current:records.at(-1),protocol:'USD same-basis common-date log returns; first-252 OLS intercept/beta initialization, forward Kalman beta with fixed process variance 0.0001. Descriptive sensitivity, not CAPM alpha or a forecast.'};}
export function analyzeAdvanced(input,settings={horizon:20,seed:20261013},stage=()=>{}){
 const source=normalizedAdvancedSource(input);need(settings&&Object.keys(settings).sort().join(',')==='horizon,seed'&&[5,20].includes(settings.horizon)&&Number.isInteger(settings.seed)&&settings.seed>0&&settings.seed<=4294967295,'Invalid advanced settings.');const rows=source.rows.slice(-3000),prices=rows.map(r=>r.price),dates=rows.map(r=>r.date),r=prices.slice(1).map((p,i)=>Math.log(p/prices[i]));need(r.every(finite)&&Math.max(...r.map(Math.abs))<5,'Extreme log returns exceed advanced model bounds; inspect price adjustment / source.');
 const forecasts=forecastSuite(prices,dates,stage);stage('Conditional volatility · GARCH');const volatility=volatilitySuite(r,dates);stage('Forward market regimes');const regimes=regimeSuite(r,dates);stage('5,000-path bootstrap and Gaussian scenarios');const simulation=bootstrapScenarios(prices,settings.horizon,settings.seed);stage('Tail risk and eligible source models');
 return {mathVersion:ADVANCED_VERSION,observations:rows.length,sourceObservations:source.rows.length,firstDate:dates[0],lastDate:dates.at(-1),forecasts,volatility,regimes,simulation,risk:tailRisk(r,dates),har:harSuite(rows),benchmark:benchmarkStudy({...source,rows}),factors:{available:false,reason:'Matched dated risk-free / Fama–French inputs are not connected. No CAPM/FF alpha is inferred from stock prices.'},protocol:'Separately versioned research, no portfolio writes or trading instructions. Maximum latest 3000 source prices; forecasts use rolling maximum 756 labels, up to 40 nonoverlapping test origins per horizon. Ranking is retrospective; prospective model performance is not established.'};
}
