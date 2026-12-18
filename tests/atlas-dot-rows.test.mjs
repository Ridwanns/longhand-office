import test from 'node:test';
import assert from 'node:assert/strict';
import {atlasDotRows} from '../sheet-macro-map.js';
import {MAP_COUNTRIES} from '../macro-map-data.js';

const square='M0,0L12,0L12,12L0,12Z';
test('atlas dots stay on the shared three-unit grid regardless of winding',()=>{
 const full='M1.5,1.5h9.01M1.5,4.5h9.01M1.5,7.5h9.01M1.5,10.5h9.01';
 assert.equal(atlasDotRows(square),full);
 assert.equal(atlasDotRows('M0,0L0,12L12,12L12,0Z'),full);
 assert.equal(atlasDotRows('M0,0L1,0L1,1L0,1Z'),'');
});
test('a lake interrupts dot runs and a sloping coastline excludes edge dots',()=>{
 assert.equal(atlasDotRows(square+'M3,3L3,9L9,9L9,3Z'),
  'M1.5,1.5h9.01M1.5,4.5h0.01M10.5,4.5h0.01M1.5,7.5h0.01M10.5,7.5h0.01M1.5,10.5h9.01');
 assert.equal(atlasDotRows('M0,0L9,0L0,9Z'),'M1.5,1.5h3.01M1.5,4.5h0.01');
});
test('all published atlas rings use the supported geometry, and runs fit the viewBox',()=>{
 for(const {id,d} of MAP_COUNTRIES){
  assert.match(d,/^(M[0-9.,L ]+Z *)+$/,id);
  const rows=atlasDotRows(d);
  assert.doesNotMatch(rows,/NaN|Infinity/,id);
  for(const [,x,y,length] of rows.matchAll(/M([\d.]+),([\d.]+)h([\d.]+)/g)){
   assert.ok(+x>=1.1&&+x+Number(length)<999&&+y>=1.1&&+y<499,id);
  }
 }
});
