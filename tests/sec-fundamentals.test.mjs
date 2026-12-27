import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSecAnnual,validateSecFeed,secEvidence} from '../sec-fundamentals-contract.js';
import {collectSecEvidence} from '../scripts/sec-fundamentals.mjs';
test('temporary SEC failures retry the same endpoint once without changing issuer identity',async()=>{
 const urls=[];
 const feed=await collectSecEvidence({tickers:['TEST'],fetcher:async url=>{
  urls.push(url);
  if(urls.length===1)return {ok:false,status:503};
  return {ok:true,text:async()=>JSON.stringify(url.includes('company_tickers')?{0:{ticker:'TEST',cik_str:1}}:fixture())};
 }});
 assert.equal(urls.length,3);
 assert.equal(urls[0],urls[1]);
 assert.equal(feed.records[0].status,'available');
});
test('SEC access denial during fact retrieval stops further requests',async()=>{
 let calls=0;
 const feed=await collectSecEvidence({tickers:['TEST','AAA'],fetcher:async()=>{
  if(++calls===1)return {ok:true,text:async()=>JSON.stringify([{ticker:'TEST',cik_str:1},{ticker:'AAA',cik_str:2}])};
  return {ok:false,status:403};
 }});
 assert.equal(calls,2);
 assert.ok(feed.records.every(r=>r.status==='unavailable'&&r.reason.includes('403')&&r.reason.includes('OFFICE_SEC_USER_AGENT')));
});
const retrievedAt='2026-10-14T00:00:00.000Z',accn='0000000001-26-000001',opts={ticker:'TEST',cik:'0000000001',retrievedAt};
const annual=(val,extra={})=>({start:'2025-01-01',end:'2025-12-31',filed:'2026-02-01',accn,form:'10-K',val,...extra});
function fixture(){return {cik:1,entityName:'SYNTHETIC TEST ONLY',facts:{'us-gaap':{
 EarningsPerShareDiluted:{units:{'USD/shares':[annual(4)]}},
 NetIncomeLoss:{units:{USD:[annual(400)]}},
 RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:[annual(2000)]}},
 NetCashProvidedByUsedInOperatingActivities:{units:{USD:[annual(600)]}},
 WeightedAverageNumberOfDilutedSharesOutstanding:{units:{shares:[annual(100)]}},
 PaymentsToAcquirePropertyPlantAndEquipment:{units:{USD:[annual(150)]}},
 Assets:{units:{USD:[{end:'2025-12-31',filed:'2026-02-01',accn,form:'10-K',val:3000}]}}
 }}};}
const metric=(r,key)=>r.annual.facts.find(x=>x.key===key);
test('same-filing reported annual figures retain units and reconcile to independent EPS example',()=>{const r=projectSecAnnual(fixture(),opts);assert.equal(r.status,'available');assert.equal(metric(r,'netIncome').value/metric(r,'dilutedShares').value,4);assert.equal(metric(r,'eps').value,4);assert.equal(metric(r,'revenue').value,2000);assert.equal(metric(r,'assets').value,3000);assert.equal(metric(r,'capex').value,150);assert.equal(metric(r,'equity').value,null);assert.match(secEvidence(r),/Annual values are not TTM/);validateSecFeed({format:'longhand-sec-annual-facts',version:1,publishedAt:retrievedAt,records:[r]});});
test('older or different filing values never fill gaps in the selected annual filing',()=>{const f=fixture();f.facts['us-gaap'].StockholdersEquity={units:{USD:[annual(1000,{start:undefined,accn:'0000000001-25-000001'})]}};f.facts['us-gaap'].NetIncomeLoss.units.USD.push(annual(999,{start:'2025-10-01',accn:'0000000001-26-000003',form:'10-Q'}));const r=projectSecAnnual(f,opts);assert.equal(metric(r,'equity').value,null);assert.equal(metric(r,'netIncome').value,400);});
test('filing amendments select their own facts and do not stitch original filing metrics',()=>{const f=fixture();f.facts['us-gaap'].EarningsPerShareDiluted.units['USD/shares'].push(annual(3,{filed:'2026-03-01',accn:'0000000001-26-000002',form:'10-K/A'}));const r=projectSecAnnual(f,opts);assert.equal(r.annual.form,'10-K/A');assert.equal(metric(r,'eps').value,3);assert.equal(metric(r,'netIncome').value,null);});
test('competing standard revenue tags are withheld rather than silently prioritized',()=>{const f=fixture();f.facts['us-gaap'].Revenues={units:{USD:[annual(2100)]}};const r=projectSecAnnual(f,opts);assert.equal(metric(r,'revenue').value,null);assert.match(metric(r,'revenue').reason,/Competing/);});
test('future filings, quarterly durations, other units and numeric strings cannot replace annual facts',()=>{const f=fixture();f.facts['us-gaap'].EarningsPerShareDiluted.units['USD/shares'].push(annual(99,{filed:'2027-01-01',end:'2026-12-31',start:'2026-01-01'}),annual(9,{start:'2025-10-01'}),annual('88'));f.facts['us-gaap'].RevenueFromContractWithCustomerExcludingAssessedTax.units.IDR=[annual(999999)];assert.equal(metric(projectSecAnnual(f,opts),'eps').value,4);});
test('unsupported foreign/custom-only data is unavailable, not zero or fabricated USD',()=>{const f={cik:1,entityName:'SYNTHETIC TEST ONLY',facts:{'ifrs-full':{Revenue:{units:{EUR:[annual(99,{form:'20-F'})]}}}}};const r=projectSecAnnual(f,opts);assert.equal(r.status,'unavailable');assert.equal(r.annual,null);assert.match(r.reason,/No supported/);assert.throws(()=>projectSecAnnual({...f,cik:2},opts),/identity/);});
test('feed validates identity, duplicates, actual dates, units and acquisition chronology',()=>{const r=projectSecAnnual(fixture(),opts),f={format:'longhand-sec-annual-facts',version:1,publishedAt:retrievedAt,records:[r]};for(const edit of [x=>x.records.push(structuredClone(r)),x=>x.records[0].cik=1,x=>x.records[0].currency='IDR',x=>x.records[0].annual.end='2025-02-30',x=>x.records[0].annual.facts[0].unit='IDR',x=>x.publishedAt='2026-01-01T00:00:00.000Z']){const b=structuredClone(f);edit(b);assert.throws(()=>validateSecFeed(b));}});
test('HTTP403 remains explicit missing evidence without retries or issuer endpoint probing',async()=>{const urls=[];const f=await collectSecEvidence({tickers:['TEST','AAA'],fetcher:async url=>{urls.push(url);return {ok:false,status:403};}});assert.equal(urls.length,1);assert.ok(f.records.every(r=>r.status==='unavailable'&&r.annual===null&&r.reason.includes('HTTP 403')));});
test('collector resolves declared identity, uses official hosts and leaves absent mapping unavailable',async()=>{const urls=[];const f=await collectSecEvidence({tickers:['TEST','MISS'],fetcher:async(url,options)=>{urls.push(url);assert.equal(options.redirect,'error');assert.ok(options.headers['User-Agent'].includes('LonghandOffice'));return {ok:true,text:async()=>JSON.stringify(url.includes('company_tickers')?{0:{ticker:'TEST',cik_str:1}}:fixture())};}});assert.equal(urls.length,2);assert.equal(f.records[0].status,'available');assert.equal(f.records[1].status,'unavailable');assert.ok(urls.every(u=>['www.sec.gov','data.sec.gov'].includes(new URL(u).hostname)));});
