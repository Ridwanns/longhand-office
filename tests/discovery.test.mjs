import test from 'node:test';
import assert from 'node:assert/strict';
import snapshot from '../office-positioning.js';
import signals from '../office-signals.js';
import {compare,positioning,relatedReports} from '../discovery-math.js';

test('Market comparison joins common positive closes and clamps month end',()=>{
 const a=[['2024-02-28',20],['2024-02-29',5],['2024-03-05',0],['2024-03-31',6]];
 const b=[['2024-03-31',5],['2024-03-05',10],['2024-03-30',8],['2024-02-29',10],['2024-02-28',30]];
 assert.deepEqual(compare([a,b],1),[['2024-02-29',100,100],['2024-03-31',120,50]]);
 assert.deepEqual(compare([a,[]],1),[]);
});
test('CFTC series use managed money, not open interest as net',()=>{
 const last=positioning([['a',120,24,12],['b',200,10,20]]).at(-1);
 assert.equal(last.share,-5);
 assert.equal(last.change,-22);
 const items=Object.values(snapshot.series);
 assert.equal(items.length,19);
 assert.equal(new Set(items.map(i=>i.code)).size,items.length);
 for(const {rows} of items){
  assert.ok(rows.length>=52);
  assert.ok(rows.every(([d,oi,l,s],i)=>oi>0&&l>=0&&s>=0&&Math.max(l,s)<=oi&&(!i||rows[i-1][0]<d)));
 }
});
test('Context has dated, consecutive Wikimedia and EIA observations',()=>{
 assert.equal(Object.keys(signals.series).length,6);
 for(const {rows} of Object.values(signals.series)){
  assert.equal(rows.length,90);
  assert.ok(rows.every(([d,n],i)=>Number.isSafeInteger(n)&&n>=0&&(!i||Date.parse(d)-Date.parse(rows[i-1][0])===86400000)));
 }
});
test('Related reports use whole terms or tickers, never ticker substrings',()=>{
 const rows=[{title:'Golden opportunity'},{title:'Gold.'},{ticker:'ADRO'}];
 assert.deepEqual(relatedReports(rows,'GC=F','Gold · futures'),[rows[1]]);
 assert.deepEqual(relatedReports(rows,'ADRO.JK','Adaro'),[rows[2]]);
 const items=[{ticker:'IHSG',blurb:'Includes ADRO trading activity'},{ticker:'ADRO'},{ticker:'ADRO',title:'Prior coverage'}];
 assert.deepEqual(relatedReports(items,'ADRO.JK','Adaro'),[items[1],items[2],items[0]]);
});

import transport from '../office-transport.js';
test('Indonesia transport has dated, non-negative annual observations',()=>{
 assert.ok(transport.series.Ports);
 for(const {rows} of Object.values(transport.series)){
  assert.ok(rows.length>=10);
  assert.ok(rows.every(([year,value],i)=>/^\d{4}$/.test(year)&&value>=0&&(!i||rows[i-1][0]<year)));
 }
});
