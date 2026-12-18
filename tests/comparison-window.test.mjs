import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonWindow} from '../overview-data.js';

const now=Date.UTC(2026,11,14);
const series=(key,days)=>({key,label:key,observations:days.map(d=>({date:new Date(now-d*86400000).toISOString().slice(0,10),close:100+d}))});
const compare=(a,b)=>comparisonWindow([series('A',a),series('B',b)],30,now);

test('exactly seven days is historical and future prices cannot enter history',()=>{
 const result=compare([38,37,7,-1],[37,7,-1]);
 assert.equal(result.historical,true);
 assert.deepEqual(result.dates,['2026-11-07','2026-12-07']);
 assert.ok(Math.abs(result.series[0].priceReturn-(-30/137))<1e-12);
});
test('one recent market cannot promote old shared closes to current',()=>{
 assert.equal(compare([9,8,1],[9,8]).historical,true);
 assert.equal(compare([9,8,1],[9,8,2]).historical,true);
 assert.equal(compare([9,8,1],[9,8,1]).historical,false);
});
test('no comparison for missing series or insufficient overlap',()=>{
 for(const [a,b] of [[[1,2],[]],[[5,3],[4,3]],[[60,7],[60,7]],[[],[]]])
  assert.equal(compare(a,b).available,false);
});
