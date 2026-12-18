import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './quant-fixture.mjs';
import {analyze,variance,mean} from '../quant-math.js';
import {hash,configFor} from '../scripts/quant-data.mjs';
import {validateAnalysis} from '../scripts/analysis-backup.mjs';
import {LocalStore} from '../scripts/local-store.mjs';
import {JobQueue} from '../scripts/quant-jobs.mjs';
const completed=()=>{const config=configFor({ticker:'AAPL',market:'US',cutoff:'2026-10-12',horizon:5}),dataset=fixture('AAPL'),results=analyze(dataset,config);return {id:randomUUID(),config,dataset,results,status:'completed',version:1,created:new Date().toISOString(),fingerprint:hash(config),resultHash:hash(results),configHash:hash(config)};};
test('empty or malformed simulation data rejects even when hashes are recomputed',()=>{for(const mutate of [r=>r.results.simulation.terminal.bins=[],r=>r.results.simulation.bands[0].p05=null,r=>r.results.simulation.selectedPaths[0].pop(),r=>r.results.simulation.terminal.bins[0].count++,r=>r.results.simulation.bands[1].p05=r.results.simulation.bands[1].p95+1]){const r=completed();mutate(r);r.resultHash=hash(r.results);assert.throws(()=>validateAnalysis(r),/incomplete/);}});
test('duplicate model/horizon, impossible score and altered return basis reject',()=>{for(const mutate of [r=>r.results.forecasts[1].horizon=5,r=>r.results.forecasts[0].models[1].name='AR1',r=>r.results.forecasts[0].models[0].scores[0].targetEnd++,r=>r.dataset.metadata.currency='IDR',r=>r.dataset.observations[0].price*=2]){const r=completed();mutate(r);r.resultHash=hash(r.results);r.dataset.dataHash=hash(r.dataset.observations);assert.throws(()=>validateAnalysis(r),/incomplete/);}});
test('a malformed linked analysis cannot produce a supposedly restorable records export',()=>{const r=completed(),store=new LocalStore(':memory:');r.results.simulation.terminal.bins=[];r.resultHash=hash(r.results);store.putJob(r);const data={version:1,portfolios:[],decisions:[],theses:[{id:'TEST-thesis',title:'TEST ONLY',symbol:'AAPL',status:'Draft',assumptions:'',evidence:'',risks:'',reviewDate:'2026-10-12',reports:[],analysisRefs:[{runId:r.id,cutoff:r.config.cutoff,modelVersion:r.results.modelVersion,ticker:'AAPL',market:'US',resultHash:r.resultHash}]}]};assert.throws(()=>store.export(data),/incomplete/);store.close();});
test('archive summaries retain relevant state without datasets/results or event payloads',()=>{const r=completed(),store=new LocalStore(':memory:');store.putJob({...r,stage:'Completed and saved',events:[{stage:'TEST'}]});const [summary]=store.listJobSummaries();assert.equal(summary.id,r.id);assert.equal(summary.config.ticker,'AAPL');assert.equal(summary.observations,600);assert.equal(summary.version,1);assert.equal(summary.dataset,undefined);assert.equal(summary.results,undefined);assert.equal(summary.events,undefined);store.close();});
test('an existing request ID stays idempotent across implementation hash changes',()=>{const r=completed(),store=new LocalStore(':memory:');r.fingerprint='0'.repeat(64);store.putJob(r);const queue=new JobQueue(store,{concurrency:0});const recovered=queue.submit({id:r.id,...r.config});assert.equal(recovered.resultHash,r.resultHash);assert.equal(store.listJobs().length,1);queue.close();store.close();});
test('forged fingerprint never makes another ticker a cache hit',()=>{const store=new LocalStore(':memory:'),queue=new JobQueue(store,{concurrency:0,fixture:c=>fixture(c.ticker)});const request={ticker:'MSFT',market:'US',cutoff:'2026-10-12',horizon:5},probe=queue.submit({id:randomUUID(),...request});queue.cancel(probe.id);const wrong=completed();wrong.fingerprint=probe.fingerprint;wrong.codeHash=probe.codeHash;store.putJob(wrong);const actual=queue.submit({id:randomUUID(),...request});assert.equal(actual.cachedFrom,null);assert.equal(actual.status,'queued');queue.close();store.close();});
test('variance optimization retains exact arithmetic; extreme histories fail with a numerical explanation',()=>{const r=Array.from({length:600},(_,i)=>Math.sin(i)*.03);const reference=r.reduce((sum,x)=>sum+(x-mean(r))**2,0)/(r.length-1);assert.equal(variance(r),reference);const d=fixture();d.observations.forEach((x,i)=>{x.price=i%2?1e300:1e-300;});assert.throws(()=>analyze(d,{horizon:5,seed:42}),/non-finite|numerical/);});

test('The preceding core engine remains readable with its original hashes',()=>{
 const run=completed();
 run.config.modelVersion='longhand-core-1.0.0';
 run.configHash=run.fingerprint=hash(run.config);
 run.results=analyze(run.dataset,run.config);
 run.resultHash=hash(run.results);
 assert.doesNotThrow(()=>validateAnalysis(run));
});
