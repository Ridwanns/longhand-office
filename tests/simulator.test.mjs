import test from 'node:test';
import assert from 'node:assert/strict';
import {barIssue,historyBars,paperAccount,investedStart,advance,stressStudy,entryStudy} from '../simulator-math.js';

const row=(rawClose,i)=>({date:'2025-01-0'+(i+1),open:rawClose,low:rawClose,high:rawClose,rawClose,complete:true});
const prev=row(100,0),bar={...row(105,1),open:102,low:95,high:108};
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' vs '+expected);
const account=paperAccount(1000,10);
const order=(type='Market',price=null,side='Buy',qty=2)=>({side,type,price,qty});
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
