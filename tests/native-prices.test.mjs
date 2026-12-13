import test from 'node:test';
import assert from 'node:assert/strict';
import {collectNativePrices,projectNativePrice,sparkResponses} from '../scripts/native-prices-data.mjs';
import {validateNativePriceFeed,selectNativePrice,nativePriceBucket} from '../native-prices.js';
const at='2026-10-20T17:00:00.000Z';
const raw=(symbol='AAPL',extra={})=>({chart:{error:null,result:[{meta:{symbol,currency:'USD',exchangeName:'NMS',instrumentType:'EQUITY',exchangeTimezoneName:'America/New_York',regularMarketPrice:110,regularMarketTime:Date.parse('2026-10-20T15:00:00Z')/1000,chartPreviousClose:70,...extra},timestamp:[Date.parse('2026-10-19T15:00:00Z')/1000,Date.parse('2026-10-20T15:00:00Z')/1000],indicators:{quote:[{close:[100,110]}]}}]}});
const feed=q=>({format:'longhand-native-prices',version:1,generatedAt:at,quotes:{'us:AAPL':{quote:q}}});
const response=body=>({ok:true,status:200,text:async()=>JSON.stringify(body)});
test('Batch responses map by verified symbol, never by response order',()=>{const bodies=['MSFT','AAPL'].map(symbol=>({symbol,response:raw(symbol).chart.result})),mapped=sparkResponses({spark:{result:bodies,error:null}},['AAPL','MSFT']);assert.equal(mapped.get('AAPL').chart.result[0].meta.symbol,'AAPL');assert.throws(()=>sparkResponses({spark:{result:[...bodies,bodies[0]]}},['AAPL','MSFT']));assert.throws(()=>sparkResponses({spark:{result:bodies}},['AAPL']));});
test('Daily change uses the actual prior day, never the beginning of a multi-day window',()=>{const q=projectNativePrice(raw(),'us','AAPL',at);assert.equal(q.change.referenceDate,'2026-10-19');assert.equal(q.change.value,10);assert.ok(Math.abs(q.change.percent-10)<1e-10);assert.equal(q.realtimeVerified,false);assert.equal(q.delayMinutes,null);});
test('Wrong exchange, currency, listing and future source times are rejected',()=>{for(const meta of [{symbol:'MSFT'},{currency:'IDR'},{exchangeName:'JKT'},{regularMarketTime:Date.parse(at)/1000+301}])assert.throws(()=>projectNativePrice(raw('AAPL',meta),'us','AAPL',at));assert.throws(()=>projectNativePrice(raw('BBCA.JK',{currency:'USD',exchangeName:'JKT'}),'idx','BBCA',at));});
test('Bond ETFs and gold futures retain their exact unit, identity and type',()=>{const bond=projectNativePrice(raw('TLT',{exchangeName:'NGM',instrumentType:'ETF'}),'bonds','TLT',at);assert.equal(bond.instrumentType,'ETF');assert.equal(bond.currency,'USD');const gold=projectNativePrice(raw('GC=F',{exchangeName:'CMX',instrumentType:'FUTURE'}),'commodities','GC=F',at);assert.equal(gold.instrumentType,'FUTURE');assert.ok(gold.unit.includes('troy'));assert.throws(()=>projectNativePrice(raw('GC=F',{instrumentType:'INDEX'}),'commodities','GC=F',at));});
test('Public price records reconcile exact changes and reject source mutations',()=>{const q=projectNativePrice(raw(),'us','AAPL',at),f=feed(q);assert.equal(validateNativePriceFeed(f,Date.parse(at)),f);f.quotes['us:AAPL'].quote.change.percent=57;assert.throws(()=>validateNativePriceFeed(f,Date.parse(at)));});
test('Source timestamps and retrieval vintage prevent an older publication displacing a newer price',()=>{const q=projectNativePrice(raw(),'us','AAPL',at),older=structuredClone(q);older.timestamp='2026-10-19T15:00:00Z';const base={quote:q};assert.equal(selectNativePrice(base,feed(older),'us','AAPL').item,base);older.timestamp=q.timestamp;older.retrievedAt='2026-10-20T16:00:00Z';assert.equal(selectNativePrice(base,feed(older),'us','AAPL').item,base);assert.equal(selectNativePrice(base,feed(q),'us','AAPL').item.quote.price,110);});
test('Rate restriction stops collection and retains real prices with an explicit failure',async()=>{const q=projectNativePrice(raw(),'us','AAPL',at),base={publishedAt:at,quotes:{'us:AAPL':{quote:q},'us:MSFT':{error:'TEST ONLY missing'}}};let calls=0;const f=await collectNativePrices(base,null,{batchSize:1,concurrency:1,now:()=>at,pause:async()=>{},fetcher:async()=>{calls++;return {ok:false,status:429};}});assert.equal(calls,1);assert.equal(f.summary.rateLimited,true);assert.equal(f.quotes['us:AAPL'].quote.price,110);assert.match(f.quotes['us:AAPL'].error,/429/);assert.equal(f.quotes['us:MSFT'].quote,undefined);assert.match(f.quotes['us:MSFT'].error,/stopped/);});
test('A source failure for one symbol does not substitute another batch result',async()=>{const base={publishedAt:at,quotes:{'us:AAPL':{error:'TEST ONLY not yet available'},'us:MSFT':{error:'TEST ONLY not yet available'}}},f=await collectNativePrices(base,null,{now:()=>at,pause:async()=>{},fetcher:async()=>response({spark:{result:[{symbol:'AAPL',response:raw().chart.result}],error:null}})});assert.equal(f.quotes['us:AAPL'].quote.price,110);assert.equal(f.quotes['us:MSFT'].quote,undefined);assert.match(f.quotes['us:MSFT'].error,/no observation/);});
test('A source regression preserves the newer source observation',async()=>{const q=projectNativePrice(raw(),'us','AAPL',at),base={publishedAt:at,quotes:{'us:AAPL':{quote:q}}},r=raw('AAPL',{regularMarketTime:Date.parse('2026-10-19T15:00:00Z')/1000});const f=await collectNativePrices(base,null,{now:()=>at,pause:async()=>{},fetcher:async()=>response({spark:{result:[{symbol:'AAPL',response:r.chart.result}],error:null}})});assert.equal(f.quotes['us:AAPL'].quote.timestamp,q.timestamp);assert.match(f.quotes['us:AAPL'].error,/older/);});
test('Price buckets are bounded, deterministic and distinguish asset categories',()=>{for(const symbol of ['AAPL','BBCA','GC=F','^GSPC'])assert.match(nativePriceBucket('us',symbol),/^[0-7][0-9a-f]$/);assert.equal(nativePriceBucket('us','AAPL'),nativePriceBucket('us','AAPL'));assert.notEqual(nativePriceBucket('us','TLT'),nativePriceBucket('bonds','TLT'));});

test('Price-only acquisition preserves separate fundamental values and their original vintage',async()=>{const original=projectNativePrice(raw(),'us','AAPL',at);original.marketCap=100000;original.capitalizationRetrievedAt='2026-10-19T17:00:00Z';original.averageDailyVolume3Month=12345;const f=await collectNativePrices({publishedAt:at,quotes:{'us:AAPL':{quote:original}}},null,{now:()=>at,pause:async()=>{},fetcher:async()=>response({spark:{result:[{symbol:'AAPL',response:raw().chart.result}],error:null}})}),q=f.quotes['us:AAPL'].quote;assert.equal(q.price,110);assert.equal(q.marketCap,100000);assert.equal(q.capitalizationRetrievedAt,original.capitalizationRetrievedAt);assert.equal(q.averageDailyVolume3Month,12345);assert.notEqual(q.capitalizationRetrievedAt,q.retrievedAt);});
test('The local live read accepts only a validated quote for the asked instrument, and a newer source time wins',async()=>{
 globalThis.document??={addEventListener(){},removeEventListener(){},querySelector(){return null},querySelectorAll(){return []},documentElement:{dataset:{}}};
 const {readLiveQuote}=await import('../overview-ui.js');
 const gold=projectNativePrice(raw('GC=F',{exchangeName:'CMX',instrumentType:'FUTURE'}),'commodities','GC=F',at),market={category:'commodities',symbol:'GC=F'};
 let asked;const ok=async url=>{asked=url;return {ok:true,status:200,json:async()=>gold};};
 const live=await readLiveQuote(market,{fetcher:ok});
 assert.equal(asked,'/api/market/category/price?category=commodities&symbol=GC%3DF');assert.equal(live.quotes['commodities:GC=F'].quote.price,110);
 // an older shown quote is replaced, a newer shown quote is kept
 const older={quote:{...gold,price:100,timestamp:'2026-10-20T14:00:00.000Z'}},newer={quote:{...gold,price:120,timestamp:'2026-10-20T16:00:00.000Z',marketDate:gold.marketDate}};
 assert.equal(selectNativePrice(older,live,'commodities','GC=F').item.quote.price,110);assert.equal(selectNativePrice(newer,live,'commodities','GC=F').item.quote.price,120);
 // a quote for another instrument, or a failed read, is never shown
 await assert.rejects(readLiveQuote({category:'commodities',symbol:'SI=F'},{fetcher:ok}));
 await assert.rejects(readLiveQuote(market,{fetcher:async()=>({ok:false,status:502})}),/HTTP 502/);
});

test('Native reads coalesce while pending and retain the last source time on regressions and failures',async t=>{
 const {readNativePrices}=await import('../native-prices.js');
 const latest=projectNativePrice(raw(),'us','AAPL',at),bucket=nativePriceBucket('us','AAPL');
 let requests=0;
 t.mock.method(globalThis,'fetch',async()=>{
  requests++;
  if(requests===3)throw Error('Offline');
  const quote=requests===1?latest:{...latest,timestamp:'2026-10-20T14:00:00.000Z'};
  return new Response(JSON.stringify({...feed(quote),bucket}));
 });
 const read=()=>readNativePrices('us','AAPL',true);
 await Promise.all([read(),read()]);
 assert.equal(requests,1);
 const old=await read();
 assert.equal(old.quotes['us:AAPL'].quote.timestamp,latest.timestamp);
 assert.match(old.quotes['us:AAPL'].error,/Retained/);
 const unavailable=await read();
 assert.match(unavailable.availabilityError,/unavailable/);
 assert.equal(unavailable.quotes['us:AAPL'].quote.timestamp,latest.timestamp);
});
