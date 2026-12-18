import assert from 'node:assert/strict';
import test from 'node:test';
import {basketRisk,rankModels,paperPlan,quoteBars} from '../trading-insights.js';

const bar={date:'2026-12-17',close:100,volume:500};
const row={date:bar.date,price:100,atr:2,market:'US',label:'Buy',votes:['Buy'],volume:500};
test('Plan respects funded cost, risk budget, net target and whole lots',()=>{
 const p=paperPlan(row,bar,10000,.5);
 assert.equal(p.shares,11);
 assert.ok(p.loss<=50&&p.loss*(12/11)>50);
 assert.ok(Math.abs((p.target*.999-p.entry*1.001)*p.shares-2*p.loss)<1e-8);
 const idx=paperPlan({...row,market:'IDX'},bar,1000000,1);
 assert.equal(idx.shares,2300);
 assert.equal(paperPlan(row,bar,1000,100).shares,9);
});
test('Blocked, stale, divergent and unsupported cases have no simulated orders',()=>{
 for(const r of [{label:'Sell'},{label:'Mixed'},{label:'Hold'},{volume:0},{date:'yesterday'},{atr:50},{price:99},{atr:null}]){
  assert.equal(paperPlan({...row,...r},bar,10000,1).shares,undefined);
 }
 assert.equal(paperPlan(row,{...bar,volume:null},10000,1).shares,undefined);
 assert.equal(paperPlan(row,bar,NaN,1).shares,undefined);
});
const bars=Array.from({length:64},(_,i)=>({date:String(i+100),adjustedClose:i%2?99:100,complete:true}));
const a={bars,symbol:'A',value:300,date:'163'},b={...a,symbol:'B',value:100};
test('Basket concentration, drawdown and correlation use aligned current positions only',()=>{
 const r=basketRisk([a,b],2);
 assert.equal(r.share,.75);
 assert.equal(r.total,400);
 assert.equal(r.top,'A');
 assert.equal(r.equalGap,100);
 assert.equal(r.effective,1.6);
 assert.ok(Math.abs(r.pair.r-1)<1e-10);
 assert.ok(Math.abs(r.drawdown+.01)<1e-10);
 assert.equal(basketRisk([a],2),null);
 assert.equal(basketRisk([a,{...b,date:'162'}],2),null);
 assert.equal(basketRisk([a,{...b,bars:bars.slice(1)}],2).volatility,undefined);
});
test('Ranking keeps undefined ratios last even after negative returns',()=>{
 assert.deepEqual(rankModels({z:{},b:{x:-1},a:{x:0}},'x').map(([k])=>k),['a','b','z']);
});
test('Sampled intraday candles keep gaps, reject old quotes and retain extrema',()=>{
 const quotes=[{time:1000,price:10},{time:2000,price:9},{time:3000,price:12},{time:1500,price:88},{time:120000,price:11}];
 assert.deepEqual(quoteBars(quotes,1),[{start:0,open:10,high:12,low:9,close:12},{start:120000,open:11,high:11,low:11,close:11}]);
 assert.equal(quoteBars(quotes,5).length,1);
 assert.equal(quoteBars(quotes,0).length,0);
});
