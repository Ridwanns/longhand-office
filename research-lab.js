import {studyDestination,studyThesisSeed} from './workflow-continuity.js';
import {captureResearchAction} from './research-intent.js';
import {RESEARCH_VIEWS,runFromRoute,viewForJump,viewFromRoute,researchRoute,takeMarketInstrument,researchIndex,researchDate} from './research-layout.js';
import {api} from './office-storage.js';
import {listTickerStudies} from './ticker-storage.js';
import {savedAutoValuations} from './auto-valuation-ui.js';
import {listAdvancedStudies} from './advanced-storage.js';
import {continuityList} from './continuity-store.js';
import {syncWorkspaceShell} from './workspace-shell.js';
const selectedMarketSource=route=>route.match(/^quant\/source\/([a-f0-9]{64})(?:\/|$)/)?.[1]||'';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={core:'Core analysis',advanced:'Advanced study',predictions:'Registered forecast',valuations:'Valuation sensitivity',manual:'Manual study',tickers:'Ticker research'};
let root,observer,frame,readTicket=0,index=[];
const panel=view=>root?.querySelector('[data-lab-pane="'+view+'"]');
const routeView=route=>!/\/view\/|^quant\/section\//.test(route)&&Object.hasOwn(RESEARCH_VIEWS,history.state?.researchView)?history.state.researchView:viewFromRoute(route);
// The three chapters share their links across screen sizes and retain the
// exact run/source URL, even when a link opens in a second browser tab.
const chapters=[
 ['Company',{overview:'Instrument brief',intelligence:'Market Intelligence',signals:'Stock Signals',valuation:'Valuation'}],
 ['Models',{models:'Quant models',comparison:'Model comparison',trading:'Trading Lab',validation:'Forecast review',tools:'Workbench'}],
 ['Library',{thesis:'Investment thesis',saved:'Saved research'}]
];
function mountChapters(head,route){
 const nav=document.createElement('nav');
 nav.className='research-views';
 nav.setAttribute('aria-label','Research Lab sections');
 nav.innerHTML=chapters.map(([title,links])=>`<details name="lab-chapters" class="lab-chapter">
  <summary>${title}</summary><div class="lab-links">${Object.entries(links).map(([id,label])=>
   `<a href="#${esc(researchRoute(route,id))}" data-lab-view="${id}">${label}</a>`).join('')}</div>
 </details>`).join('');
 head.before(nav);
 nav.addEventListener('keydown',event=>{
  const chapter=event.target.closest('.lab-chapter');
  if(!chapter)return;
  if(event.key==='Escape'&&chapter.open){
   event.preventDefault();event.stopPropagation();chapter.open=false;chapter.querySelector('summary').focus();
  }else if(event.key==='ArrowDown'&&event.target.matches('summary')){
   event.preventDefault();chapter.open=true;chapter.querySelector('a').focus();
  }
 });
 nav.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!nav.contains(event.relatedTarget))closeChapters();
 });
}
function closeChapters(){
 root?.querySelectorAll('.lab-chapter[open]').forEach(chapter=>chapter.open=false);
}
export function showResearchView(view,{push=false,focus=false,comparison}={}){
 if(!root?.isConnected||!Object.hasOwn(RESEARCH_VIEWS,view))return;
 const previous=root.dataset.labView;
 if(push){root._missingStudy=null;const route=researchRoute(location.hash.slice(1),view);if(location.hash!=='#'+route){history.replaceState({...history.state,researchView:root.dataset.labView},'',location.href);history.pushState({researchView:view},'',location.pathname+location.search+'#'+route);}syncWorkspaceShell(route);}
 root.dataset.labView=view;
 root.querySelectorAll('[data-lab-pane]').forEach(p=>p.hidden=p.dataset.labPane!==view);
 root.querySelectorAll('a[data-lab-view]').forEach(a=>{if(a.dataset.labView===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');a.href='#'+researchRoute(location.hash.slice(1),a.dataset.labView);});
 closeChapters();
 root.querySelectorAll('.lab-chapter').forEach(chapter=>{
  chapter.toggleAttribute('data-current',!!chapter.querySelector('[aria-current]'));
 });
 const locationLabel=document.querySelector('#office-location');if(locationLabel)locationLabel.textContent=chapters.find(([,items])=>items[view])[1][view];
 if(view==='valuation')root.querySelector('[data-atlas-view=automatic]')?.click();
 const simulate=view==='tools'&&location.hash.endsWith('/section/simulators');
 panel('tools').classList.toggle('sim-open',simulate);
 if(simulate){
  if(!panel('tools').querySelector('.sim'))void loadSimulator(panel('tools'));
  if(locationLabel)locationLabel.textContent='Simulators';
 }else panel('tools').querySelector('.sim')?.dispatchEvent(new Event('pause'));
 if(!simulate&&view==='tools'&&root.querySelector('#atlas-calculator').hidden&&root.querySelector('#atlas-reference').hidden)root.querySelector('[data-atlas-view=calculator]')?.click();
 if(!simulate&&view==='tools'&&!panel('tools').querySelector('.wb'))void loadWorkbench(panel('tools'));
 if(view==='trading')void loadTrading(panel('trading'));
 if(view==='saved')readSavedResearch();
 if(view==='comparison')loadComparison(panel(view),comparison);
 if(view==='intelligence'||view==='signals')loadMarketScan(panel('intelligence'));
 if(focus){
  const pane=panel(view);
  const title=view==='overview'?root.querySelector('#automatic-ticker'):pane.querySelector(simulate?'.sim h2':'.wb h2,.lab-section-title');
  // A lazy tool can still be loading when opened from another chapter.
  if(!title)pane.tabIndex=-1;
  (title||pane).focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
 }
 drawContext();
 if(previous!==view&&view==='models')root.querySelector('#advanced-view')?.dispatchEvent(new Event('change',{bubbles:true}));
}
async function loadSimulator(pane){
 if(pane.dataset.loadingSim)return;
 pane.dataset.loadingSim='true';
 const own=root;
 try{
  const {mountSimulator}=await import('./simulator-ui.js');
  if(pane.isConnected&&root===own&&!pane.querySelector('.sim')&&location.hash.endsWith('/section/simulators')){
   mountSimulator(pane);
   if(document.activeElement===pane)pane.querySelector('.sim h2')?.focus({preventScroll:true});
  }
 }catch{}finally{delete pane.dataset.loadingSim;}
}
async function loadWorkbench(pane){
 if(pane.dataset.loadingWb)return;
 pane.dataset.loadingWb='true';
 const own=root;
 try{
  const {mountWorkbench}=await import('./lab-workbench.js');
  if(pane.isConnected&&root===own&&!pane.querySelector('.wb')&&!location.hash.endsWith('/section/simulators'))mountWorkbench(pane);
 }catch{}finally{delete pane.dataset.loadingWb;}
}
async function loadTrading(pane){
 const own=root,ticket=++pane._tradeTicket||(pane._tradeTicket=1);
 const study=own?.querySelector('#ticker-output');
 try{
  const [{takeChartLink},{mountTradingLab}]=await Promise.all([import('./linked-prices.js'),import('./trading-lab.js')]);
  if(!pane.isConnected||root!==own||pane._tradeTicket!==ticket||own.dataset.labView!=='trading')return;
  const linked=takeChartLink();
  if(linked)pane._linked=linked;
  const instrument=pane._linked||(study?.hasChildNodes()?study._study?.instrument:own._marketIntent);
  const source=instrument?instrument.market+':'+instrument.ticker:'';
  if(!own._stopChart||instrument&&pane.dataset.origin!==source){
   own._stopChart?.();
   pane.replaceChildren(pane.querySelector('.lab-section-title'));
   pane.dataset.origin=source;
   own._stopChart=mountTradingLab(pane,instrument);
  }
 }catch{
  if(!pane.isConnected||root!==own||own.dataset.labView!=='trading')return;
  const msg=document.createElement('p');msg.setAttribute('role','status');msg.textContent='Trading Lab could not load. ';
  const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.onclick=()=>loadTrading(pane);
  msg.append(retry);pane.replaceChildren(pane.querySelector('.lab-section-title'),msg);
 }
}
async function loadMarketScan(pane){
 const existing=pane.querySelector('.market-scan');
 const consumeIntent=()=>{
  try{
   const raw=sessionStorage.getItem('longhand-office.scan-intent');
   if(!raw)return null;
   sessionStorage.removeItem('longhand-office.scan-intent');
   return JSON.parse(raw);
  }catch{return null;}
 };
 const select=host=>{
  const intent=consumeIntent();
  if(intent&&host.applyScanIntent){host.applyScanIntent(intent);return;}
  const search=host.querySelector('input[type=search]');
  if(!search||!pane.dataset.scanStock)return;
  search.value=pane.dataset.scanStock;
  delete pane.dataset.scanStock;
  search.dispatchEvent(new Event('input'));
 };
 if(existing){
  if(!pane.hidden){existing.showScan?.();select(existing);}
  else{
   const intent=consumeIntent();
   if(intent&&existing.applyScanIntent)existing.applyScanIntent(intent);
   else existing.refreshSignals?.();
  }
  return;
 }
 const host=document.createElement('div');
 const signals=document.createElement('div');
 signals.className='stock-signals';
 panel('signals').append(signals);
 signals.textContent='Loading Stock Signals…';
 host.className='market-scan';
 host.textContent='Loading the latest market scan…';
 pane.append(host);
 try{
  const {mountScan}=await import('./market-scan.js');
  if(host.isConnected){await mountScan(host,signals,view=>showResearchView(view,{push:true,focus:true}));select(host);}
 }catch{
  const retry=document.createElement('button');
  retry.type='button';
  retry.textContent='Retry';
  retry.onclick=()=>{host.remove();signals.remove();loadMarketScan(pane);};
  const again=retry.cloneNode(true);again.onclick=retry.onclick;
  signals.replaceChildren('Stock Signals could not load. ',again);
  host.replaceChildren('Market Intelligence could not load the latest publication. ',retry);
 }
}
async function loadComparison(pane,comparison){
 const existing=pane.querySelector('.model-comparison');
 if(existing){
  if(!comparison)return;
  // An explicit ticker link starts a new selection. Ordinary navigation keeps the chart.
  existing.remove();
 }
 const host=document.createElement('div');
 host.className='model-comparison';
 host.textContent='Loading equity backtests…';
 pane.append(host);
 try{
  const {mountComparison}=await import('./model-comparison.js');
  if(host.isConnected)mountComparison(host,comparison);
 }catch{
  const retry=document.createElement('button');
  retry.type='button';
  retry.textContent='Retry';
  retry.onclick=()=>{host.remove();loadComparison(pane,comparison);};
  host.replaceChildren('Model comparison could not load. ',retry);
 }
}
export function retainResearchLab(route){
 if(!root?.isConnected||!route.startsWith('quant')||studyDestination(route))return false;
 if(selectedMarketSource(route)!==(root.dataset.marketSourceHash||''))return false;
 if(runFromRoute(route)!==(root.querySelector('#quant-run')?.dataset.id||''))return false;
 // An explicit legacy run link must recover its own results after another retained
 // ticker hid the prior model panel, or an independently opened advanced study.
 if(/^quant\/run\/[^/]+$/.test(route)&&(root.querySelector('#quant-results').hidden||root.querySelector('#advanced-output')?._study?.sourceRunId&&root.querySelector('#advanced-output')._study.sourceRunId!==runFromRoute(route)))return false;
 showResearchView(routeView(route),{focus:true});return true;
}
export function releaseResearchLab(){root?._stopChart?.();observer?.disconnect();cancelAnimationFrame(frame);readTicket++;root=null;index=[];}
function move(selector,view){const el=root.querySelector(selector);if(el)panel(view).append(el);return el;}
export function mountResearchLab(route){
 const next=document.querySelector('.quant-room');if(!next)return;
 if(root===next&&next.dataset.labMounted)return;
 root?._stopChart?.();observer?.disconnect();cancelAnimationFrame(frame);readTicket++;root=next;index=[];root.dataset.labMounted='true';root.classList.add('research-lab');
 const content=root.querySelector('.quant-content'),head=content.querySelector(':scope>.quant-head');
 head.querySelector('h1').textContent='Research Lab';head.querySelector(':scope>p:last-child').textContent='Study the evidence. Keep assumptions and retained research in view.';
 const context=document.createElement('div');context.className='lab-context';context.innerHTML='<strong data-lab-instrument>No instrument selected</strong><div data-lab-source>Choose a ticker in Research overview, or open a retained study.</div><p data-lab-job role="status"></p><details class="lab-source-audit" hidden><summary>Study details</summary><div data-lab-source-audit></div></details>';head.after(context);
 mountChapters(head,route);
 const shortcut=document.createElement('button');
 shortcut.type='button';shortcut.textContent='Trading Lab';shortcut.dataset.labViewNext='trading';
 shortcut.className='lab-chart-link';
 context.append(shortcut);
 const actions=root.querySelector('.ticker-archive-actions');
 if(actions){
  const drawer=document.createElement('details');
  drawer.className='lab-file-actions';
  drawer.innerHTML='<summary>Study actions</summary>';
  actions.before(drawer);drawer.append(actions);
 }
 const nextStep=document.createElement('nav');nextStep.className='workflow-links';nextStep.setAttribute('aria-label','Research next steps');nextStep.innerHTML='<button type="button" class="secondary" data-lab-use-current>Use displayed study in a thesis</button>';context.append(nextStep);
 for(const [key,label]of Object.entries(RESEARCH_VIEWS)){const p=document.createElement('section');p.dataset.labPane=key;p.id='lab-'+key;p.hidden=true;p.setAttribute('aria-labelledby','lab-title-'+key);p.innerHTML='<h2 class="lab-section-title" id="lab-title-'+key+'" tabindex="-1">'+label+'</h2>';content.append(p);}
 move('.ticker-desk','overview');move('#ticker-summary','overview');move('#stock-comparison','overview');
 move('#quant-run-notice','models');move('.quant-custom','models');move('#quant-launch-status','models');move('#quant-results','models');move('#prediction-desk','validation');
 move('#atlas-desk','valuation');root.querySelector('#atlas-desk').open=true;
 const atlasTabs=root.querySelector('.atlas-tabs');atlasTabs.hidden=true;panel('tools').append(atlasTabs);move('#atlas-calculator','tools');move('#atlas-reference','tools');move('#research-desk','tools');
 root.querySelector('#lab-title-models').insertAdjacentHTML('afterend','<p data-lab-model-availability role="status">Choose an instrument or a retained run.</p><details class="lab-model-coverage"><summary>Available methods and data requirements</summary><p>Core methods include AR(1), Ridge, Mean and Zero. Advanced methods cover return forecasts, volatility, market regimes, tail risk and scenarios.</p><p>OLS, KNN, Boosting, GARCH, EWMA and HMM remain available. HAR and Kalman beta require matching source data. Unavailable analyses explain what is missing.</p></details><div class="lab-model-controls"><button type="button" class="secondary" data-lab-jump="ticker">Choose an instrument</button></div>');
 panel('valuation').querySelector('.lab-section-title').insertAdjacentHTML('afterend','<button type="button" class="secondary" data-lab-saved-kind="valuations">Saved valuation studies</button>');
 const methods=root.querySelector('#research-form [name=method]');
 if(methods){
  const picker=document.createElement('div');
  picker.className='lh-methods';
  for(const option of methods.options){
   const b=document.createElement('button');
   b.type='button';b.dataset.studyMethod=option.value;b.textContent=option.text;
   picker.append(b);
  }
  panel('tools').prepend(picker);
 }
 panel('tools').insertAdjacentHTML('afterbegin','<div class="lab-tool-links"><button type="button" class="secondary" data-lab-jump="calculator">Decision calculators</button><button type="button" class="secondary" data-lab-jump="research">Options, bonds & portfolio risk</button><button type="button" class="secondary" data-lab-jump="reference">Historical Atlas reference</button></div>');
 panel('thesis').insertAdjacentHTML('beforeend','<div data-lab-thesis></div><div class="lab-tool-links"><button type="button" class="primary" data-lab-thesis-write disabled>Review evidence & write thesis</button><a class="secondary" href="#theses">Open existing investment theses</a><a class="secondary" href="#library">Longhand Research</a></div>');
 panel('saved').insertAdjacentHTML('beforeend','<div class="lab-saved-controls"><label>Search<input type="search" id="research-saved-query" placeholder="Ticker, study or method"></label><label>Archive<select id="research-saved-kind"><option value="">All research</option>'+Object.entries(labels).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')+'</select></label><button type="button" class="secondary" data-lab-saved-refresh>Refresh</button></div><p data-lab-saved-status role="status"></p><div id="research-saved-index"></div><details class="lab-original-archives"><summary>Original archives & export controls</summary><div data-lab-original-archives></div></details>');
 const original=root.querySelector('[data-lab-original-archives]');
 // An original archive button must expose its destination before the
 // asynchronous reader captures the active URL and revision.
 original.addEventListener('click',event=>{
  if(root?.dataset.labView!=='saved')return;
  const target=event.target.closest('[data-auto-value-open],[data-ticker-open],[data-advanced-open]');
  if(!target)return;
  const view=target.hasAttribute('data-ticker-open')?'overview':target.hasAttribute('data-auto-value-open')?'valuation':'models';
  showResearchView(view,{push:true,focus:true});
 });
 for(const selector of ['#quant-archive','#advanced-archive','#manual-archive']){const el=root.querySelector(selector);if(el)original.append(el.closest('details'));}
 const tickerArchive=root.querySelector('.ticker-retained');if(tickerArchive)original.append(tickerArchive);
 const valuationArchive=root.querySelector('#auto-value-archive');if(valuationArchive)original.append(valuationArchive.closest('details'));
 // Keep the legacy 22-section controls as an optional, collapsed precision navigator.
 const shortcuts=document.createElement('details');shortcuts.className='lab-precision';shortcuts.innerHTML='<summary>Detailed section shortcuts</summary>';root.querySelector('.quant-layout').append(shortcuts);shortcuts.append(root.querySelector('.quant-sidebar'),root.querySelector('.quant-mobile-nav'));
 observer=new MutationObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(drawContext);});for(const selector of ['#ticker-output','#quant-run','#auto-value-output','[data-summary-body]'])observer.observe(root.querySelector(selector),{childList:true,subtree:true});
 const intent=takeMarketInstrument();if(intent&&!runFromRoute(route)&&!studyDestination(route)){root.querySelector('#automatic-ticker').value=intent.market+':'+intent.ticker;root._marketIntent=intent;root._marketOrigin=intent;}
 showResearchView(routeView(route));drawContext();
 if(selectedMarketSource(route))void import('./market-data-ui.js').then(({mountMarketDataLab})=>mountMarketDataLab(root,route)).then(()=>{if(root?.isConnected)drawContext();}).catch(()=>{});
}
export function finishResearchMount(){const destination=studyDestination(location.hash.slice(1));if(destination){openStudyDestination(destination);return;}const own=root,intent=root?._marketIntent;if(!intent)return;delete root._marketIntent;queueMicrotask(()=>{if(own.isConnected&&own===root&&!runFromRoute(location.hash.slice(1)))own.querySelector('#ticker-form').requestSubmit();});}
function contextFacts(facts,audit=[]){
 const source=root.querySelector('[data-lab-source]'),detail=root.querySelector('[data-lab-source-audit]');
 source.innerHTML=facts.map(([label,value])=>'<span class="lab-fact"><b>'+esc(label)+'</b><span>'+esc(value)+'</span></span>').join('');
 // Keep the active company visible while its acquisition details stay together.
 const compact=['overview','valuation'].includes(root.dataset.labView)&&!root.dataset.marketSourceHash;
 if(compact)detail.before(source);
 else root.querySelector('[data-lab-job]').before(source);
 const markup=audit.map(text=>'<p>'+esc(text)+'</p>').join('');
 if(detail.innerHTML!==markup)detail.innerHTML=markup;
 detail.closest('details').hidden=!audit.length;
}
function drawContext(){
 if(!root?.isConnected)return;
 if(root.dataset.marketSourceHash&&root._sourceRecord){
  root.dataset.hasInstrument='true';
  const d=root._sourceRecord;
  root.querySelector('[data-lab-instrument]').textContent=d.instrument.symbol+' research';
  contextFacts([['Market',d.instrument.market],['Source',d.provider],['Observed',researchDate(d.quote?.observedAt)],['Retrieved',researchDate(d.source.retrievedAt,{time:true})]],[
   'Frozen source '+root.dataset.marketSourceHash,
   'Retrieved '+d.source.retrievedAt+'. Observed '+(d.quote?.observedAt||'not supplied')+'. Existing legacy studies below remain separate.'
  ]);
  root.querySelector('[data-lab-job]').textContent='Review inputs before running models or valuations for this source.';
  root.querySelector('.workflow-links').hidden=true;
  root.querySelector('[data-lab-model-availability]').textContent='Selected source models are above. Original model archives remain available below.';
  return;
 }
 const ticker=root.querySelector('#ticker-output'),study=ticker.hasChildNodes()?ticker._study:null,run=root.querySelector('#quant-run')?._run,valuation=root.querySelector('#auto-value-output'),v=valuation.hasChildNodes()?valuation._study:null;
 // A valuation can use a different ticker from the brief or the model run.
 const valuationView=root.dataset.labView==='valuation'&&v;
 const target=root._studyTarget,preferred=valuationView?v.fundamental:root.dataset.labView==='models'&&target?.kind==='advanced'&&root.querySelector('#advanced-output')?._study?.id===target.id?root.querySelector('#advanced-output')._study.source:null;
 const i=preferred||study?.instrument||(run?{ticker:run.config.ticker,market:run.config.market,name:run.dataset?.metadata?.listing||'',currency:run.dataset?.metadata?.currency||''}:null);
 root.dataset.hasInstrument=String(Boolean(i));
 root.querySelector('[data-lab-instrument]').textContent=i?i.ticker+(i.name?' '+i.name:''):'No instrument selected';
 const dates=valuationView?'Valuation for '+i.ticker+'. Price date '+researchDate(v.quote?.marketDate)+'.':preferred?'Retained '+labels[target.kind]+' for '+i.ticker+'. Source date '+researchDate(i.cutoff||v?.quote?.marketDate)+'. Other panels may retain separate studies.':study?'Price observed '+researchDate(study.quote?.marketDate||study.quote?.date)+'. Model history through '+researchDate(study.modelCutoff)+'.':run?'Retained run through '+researchDate(run.config.cutoff)+'. '+run.config.basis+' prices.':'Choose a ticker in Research overview, or open a retained study.';
 const advanced=root.querySelector('#advanced-output')?._study,origin=root._marketOrigin;
 root.querySelector('[data-lab-source]').dataset.marketOrigin=origin?JSON.stringify(origin):'';
 if(i){
  const matchingStudy=study?.instrument?.market===i.market&&study?.instrument?.ticker===i.ticker?study:null,matchingValuation=v?.fundamental?.market===i.market&&v?.fundamental?.ticker===i.ticker?v:null;
  const priceDate=valuationView?matchingValuation?.quote?.marketDate:matchingStudy?.quote?.marketDate||matchingStudy?.quote?.date;
  const historyDate=preferred?preferred.cutoff:matchingStudy?.modelCutoff||run?.config.cutoff;
  const facts=[['Market',i.market],['Price date',researchDate(priceDate)],['Model history',valuationView?'Separate from valuation inputs':researchDate(historyDate)]];
  const audit=[dates];
  if(matchingStudy?.publishedAt&&!valuationView)audit.push('Source publication '+study.publishedAt);
  if(origin?.source)audit.push('Arrived from Markets. Provider '+(origin.source.provider||'unavailable')+'. Observation '+(origin.source.observationDate||'unavailable')+'. This source is separate from retained model inputs.');
  if(v)audit.push('Valuation study for '+v.fundamental.market+' '+v.fundamental.ticker+'. Created '+v.createdAt);
  if(advanced)audit.push('Advanced study for '+advanced.source.market+' '+advanced.source.ticker+'. History through '+advanced.source.cutoff);
  contextFacts(facts,audit);
 }else{
  const source=root.querySelector('[data-lab-source]');
  root.querySelector('[data-lab-job]').before(source);
  source.textContent=dates;root.querySelector('.lab-source-audit').hidden=true;}
 root.querySelector('[data-lab-job]').textContent=run&&root.dataset.labView==='models'?'Core analysis '+run.status+(run.config.ticker!==i?.ticker?' for '+run.config.ticker+' as a separate retained study':''):'';
 root.querySelector('[data-lab-model-availability]').textContent=study&&!study.runId?'Core models unavailable for this selected source study. '+(study.historyError||'No eligible published model cutoff.'):run?(run.status==='completed'?'':'Retained '+run.config.ticker+' analysis '+run.status+'.'):'Choose an instrument or a retained run.';
 const brief=root.querySelector('[data-summary-body]')?._brief,el=root.querySelector('[data-lab-thesis]');
 const use=root.querySelector('[data-lab-use-current]'),view=root.dataset.labView;use.textContent=view==='valuation'?'Use valuation in thesis':view==='models'&&advanced?'Use study in thesis':view==='models'?'Use model in thesis':'Use instrument brief in a thesis';use.hidden=!['models','valuation'].includes(view);use.disabled=view==='valuation'?!v:view==='models'?(!advanced&&run?.status!=='completed'):view==='overview'?!brief:true;
 if(root.dataset.labView!=='thesis')return;
 el.innerHTML=brief?'<h3>'+esc(brief.instrument.market+' · '+brief.instrument.ticker)+'</h3><p>Evidence is prepared from the existing Investment brief. Review source dates, model cutoff and valuation assumptions before saving.</p><p class="quiet-note">'+esc(dates)+'</p>':'<p>Choose a ticker in Research overview or open a saved thesis.</p>';
 root.querySelector('[data-lab-thesis-write]').disabled=!brief;
}
async function readSavedResearch(){
 const own=++readTicket,el=root.querySelector('#research-saved-index'),status=root.querySelector('[data-lab-saved-status]');status.textContent='Reading existing archives…';
 const jobs={core:()=>api('runs'),advanced:listAdvancedStudies,predictions:()=>continuityList('predictions'),valuations:savedAutoValuations,manual:()=>continuityList('manual'),tickers:listTickerStudies};
 const results=await Promise.allSettled(Object.values(jobs).map(fn=>fn()));if(own!==readTicket||!el.isConnected)return;
 const groups={},failed=[];Object.keys(jobs).forEach((key,n)=>{if(results[n].status==='fulfilled')groups[key]=results[n].value;else failed.push(labels[key]+': '+results[n].reason.message);});index=researchIndex(groups);status.textContent=root._missingStudy||(failed.length?'Incomplete index — '+failed.join('; '):'');renderSaved();
}
function renderSaved(){if(!root?.isConnected)return;const q=root.querySelector('#research-saved-query').value.trim().toLowerCase(),kind=root.querySelector('#research-saved-kind').value,rows=index.filter(r=>(!kind||r.kind===kind)&&(r.ticker+' '+r.market+' '+r.label+' '+labels[r.kind]).toLowerCase().includes(q)),el=root.querySelector('#research-saved-index'),groups=new Map();
 for(const row of rows){const key=row.market+'|'+row.ticker;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
 el.innerHTML=rows.length?'<p class="quiet-note">'+groups.size+(groups.size===1?' instrument':' instruments')+' · '+rows.length+(rows.length===1?' matching study':' matching studies')+'</p><div class="saved-study-grid">'+[...groups.values()].map(studies=>{const selected=studies[0];return '<article class="saved-study-group"><h3><small>'+esc(selected.market)+'</small> '+esc(selected.ticker)+'</h3><label><span class="sr-only">Study for '+esc(selected.ticker)+'</span><select data-lab-artifact>'+studies.map(r=>'<option value="'+esc(r.kind+'|'+r.id)+'">'+esc(labels[r.kind]+' · '+researchDate(r.date,{time:true})+' · '+r.status)+'</option>').join('')+'</select></label><div class="summary-links"><button type="button" class="secondary" data-lab-open-kind="'+selected.kind+'" data-lab-open-id="'+esc(selected.id)+'">Open study</button><button type="button" class="secondary" data-lab-use-kind="'+selected.kind+'" data-lab-use-id="'+esc(selected.id)+'">Use in thesis</button></div></article>';}).join('')+'</div>':'<p class="quiet-note">'+(index.length?'No retained research matches these filters.':'Analyse a ticker to save your first study here.')+'</p>';
}

document.addEventListener('office:quant-navigation',e=>{if(root?.isConnected){showResearchView(viewForJump(e.detail.key));const kind={models:'core',advanced:'advanced',valuations:'valuations',tickers:'tickers',manual:'manual'}[e.detail.key];if(kind){root.querySelector('#research-saved-kind').value=kind;renderSaved();}}});
document.addEventListener('click',e=>{
 if(!e.target.closest('.lab-chapter'))closeChapters();
 const browse=e.target.closest('a[data-scan-stock]');
 if(browse&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
  e.preventDefault();
  panel('intelligence').dataset.scanStock=browse.dataset.scanStock;
  showResearchView('intelligence',{push:true,focus:true});return;
 }
 const a=e.target.closest('a[data-lab-view]');if(a&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();showResearchView(a.dataset.labView,{push:true,focus:true});return;}
 const step=e.target.closest('[data-lab-view-next]');
 if(step){
  showResearchView(step.dataset.labViewNext,{push:true,focus:true,comparison:step.dataset.compareGroup});
  return;
 }
 const evidence=e.target.closest('[data-lab-use-kind],[data-lab-use-current]');if(evidence){useResearchEvidence(evidence);return;}
 const method=e.target.closest('[data-study-method]');
 if(method){
  const choice=root.querySelector('#research-form [name=method]');
  if(choice.value!==method.dataset.studyMethod){
   choice.value=method.dataset.studyMethod;
   choice.dispatchEvent(new Event('change',{bubbles:true}));
  }
  root.querySelector('[data-lab-jump=research]').click();
  choice.focus({preventScroll:true});
  return;
 }
 const jump=e.target.closest('[data-lab-jump]');if(jump){const toolkit=root?.querySelector('#research-desk');if(toolkit)toolkit.open=jump.dataset.labJump==='research';root?.querySelector('[data-quant-jump="'+jump.dataset.labJump+'"]')?.click();return;}
 if(e.target.closest('[data-lab-thesis-write]')){root?.querySelector('[data-start-investment-flow]')?.click();return;}
 if(e.target.closest('[data-lab-saved-refresh]'))readSavedResearch();
 const savedKind=e.target.closest('[data-lab-saved-kind]');if(savedKind){showResearchView('saved',{push:true,focus:true});root.querySelector('#research-saved-kind').value=savedKind.dataset.labSavedKind;renderSaved();}
 const open=e.target.closest('[data-lab-open-kind]');if(open){const row=index.find(r=>r.kind===open.dataset.labOpenKind&&r.id===open.dataset.labOpenId);if(!row)return;if(row.kind==='core'){location.hash='#quant/run/'+encodeURIComponent(row.id);return;}const cfg={advanced:['models','data-advanced-open'],valuations:['valuation','data-auto-value-open'],manual:['tools','data-manual-open'],tickers:['overview','data-ticker-open'],predictions:['models',null]}[row.kind];
  const button=cfg[1]?[...root.querySelectorAll('['+cfg[1]+']')].find(b=>b.getAttribute(cfg[1])===row.id):null;
  if(cfg[1]&&!button){root.querySelector('[data-lab-saved-status]').textContent='Original archive controls are not ready. Refresh the index and retry.';return;}
  showResearchView(cfg[0],{push:true,focus:true});
  if(button)button.click();
  else root.querySelector('[data-quant-jump=predictions]')?.click();
 }
 // Existing Atlas view buttons continue to control the same original sections.
 const atlas=e.target.closest('[data-atlas-view]');if(atlas&&e.isTrusted){showResearchView(atlas.dataset.atlasView==='automatic'?'valuation':'tools');}
});
document.addEventListener('change',e=>{if(e.target.id==='research-saved-kind')renderSaved();});
document.addEventListener('input',e=>{if(e.target.id==='research-saved-query')renderSaved();});
// A scan action also replaces the query string. History traversal then fires
// popstate without a hashchange, even when the research pane changed.
window.addEventListener('popstate',()=>{
 if(!root?.isConnected||!['signals','intelligence'].includes(root.dataset.labView))return;
 const route=location.hash.slice(1),view=viewFromRoute(route);
 if(!route.startsWith('quant/')||view===root.dataset.labView||!['intelligence','signals'].includes(view))return;
 if(retainResearchLab(route))syncWorkspaceShell(route);
});
window.addEventListener('hashchange',()=>{if(!root?.isConnected){observer?.disconnect();readTicket++;root=null;}});

// Deep links delegate to existing archive handlers. Reads cannot outlive a newer user action.
async function openStudyDestination(destination){
 const own=root,live=captureResearchAction(own),url=location.href;own._studyTarget=destination;
 await readSavedResearch();
 if(!live()||url!==location.href)return;
 const row=index.find(r=>r.kind===destination.kind&&r.id===destination.id);
 if(!row){own._missingStudy='This study is not in the available archives. Restore its complete backup or choose another retained study. No replacement study was loaded.';showResearchView('saved');own.querySelector('[data-lab-saved-status]').textContent=own._missingStudy;return;}
 const config={advanced:['models','data-advanced-open'],valuations:['valuation','data-auto-value-open'],manual:['tools','data-manual-open'],tickers:['overview','data-ticker-open'],predictions:['models',null]}[row.kind];
 await Promise.all([own.querySelector('#atlas-form')?._draftReady,own.querySelector('#research-form')?._draftReady]);
 if(!live())return;
 showResearchView(config[0]);
 if(config[1]){const button=document.createElement('button');button.type='button';button.hidden=true;button.setAttribute(config[1],row.id);own.append(button);button.click();button.remove();}
 else own.querySelector('[data-quant-jump=predictions]')?.click();
}
async function useResearchEvidence(button){
 const own=root,live=captureResearchAction(button),view=own.dataset.labView;
 try{
  let kind=button.dataset.labUseKind,study;
  if(kind){const row=index.find(r=>r.kind===kind&&r.id===button.dataset.labUseId);if(!row)throw Error('Refresh the saved index before selecting evidence.');study=row.raw;if(kind==='core')study=await api('run/'+encodeURIComponent(row.id));}
  else if(view==='valuation'){kind='valuations';study=own.querySelector('#auto-value-output')?._study;}
  else if(view==='models'){const advanced=own.querySelector('#advanced-output');if(advanced?.hasChildNodes()&&advanced._study){kind='advanced';study=advanced._study;}else{kind='core';study=own.querySelector('#quant-run')?._run;}}
  else {const brief=own.querySelector('[data-summary-body]')?._brief;if(brief){own.querySelector('[data-start-investment-flow]')?.click();return;}kind='core';study=own.querySelector('#quant-run')?._run;}
  if(!live())return;
  const seed=studyThesisSeed(kind,study);
  const brief=own.querySelector('[data-summary-body]')?._brief;if(kind==='valuations'&&brief?.context.valuationStudyId===study.id){seed.context=structuredClone(brief.context);seed.analysisRefs=brief.analysisRef?[structuredClone(brief.analysisRef)]:[];}
  document.dispatchEvent(new CustomEvent('office:research-thesis',{detail:seed}));
 }catch(error){if(live())own.querySelector('[data-lab-job]').textContent=error.message;}
}
document.addEventListener('input',e=>{if(e.target.id==='automatic-ticker'&&root)root._studyTarget=null;});


document.addEventListener('change',event=>{if(!event.target.matches('[data-lab-artifact]'))return;const [kind,id]=event.target.value.split('|'),row=index.find(r=>r.kind===kind&&r.id===id);if(!row)return;const card=event.target.closest('.saved-study-group'),open=card.querySelector('[data-lab-open-kind]'),use=card.querySelector('[data-lab-use-kind]');open.dataset.labOpenKind=use.dataset.labUseKind=kind;open.dataset.labOpenId=use.dataset.labUseId=id;});
