import test from 'node:test';
import assert from 'node:assert/strict';
import {dampedAR,dampedReplay,ADVANCED_VERSION,normalizedAdvancedSource,advancedFeatures,fitAdvancedForecast,fitStumps,fitGarch,garchFilter,fitRegime,bootstrapScenarios,scenarioDisplayPaths,analyzeAdvanced} from '../advanced-math.js';
import {advancedHash,validateAdvancedStudy} from '../advanced-storage.js';
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
export function advancedFixture(count=700,flat=false,ohlc=false){const rows=[];let d=new Date('2019-01-02T00:00:00Z'),p=100;while(rows.length<count){if(![0,6].includes(d.getUTCDay())){const i=rows.length;if(!flat)p*=Math.exp(.0002+.009*Math.sin(i*.37)+.004*Math.cos(i*.13));const row={date:d.toISOString().slice(0,10),price:p};if(ohlc)row.ohlc={open:p*.995,high:p*(1.01+.002*Math.sin(i*.17)),low:p*.985,close:p};rows.push(row);}d.setUTCDate(d.getUTCDate()+1);}return {ticker:'TEST',market:'US',currency:'USD',basis:'adjusted',cutoff:rows.at(-1).date,provider:'SYNTHETIC TEST ONLY — NOT MARKET DATA',retrievedAt:'2026-10-01T00:00:00Z',rows};}
const fixture=advancedFixture(),studyResult=analyzeAdvanced(fixture,{horizon:20,seed:7});
test('advanced source rejects missing, nonpositive, duplicate, future, gaps and wrong currency without filling',()=>{for(const change of [s=>s.rows[3].price=0,s=>s.rows[3].price=null,s=>s.rows[3].date=s.rows[2].date,s=>s.cutoff='2099-01-01',s=>s.currency='IDR',s=>s.rows.splice(10,12)]){const s=structuredClone(fixture);change(s);assert.throws(()=>normalizedAdvancedSource(s));}});
test('ten causal features reconcile to independent arithmetic',()=>{const p=fixture.rows.map(r=>r.price),f=advancedFeatures(p)[250],r=p.slice(1).map((v,i)=>Math.log(v/p[i])),sample=r.slice(230,250),mu=sample.reduce((a,b)=>a+b)/20;near(f[0],Math.log(p[250]/p[249]));near(f[3],Math.log(p[250]/p[190]));near(f[4],Math.sqrt(sample.reduce((a,v)=>a+(v-mu)**2,0)/19));near(f[6],p[250]/(p.slice(201,251).reduce((a,b)=>a+b)/50)-1);near(f[9],p[250]/Math.max(...p.slice(51,251))-1);});
test('return fitting is invariant to future outcomes and retains matured labels',()=>{const p=fixture.rows.map(r=>r.price),x=advancedFeatures(p),a=fitAdvancedForecast(p,x,520,20,252);const q=p.map((v,i)=>i>520?v*Math.exp((i-520)*.1):v),b=fitAdvancedForecast(q,advancedFeatures(q),520,20,252);assert.deepEqual(a,b);assert.ok(a.audit.lastTrainingTarget<=520);assert.equal(a.audit.labels,301);});
test('seven forecasts share identical nonoverlapping evaluation targets with causal prior-error intervals',()=>{for(const f of studyResult.forecasts){assert.equal(f.models.length,7);for(let i=0;i<f.rows.length;i++){const row=f.rows[i];assert.ok(row.audit.lastTrainingTarget<=row.origin);assert.equal(row.target,row.origin+f.horizon);if(i)assert.equal(row.origin,f.rows[i-1].target);near(row.actual,Math.log(fixture.rows[row.target].price/fixture.rows[row.origin].price));assert.equal(row.intervals.Ridge===null,i<30);if(i>=30)assert.equal(row.intervals.Ridge.calibrationErrors,i);const m=f.models.find(x=>x.name==='Ridge'),errors=f.rows.map(x=>x.predictions.Ridge-x.actual);near(m.rmse,Math.sqrt(errors.reduce((a,b)=>a+b*b,0)/errors.length));}}});
test('stumps preserve constant targets, OLS rank failure remains unavailable',()=>{const X=Array.from({length:300},(_,i)=>[i%20,i%7]),y=Array(300).fill(.02);near(fitStumps(X,y).predict([8,4]),.02);const s=advancedFixture(550,true),p=s.rows.map(r=>r.price),f=fitAdvancedForecast(p,advancedFeatures(p),549,20,252);assert.equal(f.predictions.OLS,null);for(const [k,v]of Object.entries(f.predictions))if(k!=='OLS')near(v,0);});
test('independent GARCH recurrence and stationarity constraints',()=>{const h=garchFilter([.01,-.02,.03],{omega:.00001,alpha:.1,beta:.8,backcast:.0002});near(h[0],.0002);near(h[1],.00018);near(h[2],.000194);assert.throws(()=>garchFilter([0],{omega:1,alpha:.2,beta:.9,backcast:1}));const p=fitGarch([.01,-.02,.03,.008,-.012,.02]);assert.ok(p.omega>0&&p.alpha>=0&&p.beta>=0&&p.alpha+p.beta<=.999);assert.ok(Number.isFinite(p.objective));});
test('volatility and regime evaluation precedes observed outcomes; no future smoothing',()=>{const changed=structuredClone(fixture);for(let i=690;i<700;i++)changed.rows[i].price*=Math.exp(.04*(i-689));const b=analyzeAdvanced(changed,{horizon:20,seed:7});assert.deepEqual(studyResult.volatility.rows[0],b.volatility.rows[0]);assert.deepEqual(studyResult.regimes.rows[0],b.regimes.rows[0]);for(const row of studyResult.volatility.rows)assert.ok(row.informationThrough<row.date);for(const row of studyResult.regimes.rows){assert.ok(row.fitThrough<row.date);assert.ok(row.stressProbability>=0&&row.stressProbability<=1);}const fit=fitRegime(Array.from({length:350},(_,i)=>.01*Math.sin(i)));fit.transition.forEach(row=>near(row.reduce((a,b)=>a+b),1));near(fit.probabilities.reduce((a,b)=>a+b),1);});
test('5000 path processes are deterministic, retain starting value and count every terminal path',()=>{const p=fixture.rows.map(r=>r.price),a=bootstrapScenarios(p,20,17);assert.deepEqual(a,bootstrapScenarios(p,20,17));assert.notDeepEqual(a.models.blockBootstrap.bands,bootstrapScenarios(p,20,18).models.blockBootstrap.bands);for(const m of Object.values(a.models)){assert.equal(m.histogram.reduce((a,b)=>a+b.count,0),5000);assert.equal(m.selectedPaths.length,12);m.selectedPaths.forEach(x=>assert.equal(x[0],p.at(-1)));m.bands.forEach(x=>assert.ok(x.p05<=x.p50&&x.p50<=x.p95));}const flat=bootstrapScenarios(Array(500).fill(100),5,7);for(const m of Object.values(flat.models)){assert.equal(m.negativeFraction,0);assert.ok(m.bands.every(x=>x.p05===100&&x.p95===100));}});
test('one-day VaR / ES reconcile to independent sorted simple losses',()=>{const p=fixture.rows.map(r=>r.price),losses=p.slice(1).map((v,i)=>1-v/p[i]).slice(-756).sort((a,b)=>a-b);for(const x of studyResult.risk){const index=(losses.length-1)*x.confidence,j=Math.floor(index),v=losses[j]+(losses[Math.min(j+1,losses.length-1)]-losses[j])*(index-j),tail=losses.filter(l=>l>=v);near(x.var,v);near(x.es,tail.reduce((a,b)=>a+b)/tail.length);assert.equal(x.tailCount,tail.length);x.exceptions.forEach(row=>assert.ok(row.informationThrough<row.date));}});
test('purged split conformal uses nineteen of twenty absolute errors and separated proper targets',()=>{const s=advancedFixture(1400),r=analyzeAdvanced(s,{horizon:5,seed:9}),f=r.forecasts.find(f=>f.horizon===20),c=f.conformal;assert.ok(c);assert.equal(c.calibrationCount,20);assert.equal(c.rank,19);assert.ok(c.lastProperTarget<c.firstCalibration);assert.ok(c.calibrationOrigins.at(-1)+20<=1399);const p=s.rows.map(r=>r.price),features=advancedFeatures(p),indices=[];for(let i=200;i+20<c.firstCalibration;i++)indices.push(i);const kept=indices.slice(-756),model=fitStumps(kept.map(i=>features[i]),kept.map(i=>Math.log(p[i+20]/p[i]))),errors=c.calibrationOrigins.map(i=>Math.abs(Math.log(p[i+20]/p[i])-model.predict(features[i]))).sort((a,b)=>a-b);near((c.upper-c.lower)/2,errors[18]);});
test('HAR uses real OHLC or explicitly withholds; invalid OHLC rejects',()=>{assert.equal(studyResult.har.available,false);const s=advancedFixture(600,false,true),r=analyzeAdvanced(s,{horizon:5,seed:3});assert.equal(r.har.available,true);assert.ok(r.har.current>=0&&Number.isFinite(r.har.rmse));r.har.records.forEach(row=>assert.ok(row.informationThrough<row.date));s.rows[30].ohlc.low=s.rows[30].ohlc.high*2;assert.throws(()=>normalizedAdvancedSource(s));});
test('benchmark needs actual matching currency and prices; missing factors remain unavailable',()=>{const s=structuredClone(fixture);s.benchmark={ticker:'SPY',currency:'USD',basis:'adjusted',retrievedAt:s.retrievedAt,rows:s.rows.map(({date,price})=>({date,price}))};const r=analyzeAdvanced(s,{horizon:5,seed:3});assert.equal(r.benchmark.available,true);near(r.benchmark.current.beta,1,1e-8);assert.equal(r.factors.available,false);s.benchmark.currency='IDR';assert.throws(()=>normalizedAdvancedSource(s));});
test('separate versioned backup verifies hashes and independently recomputes altered outcomes',async()=>{const s={format:'longhand-advanced-study',version:1,mathVersion:ADVANCED_VERSION,id:'11bf91ee-3db8-4e33-83a9-558f280aed22',sourceRunId:'22bf91ee-3db8-4e33-83a9-558f280aed22',createdAt:'2026-10-01T00:00:00Z',source:fixture,settings:{horizon:20,seed:7},result:studyResult,sourceHash:await advancedHash(fixture),resultHash:await advancedHash(studyResult)};assert.deepEqual(await validateAdvancedStudy(s,analyzeAdvanced),s);const bad=structuredClone(s);bad.result.risk[0].var=0;await assert.rejects(()=>validateAdvancedStudy(bad));bad.resultHash=await advancedHash(bad.result);await assert.rejects(()=>validateAdvancedStudy(bad,analyzeAdvanced));});
test('350 price runs retain eligible risk models but withhold insufficient return labels',()=>{const r=analyzeAdvanced(advancedFixture(350),{horizon:5,seed:1});assert.ok(r.forecasts.every(f=>!f.available));assert.equal(r.simulation.paths,5000);assert.ok(Number.isFinite(r.volatility.current.garch));});

test('Dense display replay matches every retained seeded path for both processes without changing the study',()=>{const prices=fixture.rows.map(r=>r.price),before=JSON.stringify(studyResult);for(const kind of ['blockBootstrap','zeroLogDrift']){const replay=scenarioDisplayPaths(prices,20,7,kind);assert.equal(replay.length,120);assert.deepEqual(replay.slice(0,12),studyResult.simulation.models[kind].selectedPaths);assert.deepEqual(scenarioDisplayPaths(prices,20,7,kind),replay);}assert.equal(JSON.stringify(studyResult),before);assert.throws(()=>scenarioDisplayPaths(prices,20,7,'invented'));});

test('GARCH rejects missing shocks and nonfinite conditional variance',()=>{
 const p={omega:.00001,alpha:.1,beta:.8,backcast:.0002};
 for(const r of [[],[.1,null],[NaN],[1e300,.1]])assert.throws(()=>garchFilter(r,p));
 assert.throws(()=>garchFilter([.1,.2],{...p,omega:Infinity}));
});

test('Damped AR has fixed shrinkage, capped persistence and no future inputs',()=>{
 const p=[1,Math.exp(.1),Math.exp(.3),0];
 const result=dampedAR(p,2,5);
 near(result.phi,.25);
 near(result.prediction,.2*.25*(1-.25**5)/.75);
 assert.deepEqual(result,dampedAR(p.slice(0,3),2,5));
 near(dampedAR([1,Math.exp(.1),Math.exp(.08)],2,20).phi,-.1);
 assert.equal(dampedAR([100,100,100],2,20).prediction,0);
 assert.throws(()=>dampedAR([1,0,2],2,5));
 assert.throws(()=>dampedAR([1,1,1],2,1));
});

test('The candidate scores the saved dates without changing the original study',()=>{
 const before=JSON.stringify(studyResult);
 for(const f of studyResult.forecasts){
  const view=dampedReplay(fixture.rows,f),base=f.models.find(m=>m.name==='Zero');
  near(view.zeroRMSE,base.rmse);
  assert.equal(view.count,base.count);
  near(view.improvement,1-view.rmse/base.rmse);
  const altered=structuredClone(f);
  altered.rows[0].target++;
  assert.throws(()=>dampedReplay(fixture.rows,altered));
 }
 assert.equal(JSON.stringify(studyResult),before);
 assert.equal(dampedReplay([],{rows:[]}),null);
 const rows=Array.from({length:8},(_,i)=>({date:String(i),price:50}));
 const score=dampedReplay(rows,{horizon:5,rows:[{origin:2,target:7,date:'2',targetDate:'7',actual:0}]});
 assert.equal(score.improvement,null);
 assert.equal(score.rmse,0);
});

test('Damped AR ignores observations outside the trailing 756-return window',()=>{
 const p=Array.from({length:800},(_,i)=>100+Math.sin(i*.15));
 const a=dampedAR(p,799,5);
 p[42]=1;
 assert.deepEqual(dampedAR(p,799,5),a);
 p[43]=1;
 assert.notDeepEqual(dampedAR(p,799,5),a);
});
