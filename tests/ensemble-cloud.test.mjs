import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {openState,seal,unseal,compactWave,restoreWave,US_TIME,US_DATE} from '../scripts/ensemble-state.mjs';
import {progress,runGroup,acquireUS,reviewCloud} from '../scripts/ensemble-cloud.mjs';
import {installReview,publicReview} from '../scripts/ensemble-report.mjs';
import {FORWARD_MODELS} from '../prediction-math.js';
import {freezeWave} from '../scripts/ensemble-forward.mjs';

const at='2027-01-04T12:00:00.000Z',cutoff='2027-01-04',key=randomBytes(32);
const mockNow=(t,value=at)=>t.mock.timers.enable({apis:['Date'],now:Date.parse(value)});
async function folder(t){
 const parent=resolve(tmpdir()),dir=await mkdtemp(join(parent,'longhand-cloud-test-'));
 t.after(async()=>{if(dirname(dir)===parent)await rm(dir,{recursive:true,force:true});});
 return dir;
}
function sample(market='IDX',end=cutoff,n=0){
 const currency=market==='US'?'USD':'IDR',ticker='TEST';
 const rows=[];
 for(let d=Date.parse(end);rows.length<350;d-=86400000){
  if(![0,6].includes(new Date(d).getUTCDay()))rows.unshift({date:new Date(d).toISOString().slice(0,10),adjustedClose:100,rawClose:100,complete:true});
 }
 for(let i=1;i<=n;i++)rows.push({date:new Date(Date.parse(end)+i*86400000).toISOString().slice(0,10),adjustedClose:100+i,rawClose:100+i,complete:true});
 const metadata={market,ticker,listing:market==='US'?'NMS':'JKT',currency,timezone:market==='US'?'America/New_York':'Asia/Jakarta',
  instrumentType:'EQUITY',provider:'yahoo',sourceUrl:'https://finance.yahoo.com/quote/TEST'+(market==='US'?'/':'.JK/'),
  sourceHash:'a'.repeat(64),retrievedAt:at,corporateActions:{}};
 const entry={market,currency,ticker,rows:rows.length,retrievedAt:at,latestCompleted:end,latestCompletedUsable:true,modelCutoff:end,modelObservations:350};
 return {entry,history:{metadata,rows}};
}
function mockPub(market,end,n){
 const {entry,history}=sample(market,end,n);
 const refs=market==='US'?['AAPL','AMZN','NVDA']:['BBCA','BBRI','BMRI'];
 const tickers=refs.map(ticker=>({...entry,ticker}));
 if(market==='IDX')tickers.push(entry);
 return {source:{publishedAt:at},history:async()=>history,entries:()=>tickers,read:()=>JSON.stringify(history),data:history};
}
const points=[5,20].map(()=>({values:Object.fromEntries(FORWARD_MODELS.map(k=>[k,0]))}));
function us(){return {market:'US',cutoff:US_DATE,registeredAt:US_TIME,members:[{ticker:'TEST',basePrice:100,points}]};}
function initialReport(){
 const windows=[5,20].map(h=>({h,pending:5798,scored:0,withheld:0,scores:[]}));
 return {version:1,at,publishedAt:at,groups:[{market:'US',cutoff:US_DATE,asOf:US_DATE,registeredAt:US_TIME,checkedAt:at,sessions:0,windows},
  {market:'IDX',cutoff:'2026-12-30',windows:[]}]};
}

test('Only the original full US wave can migrate. Missing state never causes a new US registration',async t=>{
 const dir=await folder(t);
 const state=await openState(dir,key);
 await assert.rejects(state.load('US'),/Missing frozen/);
 assert.throws(()=>compactWave(us(),'a'.repeat(64)),/original/);
 assert.throws(()=>restoreWave({market:'US',rows:[]},'US'));
});
test('Encrypted records are bound to their name and reject corruption and wrong credentials',()=>{
 const bytes=seal('US-wave.sealed',us(),key);
 assert.deepEqual(unseal('US-wave.sealed',bytes,key),us());
 assert.throws(()=>unseal('IDX-wave.sealed',bytes,key));
 assert.throws(()=>unseal('US-wave.sealed',bytes,randomBytes(32)));
 bytes[14]^=1;
 assert.throws(()=>unseal('US-wave.sealed',bytes,key));
});
test('IDX stays unregistered on a stale close and freezes a complete pair only before a possible next open',async t=>{
 mockNow(t);
 const dir=await folder(t),state=await openState(dir,key);
 const {entry,history}=sample(),read=()=>JSON.stringify(history);
 const source={publishedAt:at};
 assert.ok((await freezeWave('IDX',[{...entry,latestCompleted:'2026-12-30'}],source,read)).waiting);
 assert.ok((await freezeWave('IDX',[entry],source,read,()=> '2027-01-05T02:00:00Z')).waiting);
 assert.equal(await state.load('IDX'),null);
 const wave=await freezeWave('IDX',[entry],source,read);
 await state.register(wave,'b'.repeat(64));
 await assert.rejects(state.register(wave,'c'.repeat(64)),/EEXIST/);
 const record=await state.load('IDX');
 assert.equal(record.wave.members[0].points.length,2);
 assert.equal(record.wave.registeredAt,at);
 assert.ok(!(await readFile(join(dir,'IDX-wave.sealed'))).includes('TEST'));
 t.mock.timers.setTime(Date.parse('2027-02-15T22:00:00Z'));
 const p=mockPub('IDX',cutoff,5);
 const first=await runGroup(record,p,{delay:0});
 assert.equal(first.windows[0].scored,1);
 assert.equal(first.windows[1].pending,1);
 assert.ok(Math.abs(first.windows[0].scores[0].rmse-Math.log(1.05))<1e-10);
 const saved=await state.load('IDX');
 assert.deepEqual(await runGroup(saved,p),first);
 assert.equal(saved.prior.size,1);
 const later=mockPub('IDX',cutoff,20);
 later.data.rows[352].adjustedClose+=3;
 const changed=await runGroup(saved,later);
 assert.equal(changed.windows[0].withheld,1);
 assert.equal(changed.windows[1].scored,1);
 assert.equal((await state.load('IDX')).prior.size,2);
 const proof=(await readdir(dir)).find(n=>n.includes('proof-000000'));
 await writeFile(join(dir,proof),Buffer.alloc(32));
 await assert.rejects(state.load('IDX'));
});
test('US stocks beyond the public subset are scored on their own observations and source outages never certify results',async t=>{
 mockNow(t,'2027-02-15T22:00:00Z');
 const wave=us(),record={wave,prior:new Map(),save:async()=>{}};
 const prior=mockPub('US',US_DATE,4);
 const waiting=await runGroup(record,prior,{getUS:async()=>assert.fail('premature download')});
 assert.equal(waiting.windows[0].pending,1);
 const p=mockPub('US',US_DATE,5);
 assert.equal((await progress(wave,p)).sessions,5);
 await assert.rejects(runGroup(record,p,{delay:0,getUS:async()=>null}),/outage/);
 const r=await runGroup(record,p,{delay:0,getUS:async()=>p.data});
 assert.equal(r.windows[0].scored,1);
 assert.equal(r.windows[0].scores.length,4);
 assert.equal(r.windows[1].pending,1);
 const broken={...p,entries:()=>p.entries().slice(0,2)};
 await assert.rejects(progress(wave,broken),/reference/);
 await assert.rejects(reviewCloud({load:async()=>null},{...p,entries:()=>[]}),/IDX directory/);
});
test('A retry on the same close requests only missing stocks and preserves the first score',async t=>{
 mockNow(t,'2027-02-15T22:00:00Z');
 const wave=us(),p=mockPub('US',US_DATE,5);
 wave.members.push({...wave.members[0],ticker:'MORE'});
 const record={wave,prior:new Map(),save:async(_,state)=>{record.previous=state;}};
 const first=await runGroup(record,p,{delay:0,getUS:async t=>t==='TEST'?p.data:null});
 assert.equal(first.windows[0].scored,1);
 assert.equal(first.windows[0].withheld,1);
 const calls=[];
 const retry=await runGroup(record,p,{delay:0,getUS:async ticker=>{
  calls.push(ticker);
  return {...p.data,metadata:{...p.data.metadata,ticker,sourceUrl:'https://finance.yahoo.com/quote/MORE/'}};
 }});
 assert.deepEqual(calls,['MORE']);
 assert.equal(retry.windows[0].scored,2);
 assert.equal(retry.windows[0].withheld,0);
 assert.equal(record.prior.size,2);
});

test('The direct daily adapter checks source identity, dates and adjusted prices',async t=>{
 mockNow(t);
 const chart={chart:{result:[{meta:{symbol:'TEST',exchangeName:'NMS',currency:'USD',instrumentType:'EQUITY',exchangeTimezoneName:'America/New_York'},
  timestamp:[Date.parse('2026-12-31T14:30:00Z')/1000],indicators:{quote:[{close:[100]}],adjclose:[{adjclose:[99]}]}}]}};
 const fetcher=async()=>Response.json(chart);
 const h=await acquireUS('TEST',US_DATE,US_DATE,fetcher);
 assert.equal(h.rows[0].adjustedClose,99);
 assert.equal(h.rows[0].date,US_DATE);
 await assert.rejects(acquireUS('WRONG',US_DATE,US_DATE,fetcher),/ticker/);
 await assert.rejects(acquireUS('TEST',US_DATE,US_DATE,async()=>new Response(null,{status:429})),{status:429});
});
test('Pages receives only bounded aggregate metrics, never source rows or arbitrary branch content',async t=>{
 mockNow(t);
 const input=initialReport();
 input.groups[0].members=['hidden'];
 input.groups[1].reason='hidden';
 input.groups[0].windows[0].extra='hidden';
 assert.ok(!JSON.stringify(publicReview(input)).includes('hidden'));
 for(const mutate of [x=>x.groups.pop(),x=>x.groups[0].windows[0].pending--,x=>x.groups[0].cutoff='2026-12-30',
  x=>x.groups[0].windows[0].scores.push({name:'Unknown'}),x=>x.groups[0].registeredAt='2027-01-02T00:00:00Z']){
  const copy=structuredClone(input);mutate(copy);assert.throws(()=>publicReview(copy));
 }
 const file=join(await folder(t),'ensemble-review.json');
 await installReview(file,async()=>input);
 const out=await readFile(file,'utf8');
 assert.deepEqual(JSON.parse(out),publicReview(input));
 await assert.rejects(installReview(file,async()=>({})));
 assert.equal(await readFile(file,'utf8'),out);
});
