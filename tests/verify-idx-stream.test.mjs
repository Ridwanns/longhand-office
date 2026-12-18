import test from 'node:test';
import assert from 'node:assert/strict';
import {openingTrade} from '../scripts/verify-idx-stream.mjs';

// Synthetic wire fixtures for boundary tests only. Never submitted to the live probe.
function packet(time,session=1){
 let n=time*2;
 const bytes=[];
 do{bytes.push(n%128+(n>=128?128:0));n=Math.floor(n/128)}while(n);
 const value=Buffer.alloc(4);value.writeFloatLE(1);
 const payload=Buffer.concat([Buffer.from([10,7]),Buffer.from('BBCA.JK'),Buffer.from([21]),value,
  Buffer.from([24,...bytes,34,3]),Buffer.from('IDR'),Buffer.from([42,3]),Buffer.from('JKT'),Buffer.from([48,8,56,session])]);
 return JSON.stringify({type:'pricing',message:payload.toString('base64')});
}
test('IDX probe distinguishes trade time from receipt and requires a newer regular-session observation',()=>{
 const open=Date.parse('2026-12-16T09:00:00+07:00'),now=open+600000;
 const first=openingTrade(packet(open),0,now);
 assert.equal(first.observedAt,new Date(open).toISOString());
 assert.equal(first.receivedAt,new Date(now).toISOString());
 assert.equal(openingTrade(packet(open),open,now),null);
 assert.ok(openingTrade(packet(open+1000),open,now));
 assert.equal(openingTrade(packet(open-1000),0,now),null);
 assert.equal(openingTrade(packet(open,2),0,now),null);
 assert.equal(openingTrade(packet(now+1000),0,now),null);
 assert.equal(openingTrade(packet(open),0,open+1800001),null);
});
test('IDX probe rejects weekends, Friday recess and afternoon data',()=>{
 for(const stamp of ['2026-12-19T09:15','2026-12-18T11:30','2026-12-16T12:00']){
  const time=Date.parse(stamp+':00+07:00');
  assert.equal(openingTrade(packet(time),0,time),null);
 }
});
