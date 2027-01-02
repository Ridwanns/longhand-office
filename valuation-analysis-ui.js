import {earningsDiagnostics,fcfeDiagnostics} from './valuation-analysis.js';
import {lineFigure} from './quant-charts.js';
import {fitChartTypography} from './chart-typography.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?new Intl.NumberFormat('en-GB',Math.abs(v)>0&&Math.abs(v)<.01?{maximumSignificantDigits:4}:{maximumFractionDigits:2}).format(v):'Unavailable';
const pct=v=>Number.isFinite(v)?new Intl.NumberFormat('en-GB',{maximumFractionDigits:2}).format(v*100)+'%':'Unavailable';
const metric=(name,value)=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>';
export function valuationFacts(study){const r=study.result,f=study.fundamental;return '<dl class="valuation-facts">'+metric('Source price · '+r.currency,num(r.price))+metric('TTM EPS · '+(f.financialCurrency===r.currency?r.currency:'basis unverified'),num(f.epsTtm))+metric('Implied P/E',num(r.currentPe))+metric('TTM earnings yield',pct(r.earningsYield))+metric('Price to book',num(r.priceToBook))+'</dl>';}
function scenarioTable(title,rows,fields){
 return '<table class="valuation-comparison" aria-label="'+esc(title)+'"><thead><tr><th scope="col">Scenario</th>'+
  rows.map(r=>'<th scope="col">'+esc(r.name)+'</th>').join('')+'</tr></thead><tbody>'+
  fields.map(([label,value])=>'<tr><th scope="row">'+esc(label)+'</th>'+rows.map((r,i)=>'<td>'+esc(value(r,i))+'</td>').join('')+'</tr>').join('')+
  '</tbody></table>';
}
export function earningsAnalysis(result){
 const rows=earningsDiagnostics(result),s=result.settings,usable=rows.filter(r=>Number.isFinite(r.terminalPrice));
 if(!usable.length)return '';
 const peak=Math.max(result.price,...usable.map(r=>r.terminalPrice)),max=Number.isFinite(peak*1.12)?peak*1.12:peak,at=v=>Math.max(0,Math.min(100,v/max*100));
 const fields=[
  ['Year '+s.years+' price · '+result.currency+' / share',r=>num(r.terminalPrice)],
  ['Annual price return',r=>pct(r.priceCagr)],
  ['Discounted entry · '+result.currency,r=>num(r.discountedEntry)],
  ['Entry vs source price',r=>pct(r.entryGap)],
  ['Assumed EPS growth',(_,i)=>pct(result.rows[i].epsGrowth)],
  ['Assumed exit P/E',(_,i)=>num(result.rows[i].exitPe)],
  ['EPS growth needed for '+pct(s.requiredReturn)+'/yr',r=>pct(r.requiredEpsGrowth)]
 ];
 const comparison=scenarioTable('Earnings scenarios',rows,fields);
 return '<section class="earnings-analysis"><p class="valuation-assumption-strip"><strong>'+s.years+' years</strong><span>Required return '+pct(s.requiredReturn)+'/yr</span><span>Growth ±'+num(s.growthSpread*100)+' pp</span><span>Exit P/E ±'+pct(s.peSpread)+'</span><span>Dividends: zero assumed</span></p><figure class="valuation-dot-chart"><figcaption>Year '+s.years+' scenario prices · '+esc(result.currency)+' / share<span>Dashed line: source price '+num(result.price)+'. Scenarios are assumptions, not probabilities.</span></figcaption><div class="valuation-dot-axis"><span></span><div>'+[0,.25,.5,.75,1].map((p,i)=>'<span data-point="'+p*100+'%" class="tick-'+i+'">'+num(max*p)+'</span>').join('')+'</div></div>'+usable.map(r=>'<div class="valuation-dot-row"><span>'+esc(r.name)+'</span><div class="valuation-dot-track"><i class="valuation-source-mark" data-point="'+at(result.price)+'%"></i><i class="valuation-scenario-mark" data-point="'+at(r.terminalPrice)+'%" title="'+esc(r.name+': '+num(r.terminalPrice)+' '+result.currency)+'"></i></div></div>').join('')+'</figure>'+comparison+'<p class="valuation-interpretation">Entry gap compares the discounted scenario price with today’s source price. It is not an undervaluation signal. Required EPS growth holds that scenario’s exit P/E fixed and assumes no dividends.</p></section>';
}
export function fcfeAnalysis(currency,input,{summary=true,flows=true}={}){
 const d=fcfeDiagnostics(currency,input);if(!d)return '';
 const scale=Math.max(Math.abs(d.pvForecast),Math.abs(d.pvTerminal),Math.abs(d.value)),min=Math.min(0,d.pvForecast/scale,d.pvTerminal/scale),max=Math.max(d.value/scale,d.pvForecast/scale,d.pvTerminal/scale),span=max-min||1,at=v=>(v/scale-min)/span*100;
 return '<section class="fcfe-analysis" data-fcfe-analysis><p class="valuation-assumption-strip"><strong>'+d.years+' annual FCFE amounts · '+currency+' / share</strong><span>Cost of equity '+pct(d.costOfEquity)+'</span><span>Terminal growth '+pct(d.terminalGrowth)+'</span><span>Discount–growth spread '+num(d.spread*100)+' pp</span></p>'+(summary?'<dl class="valuation-facts fcfe-facts">'+metric('Equity DCF value · '+currency+' / share',num(d.value))+metric('PV of forecast FCFE · '+currency+' / share',num(d.pvForecast))+metric('PV of terminal equity value · '+currency+' / share',num(d.pvTerminal))+metric('Terminal value share',pct(d.terminalShare))+'</dl>':'')+'<div class="fcfe-analysis-grid"><figure class="fcfe-components"><figcaption>Where modeled value comes from<span>Present values · '+currency+' / share. Forecast FCFE + terminal FCFE = equity value.</span></figcaption>'+[['Forecast FCFE',d.pvForecast],['Terminal FCFE',d.pvTerminal],['Equity value',d.value]].map(([label,v])=>'<div class="fcfe-component-row"><span>'+label+' <strong>'+num(v)+'</strong></span><div class="fcfe-component-track"><i class="fcfe-component-zero" data-point="'+at(0)+'%"></i><i class="fcfe-component-bar" data-start="'+at(Math.min(0,v))+'%" data-size="'+Math.abs(v/scale)/span*100+'%"></i></div></div>').join('')+'<p>Terminal value share <strong>'+pct(d.terminalShare)+'</strong>; terminal equity value at year '+d.years+': '+num(d.terminalValue)+' '+currency+' / share.'+(d.terminalShare>1?' Above 100% because the explicit forecast contributes negative present value.':' A larger terminal share means more of the model depends on distant cash flows.')+'</p></figure><figure class="fcfe-sensitivity"><figcaption>Cost of equity × terminal growth<span>'+currency+' / share · fixed annual cash flows. Outlined cell: entered assumptions.</span></figcaption><table aria-label="FCFE sensitivity in '+currency+' per share"><thead><tr><th scope="col">kₑ ↓ / g →</th>'+d.growth.map(v=>'<th scope="col">'+pct(v)+'</th>').join('')+'</tr></thead><tbody>'+d.cells.map((row,i)=>'<tr><th scope="row">'+pct(d.rates[i])+'</th>'+row.map(cell=>'<td class="'+(cell.central?'fcfe-central ':'')+(cell.value===null?'fcfe-cell-invalid':'fcfe-cell-valid')+'" '+(cell.value===null?'':'data-value="'+cell.value+'"')+' title="'+esc(cell.value===null?cell.reason:num(cell.value)+' '+currency+' / share; cost of equity '+pct(cell.costOfEquity)+', terminal growth '+pct(cell.terminalGrowth))+'">'+(cell.value===null?'—':esc(new Intl.NumberFormat('en-GB',{maximumSignificantDigits:4,notation:Math.abs(cell.value)>=1e7?'compact':'standard'}).format(cell.value)))+'</td>').join('')+'</tr>').join('')+'</tbody></table><p>kₑ stress: ±1 or ±2 pp. Growth stress: ±0.5 or ±1 pp. — means the engine withholds that case. This is sensitivity, not a confidence interval.</p></figure></div>'+(flows?'<div data-fcfe-flow-chart></div>':'')+'<template data-fcfe-records>'+esc(JSON.stringify(d))+'</template></section>';
}
export function automaticFcfeAnalysis(result){
 if(result.dcfReason||!Number.isFinite(result.baseFcfePerShare))return '';
 const suffix=result.currency==='IDR'?'Idr':'Usd',central=result.rows[1],input={currency:result.currency,listingBasis:'quoted-share',cashFlowType:'FCFE',costOfEquity:central.costOfEquity,terminalGrowth:result.settings.terminalGrowth,['fcfePerShareForecast'+suffix]:Array.from({length:result.settings.years},(_,i)=>result.baseFcfePerShare*(1+central.fcfeGrowth)**(i+1))};
 return scenarioTable('Discounted cash flow scenarios',result.rows,[
  ['DCF assumption · '+result.currency+' / share',r=>num(r.dcf)],
  ['Annual FCFE growth',r=>pct(r.fcfeGrowth)],
  ['Cost of equity',r=>pct(r.costOfEquity)],
  ['PV of forecast FCFE',r=>num(r.pvForecast)],
  ['PV of terminal FCFE',r=>num(r.pvTerminal)],
  ['Terminal value share',r=>pct(r.terminalShare)]
 ])+fcfeAnalysis(result.currency,input,{summary:false,flows:false});
}
// Render using the visible container; redraw after resize and disconnect on removal.
export function mountValuationAnalysis(root){
 for(const el of root.querySelectorAll('[data-point],[data-start],[data-size]'))for(const key of ['point','start','size'])if(el.dataset[key]!==undefined)el.style.setProperty('--'+key,el.dataset[key]);
 for(const section of root.querySelectorAll('[data-fcfe-analysis]')){
  const d=JSON.parse(section.querySelector('[data-fcfe-records]').content.textContent),slot=section.querySelector('[data-fcfe-flow-chart]');section._diagnostics=d;if(!slot)continue;
  let last=0;const draw=()=>{const width=slot.clientWidth;if(!section.isConnected||width<=0||width===last)return;last=width;slot.innerHTML=lineFigure([{name:'Annual FCFE',values:d.path.map(p=>p.fcfe)},{name:'Discounted FCFE',values:d.path.map(p=>p.presentValue)}],d.path.map(p=>String(p.year)),{title:'Annual cash flows · entered assumptions',unit:d.currency+' per share',renderWidth:width-28,xLabel:'Forecast year',note:'Each amount is discounted from its year-end. Terminal perpetuity is shown separately above.'});slot.querySelectorAll('svg').forEach(fitChartTypography);};draw();
  const observer=new ResizeObserver(()=>{if(!section.isConnected){observer.disconnect();removed.disconnect();return;}draw();}),removed=new MutationObserver(()=>{if(!section.isConnected){observer.disconnect();removed.disconnect();}});observer.observe(slot);removed.observe(document.body,{childList:true,subtree:true});
 }
}
