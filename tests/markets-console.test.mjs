import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionBreadth,breadthMarkup} from '../sheet-markets-lead.js';
import {marketsSheetPage} from '../sheet-markets-page.js';

test('breadth counts only finite moves on the latest published desk date',()=>{
 const date='2026-12-11';
 const items=[1,-2,0,null,NaN,'3'].map(d1=>({date,d1}));
 items.push({date:'2026-12-10',d1:2},{d1:-1});
 assert.deepEqual(sessionBreadth(items),{date,total:8,covered:3,up:1,flat:1,down:1});
 assert.equal(sessionBreadth([]),null);
 assert.equal(sessionBreadth([{date,d1:null},{date:'2026-12-10',d1:1}]),null);
});

test('the panel dates each group, keeps zero and exposes unavailable groups without inline styles',()=>{
 const html=breadthMarkup({us:[{date:'2026-12-10',d1:0}],idx:[{date:'2026-12-11',d1:1}]});
 assert.match(html,/2026-12-10/);
 assert.match(html,/2026-12-11/);
 assert.equal(html.match(/Unavailable/g).length,2);
 assert.match(html,/width="1" height="1" class="mk-flat"/);
 assert.doesNotMatch(html+marketsSheetPage(),/\sstyle\s*=|NaN|undefined/);
});
