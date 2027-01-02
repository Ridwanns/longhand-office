import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {models} from '../market-models.js';
import {keys,chosen,checkRecords,net,outcome,evaluate,horizons,measureRecord} from '../signal-performance.js';

const {records,source}=JSON.parse(readFileSync(new URL('../sources/signal-replays.json',import.meta.url)));
const asOf=records[0].points[1].stamp;
const subset=m=>records.filter(r=>r.market===m);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
test('dated publications have distinct exchange clocks and immutable membership',()=>{
 assert.deepEqual(new Set(keys),new Set([...Object.keys(models),'consensus','radar','strength']));
 assert.equal(checkRecords(records,asOf).length,4);
 assert.deepEqual(records.map(r=>r.day),['2026-12-18','2026-12-18','2026-12-26','2026-12-27']);
 assert.deepEqual(records.map(r=>r.total),[7343,842,7213,840]);
 for(const r of records){
  assert.ok(source.sources.some(x=>x.decisionAt===r.stamp&&x.stamp*1000<=Date.parse(r.stamp)));
  assert.ok(r.date<=r.day&&r.day<r.entry);
  assert.equal(r.entry,r.day<='2026-12-18'?'2026-12-21':'2026-12-28');
  const before={...r,entry:null,points:{}};
  for(const i of [0,1,2])for(const key of keys){
   assert.deepEqual(chosen(r,i,key),chosen(before,i,key));
   assert.equal(outcome(before,i,key,1,0).value,undefined);
   if(['strength','outperform'].includes(key))assert.equal(outcome(r,i,key,1,0).status,'No inputs');
  }
 }
});
test('reject future observations, malformed records, duplicates and cross-market comparisons',()=>{
 const [a,b]=records;
 assert.throws(()=>checkRecords(records,a.stamp));
 assert.throws(()=>checkRecords([a,a],asOf));
 assert.throws(()=>checkRecords([{...a,entry:a.day}],asOf));
 assert.throws(()=>checkRecords([{...a,members:a.members.slice(1)}],asOf));
 assert.throws(()=>evaluate([a,b],1,1,0));
 assert.throws(()=>evaluate([a,a],1,1,0));
 assert.throws(()=>evaluate([a],1,2,0));
 assert.throws(()=>evaluate([a],1,1,-1));
 assert.throws(()=>measureRecord(b,[],new Map(),records[0].date));
});
test('all selected symbols stay in the denominator and both costs apply to invested capital',()=>{
 for(const market of ['US','IDX']){
  const list=subset(market);
  const baseline=evaluate(list,1,1,0);
  assert.equal(baseline.dates.size,2);
  assert.deepEqual(baseline.rows.filter(r=>r.value!==undefined).map(r=>r.key).sort(),
   market==='US'?['recovery']:['allround','confirmed','qualitybreak','recovery']);
  for(const i of [0,1,2])for(const h of horizons){
   const {rows,dates}=evaluate([...list].reverse(),i,h,10);
   let last='';
   for(const r of dates){
    assert.ok(r.entry>=last);last=r.points[h].exit;
   }
   if(h>=20)assert.equal(dates.size,0);
   for(const row of rows){
    const excess=[];
    for(const run of row.used){
     const {record,point}=run;
     const gross=chosen(record,i,row.key).map(j=>point.returns[j]);
     assert.equal(gross.length,run.n);
     assert.equal(gross.filter(Number.isFinite).length,run.measured);
     if(!gross.length||gross.includes(null)){
      assert.equal(run.value,undefined);
      assert.equal(row.excess,undefined);
      continue;
     }
     const sold=gross.reduce((s,x)=>s+(100+x)*0.999,0);
     const expected=100*(sold/(100.1*gross.length)-1);
     near(run.value,expected);
     excess.push(expected-point.index);
    }
    if(!dates.size||excess.length!==dates.size)assert.equal(row.value,undefined);
    else near(row.excess,excess.reduce((a,b)=>a+b,0)/dates.size);
   }
  }
 }
 assert.equal(net(null,10),null);
});
