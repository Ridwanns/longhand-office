import test from 'node:test';
import assert from 'node:assert/strict';
import {vessels,contracts,probabilities,passages,current} from '../scripts/market-observations.mjs';
import {episodes,attentionOn,matches,change,gateChange,esc} from '../observation-model.js';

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
