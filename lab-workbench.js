import {strategies,optionStudy,priceStudy,bondStudy,portfolioStudy,forecastCash,frontierStudy,positionStudy,growthStudy} from './lab-scenarios.js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumSignificantDigits:5}):'Unavailable';
const pct=n=>Number.isFinite(n)?fmt(100*n)+'%':'Unavailable';
const choices=(obj,v)=>Object.entries(obj).map(([k,label])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(label)}</option>`).join('');
const button=(text,attr)=>`<button type="button" ${attr}>${esc(text)}</button>`;
const table=(headers,rows)=>`<div class="wb-table" tabindex="0"><table><thead><tr>${headers.map(t=>'<th>'+esc(t)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const result=(facts,rows,axes,note,extra='')=>({facts,rows,axes,note,extra});
const studies={
 portfolio:'Portfolio return',risk:'Risk & correlation',frontier:'Two-asset frontier',size:'Position size & VaR',
 payoff:'Strategy payoff',price:'European option',iv:'Implied volatility',bond:'Price & duration',yield:'Yield to maturity',
 dcf:'Discounted cash flow',compound:'Compound growth',real:'Real return'
};
const fields={
 spot:'Underlying',strike:'Strike',upper:'Upper strike',days:'Sessions',expiry:'Days to expiry',rate:'Continuous rate %',dividend:'Dividend yield %',volatility:'Annual volatility %',premium:'Market premium',
 face:'Face value',coupon:'Annual coupon %',years:'Years',yield:'Nominal yield %',price:'Full price',
 meanA:'Return A %',meanB:'Return B %',volA:'Volatility A %',volB:'Volatility B %',correlation:'Correlation',allocation:'Weight A %',hurdle:'Risk-free return %',
 fcff:'Annual FCFF',early:'Growth Y1–5 %',late:'Growth Y6–10 %',terminal:'Perpetual growth %',discount:'WACC %',debt:'Net debt',shares:'Shares outstanding',
 capital:'Capital',budget:'Risk budget %',entry:'Entry',stop:'Stop',annual:'Effective return %',inflation:'Inflation %',monthly:'Monthly deposit',initial:'Initial investment'
};
const selectors={strategy:strategies,type:{call:'Call',put:'Put'},frequency:{1:'Annual',2:'Semiannual',4:'Quarterly',12:'Monthly'},confidence:{95:'95%',99:'99%'}};
const layouts={
 payoff:'strategy spot strike upper expiry volatility rate dividend',price:'type spot strike expiry volatility rate dividend',iv:'type spot strike expiry premium rate dividend',
 bond:'face coupon years frequency yield',yield:'face coupon years frequency price',
 frontier:'meanA volA meanB volB correlation allocation hurdle',size:'capital budget entry stop volatility days confidence',
 dcf:'fcff early late terminal discount debt shares',compound:'initial monthly annual years',real:'initial monthly annual inflation years'
};
const hints={
 dcf:'Enter annual free cash flow to the firm, debt and shares in consistent units. Use negative debt for net cash.',
 size:'Long positions only. Volatility is annualized over 252 sessions.',
 frontier:'Annual returns and volatility. Supply your own assumptions or use the two selected histories.',
 payoff:'Theoretical premiums per unit, using one volatility for all legs.',
 real:'Use the same currency for all deposits. Deposits occur at month-end.'
};
function scenario(id,x,metric){
 if(id==='payoff'){
  const r=optionStudy(x);
  return result({'Net debit':fmt(r.cost),'Expiry floor':r.minimum===null?'Unbounded':fmt(r.minimum),'Expiry ceiling':r.maximum===null?'Unbounded':fmt(r.maximum),'Break-even':r.roots.map(fmt).join(' / ')||'Unavailable'},r.rows,['Spot','Expiry P&L','Today P&L'],'Model premium at entry. Stock legs use the supplied spot. No financing, dividends received, trading costs or assignment before expiry.');
 }
 if(id==='price'||id==='iv'){
  const r=priceStudy(x,id==='iv'),labels=['Value','Delta','Gamma','Vega / pt','Theta / day','Rho / pt'];
  const vals=[r.price,r.delta,r.gamma,r.vegaPerVolPoint,r.thetaPerCalendarDay,r.rhoPerRatePoint];
  const facts=Object.fromEntries(labels.map((l,i)=>[l,fmt(vals[i])]));
  if(id==='iv')facts['Implied vol']=pct(r.volatility);
  return {...result(facts,r.rows.map(row=>[row[0],row[metric+1]]),['Spot',labels[metric]],r.note),tabs:labels};
 }
 if(id==='bond'||id==='yield'){
  const r=bondStudy(x,id==='yield');
  return result({'Price':fmt(r.price),'YTM':pct(r.yield),'Effective yield':pct(r.effective),'Current yield':pct(r.currentYield),'Macaulay · yr':fmt(r.macaulayYears),'Modified · yr':fmt(r.modifiedDuration),'Convexity':fmt(r.convexity),'DV01':fmt(r.dv01)},r.rows,['Yield %','Price','Duration estimate'],r.note,
   '<details><summary>Coupon schedule</summary>'+table(['Year','Payment','PV'],r.cashflows.map(c=>[c.years,c.cashFlow,c.presentValue].map(fmt)))+'</details>');
 }
 if(id==='frontier'){
  const r=frontierStudy(x);
  const sharpe=p=>p[1]>0?(p[2]-100*x.hurdle)/p[1]:null;
  const best=r.rows.filter(p=>sharpe(p)!==null).sort((a,b)=>sharpe(b)-sharpe(a))[0];
  return {...result({'Volatility':pct(r.chosen[1]/100),'Annual return':pct(r.chosen[2]/100),'Sharpe':fmt(sharpe(r.chosen)),'Min vol · A':pct(r.min?.[0]/100),'Min volatility':pct(r.min?.[1]/100),'Max Sharpe · A':pct(best?.[0]/100),'Best Sharpe':best?fmt(sharpe(best)):'Unavailable','Sharpe A':fmt(sharpe(r.rows.at(-1))),'Sharpe B':fmt(sharpe(r.rows[0]))},r.rows.map(([a,v,m])=>[v,m,a]),['Volatility %','Return %','Weight A %'],'Long-only opportunity set. Minimum variance is analytical. Highest finite Sharpe is evaluated at one percentage point increments.'),scatter:true,index:Math.round(x.allocation*100)};
 }
 if(id==='size'){
  const r=positionStudy(x);
  return result({'Units':fmt(r.units),'Exposure':fmt(r.exposure),'Stop loss':fmt(r.loss),'Expected shortfall':fmt(r.shortfall),'Capital used':pct(r.exposure/x.capital),['VaR '+x.confidence+'%']:fmt(r.quantile)},r.rows,['Sessions','Normal VaR','Expected shortfall','Stop loss'],'Whole units, no leverage. Zero drift and independent normal returns. Gaps and costs can exceed the stop budget. VaR is a quantile, not a loss limit.');
 }
 if(id==='dcf'){
  const r=forecastCash(x);
  const grid=[-2,-1,0,1,2].map(d=>[pct(x.discount+d/100),...[-1,0,1].map(g=>{
   try{return fmt(forecastCash({...x,discount:x.discount+d/100,terminal:x.terminal+g/100}).perShare)}catch{return 'Unavailable'}
  })]);
  return result({'Enterprise':fmt(r.enterprise),'Equity':fmt(r.equity),'Per share':fmt(r.perShare),'PV years 1–10':fmt(r.enterprise-r.terminalPV),'EV / FCFF':fmt(r.enterprise/x.fcff),'Terminal PV':fmt(r.terminalPV),'Terminal share':pct(r.terminalShare)},r.rows,['Year','FCFF','Discounted FCFF'],'Year-end cash flows. Terminal value uses year 11 FCFF divided by WACC less perpetual growth. Negative equity values are left visible.',
   '<h4>Value per share · sensitivity</h4>'+table(['WACC / growth',...[-1,0,1].map(g=>pct(x.terminal+g/100))],grid));
 }
 const r=growthStudy({...x,inflation:id==='real'?x.inflation:0});
 const facts={'Final value':fmt(r.nominal),'Paid in':fmt(r.paid),'Growth':fmt(r.nominal-r.paid),'Growth share':pct((r.nominal-r.paid)/r.nominal),'Doubling · years without deposits':x.annual>0?fmt(Math.log(2)/Math.log1p(x.annual)):'Unavailable'};
 if(id==='real')Object.assign(facts,{'Purchasing power':fmt(r.real),'Real rate':pct(r.realRate)});
 return result(facts,r.rows.map(row=>[row[0],row[1],row[id==='real'?3:2]]),['Year','Nominal',id==='real'?'Real':'Paid in'],'Annual effective rates with deposits at month-end. No fees or tax. Real values use starting-year money.');
}

// Plot only computed scenarios or actual source rows. The cursor snaps to a row.
function present(host,r){
 const {rows,axes,facts,extra,note,scatter}=r;
 const series=scatter?1:axes.length-1;
 const xs=rows.map((row,i)=>typeof row[0]==='number'?row[0]:Date.parse(row[0]));
 const ys=rows.flatMap(row=>row.slice(1,1+series));
 if(ys.some(n=>n!==null&&!Number.isFinite(n)))throw Error('Calculation out of range.');
 const valid=ys.filter(Number.isFinite),lo=Math.min(...valid),hi=Math.max(...valid);
 const min=Math.min(...xs),max=Math.max(...xs);
 const X=i=>74+526*(xs[i]-min)/(max-min||1),Y=n=>hi===lo?125:214-(n-lo)/(hi-lo)*186;
 const label=x=>typeof x==='number'?fmt(x):x;
 const axis=x=>Math.abs(x)>=1e6||Math.abs(x)>0&&Math.abs(x)<.001?x.toExponential(2):Number(x.toPrecision(4)).toString();
 const lines=steps(series,j=>{
  let broken=true;
  const d=rows.map((row,i)=>{
   if(!Number.isFinite(row[j+1])){broken=true;return ''}
   const op=broken?'M':'L';broken=false;
   return op+X(i).toFixed(2)+' '+Y(row[j+1]).toFixed(2);
  }).join(' ');
  return `<path class="wb-line wb-l${j}" d="${d}"/>`;
 }).join('');
 const guides=steps(hi===lo?1:4,i=>{
  const v=lo+(hi-lo)*i/3;
  return `<path class="wb-grid" d="M74 ${Y(v)}H600"/><text x="69" y="${Y(v)+4}" text-anchor="end">${esc(axis(v))}</text>`;
 }).join('');
 const zero=lo<0&&hi>0?`<path class="wb-zero" d="M74 ${Y(0)}H600"/>`:'';
 const legend=axes.slice(1,series+1).map((a,i)=>`<span><i class="wb-key-${i}"></i>${esc(a)}</span>`).join('');
 const chart=valid.length?`<svg viewBox="0 0 620 252" role="img" aria-label="${esc(axes.join(' · '))}">
 ${guides}${zero}${lines}<text x="74" y="241">${esc(scatter?fmt(min):label(rows[0][0]))}</text><text x="335" y="241" text-anchor="middle">${esc(axes[0])}</text><text x="600" y="241" text-anchor="end">${esc(scatter?fmt(max):label(rows.at(-1)[0]))}</text>
 <g class="wb-marker"><path d="M0 18V218"/>${steps(series,j=>`<circle class="wb-dot-${j}" r="4"/>`).join('')}</g></svg>
 <input type="range" min="0" max="${rows.length-1}" aria-label="Inspect plotted observation"><output></output>`:'<p>Unavailable</p>';
 host.innerHTML=`<dl>${Object.entries(facts).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
 <div class="wb-legend">${legend}</div><div class="wb-plot">${chart}</div>${extra}<p class="wb-note">${esc(note)}</p>
 <details><summary>Calculation table · ${rows.length} rows</summary>${table(axes,rows.map(row=>row.map(label)))}</details>
 ${button('Export calculation','data-wb-export')}`;
 const plot=host.querySelector('.wb-plot'),svg=plot.querySelector('svg');
 if(!svg)return;
 const slider=plot.querySelector('input'),marker=svg.querySelector('g');
 function show(i){
  slider.value=i;
  const row=rows[i];
  marker.setAttribute('transform','translate('+X(i)+' 0)');
  marker.querySelectorAll('circle').forEach((dot,j)=>{
   const v=row[j+1];dot.setAttribute('visibility',Number.isFinite(v)?'visible':'hidden');
   if(Number.isFinite(v))dot.setAttribute('cy',Y(v));
  });
  const text=axes.map((a,j)=>a+' '+label(row[j])).join('   ·   ');
  slider.setAttribute('aria-valuetext',text);
  plot.querySelector('output').textContent=text;
 }
 slider.oninput=()=>show(+slider.value);
 function inspect(e){
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const distance=i=>(X(i)-p.x)**2+(scatter?(Y(rows[i][1])-p.y)**2:0);
  show(rows.reduce((best,_,i)=>distance(i)<distance(best)?i:best,0));
 }
 svg.onpointermove=inspect;
 svg.onclick=e=>{
  inspect(e);
  if(scatter){
   const weight=host.closest('.wb').querySelector('[name=allocation]');
   weight.value=rows[+slider.value][2];weight.dispatchEvent(new Event('input',{bubbles:true}));
  }
 };
 show(r.index??rows.length-1);
}
function steps(n,fn){return Array.from({length:n},(_,i)=>fn(i))}
function tickerList(host,market){
 const list=document.createElement('datalist');
 list.id='wb-'+(host.classList.contains('wb-evidence')?'research':'tools')+'-symbols';
 host.append(list);
 published('manifest.json').then(({histories})=>{
  const update=()=>{
   const fragment=document.createDocumentFragment();
   for(const item of histories){
    if(item.market!==market.value||!item.modelCutoff)continue;
    const option=document.createElement('option');
    option.value=item.ticker;option.label=item.name||item.ticker;fragment.append(option);
   }
   list.replaceChildren(fragment);
  };
  update();market.addEventListener('change',update);market.addEventListener('wb-refresh',update);
 }).catch(()=>list.replaceChildren());
}
const cache=new Map();
async function published(file){
 if(!cache.has(file)){
  cache.set(file,fetch(new URL('./data/'+file,import.meta.url),{credentials:'omit',signal:AbortSignal.timeout(20000)})
   .then(r=>{if(!r.ok)throw Error('Publication unavailable.');return r.json()})
   .catch(e=>{cache.delete(file);throw e}));
 }
 return cache.get(file);
}
async function histories(market,symbols,limit,basis){
 const manifest=await published('manifest.json');
 const entries=symbols.map(symbol=>{
  const h=manifest.histories.find(h=>h.ticker===symbol&&h.market===market);
  if(!h||!/^history\/(US|IDX)-[A-Z0-9.-]+\.json$/.test(h.file)||!h.modelCutoff)throw Error('Unavailable · no completed history for '+symbol);
  return h;
 });
 const cutoff=entries.map(h=>h.modelCutoff).sort()[0];
 return Promise.all(entries.map(async h=>{
  const {metadata:m,rows}=await published(h.file);
  if(m.ticker!==h.ticker||m.market!==market||m.currency!==(market==='US'?'USD':'IDR'))throw Error('History identity mismatch.');
  const window=rows.filter(row=>row.complete===true&&row.date<=cutoff).slice(-limit-1);
  if(window.length!==limit+1||window.at(-1)?.date!==cutoff)throw Error(h.ticker+' · insufficient history for this window.');
  return {symbol:h.ticker,currency:m.currency,provider:m.provider,basis,retrievedAt:h.retrievedAt,
   rows:window.map(r=>({date:r.date,price:r[basis==='adjusted'?'adjustedClose':'rawClose']}))};
 }));
}
function relativeHistory(series,i,j){
 const a=series[i],b=series[j],prices=new Map(b.rows.map(r=>[r.date,r.price]));
 const aligned=a.rows.filter(r=>prices.has(r.date));
 return aligned.map(r=>[r.date,100*(r.price/aligned[0].price-1),100*(prices.get(r.date)/prices.get(aligned[0].date)-1)]);
}
function allocationOutput(series,weights,metric,pair){
 const r=portfolioStudy(series,weights);
 const head=r.symbols;
 const matrix='<h4>Daily correlation · choose a pair</h4><div class="wb-table"><table class="wb-heat"><thead><tr><th></th>'+head.map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+
 r.correlation.map((row,i)=>'<tr><th>'+esc(head[i])+'</th>'+row.map((v,j)=>'<td>'+(i===j||v===null?fmt(v):button(fmt(v),'data-pair="'+i+','+j+'" aria-label="'+esc(head[i]+' and '+head[j]+' '+fmt(v))+'" data-strength="'+Math.round(4*Math.abs(v))+'" data-sign="'+Math.sign(v)+'"'))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const stress='<details><summary>Worst observed windows</summary>'+table(['Sessions','From','Through','Return'],r.windows.map(w=>[w.sessions,w.start,w.end,pct(w.change)]))+'</details>';
 const breakdown=table(['Holding','Weight','Annual vol','Risk share'],r.assets.map(a=>[a.symbol,pct(a.weight),pct(a.vol),pct(a.contribution)]));
 if(pair){
  const [i,j]=pair;
  return result({[head[i]+' / '+head[j]]:fmt(r.correlation[i][j]),[head[i]+' vol']:pct(r.assets[i].vol),[head[j]+' vol']:pct(r.assets[j].vol)},
    relativeHistory(series,i,j),['Date',head[i]+' %',head[j]+' %'],'Cumulative returns from the same starting close. Correlation uses daily returns.',button('Portfolio view','data-unpair')+matrix);
 }
 return {...result({'Period return' :pct(r.hypotheticalCumulativeReturn),'Annual volatility':pct(r.annualizedVolatility),
  'Max drawdown':pct(r.hypotheticalMaxDrawdown),'Effective holdings':fmt(r.effectivePositions),'Diversification':fmt(r.diversificationRatio)},
  r.rows.map(row=>[row[0],row[metric+1]]),['Date',metric?'Drawdown %':'Return %'],r.note,
  (metric?matrix+breakdown:breakdown+matrix)+stress),tabs:['Cumulative','Drawdown']};
}
function download(data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.download='longhand-'+data.study+'.json';a.href=url;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const ranges={63:'63 sessions',126:'126 sessions',252:'252 sessions',756:'756 sessions'};
const assetControls=`<label>Market<select name="market"><option>US</option><option>IDX</option></select></label>
 <label>Window<select name="limit">${choices(ranges,252)}</select></label>
 <label>Close<select name="basis"><option value="raw">Raw</option><option value="adjusted">Adjusted</option></select></label>`;
const defaults={US:['AAPL','MSFT'],IDX:['BBCA','BBRI']};
function input(name,v){
 if(selectors[name])return `<label>${esc(name)}<select name="${name}">${choices(selectors[name],v)}</select></label>`;
 return `<label>${esc(fields[name])}<input type="number" step="any" required name="${name}" value="${esc(v)}"></label>`;
}
function inputs(form){
 const data={};
 for(const el of form.querySelectorAll('[name]:enabled')){
  if(el.type==='number'&&(el.value===''||!Number.isFinite(el.valueAsNumber)))throw Error('Enter '+fields[el.name]+'.');
  const key=el.name,v=el.value;
  data[key]=['type','strategy'].includes(key)?v:Number(v)/(fields[key]?.includes('%')?100:1);
 }
 if('expiry' in data)data.years=data.expiry/365;
 return data;
}
function renderTabs(tabs,r,metric){
 tabs.innerHTML=(r.tabs||[]).map((label,i)=>button(label,'data-metric="'+i+'" aria-pressed="'+(metric===i)+'"')).join('');
}
function sourceText(series){
 const first=series[0];
 return first.currency+' · '+first.basis+' close · '+series.map(s=>s.symbol+' ('+s.provider+')').join(', ')+' · '+first.rows[0].date+' to '+first.rows.at(-1).date;
}
export function mountWorkbench(panel){
 const host=document.createElement('section');
 host.className='wb';host.setAttribute('aria-label','Interactive calculations');
 panel.prepend(host);
 host.innerHTML=`<div class="wb-header"><h2 tabindex="-1">Model workbench</h2><a href="#quant/section/simulators">Simulators <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2 10 10 2M3 2h7v7"/></svg></a><a href="#library">Research desk <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2 10 10 2M3 2h7v7"/></svg></a>
 <select aria-label="Calculator" data-wb-id>${choices(studies)}</select>${button('Reset','data-reset')}</div>
 <div class="wb-body"><div><div class="wb-assets">${assetControls}<div data-symbols></div>
 <label data-weight>Allocation<select name="mode"><option value="equal">Equal weight</option><option value="weight">Weights %</option><option value="cash">Amounts</option></select></label>
 ${button('Add holding','data-add')}${button('Use selected history','data-apply')}</div>
 <form class="wb-inputs"></form><div data-sweep hidden><label>Adjust assumption<select aria-label="Adjust assumption"></select></label><input type="range" aria-label="Change assumption"><output></output></div><p class="wb-note" data-hint></p></div>
 <div><p data-source></p><div class="wb-tabs"></div><div class="wb-compare"></div><div data-result></div></div></div>`;
 const $=s=>host.querySelector(s),pick=$('[data-wb-id]'),assets=$('.wb-assets'),form=$('form'),output=$('[data-result]'),source=$('[data-source]'),tabs=$('.wb-tabs');
 const market=$('[name=market]'),mode=$('[name=mode]'),basis=$('[name=basis]'),limit=$('[name=limit]');
 let id,metric,pair,pin,revision=0,exportData,origin='',sourceSeries=null;
 tickerList(host,market);
 const drafts=new Map();
 const portfolio=()=>id==='portfolio'||id==='risk';
 const symbols=()=>Array.from(host.querySelectorAll('[data-ticker]'),e=>e.value.trim().toUpperCase());
 const amounts=()=>Array.from(host.querySelectorAll('[data-amount]'),e=>e.value);
 function drawAssets(names,values=[]){
  $('[data-symbols]').innerHTML=names.map((s,i)=>`<div class="wb-asset"><input list="wb-tools-symbols" data-ticker aria-label="Ticker ${i+1}" value="${esc(s)}" maxlength="20">
   ${mode.value!=='equal'&&portfolio()?`<input data-amount type="number" step="any" min="0" aria-label="Allocation ${i+1}" value="${esc(values[i])}">`:''}
   ${portfolio()&&names.length>1?button('×','data-remove="'+i+'" aria-label="Remove holding '+(i+1)+'"'):''}</div>`).join('');
  $('[data-add]').hidden=!portfolio()||names.length>=6;
  $('[data-weight]').hidden=!portfolio();
  $('[data-apply]').hidden=portfolio();
 }
 function clear(msg){
  exportData=null;tabs.replaceChildren();$('.wb-compare').replaceChildren();output.textContent=msg;
 }
 function updateStrike(){
  if(!form.elements.upper)return;
  const field=form.elements.upper;
  field.disabled=!['bull','bear','strangle'].includes(form.elements.strategy.value);
  field.parentElement.hidden=field.disabled;
 }
 const sweep=$('[data-sweep]'),variable=sweep.querySelector('select'),dial=sweep.querySelector('input');
 function resetDial(){
  const key=variable.value,el=form.elements[key];
  sweep.hidden=!el||el.value===''||el.disabled;
  if(sweep.hidden)return;
  const v=el.valueAsNumber;
  const integer=['days','expiry','years'].includes(key);
  const delta=integer?Math.max(10,v):Math.max(1,Math.abs(v)*.5);
  const signed=['rate','dividend','yield','meanA','meanB','correlation','annual','inflation','early','late','discount','debt','terminal','hurdle'].includes(key);
  dial.min=key==='correlation'?-1:signed?v-delta:Math.max(0,v-delta);
  dial.max=key==='correlation'?1:key==='allocation'||key==='budget'?100:v+delta;
  dial.step=integer?1:'any';dial.value=v;
  sweep.querySelector('output').textContent=fields[key]+' · '+fmt(v);
 }
 function select(reset=false){
  if(id&&!reset)drafts.set(id,{values:Object.fromEntries(new FormData(form)),origin,sourceSeries,
   market:market.value,mode:mode.value,basis:basis.value,limit:limit.value,names:symbols(),weights:amounts()});
  id=pick.value;pair=null;pin=null;metric=id==='risk'?1:0;
  if(reset)drafts.delete(id);
  const state=drafts.get(id);
  origin=state?.origin||'';sourceSeries=state?.sourceSeries||null;
  form.innerHTML=layouts[id]?.split(' ').map(k=>input(k,state?.values[k])).join('')||'';
  updateStrike();
  variable.innerHTML=Array.from(form.querySelectorAll('input'),el=>'<option value="'+el.name+'">'+fields[el.name]+'</option>').join('');
  resetDial();
  assets.hidden=!portfolio()&&!['frontier','price','payoff','iv','size'].includes(id);
  if(reset){market.value='US';limit.value='252';basis.value='raw';mode.value='equal'}
  if(state){market.value=state.market;mode.value=state.mode;basis.value=state.basis;limit.value=state.limit}
  else mode.value='equal';
  const count=portfolio()?6:id==='frontier'?2:1;
  const available=reset?[]:state?.names||symbols();
  drawAssets((available.length>=Math.min(count,2)?available:defaults[market.value]).slice(0,count),state?.weights||[]);
  market.dispatchEvent(new Event('wb-refresh'));
  $('[data-hint]').textContent=portfolio()?'One market, up to six symbols. Daily hypothetical rebalancing. Raw close excludes dividends.':(hints[id]||'Enter your own assumptions. All currency inputs must use the same unit.');
  calculate();
 }
 async function calculate(apply=false){
  const token=++revision;
  clear('Reading observations…');
  source.textContent=portfolio()?'Historical study · selected holdings':origin||'Scenario · supplied assumptions';
  try{
   let r,data;
   if(portfolio()||apply){
    const names=symbols();
    if(names.some(s=>!s))throw Error('Enter a ticker for each holding.');
    const series=await histories(market.value,names,+limit.value,basis.value);
    if(token!==revision||!host.isConnected)return;
    const n=series.length;
    if(portfolio()){
     const entries=amounts();
     if(mode.value!=='equal'&&entries.some(v=>!v.trim()||Number(v)<0))throw Error('Enter every allocation.');
     const total=entries.reduce((a,v)=>a+Number(v),0);
     if(mode.value==='cash'&&!(total>0))throw Error('Amounts must total more than zero.');
     const weights=mode.value==='equal'?series.map(()=>1/n):entries.map(v=>Number(v)/(mode.value==='cash'?total:100));
     r=allocationOutput(series,weights,metric,pair);
     data={series,weights,mode:mode.value,entries:entries.map(Number),pair};
     source.textContent=sourceText(series)+' · '+mode.selectedOptions[0].text;
    }else{
     const r0=portfolioStudy(series,series.map(()=>1/n)),[a,b]=r0.assets;
     const set=(k,v)=>{form.elements[k].value=Number.isFinite(v)?String(v):''};
     if(id==='frontier'){
      set('meanA',100*a.mean);set('volA',100*a.vol);set('meanB',100*b.mean);set('volB',100*b.vol);
      set('correlation',r0.correlation[0][1]);set('allocation',50);
     }else{
      if(basis.value!=='raw')throw Error('Select raw close for an entry or underlying price.');
      set(id==='size'?'entry':'spot',series[0].rows.at(-1).price);
      if(id!=='iv')set('volatility',100*a.vol);
     }
     sourceSeries=series;
     origin=sourceText(series)+' · historical inputs, editable scenario';
     source.textContent=origin;
    }
   }
   if(!r){
    if(apply){
     variable.value=id==='frontier'?'allocation':id==='size'?'entry':'spot';
     resetDial();
    }
    data=inputs(form);
    r=scenario(id,data,metric);
   }
   if(r.rows.some(row=>row.some(n=>typeof n==='number'&&!Number.isFinite(n))))throw Error('Calculation outside supported range.');
   present(output,r);renderTabs(tabs,r,metric);
   const compare=$('.wb-compare');
   compare.innerHTML=button(pin?'Clear baseline':'Pin baseline','data-pin')+
    (pin?'<details open><summary>Baseline · '+esc(pin.source)+'</summary>'+table(['Measure','Pinned','Current'],Object.keys(r.facts).map(k=>[k,pin.metrics[k]??'Unavailable',r.facts[k]]))+'</details>':'');
   exportData={version:1,study:id,source:source.textContent,sourceSeries,inputs:data,baseline:pin,metrics:r.facts,columns:r.axes,rows:r.rows,method:r.note};
  }catch(e){
   if(token!==revision)return;
   clear('Unavailable · '+e.message);
   if(!portfolio()){
    const missing=Array.from(form.querySelectorAll('input:enabled')).filter(el=>!el.value);
    if(missing.length){
     const card=document.createElement('div');
     card.className='wb-empty';
     card.innerHTML='<h3>'+esc(studies[id])+'</h3><p>Required assumptions</p>'+
      missing.map(el=>button(fields[el.name],'data-field="'+el.name+'"')).join('')+
      '<p>Results update as you edit. No sample prices or assumptions are prefilled.</p>';
     output.append(card);
    }
   }
  }
 }
 host.addEventListener('submit',e=>e.preventDefault());
 host.addEventListener('input',e=>{
  const el=e.target;
  if(el===pick||el.tagName==='SELECT'||output.contains(el))return;
  if(el===dial){
   const key=variable.value;
   form.elements[key].value=String(Number(dial.valueAsNumber.toPrecision(8)));
   sweep.querySelector('output').textContent=fields[key]+' · '+fmt(form.elements[key].valueAsNumber);
   if(sourceSeries)origin=sourceText(sourceSeries)+' · edited assumptions';
  }else if(form.contains(el)){variable.value=el.name;resetDial()}
  if(el.hasAttribute('data-ticker')){pair=null;++revision;clear('Confirm the ticker with Enter or leave the field.');return}
  if(form.contains(el)&&sourceSeries){origin=sourceText(sourceSeries)+' · edited assumptions'}
  calculate();
 });
 host.addEventListener('change',e=>{
  const el=e.target;
  if(el===pick){select();return}
  if(assets.contains(el)){pair=null;if(el===market||el===basis)pin=null}
  if(el===variable){resetDial();return}
  if(el===dial)return;
  if(output.contains(el)||el.type==='number')return;
  if(!portfolio()&&assets.contains(el)){
   if(el===market)drawAssets(defaults[market.value].slice(0,id==='frontier'?2:1));
   ++revision;clear('Apply the selected history or edit an assumption.');source.textContent='Source selection changed · use selected history to replace the current assumptions.';
   return;
  }
  if(el===market)drawAssets(defaults[market.value].slice(0,portfolio()||id==='frontier'?2:1));
  if(el===mode)drawAssets(symbols());
  updateStrike();resetDial();calculate();
 });
 host.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.hasAttribute('data-ticker'))e.target.blur()});
 host.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.field){form.elements[b.dataset.field].focus();return}
  if(b.hasAttribute('data-wb-export')){if(exportData)download(exportData);return}
  if(b.hasAttribute('data-pin')&&exportData){
   pin=pin?null:{source:exportData.source,inputs:exportData.inputs,metrics:exportData.metrics};
  }
  if(b.hasAttribute('data-pair')){pair=b.dataset.pair.split(',').map(Number);pin=null}
  if(b.hasAttribute('data-unpair')){pair=null;pin=null}
  if(b.hasAttribute('data-reset')){select(true);return}
  if(b.hasAttribute('data-apply')){calculate(true);return}
  if(b.hasAttribute('data-add')){drawAssets([...symbols(),''],amounts());host.querySelectorAll('[data-ticker]')[symbols().length-1]?.focus()}
  if(b.hasAttribute('data-remove')){
   pair=null;const i=Number(b.dataset.remove);
   drawAssets(symbols().filter((_,j)=>j!==i),amounts().filter((_,j)=>j!==i));
  }
  if(b.hasAttribute('data-metric'))metric=Number(b.dataset.metric);
  calculate();
 });
 select();
}

const lenses={equity:'Stock history',curve:'US yield spread',policy:'US policy',indonesia:'Indonesia policy',euro:'Euro area policy',jobs:'US unemployment',output:'US production'};
const codes={policy:'us-policy',indonesia:'id-policy',euro:'eu-policy',jobs:'us-unemployment',output:'us-production'};

export function mountEvidence(main){
 const toolbar=main.querySelector('.library-toolbar');
 if(!toolbar||main.querySelector('.wb-evidence'))return;
 const host=document.createElement('section');
 host.className='wb wb-evidence';
 host.innerHTML=`<div class="wb-header"><h2>Research desk</h2><a href="#quant/view/tools">Model workbench <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2 10 10 2M3 2h7v7"/></svg></a><select aria-label="Research series">${choices(lenses)}</select></div>
 <div class="wb-body"><div><div class="wb-assets">${assetControls}<label>Ticker<input list="wb-research-symbols" name="symbol" maxlength="20" value="AAPL"></label></div>
 <label data-span hidden>History<select name="span"><option value="1">1 year</option><option value="5">5 years</option><option value="10">10 years</option><option value="0">All available</option></select></label>
 <p data-source></p><p class="wb-note" data-brief></p><div data-actions></div></div>
 <div data-result></div></div>`;
 toolbar.before(host);
 const $=s=>host.querySelector(s),lens=$('select'),symbol=$('[name=symbol]'),span=$('[name=span]'),output=$('[data-result]'),market=$('[name=market]');
 tickerList(host,market);
 let revision=0,data;
 async function show(){
  const key=lens.value,token=++revision,equity=key==='equity';
  $('.wb-assets').hidden=!equity;$('[data-span]').hidden=equity;
  output.textContent='Reading publication…';data=null;
  $('[data-source]').textContent='';$('[data-brief]').textContent='';$('[data-actions]').replaceChildren();
  try{
   let rows,unit,source,note,extra='',facts,meta;
   if(equity){
    const ticker=symbol.value.trim().toUpperCase(),basis=$('[name=basis]').value;
    const series=await histories(market.value,[ticker],+$('[name=limit]').value,basis);
    if(token!==revision)return;
    const r=portfolioStudy(series,[1]);
    rows=series[0].rows.map(p=>[p.date,p.price]);unit=r.currency;
    source=sourceText(series);meta=series[0];
    facts={'Latest close':fmt(rows.at(-1)[1]),'Period return':pct(r.hypotheticalCumulativeReturn),'Annual vol':pct(r.annualizedVolatility),'Max drawdown':pct(r.hypotheticalMaxDrawdown)};
    note='Close-to-close returns. Volatility uses sample standard deviation and 252 sessions. '+(basis==='raw'?'Raw prices exclude dividends.':'Adjusted series only.');
    const last=rows.at(-1),prior=rows.at(-2),peak=rows.reduce((a,b)=>b[1]>a[1]?b:a);
    $('[data-brief]').textContent=ticker+' · '+last[0]+' closed '+pct(last[1]/prior[1]-1)+' versus '+prior[0]+'. Window high '+fmt(peak[1])+' '+unit+' on '+peak[0]+'.';
    $('[data-actions]').innerHTML=button('Find related reports','data-related');
   }else{
    const feed=await published('macro-context.json');
    if(token!==revision)return;
    const get=id=>feed.series.find(s=>s.id===id);
    const entries=key==='curve'?[get('us-10y'),get('us-2y')]:[get(codes[key])];
    if(entries.some(e=>!e?.observations?.length))throw Error('Series unavailable.');
    const pair=entries.length===2;
    const short=pair?new Map(entries[1].observations.map(p=>[p.date,p.value])):null;
    rows=entries[0].observations.filter(p=>Number.isFinite(p.value)&&(!pair||Number.isFinite(short.get(p.date))))
     .map(p=>[p.date,pair?(p.value-short.get(p.date))*100:p.value]);
    if(!rows.length)throw Error('No dated observations.');
    if(+span.value){
     const cutoff=new Date(rows.at(-1)[0]);
     cutoff.setUTCFullYear(cutoff.getUTCFullYear()-Number(span.value));
     rows=rows.filter(([d])=>d>=cutoff.toISOString().slice(0,10));
    }
    if(rows.length<2)throw Error('Insufficient observations.');
    const vals=rows.map(r=>r[1]);
    unit=pair?'bp':entries[0].unit;
    meta=entries.map(({sourceUrl,retrievedAt,id})=>({sourceUrl,retrievedAt,id}));
    source=entries.map(e=>e.id).join(' − ')+' · '+rows[0][0]+' to '+rows.at(-1)[0]+' · '+unit;
    facts={'Latest':fmt(vals.at(-1)),'Window low':fmt(Math.min(...vals)),'Window high':fmt(Math.max(...vals)),'Observations':fmt(rows.length)};
    note=pair?'US 10-year less 2-year yields in basis points. Only common publication dates are used. A negative spread alone does not establish a recession.':'Published levels at their observed frequency. No missing periods filled.';
    $('[data-brief]').textContent=lenses[key]+' · '+fmt(vals.at(-1))+' '+unit+' on '+rows.at(-1)[0]+', compared with '+fmt(vals.at(-2))+' on '+rows.at(-2)[0]+'.';
    extra=meta.map(m=>/^https:\/\//.test(m.sourceUrl)?`<a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.id)} <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2 10 10 2M3 2h7v7"/></svg></a>`:'').join(' · ');
   }
   $('[data-source]').textContent=source;
   const axes=['Date',unit];
   present(output,result(facts,rows,axes,note,extra));
   data={study:key,meta,source,columns:axes,rows,method:note};
  }catch(e){if(token===revision)output.textContent='Unavailable · '+e.message}
 }
 host.addEventListener('change',e=>{
  if(output.contains(e.target))return;
  if(e.target===market)symbol.value=defaults[market.value][0];
  show();
 });
 symbol.onkeydown=e=>{if(e.key==='Enter')symbol.blur()};
 symbol.oninput=()=>{revision++;data=null;output.textContent='Press Enter to load this ticker.';$('[data-actions]').replaceChildren();$('[data-source]').textContent='';$('[data-brief]').textContent=''};
 host.onclick=e=>{
  if(data&&e.target.closest('[data-wb-export]'))download(data);
  if(e.target.closest('[data-related]')){
   const search=main.querySelector('#report-search');
   search.value=symbol.value.trim();search.dispatchEvent(new Event('input',{bubbles:true}));
   search.focus();search.scrollIntoView({block:'center'});
  }
 };
 show();
}
