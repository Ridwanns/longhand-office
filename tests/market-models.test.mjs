import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,marketRegime,volatility,heatGroups,colourScale,models,qualifies,modelCounts} from '../market-models.js';
import {mapRows} from '../market-insights.js';
import {changesFor,observeScreen} from '../strategy-book.js';
import {screenDefaults,cleanScreen,screenRows,screenUnavailable} from '../smart-screener.js';

const stock=()=>({ticker:'ABC',sector:'Technology',finance:{yield:4},pe:25,profitRank:65,
 activity:{points:60,relative:0.1},returns:[[1,-1],[-1,1],null],
 windows:[{expanded:70,score:65,stability:75,price:65,risk:25,momentum:75},null,null]});
test('the four presets use inclusive rank cutoffs, require complete inputs and respect the selected window',()=>{
 const r=stock(),c={rows:[r]};
 assert.deepEqual(modelCounts(c,0),{balanced:1,agreement:1,defensive:1,confirmed:1,allround:0,early:0,qualitybreak:0,recovery:0,outperform:0,resilient:0});
 for(const k of Object.keys(models).filter(k=>!models[k].needs)){
  assert.ok(qualifies(k,r,0));
  assert.equal(qualifies(k,r,1),false);
  assert.equal(qualifies(k,r,2),false);
  assert.equal(qualifies(k,{...r,activity:null,finance:null},0),false);
 }
 const w=r.windows[0];
 w.risk=50;r.profitRank=60;
 assert.ok(qualifies('balanced',r,0));assert.ok(!qualifies('defensive',r,0));
 w.risk=null;
 assert.ok(!qualifies('balanced',r,0)&&!qualifies('agreement',r,0));
 w.risk=50;w.expanded=65;
 assert.ok(qualifies('agreement',r,0)&&!qualifies('balanced',r,0));
 r.pe=null;assert.ok(!qualifies('agreement',r,0));
 r.profitRank=65;w.expanded=60;assert.ok(qualifies('defensive',r,0));
 r.finance.yield=0;assert.ok(!qualifies('defensive',r,0));
 r.activity.relative=0;assert.ok(!qualifies('confirmed',r,0));
 r.activity.relative=1;r.returns[0][0]=0;assert.ok(!qualifies('confirmed',r,0));
});
test('custom rules intersect model matches, legacy rules survive and unknown models fail closed',()=>{
 const r=stock(),rules=screenDefaults('agreement');
 assert.deepEqual(cleanScreen(rules,0).rules,rules);
 assert.deepEqual(screenRows([r],{byTicker:new Map()},rules,0),[r]);
 assert.deepEqual(screenRows([r],{},{...rules,sector:'Other'},0),[]);
 assert.equal(cleanScreen({...rules,model:'unrecognised'},0),null);
 delete rules.model;
 assert.deepEqual(cleanScreen(rules,1).rules,screenDefaults());
 const state={coverage:{yield:3,pe:0,risk:2,activity:0}};
 assert.match(screenUnavailable(state,screenDefaults('agreement')),/unavailable/);
 assert.match(screenUnavailable(state,screenDefaults('confirmed')),/unavailable/);
 assert.equal(screenUnavailable(state,screenDefaults('balanced')),'');
});
test('missing market-wide inputs pause model alerts without creating false exits',()=>{
 const s={rules:screenDefaults('agreement'),i:0},g={rows:[stock()],breadth:{date:'2026-12-28'}};
 const state={byTicker:new Map(),coverage:{yield:1,pe:1}};
 observeScreen(s,g,state);
 assert.deepEqual(s.last.tickers,['ABC']);
 g.breadth.date='2026-12-29';state.coverage.pe=0;g.rows[0].windows[0].score=null;
 observeScreen(s,g,state);
 assert.ok(s.pending);assert.deepEqual(changesFor(s).left,[]);
 assert.equal(s.last.date,'2026-12-28');
 g.breadth.date='2026-12-30';state.coverage.pe=1;g.rows[0].windows[0].score=64;
 observeScreen(s,g,state);
 assert.deepEqual(changesFor(s).left,['ABC']);
});
test('trend requires matched coverage, absolute index move and breadth including unchanged stocks',()=>{
 assert.equal(classify(1,1,4,100,0,100,100),'Sideways');
 assert.equal(classify(1.01,1,4,44,1,80,100),'Bullish');
 assert.equal(classify(-1.01,1,4,1,44,80,100),'Bearish');
 assert.equal(classify(-1.01,1,4,1,43,80,100),'Mixed');
 assert.equal(classify(10,1,4,79,0,79,100),'Insufficient data');
 assert.equal(classify(null,null,5,0,0,0,0),'Insufficient data');
});
test('daily sample volatility uses simple percent returns and non-overlapping 5 and 20 session intervals',()=>{
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
 near(volatility([100,110,99]),Math.sqrt(200));
 assert.equal(volatility([1,2]),null);
 assert.equal(volatility([2,0,2]),null);
 const history=[{close:100}];
 for(let j=0;j<25;j++)history.push({close:history.at(-1).close*(1+(j<20?(j%2?-.01:.01):[.03,-.03,0,.03,-.03][j-20]))});
 const rows=[stock(),{returns:[[0,0],null,null]},{returns:[[-1,0],null,null]}];
 const result=marketRegime({history,rows});
 near(result.recent,3);near(result.previous,Math.sqrt(20/19));
 assert.equal(result.stress,'High volatility');
 assert.equal(result.periods[0].flat,1);near(result.periods[0].breadth,100/3);
 assert.equal(result.periods[1].trend,'Insufficient data');
 assert.equal(result.periods[2].change,null);
 assert.equal(marketRegime({history:history.slice(1),rows}).ratio,null);
 assert.equal(marketRegime({history:history.map(()=>({close:1})),rows}).stress,'Volatility unavailable');
});
test('heatmap uses medians for valuations, equal-weight returns, and no imputation for missing stocks',()=>{
 const rows=[2,0,100,null].map((v,i)=>({...stock(),ticker:'A'+i,returns:[v===null?null:[v,0]],finance:{yield:v},pe:v||null}));
 rows.push({...stock(),sector:null,returns:[null],pe:null,finance:null});
 const [sector,other]=heatGroups(rows,0,'change');
 assert.equal(sector.value,34);assert.equal(sector.n,3);assert.equal(sector.rows.length,4);
 assert.equal(other.value,null);assert.equal(other.name,'missing');
 assert.equal(heatGroups(rows,0,'yield')[0].value,2);
 assert.equal(heatGroups(rows,0,'pe')[0].value,51);
 assert.deepEqual(mapRows(rows,0,{sector:'Technology',asc:true,key:'change'}).map(r=>r.ticker),['A1','A0','A2','A3']);
 assert.equal(colourScale([7,7],'pe').bucket(7),0);
 assert.equal(colourScale([7,7],'pe').bucket(null),'none');
 assert.ok(colourScale([70],'risk').bucket(70)<0);
 assert.ok(colourScale([-.01,100],'change').bucket(-.01)<0);
 assert.equal(colourScale([1,2,3,4,5,6,7,8,9,1000],'change').limit,9);
});
