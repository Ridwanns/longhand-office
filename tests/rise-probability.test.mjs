import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './quant-fixture.mjs';
import {riseForecaster,riseScores} from '../rise-probability.js';

const prices=fixture('TEST',1000).observations.map(r=>r.price);

test('Maturity threshold, scale invariance, and prefix safety hold after later fits',()=>{
 for(const h of [5,20]){
  const at=riseForecaster(prices,h),t=60+12*h;
  assert.equal(at(t-1),null);
  assert.equal(at(t).count,12);
  assert.equal(at(999).count,Math.min(120,Math.floor((999-60)/h)));
  for(const origin of [t,441,660]){
   const prefix=prices.slice(0,origin+1);
   const expected=riseForecaster(prefix,h)(origin);
   assert.deepEqual(at(origin),expected);
   assert.deepEqual(riseForecaster([...prefix,NaN],h)(origin),expected);
   assert.deepEqual(riseForecaster(prefix.map(p=>4*p),h)(origin),expected);
   assert.ok(expected.up>0&&expected.up<1);
   let rises=0;
   for(let j=0;j<expected.count;j++)rises+=Number(prices[origin-j*h]>prices[origin-(j+1)*h]);
   assert.equal(expected.frequency,rises/expected.count);
  }
 }
});

test('Ties are not rises, flat inputs reduce to the regularized intercept, and invalid observations fail',()=>{
 const flat=Array(400).fill(99),result=riseForecaster(flat,20)(300);
 assert.equal(result.frequency,0);
 assert.equal(result.count,12);
 assert.ok(Math.abs(result.up-10/32)<1e-12);
 assert.throws(()=>riseForecaster(prices,4));
 for(const x of [null,0,-1,NaN,Infinity])assert.throws(()=>riseForecaster([...flat,x],5)(400));
 assert.throws(()=>riseForecaster(flat,5)(400));
 assert.throws(()=>riseForecaster(flat,5)(399.9));
});

test('Brier comparisons are paired and unavailable on empty windows',()=>{
 assert.equal(riseScores([]),null);
 const s=riseScores([{up:.75,frequency:1,rose:0},{up:.5,frequency:.75,rose:1}]);
 assert.deepEqual(s,{count:2,brier:(.75**2+.5**2)/2,frequencyBrier:(1+.25**2)/2,meanUp:.625,observed:.5});
});
