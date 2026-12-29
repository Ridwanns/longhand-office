import assert from 'node:assert/strict';
import test from 'node:test';
import {indexChanges} from '../sheet-markets-desks.js';

const idx={key:'^JKSE',d:[['2026-01-02',200],['2026-01-05',250],['2026-01-06',100]],w:[['2025-12-01',100],['2026-01-02',200]]};
const us={key:'^GSPC',d:[['2026-01-02',100],['2026-01-03',140],['2026-01-05',90]],w:[['2025-12-01',100],['2026-01-02',150]]};

test('Index comparison aligns actual shared daily closes without carrying holidays forward',()=>{
 assert.deepEqual(indexChanges(idx,us,'1Y'),[['2026-01-02',0,0],['2026-01-05',25,-10]]);
 assert.deepEqual(indexChanges(us,idx,'1M').at(-1),['2026-01-05',-10,25]);
});

test('Long windows use weekly pairs and cannot mix frequencies',()=>{
 assert.deepEqual(indexChanges(idx,us,'5Y'),[['2025-12-01',0,0],['2026-01-02',100,50]]);
 assert.deepEqual(indexChanges(idx,{...us,w:null},'All'),[]);
});

test('Repeated instrument, invalid base or unknown window cannot produce a comparison',()=>{
 assert.deepEqual(indexChanges(us,us,'1Y'),[]);
 assert.deepEqual(indexChanges(idx,us,'2M'),[]);
 assert.deepEqual(indexChanges(idx,{...us,d:[['2026-01-02',0],['2026-01-05',90]]},'1M'),[]);
});
