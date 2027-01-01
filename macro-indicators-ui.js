import {MACRO_INDICATORS,INDICATOR_GAPS,validateMacroIndicators} from './macro-indicators-contract.js';
import {macroDateLabel,macroPointChange,macroSegments} from './macro-chart.js';
import {acquisitionOld,nextReleaseDue} from './source-freshness.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=v=>Number.isFinite(v)?new Intl.NumberFormat('en-GB',{minimumFractionDigits:1,maximumFractionDigits:2}).format(v):'Not reported';
let cached,pending;
export async function readSupplementaryIndicators(force=false){
 if(!force&&cached&&Date.now()-cached.time<300000)return cached.feed;if(pending)return pending;
 pending=(async()=>{const r=await fetch(new URL('./data/macro-indicators.json',import.meta.url),{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Supplementary macro snapshot unavailable.');const text=await r.text();if(text.length>2000000)throw Error('Supplementary macro file exceeds limit.');const feed=validateMacroIndicators(JSON.parse(text));cached={time:Date.now(),feed};return feed;})();try{return await pending;}finally{pending=null;}
}
export function supplementaryIndicatorEntries(feed,country,now=Date.now()){
 return (feed?.series||[]).filter(s=>MACRO_INDICATORS[s.id].country===country).map(item=>{const spec=MACRO_INDICATORS[item.id],latest=item.error?null:item.observations.findLast(o=>Number.isFinite(o.value))||null,supplied=item.observations.at(-1),flags=[item.error,item.refreshError?'Saved reading · '+item.retrievedAt.slice(0,10):null,latest&&now-Date.parse(latest.date)>({Q:240,M:100}[spec.frequency])*86400000?'Older observation':null,acquisitionOld(item.retrievedAt,{reviewed:spec.provider==='reviewed',now})?'Older acquisition':null,spec.provider==='reviewed'&&latest&&nextReleaseDue(latest,spec.frequency)&&now>Date.parse(nextReleaseDue(latest,spec.frequency)+'T23:59:59Z')?'Newer release due':null,latest&&supplied?.date>latest.date?'Later supplied period not reported':null].filter(Boolean);
  return {id:item.id,group:spec.group,title:spec.title,unit:spec.unit,frequency:spec.frequency,latest,source:spec.source,sourceUrl:latest?.sourceUrl||spec.sourceUrl,retrievedAt:item.retrievedAt,method:spec.method+(spec.provider==='reviewed'?' Manually reviewed official release; the fixed review date is not renewed by collection. Source hash fingerprints the reviewed record, not the original webpage.':''),observations:item.observations,historyTitle:spec.title,historySource:spec.source,historyFrequency:spec.frequency,sourceId:item.id,historyId:item.id,historyRetrievedAt:item.retrievedAt,sourceHash:item.sourceHash,flags};
 });
}
export function indicatorRange(entry){
 if(!entry.latest)return null;const sourceRows=entry.sourceId!==entry.historyId?entry.readingObservations||[]:entry.observations;const last=entry.latest.date,start=(Number(last.slice(0,4))-10)+last.slice(4),rows=sourceRows.filter(o=>o.date>=start&&o.date<=last&&Number.isFinite(o.value));if(rows.length<8||Number(last.slice(0,4))-Number(rows[0].date.slice(0,4))<8)return null;
 const low=Math.min(...rows.map(o=>o.value)),high=Math.max(...rows.map(o=>o.value));return {low,high,count:rows.length,position:high===low?null:(entry.latest.value-low)/(high-low)*100};
}
// All miniature marks come from the latest reading's own provider. Gaps remain gaps.
export function scorecardHistory(entry){
 const source=entry.sourceId!==entry.historyId?entry.readingObservations||[]:entry.readingObservations||entry.observations||[];
 return entry.latest?source.filter(o=>o.date<=entry.latest.date).slice(-24):[];
}
export function scorecardTrend(entry){
 const rows=scorecardHistory(entry),valid=rows.filter(o=>Number.isFinite(o.value));
 if(valid.length<2)return '<p class="pulse-no-history">'+(valid.length?'One reported observation':'No numeric history')+'</p>';
 const first=valid[0],last=valid.at(-1),lo=Math.min(...valid.map(o=>o.value)),hi=Math.max(...valid.map(o=>o.value)),span=hi-lo||Math.max(1,Math.abs(lo)*.1),x=d=>8+(Date.parse(d)-Date.parse(first.date))/(Date.parse(last.date)-Date.parse(first.date)||1)*264,y=v=>50-(v-lo)/span*40,point=o=>x(o.date).toFixed(2)+' '+y(o.value).toFixed(2);
 const marks=macroSegments(rows,entry.frequency).map(segment=>segment.length>1?'<path d="'+segment.map((o,i)=>(i?'L':'M')+point(o)).join(' ')+'"/>':'').join('')+valid.map((o,i)=>'<circle cx="'+x(o.date).toFixed(2)+'" cy="'+y(o.value).toFixed(2)+'" r="'+(i===valid.length-1?3.5:valid.length<=4?3:1.5)+'"><title>'+esc(macroDateLabel(o.date,entry.frequency)+' · '+number(o.value)+' '+entry.unit)+'</title></circle>').join('');
 return '<figure class="pulse-trend"><svg viewBox="0 0 280 62" preserveAspectRatio="none" role="img" aria-label="'+esc(entry.title+' · '+valid.length+' reported observations, '+first.date+' to '+last.date+' · scale '+number(lo)+' to '+number(hi)+' '+entry.unit)+'"><path class="pulse-baseline" d="M8 55H272"/>'+marks+'</svg><figcaption><span>'+esc(macroDateLabel(first.date,entry.frequency))+'</span><span>'+esc(macroDateLabel(last.date,entry.frequency))+'</span></figcaption></figure>';
}
// Editorial focus, not provider-assigned event ratings. Original definitions remain separate.
export function macroFocusEntries(entries,country){
 const pick=(...ids)=>ids.map(id=>entries.find(e=>e.id===id&&Number.isFinite(e.latest?.value))).find(Boolean),newest=(...ids)=>ids.map(id=>pick(id)).filter(Boolean).sort((a,b)=>String(b.latest.date||'').localeCompare(String(a.latest.date||'')))[0],base=[pick('gdp','wdi-'+country+'-gdp'),pick('inflation','wdi-'+country+'-inflation'),pick('policy')],extra=country==='USA'?[pick('us-payrolls'),pick('us-unemployment'),pick('us-retail')]:country==='IDN'?[newest('id-trade-official','id-trade-balance'),pick('id-reserves-monthly'),pick('id-core')]:[pick('wdi-'+country+'-unemployment')];
 const seen=new Set();return [...base,...extra].filter(e=>e&&!seen.has(e.id)&&seen.add(e.id));
}
export function renderMacroScorecard(entries,{country,error}={}){
 const focus=macroFocusEntries(entries,country).slice(0,3),other=entries.filter(e=>!focus.includes(e)),groups=[...new Set(other.map(e=>e.group))],available=entries.filter(e=>e.latest),numChange=e=>{const rows=scorecardHistory(e),index=rows.findIndex(o=>o.date===e.latest?.date);return e.latest?macroPointChange(rows,index,e.frequency,e.unit):'No numeric observation';};
 const evidence=e=>{
  const name=esc(e.source);
  const link=typeof e.sourceUrl==='string'&&e.sourceUrl.startsWith('https://')?
   '<a href="'+esc(e.sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+name+'</a>':name;
  const observed=e.latest?esc(e.latest.date)+' · '+number(e.latest.value)+' '+esc(e.unit):'No numeric observation';
  const history=e.historySource&&e.historySource!==e.source?'<small>Historical range · '+esc(e.historySource)+'</small>':'';
  return '<span class="pulse-source-name" data-reading-source="'+esc(e.sourceId)+'">'+link+
   '<small>'+observed+'</small>'+history+(e.retrievedAt?'<small>Acquired '+esc(e.retrievedAt)+'</small>':'')+'</span>';
 };
 const card=e=>{
  const range=indicatorRange(e),priority=focus.includes(e),flags=e.flags||[];
  const date=e.latest?macroDateLabel(e.latest.date,e.frequency):'Not reported';
  const frequency={M:'Monthly',Q:'Quarterly',A:'Annual',D:'Daily',E:'Decision dates',W:'Weekly'}[e.frequency]||e.frequency;
  const period=date+' · '+frequency+(e.frequency==='A'?' · background':'');
  const searchable=[e.id,e.title,e.source,e.group,e.unit,frequency].join(' ').toLowerCase();
  const note=flags.find(f=>f.startsWith('Saved reading'))||flags[0];
  const history=range&&range.position!==null?
   `<span>10-year supplied range</span><meter min="0" max="100" value="${range.position}" aria-label="${esc(e.title)} position in supplied ten-year range">${number(range.position)}%</meter><small>${number(range.low)} – ${number(range.high)} · n=${range.count}</small>`:
   range?'Constant history':'Short / unavailable history';
  return `<article class="pulse-card${e.latest?'':' pulse-unavailable'}" data-scorecard-row data-focus-indicator="${priority}" data-scorecard-searchable="${esc(searchable)}">
   <div class="pulse-card-heading">
    <button type="button" data-scorecard-indicator="${esc(e.id)}">${esc(e.title)}</button>
    <p class="pulse-period">${esc(period)}</p>
    ${note&&e.latest?`<small class="pulse-note">${esc(note)}</small>`:''}
   </div>
   <div class="pulse-reading"><strong>${number(e.latest?.value)}</strong><span>${esc(e.unit)}</span></div>
   <p class="pulse-change">${e.latest?esc(numChange(e)):e.id==='id-retail-gem'?'BI retail growth is listed separately.':'Awaiting source data'}</p>
   ${scorecardTrend(e)}
   <details class="pulse-detail"><summary>Details</summary>${evidence(e)}
    <div class="pulse-context">${history}</div>
    ${flags.map(f=>'<small class="macro-warning">'+esc(f)+'</small>').join('')}
   </details>
  </article>`;
 };
 const remaining=other.length;
 const gaps=country==='IDN'?INDICATOR_GAPS:INDICATOR_GAPS.filter(([name])=>name.startsWith('Release consensus'));
 const coverage=`<details class="scorecard-gaps"><summary>Coverage limits</summary><dl>${gaps.map(([name,reason])=>`<div><dt>${esc(name)}</dt><dd>${esc(reason)}</dd></div>`).join('')}</dl></details>`;
 const categories=groups.map(group=>{
  const items=other.filter(e=>e.group===group);
  return `<section class="scorecard-group"><div class="pulse-group-heading"><h3>${esc(group)}</h3>
   <span>${items.filter(e=>e.latest).length} of ${items.length}</span></div><div class="pulse-grid">${items.map(card).join('')}</div></section>`;
 }).join('');
 return `<section class="macro-scorecard macro-focus" aria-label="Economic indicator scorecard">
  <header><div><h2>Key indicators</h2><p class="eyebrow">${esc(country)} · ${available.length} of ${entries.length} available</p></div>
   <label><input type="search" aria-label="Find an indicator" data-scorecard-search placeholder="Find an indicator" autocomplete="off"></label></header>
  ${error?`<p class="macro-warning">${esc(error)} Other connected indicators remain available.</p>`:''}
  <p role="status" data-scorecard-status></p>
  <section class="scorecard-group focus-group"><div class="pulse-grid">${focus.map(card).join('')||'<p>No verified priority readings connected for this economy.</p>'}</div></section>
  <details class="focus-method"><summary>Methodology</summary>
   <p>Growth, headline inflation and policy come first. Other available indicators can take their place. These are editorial priorities, not copied event ratings.</p>
   <p>Payrolls show employment levels. Policy observations may repeat an earlier decision. Annual indicators provide background. Empty observations remain unestimated.</p>
   <p>Each chart uses its own scale and source. Lines connect consecutive periods only. Rate changes are in percentage points. Ten-year ranges use the supplied minimum and maximum.</p>
  </details>
  <details class="scorecard-more"><summary>More indicators <span>${remaining}</span></summary>${categories}${coverage}</details>
 </section>`;
}

export function filterMacroScorecard(input){
 const root=input.closest('.macro-scorecard'),query=input.value.trim().toLowerCase();
 const more=root.querySelector('.scorecard-more'),status=root.querySelector('[data-scorecard-status]');
 if(query&&!root._searching){root._moreWasOpen=more.open;root._searching=true;}
 if(query)more.open=true;
 else if(root._searching){more.open=root._moreWasOpen;root._searching=false;}
 let visible=0;
 for(const row of root.querySelectorAll('[data-scorecard-row]')){
  row.hidden=!row.dataset.scorecardSearchable.includes(query);
  if(!row.hidden)visible++;
 }
 for(const group of root.querySelectorAll('.scorecard-group')){
  group.hidden=!group.querySelector('[data-scorecard-row]:not([hidden])');
 }
 more.hidden=!!query&&!more.querySelector('.scorecard-group:not([hidden])');
 more.querySelector('summary').hidden=!!query;
 more.querySelector('.scorecard-gaps').hidden=!!query;
 // The monitor moves its methodology to the reading details panel.
 const method=root.querySelector('.focus-method');
 if(method)method.hidden=!!query;
 status.textContent=!query?'':visible?visible+' matching indicator'+(visible===1?'':'s'):'No indicators found. ';
 if(query&&!visible){
  const clear=document.createElement('button');
  clear.type='button';clear.className='text-button';clear.textContent='Clear search';
  clear.onclick=()=>{input.value='';filterMacroScorecard(input);input.focus();};
  status.append(clear);
 }
}


export function renderSupplementaryLedger(feed,country){
 const rows=(feed?.series||[]).filter(s=>country==='all'||MACRO_INDICATORS[s.id].country===country);
 return `<section class="supplementary-source-ledger"><h4>Additional activity, inflation, credit and external indicators</h4><p>Automatic GEM histories and separately reviewed official releases retain their own dates. A reviewed record fingerprint is not a hash of the original webpage.</p>${rows.map(s=>{const spec=MACRO_INDICATORS[s.id],latest=s.observations.findLast(o=>Number.isFinite(o.value));return `<details class="context-source"><summary>${esc(spec.title)} · ${esc(latest?.date||'Unavailable')}</summary><p>${esc(spec.source)} · ${esc(s.unit)} · ${esc(s.frequency)}</p><p>${esc(spec.method)}</p><p>${spec.provider==='reviewed'?'Manually reviewed':'Acquired'} ${esc(s.retrievedAt)}</p>${s.refreshError?'<p class="macro-warning">Saved reading. Refresh failed on '+esc(s.refreshAttemptAt.slice(0,10))+'.</p>':''}${s.error?'<p class="macro-warning">'+esc(s.error)+'</p>':''}<p><a href="${esc(s.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></p><p class="context-hash">SHA-256 ${esc(s.sourceHash||'Unavailable')}</p>${s.componentHashes?'<p>Component hashes: '+esc(s.componentHashes.join(' · '))+'</p>':''}<div class="table-wrap" role="region" tabindex="0" aria-label="${esc(spec.title)} exact observations"><table><thead><tr><th>Observation date</th><th>${esc(s.unit)}</th><th>Release date, when supplied</th></tr></thead><tbody>${s.observations.map(o=>'<tr><th>'+esc(o.date)+'</th><td>'+esc(o.value===null?'Not reported':String(o.value))+'</td><td>'+esc(o.releasedAt||'Not supplied')+'</td></tr>').join('')}</tbody></table></div></details>`;}).join('')}</section>`;
}

export function renderSurveyOutlook(feed,country,now=Date.now()){
 const localDate=new Date(now+7*3600000).toISOString(),quarter=Number(localDate.slice(0,4))*4+Math.floor((Number(localDate.slice(5,7))-1)/3),rows=(feed?.expectations||[]).filter(e=>MACRO_INDICATORS[e.id].country===country&&Number(e.date.slice(0,4))*4+Math.floor((Number(e.date.slice(5,7))-1)/3)>=quarter);
 if(!rows.length)return '';
 return `<section class="macro-survey-outlook"><h3>BI survey expectations · separate evidence</h3><p>Respondents’ expectations for the target quarter. These are neither realised outcomes nor inputs to the GDP/CPI AR1 model.</p><div>${rows.map(e=>{const spec=MACRO_INDICATORS[e.id];return `<article><span>${esc(spec.title)}</span><strong>${number(e.value)} <small>${esc(spec.unit)}</small></strong><p>${esc(macroDateLabel(e.date,'Q'))} · survey expectation</p><p>Released ${esc(e.releasedAt)} · manually reviewed ${esc(e.reviewedAt.slice(0,10))}</p><a href="${esc(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">Official survey source</a></article>`;}).join('')}</div></section>`;
}
