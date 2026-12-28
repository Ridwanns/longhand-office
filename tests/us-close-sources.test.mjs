import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAlternateClose} from '../scripts/us-close-sources.mjs';
import {collectNativePrices,projectNativePrice} from '../scripts/native-prices-data.mjs';
import {localUsPrice} from '../scripts/local-us-price.mjs';
import {nativePriceBucket} from '../native-prices.js';
import {validatePublicQuote,usAlternateListing} from '../public-quote-contract.js';
import {adaptLegacyQuote} from '../market-data-adapters.js';

const at='2026-10-22T17:00:00.000Z',symbol='AMPX-WT',key='us:'+symbol;
const spec=usAlternateListing(symbol);
const bars=[{t:Date.parse('2026-10-19T02:00:00Z'),o:1,l:1,h:2,c:1.2},
 {t:Date.parse('2026-10-20T02:00:00Z'),o:1.3,l:1,h:2,c:1.5}];
function massive(rows=bars){
 const data={'@graph':[
  {'@type':'WebPage',url:spec.url},
  {'@type':'Corporation',tickerSymbol:spec.ticker,name:'TEST ONLY warrants'},
  {'@type':'FAQPage',mainEntity:[{acceptedAnswer:{text:'TEST ONLY (AMPX.WS) trades on NYSE in USD.'}}]}
 ]};
 return '<script type="application/ld+json">'+JSON.stringify(data)+'</script>'+
  JSON.stringify({ticker:spec.ticker,series:rows,intraday:[]});
}
const sa='>NYSE: BIO.B · Real-Time Price · USD</div>exchange:"NYSE",bu:"/stocks/bio.b/",quote:{e:false,p:125,v:0,td:"2026-10-20",ms:"closed",ts:'+
 Date.parse('2026-10-20T20:00:00Z')+',uid:"BIO.B"},state:"normal",archived:false';
const raw=(ticker,metadata={})=>({meta:{symbol:ticker,exchangeName:'NYQ',exchangeTimezoneName:'America/New_York',
 instrumentType:'EQUITY',regularMarketPrice:99,regularMarketTime:Date.parse('2026-10-19T17:00:00Z')/1000,...metadata},
 timestamp:[],indicators:{quote:[{close:[]}]}
});
const spark=r=>async()=>({ok:true,status:200,text:async()=>JSON.stringify({spark:{error:null,result:[{symbol:r.meta.symbol,response:[r]}]}})});
const base={publishedAt:at,quotes:{[key]:{error:'TEST ONLY'}}};
const options={now:()=>at,pause:async()=>{},fetcher:spark(raw(symbol)),fetchPage:async url=>{assert.equal(url,spec.url);return massive();}};
test('Public warrant closes require the reviewed venue, exact warrant symbol, class and USD',()=>{
 const {quote:q}=parseAlternateClose(massive(),symbol,at);
 assert.equal(q.price,1.5);assert.equal(q.change.referenceClose,1.2);assert.equal(q.currency,'USD');
 assert.equal(q.marketDate,'2026-10-20');assert.equal(q.change.referenceDate,'2026-10-19');
 assert.throws(()=>parseAlternateClose(massive([{...bars[0],t:Date.parse('2026-10-18T02:00:00Z')}]),symbol,at));
 assert.equal(q.provider,'massive');assert.equal(q.sourceSymbol,'AMPX.WS');assert.equal(q.realtimeVerified,false);
 assert.equal(adaptLegacyQuote(q,'us').provider,'massive');
 for(const [a,b] of [['USD','CAD'],['NYSE','Nasdaq'],['warrants','shares'],['AMPX.WS','AMPX'],[spec.url,'https://example.org/']])
  assert.throws(()=>parseAlternateClose(massive().replace(a,b),symbol,at));
 for(const v of [{price:10},{sourceUrl:'https://example.org/'},{sourceSymbol:'AMPX'},{exchange:'Nasdaq'},{volume:-1},{date:'2026-10-18'}])
  assert.throws(()=>validatePublicQuote({...q,...v},'us',symbol,at));
 assert.throws(()=>validatePublicQuote(q,'idx',symbol,at));
 assert.throws(()=>parseAlternateClose(massive(),symbol,'2026-10-20T22:00:00Z'));
 assert.throws(()=>parseAlternateClose(massive([bars[1],bars[0]]),symbol,at));
 assert.throws(()=>parseAlternateClose(massive([{...bars[1],l:5}]),symbol,at));
});
test('Secondary class quote must be closed and displays zero volume without claiming a trade',()=>{
 const {quote:q}=parseAlternateClose(sa,'BIO-B',at);
 assert.equal(q.price,125);assert.equal(q.volume,0);assert.match(q.historyNote,/volume is zero/);
 assert.equal(parseAlternateClose(sa.replace('v:0,',''),'BIO-B',at).quote.volume,null);
 assert.equal(adaptLegacyQuote(q,'us').provider,'stockanalysis');
 for(const [a,b] of [['USD','IDR'],['closed','open'],['p:125','p:125,p:110'],['BIO.B','BIO'],['2026-10-20','2026-10-21'],['archived:false','archived:true']])
  assert.throws(()=>parseAlternateClose(sa.replace(a,b),'BIO-B',at));
});
test('Missing currency triggers an independent price only on the pinned venue, never a USD guess',async()=>{
 const f=await collectNativePrices(base,null,options);
 assert.equal(f.summary.refreshed,1);assert.equal(f.summary.failures,0);
 assert.equal(f.quotes[key].quote.price,1.5);assert.match(f.quotes[key].sourceHash,/^[a-f0-9]{64}$/);
 for(const meta of [{currency:'CAD'},{exchangeName:'NMS'},{instrumentType:'ETF'}]){
  const r=await collectNativePrices(base,null,{...options,fetcher:spark(raw(symbol,meta))});
  assert.equal(r.summary.unavailable,1);assert.equal(r.quotes[key].quote,undefined);
 }
 const bad=await collectNativePrices(base,null,{...options,fetchPage:async()=>'<html>not a quote</html>'});
 assert.equal(bad.summary.unavailable,1);
});
test('A later completed US bar can replace a regressed snapshot without relabelling its volume',async()=>{
 const original=raw('AAC-UN',{currency:'USD',regularMarketTime:Date.parse('2026-10-20T17:00:00Z')/1000});
 const quote=projectNativePrice({chart:{result:[original]}},'us','AAC-UN',at);
 const r=raw('AAC-UN',{currency:'USD',regularMarketVolume:120});
 r.timestamp=[Date.parse('2026-10-21T13:30:00Z')/1000];r.indicators.quote[0].close=[115];
 const input={publishedAt:at,quotes:{'us:AAC-UN':{quote}}};
 const f=await collectNativePrices(input,null,{...options,fetcher:spark(r)});
 const result=f.quotes['us:AAC-UN'].quote;
 assert.equal(result.marketDate,'2026-10-21');assert.equal(result.volume,null);
 assert.equal(result.price,115);assert.equal(result.sourceSnapshot.price,99);
 r.timestamp=[Date.parse('2026-10-22T13:30:00Z')/1000];
 const pending=await collectNativePrices(input,null,{...options,fetcher:spark(r)});
 assert.equal(pending.summary.retained,1);
});
test('Local API serves only a validated bucket and a fresh live observation wins',async()=>{
 const f=await collectNativePrices(base,null,options);f.bucket=nativePriceBucket('us',symbol);
 const load=async()=>f,live=async()=>{throw Error('outage');};
 assert.equal((await localUsPrice(symbol,{load,live})).price,1.5);
 const current={price:9,timestamp:'2026-10-21T15:00:00Z',marketDate:'2026-10-21'};
 assert.equal(await localUsPrice(symbol,{load,live:async()=>current}),current);
 await assert.rejects(localUsPrice(symbol,{live,load:async()=>({...f,bucket:'xx'})}),/outage/);
 f.quotes[key].quote.price=999;
 await assert.rejects(localUsPrice(symbol,{live,load}),/outage/);
});
test('Independent close cannot overwrite a later observation or turn an outage into a new check',async()=>{
 const initial=await collectNativePrices(base,null,options);
 const second=await collectNativePrices(base,initial,{...options,fetchPage:async()=>massive([bars[0]])});
 assert.equal(second.summary.retained,1);
 assert.deepEqual(second.quotes[key].quote,initial.quotes[key].quote);
 assert.equal(second.quotes[key].sourceHash,initial.quotes[key].sourceHash);
 const denied=await collectNativePrices(base,initial,{...options,fetcher:async()=>({status:429,ok:false})});
 assert.equal(denied.summary.alternateRequests,undefined);
 assert.equal(denied.summary.retained,1);assert.equal(denied.summary.refreshed,0);
});
test('A restriction from the fallback provider ends further requests to it',async()=>{
 const second='GCTS-WT',other='us:'+second;
 const response={spark:{error:null,result:[symbol,second].map(ticker=>({symbol:ticker,response:[raw(ticker)]}))}};
 let calls=0;
 const result=await collectNativePrices({...base,quotes:{...base.quotes,[other]:{error:'TEST'}}},null,{
  ...options,fetcher:async()=>({ok:true,status:200,text:async()=>JSON.stringify(response)}),
  fetchPage:async()=>{calls++;throw Object.assign(Error('declined'),{status:403});}
 });
 assert.equal(calls,1);assert.equal(result.summary.unavailable,2);assert.equal(result.summary.failures,2);
});
test('An earlier US ticker must not follow a symbol to a new trading venue',async()=>{
 const source=raw('LVWR',{currency:'USD',regularMarketTime:Date.parse('2026-10-20T17:00:00Z')/1000});
 const quote=projectNativePrice({chart:{result:[source]}},'us','LVWR',at);
 const prior=raw('LVWR',{currency:'USD'});
 prior.timestamp=[Date.parse('2026-10-21T13:30:00Z')/1000];prior.indicators.quote[0].close=[22];
 const f=await collectNativePrices({publishedAt:at,quotes:{'us:LVWR':{quote}}},null,{...options,fetcher:spark(prior)});
 assert.equal(f.summary.retained,1);assert.deepEqual(f.quotes['us:LVWR'].quote,quote);
 assert.match(f.quotes['us:LVWR'].error,/OTC/);
});
