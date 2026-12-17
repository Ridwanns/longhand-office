import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../office-13f.js';
import {filingLink,matchingOwners,portfolio,pack,total} from '../manager-model.js';

test('Every public share position belongs to a reconciled manager quarter',()=>{
 assert.equal(data.managers.length,22);
 assert.deepEqual(data.periods,['2026-06-30','2026-09-30']);
 assert.equal(new Set(data.managers.map(m=>m.cik)).size,22);
 for(const m of data.managers)for(const [q,p] of m.periods.entries()){
  assert.equal(new Set(p.positions.map(r=>r[0])).size,p.positions.length);
  assert.ok(p.positions.every((r,i)=>Number.isSafeInteger(r[4])&&r[4]>0&&Number.isSafeInteger(r[5])&&r[5]>=0&&(!i||p.positions[i-1][5]>=r[5])));
  assert.ok(total(p)<=p.filings.reduce((n,f)=>n+f.total,0));
  assert.ok(p.filings.every(f=>f.filed>data.periods[q]&&f.filed<=data.asOf&&filingLink(m.cik,f.accession).startsWith('https://www.sec.gov/Archives/')));
  assert.ok(Math.abs(portfolio(m,q).results.reduce((n,r)=>n+r.weight,0)-1)<1e-9);
 }
 assert.throws(()=>filingLink('0','../'));
});
test('Restatements replace originals and additional holdings extend the base',()=>{
 const ps=data.managers[0],cit=data.managers.find(m=>m.label==='Citadel Advisors');
 assert.equal(total(ps.periods[0]),25521452281);
 assert.equal(ps.periods[0].filings.length,2);
 assert.equal(cit.periods[0].filings.length,1);
 assert.equal(cit.periods[0].filings[0].accession,'0001104659-26-104387');
 const [first,second]=portfolio(ps,1).results;
 assert.equal(first.shares,184289699);
 assert.equal(first.change,0);
 assert.equal(second.change,34268279-34326200);
 assert.equal(portfolio(ps,0).results[0].status,'');
 assert.equal(portfolio(ps,0).exits.length,0);
 assert.equal(portfolio(ps,1).results.find(x=>x.symbol==='MSFT').usd,2084825149);
});
test('Shares and options are separate and owner lookup uses security IDs',()=>{
 const p=data.managers.find(m=>m.label==='Point72').periods[1];
 assert.equal(total(p),60506656151);
 assert.ok(total(p)<p.filings[0].total);
 const owners=matchingOwners(data.managers,1,{symbol:'MSFT'});
 assert.ok(owners.length>1);
 assert.ok(matchingOwners(data.managers,1,{id:owners[0].id}).every(o=>o.id===owners[0].id));
});
test('Position maps use proportional areas inside the viewport without overlap',()=>{
 for(const m of data.managers)for(const q of [0,1]){
  const rows=portfolio(m,q).results.slice(0,12);
  const nodes=pack(rows,680,400);
  assert.equal(nodes.length,rows.length);
  for(const a of nodes){
   assert.ok(a.x-a.r>=0&&a.x+a.r<=680&&a.y-a.r>=0&&a.y+a.r<=400);
   assert.ok(nodes.every(b=>a===b||Math.hypot(a.x-b.x,a.y-b.y)>a.r+b.r));
   assert.ok(Math.abs((a.r/nodes[0].r)**2-a.item.usd/rows[0].usd)<1e-9);
  }
 }
});

test('Overlap matches security classes, is symmetric and excludes different securities with a shared ticker',async()=>{
 const {overlap}=await import('../manager-model.js');
 const a={positions:[[1,'Test','A','T',1,90],[2,'Test','B','T',1,10]]};
 const b={positions:[[1,'Test','A','T',1,20],[3,'Test','C','T',1,80]]};
 assert.equal(overlap(a,b).share,.2);
 assert.equal(overlap(b,a).share,.2);
 assert.equal(overlap(a,a).share,1);
 assert.equal(overlap(a,b).rows.length,1);
});
