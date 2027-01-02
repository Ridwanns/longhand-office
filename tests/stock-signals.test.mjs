import assert from 'node:assert/strict';
import test from 'node:test';
import {signalFor,prepareSignals,consensus,pulse,signalModels} from '../signal-math.js';
import {qualifies,modelCounts} from '../market-models.js';
import {attachRelativeVolume} from '../scripts/market-scan.mjs';
import {screenRows,screenDefaults,cleanScreen} from '../smart-screener.js';
import {observeScreen,changesFor} from '../strategy-book.js';

const row=(ticker,change,sector='Energy')=>({ticker,sector,returns:[[change,change-1]],path:[100,99,98,95,96,98,102],
 windows:[{signal:1,momentum:75,stability:75}],activity:{points:60},finance:{yield:3},yieldRank:75,profitRank:65,rvol:1.5});
const group=rows=>({market:'US',breadth:{date:'2026-12-30'},rows,history:[100,100,100,100,100,100,101].map(close=>({close}))});
test('five-factor scores require every rank and retain zero as a measurement',()=>{
 const r=row('AAA',5);
 assert.equal(consensus(r,0).score,70);
 r.yieldRank=0;assert.equal(consensus(r,0).score,55);
 r.yieldRank=null;assert.equal(consensus(r,0).score,null);
 assert.equal(consensus(row('BBB',1),1).score,null);
});
test('sector rank uses average ties and excludes the target from its peer return',()=>{
 const rows=[row('AAA',-2),row('BBB',3),row('CCC',3),row('DDD',4,'Bank'),row('EEE',7,null),row('FFF',0)];
 rows[5].returns=[null];rows[5].windows=[null];
 const g=group(rows);prepareSignals(g,0);
 const signals=rows.map(r=>signalFor(r,0));
 assert.deepEqual(signals.map(s=>s.peer),[0,75,75,undefined,undefined,undefined]);
 assert.equal(signals[1].peerGap,2.5);assert.equal(signals[0].peerGap,-5);assert.equal(signals[0].others,2);
 assert.equal(signalFor(rows[1],1).peer,undefined);
 assert.equal(prepareSignals(g,0).peer,3);
});
test('radar compares non-overlapping three-session price and index intervals and needs measured volume',()=>{
 const g=group([row('AAA',5),row('BBB',3),row('CCC',2),row('DDD',1)]);
 g.rows[1].rvol=0;delete g.rows[2].rvol;g.rows[3].path.shift();
 const a=pulse(g.rows[0].path,g.history);
 assert.equal(a.recent,7.3684211);assert.equal(a.earlier,-5);assert.equal(a.relative,6.3684211);assert.equal(a.before,-5);
 assert.equal(a.acceleration,11.3684211);
 prepareSignals(g,0);
 assert.deepEqual(g.rows.map(r=>signalFor(r,0).radar),[4,3,null,null]);
 assert.equal(signalFor(g.rows[2],0).surge,null);
 assert.equal(signalFor(g.rows[1],0).surge,false);
});
test('same-session volume joins on exchange and exact ticker only, excluding stale, duplicate and invalid data',()=>{
 const g=group(['AAA','BBB','CCC','DDD','EEE'].map(t=>row(t,0)));
 g.rows.forEach(r=>delete r.rvol);
 const item=ticker=>({key:'US:'+ticker,ticker,market:'US',date:g.breadth.date,volume:300,rvol:1.5});
 const feed={schema:5,published:'2026-12-31T04:00:00Z',dates:{US:g.breadth.date},rows:[item('AAA'),item('BBB'),item('BBB'),
  {...item('CCC'),date:'2026-12-29'},{...item('DDD'),rvol:-1},{...item('EEE'),market:'IDX',key:'IDX:EEE'}]};
 attachRelativeVolume(g,{...feed,dates:{US:'2026-12-29'}});assert.ok(g.rows.every(r=>r.rvol===undefined));
 attachRelativeVolume(g,feed);assert.deepEqual(g.rows.map(r=>r.rvol),[1.5,undefined,undefined,undefined,undefined]);
});
test('new presets intersect custom rules, survive validation and retain exchange peers',()=>{
 const a=row('AAA',5),b=row('BBB',-2),g=group([a,b]),state={byTicker:new Map()};
 modelCounts(g,0);
 for(const key of Object.keys(signalModels)){
  const rules=screenDefaults(key);
  assert.equal(cleanScreen(rules,0).rules.model,key);
  assert.equal(qualifies(key,a,0),key!=='recovery');
  assert.equal(qualifies(key,a,1),false);
  assert.deepEqual(screenRows([a,b],state,{...rules,riskMax:'10'},0),[]);
 }
 assert.ok(qualifies('recovery',b,0));
 assert.deepEqual(screenRows([a],state,screenDefaults('outperform'),0),[a]);
 assert.equal(signalFor(a,0).peer,100);
});
test('loss of all sector ranks pauses a saved screen without manufacturing exits',()=>{
 const g=group([row('AAA',5),row('BBB',-2)]),screen={rules:screenDefaults('outperform'),i:0};
 observeScreen(screen,g,{byTicker:new Map(),coverage:prepareSignals(g,0)});
 assert.deepEqual(screen.last.tickers,['AAA']);
 const next=group([row('AAA',5)]);next.breadth.date='2026-12-31';
 observeScreen(screen,next,{byTicker:new Map(),coverage:prepareSignals(next,0)});
 assert.ok(screen.pending);assert.deepEqual(changesFor(screen).left,[]);
});
