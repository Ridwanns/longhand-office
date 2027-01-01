import {combineReturns,ensembleFit,ENSEMBLE_VERSION} from './ensemble-forecast.js';
import {shrinkageForecast,SHRINKAGE_VERSION} from './shrinkage-forecast.js';
import {ADVANCED_VERSION} from './advanced-math.js';
import {materialGap} from './quant-history.js';
import {ADAPTIVE_VERSION,adaptiveForecaster} from './adaptive-forecast.js';
import {RISE_VERSION,riseForecaster} from './rise-probability.js';
import {MIN_OBSERVATIONS} from './quant-math.js';
const LEGACY_VERSION='longhand-prospective-1.0.0';
const ADAPTIVE_ONLY='longhand-prospective-1.1.0';
const PROBABILITY_VERSION='longhand-prospective-1.2.0';
export const PREDICTION_VERSION='longhand-prospective-1.3.0';
export const FORWARD_START='2026-12-31';
export const FORWARD_MODELS=['Ensemble','Damped AR','Adaptive','Shrinkage'];
export function forwardFit(market,h){
 return ensembleFit(market,h,FORWARD_START);
}
export function supportsForward(run){
 const {metadata:m,observations}=run.dataset;
 return run.config.basis==='adjusted'&&m.instrumentType==='EQUITY'&&m.provider==='yahoo'&&
  observations.length>=MIN_OBSERVATIONS&&observations.at(-1).date>=FORWARD_START;
}
// One fit per exchange/horizon throughout the prospective wave. Never look up a later month.
function fitEvidence(market,h,variance){
 const fit=forwardFit(market,h);
 return {version:ENSEMBLE_VERSION,arVersion:ADVANCED_VERSION,shrinkageVersion:SHRINKAGE_VERSION,
  month:'2026-12',trainedThrough:fit.last,coefficients:[...fit.Ensemble],variance};
}
export function forwardPoints(prices,market,h,adaptive){
 const t=prices.length-1;
 if(t<MIN_OBSERVATIONS-1)throw Error('Insufficient history for Ensemble registration.');
 const {ar,prediction:shrinkage,variance}=shrinkageForecast(prices,t,h);
 adaptive??=adaptiveForecaster(prices,h)(t).prediction;
 const {prediction}=combineReturns({ar,adaptive,shrinkage,variance},h,forwardFit(market,h));
 return {fit:fitEvidence(market,h,variance),values:{Ensemble:prediction,'Damped AR':ar,Adaptive:adaptive,Shrinkage:shrinkage}};
}
function validateForward(p){
 const fit=p.forwardFit,h=p.horizon,market=p.market;
 if(!fit||p.basis!=='adjusted'||p.cutoff<FORWARD_START||
    JSON.stringify(fit)!==JSON.stringify(fitEvidence(market,h,fit.variance)))throw Error('Invalid frozen Ensemble fit.');
 const value=name=>p.forecasts.find(f=>f.name===name).logReturn;
 const mix=combineReturns({ar:value('Damped AR'),adaptive:value('Adaptive'),shrinkage:value('Shrinkage'),variance:fit.variance},h,forwardFit(market,h));
 if(mix.prediction!==value('Ensemble'))throw Error('Ensemble does not reconcile to frozen inputs.');
}
export function predictionNames(version){
 if(version===LEGACY_VERSION)return ['AR1','Ridge','Mean','Zero'];
 if(version===PREDICTION_VERSION)return [...predictionNames(PROBABILITY_VERSION),'Damped AR','Shrinkage','Ensemble'];
 if(version===ADAPTIVE_ONLY||version===PROBABILITY_VERSION)return ['AR1','Ridge','Mean','Zero','Adaptive'];
 throw Error('Unsupported forecast registry version.');
}
function validateOutcomeEvidence(e,p,checkedAt){if(!e||e.provider!=='Yahoo Finance'||!/^[a-f0-9]{64}$/.test(e.sourceHash)||e.sourceUrl!=='https://finance.yahoo.com/quote/'+p.ticker+(p.market==='IDX'?'.JK/':'/')||!Number.isFinite(Date.parse(e.retrievedAt))||!Number.isFinite(Date.parse(e.publishedAt))||Date.parse(e.retrievedAt)>Date.parse(e.publishedAt)+300000||Date.parse(e.publishedAt)>Date.parse(checkedAt)+300000)throw Error('Invalid retained outcome source provenance.');}
const iso=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function exchangeClock(at,market){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:market==='IDX'?'Asia/Jakarta':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(at)),p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,minutes:Number(p.hour)*60+Number(p.minute)};}
export function registrationEligibility(run,at=new Date().toISOString()){
 if(run?.status!=='completed')return 'Complete a core analysis first.';
 if(run.created&&Date.parse(run.created)>Date.parse(at)||run.dataset?.metadata?.retrievedAt&&Date.parse(run.dataset.metadata.retrievedAt)>Date.parse(at))return 'Model or source was created after the registration time. Backdated registration is rejected.';
 const cutoff=run.dataset?.observations?.at(-1)?.date,clock=exchangeClock(at,run.config.market),age=(Date.parse(clock.date)-Date.parse(cutoff))/86400000;
 if(!iso(cutoff)||age<0||age>4||run.dataset.metadata.lastCompletedSession!==cutoff)return 'Source history is too old or incomplete for prospective registration.';
 for(let d=Date.parse(cutoff)+86400000;d<Date.parse(clock.date);d+=86400000){const day=new Date(d).getUTCDay();if(day!==0&&day!==6)return 'An intervening weekday has passed. Use the latest completed source session; historical forecasts cannot be registered prospectively.';}
 const weekday=new Date(clock.date+'T00:00:00Z').getUTCDay();
 if(clock.date>cutoff&&weekday!==0&&weekday!==6&&clock.minutes>=(run.config.market==='IDX'?540:570))return 'A later trading session may already have started. Wait for a publication containing the latest completed session.';
 return null;
}
export function createPrediction(run,horizon,at=new Date().toISOString(),id=crypto.randomUUID(),mathVersion){
 const reason=registrationEligibility(run,at);if(reason)throw Error(reason);const f=run.results.forecasts.find(f=>f.horizon===horizon);if(!f||![5,20].includes(horizon))throw Error('Unsupported prediction horizon.');
 const prices=run.dataset.observations.map(r=>r.price);
 mathVersion??=supportsForward(run)?PREDICTION_VERSION:prices.length>=MIN_OBSERVATIONS?PROBABILITY_VERSION:LEGACY_VERSION;
 const names=predictionNames(mathVersion);
 const forecasts=f.models.map(m=>({name:m.name,logReturn:m.prediction,interval:m.interval?{lower:m.interval.lower,upper:m.interval.upper}:null}));
 const supplement={};
 if(mathVersion!==LEGACY_VERSION){
  supplement.adaptiveVersion=ADAPTIVE_VERSION;
  if(prices.length<MIN_OBSERVATIONS)throw Error('Insufficient history for Adaptive registration.');
  const {prediction,interval}=adaptiveForecaster(prices,horizon)(prices.length-1);
  if([PROBABILITY_VERSION,PREDICTION_VERSION].includes(mathVersion)){
   const odds=riseForecaster(prices,horizon)(prices.length-1);
   supplement.probability={version:RISE_VERSION,...odds};
  }
  forecasts.push({name:'Adaptive',logReturn:prediction,interval:interval?{lower:interval.lower,upper:interval.upper}:null});
  if(mathVersion===PREDICTION_VERSION){
   if(!supportsForward(run))throw Error('Ensemble requires eligible adjusted Yahoo stock history.');
   const {fit,values}=forwardPoints(prices,run.config.market,horizon,prediction);
   supplement.forwardFit=fit;
   for(const name of ['Damped AR','Shrinkage','Ensemble'])forecasts.push({name,logReturn:values[name],interval:null});
  }
 }
 if(!sameNames(forecasts,names))throw Error('Missing or duplicate forecast model.');
 return {format:'longhand-prospective-prediction',version:1,mathVersion,...supplement,id,registeredAt:at,coreRunId:run.id,coreModelVersion:run.results.modelVersion||run.config.modelVersion||'unrecorded',coreResultHash:run.resultHash,market:run.config.market,ticker:run.config.ticker,currency:run.dataset.metadata.currency,basis:run.config.basis,cutoff:run.dataset.observations.at(-1).date,basePrice:run.dataset.observations.at(-1).price,horizon,forecasts,status:'pending',outcome:null};
}
export function predictionOutcome(p,history,checkedAt=new Date().toISOString()){
 if(history?.metadata?.outcomeEvidence){validateOutcomeEvidence(history.metadata.outcomeEvidence,p,checkedAt);if(history.metadata.outcomeEvidence.retrievedAt!==history.metadata.retrievedAt)throw Error('Outcome evidence acquisition does not match the source.');}
 if(!Number.isFinite(Date.parse(checkedAt))||Date.parse(checkedAt)>Date.now()+300000||Date.parse(checkedAt)<Date.parse(p.registeredAt)||!Number.isFinite(Date.parse(history?.metadata?.retrievedAt))||Date.parse(history.metadata.retrievedAt)>Date.parse(checkedAt)+300000)throw Error('Future or invalid outcome acquisition/check timestamp.');
 if(history?.metadata?.ticker!==p.ticker||history.metadata.market!==p.market||history.metadata.currency!==p.currency||!Array.isArray(history.rows))throw Error('Outcome source identity or currency differs.');
 const priceKey=p.basis==='adjusted'?'adjustedClose':'rawClose',rows=history.rows.filter(r=>r.complete===true),anchor=rows.find(r=>r.date===p.cutoff),clock=exchangeClock(p.registeredAt,p.market);
 if(!anchor||!Number.isFinite(anchor[priceKey])||Math.abs(anchor[priceKey]-p.basePrice)>p.basePrice*1e-8)throw Error('Recorded price basis changed or anchor is missing. Outcome withheld; inspect corporate-action revisions.');
 const future=rows.filter(r=>r.date>p.cutoff);if(future.length<p.horizon)return null;
 const selected=future.slice(0,p.horizon);let previous=p.cutoff;
 for(const r of selected){if(!iso(r.date)||r.date<=previous||materialGap(p.market,previous,r.date)||!Number.isFinite(r[priceKey])||r[priceKey]<=0)throw Error('Missing, unordered or invalid outcome observations.');previous=r.date;}
 const first=selected[0].date;if(first<clock.date||first===clock.date&&clock.minutes>=(p.market==='IDX'?540:570))throw Error('Registration was after the first outcome session began. No prospective score assigned.');
 const date=selected.at(-1).date;if(date>exchangeClock(checkedAt,p.market).date)throw Error('Future outcome data rejected.');
 const actual=Math.log(selected.at(-1)[priceKey]/p.basePrice),sign=v=>Math.abs(v)<=1e-12?0:Math.sign(v);
 const rose=Number(selected.at(-1)[priceKey]>p.basePrice);
 const probabilityScore=p.probability?{rose,brier:(p.probability.up-rose)**2,frequencyBrier:(p.probability.frequency-rose)**2}:null;
 return {checkedAt,date,endPrice:selected.at(-1)[priceKey],actualLogReturn:actual,...(probabilityScore?{probabilityScore}:{}),sourceRetrievedAt:history.metadata.retrievedAt,rows:selected.map(r=>({date:r.date,price:r[priceKey]})),scores:p.forecasts.map(f=>({name:f.name,error:actual-f.logReturn,absoluteError:Math.abs(actual-f.logReturn),directionMatched:sign(actual)===sign(f.logReturn),intervalCovered:f.interval?actual>=f.interval.lower&&actual<=f.interval.upper:null})),...(history.metadata.outcomeEvidence?{sourceEvidence:history.metadata.outcomeEvidence}:{})};
}
function sameNames(forecasts,names){
 return Array.isArray(forecasts)&&forecasts.length===names.length&&names.every(name=>forecasts.some(f=>f?.name===name));
}
export function validatePrediction(p){
 const names=predictionNames(p?.mathVersion);
 const expectedAdaptive=p.mathVersion===LEGACY_VERSION?undefined:ADAPTIVE_VERSION;
 if([PROBABILITY_VERSION,PREDICTION_VERSION].includes(p.mathVersion)){
  const r=p.probability;
  if(r?.version!==RISE_VERSION||!Number.isFinite(r.up)||r.up<=0||r.up>=1||
   !Number.isFinite(r.frequency)||r.frequency<0||r.frequency>1||
   !Number.isInteger(r.count)||r.count<12||r.count>120)throw Error('Invalid registered probability.');
 }else if(p.probability!==undefined)throw Error('Unexpected registered probability.');
 if(p.coreModelVersion!==undefined&&(typeof p.coreModelVersion!=='string'||!p.coreModelVersion||p.coreModelVersion.length>100)||
  p.format!=='longhand-prospective-prediction'||p.version!==1||p.adaptiveVersion!==expectedAdaptive||
  !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(p.id)||
  !Number.isFinite(Date.parse(p.registeredAt))||Date.parse(p.registeredAt)>Date.now()+300000||
  !['US','IDX'].includes(p.market)||p.currency!==(p.market==='US'?'USD':'IDR')||!['raw','adjusted'].includes(p.basis)||
  !iso(p.cutoff)||!Number.isFinite(p.basePrice)||p.basePrice<=0||![5,20].includes(p.horizon)||!['pending','settled'].includes(p.status)||
  !sameNames(p.forecasts,names)||p.forecasts.some(f=>!Number.isFinite(f.logReturn)||f.interval!=null&&(!Number.isFinite(f.interval.lower)||!Number.isFinite(f.interval.upper)||f.interval.lower>f.interval.upper)))throw Error('Invalid prospective prediction record.');
 if(p.mathVersion===PREDICTION_VERSION)validateForward(p);
 else if(p.forwardFit!==undefined)throw Error('Unexpected Ensemble fit on an earlier registry version.');
 if(p.status==='pending'&&p.outcome!==null||p.status==='settled'&&!p.outcome)throw Error('Inconsistent prediction outcome.');
 if(p.status==='settled'){
  const o=p.outcome,key=p.basis==='adjusted'?'adjustedClose':'rawClose';
  if(!Array.isArray(o.rows)||o.rows.length!==p.horizon)throw Error('Incomplete retained outcome window.');
  const history={metadata:{ticker:p.ticker,market:p.market,currency:p.currency,retrievedAt:o.sourceRetrievedAt,...(o.sourceEvidence?{outcomeEvidence:o.sourceEvidence}:{})},rows:[{date:p.cutoff,[key]:p.basePrice,complete:true},...o.rows.map(r=>({date:r.date,[key]:r.price,complete:true}))]};
  if(JSON.stringify(predictionOutcome(p,history,o.checkedAt))!==JSON.stringify(o))throw Error('Retained outcome scores do not reconcile to frozen forecasts and prices.');
 }
 if(p.sourceRevisionUnresolved!==undefined&&typeof p.sourceRevisionUnresolved!=='boolean')throw Error('Invalid source-revision state.');
 if(p.lastReview!==undefined||p.reviewHistory!==undefined){
  if(!p.lastReview||!Array.isArray(p.reviewHistory)||p.reviewHistory.length>30)throw Error('Invalid retained source reviews.');
  for(const r of [...p.reviewHistory,p.lastReview]){
   if(!r||!['pending','settled','unchanged','revised','unavailable'].includes(r.state)||typeof r.reason!=='string'||r.reason.length>600||!Number.isFinite(Date.parse(r.checkedAt))||Date.parse(r.checkedAt)>Date.now()+300000||Date.parse(r.checkedAt)<Date.parse(p.registeredAt)||r.requiredSessions!==p.horizon||!Number.isSafeInteger(r.observedSessions)||r.observedSessions<0||r.observedSessions>p.horizon)throw Error('Invalid retained outcome review.');
   if(r.sourceEvidence)validateOutcomeEvidence(r.sourceEvidence,p,r.checkedAt);
  }
 }
 return p;
}
