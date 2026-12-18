import {test} from 'node:test';
import assert from 'node:assert/strict';
import {briefSeries} from '../ticker-summary.js';

test('Brief plots only dated closes and leaves missing days empty',()=>{
 const instrument={currency:'USD'};
 const render=rows=>briefSeries({instrument,series:{rows}});
 assert.equal(render([]),'');
 assert.equal(render([{date:'invalid',price:4}]),'');
 assert.equal(render([{date:'2025-01-01',price:null}]),'');
 const chart=render(['01','02','05'].map(date=>({date:'2025-01-'+date,price:4})));
 assert.equal(chart.match(/<path /g).length,3);
 assert.match(chart,/M251.5 60v4/);
 assert.match(chart,/2025-01-05 · 4 USD/);
});
test('Brief keeps the most recent 252 observations without changing the study',()=>{
 const rows=Array.from({length:253},(_,i)=>({price:i+1,date:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10)}));
 const chart=briefSeries({instrument:{currency:'IDR'},series:{rows}});
 assert.equal(chart.match(/<path /g).length,252);
 assert.doesNotMatch(chart,/2025-01-01/);
 assert.match(chart,/low 2, high 253/);
 assert.equal(rows.length,253);
});
