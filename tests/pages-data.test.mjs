import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPagesHistory,projectPagesIdxSnapshot} from '../scripts/pages-data.mjs';
import {configFor,normalizeHistory,hash} from '../scripts/quant-data.mjs';
import {prepareHistory} from '../quant-history.js';
import {selectModelCutoff,usableClose} from '../scripts/select-pages-cutoff.mjs';
test('published cutoff requires a valid raw close, without comparing adjusted prices to daily bounds',()=>{
 const rows=Array.from({length:351},(_,i)=>({date:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),rawClose:100,adjustedClose:50,low:98,high:101,complete:true}));
 const last=rows.at(-1);
 assert.ok(usableClose(last));
 for(const rawClose of [null,97,102]){
  const input={rows:[...rows.slice(0,-1),{...last,rawClose}],metadata:{provider:'yahoo'}};
  assert.equal(usableClose(input.rows.at(-1)),false);
  assert.deepEqual(selectModelCutoff(input,{...config,cutoff:last.date}),{modelCutoff:rows.at(-2).date,modelObservations:350});
  assert.equal(input.rows.at(-1).rawClose,rawClose);
 }
});
const config=configFor({ticker:'BBCA',market:'IDX',cutoff:'2026-10-13',horizon:5});
const raw=()=>({chart:{result:[{meta:{symbol:'BBCA.JK',currency:'IDR',exchangeName:'JKT',instrumentType:'EQUITY',exchangeTimezoneName:'Asia/Jakarta',regularMarketPrice:5950,regularMarketTime:Date.parse('2026-10-13T09:00:00Z')/1000,currentTradingPeriod:{regular:{end:Date.parse('2026-10-13T09:00:00Z')/1000}}},timestamp:['2026-10-09','2026-10-12','2026-10-13'].map(d=>Date.parse(d+'T02:00:00Z')/1000),indicators:{quote:[{close:[6050,null,5950],volume:[100,null,120]}],adjclose:[{adjclose:[6050,null,5950]}]}}]}});
test('published IDX snapshots retain real timestamp, IDR and unverified status',()=>{const q=projectPagesIdxSnapshot(raw(),'BBCA','2026-10-13T09:05:00Z');assert.equal(q.symbol,'BBCA');assert.equal(q.market,'IDX');assert.equal(q.currency,'IDR');assert.equal(q.price,5950);assert.equal(q.realtimeVerified,false);assert.equal(q.timestamp,'2026-10-13T09:00:00.000Z');assert.equal(q.priceKind,'regular-session-snapshot');});
test('published IDX current bar is excluded until source end plus 15 minutes',()=>{assert.equal(projectPagesHistory(raw(),config,'2026-10-13T09:05:00Z').rows.at(-1).complete,false);assert.equal(projectPagesHistory(raw(),config,'2026-10-13T09:15:00Z').rows.at(-1).complete,true);});
test('latest missing completed close rejects; explicitly earlier cutoff preserves provider adjustment definition',()=>{const input=projectPagesHistory(raw(),config,'2026-10-13T09:05:00Z');assert.throws(()=>normalizeHistory(input.rows,config,input.metadata),/Latest completed session 2026-10-12/);const earlier={...config,cutoff:'2026-10-09'},d=normalizeHistory(input.rows,earlier,input.metadata);assert.equal(d.observations.length,1);assert.equal(d.metadata.lastCompletedSession,'2026-10-09');assert.match(d.metadata.priceDefinition,/Provider adjusted-close proxy for splits and dividends/);assert.doesNotMatch(d.metadata.priceDefinition,/Flowless/);const portable=prepareHistory(input.rows,earlier,input.metadata);assert.deepEqual(d,{...portable,dataHash:hash(portable.observations)});});
test('wrong Yahoo ticker, market, currency and non-equity histories reject before publication',()=>{for(const change of [{symbol:'BBRI.JK'},{currency:'USD'},{exchangeName:'NMS'},{instrumentType:'INDEX'}]){const b=raw();Object.assign(b.chart.result[0].meta,change);assert.throws(()=>projectPagesHistory(b,config),/Unexpected/);}for(const price of [0,-1,NaN,Infinity]){const b=raw();b.chart.result[0].meta.regularMarketPrice=price;assert.throws(()=>projectPagesIdxSnapshot(b,'BBCA','2026-10-13T09:05:00Z'),/Invalid/);}});
test('an explicit model cutoff remains before a recent missing-session break rather than joining the gap',()=>{const rows=Array.from({length:380},(_,i)=>({date:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),rawClose:100+i,adjustedClose:100+i,complete:true}));rows.at(-2).rawClose=null;rows.at(-2).adjustedClose=null;const input={rows,metadata:{provider:'yahoo'}},c={...config,cutoff:rows.at(-1).date};const selected=selectModelCutoff(input,c);assert.equal(selected.modelCutoff,rows.at(-3).date);assert.equal(selected.modelObservations,378);assert.equal(normalizeHistory(rows,c,input.metadata).observations.length,1);});
