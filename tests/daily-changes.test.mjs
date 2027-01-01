import test from 'node:test';
import assert from 'node:assert/strict';
import {attachPrevious,dailyChanges,previousDate} from '../daily-changes.js';
import {percentiles} from '../scripts/stock-metrics.mjs';
import {localScan} from '../scripts/market-scan.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dates=['2026-12-29','2026-12-30','2026-12-31','2027-01-04','2027-01-05'];
function group(market,day,values){
 const history=dates.slice(0,day+1).map((date,i)=>({date,close:100+i}));
 const rows=Object.entries(values).map(([ticker,value])=>({
  ticker,day:0,yieldRank:value,profitRank:value,
  windows:[5,20,60].map(()=>({expanded:value,momentum:value,stability:value,risk:25,signal:0,turn:0}))
 }));
 const full=rows.filter(r=>r.yieldRank!==null).length;
 return {market,index:market==='US'?'^GSPC':'^JKSE',currency:market==='US'?'USD':'IDR',
  history,breadth:{date:dates[day],reference:dates[day-1],universe:rows.length},
  financials:{version:1,checked:rows.length,full:[full,full,full]},rows};
}

test('First publication shows observed moves and breakouts with no invented prior scores',()=>{
 const g=group('US',2,{AAPL:55,MSFT:null,NVDA:0});
 g.rows[0].day=3.5;
 Object.assign(g.rows[0].windows[1],{signal:1,turn:1});
 Object.assign(g.rows[1].windows[1],{signal:-1,turn:-1});
 g.rows[2].windows[2]=null;
 g.rows[2].day=null;
 const changes=dailyChanges(g,1);
 assert.deepEqual(changes.get('AAPL'),{
  score:55,previous:null,delta:null,rank:100,previousRank:null,entered:false,exited:false,
  high:true,low:false,turnedUp:true,turnedDown:false,day:3.5,risk:25
 });
 assert.equal(changes.get('MSFT').low,true);
 assert.equal(changes.get('MSFT').turnedDown,true);
 assert.equal(changes.get('MSFT').day,0);
 assert.equal(changes.get('NVDA').rank,0);
 const gap=dailyChanges(g,2).get('NVDA');
 assert.equal(gap.day,null);
 assert.equal(gap.risk,null);
 assert.equal(gap.high,false);
 assert.equal(gap.score,null);
 assert.equal(previousDate(attachPrevious(g)),null);
 assert.throws(()=>dailyChanges(g,3),RangeError);
});

test('Local server retains only eligible prior sessions after restart and ignores a regressed publication',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'office-scan-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const build=async (n,{previous})=>({version:1,groups:[
  attachPrevious(group('US',n,{AAPL:30+n,MSFT:60}),previous?.[0]),
  attachPrevious(group('IDX',Math.max(1,n-1),{BBCA:50,TLKM:75}),previous?.[1])
 ]});
 const load=async n=>JSON.parse(await localScan(n,dir,build)).groups;
 assert.deepEqual((await load(2)).map(previousDate),[null,null]);
 assert.deepEqual((await load(3)).map(previousDate),[dates[2],dates[1]]);
 await load(1);
 const repeated=await load(3);
 assert.equal(dailyChanges(repeated[0],1).get('AAPL').delta,1);
 assert.equal(dailyChanges(repeated[1],1).get('BBCA').delta,0);
 assert.deepEqual((await load(4)).map(previousDate),[dates[3],dates[2]]);
});

test('Previous published session survives a holiday, repeated scans and rollover without a recursive archive',()=>{
 const old=group('US',2,{'WFC-PC':0,AAPL:77.84,MSFT:40.15});
 const first=group('US',3,{MSFT:82.86,AAPL:50.01,'WFC-PC':0});
 const before=structuredClone(old);
 attachPrevious(first,old);
 assert.deepEqual(old,before);
 assert.equal(previousDate(first),'2026-12-31');
 const changes=dailyChanges(first,1);
 assert.equal(changes.get('MSFT').delta,42.71);
 assert.equal(changes.get('MSFT').entered,true);
 assert.equal(changes.get('AAPL').exited,true);
 assert.equal(changes.get('AAPL').delta,-27.83);
 assert.equal(changes.get('WFC-PC').delta,0);
 first.previous.extra='unrelated';
 const refreshed=attachPrevious(group('US',3,{MSFT:86,AAPL:52,'WFC-PC':0}),first);
 assert.equal(dailyChanges(refreshed,1).get('MSFT').previous,40.15);
 assert.equal('extra' in refreshed.previous,false);
 assert.notEqual(refreshed.previous.rows[0],first.previous.rows[0]);
 const next=attachPrevious(group('US',4,{AAPL:61,MSFT:85,'WFC-PC':0}),refreshed);
 assert.equal(previousDate(next),'2027-01-04');
 assert.equal(dailyChanges(next,0).get('MSFT').delta,-1);
 assert.equal('previous' in next.previous,false);
});

test('IDX keeps the prior market denominator when constituents change and ignores missing comparisons',()=>{
 const prior=group('IDX',1,{BBCA:75,TLKM:99,BBRI:25,ASII:null,ANTM:40});
 const today=group('IDX',2,{BBCA:77,BBRI:27,ASII:70,ADRO:79,ANTM:null});
 const c=dailyChanges(attachPrevious(today,prior),2);
 assert.equal(previousDate(today),'2026-12-30');
 assert.equal(c.get('BBCA').previousRank,66.67);
 assert.equal(c.get('BBCA').rank,66.67);
 assert.equal(c.get('ADRO').rank,100);
 assert.equal(c.get('ADRO').entered,false);
 assert.equal(c.get('ASII').delta,null);
 assert.equal(c.get('ANTM').score,null);
 assert.equal(c.get('ANTM').previous,40);
 assert.equal(c.get('ANTM').exited,false);
 assert.equal(c.has('TLKM'),false);
});

test('Ranks match scorecard ties and require at least two observations, including at the 90th percentile',()=>{
 const values=[10,17,25,25,31,31,48,52,66,75,92,null];
 const listing=Object.fromEntries(values.map((x,i)=>[String.fromCharCode(65+i),x]));
 const g=group('US',3,listing);
 const prev=group('US',2,{...listing,I:75,J:66});
 const changes=dailyChanges(attachPrevious(g,prev),1);
 assert.deepEqual([...changes.values()].map(x=>x.rank),percentiles(values,x=>x));
 assert.equal(changes.get('J').rank,90);
 assert.equal(changes.get('J').entered,true);
 assert.equal(changes.get('I').exited,true);
 assert.equal(changes.get('K').entered,false);
 const solo=group('US',3,{AAPL:55,MSFT:null});
 const only=dailyChanges(attachPrevious(solo,group('US',2,{AAPL:54,MSFT:22})),0).get('AAPL');
 assert.equal(only.delta,1);
 assert.equal(only.rank,null);
 assert.equal(only.exited,false);
});

test('Every comparison uses the selected horizon and preserves genuine zeroes',()=>{
 const prior=group('IDX',1,{BBCA:50,ASII:10}),now=group('IDX',2,{BBCA:40,ASII:10});
 prior.rows[0].windows[0]=null;
 prior.financials.full[0]--;
 Object.assign(prior.rows[0].windows[2],{momentum:0,stability:0,expanded:25});
 attachPrevious(now,prior);
 assert.deepEqual([0,1,2].map(i=>dailyChanges(now,i).get('BBCA').delta),[null,-10,15]);
 assert.equal(dailyChanges(now,2).get('ASII').delta,0);
});

test('Different markets, wrong dates, invalid inputs and incomplete cached universes cannot supply scores',()=>{
 const today=()=>group('US',3,{AAPL:60,MSFT:40});
 const prior=()=>group('US',2,{AAPL:45,MSFT:51});
 const stale=group('US',1,{AAPL:40,MSFT:55});
 const future=group('US',4,{AAPL:68,MSFT:35});
 const idx=group('IDX',2,{AAPL:40,MSFT:55});
 for(const source of [null,stale,future,idx,today(),{...prior(),currency:'IDR'},{...prior(),index:'^JKSE'}]){
  assert.equal(previousDate(attachPrevious(today(),source)),null);
 }
 for(const alter of [
  p=>p.rows[0].windows[0].expanded=77,
  p=>p.rows[0].ticker='MSFT',
  p=>p.rows[1].ticker='NVDA',
  p=>p.rows[0].windows=null,
  p=>p.breadth.date=dates[1],
  p=>p.history.at(-1).date=dates[3],
  p=>p.financials.full[0]--,
  p=>p.rows.pop()
 ]){
  const p=prior();alter(p);
  assert.equal(previousDate(attachPrevious(today(),p)),null);
 }
 for(const alter of [
  p=>p.rows.pop(),p=>p.rows[0][1]='54',p=>p.rows[0][2]=101,p=>p.rows[0][3]=-1,
  p=>p.rows[0][0]='<tag>',p=>p.full[1]++,p=>p.date=dates[1],p=>p.index='^JKSE',p=>p.version=2
 ]){
  const cached=attachPrevious(today(),prior());
  alter(cached.previous);
  assert.equal(previousDate(cached),null);
  assert.equal(dailyChanges(cached,1).get('AAPL').previous,null);
  assert.equal(attachPrevious(today(),cached).previous,null);
 }
});
