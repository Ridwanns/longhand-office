import test from 'node:test';
import assert from 'node:assert/strict';
import {drawdownHistory} from '../simulator-math.js';
const series=(...v)=>v.map((value,i)=>({value,date:'2026-01-'+String(i+1).padStart(2,'0')}));
test('A repeated high restarts the clock. A low tie keeps its first date.',()=>{
 const {events,depths}=drawdownHistory(series(100,100,80,80,90,100,120,60));
 assert.equal(depths.length,8);
 assert.equal(events.length,2);
 assert.deepEqual(events[0],{peak:1,trough:2,recovery:5,depth:80/100-1,duration:4,rebound:0.25});
 assert.deepEqual(events[1],{peak:6,trough:7,recovery:null,depth:-0.5,duration:1,rebound:1});
});
test('Future highs do not change earlier depths or imply recovery at the cutoff',()=>{
 const short=series(20,10,15),long=series(20,10,15,21);
 assert.deepEqual(drawdownHistory(short).depths,drawdownHistory(long).depths.slice(0,3));
 assert.equal(drawdownHistory(short).events[0].recovery,null);
 assert.equal(drawdownHistory(long).events[0].recovery,3);
 assert.deepEqual(drawdownHistory(series(5,5,6)).events,[]);
});
test('No interpolation or replacement of invalid sessions',()=>{
 for(const path of [[],series(12),series(2,0),series(1,NaN),series(2,null),series(2,3).reverse(),[...series(2),...series(1)]])
  assert.throws(()=>drawdownHistory(path),/Unavailable/);
});
