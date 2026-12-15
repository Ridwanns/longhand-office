import test from 'node:test';
import assert from 'node:assert/strict';
import {handoffText} from '../sheet-records-sections.js';
const brief={owner:'ASTRA 01',next:'ASTRA 02',task:'Review',done:'',checks:'',action:'Check the dates',reference:''};
test('handoff includes only explicit notes and roles',()=>{
 assert.equal(handoffText({...brief,records:'PRIVATE'}),'Longhand Office · Review\n\nASTRA 01 → ASTRA 02\n\nNext action\nCheck the dates');
 assert.match(handoffText({...brief,next:'Claude',checks:'Pending'}),/Checks and blockers\nPending/);
});
test('handoff requires distinct roles, task and action',()=>{
 for(const patch of [{next:brief.owner},{task:' '},{action:''},{owner:'Unknown'},{reference:'a'.repeat(2001)}])
  assert.throws(()=>handoffText({...brief,...patch}));
});
