import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readQuote} from '../market-stream.js';
import {instrument,quoteState} from '../office-live.js';
import {packet} from './quote-fixture.mjs';

const now=1797332302000;
test('Subscriptions map FX direction and preserve provider symbols and quote currency',()=>{
 assert.deepEqual(instrument('fx','USD','JPY'),{symbol:'JPY=X',market:'fx',currency:'JPY',label:'USD/JPY'});
 assert.equal(instrument('fx','EUR','USD').symbol,'EURUSD=X');
 assert.equal(instrument('crypto','BTC').symbol,'BTC-USD');
 assert.equal(instrument('idx','BBCA').symbol,'BBCA.JK');
 assert.equal(instrument('us','ACWI').symbol,'ACWI');
 for(const pair of [['fx','USD','USD'],['fx','JPY'],['crypto','UNKNOWN'],['us'],['idx','^ABC'],['index','ACWI']])assert.equal(instrument(...pair),null);
});
test('Only validated quotes with matching venue, type and denomination can reach the desk',()=>{
 const all=[instrument('fx','USD','JPY'),instrument('crypto','BTC'),instrument('us','ACWI')];
 const specs=new Map(all.map(x=>[x.symbol,x]));
 const read=(...args)=>readQuote(packet(...args),specs,now);
 assert.equal(read('JPY=X',now,154).currency,'JPY');
 assert.equal(read('BTC-USD',now,99200,'CCC',41,'USD').price,99200);
 assert.equal(read('ACWI',now,145,'PCX',20,'USD').price,145);
 for(const row of [['JPY=X',now,2,'CCC',41],['JPY=X',now,152,'CCY',14,'EUR'],['BTC-USD',now,90,'CCY',41],['BTC-USD',now,7,'CCC',14],['ACWI',now,45,'PCX',41],['ACWI',now,1,'JKT',20],['EURUSD=X',now,42],['JPY=X',now,-1],['JPY=X',now+31000,23]])assert.equal(read(...row),null);
});
test('Zero, expired and far future observations can never be called streaming',()=>{
 for(const tick of [null,{}, {time:NaN},{time:0}])assert.equal(quoteState(tick,now),'waiting');
 for(const [age,state] of [[-30001,'waiting'],[0,'streaming'],[59999,'streaming'],[60000,'delayed'],[1800001,'waiting']])assert.equal(quoteState({time:now-age},now),state);
});
