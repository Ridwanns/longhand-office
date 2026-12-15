import test from 'node:test';
import assert from 'node:assert/strict';
import {nextRefresh} from '../scripts/wave02-refresh.mjs';
const now=Date.parse('2026-12-14T15:00:00Z');
function run(id,minutes,overrides={}){
 return {id,head_branch:'codex/wave02-pages',head_sha:'a3981590bf17c157dad1d4590b97801aa34af751',
  status:'completed',conclusion:'success',updated_at:new Date(now-minutes*60000).toISOString(),...overrides};
}
const next=(pages,prices=[],available=()=>true)=>nextRefresh({pages,prices,available,now});
test('Only reuse the pinned site and avoid overlapping releases',()=>{
 assert.equal(next([run(1,45)],[run(2,5,{status:'in_progress'})]),'busy');
 assert.equal(next([run(1,45)],[run(2,1,{head_branch:'main'})]),'prices.yml');
 assert.equal(next([run(1,45)],[run(2,1,{head_sha:'another'})]),'prices.yml');
 assert.equal(next([run(1,45)],[run(2,5)]),'current');
 assert.equal(next([run(1,45)],[run(2,5)],id=>id===1),'prices.yml');
});
test('Rebuild expired releases and back off on failed full collections',()=>{
 assert.equal(next([run(1,45)],[],()=>false),'pages.yml');
 assert.equal(next([run(1,361)],[run(2,5)]),'pages.yml');
 const failed=run(3,10,{conclusion:'failure'});
 assert.equal(next([failed]),'hold');
 assert.equal(next([failed,run(1,390)]),'prices.yml');
});
import {assertCycle} from '../scripts/wave02-refresh.mjs';
test('Only the owner may bootstrap. Automation requires the wait timer and exact revision',()=>{
 const cycle={head_branch:'codex/wave02-clock',head_sha:'release',event:'workflow_dispatch',run_attempt:1,
  actor:{login:'github-actions[bot]'},created_at:new Date(now-30*60000).toISOString()};
 const check=overrides=>assertCycle({...cycle,...overrides},'release',now);
 assert.doesNotThrow(()=>check({}));
 assert.doesNotThrow(()=>check({actor:{login:'Ridwanns'},created_at:new Date(now).toISOString()}));
 for(const change of [{actor:{login:'other'}},{created_at:'bad'},{created_at:new Date(now-60000).toISOString()},
  {run_attempt:2},{event:'push'},{head_sha:'new'},{head_branch:'main'}])assert.throws(()=>check(change));
});
