import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthlyGrid,calendarRows,meetings,dayDistance,fxRank,equityRank,riskSize,growth,frontier,payoff,roundResult} from '../desk-math.js';
import {chapters} from '../office-portal.js';
import {WORKSPACE_PAGES} from '../workspace-navigation.js';

test('all directory destinations have a page and no community account is required',()=>{
 const routes=new Set(WORKSPACE_PAGES.map(p=>p.route));
 for(const [label,route] of Object.values(chapters).flat()){
  assert.ok(routes.has('#'+route),label+' / '+route);
  assert.doesNotMatch(route,/forum/i);
 }
});
test('US calendar preserves events on the same day without inferring times',()=>{
 const rows=calendarRows([{date:'2027-01-27',title:'A'},{date:'2027-01-27',title:'B'},{date:'2027-02-30',title:'Invalid'}]);
 assert.equal(rows.length,meetings.length+2);assert.deepEqual(rows.slice(0,3).map(r=>r.agency),['BLS','BLS','Fed']);
 assert.equal(dayDistance('2026-12-31','2027-01-27'),27);
 assert.equal(dayDistance('2024-03-01','2024-02-28'),-2);
});
test('same-day FX crosses respect quote direction, gaps and missing rates',()=>{
 const rows=[['A',{EUR:1,USD:2,IDR:200}],['B',{EUR:1,USD:2,IDR:220}],['C',{EUR:1,USD:4,IDR:200,AUD:2}]];
 const [entry]=fxRank(rows,'USD',2);
 assert.deepEqual(entry.moves.map(m=>m.change),[-50,-50]);
 assert.equal(entry.from,'A');assert.equal(entry.day,'C');
 assert.equal(fxRank(rows,'IDR',2)[0].moves[0].change,100);
 assert.equal(fxRank(rows,'AUD').length,0);assert.throws(()=>fxRank(rows,'USD',0));
});
test('market breadth includes only reported prices and changes in each market',()=>{
 const x={market:'IDX',marketDate:'2026-11-19',price:2,change:{percent:0}};
 const [group]=equityRank([x,{...x,market:'US'},{...x,change:null},{...x,marketCap:5},{...x,price:0}],'IDX');
 assert.equal(group.rows.length,2);assert.equal(group.rows[0].marketCap,5);
});
test('monthly comparison preserves final reported dates and skips missing months',()=>{
 const a=['2026-01-30',2],b=['2026-02-01',3];
 const grid=monthlyGrid([{series:[['2026-01-01',1],a]},{series:[b]}]);
 assert.deepEqual(grid.map(c=>c.values),[[a,null],[null,b]]);
});
test('position is unlevered, rounded down and bounded by both constraints',()=>{
 const result=riskSize(10000,1,50,47);
 assert.equal(result.shares,33);assert.equal(result.loss,99);
 assert.equal(riskSize(500,100,30,29).shares,16);
 assert.equal(riskSize(1,1,10,0).shares,0);
 for(const stop of [NaN,50,70,-1])assert.throws(()=>riskSize(1000,1,50,stop));
});
test('monthly growth uses effective annual return and end-of-month contributions',()=>{
 assert.equal(growth(50,100,0,1).value,1250);
 assert.ok(Math.abs(growth(100,0,10,2).value-121)<1e-8);
 assert.ok(growth(100,0,-20,2).value<100);
 assert.throws(()=>growth(100,100,-100,5));
 assert.throws(()=>growth(100,100,3,1.5));
});
test('option payoff signs, premiums and finite boundaries',()=>{
 const c={type:'Call',side:'Long',strike:20,premium:2};
 assert.equal(payoff(c,19),-2);assert.equal(payoff(c,22),0);
 assert.equal(payoff({...c,side:'Short'},30),-8);
 assert.equal(payoff({...c,type:'Put'},15),3);
 assert.throws(()=>payoff(c,-2));
});
test('efficient range excludes dominated weights and handles perfectly correlated returns',()=>{
 const a={returnA:10,returnB:5,volA:10,volB:10,rho:-1};
 const f=frontier(a);
 assert.equal(f.low.a,.5);assert.equal(f.low.vol,0);assert.equal(f.high.mean,10);
 assert.equal(frontier({...a,rho:1}).low.a,1);
 assert.equal(frontier({...a,rho:0,volA:0}).low.a,1);
 assert.throws(()=>frontier({...a,rho:-2}));
});
test('only the next observed close is scored, ties and unavailable answers are separate',()=>{
 const data=[['Fri',1],['Mon',2],['Tue',2],['Wed',1]];
 assert.equal(roundResult(data,0,'Higher').point,1);
 assert.equal(roundResult(data,1,'Higher').point,null);
 assert.equal(roundResult(data,2,'Higher').point,0);
 assert.throws(()=>roundResult(data,3,'Higher'));
});
