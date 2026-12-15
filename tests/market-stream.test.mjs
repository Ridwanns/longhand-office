import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readTrade} from '../market-stream.js';

const trade={type:'pricing',message:'CgROVkRBFR8F90IY4OLTlc9oKgNOTVMwCDgARaU8tr1lAEjhvdgBBPUCAEjhvf0CpTy2vQ=='};
const stamp=1797332302000;
test('Yahoo v2 equity trade preserves the raw float, venue, session and exchange time',()=>{
 assert.deepEqual(readTrade(JSON.stringify(trade),'us','NVDA',stamp),{
  symbol:'NVDA',price:Math.fround(123.51),time:stamp,currency:'USD',exchange:'NMS',session:0});
});
test('Reject another instrument, invalid protobuf, other message types or future timestamps',()=>{
 for(const m of [null,'{}','{',JSON.stringify({...trade,type:'status'}),JSON.stringify({...trade,message:'AA=='}),JSON.stringify({...trade,message:trade.message.slice(0,-5)})])
  assert.equal(readTrade(m,'us','NVDA',stamp),null);
 assert.equal(readTrade(JSON.stringify(trade),'us','AAPL',stamp),null);
 assert.equal(readTrade(JSON.stringify(trade),'idx','NVDA',stamp),null);
 assert.equal(readTrade(JSON.stringify(trade),'us','NVDA',stamp-60000),null);
});
test('Test-only IDX packet requires .JK, JKT, equity type and consistent IDR',()=>{
 const packet=(venue='JKT',currency='IDR',price=100,type=8)=>{
  const raw=Buffer.from(trade.message,'base64');
  const value=Buffer.alloc(4);value.writeFloatLE(price);
  const bytes=Buffer.concat([Buffer.from([10,7]),Buffer.from('BBCA.JK'),Buffer.from([21]),value,raw.subarray(11,18),
   Buffer.from([34,3]),Buffer.from(currency),Buffer.from([42,3]),Buffer.from(venue),Buffer.from([48,type,56,1])]);
  return JSON.stringify({type:'pricing',message:bytes.toString('base64')});
 };
 assert.equal(readTrade(packet(),'idx','BBCA',stamp)?.currency,'IDR');
 for(const bad of [packet('NMS'),packet('JKT','USD'),packet('JKT','IDR',NaN),packet('JKT','IDR',0),packet('JKT','IDR',100,5)])
  assert.equal(readTrade(bad,'idx','BBCA',stamp),null);
});
