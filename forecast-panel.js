import {adaptiveForDisplay} from './adaptive-forecast.js';

const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const percent=new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:1,minimumFractionDigits:1});
const signed=new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:2,minimumFractionDigits:2,signDisplay:'exceptZero'});
const pct=v=>Number.isFinite(v)?percent.format(v):'—';
const ret=x=>Number.isFinite(x)&&Number.isFinite(Math.expm1(x))?signed.format(Math.expm1(x)):'—';
const dates=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const date=s=>dates.format(new Date(s));
const range=i=>i?ret(i.lower)+' to '+ret(i.upper):'Unavailable';
const number=v=>Number.isFinite(v)?v.toFixed(4):'—';
const path=(points,css)=>`<path class="${css}" d="M${points.join(' L')}" vector-effect="non-scaling-stroke"/>`;
const breached=r=>r.interval&&r.actual!=null&&(r.actual>r.interval.upper||r.actual<r.interval.lower);

// Display one quantity at a time. Omit the interval from the return domain when hidden.
function geometry(rows,probability,band){
 const step=1000/rows.length,x=i=>(i+.5)*step;
 const values=rows.flatMap(r=>probability?[r.odds?.up,r.odds?.frequency]:
  [r.actual,r.prediction,...(band&&r.interval?[r.interval.lower,r.interval.upper]:[])]).filter(Number.isFinite);
 const center=probability ? .5 : 0;
 const deviations=values.map(v=>probability?v-center:Math.expm1(v)).filter(Number.isFinite);
 const largest=Math.max(probability ? .05 : .001,...deviations.map(Math.abs));
 const unit=10**Math.floor(Math.log10(largest));
 const extent=Math.min(probability ? .5 : Infinity,Math.ceil(largest/unit*2)*unit/2);
 const y=v=>110-98*(probability?v-center:Math.expm1(v))/extent;
 const lines=[12,61,110,159,208].map(v=>path(['0 '+v,'1000 '+v],v===110?'fp-zero':'fp-rule')).join('');
 const bands=[],bars=[],traces=[],dots=[];
 const curves=probability?[['fp-reference',r=>r.odds?.frequency],['fp-odds',r=>r.odds?.up]]:[['fp-estimate',r=>r.prediction]];
 for(const [css,read] of curves){
  let run=[];
  function flush(){
   if(run.length>1)traces.push(path(run,css));
   run=[];
  }
  rows.forEach((row,i)=>{
   const v=read(row);
   if(!Number.isFinite(v)){flush();return;}
   run.push(x(i)+' '+y(v));
   if(css!=='fp-reference'&&(i===rows.length-1||rows.length<=30))
    dots.push(`<path d="M${x(i)} ${y(v)}h.01" vector-effect="non-scaling-stroke" class="${css} fp-dot"/>`);
  });
  flush();
 }
 if(!probability)for(const [i,r] of rows.entries()){
  const cx=x(i),w=step*.5;
  if(band&&r.interval){
   const high=y(r.interval.upper),low=y(r.interval.lower);
   bands.push(`<rect x="${i*step}" y="${high}" width="${step+.05}" height="${low-high}" class="fp-band"/>`);
   for(const key of ['upper','lower']){
    const prev=rows[i-1]?.interval||r.interval,v=y(r.interval[key]);
    bands.push(path([i*step+' '+y(prev[key]),i*step+' '+v,(i+1)*step+' '+v],'fp-bound'));
   }
  }
  if(r.actual==null)continue;
  const end=y(r.actual);
  bars.push(`<rect class="${r.actual>0?'fp-rise':r.actual<0?'fp-fall':'fp-flat'}" x="${cx-w/2}" width="${w}" y="${Math.min(110,end)}" height="${Math.max(.8,Math.abs(110-end))}"/>`);
  if(band&&breached(r))bars.push(path([(cx-w/2)+' '+end,(cx+w/2)+' '+end],'fp-miss'));
 }
 const axis=[center+extent,center,center-extent].map(v=>v===0?'0%':pct(v));
 const middle=rows.length>3?date(rows[Math.floor((rows.length-1)/2)].end):'';
 return `<div class="fp-axis" aria-hidden="true">${axis.map(s=>'<span>'+s+'</span>').join('')}</div>
 <div class="fp-surface" tabindex="0" role="slider" aria-label="Inspect ${probability?'rise probability':'return'} windows" aria-valuemin="1" aria-valuemax="${rows.length}">
  <svg viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
   <rect x="${1000-step}" width="${step}" height="220" class="fp-open"/>
   ${lines}${bands.join('')}${bars.join('')}${traces.join('')}${dots.join('')}
   <line data-fp-cursor y1="0" y2="220" vector-effect="non-scaling-stroke"/>
  </svg>
  <div class="fp-dates"><span>${date(rows[0].end)}</span><span>${middle}</span><span>Next</span></div>
 </div>`;
}

// Both modes, pointer and keyboard use the same selected window. Never mix
// the open forecast with an observed return from a different target date.
function inspect(el,rows,state){
 const surface=el.querySelector('.fp-surface'),cursor=surface.querySelector('[data-fp-cursor]');
 const output=el.querySelector('.fp-readout');
 let index=-1;
 function select(value){
  const i=Math.min(rows.length-1,Math.max(0,value));
  if(index===i)return;
  index=i;
  state.offset=rows.length-1-i;
  const r=rows[i],future=r.actual==null;
  const values=[[future?'From '+date(state.cutoff):'Window ending',future?'Next '+r.horizon+' sessions':date(r.end)],
   ['Estimate',ret(r.prediction)],['Actual',future?'Pending':ret(r.actual)],['P(rise)',pct(r.odds?.up)],
   ['Base rate',pct(r.odds?.frequency)],['90% range',range(r.interval)]];
  output.innerHTML=values.map(([key,v])=>`<div><dt>${key}</dt><dd>${v}</dd></div>`).join('');
  surface.setAttribute('aria-valuenow',String(i+1));
  surface.setAttribute('aria-valuetext',values.map(pair=>pair.join(' ')).join(', '));
  cursor.setAttribute('transform','translate('+((i+.5)*1000/rows.length)+' 0)');
  el.querySelector('[data-fp-latest]').hidden=future;
 }
 const point=e=>{
  const box=surface.getBoundingClientRect();
  select(Math.floor((e.clientX-box.left)/box.width*rows.length));
 };
 surface.onpointerdown=point;
 surface.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)point(e);};
 surface.onkeydown=e=>{
  const keys={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:rows.length-1};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();select(keys[e.key]);}
 };
 el.querySelector('[data-fp-latest]').onclick=()=>{select(rows.length-1);surface.focus({preventScroll:true});};
 select(rows.length-1-state.offset);
}

function evidence(m){
 const s=m.probabilityScores;
 if(!s)return '<p>At least 12 completed training windows are needed to score probabilities.</p>';
 const scores=[['Logistic blend',s.brier],['Historical frequency',s.frequencyBrier],['Even odds',.25]];
 return `<div class="fp-evidence">
  <div><b>Brier score</b><span>Lower is better</span></div>
  ${scores.map(([name,v])=>`<div class="fp-score"><span>${name}</span><b>${number(v)}</b></div>`).join('')}
  <p>${s.count} scored windows${s.count<30?' · Limited sample':''}</p></div>`;
}

// Numeric decimals and validated ISO source dates. Never infer the next exchange date.
export function forecastCSV(model,cutoff){
 const header='kind,origin,target,horizon,forecast_log_return,actual_log_return,lower_log_return,upper_log_return,probability_up,training_frequency,training_windows,rose,brier,frequency_brier';
 const rows=[...model.trail,model].map(r=>{
  const pending=r.actual==null,p=r.odds,score=p&&!pending;
  return [pending?'open':'historical',pending?cutoff:r.date,r.end,model.horizon,r.prediction,r.actual,
   r.interval?.lower,r.interval?.upper,p?.up,p?.frequency,p?.count,p?.rose,
   score?(p.up-p.rose)**2:null,score?(p.frequency-p.rose)**2:null].join(',');
 });
 return [header,...rows].join('\r\n')+'\r\n';
}

export function mountForecastPanel(el,run){
 const cutoff=run.dataset.observations.at(-1).date;
 const state={cutoff,offset:0,probability:false,band:false,all:false};
 let horizon=run.config.horizon===20?20:5;
 el.innerHTML=`<div class="fp-head"><h3>Forecast history <span>${esc(run.config.market)} · ${esc(run.config.ticker)}</span></h3>
  <div role="group" aria-label="Forecast horizon">${[5,20].map(h=>`<button type="button" data-fp-h="${h}">${h} sessions</button>`).join('')}</div></div>
  <div class="fp-body"></div>`;
 function draw(focus){
  for(const button of el.querySelectorAll('[data-fp-h]'))button.setAttribute('aria-pressed',String(Number(button.dataset.fpH)===horizon));
  const f=run.results.forecasts.find(item=>item.horizon===horizon);
  const m=f&&adaptiveForDisplay(run,f),body=el.querySelector('.fp-body');
  if(!m?.trail.length){body.textContent='No matched forecast windows in this history.';return;}
  const {probability,band,all}=state;
  const rows=[...(all?m.trail:m.trail.slice(-48)),m],s=m.probabilityScores;
  const n=rows.length-1,intervals=m.trail.filter(r=>r.interval).length;
  const open=body.querySelector('details')?.open;
  body.innerHTML=`<dl class="fp-readout"></dl>
   <div class="fp-controls">
    <div role="group" aria-label="Chart measure">
     <button type="button" data-fp-view="return" aria-pressed="${!probability}">Returns</button>
     <button type="button" data-fp-view="probability" aria-pressed="${probability}">Rise probability</button>
    </div>
    <div class="fp-legend">${probability?'<span>Forecast</span><span>Base rate</span>':'<span>Actual</span><span>Adaptive</span>'}</div>
    ${probability?'':`<label><input type="checkbox" data-fp-range ${band?'checked':''} ${intervals||m.interval?'':'disabled'}>90% range</label>`}
   </div>
   <div class="fp-plot" data-measure="${probability?'probability':'return'}">${geometry(rows,probability,band)}</div>
   <div class="fp-caption"><span>${n===m.count?n:n+' of '+m.count} completed windows · Experimental</span>
    <button type="button" data-fp-latest>Back to next forecast</button>
    ${m.count>48?`<button type="button" data-fp-all>${all?'Latest 48':'Show all '+m.count}</button>`:''}
    <button type="button" data-fp-export>Export history ↓</button>
   </div>
   <details ${open?'open':''}><summary>Method and calibration</summary>
    <div class="fp-notes">${evidence(m)}
     <div><p>Adaptive estimates returns from ${esc(run.config.basis)} closes. Logistic blend estimates the chance of a strictly higher close. Flat closes count as no rise. The next forecast is unscored.</p>
     <p>${s?'Mean probability '+pct(s.meanUp)+' across '+s.count+' tests. Observed rise rate '+pct(s.observed)+'. ':''}${intervals?m.trail.filter(breached).length+' of '+intervals+' outcomes fell outside the empirical 90% range.':'At least 20 scaled errors are needed to estimate the range.'}</p>
     <p>Use the arrow keys to inspect windows. Gaps mean a forecast was unavailable. Historical accuracy can change.</p></div>
    </div>
   </details>`;
  inspect(el,rows,state);
  for(const b of body.querySelectorAll('[data-fp-view]'))b.onclick=()=>{state.probability=b.dataset.fpView==='probability';draw('[data-fp-view="'+b.dataset.fpView+'"]');};
  const toggle=body.querySelector('[data-fp-range]'),more=body.querySelector('[data-fp-all]');
  if(toggle)toggle.onchange=()=>{state.band=toggle.checked;draw('[data-fp-range]');};
  if(more)more.onclick=()=>{state.all=!state.all;draw('[data-fp-all]');};
  if(focus)body.querySelector(focus)?.focus({preventScroll:true});
  body.querySelector('[data-fp-export]').onclick=()=>{
   const blob=new Blob([forecastCSV(m,cutoff)],{type:'text/csv;charset=utf-8'});
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);
   a.download=['forecast',run.config.market,run.config.ticker,run.config.basis,horizon,cutoff].join('-')+'.csv';
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
 }
 for(const button of el.querySelectorAll('[data-fp-h]'))button.onclick=()=>{
  horizon=Number(button.dataset.fpH);state.offset=0;draw();
 };
 draw();
}
