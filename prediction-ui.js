import {reviewPublishedPredictions,frozenForecastIdentity} from './prediction-review.js';
import {renderAccountability} from './model-accountability.js';
import {preferenceKey} from './workspace-scope.js';
import {api} from './office-storage.js';
import {continuityList,continuityTransaction} from './continuity-store.js';
import {createPrediction,registrationEligibility,predictionOutcome,validatePrediction} from './prediction-math.js';
const checkPreference=preferenceKey('longhand-office.prediction-last-check.'+new URL('.',location.href).pathname);let lastAutomaticCheck=0,accountabilityRun=null,predictionMountTicket=0;try{const t=Number(localStorage.getItem(checkPreference));if(Number.isFinite(t)&&t<=Date.now())lastAutomaticCheck=t;}catch{}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function predictionSection(){return `<section id="prediction-desk" class="prediction-desk"><p class="eyebrow">FORECAST REVIEW</p><h2>Model validation & outcomes.</h2><p>Record 5- and 20-session forecasts.</p><div class="atlas-actions"><button class="secondary" type="button" data-register-predictions disabled>Record eligible forecasts</button><button class="secondary" type="button" data-check-predictions>Review published outcomes</button></div><p id="prediction-status" role="status">Analyse a ticker to check registration eligibility.</p><div id="prediction-archive"></div></section>`;}
export async function registerPredictions(run){const at=new Date().toISOString(),records=[5,20].map(h=>createPrediction(run,h,at));return continuityTransaction(['predictions'],'readwrite',async(tx,r)=>{const s=tx.objectStore('predictions'),all=await r(s.getAll()),added=[];
 const registeredAt=new Date().toISOString(),late=registrationEligibility(run,registeredAt);
 if(late)throw Error(late);
 for(const p of records){p.registeredAt=registeredAt;const duplicate=all.find(old=>old.market===p.market&&old.ticker===p.ticker&&old.cutoff===p.cutoff&&old.basis===p.basis&&old.horizon===p.horizon&&old.coreModelVersion===p.coreModelVersion&&old.mathVersion===p.mathVersion&&(!!p.forwardFit||JSON.stringify(old.forecasts)===JSON.stringify(p.forecasts)));if(duplicate)continue;if(all.length+added.length>=500)throw Error('Prediction registry is full (500). Export your complete backup.');s.add(p);added.push(p);}return added.length;});}
function reviewEvidence(p){const e=p.outcome?.sourceEvidence,r=p.lastReview;return (p.sourceRevisionUnresolved?'<p class="evidence-label">Source revision unresolved · headline score withheld</p>':'')+(e?'<details><summary>Settlement source evidence</summary><p>Acquired '+esc(e.retrievedAt)+' · publication '+esc(e.publishedAt)+'</p><p><a target="_blank" rel="noopener noreferrer" href="'+esc(e.sourceUrl)+'">Original source</a></p><small>SHA-256 '+esc(e.sourceHash)+'</small></details>':'')+(r?'<small>Latest check: '+esc(r.checkedAt)+' · '+r.observedSessions+'/'+r.requiredSessions+' completed source sessions · '+esc(r.state)+'</small><details><summary>Retained source checks · latest 30 distinct checks</summary>'+p.reviewHistory.map(h=>'<p>'+esc(h.checkedAt)+' · '+esc(h.state)+' · '+esc(h.reason)+'</p>').join('')+'</details>':'');}
function marketWindow(w,sessions){
 const count=n=>Number(n).toLocaleString('en-US');
 const metric=n=>(100*n).toFixed(3);
 const progress=Number.isInteger(sessions)?`<progress aria-label="Market sessions observed toward ${Number(w.h)}" value="${Math.min(w.h,sessions)}" max="${Number(w.h)}"></progress>`:'';
 return `<div class="wave-horizon"><strong>${Number(w.h)} sessions</strong>
  <span>${count(w.pending)} pending · ${count(w.scored)} scored · ${count(w.withheld)} withheld</span>${progress}</div>
  ${w.scores.length?`<div class="table-wrap" tabindex="0"><table aria-label="${Number(w.h)}-session errors in log percentage points"><thead><tr><th>Model</th><th>RMSE</th><th>MAE</th><th>Direction</th></tr></thead>
   <tbody>${w.scores.map(s=>`<tr><th>${esc(s.name)}</th><td>${metric(s.rmse)}</td><td>${metric(s.mae)}</td><td>${metric(s.direction)}%</td></tr>`).join('')}</tbody></table></div>`:''}`;
}
function waveGroup(g){
 const date=x=>new Date(x).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const w=g.windows[0],active=w&&g.registeredAt;
 const total=active?(w.pending+w.scored+w.withheld).toLocaleString('en-US'):null;
 const heading=active?total+' stocks':'Awaiting registration';
 return `<section><h4>${esc(g.market)} · ${esc(heading)}</h4>
  ${!active?`<p>${g.cutoff?'Latest published close · '+date(g.cutoff)+'. ':''}Registration opens after a verified close and ends before the next possible session.</p>`:
   `<p>Frozen at the ${date(g.cutoff)} close${g.asOf?' · '+Math.min(20,g.sessions)+' of 20 market sessions through '+date(g.asOf):''}</p>
     ${g.windows.map(row=>marketWindow(row,g.sessions)).join('')}`}
  </section>`;
}
async function showMarketWave(archive){
 const block=document.createElement('section');
 block.className='local-wave';
 block.setAttribute('aria-label','Market-wide forward test');
 try{
  const res=await fetch(new URL('./data/ensemble-review.json',import.meta.url),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
  if(res.status===204||res.status===404&&['localhost','127.0.0.1'].includes(location.hostname))return;
  if(!res.ok)throw Error();
  const {version,at,groups}=await res.json();
  const cloud=version===1;
  const stale=Date.now()-Date.parse(at)>86400000;
  block.innerHTML=`<h3>Market-wide forward test</h3>
   <p>${cloud?'Cloud review':'Local research'} · ${esc(at.slice(0,16).replace('T',' '))} UTC. ${stale?'Last check was over 24 hours ago. ':''}Your browser studies are scored separately.</p>
   <div class="wave-groups">${groups.map(waveGroup).join('')}</div>
   <a class="mi-browse" href="#quant/view/intelligence">Explore Market Intelligence for these stocks →</a>
   <details><summary>How the test works</summary>
   <p>Each market freezes one group of eligible equities. Ensemble uses fixed December 2026 weights. Each completed window compares it with Damped AR, Adaptive and Shrinkage on the same adjusted Yahoo prices.</p>
   ${cloud?'<p>GitHub Actions checks verified publications automatically. Progress counts dates shared by at least three reference listings. Each stock needs its own 5 or 20 completed sessions. Missing histories and changed prices can withhold a score.</p>':''}
   <p>Lower RMSE and MAE in log percentage points are better. Direction measures the share of forecasts with the correct return sign. A single group cannot establish lasting accuracy.</p></details>`;
 }catch{block.textContent='The market-wide review is unavailable. Check the next verified price refresh.';}
 if(archive.isConnected&&!archive.querySelector('.local-wave'))archive.prepend(block);
}
export async function drawPredictions(){const el=document.querySelector('#prediction-archive');if(!el)return;try{const rows=(await continuityList('predictions')).map(validatePrediction).sort((a,b)=>b.registeredAt.localeCompare(a.registeredAt));if(!el.isConnected)return;const settled=rows.filter(p=>p.status==='settled');el.innerHTML=renderAccountability(rows,accountabilityRun)+'<details class="forecast-record-details"><summary>Individual forecasts & retained scores</summary>'+`<p>${rows.length-settled.length} pending · ${settled.length} settled · source outcomes only.</p>`+(rows.length?`<div class="table-wrap" tabindex="0"><table><thead><tr><th>Instrument</th><th>Registration date</th><th>Horizon</th><th>Outcome</th></tr></thead><tbody>${rows.map(p=>`<tr><td>${p.market} · ${esc(p.ticker)}<small>${p.basis} · ${p.currency}</small></td><td>${esc(p.registeredAt)}<small>History through ${p.cutoff}</small></td><td>${p.horizon} sessions</td><td>${p.status==='settled'?((Math.expm1(p.outcome.actualLogReturn)*100).toFixed(2)+'% · '+p.outcome.date):'Unavailable · pending outcome'}${p.checkNote?'<small>'+esc(p.checkNote)+'</small>':''}${reviewEvidence(p)}<details><summary>Frozen forecast values</summary>${p.forwardFit?`<p>Ensemble v1 · December 2026 weights · trained through ${esc(p.forwardFit.trainedThrough)}. Damped AR / Adaptive / Shrinkage · ${p.forwardFit.coefficients.slice(0,3).map(w=>(100*w).toFixed(2)+'%').join(' / ')}.</p>`:''}${p.probability?`<p>Probability of a higher close ${(100*p.probability.up).toFixed(2)}% · historical frequency ${(100*p.probability.frequency).toFixed(2)}% over ${p.probability.count} windows</p>`:''}${p.forecasts.map(f=>'<p>'+esc(f.name)+': '+(Math.expm1(f.logReturn)*100).toFixed(3)+'% · log return '+f.logReturn+'</p>').join('')}</details></td></tr>`).join('')}</tbody></table></div>`:'')+'</details>';void showMarketWave(el);}catch(e){el.textContent=e.message;}}
export async function mountPredictions(run,{fresh=false}={}){const own=++predictionMountTicket;accountabilityRun=run||null;await drawPredictions();if(own!==predictionMountTicket)return;const b=document.querySelector('[data-register-predictions]'),status=document.querySelector('#prediction-status');if(!b)return;const reason=run?registrationEligibility(run):'Analyse a ticker first.';b.disabled=!!reason;b._run=run;status.textContent=reason||'Eligible: freeze both forecast horizons before their next session starts.';if(fresh&&!reason){try{const added=await registerPredictions(run);if(b.isConnected){status.textContent=added?'Eligible forecasts recorded automatically with their original values and time.':'These forecast values are already recorded; nothing duplicated.';await drawPredictions();}}catch(e){if(status.isConnected)status.textContent='Registration failed: '+e.message;}}if(Date.now()-lastAutomaticCheck>3600000&&(await continuityList('predictions')).length&&b.isConnected){lastAutomaticCheck=Date.now();try{localStorage.setItem(checkPreference,String(lastAutomaticCheck));}catch{}await checkPending();}}
async function checkPending(){const el=document.querySelector('#prediction-status'),b=document.querySelector('[data-check-predictions]');if(!b||b.disabled)return;b.disabled=true;try{const original=await continuityList('predictions'),updates=await reviewPublishedPredictions(original),initial=new Map(original.map(p=>[p.id,p]));let settled=0,revised=0,skipped=0;await continuityTransaction(['predictions'],'readwrite',async(tx,r)=>{const store=tx.objectStore('predictions');for(const next of updates){const old=await r(store.get(next.id)),before=initial.get(next.id);if(!old||frozenForecastIdentity(old)!==frozenForecastIdentity(before)||old.status!==before.status||JSON.stringify(old.outcome)!==JSON.stringify(before.outcome)||JSON.stringify(old.lastReview)!==JSON.stringify(before.lastReview)){skipped++;continue;}store.put({...old,status:next.status,outcome:next.outcome,sourceRevisionUnresolved:next.sourceRevisionUnresolved,checkNote:next.checkNote,lastReview:next.lastReview,reviewHistory:next.reviewHistory});if(old.status==='pending'&&next.status==='settled')settled++;if(next.lastReview.state==='revised')revised++;}});if(el?.isConnected)el.textContent=settled+' new outcomes settled; '+updates.length+' registrations reviewed; '+revised+' revised source window(s) withheld; '+skipped+' concurrent change(s) preserved.';await drawPredictions();}catch(e){if(el?.isConnected)el.textContent='Outcome review failed: '+e.message;}finally{if(b.isConnected)b.disabled=false;}}
document.addEventListener('click',async e=>{if(e.target.closest('[data-check-predictions]'))await checkPending();const b=e.target.closest('[data-register-predictions]');if(b&&!b.disabled){b.disabled=true;try{const added=await registerPredictions(b._run);document.querySelector('#prediction-status').textContent=added+' new forecasts recorded. Original forecasts remain immutable.';await drawPredictions();}catch(e){document.querySelector('#prediction-status').textContent=e.message;}finally{if(b.isConnected)b.disabled=!!registrationEligibility(b._run);}}});

// Changing the instrument invalidates the current-run action, never the frozen registry.
document.addEventListener('input',e=>{if(e.target.id!=='automatic-ticker')return;++predictionMountTicket;accountabilityRun=null;const b=document.querySelector('[data-register-predictions]');if(b){b.disabled=true;b._run=null;}const status=document.querySelector('#prediction-status');if(status)status.textContent='Complete the selected instrument analysis to check registration eligibility.';drawPredictions();});
