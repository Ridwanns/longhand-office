// The report is computed in the cloud. Filtering never changes a stock's peers.
export const desks={
 overview:{name:'Overview',sort:'spread',icon:'M3 18V6M3 18H21M6 14l4-4 4 2 6-7'},
 scorecard:{name:'Stock Scorecard',sort:'price',icon:'M4 5h16v14H4zM8 9h8M8 12h5M8 15h3'},
 breakouts:{name:'Breakout Scanner',sort:'toHigh',icon:'M2 17l6-6 4 3 9-10M14 4h7v7M3 8h2m2 0h2m2 0h2'},
 risk:{name:'Risk Monitor',sort:'risk',icon:'M2 12h5l3-8 4 16 3-8h5'}
};
export const deskBar=()=>`<div class="stock-desks" role="group" aria-label="Market Intelligence views">${Object.entries(desks).map(([key,d])=>`<button type="button" data-desk="${key}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d.icon}"/></svg>${d.name}</button>`).join('')}</div>`;
const finite=Number.isFinite;
const score=v=>v===null||finite(v)&&v>=0&&v<=100;
const number=v=>v.toLocaleString('en-US');
const val=(v,unit='',digits=2)=>finite(v)?v.toFixed(digits)+unit:'—';
const signed=v=>finite(v)?(v>0?'+':'')+val(v,'%'):'—';
const tone=v=>v>0?'mi-up':v<0?'mi-down':'';
const pct=v=>val(v,'%');
const signal=w=>!w?'—':w.signal===1?'New high':w.signal===-1?'New low':'In range';
const turn=w=>!w?'—':w.turn===1?'Turned up':w.turn===-1?'Turned down':'No turn';
const point=v=>finite(v)?val(v,'',1):'—';
const keys=['momentum','risk','stability','price','score'];

function agrees(points,...factors){
 if(!factors.every(finite))return points===null;
 return points===+(factors.reduce((a,b)=>a+b,0)/factors.length).toFixed(2);
}
export function checkMetrics(c,publishedAt){
 const m=c.metrics;
 if(m?.version!==1||m.scans?.length!==3)throw Error('Missing market statistics.');
 const coverage=[5,20,60].map(h=>({h,high:0,low:0,up:0,down:0,risk:0,full:0,flat:0}));
 let quality=0,value=0;
 for(const row of c.rows){
  if(!score(row.value)||!score(row.quality)||!Array.isArray(row.windows)||row.windows.length!==3||
    row.profit!==null&&(!finite(row.profit.ratio)||!finite(row.profit.eps)||!finite(row.profit.book)||
    row.profit.book<=0||!finite(Date.parse(row.profit.at))||
    (publishedAt&&Date.parse(row.profit.at)>Date.parse(publishedAt)+300000)||
    Math.abs(row.profit.ratio-100*row.profit.eps/row.profit.book)>1e-6)||
    (finite(row.quality)&&!row.profit)||(finite(row.value)&&!finite(row.pe)))throw Error('Invalid scorecard.');
  if(finite(row.value))value++;
  if(finite(row.quality))quality++;
  row.windows.forEach((w,i)=>{
   const a=coverage[i];
   if(row.returns[i]===null&&w===null)return;
   if(!row.returns[i]||!w||![-1,0,1].includes(w.signal)||![-1,0,1].includes(w.turn)||
      ![w.toHigh,w.toLow,w.worst].every(finite)||w.toHigh>w.toLow||
      ![w.vol,w.downside,w.dd,w.maxDD].every(n=>finite(n)&&n>=0)||w.dd>w.maxDD||w.maxDD>100||
      !keys.every(k=>Object.hasOwn(w,k)&&score(w[k]))||!Array.isArray(w.ranks)||w.ranks.length!==3||!w.ranks.every(score)||
      typeof w.flat!=='boolean'||(w.flat&&w.ranks.some(finite))||
      !agrees(w.risk,...w.ranks)||w.stability!==(finite(w.risk)?+(100-w.risk).toFixed(2):null)||
      !agrees(w.price,w.momentum,w.stability)||!agrees(w.score,w.momentum,w.stability,row.value,row.quality))throw Error('Invalid price window.');
   if(w.signal===1)a.high++;
   if(w.signal===-1)a.low++;
   if(w.turn===1)a.up++;
   if(w.turn===-1)a.down++;
   if(w.flat)a.flat++;
   if(finite(w.risk))a.risk++;
   if(finite(w.score))a.full++;
  });
 }
 if(m.quality!==quality||m.value!==value||coverage.some((a,i)=>Object.keys(a).some(k=>a[k]!==m.scans[i]?.[k])))throw Error('Incorrect metric counts.');
}

const filters={
 scorecard:[['full','Four factors',w=>finite(w?.score)],['partial','Missing factors',w=>!finite(w?.score)]],
 breakouts:[['high','New highs',w=>w?.signal===1],['low','New lows',w=>w?.signal===-1],
  ['up','Turned up',w=>w?.turn===1],['down','Turned down',w=>w?.turn===-1]],
 risk:[['elevated','Risk ≥ 75',w=>w?.risk>=75],['drawdown','Off peak ≥ 10%',w=>w?.dd>=10],
  ['quiet','Risk ≤ 25',w=>finite(w?.risk)&&w.risk<=25],['missing','Unranked',w=>!finite(w?.risk)]]
};
export function narrow(rows,desk,filter,i){
 const choice=filters[desk]?.find(([id])=>id===filter);
 return choice?rows.filter(r=>choice[2](r.windows[i])):rows;
}
export function filterBar(c,desk,filter,i){
 if(desk==='overview')return '';
 const options=[['all','All stocks'],...filters[desk]];
 return options.map(([id,name])=>`<button type="button" data-focus="${id}" aria-pressed="${filter===id}">${name} <span>${number(narrow(c.rows,desk,id,i).length)}</span></button>`).join('');
}
export const columns={
 scorecard:[['momentum','Momentum'],['stability','Stability'],['price','Price score'],['score','Full score'],['value','Value'],['quality','Quality']],
 breakouts:[['turn','Turn'],['return','Return'],['signal','Breakout'],['toHigh','vs high'],['toLow','vs low']],
 risk:[['vol','Daily vol.'],['downside','Downside'],['risk','Risk score'],['dd','Off peak'],['maxDD','Max drawdown'],['worst','Worst day']]
};
export function cells(desk,r,i){
 const w=r.windows[i];
 if(desk==='scorecard')return [w?.momentum,w?.stability,w?.price,w?.score,r.value,r.quality].map(x=>`<td>${point(x)}</td>`).join('');
 if(desk==='risk')return [pct(w?.vol),pct(w?.downside),point(w?.risk),pct(w?.dd),pct(w?.maxDD),signed(w?.worst)].map(x=>`<td>${x}</td>`).join('');
 return `<td>${turn(w)}</td><td>${signed(r.returns[i]?.[0])}</td><td class="${tone(w?.signal)}">${signal(w)}</td><td>${signed(w?.toHigh)}</td><td>${signed(w?.toLow)}</td>`;
}
function meter(label,v,small){
 return `<div class="factor"><span>${label}</span><strong>${point(v)}</strong><svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">${finite(v)?`<rect width="${v}" height="4"/>`:''}</svg><small>${small}</small></div>`;
}
function dial(label,v,subtitle){
 return `<div class="rating"><div class="ring"><svg viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="47"/>${finite(v)?`<circle cx="52" cy="52" r="47" pathLength="100" stroke-dasharray="${v} 100" transform="rotate(-90 52 52)"/>`:''}</svg><strong>${point(v)}</strong></div><div>${label}<small>${subtitle}</small></div></div>`;
}
const ranking='Each factor ranks eligible stocks on the same exchange from 0 to 100. Ties share their average rank. Searches and filters leave those ranks unchanged.';
const riskMethod='Daily volatility uses the sample standard deviation of daily adjusted returns. Downside is the square root of the mean squared negative moves, with zero for gains. Drawdown measures the loss from the highest preceding close. Risk averages the percentile ranks of volatility, downside and maximum drawdown. A completely flat window receives no risk rank.';
function scorecard(c,r,i,w){
 const m=c.metrics,s=m.scans[i],profit=r.profit;
 return `<div class="tool-panel score-grid">
  <div class="ratings">${dial('Price score',w?.price,'Momentum + stability')}${dial('Full score',w?.score,finite(w?.score)?'Four factors':'Needs all four factors')}</div>
  <div class="factors">
   ${meter('Momentum',w?.momentum, w?val(r.returns[i][1],' pp')+' vs index':'No matched return')}
   ${meter('Stability',w?.stability,finite(w?.risk)?'Risk score '+val(w.risk):w?.flat?'Flat price history':'Risk unavailable')}
   ${meter('Value',r.value,r.pe?(r.pe<.05?'&lt;0.1':val(r.pe))+'× trailing P/E':'No valid positive P/E')}
   ${meter('Quality',r.quality,profit?pct(profit.ratio)+' EPS / book':'Insufficient earnings or book data')}
  </div></div>
  <details class="tool-method"><summary>How the scores are calculated</summary>
   <p>${ranking} Scores are descriptive. They do not predict the probability of a gain.</p>
   <p>Price score gives equal weight to momentum and stability. Full score weights each of the four factors at 25%. ${number(s.full)} of ${number(c.rows.length)} stocks have all four. Missing factors are never scored as zero.</p>
   <p>Momentum ranks the ${s.h}-session return minus the local index return (${number(c.coverage[i])} stocks). Stability is 100 minus risk (${number(s.risk)} ranked). ${riskMethod}</p>
   <p>Value ranks lower positive P/E higher (${number(m.value)} stocks). Quality ranks trailing earnings per share divided by positive book value per share (${number(m.quality)} stocks). It is a profitability proxy across industries. ${profit?'EPS '+profit.eps+' ÷ book '+profit.book+' in '+c.currency+' = '+pct(profit.ratio)+'. Fundamentals retrieved '+new Date(profit.at).toISOString().slice(0,10)+'.':'Requires matching currencies and a positive book value.'}</p>
  </details>`;
}
function breakout(c,r,i,w){
 const {h,high,low}=c.metrics.scans[i],p=r.path.slice(-h-1),prev=p.slice(0,-1);
 const lo=Math.min(...prev),hi=Math.max(...prev),min=Math.min(lo,p.at(-1)),span=Math.max(hi,p.at(-1))-min;
 const x=a=>span?4+92*(a-min)/span:50;
 const at=x(p.at(-1)),split=Math.floor(h/2);
 return `<div class="tool-panel break-grid"><div class="range-panel">
   <div><strong class="${tone(w.signal)}">${signal(w)}</strong><span>${turn(w)}</span></div>
   <svg viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="Latest adjusted close versus the preceding range">
    <path d="M${x(lo)} 5H${x(hi)}" stroke-width="5"/><path d="M${x(lo)} 2V8M${x(hi)} 2V8" stroke-width="1.5"/>
    <path class="range-tick" d="M${at} 0V10" stroke-width="3"/>
   </svg>
   <div><span>${signed(w.toLow)} vs prior low</span><span>${signed(w.toHigh)} vs prior high</span></div>
  </div>
  <div class="break-readings">
   <div><small>First ${split} sessions</small><strong>${signed(100*(p[split]/p[0]-1))}</strong></div>
   <div><small>Last ${h-split} sessions</small><strong>${signed(100*(p[h]/p[split]-1))}</strong></div>
   <div><small>Market highs</small><strong class="mi-up">${number(high)}</strong></div>
   <div><small>Market lows</small><strong class="mi-down">${number(low)}</strong></div>
  </div></div>
  <details class="tool-method"><summary>How breakouts and turns work</summary><p>The marker shows the latest adjusted close against the preceding ${h} closes. A new high or low must exceed the prior range. Ties stay in range. A turn requires opposite return signs in the two parts of the window. A turn can coincide with a breakout.</p></details>`;
}
function risk(c,r,i,w){
 const {h,risk:n}=c.metrics.scans[i],p=r.path.slice(-h-1);
 let peak=p[0];
 const loss=p.map(v=>{peak=Math.max(peak,v);return 100*(1-v/peak);});
 const path=loss.map((v,j)=>(j?'L':'M')+(300*j/h).toFixed(2)+' '+(2+62*v/(w.maxDD||1)).toFixed(2)).join(' ');
 return `<div class="tool-panel risk-grid">
  ${dial('Risk score',w.risk,w.flat?'Flat prices · unranked':'Higher means more risk')}
  <div class="loss-plot"><div><span>Off peak <strong>${pct(w.dd)}</strong></span><span>Worst day <strong>${signed(w.worst)}</strong></span></div>
    <svg viewBox="0 0 300 68" preserveAspectRatio="none" role="img" aria-label="Drawdown over ${h} sessions. Deepest loss ${pct(w.maxDD)}"><path d="${path}L300 2H0Z"/><path d="${path}"/></svg></div>
  <div class="risk-bars">${meter('Daily volatility',w.ranks[0],pct(w.vol))}${meter('Downside',w.ranks[1],pct(w.downside))}${meter('Max drawdown',w.ranks[2],pct(w.maxDD))}</div>
 </div>
 <details class="tool-method"><summary>How to read risk</summary><p>${ranking} ${number(n)} stocks have a risk score. The bars show peer ranks and the percentages show observed values. ${riskMethod} The chart starts at zero and tracks the decline from each running peak. Values cover ${h} sessions without annualization.</p></details>`;
}
export function toolDetail(desk,c,r,i){
 if(desk==='overview')return '';
 const w=r.windows[i],h=c.metrics.scans[i].h;
 const warning=w?'':'<p class="tool-warning">Only '+r.path.length+' of '+(h+1)+' matched closes available. No '+h+'-session reading.</p>';
 if(desk==='scorecard')return warning+scorecard(c,r,i,w);
 if(!w)return warning;
 return desk==='risk'?risk(c,r,i,w):breakout(c,r,i,w);
}
