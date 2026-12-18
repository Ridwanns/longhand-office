import test from 'node:test';
import assert from 'node:assert/strict';
import {enroll,models,settle,nextOrder,summarize} from '../scripts/forward-engine.mjs';
import {beforeOpen,advanceMarket} from '../scripts/forward-test.mjs';

const series=Array.from({length:400},(_,i)=>({adjusted:100+i,date:'2026-12-17'}));
const seed=series.map(r=>r.adjusted);
const start='2026-12-18T09:00:00Z';
const snap=()=>({date:'2026-12-17',stocks:{A:{...enroll(series),stamp:start}},calendar:[],stamp:start,skipped:0});
const bars=dates=>dates.map((date,i)=>({date,adjusted:499+i,volume:50}));
test('Forward targets, units, fees and blocked orders',()=>{
 const s=enroll(series);
 assert.equal(models.length,7);assert.equal(s.targets.core,1);
 settle(s,{date:'2026-12-18',volume:0},1,true,1);
 assert.equal(s.accounts.core.blocked,1);assert.equal(s.accounts.hold.value,1);
 settle(s,{date:'2026-12-21',volume:100},2,true,2);
 assert.ok(Math.abs(s.accounts.core.value-1/1.001)<1e-12);
 s.targets.core=0;
 settle(s,{date:'2026-12-22',volume:null},.9,true,3);
 assert.equal(s.accounts.core.weight,1);
 settle(s,{date:'2026-12-23',volume:1},1,true,4);
 assert.ok(Math.abs(s.accounts.core.value-.9*.999/1.001)<1e-12);
 assert.equal(s.accounts.hold.weight,1);
 assert.equal(nextOrder(.5,.55),'Hold');assert.equal(nextOrder(.5,.4),'Trim');
 assert.equal(nextOrder(.5,1),'Add');assert.equal(nextOrder(.5,0),'Exit');
 assert.throws(()=>settle(s,{date:s.date},1,true,5));
});
test('A pre-open stamp is mandatory. Restatements and duplicate runs cannot revise a session',()=>{
 assert.equal(beforeOpen('US','2026-12-18',start),true);
 assert.equal(beforeOpen('IDX','2026-12-18',start),false);
 const state=snap(),data={A:bars(['2026-12-17','2026-12-18'])};
 advanceMarket('IDX',state,data,{A:seed},'2026-12-18T10:00:00Z');
 assert.equal(state.stocks.A.accounts.core.fills,0);
 const old=structuredClone(state);
 data.A[1].adjusted=1000;
 assert.equal(advanceMarket('IDX',state,data,{A:seed},'2026-12-19T10:00:00Z'),false);
 assert.deepEqual(state,old);
});
test('Missed publication days mark existing shares without retroactive trades',()=>{
 const state=snap(),data={A:bars(['2026-12-17','2026-12-18','2026-12-21'])};
 advanceMarket('US',state,data,{A:seed},'2026-12-21T23:00:00Z');
 assert.equal(state.skipped,1);assert.equal(state.stocks.A.accounts.hold.fills,1);
 assert.equal(state.stocks.A.accounts.hold.last,'No order');
 assert.ok(Math.abs(state.stocks.A.accounts.core.value-501/500/1.001)<1e-12);
});
test('Missing listings remain enrolled and rejoin only on full chains',()=>{
 const state=snap();state.stocks.B=structuredClone(state.stocks.A);state.stocks.C=structuredClone(state.stocks.A);
 const a=bars(['2026-12-17','2026-12-18']),seeds={A:seed,B:seed,C:seed};
 advanceMarket('US',state,{A:a,B:a,C:a.slice(1)},seeds,'2026-12-18T22:00:00Z');
 assert.equal(state.stocks.C.date,'2026-12-17');
 advanceMarket('US',state,{C:a},seeds,'2026-12-19T22:00:00Z');
 assert.equal(state.stocks.C.date,state.date);assert.equal(state.stocks.C.late,true);
});
test('Non-overlapping paired windows include ties in the denominator',()=>{
 const s=enroll(series);s.targets.core=0;
 for(let d=1;d<=21;d++){
  settle(s,{date:'2027-01-'+String(d).padStart(2,'0'),volume:10},.99,true,d);
  assert.equal(s.accounts.core.blocks,d===21?1:0);
 }
 const results=summarize({A:s},s.date);
 assert.equal(results.core.wins,1);assert.equal(results.hold.wins,0);
 assert.equal(results.core.beat,1);assert.equal(results.core.net,0);
});
