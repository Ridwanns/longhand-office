import {setReading} from './office-trace.js';
import {buildMacroOutlook,quarterLabel,projectedQuad} from './macro-forecast.js';
import {macroScale} from './macro-chart.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=v=>Number.isFinite(v)?new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v):'Unavailable';
const signed=v=>{
 if(!Number.isFinite(v))return 'Unavailable';
 const precise=v!==0&&Math.abs(v)<.005;
 return (v>0?'+':'')+(precise?v.toLocaleString('en-GB',{maximumSignificantDigits:2}):number(v));
};
const names={gdp:'Real GDP growth',inflation:'Quarter-end consumer inflation'};
function projectionGeometry(metric){
 const history=metric.history.slice(-12),points=metric.points,first=history[0].quarter,last=points.at(-1).quarter,all=[...history.map(o=>o.value),...points.flatMap(o=>[o.value,o.lower,o.upper].filter(Number.isFinite))],scale=macroScale(all),x=q=>56+(q-first)/(last-first)*628,y=v=>200-(v-scale.lo)/(scale.hi-scale.lo)*170;
 return {history,points,first,last,scale,x,y};
}
function projectionChart(metric,key){
 if(!metric.available)return `<section class="outlook-chart evidence-empty"><h3>${names[key]}</h3><p>${esc(metric.reason)}</p></section>`;
 const {history,points,first,last,scale,x,y}=projectionGeometry(metric);
 const line=rows=>rows.map((o,i)=>(i?'L':'M')+x(o.quarter).toFixed(2)+' '+y(o.value).toFixed(2)).join(' '),band=points.every(p=>p.lower!==null)?'<path class="outlook-band" d="'+points.map((o,i)=>(i?'L':'M')+x(o.quarter)+' '+y(o.upper)).join(' ')+' '+points.slice().reverse().map(o=>'L'+x(o.quarter)+' '+y(o.lower)).join(' ')+' Z"/>':'';
 return `<section class="outlook-chart" data-outlook-metric="${key}"><h3>${names[key]}</h3><p>History through ${esc(quarterLabel(metric.anchor.quarter))} · ${key==='inflation'?'CPI YoY in each quarter’s final month':'GDP YoY'} · %</p><div class="outlook-reading"><strong></strong><span></span></div><svg viewBox="0 0 720 242" role="img" aria-label="${names[key]}: reported history in solid line; AR1 model path dashed, with empirical 80 percent error bands where sufficient errors exist. Exact projections follow in the table.">${scale.ticks.map(v=>`<path class="context-chart-grid" d="M56 ${y(v)}H684"/><text x="46" y="${y(v)+4}" text-anchor="end">${number(v)}%</text>`).join('')}<rect class="outlook-future" x="${x(metric.anchor.quarter)}" y="26" width="${684-x(metric.anchor.quarter)}" height="178"/>${band}<path class="outlook-observed" d="${line(history)}"/><path class="outlook-projected" d="${line([metric.anchor,...points])}"/>${points.map(o=>`<circle cx="${x(o.quarter)}" cy="${y(o.value)}" r="3"><title>${quarterLabel(o.quarter)} model projection: ${number(o.value)}%${o.lower===null?' · error band unavailable':' · empirical band '+number(o.lower)+' to '+number(o.upper)+'%'}</title></circle>`).join('')}${[history[0].quarter,metric.anchor.quarter,points.at(-1).quarter].map(q=>`<text x="${x(q)}" y="231" text-anchor="middle">${esc(quarterLabel(q))}</text>`).join('')}<g class="outlook-marker" aria-hidden="true" visibility="hidden"><path d="M0 26V204"/><circle r="4.5"/></g></svg>${metric.modelBasisBehindLatest?'<p class="macro-warning">A newer national reading exists in Monitor. It is not spliced into this model’s single-source history.</p>':''}${metric.olderAcquisition?'<p class="macro-warning">Older source acquisition; inspect its date below.</p>':''}<p class="outlook-source">${esc(metric.source.name)} · <a href="${esc(metric.source.url)}" target="_blank" rel="noopener noreferrer">Model source</a></p></section>`;
}
function metricCell(outlook,key,q){const m=outlook.metrics[key],point=m.available?m.points.find(p=>p.quarter===q):null;return point?`<strong>${number(point.value)}%</strong><small>${point.lower===null?'Band unavailable: fewer than 12 resolved errors':number(point.lower)+' to '+number(point.upper)+'% · empirical 80% band'}</small><small>${point.horizon}-quarter horizon from source anchor</small>`:'Unavailable';}
export function renderMacroOutlook(readings,{country,name,asOf=Date.now()}={}){
 const outlook=buildMacroOutlook(readings,{country,asOf}),first=outlook.quarters[0],complete=first.gdp!==null&&first.inflation!==null;
 const score=(m,key)=>!m.available?'':m.points.filter(p=>outlook.quarters.some(q=>q.quarter===p.quarter)).map(p=>{const e=p.evaluation;return `<tr><th>${names[key]}<small>${quarterLabel(p.quarter)} · h=${p.horizon}</small></th><td>${e.count}</td><td>${number(e.rmse)}</td><td>${number(e.mae)}</td><td>${number(e.naiveRMSE)}</td><td>${number(e.seasonalRMSE)}</td><td>${e.empiricalCoverage===null?'Not enough resolved checks':number(e.empiricalCoverage*100)+'% · n='+e.coverageCount}</td></tr>`;}).join('');
 const deltas=[-.5,-.25,0,.25,.5],sensitivity=complete?`<details class="outlook-sensitivity"><summary>How sensitive is the first projected quad?</summary><p>Illustrative shocks to ${esc(first.period)} YoY rates, in percentage points. The previous quarter’s point projections are held fixed. This is not a joint probability or a causal policy simulation.</p><div class="table-wrap" role="region" tabindex="0" aria-label="Projected quad sensitivity"><table><caption>${esc(first.period)} · rows: CPI shock · columns: GDP shock · pp</caption><thead><tr><th>CPI / GDP</th>${deltas.map(d=>'<th>'+signed(d)+'<span> pp</span></th>').join('')}</tr></thead><tbody>${deltas.map(c=>'<tr><th>'+signed(c)+'<span> pp</span></th>'+deltas.map(g=>{const quad=projectedQuad(first.growthChange+g,first.inflationChange+c);return `<td ${g===0&&c===0?'class="outlook-base-cell"':''} data-quad="${quad||0}"><button type="button" aria-label="GDP ${signed(g)} pp, CPI ${signed(c)} pp, ${quad?'Quad '+quad:'On an axis'}">${quad?'Quad '+quad:'On an axis'}</button></td>`;}).join('')+'</tr>').join('')}</tbody></table></div><output class="shock-reading"></output><p>A GDP change of ${signed(-first.growthChange)} pp or CPI change of ${signed(-first.inflationChange)} pp would put the point on an axis. Displayed rounding can hide very small differences.</p></details>`:'';
 return `<section class="macro-outlook" data-macro-outlook="${esc(JSON.stringify(outlook))}" aria-label="Four-quarter macro outlook"><header class="outlook-heading"><div><p class="eyebrow">MODEL OUTLOOK · ${esc(name||country)}</p><h2>Looking four quarters ahead</h2><p>Current quarter and next three quarters. These are model estimates, separate from actual releases.</p></div><button type="button" class="secondary" data-outlook-download>Download forecast evidence</button></header><p class="outlook-cutoff">Calculated ${esc(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'}).format(new Date(asOf)))} WIB · ${esc(outlook.modelVersion)} · fixed AR(1), no consensus input</p><div class="outlook-charts">${Object.entries(outlook.metrics).map(([key,m])=>projectionChart(m,key)).join('')}</div><p class="outlook-legend"><span>— Reported</span><span>┄ Model projection</span><span>Shaded: empirical 80% error band</span></p><div class="table-wrap outlook-table" tabindex="0" role="region" aria-label="Four-quarter GDP and inflation projections"><table><thead><tr><th>Target quarter</th><th>GDP YoY projection</th><th>Quarter-end CPI YoY projection</th><th>Change in rates</th><th>Point-path quad</th></tr></thead><tbody>${outlook.quarters.map((q,i)=>`<tr data-quad="${q.quad||0}"><th><button type="button" data-quarter="${q.quarter}">${esc(q.period)}</button><small>${i===0?'Current-quarter estimate':'Future projection'}</small></th><td>${metricCell(outlook,'gdp',q.quarter)}</td><td>${metricCell(outlook,'inflation',q.quarter)}</td><td><span>GDP ${q.growthChange===null?'Unavailable':signed(q.growthChange)+' pp'}</span><span>CPI ${q.inflationChange===null?'Unavailable':signed(q.inflationChange)+' pp'}</span></td><td>${q.quad?'<span class="evidence-label">Quad '+q.quad+'</span>':q.gdp===null||q.inflation===null?'Unavailable':'On an axis'}</td></tr>`).join('')}</tbody></table></div><p class="outlook-boundary">The current-quarter estimate is a univariate projection, not a high-frequency activity nowcast. Dashed history may include an elapsed quarter still unreported by the selected source. A point-path quad has no assigned probability; the error bands may span several regimes.</p>${sensitivity}<details class="outlook-validation"><summary>Model checks, benchmarks & uncertainty</summary><p>Walk-forward checks refit on earlier quarters only. Naive keeps the last reported rate; seasonal naive repeats the same quarter of the previous year. All methods use the same target quarters. Lower RMSE/MAE is better; values are percentage points.</p><div class="table-wrap" role="region" tabindex="0" aria-label="Macro forecast walk-forward validation"><table><thead><tr><th>Target</th><th>Checks</th><th>AR1 RMSE</th><th>AR1 MAE</th><th>Naive RMSE</th><th>Seasonal naive RMSE</th><th>Band coverage, earlier resolved errors only</th></tr></thead><tbody>${Object.entries(outlook.metrics).map(([key,m])=>score(m,key)).join('')||'<tr><td colspan="7">No eligible forecast history.</td></tr>'}</tbody></table></div>${Object.entries(outlook.metrics).filter(([,m])=>m.available).map(([key,m])=>{const e=m.points.find(p=>p.quarter===first.quarter)?.evaluation;return e&&e.rmse!==null&&e.rmse>=e.naiveRMSE?'<p class="macro-warning">'+names[key]+': AR1 did not beat the naive benchmark at the first target horizon in these current-vintage checks.</p>':'';}).join('')}<p>Historical values are the currently acquired vintage and can include later revisions. This is not a backtest of information actually available at each historical release date, and does not prove future accuracy. Overlapping target windows are dependent. Empirical 80% bands are based on absolute historical forecast errors, not a guaranteed 80% future probability; calibration is withheld below 12 resolved errors.</p></details><details class="outlook-method"><summary>Model method & exact source evidence</summary><p>${esc(outlook.method)}</p><p>Quarter-end CPI means the published YoY rate in March, June, September or December, not quarterly-average CPI. Missing observations break training history; annual observations never become quarterly estimates. Shock years remain in the history. No model is selected because it looked best on this displayed test.</p>${Object.entries(outlook.metrics).filter(([,m])=>m.available).map(([key,m])=>`<article><h3>${names[key]}</h3><p>${esc(m.source.id)} · ${esc(m.source.name)} · acquired ${esc(m.source.retrievedAt)}</p><p>${esc(m.source.method)}</p><p>Training: ${m.model.trainingCount} quarters · intercept ${esc(m.model.intercept)} · slope ${esc(m.model.phi)}${m.model.clipped?' · stability limit applied':''}</p><p class="context-hash">Source SHA-256 ${esc(m.source.hash)}</p></article>`).join('')}<p><a href="https://otexts.com/fpp3/toolbox.html" target="_blank" rel="noopener noreferrer">Forecasting methods, benchmarks and rolling-origin evaluation</a></p><p>Evidence download freezes the displayed inputs, parameters, projections and checks. It is a local file, not an independently certified timestamp or an automatic prospective result registry.</p></details></section>`;
}
// Compare calendar quarters even when the two releases have different cutoffs.
export function mountOutlookInspection(host){
 const root=host.querySelector('[data-macro-outlook]');
 if(!root)return;
 for(const table of root.querySelectorAll('.outlook-table table,.outlook-validation table')){
  const labels=[...table.tHead.rows[0].cells].map(el=>el.textContent);
  for(const row of table.tBodies[0].rows)for(const cell of row.cells){
   if(cell.tagName==='TD'&&cell.colSpan===1)cell.dataset.field=labels[cell.cellIndex];
  }
 }
 const {metrics,quarters}=JSON.parse(root.dataset.macroOutlook);
 const buttons=[...root.querySelectorAll('[data-quarter]')];
 const charts=[...root.querySelectorAll('[data-outlook-metric]')].map(panel=>{
  const key=panel.dataset.outlookMetric,metric=metrics[key],{first,last,history,points,x,y}=projectionGeometry(metric);
  const svg=panel.querySelector('svg'),marker=svg.querySelector('.outlook-marker');
  const value=panel.querySelector('.outlook-reading strong'),caption=panel.querySelector('.outlook-reading span');
  svg.setAttribute('role','slider');
  svg.setAttribute('tabindex','0');
  svg.setAttribute('aria-valuemin',first);svg.setAttribute('aria-valuemax',last);
  svg.setAttribute('aria-label',names[key]+' by quarter, reported and projected');
  return {first,last,x,y,svg,marker,dot:marker.querySelector('circle'),value,caption,anchor:metric.anchor.quarter,
   observations:new Map([...history,...points].map(p=>[p.quarter,p.value]))};
 });
 let fixed=quarters[0].quarter,current=null;
 function inspect(q){
  if(q===current)return;
  current=q;
  for(const b of buttons){
   const active=+b.dataset.quarter===q;
   b.setAttribute('aria-pressed',String(active));
   b.closest('tr').classList.toggle('is-quarter',active);
  }
  for(const {first,last,x,y,svg,marker,dot,value,caption,anchor,observations} of charts){
   const v=observations.get(q),present=Number.isFinite(v),period=quarterLabel(q);
   const status=present?(q>anchor?'Projection':'Reported'):'Outside chart';
   setReading(value,present?number(v)+'%':'—');
   setReading(caption,period+' · '+status);
   svg.setAttribute('aria-valuenow',Math.min(last,Math.max(first,q)));
   svg.setAttribute('aria-valuetext',caption.textContent+' · '+value.textContent);
   marker.setAttribute('visibility',present?'visible':'hidden');
   if(present){
    marker.setAttribute('transform','translate('+x(q)+' 0)');
    dot.setAttribute('cy',y(v));
   }
  }
 }
 for(const {svg,first,last} of charts){
  const clamp=q=>Math.min(last,Math.max(first,q));
  const quarter=e=>{
   const m=svg.getScreenCTM();
   return m?clamp(Math.round(first+((e.clientX-m.e)/m.a-56)*(last-first)/628)):fixed;
  };
  svg.onpointermove=e=>{
   if(e.pointerType==='mouse'||e.buttons)inspect(quarter(e));
  };
  svg.onpointerup=e=>inspect(fixed=quarter(e));
  svg.onpointercancel=svg.onpointerleave=()=>inspect(fixed);
  svg.onkeydown=e=>{
   const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1};
   if(!Object.hasOwn(steps,e.key)&&!['Home','End'].includes(e.key))return;
   e.preventDefault();
   inspect(fixed=e.key==='Home'?first:e.key==='End'?last:clamp(current+steps[e.key]));
  };
 }
 for(const b of buttons){
  const row=b.closest('tr');
  row.onclick=()=>inspect(fixed=+b.dataset.quarter);
  row.onpointerenter=e=>{if(e.pointerType==='mouse')inspect(+b.dataset.quarter)};
  row.onpointerleave=()=>inspect(fixed);
 }
 inspect(fixed);
 const matrix=root.querySelector('.outlook-sensitivity');
 if(!matrix)return;
 const shocks=[...matrix.querySelectorAll('td button')],out=matrix.querySelector('output');
 let chosen=matrix.querySelector('.outlook-base-cell button');
 function select(b){
  setReading(out,b.getAttribute('aria-label'));
  for(const item of shocks){
   item.setAttribute('aria-pressed',String(b===item));
   item.tabIndex=item===chosen?0:-1;
  }
 }
 for(const [i,b] of shocks.entries()){
  b.onclick=()=>select(chosen=b);
  b.onpointerenter=e=>{if(e.pointerType==='mouse')select(b)};
  b.onpointerleave=()=>select(chosen);
  b.onkeydown=e=>{
   const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-5,ArrowDown:5};
   if(!Object.hasOwn(steps,e.key))return;
   e.preventDefault();
   const next=shocks[i+steps[e.key]];
   if(next){select(chosen=next);next.focus()}
  };
 }
 select(chosen);
}

export function downloadMacroOutlook(target){const root=target.closest('[data-macro-outlook]');if(!root)return;const data=JSON.parse(root.dataset.macroOutlook),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='longhand-macro-outlook-'+data.country+'-'+data.asOf.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
