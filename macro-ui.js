import {nativeMacroChart,macroPeriodRows,mountMacroChartInspectors} from './macro-chart.js';
import {CONTEXT_COUNTRIES} from './macro-context-contract.js';
import {MACRO_DESK_SECTIONS,macroEconomy,macroDeskRoute} from './macro-navigation.js';
import {mountMacroContext} from './macro-context-ui.js';
import {macroAtlasSection,mountMacroAtlas} from './macro-atlas.js';
import {macroFigure,annualComparison} from './macro-visuals.js';
import {marketView,mountMarketViews} from './market-view.js';
import {MACRO_REGIONS,ASEAN_COUNTRIES,MACRO_SERIES,seriesIds,validateMacroFeed,seriesSummary,growthInflationState} from './macro-contract.js';
import {officialRatesPanel,mountOfficialRates} from './official-rates.js';
const macroFeedUrl='/api/market/macro/snapshot';
const refreshPolicy='Local automatic checks: every 5 minutes while this page is visible; official sources are acquired at most every 15 minutes. Indonesia remains a reviewed release snapshot. Auto-refresh is not real-time streaming.';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n===null||n===undefined?'Unavailable':new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
const signed=n=>(n>0?'+':'')+fmt(n);
const sections=MACRO_DESK_SECTIONS;
const external=(url,text)=>`<a class="inline-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`;
export function macroSelection(hash=location.hash){const parts=hash.replace(/^#/,'').split('/');return {region:Object.hasOwn(MACRO_REGIONS,parts[2])?parts[2]:'id',view:Object.hasOwn(sections,parts[3])?parts[3]:'overview',country:Object.hasOwn(ASEAN_COUNTRIES,parts[4])?parts[4]:'IDN',economy:Object.hasOwn(CONTEXT_COUNTRIES,parts[4])?parts[4]:null};}
const href=(s,region=s.region,view=s.view,country=s.country)=>`#market/macro/${region}/${view}${region==='asean'?'/'+country:''}`;
function scope(s){return s.region==='asean'?ASEAN_COUNTRIES[s.country]+' · annual context':s.region==='eu'?'Euro area · changing composition':s.region==='global'?'World · annual context':MACRO_REGIONS[s.region];}
const policyLinks={id:['https://www.bi.go.id/en/statistik/indikator/bi-rate.aspx','Bank Indonesia'],us:['https://www.federalreserve.gov/monetarypolicy/openmarket.htm','Federal Reserve'],eu:['https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html','ECB']};
function rates(s){const treasury=['us','global'].includes(s.region);return `<details class="macro-extra-context"><summary>Currency history${treasury?' and Treasury curve':''}</summary><section class="rates-extra-grid">${treasury?'<nav class="rates-extra-tabs" role="tablist" aria-label="Currency and Treasury views"><button type="button" role="tab" id="rates-currency-tab" data-rates-pane="currency" aria-selected="true" aria-controls="rates-currency-panel">Currencies</button><button type="button" role="tab" id="rates-treasury-tab" data-rates-pane="treasury" aria-selected="false" aria-controls="rates-treasury-panel" tabindex="-1">Treasury curve</button></nav>':''}<div data-rates-panel="currency" id="rates-currency-panel" ${treasury?'role="tabpanel" aria-labelledby="rates-currency-tab"':''}><h3>Currency history</h3>${marketView('fx')}</div>${treasury?'<div data-rates-panel="treasury" id="rates-treasury-panel" role="tabpanel" aria-labelledby="rates-treasury-tab" hidden>'+officialRatesPanel()+'</div>':''}</section></details>`;}




export function macroPage(boardHTML){
 const s=macroSelection(),country=macroEconomy(s);return `<section class="macro-monitor macro-research-desk" data-economy="${country}" aria-label="Longhand macro research"><header class="macro-desk-header"><div class="macro-page-title"><p class="eyebrow">Markets</p><h1>${s.view==='economy'?esc(CONTEXT_COUNTRIES[country])+' macro':s.view==='rates'?esc(CONTEXT_COUNTRIES[country])+' rates':s.view==='outlook'?esc(CONTEXT_COUNTRIES[country])+' outlook':'Macro monitor'}</h1></div><div class="macro-shared-scope" data-macro-scope><label>Economy<select id="macro-country">${Object.entries(CONTEXT_COUNTRIES).map(([id,label])=>`<option value="${id}" ${id===country?'selected':''}>${esc(label)}</option>`).join('')}</select></label></div></header><nav class="macro-section-nav" aria-label="Macro sections">${Object.entries(sections).filter(([view])=>view!='sources').map(([view,label])=>`<a href="${macroDeskRoute(country,view)}" data-macro-destination="${view}" ${s.view===view?'aria-current="page"':''}>${label}</a>`).join('')}<details class="macro-evidence-menu"><summary>More</summary><div><a href="${macroDeskRoute(country,'sources')}" data-macro-destination="sources" ${s.view==='sources'?'aria-current="page"':''}>Sources and methods</a>${s.view==='rates'?'<button type="button" data-macro-open-rate-details hidden>Instrument reference</button>':''}${!['rates','markets'].includes(s.view)?'<button type="button" data-macro-open-archive>Reference archive</button>':''}</div></details>${s.view==='overview'?'<button type="button" class="macro-map-shortcut" data-macro-open-map aria-controls="macro-world-map" aria-expanded="true">World map</button>':''}</nav><div class="macro-layout"><div class="macro-content" id="macro-content" data-view="${s.view}">${s.view==='rates'?rates(s):s.view==='markets'?`<section data-macro-instruments><h3>Cross-market context</h3>${boardHTML}</section>`:'<p id="macro-load-status" role="status">Reading the published macro snapshot…</p>'}</div></div></section>`;
}
function metric(s,now){
 const spec=MACRO_SERIES[s.id],m=seriesSummary(s,now);return `<article class="macro-metric" data-macro-series="${esc(s.id)}"><p class="eyebrow">${esc(spec.title)}</p><div class="macro-value">${m.available?fmt(m.latest.value)+'<small>% YoY</small>':'<span class="macro-unavailable">Unavailable</span>'}</div><p>${m.latest?esc(m.latest.period)+' · '+({M:'monthly',Q:'quarterly',A:'annual'}[spec.frequency]):'No published observation'}${m.latest?.status==='estimate'?' · <strong>Estimate</strong>':m.latest?.status==='provisional'?' · <strong>Provisional</strong>':''}</p><p class="macro-delta">${m.delta===null?'Direction unavailable · consecutive periods required':`${signed(m.delta)} pp vs ${esc(m.prior.period)}`}</p>${m.outdated?'<p class="macro-warning">Outdated acquisition or observation. Check the source before use.</p>':''}${!m.available?'<p class="macro-warning">'+esc(m.reason)+'</p>':''}<p class="quiet-note">${esc(spec.source)} · ${s.acquisition==='reviewed-release'?'Reviewed release; automatic refresh unavailable':'Published source snapshot'}</p>${external(m.latest?.sourceUrl||spec.url,'Source')}</article>`;
}
function plot(s){const spec=MACRO_SERIES[s.id];return nativeMacroChart(macroPeriodRows(s.observations.slice(-16),spec.frequency),{title:spec.title,unit:'% YoY',frequency:spec.frequency,width:760,height:220,exact:false});}

function history(s){const spec=MACRO_SERIES[s.id];return `<section class="macro-history"><h4>${esc(spec.title)}</h4>${plot(s)}<details class="archive-exact"><summary>Recorded observations</summary><div class="table-wrap" tabindex="0" role="region" aria-label="${esc(spec.title)} observations"><table><caption>${esc(spec.scope)} · ${esc(spec.source)} · ${esc(spec.method)}</caption><thead><tr><th scope="col">Period</th><th scope="col">% YoY</th><th scope="col">Status</th><th scope="col">Released</th></tr></thead><tbody>${s.observations.slice(-16).reverse().map(o=>`<tr><td>${esc(o.period)}</td><td>${fmt(o.value)}</td><td>${esc(o.status)}</td><td>${o.releasedAt?esc(o.releasedAt):'Not supplied'}</td></tr>`).join('')||'<tr><td colspan="4">Unavailable · no substitute observations.</td></tr>'}</tbody></table></div></details></section>`;}
function quad(state){const cells=[['up-down','Growth accelerating','Inflation easing'],['up-up','Growth accelerating','Inflation rising'],['down-down','Growth slowing','Inflation easing'],['down-up','Growth slowing','Inflation rising']];return `<figure class="macro-quad"><figcaption>Growth × inflation <small>Direction of YoY rates · percentage-point changes</small></figcaption><div>${cells.map(([key,g,i])=>`<div ${state.key===key?'class="is-observed"':''}><span>${state.key===key?'● Observed direction':'○'}</span><strong>${g}</strong><small>${i}</small></div>`).join('')}</div><p class="quiet-note">${esc(state.reason)}${state.key?'':' No quadrant is selected.'} These labels carry no asset allocation recommendation.</p></figure>`;}
function sources(series,feed){return `<h3>Source ledger</h3><p class="quiet-note">Assembly time: ${esc(feed.generatedAt)}. Assembly does not renew an older observation or review. Reload reads the published file. It does not fetch a new official release.</p><button class="secondary" type="button" id="macro-download">Download public snapshot ↓</button>${series.map(s=>{const spec=MACRO_SERIES[s.id];return `<article class="macro-source"><h4>${esc(spec.title)} · ${esc(spec.scope)}</h4><dl><div><dt>Provider and series</dt><dd>${esc(spec.source)}</dd></div><div><dt>${s.acquisition==='reviewed-release'?'Reviewed in browser':'Retrieved'}</dt><dd>${esc(s.retrievedAt)}</dd></div><div><dt>Method and units</dt><dd>% YoY. ${esc(spec.method)}</dd></div><div><dt>Acquisition</dt><dd>${s.acquisition==='reviewed-release'?'Reviewed snapshot. Automatic BPS HTTP acquisition returned 403. This date stays fixed until another review.':'Official public endpoint → published snapshot. Refresh occurs during data collection, not when switching tabs.'}</dd></div><div><dt>Revision basis</dt><dd>Retrieval vintage. Later revisions may change past observations. This is not a point-in-time release archive.</dd></div><div><dt>${s.acquisition==='reviewed-release'?'Reviewed snapshot SHA-256':'Source response SHA-256'}</dt><dd class="macro-hash">${esc(s.sourceHash||'Unavailable')}</dd></div></dl>${s.error?'<p class="macro-warning">Unavailable: '+esc(s.error)+'</p>':''}<p>${external(spec.url,'Series source')}</p>${s.acquisition==='reviewed-release'?s.observations.map(o=>`<p>${esc(o.period)} · released ${esc(o.releasedAt)} · ${external(o.sourceUrl,'Official release')}</p>`).join(''):''}</article>`;}).join('')}<p class="quiet-note">World Bank WDI attribution: World Bank, World Development Indicators, CC BY 4.0. Office selects reported annual observations and calculates changes. It does not create a regional aggregate. ${external('https://datacatalog.worldbank.org/public-licenses','License')}</p>`;}
export function renderMacroContent(feed,selection,now=Date.now()){
 const ids=seriesIds(selection.region,selection.country),series=ids.map(id=>feed.series.find(s=>s.id===id));if(series.some(s=>!s))throw Error('Selected macro coverage is missing.');
 const [gdp,cpi]=series,state=growthInflationState(gdp,cpi,now),annual=MACRO_SERIES[gdp.id].frequency==='A';
 if(selection.view==='sources')return sources(series,feed);
 if(selection.view==='economy')return `<h3>Economy · observation history</h3><p class="quiet-note">${annual?'Annual context, not current monthly or quarterly conditions.':'GDP and inflation have different observation periods and release schedules.'} Values are % YoY; a change in these rates is measured in percentage points (pp).</p>${series.map(history).join('')}`;
 const annualGdp=selection.region==='id'?feed.series.find(s=>s.id==='annual-IDN-gdp'):null;
 return `<div class="macro-through" aria-label="Observation periods">${series.map(s=>`<span>${esc(MACRO_SERIES[s.id].title)} <strong>${esc(s.observations.at(-1)?.period||'Unavailable')}</strong></span>`).join('')}</div><div class="macro-chart-grid">${series.map((s,i)=>`<section class="macro-series-panel">${metric(s,now)}${macroFigure(s,i===0?'bar':'line')}</section>`).join('')}</div>${annualGdp?`<details class="macro-annual-history" open><summary>Longer perspective · Indonesia annual GDP history</summary>${macroFigure(annualGdp,'bar','Real GDP growth · annual history')}</details>`:''}<details class="macro-summary"><summary><strong>${esc(state.label)}</strong><span>Observation brief & interpretation</span></summary><p class="quiet-note">Rule-based description of the saved observations. No generated news, consensus surprise, risk score or causal claim.</p><p>${esc(state.reason)}</p>${quad(state)}<p class="quiet-note">Freshness review thresholds: observation age 75 days monthly, 210 quarterly, 550 annual; acquisition age over 10 days. Check source releases before use.</p></details>${annualComparison(feed)}${marketView('macro')}`;
}
// A country switch inside the desk uses replaceState and keeps the same DOM.
// Reuse the validated snapshot but rebuild the reference rows for that scope.
function refreshReference(content,feed,selection){
 const area=content.querySelector('.macro-reference-contents');
 if(!area)return;
 const key=[selection.region,selection.country,selection.economy,selection.view].join('/');
 if(area.dataset.scope===key)return;
 const rendered=renderMacroContent(feed,selection);
 const shared=selection.region==='global'&&selection.economy&&selection.economy!=='WLD';
 const notice=shared?'<p class="quiet-note">This archive contains World annual context. No country-specific series is available here for '+esc(CONTEXT_COUNTRIES[selection.economy])+'.</p>':'';
 area.innerHTML=notice+(selection.view==='overview'
  ?'<details class="macro-detailed-context"><summary>Detailed observations, sources & methods · '+esc(scope(selection))+'</summary>'+rendered+'</details>'
  :selection.view==='economy'?'<details class="macro-legacy-history"><summary>Original release monitor and recorded observation tables</summary>'+rendered+'</details>':rendered);
 area.dataset.scope=key;
 content.querySelector('#macro-download')?.addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(feed,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='longhand-public-macro-snapshot.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
}
export async function mountMacro(){
 const content=document.querySelector('#macro-content');if(!content)return;const selection=macroSelection();if(['markets','rates'].includes(selection.view)){await mountMacroContext(content,selection);return;}
 if(content._macroLoading)return;content._macroLoading=true;
 try{const response=await fetch(macroFeedUrl,{cache:'no-store',signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('Published macro snapshot unavailable.');const text=await response.text();if(text.length>1000000)throw Error('Macro snapshot exceeds size limit.');const feed=validateMacroFeed(JSON.parse(text));if(!content.isConnected)return;
  // Preserve open source tables, keyboard focus and scroll position during periodic checks.
  const same=content._macroFeed===text;content._macroFeed=text;
  if(!same){
   const map=selection.view==='overview'?'<details class="macro-geographic-exploration" id="macro-world-map" open><summary>Explore the world map<span>Geography, comparison and long histories</span></summary>'+macroAtlasSection()+'</details>':'';
   content.innerHTML=map+`<dialog id="macro-reference-dialog" class="macro-reference-dialog" aria-label="Reference archive"><div class="macro-dialog-heading"><h2>Reference archive</h2><button type="button" data-macro-close-archive>Close</button></div><div class="macro-reference-contents"></div><details class="macro-monitor-tools"><summary>Original monitor tools<span>Source note and refresh details</span></summary><div class="macro-refresh"><div class="macro-to-office"><button class="primary" type="button" id="macro-thesis-note">Prepare GDP & inflation note</button><button class="secondary" type="button" id="macro-refresh">Check for updates</button><a class="inline-link" href="#theses">Open investment theses →</a></div><p class="quiet-note">The current region’s GDP and inflation observations open in your existing thesis editor. Policy rates and other disconnected series are not inferred. Review the evidence and add your own reasoning before saving.</p><p class="quiet-note">${esc(refreshPolicy)} Checks pause during focused interaction or while an editor is open.</p><p class="quiet-note" id="macro-check-status" role="status"></p></div></details></dialog>`;
   refreshReference(content,feed,selection);
   content.querySelector('#macro-refresh').addEventListener('click',mountMacro);content.querySelector('#macro-thesis-note').addEventListener('click',()=>document.dispatchEvent(new CustomEvent('office:macro-thesis',{detail:{feed:structuredClone(feed),selection:structuredClone(selection)}})));
  }
  if(!same&&selection.view==='overview')mountMacroAtlas(content.querySelector('#macro-atlas'),feed,selection);
  mountMacroContext(content,selection);
  mountMarketViews(content);
  content.querySelector('#macro-check-status').textContent='Snapshot checked '+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'}).format(new Date())+' WIB. Source observation and acquisition dates are unchanged unless a new vintage is available.';
 }
 catch(error){if(content.isConnected){content._macroFeed=null;content.innerHTML=`<h3>Macro data unavailable</h3><p class="macro-warning">${esc(error.message)}</p><p class="quiet-note">No numbers or directional labels have been substituted. Your portfolio, thesis and decision records are unchanged.</p><button class="secondary" type="button" id="macro-retry">Retry published snapshot</button>`;content.querySelector('#macro-retry')?.addEventListener('click',mountMacro);mountMacroContext(content,selection);}}
 finally{content._macroLoading=false;}
}
document.addEventListener('change',e=>{if(e.target.id==='macro-country'&&!e.target.matches('[data-context-economy]')&&Object.hasOwn(CONTEXT_COUNTRIES,e.target.value)){const s=macroSelection();location.hash=macroDeskRoute(e.target.value,s.view);}});
function autoCheckMacro(){const content=document.querySelector('#macro-content');if(!document.hidden&&content&&!content.contains(document.activeElement)&&!document.querySelector('dialog[open]'))mountMacro();}
setInterval(autoCheckMacro,300000);
document.addEventListener('visibilitychange',autoCheckMacro);

// A geography without connected coverage must not prepare another region's source note.
document.addEventListener('office:macro-selected',e=>{const content=e.target.closest('#macro-content'),button=content?.querySelector('#macro-thesis-note');if(button){button.disabled=!e.detail.supported;button.title=e.detail.supported?'Prepare the current sourced region note':'No connected macro observations for this selected geography.';}});

// Keep geography discoverable without introducing another route or stored preference.
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-macro-open-map]');if(!button)return;
 const panel=document.getElementById('macro-world-map');if(!panel)return;
 panel.open=true;button.setAttribute('aria-expanded','true');
 panel.scrollIntoView({block:'start',behavior:'instant'});
 panel.querySelector('summary')?.focus({preventScroll:true});
});
document.addEventListener('toggle',event=>{
 if(event.target.id==='macro-world-map')document.querySelector('[data-macro-open-map]')?.setAttribute('aria-expanded',String(event.target.open));
},true);

// Keep supplemental histories in one place without stacking two full chart workspaces.
document.addEventListener('click',event=>{
 const tab=event.target.closest('[data-rates-pane]');if(!tab)return;const group=tab.closest('.rates-extra-grid');if(!group)return;
 group.querySelectorAll('[data-rates-pane]').forEach(button=>{const active=button===tab;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});
 group.querySelectorAll('[data-rates-panel]').forEach(panel=>panel.hidden=panel.dataset.ratesPanel!==tab.dataset.ratesPane);
 if(tab.dataset.ratesPane==='treasury')mountOfficialRates();else mountMarketViews(group);
});
document.addEventListener('keydown',event=>{
 const tab=event.target.closest('[data-rates-pane]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...tab.closest('.rates-extra-tabs').querySelectorAll('[data-rates-pane]')],index=tabs.indexOf(tab),next=tabs[event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length];next.click();next.focus();
});

document.addEventListener('click',event=>{
 if(event.target.closest('[data-macro-open-archive]')){const dialog=document.getElementById('macro-reference-dialog');if(dialog){const content=dialog.closest('#macro-content');if(content?._macroFeed)refreshReference(content,JSON.parse(content._macroFeed),macroSelection());dialog.showModal();dialog._returnFocus=event.target.closest('.macro-evidence-menu').querySelector('summary');if(!dialog._closeBound){dialog._closeBound=true;dialog.addEventListener('close',()=>dialog._returnFocus?.focus({preventScroll:true}));}if(!dialog._chartsMounted){dialog._chartsMounted=true;mountMacroChartInspectors(dialog);}mountMarketViews(dialog);}event.target.closest('.macro-evidence-menu')?.removeAttribute('open');}
 const rateButton=event.target.closest('[data-macro-open-rate-details]');if(rateButton){const dialog=document.querySelector('.rates-details-dialog');if(dialog){dialog._returnFocus=rateButton.closest('.macro-evidence-menu').querySelector('summary');if(!dialog._closeBound){dialog._closeBound=true;dialog.addEventListener('close',()=>dialog._returnFocus?.focus({preventScroll:true}));}dialog.showModal();rateButton.closest('.macro-evidence-menu').removeAttribute('open');}}
 if(event.target.closest('[data-macro-close-archive]'))event.target.closest('dialog')?.close();
});
