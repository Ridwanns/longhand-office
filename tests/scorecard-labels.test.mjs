import test from 'node:test';
import assert from 'node:assert/strict';
import {toolDetail,columns,cells} from '../stock-tools.js';

const window={momentum:53.1,stability:75.8,price:64.5,score:69.3,expanded:69.3,risk:24.22,vol:1.42,downside:0.9,maxDD:8.1,dd:3.2,worst:-2.1,flat:false,ranks:[40,50,60]};
const row={
 ticker:'AAPL',returns:[null,[ -3.88,-2.05],null],windows:[null,window,null],
 pe:37.6,value:22.1,quality:80.4,profit:{eps:6.4,book:5.6,ratio:114.43,at:'2026-12-31T00:00:00Z'},
 yieldRank:49.4,profitRank:96.9,
 finance:{yield:2.66,quality:114.43,basis:'equity',reason:'ready',status:'screen',statement:null}
};
const group={
 market:'US',currency:'USD',breadth:{date:'2026-12-31'},
 rows:[row],coverage:[0,1,0],
 metrics:{value:1,quality:1,scans:[{h:5},{h:20,full:1,risk:1},{h:60}]},
 financials:{full:[0,1,0],yields:1,equity:1,assets:0,checked:1}
};

test('Scorecard cards lead with observed values and one labelled average rank',()=>{
 const html=toolDetail('scorecard',group,row,1);
 assert.match(html,/Average peer rank/);
 assert.match(html,/0–100/);
 assert.match(html,/Not a forecast/);
 assert.match(html,/-2.05 pp vs index/);
 assert.match(html,/1.42% daily volatility/);
 assert.match(html,/37.60× trailing P\/E/);
 assert.doesNotMatch(html,/Price score/);
 assert.doesNotMatch(html,/Full score/);
 assert.equal((html.match(/class="rating[ "]/g)||[]).length,1);
});

test('Expanded scorecard keeps earnings yield and profitability in their own units',()=>{
 const html=toolDetail('expanded',group,row,1);
 assert.match(html,/2.66% trailing/);
 assert.match(html,/114.43% Income \/ equity/);
 assert.match(html,/Peer rank 49.4 \/ 100/);
 assert.doesNotMatch(html,/Price score/);
});

test('Scorecard table shows observed figures beside peer ranks',()=>{
 assert.deepEqual(columns.scorecard.map(([,label])=>label),['Vs index','Daily vol.','Average rank','Trailing P/E','EPS / book']);
 const html=cells('expanded',row,1);
 assert.match(html,/-2.05 pp/);
 assert.match(html,/2.66%/);
 assert.match(html,/Peer rank 53.1 \/ 100/);
});

test('Risk table labels the composite as a 0–100 rank',()=>{
 assert.deepEqual(columns.risk.map(([,label])=>label),['Daily vol.','Downside','Risk rank','Off peak','Max drawdown','Worst day']);
 const html=cells('risk',row,1);
 assert.match(html,/24.2/);
 assert.match(html,/0–100 rank/);
});

test('Market activity cards lead with observed values and a labelled average rank',()=>{
 const activityRow={...row,activity:{relative:2.05,up:3,motion:1.42,volume:1200000,points:87.5,ranks:[90.1,80.2,70.3,60.4],at:'2026-12-31T00:00:00Z'}};
 const html=toolDetail('activity',{...group,activity:{complete:1}},activityRow,1);
 assert.match(html,/Activity rank/);
 assert.match(html,/0–100/);
 assert.match(html,/2.05 pp vs index/);
 assert.match(html,/3 of 3 above prior close/);
 assert.match(html,/Peer rank 90.1 \/ 100/);
 assert.doesNotMatch(html,/Market activity<\/div>/);
 assert.deepEqual(columns.activity.map(([,label])=>label),['Vs index','Up days','Average rank','Avg move','Avg shares']);
 assert.match(cells('activity',activityRow,1),/0–100 average/);
});
