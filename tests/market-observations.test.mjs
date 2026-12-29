import test from 'node:test';
import assert from 'node:assert/strict';
import {vessels,contracts,probabilities,passages,current} from '../scripts/market-observations.mjs';
import {episodes,attentionOn,matches,change,gateChange,esc,policySeries} from '../observation-model.js';

test('Policy rates skip missing days, use the last available comparison and keep basis-point units',()=>{
 const report=(date,value)=>({date,value,status:'reported'});
 const id='bis-IDN-policy-D',observations=[
  report('2026-12-28',5.25),report('2025-12-27',5),report('2026-01-02',4.75),
  {date:'2026-12-29',value:null,status:'missing'},report('2026-12-26',5.25)
 ];
 const series=[{id,observations},{id:'bis-IDN-policy-M',observations}];
 const [row]=policySeries({series},{IDN:'Indonesia'});
 assert.equal(row.date,'2026-12-28');assert.equal(row.rate,5.25);assert.equal(row.move,25);
 assert.deepEqual(row.events.map(e=>e.bp),[-25,50]);
 assert.equal(policySeries({series:[{id,observations:observations.filter(x=>x.date.startsWith('2026'))}]},{IDN:'Indonesia'})[0].move,null);
});

test('AIS keeps distinct observed fixes and omits unavailable speed, course and unknown types',()=>{
 const t=Date.now(),meta=[{name:'S',shipType:70,mmsi:123}];
 const dataset=time=>({features:[{mmsi:123,geometry:{coordinates:[20,60]},properties:{timestampExternal:time,sog:102.3,cog:360}}]});
 const first=vessels(dataset(t-2000),meta),again=vessels(dataset(t-2000),meta,first);
 const row=vessels(dataset(t),meta,again).rows[0];
 assert.equal(row.track.length,2);assert.equal(row.course,null);assert.equal(row.speed,null);
 assert.equal(matches([row],'123','Cargo').length,1);
 assert.throws(()=>vessels(dataset(t-86400001),meta));assert.throws(()=>vessels(dataset(t),[]));
});
test('Published passage comparisons require a nonzero reference exactly one week earlier',()=>{
 const data=passages('head\n2026/12/01,2026,12,1,chokepoint5,Malacca,0,0,0,0,3,5,8\n2026/12/08,2026,12,8,chokepoint5,Malacca,0,0,0,0,5,7,12');
 assert.equal(gateChange(data.rows[0].series),50);assert.equal(gateChange([['2026-12-08',5]]),null);
 assert.equal(gateChange([['2026-12-01',0],['2026-12-08',4]]),null);
});
test('Only open, binary, valid and unique Manifold contracts survive',()=>{
 const m={id:'example',question:'Bitcoin?',outcomeType:'BINARY',token:'MANA',closeTime:20,volume:21,probability:.3,url:'https://manifold.markets/demo/abc',uniqueBettorCount:12};
 assert.equal(contracts([m,m],10).length,1);
 for(const bad of [{isResolved:true},{closeTime:9},{probability:1.1},{url:'javascript:test'},{token:'other'}])assert.equal(contracts([{...m,...bad}],10).length,0);
 assert.equal(esc('<b>'), '&lt;b&gt;');
});
test('Missing 24-hour probability stays unknown and is distinct from a zero price',()=>{
 const d=86400000,bets=[{createdTime:3*d,probAfter:.7},{createdTime:d,probAfter:0}];
 assert.equal(change({p:.7,...probabilities(bets,3*d)}),70);
 assert.equal(change({p:.7,...probabilities(bets.slice(0,1),3*d)}),null);
});
test('Drawdown series distinguishes recovered and open episodes',()=>{
 const r=episodes([[1,4],[2,3],[3,4],[4,2]]);
 assert.equal(r.periods[0].depth,-50);assert.equal(r.periods[0].end,null);assert.deepEqual(r.periods[1].end,[3,4]);
});
test('Readership ratio uses the preceding observations only',()=>{
 const arr=Array.from({length:29},(_,i)=>[i,i===28?24:12]);
 assert.equal(attentionOn(arr,27).ratio,null);assert.equal(attentionOn(arr,28).ratio,2);
});
test('No arbitrary source URLs or prototype properties',async()=>{
 await assert.rejects(current('constructor'));await assert.rejects(current('https://example.org/'));
});

test('Observation asset manifest includes only named application files and dated snapshots',async()=>{
 const {datasets,observationAssets,serveObservations}=await import('../scripts/observation-assets.mjs');
 const {readFile}=await import('node:fs/promises');
 for(const asset of observationAssets)assert.match(asset,/^[a-z-]+\.(?:js|json|css|webp)$/);
 for(const key of datasets){
  const body=JSON.parse(await readFile(new URL('../observations-'+key+'.json',import.meta.url)));
  assert.ok(Number.isFinite(Date.parse(body.at)),key);
  assert.ok(Array.isArray(body.rows)&&body.rows.length>0,key);
 }
 const url=new URL('http://localhost/observations-ships.json?refresh=1');
 const req={method:'GET',headers:{'sec-fetch-site':'cross-site'}};
 let result;
 const res={writeHead(code){result=code;return this;},end(){}};
 assert.ok(await serveObservations(req,res,url,'observations-ships.json'));
 assert.equal(result,403);
 assert.equal(await serveObservations(req,res,url,'observations-unknown.json'),false);
});
test('Bundled maritime, prediction and aviation datasets retain their boundaries',async()=>{
 const {readFile}=await import('node:fs/promises');
 const load=async key=>JSON.parse(await readFile(new URL('../observations-'+key+'.json',import.meta.url)));
 const [planes,ships,events,ports]=await Promise.all(['jets','ships','predictions','traffic'].map(load));
 for(const p of planes.rows)assert.deepEqual(Object.keys(p).filter(k=>['r','hex','flight','owner'].includes(k)),[]);
 for(const s of ships.rows){
  assert.deepEqual(s.track.at(-1),[s.t,s.lon,s.lat]);
  assert.ok(s.track.every(([t],i)=>!i||t>s.track[i-1][0]));
 }
 for(const m of events.rows){
  assert.ok(m.p>=0&&m.p<=1&&m.close>Date.parse(events.at));
  assert.ok(m.series.every(([time,p])=>time<=Date.parse(events.at)&&p>=0&&p<=1));
 }
 for(const row of ports.rows)assert.ok(row.series.every(([day],i)=>!i||day>row.series[i-1][0]));
});

test('Open Waters coverage handles the dateline and only uses bounded areas for close views',async()=>{
 const {coverage,positions,decodeTile}=await import('../marine-data.js');
 for(const [lon,lat,w,h] of [[0,10,360,180],[118,-3,53,25],[179,3,24,25],[-175,80,100,40]]){
  const paths=coverage(lon,lat,w,h);
  assert.ok(paths.length>0&&paths.length<=16);
  assert.equal(new Set(paths).size,paths.length);
  for(const path of paths){
   const [,type,z,x,y]=path.split('/');
   assert.equal(type,'tiles');
   assert.ok(x>=0&&x<2**z&&y>=0&&y<2**z);
  }
 }
 assert.match(coverage(106.9,-6,1,.55)[0],/^\?bbox=-6\.27500,106\.40000,-5\.72500,107\.40000$/);
 assert.throws(()=>decodeTile(Uint8Array.of(26,228,1),0,0,0,0));
 const report={geometry:{coordinates:[106.9,-6]},properties:{mmsi:525000111,source:'aishub',type:72,kind:'vessel',position_at:'2026-10-15T00:00:00Z',sog:102.3,cog:360}};
 const first=positions({features:[report]});
 assert.equal(first[0].speed,null);assert.equal(first[0].course,null);
 assert.equal(first[0].type,'Cargo');assert.equal(first[0].source,'aishub');
 report.properties.position_at='2026-10-15T00:03:00Z';
 assert.equal(positions({features:[report]},first)[0].track.length,2);
 report.properties.source='unverified';
 assert.equal(positions({features:[report]}).length,0);
});
test('Prediction venues retain two-sided binary quotes and reject missing or misleading fields',async()=>{
 const {venueContracts}=await import('../scripts/market-observations.mjs');
 const q={source:'kalshi',active:true,closed:false,quotable:true,quote_tier:'firm',price_basis:'midpoint',
  outcomes:['Yes','No'],probability:.43,best_ask:.44,best_bid:.42,id:'A',event_id:'B',pdata_url:'https://pdata.world/events/kalshi/B',
  question:'Will the Fed cut interest rates?',end_date:'2026-07-01',updated_at:'2026-05-01',volume:10,volume_24hr:2,chart_24h:[.45,.43],prob_24h_change:null};
 const run=patch=>venueContracts([{...q,...patch}],Date.parse('2026-06-01'));
 const [m]=run({});
 assert.equal(m.type,'Rates');assert.equal(m.venue,'Kalshi');assert.equal(change(m),null);
 assert.equal(change(run({prob_24h_change:-.02})[0]),-2);
 for(const bad of [{best_bid:null},{quote_tier:'one_sided'},{end_date:'2025-04-05'},{price_warning:'Thin'},{pdata_url:'https://example.com'},{source:'constructor'},{outcomes:['No','Yes']}]){
  assert.deepEqual(run(bad),[]);
 }
});

test('Track replay accepts ordered fixes for the selected vessel only',async()=>{
 const {trackPoints}=await import('../marine-data.js');
 const feature={properties:{mmsi:525123456,times:['2026-10-15T00:00:00Z','2026-10-15T00:05:00Z','2026-10-14T23:00:00Z']},
  attribution:{aishub:'AIS'},geometry:{type:'LineString',coordinates:[[105,1],[105.1,1],[104,1]]}};
 assert.equal(trackPoints(feature,525123456).length,2);
 assert.throws(()=>trackPoints(feature,123456789));
 assert.throws(()=>trackPoints({...feature,attribution:{unknown:''}},525123456));
});
