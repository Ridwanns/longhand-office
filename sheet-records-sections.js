import {chartSeries} from './market-directory.js';
// Sheet 06 Records & Data Sources: every section, rendered from the published sheet data (window.RECORDS).
// Ported from design/preview/records.js. Backup, sync and vault hold the Office's own working components.
// Sheet 06 Records & Data Sources — every section of the Office Data Sources and Records pages.
// A draft belongs to this open document only. No account, vault or quote data is read.
let handoffDraft;
const roles=['ASTRA 01','ASTRA 02','Claude','Owner'];
export function handoffText({owner,next,task,done,checks,action,reference}){
 if(!roles.includes(owner)||!roles.includes(next)||owner===next)throw Error('Choose two different participants.');
 const fields=[task,done,checks,action,reference];
 if(fields.some(s=>typeof s!=='string'||s.length>2000))throw Error('Check the handoff fields.');
 if(!task.trim()||!action.trim())throw Error('Add a task and a next action.');
 const lines=['Longhand Office · '+task.trim(),owner+' → '+next];
 for(const [label,value] of [['Completed',done],['Checks and blockers',checks],['Next action',action],['Reference',reference]]){
  if(value.trim())lines.push(label+'\n'+value.trim());
 }
 return lines.join('\n\n');
}

export async function openSeriesChart(r,button,publication){
 const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const nf=v=>Number(v).toLocaleString('en-US');
 const dialog=document.createElement('dialog');
 dialog.className='series-dialog';
 dialog.setAttribute('aria-labelledby','series-title');
 dialog.innerHTML=`<div class="series-heading"><div><small>${esc(r.s)} · ${r.chart.archived?'Archive':esc(r.g)}</small><h2 id="series-title">${esc(r.l)}</h2></div><button autofocus type="button">Close</button></div>
 <div class="series-body" role="status">Loading observations…</div>`;
 document.body.append(dialog);
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const rect=dialog.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close();
 };
 dialog.onclose=()=>{dialog.remove();button.focus({preventScroll:true});};
 dialog.showModal();
 const body=dialog.querySelector('.series-body');
 try{
  const series=await chartSeries(r.id,publication);
  if(!dialog.open)return;
  const {points,frequency:f,unit}=series;
  const date=d=>f==='Q'?'Q'+Math.ceil(Number(d.slice(5,7))/3)+' '+d.slice(0,4):f==='A'?d.slice(0,4):f==='M'?d.slice(0,7):
   ['5m','session'].includes(f)?new Date(d).toLocaleDateString('sv-SE',{timeZone:'America/New_York'})+' · '+new Date(d).toLocaleTimeString('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit'})+' ET':d;
  const cadence=({M:'Monthly',Q:'Quarterly',A:'Annual',D:'Daily',S:'Dated snapshots','5m':'5 minutes',session:'Session prices'})[f];
  const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:unit==='USD'&&n<1?6:unit==='USD'?4:2});
  const n=points.length,values=points.map(p=>p[1]),lo=Math.min(...values),hi=Math.max(...values);
  const end=580,H=188,start=Date.parse(points[0][0]),span=Date.parse(points.at(-1)[0])-start;
  const x=i=>span?12+(end-24)*(Date.parse(points[i][0])-start)/span:end/2;
  const y=v=>hi===lo?H/2:12+(H-24)*(hi-v)/(hi-lo);
  const grid=[0,1,2,3,4].map(t=>'<path d="M0 '+(12+(H-24)*t/4)+'H'+end+'" stroke="currentColor" opacity=".14"/>').join('');
  const trace=f==='S'||f==='session'||n===1?points.map(([,v],i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4" fill="currentColor"/>').join(''):
   '<polyline points="'+points.map(([,v],i)=>x(i)+','+y(v)).join(' ')+'" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>';
  body.removeAttribute('role');
  body.innerHTML=`<div class="series-value"><output></output><span>${cadence} · ${nf(n)} observations</span></div>
   <div class="observations-chart"><svg viewBox="0 0 580 188" aria-hidden="true">${grid}${trace}
    <line y1="0" y2="188" stroke="currentColor" stroke-dasharray="4 4"/><circle data-active r="5" fill="currentColor"/></svg>
    <input aria-label="Inspect observation" type="range" min="0" max="${n-1}" value="${n-1}"></div>
   <div class="series-period"><span>${date(points[0][0])}</span><span>${date(points[n-1][0])}</span></div>
   <p>${esc(series.note)}</p><p><a href="${esc(series.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(series.source)}</a> · Retrieved ${esc(series.retrievedAt.slice(0,10))}</p>
   ${r.original&&!r.chart.archived?`<p>Original feed · ${esc(r.original.source)} · ${esc(({Q:'Quarterly',D:'Daily',A:'Annual',M:'Monthly'})[r.original.frequency]||r.original.frequency)} · No compatible reading</p>`:''}
   <details><summary>Observation table</summary><table><tbody>${points.slice().reverse().map(([d,v])=>`<tr><th>${date(d)}</th><td>${fmt(v)} ${esc(unit)}</td></tr>`).join('')}</tbody></table></details>`;
  const slider=body.querySelector('input'),out=body.querySelector('output'),dot=body.querySelector('[data-active]'),rule=body.querySelector('line');
  function inspect(i){
   slider.value=String(i);
   out.textContent=fmt(points[i][1])+' '+unit+' · '+date(points[i][0]);
   slider.setAttribute('aria-valuetext',out.textContent);
   rule.setAttribute('x1',x(i));rule.setAttribute('x2',x(i));dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(points[i][1]));
  }
  slider.oninput=()=>inspect(+slider.value);
  slider.onpointermove=e=>{
   if(e.pointerType!=='mouse')return;
   const rect=slider.getBoundingClientRect(),target=end*(e.clientX-rect.left)/rect.width;
   let best=0;
   for(let j=1;j<n;j++)if(Math.abs(x(j)-target)<Math.abs(x(best)-target))best=j;
   inspect(best);
  };
  slider.onpointerleave=()=>{if(document.activeElement!==slider)inspect(n-1);};
  inspect(n-1);
 }catch{body.textContent='The chart could not be loaded. Reopen the record to retry.';}
}

export function mountRecordsSections(){
const D=window.RECORDS;if(!D)return;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const nf=v=>Number(v).toLocaleString('en-US');
const head=(kicker,title,lede,right='')=>`<div class="sec-head"><div><div class="kicker">${esc(kicker)}</div><h2>${title}</h2>${lede?`<p>${lede}</p>`:''}</div>${right}</div>`;
const S=D.summary;

/* 1. coverage census */
function coverage(){
  const A=Object.entries(D.areas).sort((a,b)=>b[1].total-a[1].total);
  const lead=document.querySelector('.lh-sheet-records .lead-sec');
  lead.querySelector('.kicker').textContent='Coverage · '+D.checkedAt.slice(0,10);
  lead.querySelector('.dek').innerHTML=`<strong>${nf(S.available)}</strong> of ${nf(S.series)} series available`;
  lead.insertAdjacentHTML('beforeend',`<div class="lh-record-links"><button type="button" data-view="ledger">Review ledger</button><button type="button" data-view="backup">Back up records</button></div>`);
  const count=[...D.attention,...Object.values(D.healthy).flat()].filter(r=>r.chart?.recovered).length;
  if(count){
   const button=document.createElement('button');
   button.type='button';button.textContent='Alternate sources · '+count;
   button.onclick=()=>{
    Object.assign(state,{show:'recovered',area:'All areas',q:'',page:0});
    ledger();
    $('#mtabs [data-view=ledger]').click();
   };
   lead.querySelector('.lh-record-links').append(button);
  }
  $('#coverage .panel').innerHTML=`<div class="tally">${[
    ['Published quotes',nf(S.quoted)+' quotes','of '+nf(S.quoteEntries)+' quote entries'],
    ['Stock & ETF histories',nf(S.histories)+' histories',nf(S.modelEligible)+' model-eligible'],
    ['Earnings inputs',nf(S.earningsEligible)+' stocks',nf(S.fcfeEligible)+' FCFE eligible'],
    ['Unavailable series',nf(S.unavailable)+' series','of '+nf(S.series)+' connected']
   ].map(([k,v,n])=>`<div><small>${k}</small><b class="num">${v}</b><span>${n}</span></div>`).join('')}</div>
  <div class="sec-head"><div><h2>Source coverage</h2></div></div>
  <div class="census"><div class="crow head"><span>Area</span><span>Series</span><span>Available · needs attention · unavailable</span><span>Attention</span></div>
  ${A.map(([g,a])=>{const ok=a.available-(a.attention-a.unavailable),att=a.attention-a.unavailable;return `<div class="crow" data-g="${esc(g)}" tabindex="0" role="button" aria-label="Show ${esc(g)} in the dataset ledger. ${nf(a.total)} series, ${nf(a.attention)} need attention, ${nf(a.unavailable)} unavailable."><span><b>${esc(g)}</b></span><span class="num">${nf(a.total)}</span><span class="cen" title="${ok} available without notes, ${att} available but needing attention, ${a.unavailable} unavailable"><i class="ok" data-css="width:${ok/a.total*100}%"></i><i class="at" data-css="width:${att/a.total*100}%"></i><i class="un" data-css="width:${a.unavailable/a.total*100}%"></i></span><span class="num">${nf(a.attention)}${a.unavailable?` <small>${a.unavailable} unavailable</small>`:''}</span></div>`}).join('')}</div>
  <div class="ckey"><span><i class="ok"></i>available, no note</span><span><i class="at"></i>available, needs attention</span><span><i class="un"></i>unavailable</span><span class="src">Click an area to open it in the ledger.</span></div>
  <details class="lh-start"><summary>Coverage &amp; eligibility</summary>
  <p>Report assembled ${esc(D.generatedAt.replace('T',' ').slice(0,16))} UTC. Coverage does not verify accuracy. Listing among ${nf(S.listed)} instruments does not guarantee data. Valuation inputs use default sensitivity rules and do not establish fair value.</p>
  <p class="src">${esc(D.policy)}</p></details>`;
  $$('#coverage .crow[data-g]').forEach(row=>{
    row.onclick=()=>{
      state.area=row.dataset.g;state.show='attention';state.page=0;state.q='';
      if($('#lq'))$('#lq').value='';
      ledger();
      const tab=$('#mtabs [role=tab][data-view=ledger]');
      if(tab)tab.click();
      else $('#ledger').scrollIntoView({behavior:'instant'});
      $('#lq').focus({preventScroll:true});
    };
    row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}};
  });
}

/* 2. publication ruler */
function publications(){
  const panel=$('#publications .panel');
  panel.innerHTML=head('Publication dates & coverage boundaries','Publication timeline',
   'Each source has its own publication time. Assembling the coverage report does not refresh the underlying data.');
  const rows=D.publications.map(p=>({label:p.label,stamp:p.publishedAt})).sort((a,b)=>Date.parse(a.stamp)-Date.parse(b.stamp));
  rows.push({label:'Coverage report assembled',stamp:D.generatedAt,report:true});
  const times=rows.map(r=>Date.parse(r.stamp)).filter(Number.isFinite);
  const first=Math.min(...times),last=Math.max(...times);
  // Keep the axis independent of the age of the snapshot. A tick per minute
  // previously created thousands of hidden nodes on the Records landing page.
  const axis=last>first?Array.from({length:13},(_,i)=>{
   const tick=new Date(first+(last-first)*i/12).toISOString();
   const label=last-first>=86400000?tick.slice(5,10):tick.slice(11,16);
   return `<i class="${i%6?'':'maj'}" data-css="left:${100*i/12}%">${i%6?'':'<span>'+label+'</span>'}</i>`;
  }).join(''):'';
  panel.insertAdjacentHTML('beforeend',`<div class="ruler2"><div class="axis" aria-hidden="true">${axis}</div>
   ${rows.map(({label,stamp,report})=>{
    const t=Date.parse(stamp),valid=Number.isFinite(t);
    const pos=last>first?100*(t-first)/(last-first):50;
    const iso=valid?new Date(t).toISOString():'';
    return `<div class="pubrow${report?' gen':''}"><span class="pl">${esc(label)}</span>
     <span class="pt">${valid?`<b data-css="left:${pos}%"></b>`:''}</span>
     <span class="pd num">${valid?`<time datetime="${esc(stamp)}">${iso.slice(0,10)}<br>${iso.slice(11,19)} UTC</time>`:'Unavailable'}</span></div>`;
   }).join('')}</div><p class="src">Publication times do not establish the accuracy of individual observations.</p>`);
  const timeline=panel.querySelector('.ruler2'),items=[...timeline.querySelectorAll('.pubrow')];
  const controls=document.createElement('div');controls.className='publication-inspector';
  controls.innerHTML='<div><output></output><time></time></div><input type="range" aria-label="Inspect publication time" min="0">';
  timeline.before(controls);
  const input=controls.querySelector('input');
  input.max=items.length-1;
  function choose(i){
   input.value=i;
   const date=items[i].querySelector('time')?.dateTime;
   const stamp=date?new Date(date).toISOString().replace('T',' ').slice(0,19)+' UTC':'Unavailable';
   controls.querySelector('output').textContent=rows[i].label;
   controls.querySelector('time').textContent=stamp;input.setAttribute('aria-valuetext',rows[i].label+' · '+stamp);
   items.forEach((row,j)=>row.setAttribute('aria-pressed',String(i===j)));
  }
  input.oninput=()=>choose(+input.value);
  items.forEach((row,i)=>{
   row.tabIndex=0;row.setAttribute('role','button');
   row.onclick=()=>choose(i);
   row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(i)}};
  });
  choose(items.length-1);
}

/* 3. dataset ledger */
const state={show:'all',area:'All areas',q:'',page:0};
const SHOW=[['attention','Needs attention'],['all','All series'],['recovered','Alternate sources'],['history','Additional charts'],['archive','Prior listings'],['Unavailable','Unavailable'],['Older acquisition','Older acquisition'],['Older observation','Older observation'],['Stock/ETF model inputs not ready','Stock/ETF model inputs not ready'],['Gap with another connected series','Gap with another connected series']];
let searchTimer;
function ledger(prepareOnly=false){
  clearTimeout(searchTimer);
  const el=$('#ledger .panel');const areas=['All areas',...Object.keys(D.areas).sort()];
  if(prepareOnly){
   el.innerHTML=head('Dataset ledger','Dataset ledger','Filter by metric, country or provider. Each series keeps its original source.');
   return;
  }
  const value=n=>n.toLocaleString('en-US',{maximumSignificantDigits:7});
  const pool=['all','recovered','history','archive'].includes(state.show)?[...D.attention,...Object.values(D.healthy).flat()]:D.attention;
  let rows=pool.filter(r=>(state.show==='attention'||state.show==='all'||state.show==='recovered'&&r.chart?.recovered||state.show==='history'&&r.chart||state.show==='archive'&&r.chart?.archived||r.fl.includes(state.show))&&(state.area==='All areas'||r.g===state.area)&&(!state.q||(r.l+' '+r.s+' '+r.src+' '+r.m+' '+r.id).toLowerCase().includes(state.q)));
  rows.sort((a,b)=>Number(a.av)-Number(b.av)||a.s.localeCompare(b.s)||a.l.localeCompare(b.l));
  const per=30,pages=Math.max(1,Math.ceil(rows.length/per));state.page=Math.min(state.page,pages-1);const view=rows.slice(state.page*per,state.page*per+per);
  if(!el.querySelector('.lfilters'))el.insertAdjacentHTML('beforeend',
  `<div class="lfilters"><label>Find a dataset<input id="lq" type="search" value="${esc(state.q)}" placeholder="Label, country, source"></label>
   <label>Show<select id="ls">${SHOW.map(([v,t])=>`<option value="${v}" ${v===state.show?'selected':''}>${t}</option>`).join('')}</select></label>
   <label>Area<select id="la">${areas.map(a=>`<option ${a===state.area?'selected':''}>${esc(a)}</option>`).join('')}</select></label><button type="button" id="ledger-clear">Reset filters</button></div>
  <div data-ledger-results></div>`);
  const query=el.querySelector('#lq'),show=el.querySelector('#ls'),area=el.querySelector('#la');
  show.value=state.show;
  area.value=state.area;
  el.querySelector('[data-ledger-results]').innerHTML=`<div class="src" role="status" data-css="margin:8px 0">${rows.length?`${state.page*per+1}–${Math.min(rows.length,state.page*per+per)} of ${nf(rows.length)} records`:'No results'}${state.show==='all'?(pool.length===D.summary.series?' · All published series included':' · Limited archive. <a href="#data-sources">View all sources</a>'):''}</div>
  ${view.length?`<table class="source-ledger">
  <caption class="sr-only">Dataset availability and observation dates</caption>
  <thead><tr><th scope="col">Dataset</th><th scope="col">Availability</th><th scope="col">Dates</th><th scope="col">Provider</th></tr></thead>
  <tbody>${view.map(r=>`<tr>
   <th scope="row">${esc(r.l)}<small>${esc(r.s)} · ${esc(r.g)}</small>
    ${r.chart?`<button type="button" class="btn-line series-open" data-chart-index="${view.indexOf(r)}">View chart</button>`:''}</th>
   <td><strong class="${r.av?'':'dn'}">${r.chart?.archived?'Archive':r.chart?.recovered?'Alternate source':r.av?'Available':'Unavailable'}</strong>
    ${r.av&&Number.isFinite(r.v)?`<div class="ledger-value">${value(r.v)} ${esc(r.u||'')}</div>`:''}
    <small>${nf(r.n)} observations${r.f?' · '+esc(r.f):''}${r.u?' · '+esc(r.u):''}</small>
    ${r.original?`<small>${esc(r.chart.note)}</small>`:''}
    ${r.why?`<small>${esc(r.why)}</small>`:''}
    ${r.related?.length?`<details class="ledger-related"><summary>Related readings (${r.related.length})</summary>
      ${r.related.map(q=>`<small><b>${value(q.latestValue)} ${esc(q.unit)}</b> · ${esc(q.label)}<br>${esc(q.source)} · ${esc(q.observedAt)} · ${esc(q.frequency)}</small>`).join('')}</details>`:''}
    ${r.alt||r.cov?`<details><summary>Coverage details</summary>
    ${r.alt?`<small>${nf(r.alt)} other series for this metric.</small>`:''}
    ${r.cov?`<small>History ${r.cov.history?'published':'not published'} · model ${r.cov.modelReady?'ready':'not ready'} · earnings ${r.cov.earnings?'eligible':'ineligible'} · FCFE ${r.cov.fcfe?'eligible':'ineligible'}</small>`:''}</details>`:''}
   </td>
   <td>${r.ob?'Observed '+esc(r.ob):'No reported observation'}<small>Acquired ${esc((r.rt||'').replace('T',' ').slice(0,16))}</small>
   ${r.fl.filter(f=>f!=='Unavailable').map(f=>`<small class="attention-note">${esc(f)}</small>`).join('')}</td>
   <td>${esc(r.src)}${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Original source</a>`:''}</td>
  </tr>`).join('')}</tbody></table>`:'<p class="ledger-empty">No matching datasets. Try a different name or area.</p>'}
  <div class="pager"><button class="btn-line" id="lprev" ${state.page?'':'disabled'}>Previous datasets</button><span class="src">Page ${state.page+1} of ${pages}</span><button class="btn-line" id="lnext" ${state.page<pages-1?'':'disabled'}>Next datasets</button></div>
  <p class="src">Age flags use descriptive thresholds (10 days for acquisition; observation thresholds by cadence, measured from the end of the reported period). They do not establish that a scheduled release is late.</p>`;
  for(const button of el.querySelectorAll('[data-chart-index]'))button.onclick=()=>openSeriesChart(view[+button.dataset.chartIndex],button,D.publications.find(p=>p.file==='series-recovery')?.publishedAt);
  // Keep the controls mounted so a search never steals focus or moves the caret.
  const refresh=()=>{
    if(!el.isConnected||!query.isConnected)return;
    state.q=query.value.trim().toLowerCase();
    state.page=0;
    ledger();
  };
  query.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(refresh,180)};
  show.onchange=()=>{state.show=show.value;refresh()};
  area.onchange=()=>{state.area=area.value;refresh()};
  $('#ledger-clear').onclick=()=>{
   query.value='';state.area='All areas';state.show='attention';
   refresh();query.focus({preventScroll:true});
  };
  const move=delta=>{
    if(query.value.trim().toLowerCase()!==state.q)return refresh();
    state.page+=delta;
    ledger();
    const next=el.querySelector(delta>0?'#lnext':'#lprev');
    (next.disabled?el.querySelector('.pager button:enabled'):next)?.focus({preventScroll:true});
  };
  $('#lprev').onclick=()=>move(-1);
  $('#lnext').onclick=()=>move(1);
}

/* 4. providers */
function providers(){
  const P=[['Yahoo Finance','US / IDX','Published quotes, daily OHLCV, selected fundamental snapshots','Existing dated publication','Existing public-source pipeline; not a new data licence','Reloads published files; no real-time entitlement'],
   ['Pluang','US / IDX where supplied','Validated JSON / CSV imports; supplied intervals only','Direct Office connection not authorized','Official MCP documented; a separate Office grant and permitted data use remain unresolved','Manual imports only; the chat connector is not an Office background feed'],
   ['Flowless','IDX · local edition','Existing daily-close reference read','Checked only when selected','Owner-operated local source; no new ingestion','Reads the existing local service; no silent Yahoo substitution'],
   ['SEC filings','US · existing filing subset','Annual same-filing evidence where available','Existing dated publication','Official filing evidence; annual is not TTM','Reloads existing evidence files; does not acquire new filings']];
  $('#providers .panel').innerHTML=head('Provider coverage & authorization','Data providers','Pluang’s official MCP is documented. Office has no independent OAuth grant, and persistent-use and rate-limit terms remain unresolved. Imports are inspected on this device. This page never reads accounts or places orders.')+
  `<div class="prov">${P.map(([n,c,cd,st,sn,rf])=>`<div class="pr"><span class="pn"><b>${n}</b><small>${c}</small></span><span><small>Coverage</small>${cd}</span><span><small>Connection / authorization</small><b class="st ${/not authorized/.test(st)?'dn':''}">${st}</b>${sn}</span><span><small>Refresh</small>${rf}<em>Sources are read in Data Sources, on request</em></span></div>`).join('')}</div>
  <p class="src" data-css="margin-top:8px">The official Pluang MCP endpoint is not a grant to this application, a redistribution licence or a streaming-price guarantee.</p>`;
}

/* 5. inspect an instrument or import */
function inspect(){
  const cols=D.csvColumns;
  $('#inspect .panel').innerHTML=head('Inspect an instrument or import','Inspect &amp; import','Market data only. Credential and account fields are rejected. Inspection does not retain the file and nothing is uploaded.')+
  `<div class="two"><div><h3>Published data</h3>
   <a class="btn-line" href="#data-sources">Load a source in Data Sources</a><p class="src" data-css="margin-top:6px">Choose a provider and instrument in Data Sources. Pluang requires a manual import.</p>
   <details class="csv-fields"><summary>CSV template · ${cols.length} columns</summary><div class="colist">${cols.map(c=>`<code>${c}</code>`).join('')}</div></details>
   <button class="btn-line" id="tpl" data-css="margin-top:10px">Download TEST ONLY CSV template</button><p class="src" data-css="margin-top:6px">JSON: longhand-market-dataset v1, or longhand-pluang-market-import v1. CSV: one listing / provider / interval, with explicit currency, timezone, completeness and source metadata.</p></div>
   <div><label class="drop" id="drop"><input type="file" id="mfile" accept=".csv,.json,text/csv,application/json"><b>Inspect JSON / CSV market data</b><span class="src">Choose or drop a file. It is read in this browser only.</span></label><div id="insp"></div></div></div>`;
  $('#tpl').onclick=()=>{const row='TEST,US,,USD,manual,'+new Date().toISOString()+',America/New_York,1d,regular,2026-01-02,100,101,99,100.5,1000,true,none,,,TEST ONLY,https://example.com';
    const blob=new Blob([cols.join(',')+'\n'+row+'\n'],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='longhand-market-data-TEST-ONLY-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
  const BAD=/pass(word)?|token|secret|api[_-]?key|account|session[_-]?id|cookie|pin\b|otp/i;
  const report=(name,res)=>{$('#insp').innerHTML=`<div class="irep"><div class="kicker">${esc(name)}</div>${res.map(([ok,t])=>`<div class="ir ${ok===true?'ok':ok===false?'bad':'na'}"><span>${ok===true?'✓':ok===false?'✕':'·'}</span>${t}</div>`).join('')}<p class="src">Inspection only. The file is not retained.</p></div>`};
  const inspectText=(name,text)=>{const res=[];
    if(/\.json$/i.test(name)||/^\s*[{[]/.test(text)){let j;try{j=JSON.parse(text)}catch(e){report(name,[[false,'Not valid JSON: '+esc(e.message)]]);return}
      const fmt=j.format||j.metadata?.format;res.push([/longhand-(market-dataset|pluang-market-import)/.test(fmt||''),`Format: ${esc(fmt||'missing')}`]);
      const keys=JSON.stringify(Object.keys(j))+JSON.stringify(Object.keys(j.metadata||{}));res.push([!BAD.test(keys),BAD.test(keys)?'Credential or account fields present — rejected':'No credential or account fields']);
      const obs=j.observations||j.rows||j.data||[];res.push([obs.length>0,`${nf(obs.length)} observation rows`]);report(name,res);return}
    const lines=text.split(/\r?\n/).filter(Boolean),hdr=lines[0].split(',').map(s=>s.trim());
    const missing=cols.filter(c=>!hdr.includes(c)),extra=hdr.filter(c=>!cols.includes(c));res.push([!missing.length,missing.length?`Missing columns: ${missing.map(esc).join(', ')}`:'All template columns present']);
    res.push([!hdr.some(h=>BAD.test(h)),hdr.some(h=>BAD.test(h))?'Credential or account columns present — rejected':'No credential or account columns']);
    if(extra.length)res.push([null,`Extra columns ignored: ${extra.map(esc).join(', ')}`]);
    const rows=lines.slice(1).map(l=>l.split(','));const ix=k=>hdr.indexOf(k);res.push([rows.length>0,`${nf(rows.length)} data rows`]);
    if(ix('date')>=0&&rows.length){const ds=rows.map(r=>r[ix('date')]).filter(Boolean).sort();res.push([true,`Dates ${esc(ds[0])} → ${esc(ds.at(-1))}`]);const dup=ds.length-new Set(ds).size;res.push([!dup,dup?`${dup} duplicate dates`:'No duplicate dates'])}
    for(const k of ['symbol','currency','provider','interval','timezone'])if(ix(k)>=0){const u=[...new Set(rows.map(r=>r[ix(k)]))];res.push([u.length===1,`${k}: ${u.slice(0,3).map(esc).join(', ')}${u.length>1?' — one listing / provider / interval per file':''}`])}
    if(ix('close')>=0){const bad=rows.filter(r=>!(parseFloat(r[ix('close')])>0)).length;res.push([!bad,bad?`${bad} rows without a positive close`:'Every row has a positive close'])}
    report(name,res)};
  const take=f=>{if(!f)return;if(f.size>5e6){report(f.name,[[false,'Larger than 5 MB — not inspected here']]);return}f.text().then(t=>inspectText(f.name,t))};
  $('#mfile').onchange=e=>take(e.target.files[0]);const dz=$('#drop');dz.ondragover=e=>{e.preventDefault();dz.classList.add('over')};dz.ondragleave=()=>dz.classList.remove('over');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('over');take(e.dataTransfer.files[0])};
}

/* 6. official economic sources */
function official(){
  const O=[['Indonesia','BPS Statistics Indonesia','GDP, consumer prices and national statistical releases.','https://www.bps.go.id/en/pressrelease','Browse BPS releases','#macro'],['Indonesia','Bank Indonesia','BI-Rate decisions and official exchange-rate references.','https://www.bi.go.id/en/','Check BI-Rate','#macro'],['United States','Bureau of Labor Statistics','Consumer prices and the official economic release calendar.','https://www.bls.gov/cpi/','Browse CPI releases','#macro'],['United States','US Treasury','Daily Treasury par yields by maturity, separate from bond ETF prices.','https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics','Check Treasury rates','#markets'],['Euro area','European Central Bank','Official policy rates and monetary-policy announcements.','https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html','Check ECB rates','#macro'],['Global','World Bank','Annual country indicators; reporting years and availability differ.','https://data.worldbank.org/','Explore World Bank data','#macro']];
  $('#official .panel').innerHTML=head('Official economic sources','Official sources','Open the issuing institution to check a release. Office coverage and observation dates are shown separately; a source link does not imply every dataset is connected.')+
  `<div class="off">${O.map(([r,n,d,u,ut,inn])=>`<div class="or"><small>${r}</small><b>${n}</b><p>${d}</p><span><a href="${u}" target="_blank" rel="noopener noreferrer">${ut} <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2 10 10 2M3 2h7v7"/></svg></a><a href="${inn}">In the Office</a></span></div>`).join('')}</div>`;
}

/* 7–9. records, backups, vault */
function teamHandoff(){
 const panel=$('#handoff .panel');
 const choices=roles.map(role=>'<option>'+role+'</option>').join('');
 panel.innerHTML=head('Workspace · collaboration','Team handoff','Draft a brief in this tab. Only the text you enter is included.')+
 `<div class="handoff-layout">
 <form autocomplete="off">
  <div class="handoff-pair"><label>From<select name="owner">${choices}</select></label>
  <label>Next turn<select name="next">${choices}</select></label></div>
  <label>Task<input name="task" maxlength="180" required></label>
  <label>Completed<textarea name="done" rows="2" maxlength="2000"></textarea></label>
  <label>Checks and blockers<textarea name="checks" rows="2" maxlength="2000"></textarea></label>
  <label>Next action<textarea name="action" rows="2" maxlength="2000" required></textarea></label>
  <label>Reference or commit<input name="reference" maxlength="500"></label>
 </form>
 <aside><h3>Preview</h3><pre></pre>
 <div class="handoff-actions"><button type="button" data-copy>Copy brief</button>
 <button type="button" data-download>Download .txt</button></div>
 <p role="status"></p>
 <small>Nothing is sent automatically. Do not include private records or credentials. Reloading clears the draft.</small></aside></div>`;
 const form=panel.querySelector('form'),preview=panel.querySelector('pre'),status=panel.querySelector('[role=status]');
 const copy=panel.querySelector('[data-copy]'),download=panel.querySelector('[data-download]');
 form.addEventListener('submit',event=>event.preventDefault());
 for(const [key,value] of Object.entries(handoffDraft||{next:roles[1]}))form.elements.namedItem(key).value=value;
 function update(){
  handoffDraft=Object.fromEntries(new FormData(form));
  status.textContent='';
  try{
   preview.textContent=handoffText(handoffDraft);
   copy.disabled=download.disabled=false;
  }catch(error){
   preview.textContent=error.message;
   copy.disabled=download.disabled=true;
  }
 }
 form.addEventListener('input',update);
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(preview.textContent);status.textContent='Copied to clipboard.'}
  catch{status.textContent='Clipboard unavailable. Select the preview or download the text.'}
 };
 download.onclick=()=>{
  const link=document.createElement('a');
  link.download='Longhand-handoff.txt';
  link.href=URL.createObjectURL(new Blob([preview.textContent],{type:'text/plain;charset=utf-8'}));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 };
 update();
}
function backup(){
  $('#backup .panel').innerHTML=head('Records · all research archives','Backup &amp; recovery','A workspace backup includes records, research, retained datasets and preferences. A records export covers a smaller set.')+'<details class="csv-fields backup-contents"><summary>What the workspace backup includes</summary><p>Office records, completed core runs, advanced models, valuations, ticker studies, calculator drafts, saved manual studies, registered predictions, theme, watchlists, retained datasets and their saved source studies. Incomplete requests remain as audit notes and never restart on restore.</p></details><div class="lh-embedded" data-embed="backup"></div>';
}
function sync(){
  $('#sync .panel').innerHTML=head('Optional · encrypted checkpoint sync','Checkpoint sync','GitHub Pages does not host a private vault. A compatible private service can retain encrypted checkpoints and their revision history; the passphrase decrypts them on this device only.')+'<div class="lh-embedded" data-embed="sync"></div>';
}
function vault(){
  $('#vault .panel').innerHTML=head('This workspace','This workspace','Records stay on this device unless you explicitly export or save an encrypted checkpoint to a service you connect. This app has no analytics or tracking.')+'<div class="lh-embedded" data-embed="vault"></div>';
}

function tabs(){
  const T=[['Coverage','#coverage'],['Publications','#publications'],['Dataset ledger','#ledger'],['Providers','#providers'],['Inspect & import','#inspect'],['Official sources','#official'],['Team handoff','#handoff'],['Backup & recovery','#backup'],['Checkpoint sync','#sync'],['This workspace','#vault']];
  const nav=$('#mtabs');nav.innerHTML=`<span class="kicker">Sheet 06 — details 1–${T.length}</span><div class="seg" role="tablist">${T.map(([t,h],i)=>`<button role="tab" data-h="${h}" class="${i?'':'on'}"><span class="dn">${i+1}</span>${t}</button>`).join('')}</div>`;
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{const t=$(b.dataset.h);if(t)window.scrollTo({top:t.getBoundingClientRect().top+scrollY-118,behavior:'smooth'})});
  const secs=T.map(([,h])=>$(h));const spy=()=>{let cur=secs[0];for(const s of secs)if(s.getBoundingClientRect().top<170)cur=s;nav.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.h==='#'+cur.id))};/* scroll spy replaced by sheet-views.js */
  T.forEach(([,h],i)=>{const d=$(h+' .sec-head>div:first-child');if(!d||d.querySelector('.dbub'))return;const inner=d.innerHTML;d.innerHTML=`<span class="dbub" aria-label="Detail ${i+1} of sheet 06"><b>${i+1}</b><i>06</i></span><div class="ttl">${inner}</div>`;const k=d.querySelector('.kicker');if(k)k.textContent=`Detail ${i+1} · `+k.textContent});
}
function all(){coverage();publications();ledger(true);providers();inspect();official();teamHandoff();backup();sync();vault();tabs()}
all();
return view=>{if(view==='ledger'&&!$('#lq'))ledger();};
}
