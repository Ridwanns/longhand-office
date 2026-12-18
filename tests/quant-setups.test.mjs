import test from 'node:test';
import assert from 'node:assert/strict';
import {setupSeries,setupIds} from '../quant-setups.js';
import {configFor} from '../quant-contract.js';
import {portfolioListing} from '../portfolio-close-prices.js';
import {backtest} from '../trading-math.js';

const make=(n=420)=>Array.from({length:n},(_,i)=>({date:String(i),adjusted:100+i,volume:100}));
test('Fresh trend appears once and volume breakout requires the prior 20 observations',()=>{
 const bars=make();
 bars[250].volume=150;bars[251].volume=200;
 const s=setupSeries(bars);
 assert.equal(s[219],null);
 assert.ok(s[220].trend63.fresh);
 assert.equal(s[221].trend63.fresh,false);
 assert.ok(s[250].surge55.fresh);
 assert.equal(s[251].surge55.fresh,false);
 bars[230].volume=null;
 assert.equal(setupSeries(bars)[250].surge55.active,false);
});
test('Recovery entry uses RSI crossing from below, never a falling RSI alone',()=>{
 const bars=make(240);
 for(let i=240;i<260;i++)bars.push({adjusted:339-(i-239)*2,volume:100});
 bars.push({adjusted:310,volume:100},{adjusted:326,volume:100});
 const s=setupSeries(bars);
 assert.equal(s[259].rebound.active,false);
 assert.equal(s[260].rebound.fresh,true);
 assert.equal(s[261].rebound.active,false);
});
test('No future prices, missing adjusted observations, or zero-volume entry',()=>{
 const bars=make();
 bars[220].volume=0;
 const old=setupSeries(bars);
 assert.ok(setupIds.every(id=>!old[220][id].fresh));
 assert.deepEqual(old.slice(0,380),setupSeries(bars.slice(0,380)));
 bars[381].adjusted=null;
 assert.equal(setupSeries(bars),null);
});
test('Setup uses next close, blocks a missing-volume fill and includes costs',()=>{
 const bars=make();
 bars[321].volume=null;
 const signals=setupSeries(bars).map(r=>({momentum:Number(!!r?.trend63.active),riskWeight:1}));
 const result=backtest(bars,signals,'managed',5,5);
 assert.equal(result.events[0].index,322);
 assert.equal(result.blocked,1);
 assert.ok(Math.abs(result.net-result.hold)<1e-10);
 assert.ok(result.stress<result.net);
});
test('Only supported US suffixes pass the listing and history contracts',()=>{
 const parse=ticker=>configFor({market:'US',ticker,cutoff:'2026-12-18',horizon:5}).ticker;
 for(const ticker of ['ABR-PD','NE-WTA','AAC-UN','AAC-WT','AIIA-RI','BRK-B']){
  assert.equal(parse(ticker),ticker);assert.equal(portfolioListing(ticker,'USD').ticker,ticker);
 }
 for(const ticker of ['A-XX','A-WT-A','A-PRR','../AA','AAC-UN/'])assert.throws(()=>parse(ticker));
 assert.throws(()=>portfolioListing('BBCA-PA','IDR'));
});
