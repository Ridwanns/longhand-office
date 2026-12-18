import test from 'node:test';
import assert from 'node:assert/strict';
import {optionStudy,priceStudy,bondStudy,portfolioStudy,forecastCash,frontierStudy,positionStudy,growthStudy,strategies} from '../lab-scenarios.js';

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b);
const option={spot:100,strike:100,upper:110,years:1,volatility:.2,rate:.05,dividend:0,type:'call'};
test('European value, implied volatility and expiry identity',()=>{
 const r=priceStudy(option,false);
 near(r.price,10.450583572);
 near(priceStudy({...option,premium:r.price},true).volatility,.2);
 near(r.rows[50][1],r.price);
 const p=priceStudy({...option,type:'put'},false);
 near(r.price-p.price,100-100*Math.exp(-.05));
});
test('All strategies reprice at spot and break even at analytical roots',()=>{
 for(const strategy of Object.keys(strategies)){
  const s=optionStudy({...option,strategy});
  near(s.rows.find(row=>row[0]===100)[2],0);
  assert.ok(s.roots.length);
  for(const k of s.roots)near(s.rows.find(row=>row[0]===k)[1],0);
 }
 const r=optionStudy({...option,strategy:'bull'});
 near(r.maximum-r.minimum,10);
 assert.equal(optionStudy({...option,strategy:'shortCall'}).minimum,null);
 assert.throws(()=>optionStudy({...option,strategy:'bear',upper:90}));
});
test('Bond schedule, full revaluation, effective yield and inverse',()=>{
 const bond={face:100,coupon:.06,years:5,frequency:2,yield:.06};
 const v=bondStudy(bond,false);
 near(v.price,100);near(v.effective,.0609);near(v.rows[40][1],v.rows[40][2]);
 near(bondStudy({...bond,price:100},true).yield,.06);
 near(v.cashflows.reduce((s,c)=>s+c.cashFlow,0),130);
});
test('Flat perpetuity includes exactly ten explicit flows and no terminal double count',()=>{
 const x={fcff:10,early:0,late:0,terminal:0,discount:.1,debt:20,shares:4};
 const r=forecastCash(x);
 near(r.enterprise,100);near(r.perShare,20);near(r.terminalPV,100/1.1**10);
 assert.throws(()=>forecastCash({...x,terminal:.1}));
 assert.throws(()=>forecastCash({...x,debt:null}));
});
test('End-of-month contribution, inflation deflator and effective rates',()=>{
 const x={initial:100,monthly:10,annual:0,inflation:.1,years:1};
 near(growthStudy(x).real,200);
 near(growthStudy({...x,annual:.1,monthly:0}).real,100);
 near(growthStudy({...x,annual:.1}).realRate,0);
 assert.throws(()=>growthStudy({...x,years:1.1}));
});
test('VaR horizon scales by root time and position cannot exceed cash',()=>{
 const x={capital:10000,budget:.01,entry:100,stop:95,volatility:.2,days:4,confidence:95};
 const r=positionStudy(x);
 assert.ok(r.shortfall>r.quantile);near(r.units,20);near(r.loss,100);near(r.quantile,2*r.rows[0][1]);
 near(positionStudy({...x,stop:99.99}).units,100);
 assert.throws(()=>positionStudy({...x,stop:100}));
});
test('Minimum variance, perfect hedge and singular set',()=>{
 const x={meanA:.12,meanB:.04,volA:.2,volB:.1,correlation:0,allocation:.5};
 const r=frontierStudy(x);near(r.min[0],20);near(r.chosen[2],8);
 near(frontierStudy({...x,correlation:-1}).min[1],0,1e-6);
 assert.equal(frontierStudy({...x,volA:.1,correlation:1}).min,null);
 assert.throws(()=>frontierStudy({...x,correlation:2}));
});
test('No date fill or currency mixing, path reproduces portfolio metrics',()=>{
 const series=['A','B'].map((symbol,j)=>({symbol,currency:'USD',rows:[100,110,100,120].map((price,i)=>({price:price+j*i,date:'2024-01-0'+(i+1)}))}));
 const r=portfolioStudy(series,[.4,.6]);
 assert.equal(r.windows[0].end,'2024-01-03');
 near(r.rows.at(-1)[1]/100,r.hypotheticalCumulativeReturn);
 near(Math.min(...r.rows.map(p=>p[2]))/100,r.hypotheticalMaxDrawdown);
 near(r.assets[0].contribution+r.assets[1].contribution,1);
 assert.throws(()=>portfolioStudy([series[0],{...series[1],currency:'IDR'}],[.5,.5]));
 series[0].rows.splice(1,1);
 assert.throws(()=>portfolioStudy(series,[.5,.5]));
});
