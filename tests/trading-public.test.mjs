import test from 'node:test';
import assert from 'node:assert/strict';
import {project} from '../scripts/trading-public.mjs';
import {models,rules} from '../scripts/forward-engine.mjs';
import {setupIds} from '../quant-setups.js';

function example(){
 const saved='2026-12-18T10:15:05.008Z',date=saved.slice(0,10);
 const tag={protocol:'a'.repeat(64),checkpoint:'b'.repeat(64),saved,privateNote:'PRIVATE'};
 const stats={net:0,privateNote:'PRIVATE'};
 const fields=keys=>Object.fromEntries(keys.map(k=>[k,stats]));
 const seven=value=>models.map(()=>value);
 const symbol={stamp:saved,targets:seven(0),orders:seven('Hold'),last:seven('Pending'),account:'PRIVATE'};
 const market={date,covered:1,total:1,models:fields([...models,'hold']),symbols:{ABC:symbol}};
 const full=[...models,...setupIds];
 const historical={cutoff:date,omit:{PRIVATE:1},periods:[{start:date,end:date,models:fields(full),benchmark:stats,
  sensitivity:Object.fromEntries([...full,'hold'].map(k=>[k,0]))}]};
 return [{...tag,schema:5,published:saved,dates:{US:date,IDX:date},events:[],latest:['PRIVATE'],
  rows:[{market:'US',ticker:'ABC',name:'PRIVATE',key:'US:ABC',label:'Hold',votes:seven('Hold'),date,
   counts:{Hold:7,Buy:0,Sell:0,PRIVATE:1},strength:7,trend63:87}]},
  {...tag,started:saved,baseline:date,models,rules,markets:{US:market,IDX:market}},
  {published:saved,cutoff:date,markets:{US:historical,IDX:historical},portfolio:['PRIVATE']}];
}
test('market projection drops nested notes, account fields, raw names and signal cache',()=>{
 const clean=project(...example());
 assert.doesNotMatch(JSON.stringify(clean),/PRIVATE/);
 assert.equal(clean.screener.rows[0].trend63,87);
 assert.deepEqual(project(...Object.values(clean)),clean);
});
test('rejects mixed reports, invalid instruments, numeric payloads and injected orders',()=>{
 for(const change of [
  s=>s.checkpoint='c'.repeat(64),s=>s.rows[0].ticker='../secret',
  s=>s.rows[0].price={account:1},s=>s.rows[0].votes[0]='person@example.org',
  (s,f)=>f.markets.US.symbols.ABC.orders[2]='private',
  (s,f,l)=>l.published='2026-12-17T10:15:05.008Z'
 ]){
  const input=example();change(...input);
  assert.throws(()=>project(...input));
 }
});
