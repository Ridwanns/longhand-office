import test from 'node:test';
import assert from 'node:assert/strict';
import {riskStats,riskControl,backtest,forecasts,indicators,sessions,monthly,weekly} from '../trading-math.js';

const sample=(count=650)=>Array.from({length:count},(_,i)=>{
 const close=100+Math.sin(i*.07)*8+Math.sin(i*.37)+i*.025;
 return {date:new Date(Date.UTC(2022,0,3+i)).toISOString().slice(0,10),close,adjusted:close,high:close+1,low:close-1,open:close-.5,volume:i};
});
test('The chart respects identity, completed sessions, cutoff and absent OHLC',()=>{
 const metadata={market:'US',ticker:'TEST',currency:'USD'},entry={...metadata,modelCutoff:'2022-01-04'};
 const rows=sample(4).map(r=>({...r,rawClose:r.close,adjustedClose:r.close,complete:true}));
 rows[0].open=null;rows[1].complete=false;entry.modelCutoff=rows[0].date;
 const bars=sessions({metadata,rows},entry);
 assert.equal(bars.length,1);assert.equal(bars[0].high,null);
 assert.throws(()=>sessions({metadata,rows},{...entry,ticker:'WRONG'}),/identity/);
 rows[1].complete=true;entry.modelCutoff=rows[1].date;
 assert.throws(()=>sessions({metadata,rows:[rows[0],...rows]},entry),/order/);
});
test('Weekly prices and volume use constituent observations only',()=>{
 const data=sample(11),weeks=weekly(data);
 assert.equal(weeks.length,2);
 assert.equal(weeks[0].open,data[0].open);assert.equal(weeks[0].high,Math.max(...data.slice(0,7).map(x=>x.high)));
 assert.equal(weeks[0].close,data[6].close);assert.equal(weeks[0].volume,21);
 data[3].volume=null;assert.equal(weekly(data)[0].volume,null);
});
test('Wilder indicators, EMA seed, bands and MACD match a linear path',()=>{
 const bars=sample(62).map((b,i)=>({...b,close:i+1,high:i+2,low:i}));
 const out=indicators(bars),last=out.at(-1);
 assert.equal(out[13].rsi,null);assert.equal(out[14].rsi,100);
 assert.equal(last.atr,2);assert.equal(out[19].short,10.5);
 assert.equal(last.macd,7);assert.equal(last.signal,7);assert.equal(last.hist,0);
 assert.equal(last.upper,52.5+2*Math.sqrt(33.25));
 assert.equal(indicators(bars.map(b=>({...b,close:5}))).at(-1).rsi,50);
});
test('Rolling ridge and displayed indicators are invariant to future shocks',()=>{
 const a=sample(),b=a.map((bar,i)=>i<497?bar:{...bar,adjusted:bar.adjusted*3,close:bar.close*2});
 const signals=forecasts(a);
 assert.deepEqual(signals.slice(0,497),forecasts(b).slice(0,497));
 assert.deepEqual(indicators(a).slice(0,497),indicators(b).slice(0,497));
 assert.equal(signals[319],null);assert.equal(signals[339].trainedThrough,a[320].date);
 assert.equal(signals[340].trainedThrough,a[340].date);
 assert.ok(signals.slice(320).every(s=>Number.isFinite(s.ridge)));
});
test('Signals trade one session later, never on the observation close',()=>{
 const a=sample(400),s=a.map((_,i)=>({trend:i===330,ridge:0}));
 const result=backtest(a,s,'trend',5,5);
 assert.deepEqual(result.events.map(x=>x.index),[331,332]);
 assert.ok(Math.abs(result.net-(a[332].adjusted/a[331].adjusted*.999/1.001-1))<1e-12);
 assert.ok(Math.abs(result.stress-(a[332].adjusted/a[331].adjusted*.998/1.002-1))<1e-12);
 assert.equal(result.trades,1);
 assert.equal(backtest(a,s,'blend',0,0).net,0);
});
test('Continuous exposure reconciles with benchmark after both legs and doubled costs',()=>{
 const a=sample(),s=a.map(()=>({trend:true,ridge:.03})),r=backtest(a,s,'blend',8,7);
 assert.equal(r.exposure,1);assert.equal(r.path.length,253);
 assert.ok(Math.abs(r.hold-r.net)<1e-12);
 assert.ok(r.stress<r.net&&r.drawdown<0);
 const idle=backtest(a,s,'ridge',200,100);
 assert.equal(idle.net,0);assert.equal(idle.sharpe,null);
});
test('Invalid costs, missing adjusted data and short samples do not produce a backtest',()=>{
 const a=sample();
 assert.throws(()=>backtest(a,forecasts(a),'trend',-1,0),/cost/);
 assert.throws(()=>forecasts(a.slice(0,381)),/382/);
 a[420].adjusted=null;assert.throws(()=>forecasts(a),/adjusted/);
});

test('Monthly OHLC respects year boundaries and missing volume',()=>{
 const bars=sample(400),months=monthly(bars);
 assert.equal(months.length,14);
 assert.equal(months[0].date,'2022-01-31');assert.equal(months[0].volume,406);
 assert.equal(months[1].open,bars[29].open);
 bars[60].open=bars[60].volume=null;
 const bad=monthly(bars)[2];assert.equal(bad.high,null);assert.equal(bad.volume,null);
});
test('Channel, momentum and volume indicators on a rising market',()=>{
 const bars=sample(220).map((b,i)=>({...b,close:i+1,high:i+2,low:i,volume:2}));
 const study=indicators(bars,5,10),r=study.at(-1);
 assert.equal(study[4].short,3);assert.equal(study[8].long,null);
 assert.equal(r.sma50,195.5);assert.equal(r.sma200,120.5);
 assert.equal(r.channelLow,200);assert.equal(r.channelHigh,221);
 assert.equal(r.vwma,210.5);assert.equal(r.kcHigh,214.5);
 assert.equal(r.stoch,100*14/15);assert.equal(r.d,r.stoch);
 assert.equal(r.cci,9.5/.075);assert.equal(r.adx,100);assert.equal(r.mfi,100);
 assert.equal(r.obv,438);assert.equal(r.roc,100*(220/208-1));
 bars[208].volume=null;bars[212].high=null;
 const broken=indicators(bars).at(-1);
 for(const k of ['vwma','mfi','obv','cci','stoch','d','adx','channelHigh','kcLow'])assert.equal(broken[k],null,k);
 assert.throws(()=>indicators(bars,1),/EMA/);
});
test('Fractional weights pay costs on traded capital and skip small changes',()=>{
 const bars=sample(400).map(b=>({...b,adjusted:100}));
 const s=bars.map((_,i)=>({riskWeight:i<330?.5:.57,momentum:1}));
 const r=backtest(bars,s,'managed',5,5);
 assert.deepEqual(r.events.map(x=>x.weight),[.5,0]);
 assert.ok(Math.abs(r.net-(.9995/1.0005-1))<1e-12);
 assert.ok(Math.abs(r.turnover-(.5/1.0005+.5))<1e-12);
 assert.equal(r.exposure,.5);
 s[340].riskWeight=2;assert.throws(()=>backtest(bars,s,'managed',0,0),/allocation/);
});
test('Channel excludes the current close, and risk sizing never borrows',()=>{
 const bars=sample(400).map((r,i)=>({...r,adjusted:i===335?102:i===345?97:100}));
 const signals=forecasts(bars);
 assert.equal(signals[334].breakout,false);
 assert.equal(signals[335].breakout,true);assert.equal(signals[344].breakout,true);
 assert.equal(signals[345].breakout,false);
 assert.equal(signals[335].momentum,1);
 for(const r of signals.slice(320)){
  assert.ok(Number.isFinite(r.five)&&Number.isFinite(r.twenty));
  assert.ok(r.riskWeight>0&&r.riskWeight<=1);
 }
 assert.deepEqual(backtest(bars,signals,'breakout',0,0).events.map(e=>e.index),[336,346]);
});
test('Both ridge horizons must independently clear trading costs',()=>{
 const bars=sample(400),s=bars.map((_,i)=>({riskWeight:.6,five:i>=340?.003:0,twenty:i<=340?.004:.002}));
 const r=backtest(bars,s,'consensus',5,5);
 assert.deepEqual(r.events.map(e=>[e.index,e.weight]),[[341,.6],[342,0]]);
 assert.equal(backtest(bars,s,'consensus',10,10).trades,0);
 assert.ok(Math.abs(r.net-((1+.6*(bars[342].adjusted/bars[341].adjusted-1)*.999-.0006)/1.0006-1))<1e-12);
});

const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-10,`${x} differs from ${y}`);
test('Quant indicators respect window boundaries and interval units',()=>{
 const bars=sample(65).map((r,i)=>({...r,close:100-i,volume:100}));
 bars[64].volume=200;
 const out=indicators(bars);
 assert.equal(out[19].rv,null);assert.equal(out[19].rvol,null);
 assert.equal(out[61].dd63,null);
 near(out[64].dd63,100*(36/98-1));near(out[64].rvol,2);
 near(out[64].zscore,-9.5/Math.sqrt(33.25));
 near(indicators(bars,20,50,'month')[64].rv,out[64].rv*Math.sqrt(12/252));
 bars[63].volume=null;assert.equal(indicators(bars)[64].rvol,null);
 assert.equal(indicators(bars.map(b=>({...b,close:20})))[64].zscore,null);
});
test('Historical tail weights the fractional boundary and counts entry costs once',()=>{
 const path=[.99,.90,.855,...Array(28).fill(.855)].map(equity=>({equity}));
 const r=riskStats(path);
 near(r.tail,-.25/3);near(r.worst,-.10);near(r.drawdown,-.145);
 near(r.sortino,-.005*Math.sqrt(252)/Math.sqrt(.0125/30));
 near(r.volatility,Math.sqrt((.0125/30-.005**2)*252));
 const flat=riskStats(path.map(()=>({equity:1})));
 assert.equal(flat.sortino,null);assert.equal(flat.sharpe,null);
 assert.throws(()=>riskStats([{equity:0}]),/Invalid/);
});
test('Sizing control ignores direction, uses next close and reconciles with hold',()=>{
 const bars=sample(),signals=bars.map(()=>({momentum:0,riskWeight:1}));
 const r=riskControl(bars,signals,4,5);
 near(r.net,r.hold);near(r.stats.sharpe,riskStats(r.path,'hold').sharpe);
 assert.equal(backtest(bars,signals,'managed',4,5).net,0);
 signals[r.start].riskWeight=.25;
 assert.equal(riskControl(bars,signals,4,5).events[1].index,r.start+1);
});

test('Non-positive and missing volumes block all entries, including the benchmark',()=>{
 const bars=sample(400),signals=bars.map(()=>({trend:true,riskWeight:1}));
 for(const [i,value] of [null,0,undefined,NaN,-1,Infinity].entries())bars[321+i].volume=value;
 const r=backtest(bars,signals,'trend',5,5);
 assert.equal(r.blocked,6);assert.equal(r.holdEntry,327);
 assert.deepEqual(r.events.map(e=>e.index),[327,399]);
 assert.ok(r.path.slice(0,6).every(p=>p.equity===1&&p.hold===1));
 near(r.holdExposure,72/78);near(r.net,r.hold);near(r.stress,r.holdStress);
 near(riskControl(bars,signals,5,5).net,r.net);
});
test('A blocked final sale stays marked, with no turnover or phantom exit fee',()=>{
 const bars=sample(400),signals=bars.map(()=>({trend:true}));
 bars[399].volume=null;
 const r=backtest(bars,signals,'trend',5,5);
 assert.equal(r.blocked,1);assert.equal(r.events.length,1);assert.equal(r.openWeight,1);assert.ok(r.holdOpen);
 near(r.turnover,1/1.001);near(r.net,bars[399].adjusted/bars[321].adjusted/1.001-1);
 near(r.net,r.hold);near(r.stress,r.holdStress);
});
test('Unfilled signals expire and held shares drift during a suspension',()=>{
 const bars=sample(400),s=bars.map((_,i)=>({trend:i===321||i===330||i===332}));
 bars[322].volume=0;bars[332].volume=null;
 const r=backtest(bars,s,'trend',0,0);
 assert.deepEqual(r.events.map(e=>e.index),[331,334]);assert.equal(r.blocked,2);
 near(r.net,bars[334].adjusted/bars[331].adjusted-1);
 for(const b of bars)b.volume=0;
 bars.at(-1).volume=100;
 const idle=backtest(bars,s,'trend',10,20);
 assert.equal(idle.holdEntry,null);assert.equal(idle.hold,0);assert.equal(idle.holdStress,0);
 assert.equal(idle.net,0);assert.equal(idle.trades,0);assert.equal(idle.turnover,0);
});
test('Core uses a majority of horizons and cannot resize on blocked bars',()=>{
 const bars=sample(400).map(b=>({...b,adjusted:100}));
 const s=bars.map((_,i)=>({momentum:i===321||i===323?2/3:1/3}));
 bars[322].volume=0;bars[322].adjusted=110;
 const r=backtest(bars,s,'core',0,0);
 near(r.path[1].equity,1.05);
 assert.equal(r.blocked,1);
 assert.deepEqual(r.events.map(e=>[e.index,e.weight]),[[321,.5],[324,1],[325,.5],[399,0]]);
});

test('Ten percentage points exactly triggers a rebalance despite binary rounding',()=>{
 const s=sample(400).map(()=>({momentum:0}));
 for(const [close,shouldTrade] of [[150,true],[149.999,false]]){
  const bars=sample(400).map((r,i)=>({...r,adjusted:i===322?close:100}));
  const r=backtest(bars,s,'core',0,0);
  assert.equal(r.events.some(e=>e.index===322),shouldTrade);
 }
});
