import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ANTM_PROFILE,verifiedFiling,validateIdxEvidence,historyRevision,missingHistoryRecords,observationFreshness,compareDefinedMetrics,validateIdxReviews,reportedEpsReconciliation,filingBookValue,validateSourceIntegrity} from '../source-integrity.js';
import {acquireReviewedFilings,longHistoryRevision} from '../scripts/source-integrity-data.mjs';
test('full US and IDX coverage validates every revision, including removed symbols',()=>{
 const at='2026-12-26T00:00:00Z',row=historyRevision(null,old);
 const histories=Array.from({length:8400},(_,i)=>({...row,id:'US:'+i}));
 const report={format:'longhand-source-integrity',version:1,generatedAt:at,publicationAt:at,histories,filings:[],quotes:[]};
 assert.equal(validateSourceIntegrity(report).histories.length,8400);
 histories.at(-1).status='invalid';
 assert.throws(()=>validateSourceIntegrity(report),/Invalid history revision evidence/);
 assert.throws(()=>validateSourceIntegrity({...report,histories:new Array(41000)}),/Invalid source integrity feed/);
});
const packet=(rows,at='2026-10-21T12:00:00Z')=>({identity:'yahoo:IDX:TEST:IDR:JKT:EQUITY',retrievedAt:at,rows:rows.map(([date,rawClose,adjustedClose=rawClose])=>({date,rawClose,adjustedClose,complete:true}))}),old=packet([['2026-10-19',100],['2026-10-20',110]],'2026-10-20T12:00:00Z');
test('new closed rows do not masquerade as revisions and original inputs stay immutable',()=>{const before=JSON.stringify(old),r=historyRevision(old,packet([['2026-10-19',100],['2026-10-20',110],['2026-10-21',120]]));assert.equal(r.status,'unchanged');assert.equal(r.commonRows,2);assert.equal(r.newRows,1);assert.equal(r.changedRows,0);assert.equal(JSON.stringify(old),before);});
test('every exact adjusted-only difference is reported without altering raw prices',()=>{const r=historyRevision(old,packet([['2026-10-19',100,99.999999],['2026-10-20',110]]));assert.equal(r.status,'adjusted-revision');assert.equal(r.adjustedChanges,1);assert.equal(r.rawChanges,0);assert.equal(r.samples[0].previous,100);assert.equal(r.samples[0].current,99.999999);});
test('raw source changes, null withdrawals and missing completed dates remain distinct',()=>{const r=historyRevision(old,packet([['2026-10-19',101]]));assert.equal(r.status,'revised');assert.equal(r.rawChanges,1);assert.equal(r.adjustedChanges,1);assert.equal(r.removedRows,1);const n=historyRevision(old,packet([['2026-10-19',null,null],['2026-10-20',110]]));assert.equal(n.changedRows,1);assert.equal(n.samples[0].current,null);});
test('unfinished current rows and expired rolling-window dates are not falsely withdrawn',()=>{const p=packet([['2026-10-20',110],['2026-10-21',120]]);p.rows[1].complete=false;const r=historyRevision(old,p);assert.equal(r.removedRows,0);assert.equal(r.newRows,0);assert.equal(r.commonRows,1);});
test('historical date backfills are revisions, distinct from ordinary new sessions',()=>{const before=packet([['2026-10-16',100],['2026-10-20',110]],'2026-10-20T12:00:00Z'),after=packet([['2026-10-16',100],['2026-10-19',105],['2026-10-20',110],['2026-10-21',115]]),r=historyRevision(before,after);assert.equal(r.status,'revised');assert.equal(r.backfilledRows,1);assert.equal(r.newRows,1);assert.equal(r.samples[0].date,'2026-10-19');assert.equal(r.samples[0].previous,null);});
test('an absent baseline or retained acquisition never becomes a fresh source match',()=>{assert.equal(historyRevision(null,old).status,'initial');assert.equal(historyRevision(old,structuredClone(old)).status,'same-vintage');assert.equal(historyRevision(old,{...old,identity:'yahoo:US:TEST:USD:NYQ:EQUITY'}).status,'identity-mismatch');assert.equal(historyRevision(old,{...old,retrievedAt:'2026-10-19T12:00:00Z'}).status,'older-acquisition');});
test('invalid dates, duplicates and nonfinite observations reject the comparison',()=>{for(const rows of [[['2026-02-31',1]],[['2026-10-20',1],['2026-10-20',1]],[['2026-10-20',Infinity]]])assert.throws(()=>historyRevision(null,packet(rows)));});
test('stale observation age remains separate from a recent successful acquisition',()=>{const now=Date.parse('2026-10-21T12:00:00Z'),r=observationFreshness({timestamp:'2025-02-06T10:00:00Z',retrievedAt:'2026-10-21T11:59:00Z'},now);assert.equal(r.status,'older-observation');assert.ok(r.ageDays>600&&r.acquisitionAgeDays<.01);assert.equal(observationFreshness(null,now).status,'unavailable');assert.equal(observationFreshness({timestamp:'2027-01-01',retrievedAt:'2026-10-21'},now).status,'unverified-date');});
test('provider TTM cannot be compared with annual/YTD or another currency/share basis',()=>{const a={ticker:'TEST',currency:'IDR',unit:'currency/share',key:'epsBasic',scope:'consolidated',basis:'basic',start:'2025-01-01',end:'2025-12-31',value:467,resolution:1};for(const change of [{start:null,end:null},{currency:'USD'},{basis:'diluted'},{scope:'standalone'},{start:'2026-01-01',end:'2026-06-30'}])assert.equal(compareDefinedMetrics(a,{...a,...change}).status,'not-comparable');assert.equal(compareDefinedMetrics(a,{...a,value:466.74,resolution:.01}).status,'within-rounding');assert.equal(compareDefinedMetrics(a,{...a,value:440}).status,'different');assert.equal(compareDefinedMetrics(a,a).status,'matched');});
const registry=JSON.parse(await readFile(new URL('../idx-primary-reviews.json',import.meta.url),'utf8'));
test('macro source report separates retained acquisition dates and rejects missing failure evidence',()=>{
 const at='2026-10-21T12:00:00Z',feed={format:'longhand-source-integrity',version:1,generatedAt:at,publicationAt:at,histories:[],filings:[],quotes:[],macroSources:[{id:'macro:us-gdp',status:'retained',retrievedAt:'2026-10-20T12:00:00Z',refreshAttemptAt:at,reason:'SYNTHETIC TEST ONLY: maintenance',sourceUrl:'https://fred.stlouisfed.org/graph/fredgraph.csv?id=GDPC1'}]};assert.equal(validateSourceIntegrity(feed),feed);
 for(const change of [s=>s.refreshAttemptAt=null,s=>s.reason=null,s=>s.refreshAttemptAt='2026-10-19T12:00:00Z',s=>s.status='verified']){const bad=structuredClone(feed);change(bad.macroSources[0]);assert.throws(()=>validateSourceIntegrity(bad));}
});
test('all committed primary facts retain valid source identities, periods, pages and units',()=>{assert.equal(validateIdxReviews(registry),registry);assert.equal(registry.reports.length,19);assert.equal(registry.reports.reduce((n,r)=>n+r.facts.length,0),121);for(const r of registry.reports)assert.equal(reportedEpsReconciliation(r).status,'within-rounding',r.id);});
test('rounding of a million-share denominator is propagated rather than pretending exact EPS',()=>{const r=registry.reports.find(r=>r.id==='BMRI-2025-FY'),v=reportedEpsReconciliation(r);assert.notEqual(v.computed,v.reported);assert.equal(v.status,'within-rounding');const changed=structuredClone(r);changed.facts.find(f=>f.key==='epsBasic').value=700;assert.equal(reportedEpsReconciliation(changed).status,'different');});
test('book value never substitutes weighted shares or a contradictory issued-share count',()=>{const bni=registry.reports.find(r=>r.id==='BBNI-2026-H1');assert.equal(filingBookValue(bni),null);const bca=registry.reports.find(r=>r.id==='BBCA-2026-H1'),get=k=>bca.facts.find(f=>f.key===k),e=get('equityOwners'),i=get('issuedShares'),t=get('treasuryShares'),r=filingBookValue(bca);assert.equal(r.value,e.value*e.scale/(i.value*i.scale-t.value*t.scale));assert.equal(r.asOf,'2026-06-30');});
test('tampered primary period, unit, location or page is rejected before any values display',()=>{for(const change of [r=>r.reports[0].documentUrl='http://issuer.test/file.pdf',r=>r.reports[0].facts[0].scale=1000000,r=>r.reports[0].facts[0].page=0,r=>r.reports[0].periodEnd='2099-12-31',r=>r.reports[0].facts[0].unit='shares',r=>r.reports[0].id='ADRO-1900-FY']){const r=structuredClone(registry);change(r);assert.throws(()=>validateIdxReviews(r));}});
test('issuer acquisition preserves review dates and flags changed PDFs instead of rewriting facts',async()=>{const bytes=Buffer.from('%PDF-1.7\nSYNTHETIC TEST ONLY\n'),sha=createHash('sha256').update(bytes).digest('hex'),review={...registry.reports[0],documentSha256:sha},r={format:registry.format,version:1,reports:[review]},before=JSON.stringify(r),ok=await acquireReviewedFilings(r,{fetcher:async()=>new Response(bytes),now:()=>new Date().toISOString()});assert.equal(ok[0].status,'matched');assert.equal(ok[0].review.reviewedAt,review.reviewedAt);const changed=await acquireReviewedFilings(r,{fetcher:async()=>new Response(Buffer.from('%PDF-1.7\nDIFFERENT TEST ONLY'))});assert.equal(changed[0].status,'changed');assert.equal(JSON.stringify(r),before);const failed=await acquireReviewedFilings(r,{fetcher:async()=>new Response('denied',{status:403})});assert.equal(failed[0].status,'unavailable');assert.equal(failed[0].acquiredSha256,null);});
test('non-PDF challenge pages never pass the primary document check',async()=>{const r=await acquireReviewedFilings({...registry,reports:[registry.reports[0]]},{fetcher:async()=>new Response('<html>TEST ONLY verification page</html>')});assert.equal(r[0].status,'unavailable');assert.match(r[0].reason,/non-PDF/);});
const oneReview=review=>({...registry,reports:[review]});
const evidence=record=>validateIdxEvidence({format:'longhand-idx-primary-evidence',version:1,
 publishedAt:new Date().toISOString(),researchTickers:[record.review.ticker],records:[record]});
test('BNI archive requires the exact reviewed bytes during an outage and cannot mask a changed filing',async()=>{
 const archived=Buffer.from('%PDF-1.7 TEST ONLY original');
 const review={...registry.reports.find(r=>r.ticker==='BBNI'),documentSha256:createHash('sha256').update(archived).digest('hex')};
 const acquire=async(readArchive,fetcher=async()=>new Response('denied',{status:403}))=>
  (await acquireReviewedFilings(oneReview(review),{readArchive,fetcher}))[0];
 const record=await acquire(async id=>{assert.equal(id,review.id);return archived;});
 evidence(record);assert.equal(record.status,'archived');assert.equal(record.acquiredSha256,null);
 assert.equal(record.archiveSha256,review.documentSha256);assert.ok(verifiedFiling(record));
 assert.throws(()=>evidence({...record,archiveSha256:'f'.repeat(64)}));
 assert.throws(()=>evidence({...record,acquiredSha256:review.documentSha256}));
 assert.equal((await acquire(async()=>Buffer.from('stale'))).status,'unavailable');
 assert.equal((await acquire(async()=>{throw Error('unavailable');})).status,'unavailable');
 assert.equal((await acquire(async()=>archived,async()=>new Response('%PDF-1.7 changed'))).status,'changed');
});
test('Only the original ASX review can use the complete document comparison',async()=>{
 const review=registry.reports.find(r=>r.id===ANTM_PROFILE.id);
 const acquire=async(r,contentHash)=>(await acquireReviewedFilings(oneReview(r),{
  contentHash,fetcher:async()=>new Response('%PDF-1.7 TEST ONLY wrapped')
 }))[0];
 const ok=async()=>ANTM_PROFILE.digest,record=await acquire(review,ok);
 evidence(record);assert.equal(record.status,'equivalent');assert.ok(verifiedFiling(record));
 assert.notEqual(record.acquiredSha256,review.documentSha256);
 assert.throws(()=>evidence({...record,contentSha256:'f'.repeat(64)}));
 assert.throws(()=>evidence({...record,acquiredSha256:review.documentSha256}));
 for(const hash of [async()=>null,async()=>{throw Error('PDF read failure');},async()=>'0'.repeat(64)]){
  const result=await acquire(review,hash);assert.equal(result.status,'changed');assert.ok(!verifiedFiling(result));
 }
 assert.equal((await acquire({...review,currency:'USD'},ok)).status,'changed');
 assert.equal((await acquire(registry.reports[0],ok)).status,'changed');
});

test('baseline-only histories remain visible when current acquisition has no history',()=>{const r=missingHistoryRecords([{market:'IDX',ticker:'TEST',retrievedAt:'2026-10-20T12:00:00Z'}],[],'2026-10-21T12:00:00Z');assert.equal(r.length,1);assert.equal(r[0].id,'IDX:TEST');assert.equal(r[0].status,'unavailable');assert.match(r[0].reason,/no current acquired history/);});
test('retained long-series refresh failure is carried even when source vintage did not change',()=>{const e={category:'commodities',symbol:'GC=F',quote:{provider:'yahoo',currency:'USD',instrumentType:'FUTURE',exchange:'CMX',exchangeTimezoneName:'America/New_York',retrievedAt:'2026-10-20T12:00:00Z',history:[{date:'2026-10-19',close:100}]}},r=longHistoryRevision(e,{...e,refreshError:'TEST ONLY HTTP 403',refreshAttemptAt:'2026-10-21T12:00:00Z'});assert.equal(r.status,'same-vintage');assert.equal(r.refreshFailed,true);assert.match(r.reason,/HTTP 403/);});
test('an undeclared source calendar cannot become a confirmed closed-history comparison',()=>{const e={category:'commodities',symbol:'GC=F',quote:{provider:'yahoo',currency:'USD',instrumentType:'FUTURE',exchange:'CMX',retrievedAt:'2026-10-20T12:00:00Z',history:[{date:'2026-10-19',close:100}]}},r=longHistoryRevision(e,e);assert.equal(r.status,'unverified-calendar');});
