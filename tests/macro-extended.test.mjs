import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {EXTENDED_SERIES,BIS_CPI,validateMacroExtended} from '../macro-extended-contract.js';
import {bisArchiveRows,collectMacroExtended,extendedCsv,projectExtendedBis,projectExtendedEuro,projectExtendedFred} from '../scripts/macro-extended-data.mjs';
import {extendedCandidates,rateCandidates,extendedSummary,renderExtendedRates} from '../macro-extended-ui.js';
import {releaseCandidates,renderReleaseDesk} from '../macro-releases-ui.js';
const stamp='2026-10-18T13:44:28Z',now=Date.parse(stamp),hash='a'.repeat(64),row=(date,value)=>({date,value,status:value===null?'missing':'reported'});
const item=(id,observations=[],error)=>({id,unit:EXTENDED_SERIES[id].unit,frequency:EXTENDED_SERIES[id].frequency,sourceUrl:EXTENDED_SERIES[id].sourceUrl,retrievedAt:stamp,sourceHash:hash,observations,...(error?{error}:{})});
const fixture=()=>({format:'longhand-macro-extended',version:1,generatedAt:stamp,series:Object.keys(EXTENDED_SERIES).map(id=>item(id,[],'TEST ONLY not collected'))});
const policyArchive=(values=['2026-10-13','-0.75','P','0','F'])=>({sourceHash:hash,series:{
 'D.CH':{rows:[values],notes:'Swiss National Bank'},'M.CH':{rows:[['2026-09','0','A','0','F']],notes:''}
}});
test('Archive records retain policy flags, period and source notes and reject invalid units and flags',()=>{
 const project=values=>bisArchiveRows(policyArchive(values),'bis-CHE-policy-D');
 const s=project();
 assert.equal(s.sourceArchive,'WS_CBPOL');
 assert.match(s.sourceNotes,/Swiss National Bank/);
 assert.deepEqual(s.observations,[{date:'2026-10-13',value:-.75,status:'provisional',sourceFlag:'P'}]);
 for(const [i,v] of [[0,'2026-10'],[1,null],[2,'M'],[3,'2'],[4,'C'],[5,'extra']]){
  const fields=['2026-10-13','0','A','0','F'];fields[i]=v;
  assert.throws(()=>project(fields));
 }
 assert.throws(()=>bisArchiveRows(policyArchive(),'bis-CHN-inflation'));
});
test('Only the matching BIS dataset can be credited with an available observation',()=>{
 const f=fixture(),id='bis-CHE-policy-D',s=item(id,[row('2026-10-13',1)]);
 f.series[f.series.findIndex(x=>x.id===id)]=s;
 s.sourceArchive='WS_CBPOL';validateMacroExtended(f,now);
 for(const bad of ['WS_LONG_CPI','https://example.org',null]){
  s.sourceArchive=bad;assert.throws(()=>validateMacroExtended(f,now),/archive/);
 }
 s.sourceArchive='WS_CBPOL';
 f.series.find(x=>x.id==='euro-DEU-yield').sourceArchive='WS_CBPOL';
 assert.throws(()=>validateMacroExtended(f,now),/archive/);
});
test('A transient BIS error retrieves a dataset once for daily and monthly records and fails closed on archive error',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'office-bis-')),calls=[];
 const options={directory,report:()=>{},fetchBulk:async provider=>{
  calls.push(provider);
  if(provider==='bisCpi')throw Error('TEST ONLY corrupt ZIP');
  return policyArchive();
 }};
 try{
  const collect=message=>collectMacroExtended({...options,fetchText:async()=>{throw Error(message);}});
  const feed=await collect('Official source HTTP 503');
  assert.deepEqual(calls,['bisPolicy','bisCpi']);
  const get=id=>feed.series.find(s=>s.id===id);
  assert.equal(get('bis-CHE-policy-D').sourceHash,hash);
  assert.equal(get('bis-CHE-policy-M').observations[0].value,0);
  assert.match(get('bis-CHN-inflation').error,/archive unavailable/);
  assert.equal(get('euro-DEU-yield').sourceArchive,undefined);
  for(const error of ['Official source HTTP 403','Official source HTTP 429','SDMX CSV columns changed.']){
   const denied=await collect(error);
   assert.ok(denied.series.every(s=>!s.sourceArchive));
  }
  assert.equal(calls.length,2);
 }finally{
  await unlink(join(directory,'macro-extended.json'));
  await rmdir(directory);
 }
});
test('Additional series cover real named sources and exclude BIS interpolated Australian and NZ monthly CPI',()=>{assert.equal(Object.keys(EXTENDED_SERIES).length,123);assert.ok(!EXTENDED_SERIES['bis-AUS-inflation']&&!EXTENDED_SERIES['bis-NZL-inflation']);assert.equal(EXTENDED_SERIES['review-NZL-inflation'].frequency,'Q');assert.equal(EXTENDED_SERIES['review-AUS-inflation'].frequency,'M');assert.match(BIS_CPI,/\.771\?/);});
test('SDMX CSV handles metadata commas, escaped quotes and multiline notes without changing numbers',()=>{assert.deepEqual(extendedCsv('A,B\r\n"source, with ""quotes""","line one\nline two"\r\n'),[{A:'source, with "quotes"',B:'line one\nline two'}]);for(const s of ['A,A\n1,2','A,B\n1','A,B\n"broken,2'])assert.throws(()=>extendedCsv(s));});
const bis=(value='0',status='A')=>({DATAFLOW:'BIS:WS_CBPOL(1.0)',FREQ:'D',REF_AREA:'CH',UNIT_MEASURE:'368',UNIT_MULT:'0',TIME_PERIOD:'2026-10-13',OBS_VALUE:value,OBS_STATUS:status,OBS_CONF:'F',SOURCE_REF:'Swiss National Bank'});
test('BIS policy retains zero and negative rates, missing NaN never becomes zero, and source notes survive',()=>{assert.equal(projectExtendedBis([bis()],'bis-CHE-policy-D').observations[0].value,0);assert.equal(projectExtendedBis([bis('-0.75')],'bis-CHE-policy-D').observations[0].value,-.75);assert.equal(projectExtendedBis([bis('NaN','M')],'bis-CHE-policy-D').observations[0].value,null);assert.match(projectExtendedBis([bis()],'bis-CHE-policy-D').sourceNotes,/Swiss National Bank/);});
test('BIS changed flow, units, multiplier, confidentiality and contradictory status are rejected',()=>{for(const fields of [{DATAFLOW:'WRONG'},{UNIT_MEASURE:'628'},{UNIT_MULT:'2'},{OBS_CONF:'C'},{OBS_STATUS:'M'},{TIME_PERIOD:'2026-10'}])assert.throws(()=>projectExtendedBis([{...bis(),...fields}],'bis-CHE-policy-D'));assert.throws(()=>projectExtendedBis([bis()],'bis-MYS-policy-D'));});
test('BIS CPI selects published annual-rate units rather than deriving or confusing an index',()=>{const r={...bis('0.8'),DATAFLOW:'BIS:WS_LONG_CPI(1.0)',FREQ:'M',REF_AREA:'CN',UNIT_MEASURE:'771',TIME_PERIOD:'2026-08'};assert.equal(projectExtendedBis([r],'bis-CHN-inflation').observations[0].value,.8);assert.throws(()=>projectExtendedBis([{...r,UNIT_MEASURE:'628'}],'bis-CHN-inflation'));});
test('Eurostat yield uses actual dimension positions and the ten-year monthly definition',()=>{const category=index=>({category:{index}}),d={source:'ESTAT',id:['freq','int_rt','geo','time'],size:[1,1,2,2],dimension:{freq:category({M:0}),int_rt:category({MCBY:0}),geo:category({FR:0,DE:1}),time:category({'2026-08':0,'2026-09':1})},value:{0:2,1:3,2:4,3:5}};assert.deepEqual(projectExtendedEuro(d,'euro-DEU-yield').observations.map(o=>o.value),[4,5]);d.dimension.int_rt=category({COUPON:0});assert.throws(()=>projectExtendedEuro(d,'euro-DEU-yield'));});
test('OECD yield parser cannot accept a wrong ticker, different date column or missing-as-zero substitution',()=>{const rows=extendedCsv('observation_date,IRLTLT01GBM156N\n2026-08-01,.\n2026-09-01,5.2421\n');assert.deepEqual(projectExtendedFred(rows,'oecd-GBR-yield').observations.map(o=>o.value),[null,5.2421]);assert.throws(()=>projectExtendedFred(rows,'oecd-KOR-yield'));});
test('Public coverage validator rejects duplicates, future observations, invalid frequency, units and fabricated provenance',()=>{const f=fixture();f.series[0]=item(f.series[0].id,[row('2026-10-13',0)]);assert.equal(validateMacroExtended(f,now),f);for(const mutate of [f=>f.series[0].unit='USD',f=>f.series[1].id=f.series[0].id,f=>f.series[0].sourceUrl='https://example.com',f=>f.series[0].observations=[row('2026-10-19',1)],f=>f.series.pop()]){const f=structuredClone(fixture());mutate(f);assert.throws(()=>validateMacroExtended(f,now));}});
test('Quarterly NZ CPI remains quarterly and cannot become three invented monthly observations',()=>{const f=fixture(),i=f.series.findIndex(s=>s.id==='review-NZL-inflation');f.series[i]=item('review-NZL-inflation',[row('2026-04-01',4.1)]);validateMacroExtended(f,now);f.series[i].observations[0].date='2026-05-01';assert.throws(()=>validateMacroExtended(f,now));});
test('Reviewed NZ September release retains annual inflation and the actual quarterly release date',async()=>{
 const record=JSON.parse(await readFile(new URL('../sources/macro-extended-reviewed.json',import.meta.url),'utf8')),nz=record.series.find(s=>s.id==='review-NZL-inflation');
 assert.equal(nz.sourceUrl,EXTENDED_SERIES[nz.id].sourceUrl);assert.match(nz.sourceUrl,/consumers-price-index-september-2026-quarter/);
 assert.deepEqual(nz.observations.slice(-2),[{date:'2026-04-01',value:4.1,status:'reported'},{date:'2026-07-01',value:3.7,status:'reported',releasedAt:'2026-10-22'}]);
 assert.equal(nz.observations.length,18);assert.ok(nz.observations.every(o=>/^\d{4}-(01|04|07|10)-01$/.test(o.date)));assert.ok(nz.reviewedAt>='2026-10-22T00:00:00Z');
 const generatedAt=nz.reviewedAt,f=fixture();f.generatedAt=generatedAt;f.series=f.series.map(s=>({...s,retrievedAt:generatedAt}));f.series[f.series.findIndex(s=>s.id===nz.id)]={...item(nz.id,nz.observations),retrievedAt:nz.reviewedAt};validateMacroExtended(f,Date.parse(generatedAt));
});
test('Old observations and later missing source dates retain honest stale/missing flags',()=>{const feed={series:[item('bis-IND-policy-D',[row('2026-07-23',5.25),row('2026-07-24',null)])]},s=extendedCandidates(feed,'IND','policy')[0];assert.equal(extendedSummary(s,now).outdated,true);assert.equal(extendedSummary(s,now).laterMissing,true);});
test('Shared ECB policy is explicitly identified for euro-area members and never used for their bond yields',()=>{const context={series:[{id:'eu-policy',retrievedAt:stamp,observations:[row('2026-10-15',2.5)]}]};assert.match(rateCandidates(null,context,'DEU','policy')[0].spec.title,/Shared ECB/);assert.equal(rateCandidates(null,context,'DEU','yield').length,0);assert.equal(rateCandidates(null,context,'CHE','policy').length,0);});
test('National new CPI is preferred by actual period, without splicing the older BIS source',()=>{const ext={series:[item('review-CHN-inflation',[row('2026-09-01',.9)]),item('bis-CHN-inflation',[row('2026-08-01',.8)])]},before=JSON.stringify(ext);const candidates=releaseCandidates(null,null,'CHN','inflation',ext);assert.equal(candidates[0].latest.value,.9);assert.equal(candidates[0].observations.length,1);assert.equal(JSON.stringify(ext),before);const html=renderReleaseDesk(null,null,'CHN',{metric:'inflation',extended:ext});assert.match(html,/0.9/);assert.match(html,/Sept 2026/);});
test('Missing rates show an actual monetary-framework explanation and untrusted notes stay escaped',()=>{assert.match(renderExtendedRates(null,null,'SGP'),/exchange-rate framework/);assert.doesNotMatch(renderExtendedRates(null,null,'SGP'),/SORA.*[0-9]/);const s=item('review-MYS-yield',[row('2026-10-16',3.83)]);s.sourceNotes='<script>TEST ONLY</script>';const html=renderExtendedRates({series:[s]},null,'MYS',{metric:'yield'});assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);});
