import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewBar} from '../simulator-evidence.js';
import {simulationHistory,barIssue,historyBars,paperAccount,orderShares,investedStart,advance,stressStudy,entryStudy} from '../simulator-math.js';

const row=(rawClose,i)=>({date:'2025-01-0'+(i+1),open:rawClose,low:rawClose,high:rawClose,rawClose,volume:100,complete:true});
const prev=row(100,0),bar={...row(105,1),open:102,low:95,high:108};
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' vs '+expected);
const account=paperAccount(1000,10);
const order=(type='Market',price=null,side='Buy',qty=2)=>({side,type,price,qty});
test('quarantine a final inconsistent open without changing prices or the published cutoff',()=>{
 const last={...row(105,2),open:110};
 const entry={market:'US',ticker:'ABC',currency:'USD',rows:3,latestCompleted:last.date,modelCutoff:last.date};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,bar,last]};
 assert.throws(()=>historyBars(entry,source),/Open outside/);
 const result=simulationHistory(entry,source);
 assert.deepEqual(result.bars,[prev,bar]);
 assert.deepEqual(result.excluded,{date:last.date,reason:'Open outside high/low',through:bar.date});
 assert.equal(source.rows.at(-1).open,110);
 assert.equal(entry.modelCutoff,last.date);
 const both=simulationHistory(entry,{...source,rows:[prev,bar,{...last,rawClose:94}]});
 assert.equal(both.excluded.reason,'Open and close outside high/low');
 assert.deepEqual(both.bars,[prev,bar]);
 const badClose={...last,open:105,rawClose:94};
 const closeOnly=simulationHistory(entry,{...source,rows:[prev,bar,badClose]});
 assert.deepEqual(closeOnly.bars,[prev,bar]);
 assert.deepEqual(closeOnly.excluded,{date:last.date,reason:'Close outside high/low',through:bar.date});
 assert.throws(()=>historyBars(entry,{...source,rows:[prev,bar,badClose]}),/Close outside/);
 assert.throws(()=>simulationHistory(entry,{...source,rows:[prev,{...bar,rawClose:109},badClose]}),/Close outside/);
 for(const rows of [[prev,{...bar,open:500},last],[prev,bar,{...last,date:bar.date}],[prev,bar,{...last,rawClose:null}]]){
  assert.throws(()=>simulationHistory(entry,{...source,rows}));
 }
});
test('surface a missing terminal close beyond a published model cutoff and reject mismatched vintages',()=>{
 const last={...row(105,2),rawClose:null,adjustedClose:null};
 const entry={market:'US',ticker:'ABC',currency:'USD',rows:3,latestCompleted:last.date,modelCutoff:bar.date,latestCompletedUsable:false,retrievedAt:'2026-12-15T23:30:00Z'};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,bar,last]};
 const result=simulationHistory(entry,source);
 assert.deepEqual(result.excluded,{date:last.date,reason:'Closing price unavailable',through:bar.date});
 assert.deepEqual(result.bars,[prev,bar]);
 assert.throws(()=>simulationHistory({...entry,retrievedAt:'2026-12-16T01:00:00Z'},source),/mismatch/);
});
test('reject wrong publication, invalid OHLC and missing cutoff, ignore unfinished and later bars',()=>{
 const entry={ticker:'ABC',market:'US',currency:'USD',modelCutoff:bar.date};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,bar,row(200,2),{...row(22,3),complete:false}]};
 assert.deepEqual(historyBars(entry,source),[prev,bar]);
 for(const patch of [{currency:'IDR'},{modelCutoff:null},{modelCutoff:'2025-01-05'}])assert.throws(()=>historyBars({...entry,...patch},source));
 for(const rows of [[bar,bar],[{...prev,high:99},bar],[prev,{...bar,open:null}]])assert.throws(()=>historyBars(entry,{...source,rows}));
});
test('market fills at next open only, fees on both sides, marked at close',()=>{
 const {account:a,event}=advance(account,prev,bar,order());
 assert.equal(event.fill,102);close(a.cash,795.796);close(a.equity,1005.796);
 const b=advance(a,bar,row(90,2),order('Market',null,'Sell')).account;
 close(b.equity,975.616);close(b.drawdown,b.equity/a.equity-1);close(b.fees,.384);
 assert.equal(account.shares,0);
 assert.throws(()=>advance(a,bar,bar,null));
});
test('limit and stop orders handle gaps and touches symmetrically',()=>{
 const held=investedStart(account,prev);
 for(const [side,type,price,fill] of [['Buy','Limit',103,102],['Buy','Limit',99,99],['Sell','Limit',106,106],['Sell','Limit',99,102],['Buy','Stop',101,102],['Buy','Stop',106,106],['Sell','Stop',101,101],['Sell','Stop',104,102]]){
  assert.equal(advance(side==='Buy'?account:held,prev,bar,order(type,price,side)).event.fill,fill);
 }
});
test('expiry, cash and share checks leave balances intact',()=>{
 for(const o of [order('Limit',94),order('Market',null,'Sell'),order('Market',null,'Buy',10)]){
  const r=advance(account,prev,bar,o);assert.notEqual(r.event.status,'Filled');assert.deepEqual(r.account,account);
 }
 assert.throws(()=>paperAccount(0,0));assert.throws(()=>paperAccount(5,-1));
 assert.throws(()=>investedStart(paperAccount(1,0),prev));
 assert.throws(()=>advance(account,prev,bar,order('Stop',0)));
 assert.throws(()=>advance(account,prev,bar,order('Market',null,'Buy',.5)));
});
const a={ticker:'A',market:'US',weight:50,bars:[100,200,100,200].map(row)};
const b={ticker:'B',market:'US',weight:50,bars:[100,100,80,110].map(row)};
test('rolling attribution uses drifted weights and sums to the observed window loss',()=>{
 const s=stressStudy([a,b],3,1);
 assert.deepEqual(s.path.map(p=>p.value),[100,150,90,155]);
 assert.equal(s.start,1);assert.equal(s.end,2);close(s.worst,-.4);close(s.drop,-.4);
 close(s.contributions[0].impact,-1/3);
 close(s.contributions.reduce((sum,c)=>sum+c.impact,0),s.worst);
 assert.equal(s.recovery,a.bars[3].date);
 const long=stressStudy([a,b],3,2);close(long.worst,-.1);
});
test('no implicit currency conversion, duplicate shares, date filling or rescaling',()=>{
 for(const other of [a,{...b,market:'IDX'},{...b,weight:51},{...b,bars:b.bars.slice(1)},{...b,bars:[...b.bars.slice(0,3),row(110,4)]}])assert.throws(()=>stressStudy([a,other],3,1));
});
test('entry comparison includes uninvested cash and avoids purchasing at valuation',()=>{
 const path=stressStudy([a,b],3,1).path;
 const schedule=entryStudy(path,2);
 close(schedule[1].gradual,.25);close(schedule[2].invested,1);
 close(schedule[3].gradual,.5*155/100+.5*155/90-1);
 close(schedule[3].immediate,.55);
 assert.throws(()=>entryStudy(path,0));
});
test('manual window retains worst dates while recalculating attribution',()=>{
 const s=stressStudy([a,b],3,1,3);
 assert.equal(s.worstEnd,2);assert.equal(s.end,3);close(s.change,155/90-1);
 close(s.contributions.reduce((sum,c)=>sum+c.impact,0),s.change);
 assert.throws(()=>stressStudy([a,b],3,2,1));
});
test('report the failing price and date without repairing the published bar',()=>{
 const entry={ticker:'ABC',market:'US',currency:'USD',modelCutoff:bar.date};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,{...bar,rawClose:109}]};
 assert.throws(()=>historyBars(entry,source),/ABC · 2025-01-02 · Close outside high\/low/);
 assert.equal(source.rows[1].rawClose,109);
 assert.throws(()=>historyBars({...entry,modelCutoff:null},source),/2 completed sessions/);
 assert.equal(barIssue(bar,prev),null);
 assert.equal(barIssue({...bar,open:94}),'Open outside high/low');
 assert.equal(barIssue({...bar,low:109}),'Low exceeds high');
 assert.equal(barIssue({...bar,low:0}),'Missing or nonpositive price');
 assert.equal(barIssue({...bar,complete:false}),'Incomplete session');
 assert.equal(barIssue({...bar,date:'2025-02-30'}),'Invalid session date');
 assert.equal(barIssue(bar,bar),'Duplicate or unordered session');
});

test('replay permits short completed data without inventing a model cutoff',()=>{
 const entry={market:'US',ticker:'NEW',currency:'USD',modelCutoff:null,modelObservations:0,rows:2,latestCompletedUsable:true,latestCompleted:bar.date,lastUsableClose:bar.date};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,bar]};
 assert.equal(simulationHistory(entry,source).short,true);
 assert.equal(entry.modelCutoff,null);
 assert.throws(()=>historyBars(entry,source));
 for(const patch of [{latestCompletedUsable:false},{lastUsableClose:prev.date},{modelObservations:1},{rows:3},{market:'IDX'}]){
  assert.throws(()=>simulationHistory({...entry,...patch},source));
 }
 assert.throws(()=>simulationHistory({...entry,rows:350},{...source,rows:Array(350).fill(bar)}));
});
test('only matching published bars receive dated, reversible corrections',()=>{
 const metadata={market:'IDX',ticker:'AMIN'};
 const raw=Object.freeze({date:'2022-12-30',open:106,high:108,low:106,rawClose:105,complete:true});
 const fixed=reviewBar(metadata,raw);
 assert.equal(fixed.low,105);
 assert.deepEqual(fixed.review.original,{low:106});
 assert.equal(barIssue(fixed),null);
 assert.equal(raw.low,106);
 assert.equal(reviewBar(metadata,{...raw,high:109}).low,106);
 assert.equal(reviewBar({...metadata,market:'US'},raw),raw);
 assert.equal(reviewBar(metadata,{...raw,date:'2022-12-29'}).low,106);
 assert.equal(reviewBar(metadata,fixed),fixed);
});
test('split basis must match the archived price scale',()=>{
 const raw={date:'2022-12-30',open:440,high:442.5,low:440,rawClose:445,timestamp:1672365600};
 const id={ticker:'BUAH',market:'IDX'};
 assert.equal(reviewBar(id,raw),raw);
 const split={date:1761098400,numerator:2,denominator:1};
 assert.equal(reviewBar({...id,corporateActions:{splits:{split}}},raw).high,445);
});
test('Nasdaq correction changes price-only replay, retaining the original source',()=>{
 const entry={market:'US',ticker:'SPCX',currency:'USD',modelCutoff:'2026-06-16'};
 const raw={date:'2026-06-16',open:200.50999450683594,high:225.63999938964844,low:199.97999572753906,rawClose:211.38999938964844,volume:195401600,complete:true};
 const result=simulationHistory(entry,{metadata:{...entry,provider:'yahoo'},rows:[prev,raw]});
 assert.equal(result.bars[1].rawClose,201.80);
 assert.equal(result.bars[1].low,195.13);
 assert.equal(result.bars[1].volume,322149300);
 assert.equal(result.bars[1].adjustedClose,null);
 assert.equal(result.reviews[0].original.rawClose,raw.rawClose);
});
test('a price mark without trading volume does not fill a paper order',()=>{
 for(const volume of [null,undefined,0,1]){
  const result=advance(account,prev,{...bar,volume},order());
  assert.equal(result.event.fill,undefined);
  assert.deepEqual(result.account,account);
 }
});

test('loss examples exclude overlapping returns, preserve boundary closes and retain full sample statistics',()=>{
 const asset={...a,weight:100,bars:[100,90,50,49,50,40,35].map(row)};
 const {distribution:d}=stressStudy([asset],6,2);
 assert.equal(d.count,5);
 assert.equal(d.losses,4);
 assert.deepEqual(d.episodes.map(w=>w.end),[2,6]);
 close(d.median,-.3);
 const selected=stressStudy([asset],6,2,6);
 assert.deepEqual(selected.distribution,d);
 close(selected.change,d.episodes[1].change);
 assert.equal(selected.worstEnd,2);
 const adjacent=stressStudy([{...asset,bars:[100,50,25,12.5,6.25].map(row)}],4,1);
 assert.deepEqual(adjacent.distribution.episodes.map(w=>w.start),[0,1,2]);
 close(adjacent.distribution.median,-.5);
});
test('positive windows have a median but no fabricated loss episodes',()=>{
 const asset={...a,weight:100,bars:[100,100,120].map(row)};
 const {distribution:d}=stressStudy([asset],2,1);
 assert.equal(d.losses,0);
 assert.deepEqual(d.episodes,[]);
 close(d.median,.1);
 assert.equal(stressStudy([asset],2,2).distribution.count,1);
});

test('IDX positions, fraction buttons and orders use 100 shares per lot',()=>{
 const a=paperAccount(39999,10,'IDX');
 const held=investedStart(a,prev);
 assert.equal(held.shares,300);
 assert.equal(held.cash,9999);
 assert.equal(orderShares(a,'Buy',100,.5),100);
 assert.equal(orderShares(a,'Buy',100),300);
 assert.equal(orderShares(held,'Sell',100,.5),100);
 assert.equal(orderShares(held,'Sell',100),300);
 for(const side of ['Buy','Sell'])for(const type of ['Market','Limit','Stop']){
  assert.throws(()=>advance(held,prev,bar,order(type,101,side,101)),/multiple of 100/);
 }
 assert.throws(()=>investedStart(paperAccount(9999,0,'IDX'),prev),/100/);
 assert.equal(investedStart(paperAccount(10000,10,'IDX'),prev).shares,100);
 assert.throws(()=>paperAccount(1000,0,'other'),/unsupported/);
 assert.equal(orderShares(account,'Buy',100),9);
});
test('IDX exact fee boundary and an adverse next open do not overdraw cash',()=>{
 const a=paperAccount(10010,10,'IDX');
 assert.equal(orderShares(a,'Buy',100),100);
 assert.equal(orderShares({...a,cash:10009},'Buy',100),0);
 const buy=order('Market',null,'Buy',100);
 const gap=advance(a,prev,bar,buy);
 assert.equal(gap.event.status,'Insufficient cash');
 assert.deepEqual(gap.account,a);
 const filled=advance(a,prev,{...bar,open:100},buy);
 assert.equal(filled.account.cash,0);
 assert.equal(filled.account.fees,10);
 assert.equal(filled.account.equity,10500);
 const sold=advance(filled.account,bar,row(110,2),order('Market',null,'Sell',100));
 assert.equal(sold.account.cash,10989);
 assert.equal(sold.account.fees,21);
 assert.equal(sold.account.shares,0);
});
test('dated short replay needs two valid sessions before a single missing final close',()=>{
 const last={...row(103,2),rawClose:null};
 const entry={market:'US',ticker:'NEW',currency:'USD',modelCutoff:null,modelObservations:0,rows:3,latestCompletedUsable:false,latestCompleted:last.date,lastUsableClose:bar.date};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,bar,last]};
 const replay=simulationHistory(entry,source,prev.date);
 assert.deepEqual(replay.bars,[prev,bar]);
 assert.equal(replay.short,true);
 assert.deepEqual(replay.excluded,{date:last.date,through:bar.date,reason:'Closing price unavailable'});
 for(const start of [null,'','2024-12-31',bar.date,last.date])assert.throws(()=>simulationHistory(entry,source,start),/Missing or nonpositive/);
 assert.throws(()=>simulationHistory(entry,{...source,rows:[prev,{...bar,rawClose:null},last]},prev.date));
 assert.throws(()=>simulationHistory({...entry,lastUsableClose:prev.date},source,prev.date));
 assert.throws(()=>historyBars(entry,source),/no published model cutoff/);
});
test('missing short-history close identifies its date instead of falling back to a stale close',()=>{
 const entry={market:'IDX',ticker:'NEW',currency:'IDR',modelCutoff:null,modelObservations:0,rows:2,latestCompletedUsable:false,latestCompleted:bar.date,lastUsableClose:prev.date};
 const source={metadata:{...entry,provider:'yahoo'},rows:[prev,{...bar,rawClose:null}]};
 assert.throws(()=>simulationHistory(entry,source),/Unavailable · NEW · 2025-01-02 · Missing or nonpositive closing price/);
});

test('extra execution cost is debited on both fills at unchanged source prices',()=>{
 const acct=paperAccount(10015,10,'IDX',5);
 assert.equal(orderShares(acct,'Buy',100),100);
 assert.equal(orderShares({...acct,cash:10014},'Buy',100),0);
 const buy=advance(acct,prev,{...bar,open:100},order('Market',null,'Buy',100));
 assert.equal(buy.event.fill,100);
 close(buy.account.cash,0);
 const sale=advance(buy.account,bar,row(110,2),order('Market',null,'Sell',100));
 close(sale.account.friction,10.5);
 close(sale.account.fees,21);
 close(sale.account.equity,acct.capital+1000-31.5);
 for(const v of [-1,NaN,9990])assert.throws(()=>paperAccount(10015,10,'IDX',v));
});
test('stress compares drifting equal weights over the exact same dates',()=>{
 const s=stressStudy([{...a,weight:80},{...b,weight:20}],3,1,2);
 close(s.equalChange,90/150-1);
 close(s.change,96/180-1);
 assert.equal(s.distribution.tailCount,1);
 close(s.distribution.tailMean,s.worst);
});
test('worst five percent uses whole observed windows and rounds up',()=>{
 const bars=Array.from({length:22},(_,i)=>({...row(i===0?100:i===1?80:40,0),date:'2025-02-'+String(i+1).padStart(2,'0')}));
 const s=stressStudy([{...a,weight:100,bars}],21,1);
 assert.equal(s.distribution.tailCount,2);
 close(s.distribution.tailMean,-.35);
});

import {sessionStudy} from '../simulator-math.js';
const weekBars=()=>[3,6,7,8,9,10,13,14,15,16,17].map(d=>({...row(100,0),date:'2025-01-'+String(d).padStart(2,'0'),high:110,low:90}));
test('daily splits use the next open to close and never cross the sample boundary',()=>{
 const a=weekBars(),b=weekBars();
 a[2].high=111;b[2].low=89;a[3].rawClose=105;
 a[7].high=113;
 const {early,late}=sessionStudy([a,b]);
 assert.equal(early.rows[0].count,7);
 assert.equal(late.rows[0].count,3);
 assert.equal(early.rows[6].count,1);
 close(early.rows[6].mean,.05);
 assert.deepEqual(early.rows[6],early.rows[7]);
 assert.equal(late.rows[6].mean,null);
 assert.equal(early.rows[3].up,1);
 a[8].rawClose=91;
 assert.deepEqual(sessionStudy([a,b]).early,early);
});
test('skip gaps, simultaneous breaks and misaligned series',()=>{
 const a=weekBars(),b=weekBars();
 a[2].high=b[2].high=115;
 a[3].low=80;
 assert.equal(sessionStudy([a,b]).early.rows[6].count,0);
 a.splice(2,1);b.splice(2,1);
 assert.equal(sessionStudy([a,b]).early.rows[7].count,0);
 assert.equal(sessionStudy([a]).early.rows[6].mean,null);
 assert.throws(()=>sessionStudy([a,b.slice(1)]),/matching/);
});
test('pair correlation is partition-specific and unavailable for constant returns',()=>{
 const a=weekBars(),b=weekBars();
 assert.equal(sessionStudy([a,b]).early.correlation,null);
 a[1].rawClose=101;b[1].rawClose=99;
 a[9].rawClose=101;b[9].rawClose=102;
 const result=sessionStudy([a,b]);
 close(result.early.correlation,-1);
 close(result.late.correlation,1);
});
