import {adaptiveForDisplay} from './adaptive-forecast.js';

const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const percent=new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:1,minimumFractionDigits:1});
const signed=new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:2,minimumFractionDigits:2,signDisplay:'exceptZero'});
const pct=v=>Number.isFinite(v)?percent.format(v):'—';
const ret=x=>Number.isFinite(x)&&Number.isFinite(Math.expm1(x))?signed.format(Math.expm1(x)):'—';
const dates=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const date=s=>dates.format(new Date(s));
const range=i=>i?ret(i.lower)+' to '+ret(i.upper):'Unavailable';
const tick=v=>Math.round(v*100)+'%';
const number=v=>Number.isFinite(v)?v.toFixed(4):'—';
const path=(points,css)=>`<path class="${css}" d="M${points.join(' L')}" vector-effect="non-scaling-stroke"/>`;
const breached=r=>r.interval&&r.actual!=null&&(r.actual>r.interval.upper||r.actual<r.interval.lower);

// Each column represents a whole non-overlapping test window. The open column
// at the right represents the current forecast, with no fabricated observation.
function geometry(rows){
 const step=1000/rows.length,x=i=>(i+.5)*step;
 const largest=Math.max(.001,...rows.flatMap(r=>[r.actual,r.prediction,r.interval?.lower,r.interval?.upper])
  .filter(Number.isFinite).map(v=>Math.abs(Math.expm1(v))));
 const unit=10**Math.floor(Math.log10(largest));
 const extent=unit*Math.ceil(largest/unit*2)/2;
 const y=v=>107-98*Math.expm1(v)/extent;
 const spread=Math.min(.5,Math.ceil(10*Math.max(.1,...rows.flatMap(r=>r.odds?[Math.abs(r.odds.up-.5),Math.abs(r.odds.frequency-.5)]:[])))/10);
 const py=p=>260-35*(p-.5)/spread;
 const lines=[9,58,107,156,205,225,260,295].map(v=>path(['0 '+v,'1000 '+v],v===107||v===260?'fp-zero':'fp-rule')).join('');
 const bands=[],bars=[],odds=[],reference=[],misses=[];
 let previous=null;
 for(const [i,r] of rows.entries()){
  const cx=x(i),w=step*.56;
  if(r.interval){
   const high=y(r.interval.upper),low=y(r.interval.lower);
   bands.push(`<rect x="${cx-step/2}" y="${high}" width="${step+.1}" height="${low-high}" class="fp-band"/>`);
   for(const [v,key] of [[high,'upper'],[low,'lower']]){
    const start=previous?y(previous[key]):v;
    bands.push(path([(cx-step/2)+' '+start,(cx-step/2)+' '+v,(cx+step/2)+' '+v],'fp-bound'));
   }
  }
  previous=r.interval;
  if(r.actual!=null){
   const end=y(r.actual);
   bars.push(`<rect class="${r.actual>0?'fp-rise':r.actual<0?'fp-fall':'fp-flat'}" x="${cx-w/2}" width="${w}" y="${Math.min(107,end)}" height="${Math.max(1,Math.abs(107-end))}"/>`);
   if(breached(r))misses.push(path([(cx-w/2)+' '+end,(cx+w/2)+' '+end],'fp-miss'));
  }
  if(r.odds){
   odds.push(cx+' '+py(r.odds.up));
   reference.push(cx+' '+py(r.odds.frequency));
  }
 }
 const forecasts=rows.map((r,i)=>x(i)+' '+y(r.prediction));
 const last=rows.at(-1),lastX=x(rows.length-1);
 const axis=[pct(extent),'0%',pct(-extent),tick(.5+spread),'50%',tick(.5-spread)];
 return `<div class="fp-axis" aria-hidden="true">${axis.map(s=>'<span>'+s+'</span>').join('')}</div>
 <div class="fp-surface" data-spread="${spread}" data-extent="${extent}" tabindex="0" role="slider" aria-label="Inspect forecast windows" aria-valuemin="1" aria-valuemax="${rows.length}">
  <svg viewBox="0 0 1000 304" preserveAspectRatio="none" aria-hidden="true">
   <rect x="${1000-step}" width="${step}" height="304" class="fp-open"/>
   ${lines}${bands.join('')}${bars.join('')}${misses.join('')}
   ${path(forecasts,'fp-estimate')}${reference.length?path(reference,'fp-reference'):''}${odds.length?path(odds,'fp-odds'):''}
   <g data-fp-cursor><line y1="0" y2="304" vector-effect="non-scaling-stroke"/>
    <rect class="fp-cursor-point" x="-5" width="10" height="6"/>
    <rect class="fp-cursor-odds" x="-5" width="10" height="6"/>
   </g>
   <path d="M${lastX-6} ${y(last.prediction)}h12" class="fp-estimate" vector-effect="non-scaling-stroke"/>
  </svg>
  <div class="fp-dates"><span>${date(rows[0].end)}</span><span>${date(rows[Math.floor(rows.length/2)].end)}</span><span>Next</span></div>
 </div>`;
}

function inspect(el,rows){
 const surface=el.querySelector('.fp-surface'),cursor=surface.querySelector('[data-fp-cursor]');
 const output=el.querySelector('.fp-readout');
 const extent=Number(surface.dataset.extent),spread=Number(surface.dataset.spread);
 let index=-1;
 function select(value){
  const i=Math.min(rows.length-1,Math.max(0,value));
  if(index===i)return;
  index=i;
  const r=rows[i],future=r.actual==null;
  const label=future?'Next '+r.horizon+' sessions':date(r.end);
  const values=[[future?'Horizon':'Window ending',label],['Estimate',ret(r.prediction)],['Actual',future?'Pending':ret(r.actual)],
   ['90% range',range(r.interval)],['P(rise)',pct(r.odds?.up)],['Base rate',pct(r.odds?.frequency)]];
  output.innerHTML=values.map(([key,v])=>`<div><dt>${key}</dt><dd>${v}</dd></div>`).join('');
  surface.setAttribute('aria-valuenow',String(i+1));
  surface.setAttribute('aria-valuetext',values.map(pair=>pair.join(' ')).join(', '));
  cursor.setAttribute('transform','translate('+((i+.5)*1000/rows.length)+' 0)');
  cursor.querySelector('.fp-cursor-point').setAttribute('y',104-98*Math.expm1(r.prediction)/extent);
  const dot=cursor.querySelector('.fp-cursor-odds');
  dot.setAttribute('visibility',r.odds?'visible':'hidden');
  if(r.odds)dot.setAttribute('y',257-35*(r.odds.up-.5)/spread);
 }
 const point=e=>{
  const box=surface.getBoundingClientRect();
  select(Math.floor((e.clientX-box.left)/box.width*rows.length));
 };
 surface.onpointerdown=point;
 surface.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)point(e);};
 surface.onpointerleave=e=>{if(e.pointerType==='mouse'&&!surface.matches(':focus'))select(rows.length-1);};
 surface.onkeydown=e=>{
  const keys={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:rows.length-1};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();select(keys[e.key]);}
 };
 select(rows.length-1);
}

function evidence(m){
 const s=m.probabilityScores;
 if(!s)return '<p>Needs 12 completed training windows before probability scoring.</p>';
 const result=s.brier<Math.min(.25,s.frequencyBrier)?'Lower error than both references':s.brier>=Math.max(.25,s.frequencyBrier)?'No improvement over either reference':'Mixed results against references';
 const scores=[['Logistic blend',s.brier],['Historical frequency',s.frequencyBrier],['Even odds',.25]];
 const max=Math.max(...scores.map(([,v])=>v));
 return `<div class="fp-evidence"><div><b>Brier score</b><span>Lower is better</span></div>
 ${scores.map(([label,v])=>`<div class="fp-score"><span>${label}</span><svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="${v/max*100}" height="6"/></svg><b>${number(v)}</b></div>`).join('')}
 <p>${result} across ${s.count} test windows.${s.count<30?' Limited sample.':''}</p></div>`;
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
 const source=run.dataset.observations.at(-1);
 let horizon=run.config.horizon===20?20:5;
 el.innerHTML=`<div class="fp-head"><h3>Forecast history <span>${esc(run.config.market)} · ${esc(run.config.ticker)}</span></h3>
  <div role="group" aria-label="Forecast horizon">${[5,20].map(h=>`<button type="button" data-fp-h="${h}">${h} sessions</button>`).join('')}</div></div>
  <div class="fp-body"></div>`;
 function draw(){
  for(const button of el.querySelectorAll('[data-fp-h]'))button.setAttribute('aria-pressed',String(Number(button.dataset.fpH)===horizon));
  const f=run.results.forecasts.find(item=>item.horizon===horizon);
  const m=f&&adaptiveForDisplay(run,f),body=el.querySelector('.fp-body');
  if(!m?.trail.length){body.textContent='No matched forecast windows in this history.';return;}
  const rows=[...m.trail.slice(-48),m],scores=m.probabilityScores;
  const count=rows.length-1,missed=rows.filter(breached).length,intervals=rows.slice(0,-1).filter(r=>r.interval).length;
  const odds=m.odds?.up;
  body.innerHTML=`<div class="fp-main">
   <div class="fp-legend"><span>Actual return</span><span>Adaptive</span><span>90% range</span><span>Rise probability</span><span>Base rate</span></div>
   <div class="fp-plot">${geometry(rows)}</div>
   <dl class="fp-readout"></dl>
   <div class="fp-caption"><span>${count} completed windows · ${intervals?missed+' of '+intervals+' outcomes outside the range':'No ranges to score yet'}. Use arrow keys to inspect.</span><button type="button" data-fp-export>Export history ↓</button></div>
  </div>
  <div class="fp-side">
   <div class="fp-asof">Next ${horizon} sessions from ${date(source.date)} · Experimental</div>
   <div class="fp-pair"><div><span>Return estimate</span><strong>${ret(m.prediction)}</strong></div><div><span>Chance of rise</span><strong>${pct(odds)}</strong></div></div>
   <div class="fp-limits"><span>Empirical 90% range</span><b>${range(m.interval)}</b></div>
   ${evidence(m)}
   <details><summary>Method and calibration</summary>
    <p>Experimental estimates from ${esc(run.config.basis)} closes. Adaptive models the return size. A separate ridge logistic model estimates a strictly higher close. An unchanged close counts as no rise.</p>
    <p>${m.odds?'The current estimate uses '+m.odds.count+' completed windows. '+pct(m.odds.frequency)+' ended higher. ':''}${scores?'Across all '+scores.count+' tests the average estimate was '+pct(scores.meanUp)+'. The observed rise rate was '+pct(scores.observed)+'.':''}</p>
    <p>Bars show realized returns. Contrasting tips mark observations outside the forecast range. The dashed line shows the historical rise rate in each training sample. The last column has no realized return. Historical scores cannot establish future accuracy.</p>
   </details>
  </div>`;
  inspect(el,rows);
  body.querySelector('[data-fp-export]').onclick=()=>{
   const blob=new Blob([forecastCSV(m,source.date)],{type:'text/csv;charset=utf-8'});
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);
   a.download=['forecast',run.config.market,run.config.ticker,run.config.basis,horizon,source.date].join('-')+'.csv';
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
 }
 for(const button of el.querySelectorAll('[data-fp-h]'))button.onclick=()=>{
  horizon=Number(button.dataset.fpH);
  draw();
 };
 draw();
}
