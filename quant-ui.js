import {mountForecastPanel} from './forecast-panel.js';
import {forwardFit,supportsForward} from './prediction-math.js';
import {combineReturns,ensembleFit} from './ensemble-forecast.js';
import {shrinkageComparison} from './shrinkage-forecast.js';
import {adaptiveForDisplay} from './adaptive-forecast.js';
import {coreScenarioDisplayPaths} from './quant-math.js';
import {mountResearchLab,finishResearchMount,showResearchView} from './research-lab.js';
import {lineFigure,monteCarloFigure,chartSize} from './quant-charts.js';
import {modeControl,mountDeskMode,applyDeskMode} from './quant-mode.js';
import {comparisonSection,mountComparison} from './stock-comparison.js';
import {dataBadge} from './data-status.js';
import {manualArchiveSection,mountManualArchive} from './manual-archive.js';
import {tickerSummary,mountTickerSummary} from './ticker-summary.js';
import {predictionSection,mountPredictions} from './prediction-ui.js';
import {tickerSection,mountTicker} from './ticker-ui.js';
import {quantNavigation,mountQuantNavigation} from './quant-navigation.js';
import {advancedArchiveSection,advancedPlaceholder,mountAdvanced,mountAdvancedArchive} from './advanced-ui.js';
import {researchSection,mountResearch} from './research-ui.js';
import {atlasSection,mountAtlas} from './atlas-ui.js';
import {researchDate} from './research-layout.js';
import {api} from './office-storage.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=x=>x===null||x===undefined?'Unavailable':new Intl.NumberFormat('en-GB',{maximumFractionDigits:4}).format(x);
const pct=x=>x===null||x===undefined?'Unavailable':n(x*100)+'%';
const today=()=>new Date().toISOString().slice(0,10);
const requestKey=id=>'longhand-office.quant-request.'+id;
function rememberRequest(id,value){try{localStorage.setItem(requestKey(id),JSON.stringify(value));}catch{}}
function readRequest(id){try{const value=JSON.parse(localStorage.getItem(requestKey(id))||'null');return value?.config&&['sending','failed'].includes(value.state)?value:null;}catch{return null;}}
function runNotice(run,error=null){
 const el=document.querySelector('#quant-run-notice');if(!el)return;el.hidden=!!document.querySelector('#quant-results')?.hidden;if(el.hidden)return;
 if(run?.status==='completed'){el.hidden=true;el.replaceChildren();return;}
 if(!run){el.innerHTML='<h2>Analysis unavailable.</h2><p>'+esc(error||'The saved run could not be read.')+'</p><button type="button" class="secondary" data-recover-run>Check saved run again</button>';return;}
 const source=run.dataset?.metadata?.source||(run.config.historySource==='published-yahoo'?'Published Yahoo history':run.config.market==='IDX'?'Local Flowless history':'Yahoo daily history');
 const done=run.status==='completed',waiting=['queued','running'].includes(run.status),local=location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname)&&['4173','4174'].includes(location.port);
 const alternative=!run.requestOnly&&!waiting&&!done&&local&&run.config.market==='IDX'&&!run.config.historySource;
 const title=run.requestOnly?(run.status==='failed'?'Request not accepted.':'Checking the request…'):done?'Models ready.':run.status==='failed'?'Analysis unavailable.':run.status==='cancelled'?'Run cancelled.':'Models are running…';
 const controls=run.requestOnly?'<button type="button" class="secondary" data-retry-submission>Retry request</button><button type="button" class="secondary" data-recover-run>Check saved run again</button>':done?'<button type="button" class="secondary" data-open-run-details>Open model detail</button>':waiting?'<button type="button" class="secondary" data-cancel-run="'+esc(run.id)+'">Cancel this run</button>':'<button type="button" class="secondary" data-rerun="'+esc(run.id)+'">Retry same source</button>';
 el.innerHTML='<p class="eyebrow">'+esc(run.config.ticker+' research')+'</p><h2>'+esc(title)+'</h2><p>'+esc(done?run.dataset.observations.length+' completed observations through '+researchDate(run.dataset.metadata.lastCompletedSession)+'. Source '+source+'.':run.error||run.stage||'Submitting the selected settings.')+'</p><div class="summary-links">'+controls+(alternative?'<button type="button" class="primary" data-published-retry>Try published Yahoo history</button>':'')+'</div>'+(alternative?'<p class="quiet-note">The alternative creates a new run using a complete Yahoo snapshot, if available. It does not blend sources, lower the 350-observation requirement or replace this saved run.</p>':'');
}
export function openRun(config,force=false,{focus=true}={}){
 ++currentTicket; // Invalidate a previous poll before the new submission is accepted.
 const id=crypto.randomUUID(),url=location.pathname+location.search+'#quant/run/'+id;
 rememberRequest(id,{config,force,state:'sending',createdAt:new Date().toISOString()});
 const form=document.querySelector('#quant-form'),panel=document.querySelector('#quant-run');
 if(form&&panel){form.elements.historySource.value=config.historySource||'';for(const [name,value]of Object.entries(config))if(form.elements[name])form.elements[name].value=String(value);form.dataset.loadedRun=id;form.dispatchEvent(new CustomEvent('quant:config-loaded',{bubbles:true}));history.pushState(focus?{quantRun:id}:{quantRun:id,researchView:form.closest('.research-lab')?.dataset.labView||'overview'},'',url);document.querySelector('#quant-results').hidden=false;panel.dataset.id=id;delete panel._run;delete panel._request;panel.innerHTML='<h2>Starting the analysis…</h2><p role="status">Submitting your selected settings.</p>';if(focus){showResearchView('models');panel.focus({preventScroll:true});panel.scrollIntoView({block:'start',behavior:'auto'});}}
 else location.hash='quant/run/'+id;
 runNotice({id,config,status:'queued',stage:'Submitting the selected settings.'});const submit=form?.querySelector('[type=submit]');if(submit){submit.disabled=true;form.setAttribute('aria-busy','true');}
 api('runs',{...config,id,force}).then(()=>{try{localStorage.removeItem(requestKey(id));}catch{}if(document.querySelector('#quant-run')?.dataset.id===id)mountQuant(location.hash.slice(1));}).catch(e=>{rememberRequest(id,{config,force,state:'failed',error:e.message,createdAt:new Date().toISOString()});if(document.querySelector('#quant-run')?.dataset.id===id)mountQuant(location.hash.slice(1));}).finally(()=>{if(submit&&form.isConnected&&document.querySelector('#quant-run')?.dataset.id===id){submit.disabled=false;form.removeAttribute('aria-busy');form.dispatchEvent(new CustomEvent('quant:request-settled',{bubbles:true}));}});
 return id;
}
export function quantPage(route){
 const pre=new URLSearchParams(location.search),runId=route.startsWith('quant/run/')?route.split('/')[2]:'';
 return `<section class="quant-room"><div class="quant-layout">${quantNavigation()}<div class="quant-content"><div class="quant-head"><p class="eyebrow">QUANTITATIVE RESEARCH</p><h1>Study a stock.</h1>${modeControl()}<p>Enter a US or IDX ticker. Data and available models appear below.</p></div>${tickerSection()}<section id="quant-run-notice" class="quant-run-notice" role="status" aria-label="Saved model status" hidden></section>${tickerSummary()}${comparisonSection()}<details class="quant-custom"><summary>Custom model settings</summary><form id="quant-form" class="quant-controls"><label>Market<select name="market"><option value="US">US stocks and ETFs</option><option value="IDX">Indonesia</option></select></label><label>Ticker<input name="ticker" aria-label="Ticker" required pattern="[A-Za-z]{1,6}(([.]|-)[A-Za-z])?" maxlength="10" placeholder="Search a ticker or company" value="${esc(pre.get('ticker')||'AAPL')}" autocomplete="off" autocapitalize="characters" spellcheck="false" list="quant-tickers"><datalist id="quant-tickers"></datalist></label><label>Scenario horizon<select name="horizon"><option value="5">1 week · 5 sessions</option><option value="20">1 month · 20 sessions</option></select></label><p id="quant-data-status" class="quant-selection" role="status">Review the analysis date in Advanced settings. Models need at least 350 completed observations.</p><div class="quant-actions"><button class="primary" type="submit">Run models</button><span>Results stay on this page.</span></div><details class="quant-advanced"><summary>Advanced settings</summary><div class="quant-advanced-fields"><label>History through date<input name="cutoff" type="date" required value="${today()}" max="${today()}"></label><label>History source<select name="historySource"><option value="">Default market source</option><option value="published-yahoo">Published Yahoo snapshot</option></select></label><label>Price history<select name="basis"><option value="adjusted">Adjusted closes</option><option value="raw">Raw closes · excludes dividends</option></select></label><label>Simulation seed<input name="seed" type="number" min="1" max="4294967295" step="1" required value="20261013" aria-describedby="seed-help"></label></div><p id="seed-help" class="quant-note">A seed fixes the random draws used in simulated scenarios. Leave the default for repeatable results. The same history, settings and seed produce the same paths. It does not improve accuracy or change the AR(1) or Ridge forecasts.</p><p class="quant-note">Both 5 and 20 session forecast comparisons are included. Adjusted-price definitions follow the selected source. Inspect retained provenance. Source snapshots do not automatically retrain models.</p></details></form></details><p id="quant-launch-status" role="status"></p><section id="quant-results" ${runId?'':'hidden'}><div id="quant-run" data-id="${esc(runId)}" tabindex="-1" role="region" aria-label="Model results"><p>Recovering the saved analysis…</p></div></section><details class="quant-archive-section"><summary>Previous analyses</summary><div id="quant-archive">Reading the local archive…</div></details>${advancedArchiveSection()}${predictionSection()}${atlasSection()}${researchSection()}${manualArchiveSection()}</div></div></section>`;
}
function chart(series,labels,title,options={}){const size=chartSize('#quant-run'),available=options.width===520&&innerWidth>1100?(size.renderWidth-30)/2:size.renderWidth;return lineFigure(series,labels,{title,...size,renderWidth:available-42,...options});}
const coreDisplayCache=new WeakMap();
function coreDisplayPaths(run){if(!coreDisplayCache.has(run)){const sim=run.results.simulation,replayed=coreScenarioDisplayPaths(run.dataset.observations.map(o=>o.price),sim.horizon,sim.seed);coreDisplayCache.set(run,JSON.stringify(replayed.slice(0,sim.selectedPaths.length))===JSON.stringify(sim.selectedPaths)?replayed:sim.selectedPaths);}return coreDisplayCache.get(run);}
const formatError=v=>Number.isFinite(v)?n(v*100)+' pp':'Unavailable';
function ensembleSummary(run,h,m,shrink,percent){
 if(run.config.basis!=='adjusted'||run.dataset.metadata.instrumentType!=='EQUITY'||
    !['US','IDX'].includes(run.config.market))return '';
 const date=run.dataset.observations.at(-1).date;
 const forward=supportsForward(run);
 const fit=forward?forwardFit(run.config.market,h):ensembleFit(run.config.market,h,date);
 if(!fit)return '<p class="quiet-note">Ensemble v1 has monthly fits for 2025 and 2026 only.</p>';
 const mix=combineReturns({ar:shrink.ar,adaptive:m.prediction,shrinkage:shrink.prediction,variance:shrink.variance},h,fit);
 const names=['Damped AR','Adaptive','Shrinkage'];
 return `<div class="adaptive-forecast" data-ensemble="${h}">
  <div><strong>Ensemble v1 · Experimental</strong><strong>${pct(Math.expm1(mix.prediction))}</strong></div>
  <div>Market weights through ${esc(researchDate(fit.last))}</div>
  <details><summary>Weights and correction</summary>
   <dl>${names.map((name,i)=>`<div><dt>${name}</dt><dd>${percent(mix.weights[i])}</dd></div>`).join('')}</dl>
   <p>The volatility correction is ${(mix.correction*100).toFixed(4)} log percentage points. The fit uses ${fit.n.toLocaleString('en-US')} completed market windows. ${forward?'The forward test holds December 2026 weights fixed.':'This is a retrospective estimate.'}</p>
   <button type="button" class="secondary" data-lab-view-next="comparison" data-compare-group="${run.config.market}-${h}-${forward?'2026':date.slice(0,4)}">Compare ${run.config.market} · ${h} sessions</button>
  </details>
 </div>`;
}
function adaptiveSummary(run,f){
 const m=adaptiveForDisplay(run,f);
 if(!m)return '<p class="quiet-note">Adaptive needs matched test dates.</p>';
 const shrink=shrinkageComparison(run.dataset.observations,f);
 const percent=value=>new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:2}).format(value);
 const range=m.interval
  ?'Empirical 90% range '+percent(Math.expm1(m.interval.lower))+' to '+percent(Math.expm1(m.interval.upper))
  :'Range unavailable · needs 20 scaled errors and a positive spread';
 const relative=name=>{
  const base=f.models.find(row=>row.name===name)?.rmse;
  if(!(base>0))return 'No relative score vs '+name;
  const delta=m.rmse/base-1;
  return delta===0?'Tied with '+name:pct(Math.abs(delta))+(delta>0?' higher':' lower')+' RMSE vs '+name;
 };
 return `${ensembleSummary(run,f.horizon,m,shrink,percent)}<div class="adaptive-forecast" data-adaptive="${f.horizon}">
  <div><strong>Adaptive v1 · Experimental</strong><strong>${pct(m.priceReturn)}</strong></div>
  <div>${range}</div>
  <div>RMSE ${formatError(m.rmse)} · Direction accuracy ${percent(m.directionAccuracy)}</div>
  <details><summary>Weights and test results</summary>
   <p>Recalculated from this saved history. Each weight uses up to 60 earlier errors from completed windows. The saved core models stay unchanged.</p>
   <dl>${m.components.map(c=>`<div><dt>${c.name}</dt><dd>${percent(c.weight)}</dd></div>`).join('')}</dl>
   <p>${m.updates} weight updates · ${m.count} matching test windows. ${m.count<20?'Limited sample. ':''}${relative('Zero')}. ${relative('Mean')}.</p>
   <p>${m.intervalCount?'Observed coverage '+percent(m.coverage)+' across '+m.intervalCount+' test intervals.':'No test intervals yet.'} ${m.interval?'The range uses '+m.interval.errors+' past errors scaled by volatility. Future coverage can differ.':''}</p>
  </details>
 </div>
 <div class="adaptive-forecast" data-shrinkage="${f.horizon}">
  <div><strong>Shrinkage v1 · Experimental</strong><strong>${pct(Math.expm1(shrink.prediction))}</strong></div>
  <div>RMSE ${formatError(shrink.rmse)} · Direction accuracy ${percent(shrink.direction)}</div>
  <details><summary>Drift and test results</summary>
   <p>Uses ${shrink.observations} daily returns. Combines a volatility-adjusted drift estimate with Damped AR, capped at half the estimated horizon volatility.</p>
   <p>Daily log drift ${percent(shrink.drift)} · ${shrink.count} matching test windows. Calculated from this study only.</p>
   <button type="button" class="secondary" data-lab-view-next="comparison">Compare models across markets</button>
  </details>
 </div>`;
}
function coreForecastSummary(run){
 return '<section class="core-forecast-summary" aria-label="Return forecast comparison"><h3>Return forecasts · '+esc(run.config.market+' · '+run.config.ticker)+'</h3><p class="core-forecast-period">History through '+esc(researchDate(run.dataset.metadata.lastCompletedSession))+' · implied simple returns · historical RMSE in log percentage points</p><div class="core-forecast-grid">'+run.results.forecasts.map(f=>'<article><h4>'+f.horizon+' sessions</h4><div class="table-wrap" tabindex="0"><table><thead><tr><th>Model</th><th>Implied return</th><th>RMSE</th><th>Direction accuracy</th></tr></thead><tbody>'+f.models.map(m=>'<tr><th scope="row">'+esc(m.name)+'</th><td>'+pct(m.priceReturn)+'</td><td>'+formatError(m.rmse)+'</td><td>'+pct(m.directionAccuracy)+'</td></tr>').join('')+'</tbody></table></div>'+adaptiveSummary(run,f)+'</article>').join('')+'</div></section>';
}
function resultPage(j){
 const d=j.dataset,m=d.metadata,r=j.results,h=r.historical,dates=d.observations.map(x=>x.date),sim=r.simulation;
 return `${dataBadge({observedAt:m.lastCompletedSession})}<div class="quant-head"><p class="eyebrow">RETAINED MODEL RESULTS</p><h1>${esc(j.config.ticker)} research evidence</h1><p>History through ${esc(researchDate(m.lastCompletedSession))}<br>${esc(m.currency)} prices on the ${esc(j.config.basis)} basis. Analysis cutoff ${esc(researchDate(j.config.cutoff))}.</p></div><div class="quant-toolbar"><button class="secondary" data-rerun="${j.id}">Run again with these settings</button><button class="secondary" data-export-run="${j.id}">Export this analysis</button><button class="primary" data-attach-run="${j.id}">Attach to research</button></div>${j.cachedFrom?`<p class="quant-warning">Cached result from <a href="#quant/run/${j.cachedFrom}">the original saved analysis</a>. Source was not refreshed or refitted. Use Rerun for fresh acquisition.</p>`:''}<dl class="quant-values"><div><dt>Annualized volatility</dt><dd>${pct(h.annualizedVolatility)}</dd><small>Annualized from daily log returns</small></div><div><dt>Maximum drawdown</dt><dd>${pct(h.maxDrawdown)}</dd><small>Selected close basis</small></div><div><dt>Eligible observations</dt><dd>${r.observations}</dd><small>${esc(researchDate(r.trainPeriod[0]))} to ${esc(researchDate(r.trainPeriod[1]))}</small></div><div><dt>Historical downside risk</dt><dd>${pct(h.risk.var)}<small>Value at risk</small></dd><dd>${pct(h.risk.expectedShortfall)}<small>Expected shortfall</small></dd><small>95% confidence over ${h.risk.horizon} sessions<br>${h.risk.sampleSize} observed returns</small></div></dl><p class="quant-note">${esc(m.priceDefinition)}<br>${esc(h.risk.sign)} ${esc(h.risk.method)}</p>
 ${chart([{name:j.config.basis+' close ('+m.currency+')',values:d.observations.map(x=>x.price)}],dates,'Completed daily history',{unit:'Price · '+m.currency,xLabel:'Completed source session'})}
 <div class="quant-chart-pair">${chart([{name:'Drawdown (decimal)',values:h.drawdowns}],dates,'Peak-to-trough history',{unit:'Drawdown',percent:true,width:520})}${chart([{name:'Rolling 20-session',values:h.rolling},{name:'EWMA λ=.94',values:h.ewma}],dates.slice(1),'Annualized volatility',{unit:'Annualized volatility',percent:true,width:520})}</div>
 <h2 class="section-title">Short-horizon forecasts <span>Chronological, expanding training</span></h2><p class="quant-note">Returns, errors and intervals below are log-return decimals. RMSE and MAE compare identical scored origins. Direction is negative, zero or positive. a zero forecast matches only a zero realized return (tolerance 1e-12). No model is a trading instruction.</p>
 ${r.forecasts.map(f=>`<section class="forecast-study"><h3>${f.horizon} observed sessions</h3><div class="table-wrap" tabindex="0" role="region" aria-label="${f.horizon}-session model results"><table><thead><tr><th>Model</th><th>Forecast log return</th><th>Implied simple return</th><th>RMSE</th><th>MAE</th><th>Direction</th><th>Scored origins</th><th>90% empirical log interval</th></tr></thead><tbody>${f.models.map(x=>`<tr><td>${x.name}</td><td>${n(x.prediction)}</td><td>${pct(x.priceReturn)}</td><td>${n(x.rmse)}</td><td>${n(x.mae)}</td><td>${pct(x.directionAccuracy)}</td><td>${x.count}</td><td>${x.interval?n(x.interval.lower)+' to '+n(x.interval.upper):'Needs 20 scored errors · '+x.count+' available'}</td></tr>`).join('')}</tbody></table></div><p class="quant-note">Retrospective RMSE ranking: ${esc(f.ranking.join(' → '))}. ${esc(f.selection)}<br>${esc(f.intervalConvention)}</p><details><summary>Evaluation audit and final fitted parameters</summary><pre>${esc(JSON.stringify({period:r.evaluationPeriods.find(p=>p.horizon===f.horizon),audit:f.audit,models:f.models.map(x=>({name:x.name,training:x.training,parameters:x.parameters,zeroPredictions:x.zeroPredictions}))},null,2))}</pre></details></section>`).join('')}
 <h2 class="section-title">Assumed scenarios <span>Seed ${sim.seed} · ${sim.paths} paths</span></h2><p class="quant-note">${esc(sim.process)}<br>${esc(sim.interpretation)} Daily log mean ${n(sim.dailyMean)}. Sample sigma ${n(sim.dailySigma)}.</p>
 ${monteCarloFigure({bands:sim.bands,histogram:sim.terminal.bins},coreDisplayPaths(j),{title:'Gaussian Monte Carlo · sample-mean log drift',unit:'Price · '+m.currency,paths:sim.paths,renderWidth:chartSize('#quant-run').renderWidth-42})}
 <details class="quant-audit"><summary>Retained data, provenance and reproducibility</summary><p>Source: ${esc(m.source)} · retrieved ${esc(m.retrievedAt)}. ${esc(m.missingPolicy)}</p><p>Excluded: ${m.omissions.length} rows / ${m.excludedSegmentRows} earlier-segment rows. No fabricated observations.</p><pre>${esc(JSON.stringify({metadata:m,config:j.config,parameters:r.parameters,dataHash:d.dataHash,configHash:j.configHash,resultHash:j.resultHash,codeHash:j.codeHash,modelVersion:r.modelVersion,runId:j.id,events:j.events},null,2))}</pre><p>Export this analysis for all retained normalized observations, scores, results and hashes.</p></details>`;
}
let currentTicket=0;
export async function mountQuant(route){
 mountResearchLab(route);mountTicker(openRun);mountAtlas();mountResearch();mountAdvancedArchive();mountDeskMode();mountQuantNavigation();mountTickerSummary();mountComparison();mountPredictions();mountManualArchive();finishResearchMount();
 const ticket=++currentTicket;
 const form=document.querySelector('#quant-form');if(form){const sync=()=>{form.elements.ticker.pattern=form.elements.market.value==='IDX'?'[A-Za-z]{4}([.][Jj][Kk])?':'[A-Za-z]{1,6}(([.]|-)[A-Za-z])?';};sync();if(!form.dataset.quantBound){form.dataset.quantBound='true';form.elements.market.addEventListener('change',sync);form.elements.cutoff.addEventListener('focus',()=>{form.elements.cutoff.max=today();});}}
 const archive=async()=>{
  try{const list=await api('runs');if(ticket!==currentTicket||!document.querySelector('#quant-archive'))return;document.querySelector('#quant-archive').innerHTML=list.length?`<div class="table-wrap" tabindex="0"><table><thead><tr><th>Instrument</th><th>Cutoff</th><th>Version</th><th>Status</th><th>Created</th></tr></thead><tbody>${list.map(j=>`<tr><td><a href="#quant/run/${j.id}">${esc(j.config.ticker)} · ${j.config.market}</a></td><td>${j.config.cutoff}</td><td>${j.version}${j.cachedFrom?' · cached':''}</td><td>${esc(j.status)}</td><td>${esc(j.created)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="quant-note">No analyses yet. Choose an instrument to begin. No demonstration results are mixed into this archive.</p>';}catch(e){if(ticket===currentTicket)document.querySelector('#quant-archive')?.replaceChildren(document.createTextNode(e.message));}return;
 };archive();if(!route.startsWith('quant/run/'))return;
 const id=route.split('/')[2];let notFound=0;
 const poll=async()=>{
  const panel=document.querySelector('#quant-run');if(ticket!==currentTicket||!panel||panel.dataset.id!==id)return;
  try{const j=await api('run/'+id);if(!panel.isConnected||ticket!==currentTicket||panel.dataset.id!==id)return;panel._run=j;
   runNotice(j);const form=document.querySelector('#quant-form');if(form&&form.dataset.loadedRun!==id){form.dataset.hydrating='true';form.elements.historySource.value=j.config.historySource||'';for(const [name,value]of Object.entries(j.config))if(form.elements[name])form.elements[name].value=String(value);form.dataset.loadedRun=id;form.elements.market.dispatchEvent(new Event('change'));form.dispatchEvent(new CustomEvent('quant:config-loaded',{bubbles:true}));delete form.dataset.hydrating;}
   if(j.status==='completed'){const core=resultPage(j).replaceAll('<h1>','<h2 class="quant-result-title">').replaceAll('</h1>','</h2>');panel.innerHTML='<section id="forecast-panel" aria-label="Historical forecast performance"></section>'+advancedPlaceholder()+coreForecastSummary(j)+'<details class="advanced-core-audit"><summary>Core history, settings & full audit</summary>'+core+'</details>';mountForecastPanel(panel.querySelector('#forecast-panel'),j);mountAdvanced(j);mountPredictions(j,{fresh:Date.now()-Date.parse(j.created)<120000&&!j.cachedFrom});document.querySelector('#quant-launch-status').textContent='';archive();return;}
   panel.innerHTML=`<div class="quant-head"><p class="eyebrow">${esc(j.config.ticker)} · VERSION ${j.version}</p><h2 class="quant-result-title">${j.status==='failed'?'Analysis unavailable.':j.status==='cancelled'?'Run cancelled.':'Following the evidence.'}</h2></div><p class="job-stage" role="status">${esc(j.stage)}</p>${j.error?`<p class="quant-warning">${esc(j.error)}</p>`:''}<ol class="job-events">${j.events.map(e=>`<li><time>${esc(e.at)}</time><span>${esc(e.stage)}</span></li>`).join('')}</ol>${['queued','running'].includes(j.status)?`<button class="secondary" data-cancel-run="${j.id}">Cancel this run</button>`:`<button class="primary" data-rerun="${j.id}">Retry analysis</button>`}<p class="quant-note">This is actual job state. Your saved analysis remains available after reload.</p>`;
   if(j.dataset&&j.status!=='running'){panel.insertAdjacentHTML('beforeend','<details class="quant-audit"><summary>Acquired data and failure audit</summary><pre>'+esc(JSON.stringify({metadata:j.dataset.metadata,observations:j.dataset.observations.length,dataHash:j.dataset.dataHash,config:j.config},null,2))+'</pre></details><button class="secondary" data-export-run="'+j.id+'">Export run audit</button>');}
   if(['queued','running'].includes(j.status))setTimeout(poll,1000);
  }catch(e){
   if(!panel.isConnected||ticket!==currentTicket||panel.dataset.id!==id)return;
   const draft=readRequest(id);panel._request=draft;runNotice(draft?{id,requestOnly:true,config:draft.config,status:draft.state==='failed'?'failed':'queued',error:draft.error,stage:'Request has not appeared in the saved archive yet.'}:null,e.message);
   panel.innerHTML=draft?`<h2 class="quant-result-title">${draft.state==='failed'?'Analysis request was not accepted.':'Waiting for the local server.'}</h2><p class="quant-warning">${esc(draft.state==='failed'?draft.error:'This request has not appeared in the saved archive yet.')}</p><button class="primary" data-retry-submission>Retry analysis</button><button class="secondary" data-recover-run>Check saved run again</button><p class="quant-note">No fitted result is shown until a saved run is available.</p>`:`<h2 class="quant-result-title">Analysis unavailable.</h2><p class="quant-warning">${esc(e.message)}</p><button class="secondary" data-recover-run>Check saved run again</button><a class="secondary" href="#quant">Choose a new analysis</a>`;
   if(notFound++<8)setTimeout(poll,1000);
  }
 };poll();
}
document.addEventListener('submit',e=>{if(e.target.id!=='quant-form')return;e.preventDefault();openRun(Object.fromEntries(new FormData(e.target)));});
document.addEventListener('invalid',e=>{if(e.target.closest('#quant-form .quant-advanced'))e.target.closest('details').open=true;},true);
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-rerun],[data-cancel-run],[data-export-run],[data-recover-run],[data-attach-run],[data-retry-submission],[data-published-retry],[data-open-run-details]');if(!b)return;const run=document.querySelector('#quant-run')?._run;
 if(b.hasAttribute('data-open-run-details')){applyDeskMode('advanced',{persist:true});document.querySelector('[data-quant-jump=core]')?.click();return;}
 if(b.hasAttribute('data-published-retry')&&run){openRun({...run.config,historySource:'published-yahoo'},true,{focus:false});return;}
 if(b.hasAttribute('data-retry-submission')){const draft=document.querySelector('#quant-run')?._request;if(draft)openRun(draft.config,true);return;}
 if(b.hasAttribute('data-rerun')&&run){openRun(run.config,true);return;}
 try{
  if(b.hasAttribute('data-cancel-run')){await api('cancel',{id:b.dataset.cancelRun});mountQuant(location.hash.slice(1));}
  if(b.hasAttribute('data-recover-run'))mountQuant(location.hash.slice(1));
  if(b.hasAttribute('data-export-run')&&run){const blob=new Blob([JSON.stringify({format:'longhand-analysis',formatVersion:1,analysis:run},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='longhand-'+run.config.ticker+'-'+run.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  if(b.hasAttribute('data-attach-run')&&run)document.dispatchEvent(new CustomEvent('office:attach-analysis',{detail:run}));
 }catch(error){b.after(document.createTextNode(error.message));}
});


