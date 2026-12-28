import assert from 'node:assert/strict';
import test from 'node:test';
import {loadMarketSource} from '../market-data-service.js';

test('Only the full quote catalogue can exceed the per-source budget',async t=>{
 const stub=t.mock.method(globalThis,'fetch',async url=>{
  if(url.pathname.endsWith('/market.json'))return new Response(' '.repeat(13_300_000)+'{"quotes":{}}');
  return new Response('{}');
 });
 const load=()=>loadMarketSource('yahoo','US','NVDA',{force:true});
 // The large catalogue was accepted, but format checks still reject a bogus manifest.
 await assert.rejects(load(),/Invalid existing publication directory/);
 stub.mock.mockImplementation(async url=>url.pathname.endsWith('/market.json')
  ?new Response('{}',{headers:{'Content-Length':'32000001'}})
  :new Response('{}'));
 await assert.rejects(load(),/exceeds 32 MB/);
 let cancelled=false;
 const chunks=Array.from({length:14},()=>new Uint8Array(1_000_001));
 stub.mock.mockImplementation(async ()=>new Response(new ReadableStream({
  pull(controller){if(chunks.length)controller.enqueue(chunks.pop());else controller.close()},
  cancel(){cancelled=true}
 })));
 await assert.rejects(loadMarketSource('sec','US','NVDA',{force:true}),/exceeds 12 MB/);
 assert.equal(cancelled,true);
});
