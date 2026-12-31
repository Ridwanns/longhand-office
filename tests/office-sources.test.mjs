import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {session,sales} from '../scripts/quote-sessions.mjs';
import {sourcePaths} from '../scripts/deployed-public-snapshot.mjs';
import {instrument} from '../office-live.js';
import {coinIds,etfQuotes,observations} from '../office-sources.js';
import {packet} from './quote-fixture.mjs';
import {readQuote} from '../market-stream.js';

const date=Date.parse('2026-06-03T15:45:00Z');
const chart={symbol:'ACWI',exchange:'NASDAQ-GM',timeAsOf:'Jun 3, 2026 11:45 AM ET',lastSalePrice:'$158.90',
 chart:[{x:date-4*3600000,y:158.90,z:{dateTime:'11:45 AM ET',value:'158.90'}}]};
test('ET chart wall time converts to UTC using the exchange calendar and independently stated sale',()=>{
 assert.deepEqual(session(chart,'ACWI',date).points,[[date,158.90]]);
 assert.throws(()=>session(chart,'ACWI',date-35000));
 for(const bad of [{symbol:'AAPL'},{chart:[]},{timeAsOf:'Jun 3, 2026 11:46 AM ET'},{lastSalePrice:'$158.91'},{chart:chart.chart.concat(chart.chart)}]){
  assert.throws(()=>session({...chart,...bad},'ACWI',date));
 }
 const item={symbol:'TLT',exchange:'NASDAQ',assetClass:'ETF',primaryData:{lastSalePrice:'$79.48',lastTradeTimestamp:'Dec 31, 2025 9:05 PM ET'}};
 assert.deepEqual(sales(item,'TLT',date).points,[[Date.parse('2026-01-01T02:05Z'),79.48]]);
 assert.throws(()=>sales({...item,assetClass:'EQUITIES'},'TLT',date));
});
test('Delayed snapshots do not admit foreign symbols, dates, ambiguous units, or invalid values',()=>{
 const items={ACWI:session(chart,'ACWI',date)},feed={items,version:1,checkedAt:new Date(date).toISOString()};
 assert.equal(etfQuotes(feed,'ACWI',date)[0].source,'Nasdaq');
 assert.deepEqual(etfQuotes(feed,'AAPL',date),[]);
 items.ACWI.currency='CAD';
 assert.deepEqual(etfQuotes(feed,'ACWI',date),[]);
 for(const rows of [[[date,0]],[[date,NaN]],[[date,34],[date-200,3]],[[date+31000,12]]])assert.deepEqual(observations('ACWI','Nasdaq',rows,date),[]);
});
test('Only matching venues and product types qualify for index and futures subscriptions',()=>{
 for(const [key,code,exchange,type] of [['index','^GSPC','SNP',9],['future','GC=F','CMX',18]]){
  const spec=instrument(key,code,{exchange,currency:'USD'}),wanted=new Map([[code,spec]]);
  assert.equal(readQuote(packet(code,date,692,exchange,type),wanted,date).price,692);
  assert.equal(readQuote(packet(code,date,692,'JKT',type),wanted,date),null);
  assert.equal(readQuote(packet(code,date,692,exchange,8),wanted,date),null);
 }
});
test('CoinGecko aliases use unique provider identifiers for all recognized instruments',async()=>{
 const file=JSON.parse(await readFile(new URL('../observations-crypto.json',import.meta.url),'utf8'));
 assert.equal(new Set(coinIds.values()).size,coinIds.size);
 for(const {sym} of file.rows)assert.ok(coinIds.has(sym),sym);
 assert.equal(instrument('crypto','FIGR_HELOC').pollOnly,true);
 assert.equal(instrument('crypto','BTC').pollOnly,false);
});
test('Recovery accepts only normalized, unique histories of the stated market and ticker',()=>{
 const row={market:'US',ticker:'SPY',file:'history/US-SPY.json'};
 const manifest={format:'longhand-public-market-data',version:1,publishedAt:new Date(date).toISOString(),histories:[row]};
 assert.ok(sourcePaths(manifest).includes(row.file));
 for(const histories of [[],[row,row],[{...row,file:'../private.json'}],[{...row,market:'IDX'}],[{...row,ticker:'ABC'}]])
  assert.throws(()=>sourcePaths({...manifest,histories}));
});
test('Reviewed USD sessions fill listed gaps without replacing quotes or creating listings',async()=>{
 const {attachSeries}=await import('../scripts/data-coverage.mjs');
 const file=JSON.parse(await readFile(new URL('../sources/us-reported-sessions.json',import.meta.url),'utf8'));
 const market={quotes:{'us:IPVVW':{},'us:BAERW':{quote:file['quote:us:BAERW'].quote}}};
 const feed=await attachSeries('tests',market);
 assert.deepEqual(Object.keys(market.supplement.prices),['us:IPVVW']);
 assert.equal(market.supplement.prices['us:IPVVW'].quote.currency,'USD');
 assert.equal(feed.series['quote:us:IPVVW'].source,'Nasdaq');
 assert.ok(feed.series['quote:us:IPVVW'].points.length>1);
 assert.equal(feed.series['quote:us:XIIIW'],undefined);
});
test('Sparse US charts match the issue, venue and currency and leave the published quote intact',async()=>{
 const {attachSeries}=await import('../scripts/data-coverage.mjs');
 const rows=JSON.parse(await readFile(new URL('../sources/us-chart-sessions.json',import.meta.url),'utf8'));
 const {verifySeries}=await import('../scripts/refresh-series.mjs');
 for(const [id,row] of Object.entries(rows)){
  assert.ok(row.points.length>1&&!row.quote);
  verifySeries(id,row);
 }
 const s=rows['quote:us:AACIW'];
 const quote={name:s.label,exchange:s.exchange,currency:'USD',symbol:'AACIW',history:[]};
 const market={quotes:{'us:AACIW':{quote}}};
 const {series}=await attachSeries('tests',market);
 assert.deepEqual(series['quote:us:AACIW'].points,s.points);
 assert.deepEqual(market.supplement.prices,{});
 assert.equal(market.quotes['us:AACIW'].quote,quote);
 for(const delta of [{exchange:'other'},{name:'other'},{currency:'CAD'},{history:[{},{}]}]){
  const result=await attachSeries('tests',{quotes:{'us:AACIW':{quote:{...quote,...delta}}}});
  assert.equal(result.series['quote:us:AACIW'],undefined);
 }
});
test('A one-day listing accepts a longer chart only with the same last observation',async()=>{
 const {attachSeries}=await import('../scripts/data-coverage.mjs');
 const {ANDA:q}=JSON.parse(await readFile(new URL('../sources/idx-listing-sessions.json',import.meta.url),'utf8'));
 for(const price of [q.price,q.price+1]){
  const market={quotes:{'idx:ANDA':{quote:{...q,price,history:q.history.slice(-1)}}}};
  await attachSeries('tests',market);
  assert.equal(market.supplement?.listings.ANDA?.history.length,price===q.price?q.history.length:undefined);
 }
});
