import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addSectors} from '../scripts/market-sectors.mjs';
import {sectorRotation,checkSectors} from '../sector-rotation.js';

const directory=JSON.parse(readFileSync(new URL('../sources/market-sectors.json',import.meta.url)));
const calendar=Array.from({length:63},(_,j)=>({date:new Date(Date.UTC(2026,0,j+1)).toISOString().slice(0,10),close:100}));
const us={market:'US',index:'^GSPC',currency:'USD'},idx={market:'IDX',index:'^JKSE',currency:'IDR'};
const listing=(ticker,name,base=us)=>({...base,ticker,name,sourceSymbol:ticker+(base===idx?'.JK':''),instrumentType:'EQUITY'});
const apple=listing('AAPL','Apple Inc.'),bank=listing('BBCA','PT Bank Central Asia Tbk',idx);
const group=(instrument,start=1)=>({
 ...(instrument.market==='US'?us:idx),history:calendar.slice(start,start+61),
 rows:[{ticker:instrument.ticker,name:instrument.name,path:Array(61).fill(100),returns:[[0,0],[0,0],[0,0]]}]
});

test('The dated screener directory covers both exchanges without guessing sectors from names',()=>{
 const symbols=new Set(readFileSync(new URL('../sources/intelligence-us.txt',import.meta.url),'utf8').trim().split(/\r?\n/));
 for(const market of ['US','IDX']){
  const rows=Object.entries(directory[market]).map(([symbol,[sector,name]])=>{
   assert.ok(market==='US'?symbols.has(symbol.replaceAll('.','-')):/^[A-Z]{4}\.JK$/.test(symbol));
   return {ticker:symbol.replace(/\.JK$/,'').replaceAll('.','-'),name,sector,returns:[null,null,null]};
  });
  assert.equal(new Set(rows.map(r=>r.sector)).size,11);
  assert.equal(new Set(rows.map(r=>r.ticker)).size,rows.length);
  assert.ok(rows.length>=(market==='US'?4000:600));
  const report={...(market==='US'?us:idx),history:calendar.slice(-61),rows};
  addSectors(report);
  assert.equal(report.sectors.covered,rows.length);
  assert.equal(sectorRotation(report,1).length,11);
 }
 for(const [instrument,expected] of [[apple,'Technology'],[bank,'Financial Services']]){
  const g=group(instrument);
  addSectors(g,[apple,bank]);
  assert.equal(g.rows[0].sector,expected);
  g.rows[0].name=instrument.name.toUpperCase().replaceAll('.','')+',';
  addSectors(g,[instrument]);
  assert.equal(g.rows[0].sector,expected);
  for(const wrong of [{market:'OTHER'},{sourceSymbol:undefined},{sourceSymbol:'WRONG'},{currency:'EUR'},{name:'Another company'},{instrumentType:'ETF'}]){
   addSectors(g,[{...instrument,...wrong}]);
   assert.equal(g.rows[0].sector,null);
   assert.equal(g.sectors.covered,0);
  }
 }
});

test('Rotation compares equal-weight spreads on paired members only and leaves missing data blank',()=>{
 const history=calendar.slice(-7).map((p,i)=>({...p,close:[100,100,100,100,100,102,105][i]}));
 const rows=[
  {sector:'Technology',returns:[[10,5]],path:[100,100,100,100,100,106,110]},
  {sector:'Technology',returns:[[-5,-10]],path:[100,100,100,100,100,95]},
  {sector:'Technology',returns:[null],path:[]},
  {sector:'Energy',returns:[[5,0]],path:[100,100,100,100,100,100,105]},
  {sector:'Healthcare',returns:[null],path:[]},
  {sector:null,returns:[[999,994]],path:[]}
 ];
 const [energy,tech,health]=sectorRotation({...us,history,rows},0);
 assert.equal(energy.sector,'Energy');
 assert.equal(energy.above,0);
 assert.equal(energy.delta,2);
 assert.deepEqual(tech,{sector:'Technology',total:3,count:2,above:1,change:2.5,spread:-2.5,paired:1,pairedSpread:5,previous:4,delta:1});
 assert.equal(health.count,0);
 for(const key of ['spread','change','delta','previous','pairedSpread'])assert.equal(health[key],null);
});

test('20-session strength requires an extra matching date, complete prices and no material gaps',()=>{
 const g=group(bank),r=g.rows[0];
 r.returns[1]=[6,5];
 r.path[r.path.length-22]=80;
 g.history=g.history.map((p,j)=>({...p,close:j===59?105:j===60?101:100}));
 addSectors(g,[bank]);
 const summary=()=>sectorRotation(g,1)[0];
 assert.equal(summary().previous,20);
 assert.equal(summary().delta,-15);
 r.path[r.path.length-10]=0;
 assert.equal(summary().delta,null);
 r.path[r.path.length-10]=100;
 g.history[g.history.length-22].date='2024-12-01';
 assert.equal(summary().delta,null);
 r.path=r.path.slice(-21);
 assert.equal(summary().paired,0);
});

test('60-session comparisons survive same-day refresh and never bridge a missed session',()=>{
 for(const instrument of [apple,bank]){
  const yesterday=group(instrument,0);
  yesterday.rows[0].path[0]=80;
  yesterday.history=yesterday.history.map((p,j)=>({...p,close:j?100:200}));
  const now=group(instrument);
  const compare=prior=>{
   addSectors(now,[instrument],prior);
   return sectorRotation(now,2)[0].delta;
  };
  assert.equal(compare(),null);
  assert.equal(compare(yesterday),-75);
  const saved=structuredClone(now);
  assert.equal(compare(saved),-75);
  saved.sectors.reference=saved.history.at(-1).date;
  assert.equal(compare(saved),null);
  assert.equal(compare(group(instrument,2)),null);
  assert.equal(compare({...yesterday,index:'^OTHER'}),null);
  assert.equal(compare({...yesterday,market:'OTHER'}),null);
  assert.equal(compare({...yesterday,rows:[...yesterday.rows,...yesterday.rows]}),null);
  yesterday.rows[0].path[1]=null;
  assert.equal(compare(yesterday),null);
  assert.equal(compare({...yesterday,history:[null,...yesterday.history.slice(1)]}),null);
 }
});

test('The browser checks membership metadata, including the prior close date, before using a sector',()=>{
 const g=group(apple);
 checkSectors(g);
 addSectors(g,[apple]);
 for(const change of [{reference:'2020-01-01'},{covered:2},{asOf:'2026-09-31'}]){
  assert.throws(()=>checkSectors({...g,sectors:{...g.sectors,...change}}));
 }
 g.rows[0].sectorPrior60=NaN;
 assert.throws(()=>checkSectors(g));
 g.rows[0].sector='<bad label>';
 assert.throws(()=>checkSectors(g));
});
