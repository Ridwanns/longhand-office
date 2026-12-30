import {CONTEXT_SERIES,CONTEXT_COUNTRIES} from './macro-context-contract.js';
import {RELEASE_SERIES} from './macro-releases-contract.js';
import {EXTENDED_SERIES} from './macro-extended-contract.js';
import {MACRO_INDICATORS} from './macro-indicators-contract.js';
import {MACRO_SERIES} from './macro-contract.js';
import {autoValuation} from './auto-valuation-math.js';
const periodDate=p=>/^\d{4}-Q[1-4]$/.test(p)?p.slice(0,4)+'-'+String((Number(p.at(-1))-1)*3+1).padStart(2,'0')+'-01':/^\d{4}-\d{2}$/.test(p)?p+'-01':/^\d{4}$/.test(p)?p+'-01-01':p;
const finite=Number.isFinite,iso=s=>typeof s==='string'&&finite(Date.parse(s));
export function coverageFreshness(r,now=Date.now()){
 const days={D:10,S:10,'5m':10,W:21,M:75,Q:210,A:550,E:120};let end=r.observedAt;
 if(end&&['Q','M'].includes(r.frequency)){const d=new Date(end+'T00:00:00Z');end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+({A:12,Q:3,M:1}[r.frequency]),0)).toISOString().slice(0,10);}
 if(end&&r.frequency==='A'&&end.endsWith('-01-01'))end=end.slice(0,4)+'-12-31';
 return {acquisitionOld:iso(r.retrievedAt)&&now-Date.parse(r.retrievedAt)>10*86400000,observationOld:iso(end)&&now-Date.parse(end)>(days[r.frequency]||30)*86400000};
}
// Coverage describes the supplied publication. It never certifies provider truth,
// fills missing observations or changes an investment record.
export function buildCoverageReport(s,{now=Date.now()}={}){
 const records=[],publications=[];
 const add=(file,label,feed)=>publications.push({file,label,publishedAt:feed.generatedAt||feed.publishedAt||feed.retrievedAt});
 for(const [file,label,specs]of [['macro-indicators','Supplementary economic indicators',MACRO_INDICATORS],['macro-context','Economic context',CONTEXT_SERIES],['macro-releases','GDP & CPI releases',RELEASE_SERIES],['macro-extended','Extended indicators',EXTENDED_SERIES],['macro','Reviewed / primary monitor',MACRO_SERIES]]){
  const feed=s[file];if(file==='macro-indicators'&&!feed)continue;add(file,label,feed);for(const row of feed.series){const spec=specs[row.id];if(!spec)throw Error('Coverage encountered an unregistered source series.');const supplied=row.observations||[],latest=supplied.findLast(o=>finite(o.value)),country=(file==='macro'?{id:'IDN',us:'USA',eu:'EMU'}[row.id.split('-')[0]]:spec.country||spec.scope)||'',region=CONTEXT_COUNTRIES[country]||country;
   records.push({id:file+':'+row.id,group:'Macro',label:spec.title||row.id,scope:region,scopeId:country,metric:spec.metric||(row.id.startsWith('wdi-')?row.id.split('-').at(-1):file==='macro'&&row.id.endsWith('-gdp')?'gdp':file==='macro'&&row.id.endsWith('-cpi')?'inflation':row.id),frequency:spec.frequency,unit:spec.unit||'% YoY',count:supplied.filter(o=>finite(o.value)).length,available:!row.error&&!!latest,observedAt:latest?periodDate(latest.date||latest.period):null,retrievedAt:row.retrievedAt||feed.generatedAt||feed.retrievedAt,source:spec.source||'Published source',sourceUrl:spec.sourceUrl||spec.url,reason:row.error||(!latest?'No numeric observation supplied.':supplied.at(-1)?.date>latest.date?'Later supplied period has no reported value.':null),route:country?'#market/macro/'+({IDN:'id',USA:'us',EMU:'eu',WLD:'global'}[country]||'global')+'/sources'+(['IDN','USA','EMU','WLD'].includes(country)?'':'/'+country):'#market/macro',latestValue:latest?.value??null,observationStatus:latest?.status||null});
  }
 }
 add('market-history','Long market histories',s['market-history']);for(const e of s['market-history'].entries){const rows=e.quote?.history||[],latest=rows.findLast(o=>finite(o.close));records.push({id:'history:'+e.category+':'+e.symbol,group:e.category==='commodities'?'Commodities & energy':e.category==='bonds'?'Bonds':'Market histories',label:e.symbol,scope:e.quote?.name||e.category,scopeId:e.category,metric:e.symbol,frequency:'D',unit:e.quote?.unit||e.quote?.currency||'',count:rows.filter(o=>finite(o.close)).length,available:!!e.quote&&!!latest,observedAt:latest?.date||null,retrievedAt:e.quote?.retrievedAt||s['market-history'].generatedAt,source:e.quote?.provider||'Yahoo Finance',sourceUrl:e.quote?.sourceUrl||'https://finance.yahoo.com/quote/'+encodeURIComponent(e.symbol)+'/',reason:e.error||e.refreshError||null,route:'#market/'+e.category,latestValue:latest?.close??null,observationStatus:e.quote?.sourceInstrumentType&&e.quote.sourceInstrumentType!==e.quote.instrumentType?'Provider classification '+e.quote.sourceInstrumentType+'; contract class '+e.quote.instrumentType+'. Same source symbol, exchange and currency retained.':null});}
 add('sec-fundamentals','Official annual SEC evidence',s['sec-fundamentals']);for(const e of s['sec-fundamentals'].records)records.push({id:'sec:'+e.ticker,group:'Official financial evidence',label:e.ticker,scope:'United States',scopeId:'USA',metric:'annual-filing',frequency:'A',unit:'Same-filing reported units',count:e.annual?.facts.filter(f=>f.value!==null).length||0,available:e.status==='available',observedAt:e.annual?.end||null,retrievedAt:e.retrievedAt,source:'US SEC EDGAR',sourceUrl:e.cik?'https://data.sec.gov/api/xbrl/companyfacts/CIK'+e.cik+'.json':'https://www.sec.gov/search-filings',reason:e.reason||null,route:'#quant',latestValue:null});
 for(const file of ['official-rates','fx-history'])add(file,file==='official-rates'?'US Treasury yields':'Currency references',s[file]);
 const treasury=s['official-rates'],last=treasury.observations.at(-1);for(const maturity of Object.keys(last?.rates||{})){const rows=treasury.observations.filter(o=>finite(o.rates[maturity])),latest=rows.at(-1);records.push({id:'treasury:'+maturity,group:'Bonds',label:'US Treasury '+maturity,scope:'United States',scopeId:'USA',metric:'par-yield',frequency:'D',unit:'%',count:rows.length,available:!!latest,observedAt:latest?.date||null,retrievedAt:treasury.retrievedAt,source:treasury.provider,sourceUrl:treasury.sourceUrl,reason:null,route:'#market/bonds',latestValue:latest?.rates[maturity]??null});}
 for(const e of s['fx-history'].entries){const rows=e.observations||[],latest=rows.findLast(o=>finite(o.value));records.push({id:'fx:'+e.id,group:'Currencies',label:e.symbol||e.id,scope:e.unit||e.id,scopeId:'FX',metric:e.id,frequency:'D',unit:e.unit||'',count:rows.filter(o=>finite(o.value)).length,available:!e.error&&!!latest,observedAt:latest?.date||null,retrievedAt:e.retrievedAt||s['fx-history'].generatedAt,source:e.provider||'Yahoo Finance',sourceUrl:e.sourceUrl||'https://finance.yahoo.com/',reason:e.error||e.refreshError||null,route:'#market/macro/us/rates',latestValue:latest?.value??null});}
 for(const r of records)r.alternatives=records.filter(a=>a.id!==r.id&&a.group==='Macro'&&r.group==='Macro'&&a.scopeId===r.scopeId&&a.metric===r.metric&&a.frequency===r.frequency&&a.available).map(a=>a.id);
 const supplemental=s.market.supplement;
 const allQuotes={...s.market.quotes,...supplemental?.prices};
 const m=s.manifest,quotes=Object.values(allQuotes),funds=s.fundamentals.records;let eligibleEarnings=0,eligibleFcfe=0;
 for(const f of funds){const q=s.market.quotes[(f.market==='IDX'?'idx:':'us:')+f.ticker]?.quote;if(q){const v=autoValuation(f,q);eligibleEarnings+=v.currentPe!==null?1:0;eligibleFcfe+=v.baseFcfePerShare!==null?1:0;}}
 add('manifest','Stock & ETF directory',m);add('fundamentals','Provider fundamentals',s.fundamentals);
 const historyIndex=new Map(m.histories.map(h=>[h.market+':'+h.ticker,h])),fundIndex=new Map(funds.map(f=>[f.market+':'+f.ticker,f]));
 const quoteRecords=Object.entries(allQuotes).map(([id,item])=>{const q=item.quote,[category,symbol]=id.split(':'),market=category==='idx'?'IDX':category==='us'?'US':null;if(!market)return null;const h=historyIndex.get(market+':'+symbol),f=fundIndex.get(market+':'+symbol),v=q&&f&&!supplemental?.prices[id]?autoValuation(f,q):null;return {id:'quote:'+id,group:'Stock & ETF quotes',label:symbol+(q?.name?' · '+q.name:''),scope:market==='IDX'?'Indonesia':'United States',scopeId:market==='IDX'?'IDN':'USA',metric:'quote',frequency:'D',unit:q?.currency||'',count:q?1:0,available:!!q,observedAt:q?.marketDate||null,retrievedAt:q?.retrievedAt||s.market.publishedAt,source:'Yahoo Finance',sourceUrl:q?.sourceUrl||'https://finance.yahoo.com/quote/'+encodeURIComponent(symbol+(market==='IDX'?'.JK':''))+'/',reason:item.error||(q?null:'No compatible published quote.'),route:market==='IDX'?'#market/idx':'#market/us',latestValue:q?.price??null,alternatives:[],coverage:{history:!!h,modelReady:!!h?.modelCutoff,earnings:!!v&&v.currentPe!==null,fcfe:!!v&&v.baseFcfePerShare!==null},observationStatus:q?'Regular-session snapshot; real-time unverified.':null};}).filter(Boolean);
 records.push(...quoteRecords);
 if(supplemental&&s.recovered){
  publications.push({file:'series-recovery',label:'Additional prices and economic series',publishedAt:supplemental.publishedAt});
  for(const r of records){
   const item=s.recovered[r.id];
   if(!item)continue;
   const stock=r.id.startsWith('quote:'),key=r.id.slice(6);
   if(stock&&!supplemental.charts[key]||!stock&&r.available)continue;
   const replacement=stock?supplemental.prices[key]:null;
   const last=item.points.at(-1);
   r.chart={source:item.source,note:item.note,frequency:item.frequency,count:item.points.length,archived:!!replacement?.archived,recovered:!stock||!!replacement&&(!replacement.archived||item.quote?.provider!=='yahoo')};
   if(stock&&!replacement)continue;
   const prior=stock?s.market.quotes[key]:null;
   r.original=stock?{source:'Yahoo Finance',reason:prior?.error||'Outside the latest directory.',frequency:'D'}:
    {source:r.source,reason:r.reason,frequency:r.frequency,label:r.label};
   r.label=stock?r.label:item.label;
   r.available=true;r.reason=null;r.unit=item.unit;r.frequency=item.frequency;
   r.count=item.points.length;r.source=stock&&item.quote?.provider==='yahoo'?'Yahoo Finance':item.source;
   r.sourceUrl=item.quote?.sourceUrl||item.sourceUrl;r.retrievedAt=item.quote?.retrievedAt||item.retrievedAt;
   r.observedAt=item.quote?.marketDate||last[0];r.latestValue=item.quote?.price??last[1];
   r.observationStatus=(r.chart.archived?'Archive · ':'Alternate source · ')+item.note;
  }
 }

 return validateCoverageReport({format:'longhand-public-data-coverage',version:1,generatedAt:new Date(now).toISOString(),publications,summary:{listed:m.instruments.length,quoteEntries:quotes.length,quoted:quotes.filter(q=>q.quote).length,histories:m.histories.length,modelEligible:m.histories.filter(h=>h.modelCutoff).length,fundamentals:funds.length,earningsEligible:eligibleEarnings,fcfeEligible:eligibleFcfe,series:records.length,available:records.filter(r=>r.available).length,unavailable:records.filter(r=>!r.available).length},records,policy:'Availability and descriptive freshness of supplied public inputs, not independent certification. Metrics retain their source frequency and units; alternate providers are never spliced. Quote totals include dated alternate and archive prices where marked. Chart history and model eligibility are separate.'},now);
}
export function validateCoverageReport(r,now=Date.now()){
 if(r?.format!=='longhand-public-data-coverage'||r.version!==1||!iso(r.generatedAt)||Date.parse(r.generatedAt)>now+300000||!Array.isArray(r.publications)||r.publications.length>20||!Array.isArray(r.records)||r.records.length>20000||new Set(r.records.map(x=>x.id)).size!==r.records.length||!r.summary||Object.values(r.summary).some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid public data coverage report.');
 for(const p of r.publications)if(!iso(p.publishedAt))throw Error('Invalid source publication date.');
 for(const x of r.records){if(typeof x.id!=='string'||typeof x.label!=='string'||typeof x.available!=='boolean'||!Number.isSafeInteger(x.count)||x.count<0||x.available&&(x.count===0||!iso(x.observedAt))||!iso(x.retrievedAt)||Date.parse(x.retrievedAt)>now+300000||x.observedAt!==null&&(!iso(x.observedAt)||Date.parse(x.observedAt)>now+86400000)||x.latestValue!==null&&!finite(x.latestValue)||x.coverage&&(Object.keys(x.coverage).sort().join(',')!=='earnings,fcfe,history,modelReady'||Object.values(x.coverage).some(v=>typeof v!=='boolean'))||!Array.isArray(x.alternatives||[])||x.alternatives?.some(id=>!r.records.some(a=>a.id===id&&a.available))||!/^#(?:market|quant)(?:\/[A-Za-z0-9/-]+)?$/.test(x.route)||!/^https:\/\//.test(x.sourceUrl))throw Error('Invalid public series coverage entry: '+x.id);}
 if(r.summary.series!==r.records.length||r.summary.available!==r.records.filter(x=>x.available).length||r.summary.unavailable!==r.records.filter(x=>!x.available).length||r.summary.quoted>r.summary.quoteEntries||r.summary.modelEligible>r.summary.histories)throw Error('Public coverage totals do not reconcile.');return r;
}
