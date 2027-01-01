import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseIndicatorGem,transformIndicatorRows,requestGem} from '../scripts/macro-indicators-data.mjs';
import {MACRO_INDICATORS,INDICATOR_REVIEWED_AT,validateMacroIndicators} from '../macro-indicators-contract.js';
import {indicatorRange,macroFocusEntries,supplementaryIndicatorEntries,renderMacroScorecard,renderSurveyOutlook,scorecardHistory,scorecardTrend} from '../macro-indicators-ui.js';
import {retainMacroSeries} from '../scripts/retain-macro-data.mjs';
const feed=()=>({format:'longhand-macro-indicators',version:1,generatedAt:INDICATOR_REVIEWED_AT,series:Object.entries(MACRO_INDICATORS).map(([id,s])=>({id,sourceUrl:s.sourceUrl,frequency:s.frequency,unit:s.unit,retrievedAt:INDICATOR_REVIEWED_AT,error:'TEST ONLY unavailable',observations:[]}))});

test('Mini-charts never splice source providers or bridge missing economic periods',()=>{const e={title:'TEST ONLY rates',unit:'% YoY',frequency:'M',sourceId:'new',historyId:'old',latest:{date:'2026-04-01',value:7},observations:[{date:'2020-01-01',value:999}],readingObservations:[{date:'2026-01-01',value:1},{date:'2026-02-01',value:null},{date:'2026-04-01',value:7}]},before=JSON.stringify(e),html=scorecardTrend(e);assert.equal(scorecardHistory(e).length,3);assert.equal((html.match(/<circle /g)||[]).length,2);assert.ok(!html.includes('999'));assert.ok(!/d="M8\.00.* L/.test(html));assert.equal(JSON.stringify(e),before);});
test('Additional feed preserves complete identity coverage and rejects a changed source',()=>{const f=feed(),now=Date.parse(INDICATOR_REVIEWED_AT);assert.equal(validateMacroIndicators(f,now),f);f.series[0].sourceUrl='https://example.com/TEST-ONLY';assert.throws(()=>validateMacroIndicators(f,now));});
test('GEM parser checks source, country, monthly periods, complete pages and identity',()=>{const data=[{page:1,pages:1,sourceid:'15',total:2},[{indicator:{id:'IPTOTSAKD'},country:{id:'IDN'},date:'2026M02',value:10},{indicator:{id:'IPTOTSAKD'},country:{id:'IDN'},date:'2026M01',value:9}]];assert.deepEqual(parseIndicatorGem(data,'IPTOTSAKD').map(o=>o.date),['2026-01-01','2026-02-01']);const bad=structuredClone(data);bad[1][0].country.id='USA';assert.throws(()=>parseIndicatorGem(bad,'IPTOTSAKD'));assert.throws(()=>parseIndicatorGem(data,'WRONG'));data[0].pages=2;assert.throws(()=>parseIndicatorGem(data,'IPTOTSAKD'));});
test('YoY requires the exact year-earlier month; missing and zero denominators stay missing',()=>{const rows=[{date:'2025-01-01',value:100},{date:'2025-02-01',value:0},{date:'2026-01-01',value:110},{date:'2026-02-01',value:110},{date:'2026-03-01',value:null}],out=transformIndicatorRows(rows,'yoy');assert.ok(Math.abs(out[2].value-10)<1e-10);assert.equal(out[3].value,null);assert.equal(out[4].value,null);});
test('Trade balance uses matched customs months and correct million-to-billion units',()=>{const exports=[{date:'2026-01-01',value:25000},{date:'2026-02-01',value:24000}],imports=[{date:'2026-01-01',value:26000},{date:'2026-03-01',value:1000}];assert.deepEqual(transformIndicatorRows(exports,'balance',imports).map(o=>o.value),[-1,null]);assert.deepEqual(transformIndicatorRows(exports,'billions').map(o=>o.value),[25,24]);});
test('Short histories cannot acquire a fake ten-year range',()=>{const e={latest:{date:'2026-09-01',value:118},observations:[{date:'2026-08-01',value:117},{date:'2026-09-01',value:118}]};assert.equal(indicatorRange(e),null);});
test('A latest release is never compared to another provider history for a range bar',()=>{const history=Array.from({length:11},(_,i)=>({date:(2016+i)+'-01-01',value:i})),e={latest:{date:'2026-01-01',value:5},sourceId:'TEST-ONLY-new',historyId:'TEST-ONLY-old',observations:history,readingObservations:[{date:'2026-01-01',value:5}]};assert.equal(indicatorRange(e),null);e.sourceId=e.historyId;assert.equal(indicatorRange(e).position,50);});
test('Additional country entries preserve original source dates and do not leak into another economy',()=>{const f=feed(),s=f.series.find(s=>s.id==='id-cci');delete s.error;s.sourceHash='a'.repeat(64);s.observations=[{date:'2026-09-01',value:118.1,status:'reported',releasedAt:'2026-10-08',sourceUrl:s.sourceUrl}];const a=supplementaryIndicatorEntries(f,'IDN',Date.parse(INDICATOR_REVIEWED_AT));assert.equal(a.find(e=>e.id==='id-cci').latest.value,118.1);assert.equal(supplementaryIndicatorEntries(f,'USA').length,0);assert.ok(renderMacroScorecard(a,{country:'IDN'}).includes('118.1'));});
test('Survey expectations are separate, source-bounded and never accepted as actual observations',()=>{const f=feed();f.expectations=[{id:'id-pmi-bi',date:'2026-10-01',value:52.37,releasedAt:'2026-10-19',sourceUrl:MACRO_INDICATORS['id-pmi-bi'].sourceUrl,status:'survey-expectation',reviewedAt:INDICATOR_REVIEWED_AT,sourceHash:'a'.repeat(64)}];assert.equal(validateMacroIndicators(f,Date.parse(INDICATOR_REVIEWED_AT)),f);assert.ok(renderSurveyOutlook(f,'IDN',Date.parse(INDICATOR_REVIEWED_AT)).includes('52.37'));assert.equal(renderSurveyOutlook(f,'USA',Date.parse(INDICATOR_REVIEWED_AT)),'');assert.equal(renderSurveyOutlook(f,'IDN',Date.parse('2027-01-01T00:00:00Z')),'');f.expectations[0].id='id-m2';assert.throws(()=>validateMacroIndicators(f,Date.parse(INDICATOR_REVIEWED_AT)));});

test('High-impact focus is country-specific, avoids repeated GDP/CPI and does not invent missing readings',()=>{const entries=['gdp','inflation','policy','us-payrolls','us-unemployment','us-retail','id-core','id-reserves-monthly','id-trade-balance','wdi-CHN-unemployment','wdi-CHN-gdp'].map(id=>({id,latest:{value:1}})),before=JSON.stringify(entries);assert.deepEqual(macroFocusEntries(entries,'USA').map(e=>e.id),['gdp','inflation','policy','us-payrolls','us-unemployment','us-retail']);assert.deepEqual(macroFocusEntries(entries,'IDN').map(e=>e.id),['gdp','inflation','policy','id-trade-balance','id-reserves-monthly','id-core']);assert.deepEqual(macroFocusEntries(entries,'CHN').map(e=>e.id),['gdp','inflation','policy','wdi-CHN-unemployment']);assert.deepEqual(macroFocusEntries([{id:'gdp',latest:null}], 'WLD'),[]);assert.equal(JSON.stringify(entries),before);});

test('A separately reviewed trade release keeps its own fixed date and only its listed official releases',async()=>{
 const original=JSON.parse(await readFile(new URL('../sources/macro-indicators-reviewed.json',import.meta.url))),entry=original.series.find(s=>s.id==='id-trade-official'),spec=MACRO_INDICATORS[entry.id],f=feed();
 f.generatedAt=[entry.reviewedAt,INDICATOR_REVIEWED_AT].sort().at(-1);const row=f.series.find(s=>s.id===entry.id);delete row.error;Object.assign(row,{retrievedAt:entry.reviewedAt,sourceHash:'a'.repeat(64),observations:entry.observations});
 assert.equal(validateMacroIndicators(f,Date.parse(f.generatedAt)),f);assert.equal(original.reviewedAt,INDICATOR_REVIEWED_AT);assert.equal(row.retrievedAt,spec.reviewedAt);
 const wrongDate=structuredClone(f);wrongDate.series.find(s=>s.id===entry.id).retrievedAt='2026-11-08T09:35:00.000Z';assert.throws(()=>validateMacroIndicators(wrongDate,Date.parse(f.generatedAt)));
 const wrongSource=structuredClone(f);wrongSource.series.find(s=>s.id===entry.id).observations[0].sourceUrl='https://www.bi.go.id/TEST-ONLY-wrong-provider';assert.throws(()=>validateMacroIndicators(wrongSource,Date.parse(f.generatedAt)));assert.equal(spec.sourceUrl,entry.evidence.sourceUrl);
 assert.deepEqual(new Set(entry.observations.map(o=>o.sourceUrl)),new Set(spec.releaseUrls));assert.equal(spec.releaseUrls.at(-1),spec.sourceUrl);
});
test('Official reported monthly balance is not recomputed from rounded exports and imports',async()=>{
 const record=JSON.parse(await readFile(new URL('../sources/macro-indicators-reviewed.json',import.meta.url))),row=record.series.find(s=>s.id==='id-trade-official');
 assert.deepEqual(row.observations.map(o=>[o.date,o.value,o.releasedAt]),[['2026-07-01',.12,'2026-10-06'],['2026-08-01',3.55,'2026-11-02'],['2026-09-01',3.36,'2026-11-02']]);assert.notEqual(row.observations[0].value,26.22-26.09);assert.ok(Math.abs(row.observations[1].value-row.observations[0].value-3.43)<1e-12);
 // the reported balance is the one stated in the release, quoted in the evidence
 assert.ok(row.evidence.excerpts.some(x=>x.includes('3,36 miliar'))&&row.priorEvidence.excerpts.some(x=>x.includes('0,12 miliar')));
});
test('Newer official trade gets the focus card without splicing or deleting GEM history',()=>{
 const entries=[{id:'id-trade-official',latest:{date:'2026-08-01',value:3.55},observations:[{date:'2026-07-01',value:.12},{date:'2026-08-01',value:3.55}]},{id:'id-trade-balance',latest:{date:'2026-06-01',value:-.45},observations:[{date:'2026-06-01',value:-.45}]}],before=JSON.stringify(entries);
 assert.equal(macroFocusEntries(entries,'IDN')[0].id,'id-trade-official');assert.equal(JSON.stringify(entries),before);assert.equal(macroFocusEntries([{...entries[0],latest:null},entries[1]],'IDN')[0].id,'id-trade-balance');
});

test('A failed GEM refresh keeps only verified history and exposes the failure and original dates',()=>{
 const prior=feed(),current=feed(),lookup=f=>f.series.find(s=>s.id==='id-industrial');
 const old=lookup(prior),retry=lookup(current);
 delete old.error;
 Object.assign(old,{sourceHash:'a'.repeat(64),observations:[{date:'2026-01-01',value:2,status:'derived'}]});
 current.generatedAt=retry.retrievedAt='2026-11-28T12:55:00.000Z';
 const kept=retainMacroSeries(current,prior,validateMacroIndicators),row=lookup(kept);
 assert.equal(row.retrievedAt,old.retrievedAt);
 assert.equal(row.refreshAttemptAt,retry.retrievedAt);
 assert.equal(row.refreshError,retry.error);
 assert.equal(row.sourceHash,old.sourceHash);
 assert.match(renderMacroScorecard(supplementaryIndicatorEntries(kept,'IDN'),{country:'IDN'}),/Saved reading/);
 row.refreshAttemptAt='2026-11-29T12:55:00.000Z';
 assert.throws(()=>validateMacroIndicators(kept),/retained source dates/);
 delete retry.error;
 Object.assign(retry,{sourceHash:'b'.repeat(64),observations:[{date:'2026-01-01',value:4,status:'derived'}]});
 assert.deepEqual(lookup(retainMacroSeries(current,prior,validateMacroIndicators)),retry);
});

test('GEM retries transient failures once and does not retry a rejected series',async()=>{
 for(const [failure,count] of [[new DOMException('test','TimeoutError'),2],[Error('Official indicator source HTTP 503'),2],[Error('Official indicator source HTTP 404'),1]]){
  const calls=[];
  await assert.rejects(requestGem(async url=>{calls.push(url);throw failure;},'IPTOTSAKD'),failure);
  assert.equal(calls.length,count);
  assert.equal(new Set(calls).size,1);
 }
 let attempts=0;
 assert.equal(await requestGem(async()=>{if(!attempts++)throw new DOMException('test','AbortError');return 'second response';},'IPTOTSAKD'),'second response');
});
