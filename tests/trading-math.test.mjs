import test from 'node:test';
import assert from 'node:assert/strict';
import {backtest,forecasts,indicators,sessions,weekly} from '../trading-math.js';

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
 assert.ok(Math.abs(result.net-(a[332].adjusted/a[331].adjusted*.999**2-1))<1e-12);
 assert.ok(Math.abs(result.stress-(a[332].adjusted/a[331].adjusted*.998**2-1))<1e-12);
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
