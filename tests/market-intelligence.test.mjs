import test from 'node:test';
import assert from 'node:assert/strict';
import {marketContext} from '../scripts/intelligence-data.mjs';
import {relativeWindow} from '../market-intelligence.js';

const publishedAt='2026-10-12T23:00:00Z',marketDate='2026-10-12',referenceDate='2026-10-09';
function inputs(){
 const instruments=[],records=[],quotes={};
 for(const [ticker,price,epsTtm] of [['A',110,10],['B',80,4],['C',100,-1],['D',90,1],['E',100,4],['F',120,1],['^GSPC',101,0]]){
  const benchmark=ticker==='^GSPC',category=benchmark?'macro':'us';
  const item={market:'US',currency:'USD',ticker,instrumentType:'EQUITY'};
  if(!benchmark){
   instruments.push(item);
   records.push({...item,financialCurrency:ticker==='E'?'CAD':'USD',retrievedAt:publishedAt,provider:'yahoo',epsTtm});
  }
  const day=ticker==='D'?'2026-10-08':referenceDate;
  quotes[category+':'+ticker]={quote:{...item,provider:'yahoo',symbol:ticker,realtimeVerified:false,price,
   marketDate,timestamp:'2026-10-12T20:00:00Z',retrievedAt:publishedAt,history:[{date:day,close:100}],
   change:{referenceClose:100,referenceDate:day,value:price-100,percent:price-100},
   ...(benchmark?{instrumentType:'INDEX',unit:'index points'}:{})}};
 }
 quotes['us:F'].quote.symbol='A';
 return {manifest:{instruments,publishedAt},quotes:{publishedAt,quotes},fundamentals:{publishedAt,records},history:{entries:[]},
  macro:{series:[{id:'us-gdp',observations:[{status:'derived',value:2.5},{status:'forecast',value:10}]}]}};
}
test('Breadth requires the index date pair, while trailing P/E uses only matching positive earnings',()=>{
 const data=inputs(),c=marketContext('US',data);
 assert.deepEqual(c.breadth,{date:marketDate,reference:referenceDate,up:1,down:1,flat:2,universe:6});
 assert.equal(c.count,3);
 assert.equal(c.median,20);
 assert.equal(c.multiples.A.pe,11);
 for(const ticker of ['C','E','F'])assert.equal(c.multiples[ticker],undefined);
 assert.equal(c.indicators[0].latest.value,2.5);
 assert.equal(c.indicators[1].latest,undefined);
 data.fundamentals.records.find(f=>f.ticker==='D').epsTtm=null;
 assert.equal(marketContext('US',data).median,15.5);
});
test('Do not combine publications or ambiguous tickers, or infer breadth from a missing index',()=>{
 const a=inputs();a.fundamentals.publishedAt='2026-09-30T23:00:00Z';
 assert.throws(()=>marketContext('US',a),/publication/);
 const b=inputs();b.manifest.instruments.push(b.manifest.instruments[0]);
 assert.throws(()=>marketContext('US',b),/Duplicate/);
 const c=inputs();delete c.quotes.quotes['macro:^GSPC'];
 const m=marketContext('US',c);
 assert.equal(m.breadth.up+m.breadth.down+m.breadth.flat,0);
 assert.equal(m.median,null);
});
function example(){
 const rows=Array.from({length:61},(_,i)=>({date:new Date(Date.UTC(2026,5,i+1)).toISOString().slice(0,10),price:100+i}));
 const study={instrument:{market:'US',ticker:'A',currency:'USD'},series:{symbol:'A',basis:'adjusted',currency:'USD',rows}};
 const context={market:'US',currency:'USD',index:'^GSPC',history:rows.map(({date},i)=>({date,close:200+i}))};
 return {study,context};
}
test('Window returns use the same dated origin and terminal point, ignoring any later index prices',()=>{
 const {study,context}=example();
 context.history.push({date:'2026-09-01',close:1});
 for(const h of [5,20,60]){
  const points=relativeWindow(study,context,h);
  assert.equal(points.length,h+1);
  assert.equal(points[0].stock,0);
  const expected=100*(160/(160-h)-260/(260-h));
  assert.ok(Math.abs(points.at(-1).spread-expected)<1e-10);
 }
});
test('Relative momentum withholds mismatched days, instruments, bases, gaps and invalid closes',()=>{
 for(const change of [e=>e.study.series.symbol='B',e=>e.study.series.basis='raw',e=>e.context.market='IDX',
  e=>e.context.index='^JKSE',e=>e.context.currency='IDR',e=>e.context.history.pop(),e=>e.context.history.splice(55,1),
  e=>e.study.series.rows[45].price=null,e=>e.context.history[55].close=0,e=>e.context.history[40].date=e.study.series.rows[40].date='2025-01-01']){
  const e=example();change(e);assert.equal(relativeWindow(e.study,e.context,20),null);
 }
});
