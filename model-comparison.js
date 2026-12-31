import {benchmark as data} from './equity-benchmark.js';

const groups=['IDX-5','IDX-20','US-5','US-20'];
const metrics={rmse:'RMSE',mae:'MAE',direction:'Direction',brier:'Brier',loss:'Log loss'};
const labels={
 Zero:'Zero',Mean:'Mean · core',AR1:'AR(1) · core',Ridge:'Ridge · core',RollingMean:'Mean · rolling',
 RollingAR:'AR(1) · rolling',AdvancedRidge:'Ridge · advanced',OLS:'OLS',KNN50:'KNN 50',Boosting:'Boosting',
 DampedAR:'Damped AR',Adaptive:'Adaptive',Shrinkage:'Shrinkage',Even:'Even odds',Frequency:'Historical rate',Logistic:'Logistic blend'
};
const methods={
 Zero:'Assumes no change from the last observed price.',
 Mean:'Scales the average daily log return over the expanding history by the forecast horizon.',
 AR1:'Fits a one-lag autoregression with an intercept over the expanding history.',
 Ridge:'Fits a regularized regression to seven features over the expanding history.',
 RollingMean:'Averages up to 756 completed returns of the selected length.',
 RollingAR:'Fits a one-lag autoregression to the latest 756 daily returns at most.',
 AdvancedRidge:'Uses ten price and risk features with a ridge penalty of 10 and up to 756 labels.',
 OLS:'Fits the same ten features without regularization. Near-singular fits can produce extreme errors.',
 KNN50:'Averages the outcomes of the 50 closest historical states in standardized feature space.',
 Boosting:'Fits up to 80 shallow trees sequentially to residuals on ten price and risk features.',
 DampedAR:'Shrinks the lag coefficient toward zero and caps its magnitude at 0.25.',
 Adaptive:'Weights five forecasts using their past volatility-scaled errors.',
 Shrinkage:'Pulls average drift toward a volatility-based estimate, adds Damped AR and caps the combined forecast at half the estimated volatility.',
 Even:'Assigns a 50% chance of a rise to every forecast.',
 Frequency:'Uses the share of rises across up to 120 completed training windows.',
 Logistic:'Blends ridge logistic regression with a smoothed historical rise rate.'
};
const isOdds=k=>k==='brier'||k==='loss';
const names=k=>isOdds(k)?data.probabilities:data.returns;
const reference=k=>isOdds(k)?'Even':'Zero';
const higher=k=>k==='direction';
const label=g=>g.replace('-',' · ')+' sessions';
const count=n=>n.toLocaleString('en-US');
const month=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});
const value=(row,k,name)=>row[k][names(k).indexOf(name)];
const factor=k=>isOdds(k)?1:100;
const unit=k=>higher(k)?'correct signs':isOdds(k)?(k==='loss'?'natural log':'squared probability error'):'log percentage points';
const decimals=k=>higher(k)?2:isOdds(k)?5:4;
function format(x,k,digits=decimals(k)){
 const v=x*factor(k);
 return (Math.abs(v)>=1000?v.toExponential(2):v.toFixed(digits))+(higher(k)?'%':'');
}
const signed=(x,places=2)=>x===0?'0':(x>0?'+':'−')+(Math.abs(x)<.5*10**(-places)?'<'+(10**(-places)).toFixed(places):Math.abs(x).toFixed(places));
const better=(a,b,k)=>higher(k)?a-b:b-a;
export function ranking(row,k){
 return names(k).map(name=>({name,score:value(row,k,name)}))
  .sort((a,b)=>better(b.score,a.score,k))
  .map((r,i,all)=>({...r,rank:all.findIndex(x=>x.score===r.score)+1}));
}
const cohort=(g,year)=>data.cohorts[g+'-'+year];
const leader=(g,year,k)=>ranking(cohort(g,year),k)[0].name;
function comparison(row,k,name,base){
 const a=value(row,k,name),b=value(row,k,base);
 if(name===base)return 'Reference model';
 if(a===b)return 'Tied with '+labels[base];
 if(higher(k))return signed((a-b)*100)+' pp vs '+labels[base];
 if(!b)return 'Reference score is zero';
 const diff=Math.abs(a/b-1)*100;
 return (diff<.005?'<0.005':diff>999?diff.toPrecision(3):diff.toFixed(2))+'% '+(a<b?'lower':'higher')+' than '+labels[base];
}

// Recombine monthly losses, preserving window weights. RMSE must first return to MSE.
export function stability(row,k,name,base){
 const loss=x=>k==='rmse'?x*x:x;
 const months=row.monthly;
 const gains=months.map(m=>better(loss(value(m,k,name)),loss(value(m,k,base)),k)*m.n);
 const total=gains.reduce((a,b)=>a+b,0);
 return {months:months.length,wins:gains.filter(x=>x>0).length,omitted:gains.filter(x=>total-x>0).length};
}

export function comparisonCSV(){
 const rows=[['period','market','sessions','metric','unit','model','rank','score','stocks','windows','target_dates','first_target','last_target','snapshot_utc']];
 for(const [id,block] of Object.entries(data.cohorts)){
  const [market,h,year]=id.split('-');
  for(const r of [block,...block.monthly])for(const k of Object.keys(metrics)){
   for(const {name,rank,score} of ranking(r,k)){
    rows.push([r===block?year:r.end.slice(0,7),market,h,k,higher(k)?'fraction':isOdds(k)?unit(k):'log return',
     labels[name],rank,score,r.stocks,r.n,r.dates,r.start,r.end,data.publishedAt]);
   }
  }
 }
 return rows.map(row=>row.join(',')).join('\r\n')+'\r\n';
}
function download(){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([comparisonCSV()],{type:'text/csv;charset=utf-8'}));
 a.download='Longhand-equities-2025-2026.csv';
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}

const options=(items,current,key,aria)=>`<div class="mc-options" role="group" aria-label="${aria}">${Object.entries(items).map(([id,title])=>
 `<button type="button" data-${key}="${id}" aria-pressed="${current===id}">${title}</button>`).join('')}</div>`;
function matrix(state){
 const {k,g,year,name}=state;
 const all=groups.map(group=>ranking(cohort(group,year),k));
 const rows=all[groups.indexOf(g)];
 return `<section class="mc-board" aria-label="Equity forecast rankings">
  <div class="mc-hint"><span>${higher(k)?'Higher':'Lower'} is better · ${unit(k)}</span><span class="mc-key">Best in column</span></div>
  <div class="mc-mob">
   ${options(Object.fromEntries(groups.map(id=>[id,id.replace('-',' · ')])),g,'mc-group','Market and sessions')}
  </div>
  <div class="mc-grid" role="table" aria-label="${year} ${metrics[k]} scores">
   <div role="row" class="mc-row mc-labels">
    <span role="columnheader">Model</span>
    ${groups.map(group=>`<div role="columnheader" data-active="${g===group}" aria-sort="${g===group?higher(k)?'descending':'ascending':'none'}"><button type="button" data-mc-sort="${group}" aria-label="Rank by ${label(group)}">${group.replace('-',' · ')}<span> sessions</span>${group===g?higher(k)?' ↑':' ↓':''}</button></div>`).join('')}
   </div>
   ${rows.map(r=>`<div role="row" class="mc-row" data-chosen="${r.name===name}">
    <div role="rowheader"><button type="button" data-mc-model="${r.name}" aria-pressed="${r.name===name}"><small>${r.rank}</small>${labels[r.name]}</button></div>
    ${groups.map((group,index)=>{
     const cell=all[index].find(x=>x.name===r.name);
     const heat=cell.rank===1?'best':Math.ceil(4*(cell.rank-1)/(rows.length-1));
     return `<div role="cell" data-active="${group===g}" data-heat="${heat}">
      <button type="button" tabindex="-1" data-mc-cell="${r.name}" data-column="${group}"
       aria-label="${labels[r.name]}, ${label(group)}, rank ${cell.rank}, ${format(cell.score,k)}"
       title="${labels[r.name]} · ${label(group)} · #${cell.rank} · ${format(cell.score,k,7)}">${format(cell.score,k)}</button></div>`;
    }).join('')}
   </div>`).join('')}
  </div>
  <p class="mc-note">Select a column to rank models. Select a score to inspect its monthly results.</p>
 </section>`;
}

// A score line and a second, independently scaled track for small paired differences.
function chart(row,k,name,base){
 const months=row.monthly,selected=months.map(m=>value(m,k,name)),control=months.map(m=>value(m,k,base));
 const delta=selected.map((v,i)=>better(v,control[i],k));
 const peak=Math.max(...delta.map(Math.abs))||1;
 const hi=Math.max(...selected,...control),lo=Math.min(...selected,...control);
 const pad=(hi-lo)*.12||.01,max=hi+pad,min=Math.max(0,lo-pad);
 const x=i=>100*(i+.5)/months.length;
 const y=v=>7+102*(max-v)/(max-min);
 const line=series=>series.map((p,i)=>(i?'L':'M')+x(i)+','+y(p)).join(' ');
 const ticks=[max,(max+min)/2,min];
 return `<div class="mc-legend"><b>${labels[name]}</b><label>
   <select data-mc-reference aria-label="Comparison model">
    ${names(k).filter(n=>n!==name).map(n=>`<option value="${n}" ${n===base?'selected':''}>${labels[n]}</option>`).join('')}
   </select>
  </label></div>
  <div class="mc-plot">
   <div class="mc-axis">${ticks.map(v=>`<span>${format(v,k,isOdds(k)?3:1)}</span>`).join('')}<span>Gain</span></div>
   <div class="mc-track" tabindex="0" role="slider" aria-label="Monthly scores" aria-valuemin="1" aria-valuemax="${months.length}" aria-valuenow="${months.length}">
    <svg viewBox="0 0 100 178" preserveAspectRatio="none" aria-hidden="true">
     ${ticks.map(t=>`<path class="mc-rule" d="M0 ${y(t)}H100"/>`).join('')}
     <path class="mc-rule" d="M0 147H100"/>
     <path class="mc-control" d="${line(control)}"/>
     <path class="mc-line" d="${line(selected)}"/>
     ${months.map((m,i)=>`<rect class="${delta[i]>=0?'mc-win':'mc-miss'}" x="${x(i)-30/months.length}" width="${60/months.length}" y="${147-Math.max(0,delta[i])*25/peak}" height="${Math.abs(delta[i])*25/peak}"/>`).join('')}
     <path class="mc-cross" d="M0 0V177"/>
     ${selected.map((v,i)=>`<ellipse class="mc-point" cx="${x(i)}" cy="${y(v)}" rx="0.8" ry="2.7"/>`).join('')}
    </svg>
    <div class="mc-months">${months.map(m=>`<span title="${month(m.end)}">${month(m.end)}</span>`).join('')}</div>
   </div>
  </div>
  <output class="mc-readout"></output>`;
}

function detail(state){
 const {g,year,k,name}=state,row=cohort(g,year),base=state.base;
 const rank=ranking(row,k).find(x=>x.name===name).rank;
 const {months,wins,omitted}=stability(row,k,name,base);
 const pick=leader(g,2025,k),next=ranking(cohort(g,2026),k).find(r=>r.name===pick);
 return `<section class="mc-detail" aria-label="Selected model">
  <div class="mc-split"><h3>${labels[name]}</h3><span>${label(g)} · #${rank}</span></div>
  <div class="mc-score"><strong>${format(value(row,k,name),k)}</strong>
   <span class="${better(value(row,k,name),value(row,k,base),k)>=0?'mc-positive':'mc-negative'}">${comparison(row,k,name,base)}</span>
  </div>
  <div class="mc-sample">${count(row.stocks)} stocks · ${count(row.n)} windows · ${row.dates} target dates</div>
  ${chart(row,k,name,base)}
  <p class="mc-stability">Beat ${labels[base]} in <b>${wins} of ${months}</b> months and <b>${omitted} of ${months}</b> tests omitting one month.</p>
  <button type="button" data-mc-pick="${pick}" class="mc-transfer">
   <span>2025 leader · ${labels[pick]}</span><b>#${next.rank} in 2026</b>
  </button>
  ${g.startsWith('US')&&year==='2025'&&[name,base].some(n=>['AR1','RollingAR'].includes(n))?
   '<p class="mc-warning">Unstable AR(1) fit on BULL, 14 Apr 2025. A lag coefficient of 5.20 produced an extreme projection. The reported scores keep this observation.</p>':''}
  <p class="mc-description">${methods[name]}</p>
  <button type="button" class="mc-back">Back to rankings</button>
 </section>`;
}

function inspect(host,state,index){
 const {g,year,k,name,base}=state,months=cohort(g,year).monthly;
 const i=Math.min(Math.max(index,0),months.length-1),m=months[i];
 const track=host.querySelector('.mc-track');
 const point=value(m,k,name),ref=value(m,k,base),gain=better(point,ref,k)*factor(k);
 const diff=signed(gain,isOdds(k)?5:3);
 const unitText=higher(k)?' pp':'';
 track.setAttribute('aria-valuenow',i+1);
 track.setAttribute('aria-valuetext',`${month(m.end)} ${year}. ${labels[name]} ${format(point,k)}, ${labels[base]} ${format(ref,k)}, gain ${diff}${unitText}.`);
 track.querySelector('.mc-cross').setAttribute('transform','translate('+(i+.5)*100/months.length+' 0)');
 track.querySelectorAll('ellipse').forEach((el,j)=>el.classList.toggle('mc-on',i===j));
 track.querySelectorAll('.mc-months span').forEach((el,j)=>el.classList.toggle('mc-on',i===j));
 host.querySelector('.mc-readout').innerHTML=`<b>${month(m.end)} ${year}</b>
  <span>${format(point,k)} vs ${format(ref,k)}</span><b class="${gain>=0?'mc-positive':'mc-negative'}">${diff}${unitText}</b>`;
}
function methodology(){
 const c=data.coverage;
 return `<details class="mc-method"><summary>Method, sample and limits</summary>
  <div>
   <p><b>Matched dates.</b> Yahoo adjusted closes from the 31 Dec 2026 snapshot. Each year, count back in 20-session blocks from the last available close. At each start predict both 5 and 20 sessions. This samples one in four 5-session blocks. Only completed outcomes enter training. Every scored stock window has equal weight.</p>
   <p><b>Coverage.</b> ${count(data.histories)} histories screened, ${count(c.scored)} equities scored. No model cutoff for ${count(c.noCutoff)}. Excluded ${count(c.ETF)} ETFs, ${count(c.short)} short series and ${count(c.rank||0)} series without a full-rank window. OLS rank failures removed ${count(data.unranked[5])} five-session and ${count(data.unranked[20])} twenty-session windows for all models.</p>
   <p><b>Return forecasts.</b> RMSE gives more weight to large misses than MAE. Both measure errors in log percentage points. Direction counts negative, flat and positive separately. A zero forecast only matches a flat return within 10⁻¹². A flat outcome counts as no rise for Brier and log loss. Probability clipping at 10⁻¹² applies to log loss only.</p>
   <p><b>Reading the chart.</b> The line shows each observed target month. Bars show improvement over the dashed reference in the same units on a separate scale. Positive bars mean better. Change the reference in the legend. The robustness check removes each target month in turn and recomputes the pooled score.</p>
   <p><b>Selection risk.</b> The 2025 leader is chosen without the 2026 score. Both years have been studied before. Shared shocks, current listings and retrospective price adjustments can bias the ranking. Historical errors do not establish future accuracy or portfolio returns.</p>
   <p><b>Scope.</b> ${count(data.observations)} matched outcomes across both years. Simulations, risk models, intervals and valuations have different targets. CSV scores use decimal log returns and direction fractions. No saved ticker results or registrations change here.</p>
  </div>
 </details>`;
}

export function mountComparison(host){
 const state={g:'IDX-20',year:'2026',k:'rmse',name:null};
 host.innerHTML=`<div class="mc-header">
  <div><h2>Model comparison</h2><p>Equity backtests · 5 and 20 sessions · Adjusted closes through 30 Dec 2026</p></div>
  <div class="mc-tools">
   ${options({2025:'2025',2026:'2026'},state.year,'mc-year','Evaluation year')}
   <button type="button" data-mc-download aria-label="Export all scores as CSV">Export CSV ↓</button>
  </div>
 </div>
 <div class="mc-panel">
  <div class="mc-toolbar">
   ${options(metrics,state.k,'mc-metric','Scoring metric')}
   <span class="mc-total"></span>
  </div>
  <div class="mc-columns"></div>
 </div>
 <div class="mc-foot">Historical comparison · Selection and survivorship bias can affect rankings.</div>
 ${methodology()}`;
 function render(focus){
  const {g,k,year}=state;
  state.name=state.name||leader(g,year,k);
  const ref=state.preferred||reference(k);
  state.base=state.name!==ref?ref:ref!==reference(k)?reference(k):isOdds(k)?'Frequency':'Mean';
  const n=groups.reduce((sum,key)=>sum+cohort(key,year).n,0);
  host.querySelector('.mc-total').textContent=count(n)+' matched forecasts · '+(isOdds(k)?'Rise probability':'Log return');
  for(const btn of host.querySelectorAll('[data-mc-metric],[data-mc-year]')){
   btn.setAttribute('aria-pressed',btn.dataset.mcMetric===k||btn.dataset.mcYear===year);
  }
  host.querySelector('.mc-columns').innerHTML=matrix(state)+detail(state);
  inspect(host,state,Infinity);
  if(focus)host.querySelector(focus)?.focus({preventScroll:true});
 }
 host.addEventListener('change',e=>{
  if(!e.target.matches('[data-mc-reference]'))return;
  state.preferred=e.target.value;
  render('[data-mc-reference]');
 });
 host.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const {mcDownload,mcYear,mcMetric,mcSort,mcGroup,mcModel,mcCell,column,mcPick}=button.dataset;
  let focus;
  if(mcDownload!==undefined)return download();
  if(button.classList.contains('mc-back')){
   host.querySelector('.mc-board').scrollIntoView({block:'start'});
   host.querySelector('[data-chosen=true] [data-mc-model]').focus({preventScroll:true});
   return;
  }
  if(mcYear)state.year=mcYear;
  else if(mcMetric){
   if(isOdds(mcMetric)!==isOdds(state.k))state.preferred=null;
   state.k=mcMetric;state.name=null;
  }
  else if(mcSort||mcGroup){
   state.g=mcSort||mcGroup;
   state.name=null;
   focus=mcSort?'[data-mc-sort="'+mcSort+'"]':'[data-mc-group="'+mcGroup+'"]';
  }else if(mcPick){
   state.name=mcPick;
   state.year='2026';
   focus='[data-mc-pick]';
  }else if(mcModel||mcCell){
   state.name=mcModel||mcCell;
   if(column)state.g=column;
   focus='[data-mc-model="'+state.name+'"]';
  }else return;
  render(focus);
  if((mcCell||mcModel)&&matchMedia('(max-width:974px)').matches){
   host.querySelector('.mc-detail').scrollIntoView({block:'start'});
   host.querySelector('[data-mc-reference]').focus({preventScroll:true});
  }
 });
 const point=e=>{
  const track=e.target.closest('.mc-track');
  if(!track)return;
  const {left,width}=track.getBoundingClientRect();
  const n=Number(track.getAttribute('aria-valuemax'));
  const i=Math.floor((e.clientX-left)/width*n);
  if(i!==Number(track.getAttribute('aria-valuenow'))-1)inspect(host,state,i);
 };
 host.addEventListener('pointermove',point);
 host.addEventListener('pointerdown',point);
 host.addEventListener('keydown',e=>{
  if(!e.target.matches('.mc-track'))return;
  const i=Number(e.target.getAttribute('aria-valuenow'))-1;
  const to={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i+1,ArrowDown:i-1,Home:0,End:Infinity}[e.key];
  if(to===undefined)return;
  e.preventDefault();
  inspect(host,state,to);
 });
 render();
}
