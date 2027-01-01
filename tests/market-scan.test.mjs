import test from 'node:test';
import assert from 'node:assert/strict';
import {peLabel} from '../market-intelligence.js';
import {selectStocks} from '../market-scan.js';
import {usDirectory,commonHistory,projectSeries,measure,sameSession,scanGroup,projectTrading,retainedSeries} from '../scripts/market-scan.mjs';

const history=Array.from({length:61},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),close:100+i}));
const date=history.at(-1).date,stamp=date+'T23:00:00.000Z';
const c={market:'US',currency:'USD',index:'^GSPC',history,breadth:{date},multiples:{
 AAPL:{pe:20,retrievedAt:stamp},EXTRA:{pe:10,retrievedAt:stamp},OUT:{pe:5,retrievedAt:stamp}}};
const entries=['AAPL','MSFT','AMZN'].map(ticker=>({ticker,market:'US',latestCompleted:date}));
const instruments=['AAPL','EXTRA','NONE','OUT'].map(ticker=>({ticker,market:'US',currency:'USD',instrumentType:'EQUITY'}));
const stock=ticker=>({metadata:{market:'US',currency:'USD',provider:'yahoo',instrumentType:'EQUITY',ticker,retrievedAt:stamp},
 rows:history.map(({date,close},i)=>({date,rawClose:200-i,adjustedClose:close,complete:true}))});
const pub={entries:()=>entries,history:async e=>stock(e.ticker)};
test('Search and ranking put exact ticker matches first and keep missing metrics last in either order',()=>{
 const rows=[{ticker:'A',name:'Example',returns:[[1,2]]},{ticker:'AA',name:'Example Two',returns:[[4,5]]},{ticker:'Z',name:'New',returns:[null]}];
 const pick=(q,asc)=>selectStocks(rows,q,'spread',asc,0).map(r=>r.ticker);
 assert.deepEqual(pick('',true),['A','AA','Z']);
 assert.deepEqual(pick('',false),['AA','A','Z']);
 assert.deepEqual(pick('US:A',false),['A','AA']);
 assert.deepEqual(pick('example two',true),['AA']);
 assert.deepEqual(pick('missing',false),[]);
 assert.equal(peLabel(.00000002),'&lt;0.1×');
 assert.equal(peLabel(null),'—');
 assert.equal(peLabel(12.35),'12.4×');
});
test('Public membership is the exact fixed set of 5,798 unique US ticker symbols',async()=>{
 const list=await usDirectory();
 assert.equal(new Set(list).size,5798);
 assert.deepEqual(list,[...list].sort());
 assert.ok(list.includes('AACG')&&list.includes('AAPL')&&list.includes('WFC-PC'));
});
test('The reference clock excludes an intraday index observation, duplicated dates and thin coverage',()=>{
 const next={date:'2026-03-03',close:180};
 assert.deepEqual(commonHistory({...c,history:[...history,next]},entries),history);
 assert.throws(()=>commonHistory(c,entries.slice(1)));
 assert.throws(()=>commonHistory({...c,history:[...history,history.at(-1)]},entries));
});
test('Full adjusted paths use matching sessions and raw closes set daily breadth',()=>{
 const data=stock('EXTRA');
 const result=projectSeries(data,c,'EXTRA');
 assert.ok(result.day<0);
 assert.deepEqual(measure(c,'EXTRA',result),[[3.2258065,0],[14.2857143,0],[60,0]]);
 data.rows[25].adjustedClose=null;
 const gap=measure(c,'EXTRA',projectSeries(data,c,'EXTRA'));
 assert.ok(gap[0]&&gap[1]&&!gap[2]);
 data.rows.at(-2).complete=false;
 const short=projectSeries(data,c,'EXTRA');
 assert.equal(short.day,null);
 assert.deepEqual(measure(c,'EXTRA',short),[null,null,null]);
 data.rows.at(-1).complete=false;
 assert.equal(projectSeries(data,c,'EXTRA'),null);
 assert.throws(()=>projectSeries(data,c,'OTHER'));
 data.metadata.instrumentType='ETF';
 assert.throws(()=>projectSeries(data,c,'EXTRA'));
});
test('A stock outside chart coverage gets its own history. Missing or mismatched data stays unranked',async()=>{
 const calls=[];
 const report=await scanGroup(c,instruments,['AAPL','EXTRA','NONE','DELISTED'],pub,{delay:0,getUS:async(t,a,b)=>{
  calls.push([t,a,b]);return stock(t==='NONE'?'OTHER':t);
 }});
 assert.deepEqual(calls.map(r=>r[0]).sort(),['EXTRA','NONE']);
 assert.ok(calls.every(([,a,b])=>a===history[0].date&&b===date));
 assert.deepEqual(report.coverage,[2,2,2]);
 assert.equal(report.breadth.down,2);
 assert.equal(report.breadth.universe,4);
 assert.equal(report.median,15);
 assert.equal(report.count,2);
 assert.equal(report.rows[3].retrievedAt,null);
 assert.ok(!JSON.stringify(report).includes('rawClose'));
 const old=await scanGroup({...c,breadth:{date:'2026-03-01'}},instruments,['AAPL'],pub);
 assert.equal(old.rows[0].pe,null);
});
test('A retained series is bound to its market, ticker and exact dates. Return summaries are recomputed',async()=>{
 const sample=projectSeries(stock('EXTRA'),c,'EXTRA');
 const rows=(await usDirectory()).map(ticker=>({ticker,...sample,returns:[null,null,null]}));
 const cache={...c,rows};
 assert.equal(sameSession(cache,c).size,5798);
 assert.equal(sameSession(cache,{...c,market:'IDX'}).size,0);
 assert.equal(sameSession(cache,{...c,history:history.slice(1)}).size,0);
 rows[0].path=[0,100];
 assert.ok(!sameSession(cache,c).has(rows[0].ticker));
 const report=await scanGroup(c,instruments,['AAPL'],{...pub,history:async()=>null},{prior:cache});
 assert.equal(report.rows[0].returns[2][0],60);
});
test('Trading comparisons require validated complete tuples ending on the identical benchmark date',()=>{
 const tuples=stock('EXTRA').rows.map(r=>[r.date,null,null,null,r.rawClose,r.adjustedClose,null]);
 const prior=projectTrading(tuples,c,'EXTRA',stamp);
 assert.equal(prior.source,'trading');
 assert.equal(prior.path.length,61);
 assert.deepEqual(measure(c,'EXTRA',prior)[2],[60,0]);
 assert.throws(()=>projectTrading(tuples.slice(0,-1),c,'EXTRA',stamp));
 assert.throws(()=>projectTrading([...tuples,tuples.at(-1)],c,'EXTRA',stamp));
 assert.throws(()=>projectTrading(tuples,c,'EXTRA','2026-02-21T22:30:00.000Z'));
 tuples.at(-2)[5]=null;
 assert.equal(projectTrading(tuples,c,'EXTRA',stamp).path.length,1);
});
test('A shorter current path can only be replaced intact when its overlap agrees',async()=>{
 const thin={...pub,history:async e=>{const h=stock(e.ticker);h.rows=h.rows.slice(-4);return h;}};
 const longer=projectSeries(stock('AAPL'),c,'AAPL');
 const options={retainedPath:async()=>({...longer,source:'trading'})};
 const full=await scanGroup(c,instruments,['AAPL'],thin,options);
 assert.deepEqual(full.coverage,[1,1,1]);
 longer.path[58]+=1;
 const conflict=await scanGroup(c,instruments,['AAPL'],thin,options);
 assert.deepEqual(conflict.coverage,[0,0,0]);
 assert.equal(conflict.rows[0].path.length,4);
});
test('Archived comparisons are unavailable on a different benchmark date or calendar',async t=>{
 const fs=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const dir=await fs.mkdtemp(join(tmpdir(),'scan-test-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 await fs.writeFile(join(dir,'manifest.json'),'{"tradingHistories":[]}');
 await fs.writeFile(join(dir,'screener.json'),'{"dates":{}}');
 const get=await retainedSeries(dir);
 assert.equal(await get(c,'GLOP-PA'),null);
 assert.equal(await get({...c,history:[...history,{date:'2026-12-31',close:200}]},'GLOP-PA'),null);
});
test('Access restrictions stop the queue without inventing prices for subsequent symbols',async()=>{
 const names=Array.from({length:10},(_,i)=>'X'+i);
 let count=0;
 const report=await scanGroup(c,names.map(ticker=>({...instruments[0],ticker})),names,pub,{delay:0,getUS:async()=>{
  count++;
  throw Object.assign(Error('Limited'),{status:429});
 }});
 assert.ok(count>0&&count<=3);
 assert.deepEqual(report.coverage,[0,0,0]);
 assert.ok(report.rows.every(r=>r.day===null&&r.retrievedAt===null));
});
