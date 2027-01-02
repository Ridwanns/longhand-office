import {overviewPortfolioSummary,overviewReviewQueue,comparisonWindow} from './overview-data.js';
import {validateOverviewFeed,OVERVIEW_MARKETS,overviewSession} from './overview-contract.js';
import {synchronizedQuarterlyRegime} from './quarterly-regime.js';
import {readNativePrices,selectNativePrice} from './native-prices.js';
import {validatePublicQuote} from './public-quote-contract.js';
import {marketComparisonChart,bindMarketComparison} from './overview-chart.js';
import {SCHEDULE_WINDOWS,FEATURE_WINDOWS,scheduleRow,sparkGeometry,featureChart,shortDate,longDate,monthYear} from './overview-desk.js';
import {loadSheetData} from './sheet-host.js';
import {coverageNodes,consoleMapMarkup,tileBars,tileBarsSvg,sessionMatrix} from './overview-console.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numberFormats=new Map();
function num(x,d=2){
 if(!Number.isFinite(x))return 'Unavailable';
 if(!numberFormats.has(d))numberFormats.set(d,new Intl.NumberFormat('en-GB',{maximumFractionDigits:d,minimumFractionDigits:d}));
 return numberFormats.get(d).format(x);
}
const signed=(x,d=2)=>(x>0?'+':'')+num(x,d);
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const labelDate=x=>x?dateFormat.format(new Date(x.slice(0,10)+'T00:00:00Z')):'Date unavailable';
const intradayTime=q=>{try{return new Intl.DateTimeFormat('en-US',{timeZone:q.exchangeTimezoneName||'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'}).format(new Date(q.timestamp));}catch{return '';}};
let feedCache=null,feedPromise=null,mode='real',currencyChoice='',economy='USA',range=90,ticket=0,stopSizing,windowSessions=63,featureSessions=0,featured='macro:^GSPC';
const decimals=spec=>spec.category==='bonds'?2:0;
const pct=x=>Number.isFinite(x)?(x>0?'+':x<0?'\u2212':'')+num(Math.abs(x))+'%':'\u2014';
const tone=x=>x>0?'up':x<0?'dn':'flat';
const modeLabel=()=>mode==='real'?'Real':'Paper';
const groupRoute=()=>mode==='real'?'#portfolios/real':'#portfolios';
const tabs=(values,current,attr)=>values.map(([v,label])=>`<button type="button" ${attr}="${v}" aria-pressed="${String(v)===String(current)}">${label}</button>`).join('');
const section=(label,title,action)=>`<header class="command-section-head"><div><p class="eyebrow">${label}</p><h2>${title}</h2></div>${action||''}</header>`;
export function overviewAllocation(group,asOf){
 if(!group?.complete||!Number.isFinite(group.nav)||group.nav<=0)return '';
 const colors=['#81b7a2','#ce9d71','#8ea8cc','#b6a0c9','#c3b976','#7bb5bd'];
 const pieces=[...group.positions.map(p=>({name:p.symbol,value:p.marketValue})),{name:'Cash',value:group.cash}].filter(p=>Number.isFinite(p.value)&&p.value>0);
 if(!pieces.length)return '';
 let angle=-Math.PI/2;
 const slices=pieces.map((p,i)=>{const weight=p.value/group.nav,end=angle+weight*2*Math.PI,startX=120+102*Math.cos(angle),startY=120+102*Math.sin(angle),endX=120+102*Math.cos(end),endY=120+102*Math.sin(end),shape=weight>=1-1e-12?'<circle cx="120" cy="120" r="102"/>':`<path d="M120 120 L${startX} ${startY} A102 102 0 ${weight>0.5?1:0} 1 ${endX} ${endY} Z"/>`;angle=end;return `<g fill="${colors[i%colors.length]}"><title>${esc(p.name)}: ${num(weight*100)}%, ${num(p.value)} ${esc(group.currency)}</title>${shape}</g>`;}).join('');
 return `<section class="command-portfolio-pie" aria-label="Portfolio allocation"><div class="command-pie-visual"><svg viewBox="0 0 240 240" role="img" aria-label="Portfolio allocation in ${esc(group.currency)}, including cash"><title>Portfolio allocation · ${esc(group.currency)}</title>${slices}<circle class="command-pie-hole" cx="120" cy="120" r="70"/><text class="command-pie-label" x="120" y="108" text-anchor="middle">PORTFOLIO VALUE</text><text class="command-pie-total" x="120" y="135" text-anchor="middle">${num(group.nav)}</text><text class="command-pie-currency" x="120" y="154" text-anchor="middle">${esc(group.currency)}</text></svg></div><div class="command-pie-detail"><header><div><p class="eyebrow">YOUR ALLOCATION</p><h2>Portfolio composition</h2></div><a href="${groupRoute()}">View portfolio</a></header><ul>${pieces.map((p,i)=>`<li><svg class="command-pie-dot" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="${colors[i%colors.length]}"/></svg><strong>${esc(p.name)}</strong><span>${num(p.value)} <small>${esc(group.currency)}</small></span><b>${num(p.value/group.nav*100,1)}%</b></li>`).join('')}</ul><p class="command-pie-caption">${labelDate(asOf)} · Recorded values, including cash.</p></div></section>`;
}
export function commandCenterPage(asOf){return `<div class="command-center desk cc">
<div class="cc-grid">
<header class="cc-bar"><div class="cc-crumb"><span>Sheet 01</span><i aria-hidden="true">/</i><strong>Market overview</strong></div><span class="cc-chip"><b class="cc-live" aria-hidden="true"></b>Dated quotes</span><span class="cc-bar-date" data-cc-bar-date>${labelDate(asOf)}</span><button class="lh-explore" type="button">Explore ↓</button></header>
<section class="cc-panel cc-hero" aria-labelledby="cc-hero-title"><header class="command-heading desk-hero cc-hero-copy"><p class="desk-kicker" id="cc-hero-title"><span data-desk-close>${labelDate(asOf)}</span></p><h2 data-desk-headline>Global macro</h2></header>
<div class="cc-map">
<div class="cc-map-tools"><button type="button" data-open-globe disabled>Globe</button><label title="Indices by country"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg><select data-global-country aria-label="Indices by country"><option value="">Choose a country</option></select></label>
</div></div>
<div class="cc-map-key" hidden><strong data-global-name></strong><span class="cc-map-credit">Yahoo Finance · index points · may be delayed</span><button type="button" data-map-close aria-label="Close indices">×</button></div><div class="cc-index-tape" data-global-value aria-live="polite" hidden></div></section>
<section class="cc-tiles" aria-label="Headline markets" data-cc-tiles>${OVERVIEW_MARKETS.map(s=>`<article class="cc-panel cc-tile"><header><h2>${esc(s.label)}</h2></header><p class="cc-tile-last">—</p><p class="cc-tile-meta">Reading published closes…</p></article>`).join('')}</section>
<section class="desk-feature cc-panel" aria-labelledby="desk-feature-title"><div class="cc-feature-tools"><div class="desk-seg cc-switch" role="group" aria-label="Featured market">${tabs(OVERVIEW_MARKETS.map(s=>[s.category+':'+s.symbol,esc(s.label)]),featured,'data-desk-feature-key')}</div><p class="desk-dek" data-desk-dek>Reading published closes…</p></div><header class="desk-feature-head"><div class="desk-feature-title"><p class="desk-kicker" data-desk-feature-kicker>Featured · daily closes</p><h2 id="desk-feature-title" data-desk-feature-name>Market</h2></div><div class="desk-stat"><small>Last close</small><b data-desk-feature-last>—</b></div><div class="desk-stat"><small data-desk-feature-window-label>Change</small><b data-desk-feature-change>—</b></div><div class="desk-stat"><small>From window high</small><b data-desk-feature-high>—</b></div><div class="desk-seg" role="group" aria-label="Featured chart window">${tabs(FEATURE_WINDOWS,featureSessions,'data-desk-feature-window')}</div></header><div class="desk-feature-chart" data-desk-feature-chart></div><p class="desk-readout" data-desk-readout aria-live="polite">Point at the chart to read a date. Choose a market in the schedule to feature it here.</p></section>
<section class="cc-panel cc-matrix" aria-labelledby="cc-matrix-title" data-cc-matrix><header class="cc-panel-head"><p class="desk-kicker" id="cc-matrix-title">Market sessions</p><span class="cc-chip cc-chip-quiet" data-cc-matrix-range>—</span></header><div class="cc-matrix-body"><p class="command-empty">Reading published closes…</p></div></section>
<section class="desk-schedule cc-panel" aria-labelledby="desk-schedule-title"><header class="desk-schedule-head"><h2 class="desk-kicker" id="desk-schedule-title">Market schedule</h2><a class="desk-go" href="#data-sources">Sources · <span data-desk-data-date></span></a><div class="desk-seg" role="group" aria-label="Schedule window">${tabs(SCHEDULE_WINDOWS,windowSessions,'data-desk-window')}</div></header><div class="desk-table-wrap"><table class="desk-table"><thead><tr><th scope="col">Market</th><th scope="col">Last</th><th scope="col">1D</th><th scope="col" data-desk-window-label>${SCHEDULE_WINDOWS.find(w=>w[0]===windowSessions)[1]}</th><th scope="col" class="desk-spark-col">Daily closes</th><th scope="col" class="desk-range-col">52-wk range</th></tr></thead><tbody data-command-prices role="status"><tr><td colspan="6">Reading published prices…</td></tr></tbody></table></div><p class="desk-asof" data-desk-asof>Daily closes, completed sessions only. Not real time.</p></section>
<article class="desk-card cc-panel cc-rates" data-desk-rates><p class="desk-kicker">Rates · US Treasury par yields · <span data-desk-ust-date>—</span></p><h2 data-desk-ust-head>Reading the Treasury curve…</h2><div class="desk-spread"><b data-desk-spread>—</b><span>10-year minus 2-year</span></div><div class="desk-curve-box" data-desk-curve></div></article>
<article class="desk-card cc-panel cc-regime"><div class="desk-card-head"><p class="desk-kicker" data-desk-regime-kicker>Macro regime</p><div class="desk-seg" role="group" aria-label="Macro economy">${tabs([['IDN','Indonesia'],['USA','United States']],economy,'data-command-economy')}</div></div><div data-command-regime role="status"><p class="command-regime-reading">Reading comparable economic releases…</p></div><a class="desk-go" data-command-macro-link href="#macro">Open Macro</a></article>
<article class="desk-card cc-panel cc-vault-card"><p class="desk-kicker">Portfolios</p><h2 data-desk-vault-head>No portfolios yet</h2><div class="desk-vault-row"><div><p data-desk-vault-text>Add a paper or real portfolio to track returns and allocation.</p><a class="desk-go" data-desk-vault-link href="#portfolios">Record a portfolio</a></div></div></article>
<section class="command-panel command-markets cc-panel">${section('MARKET INTELLIGENCE','Price comparison','<a href="#markets">Markets <svg width="12" height="12" aria-hidden="true" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2 10 10 2M3 2h7v7"/></svg></a>')}<div class="command-comparison-heading"><span>Price return</span><div class="command-tabs" role="group" aria-label="Market comparison range">${tabs([[30,'1M'],[90,'3M'],[365,'1Y']],range,'data-command-range')}</div></div><div class="comparison-archive" hidden><span role="status"></span><button type="button" data-archive-toggle aria-expanded="false" aria-controls="comparison-plot">View history</button></div><div data-command-comparison id="comparison-plot"></div><div class="command-context-row" data-command-context></div></section>
<section class="command-portfolio desk-vault cc-panel" aria-labelledby="desk-vault-title"><header><div class="desk-vault-title"><p class="desk-kicker">Portfolios</p><h2 id="desk-vault-title">Your vault</h2></div><div class="command-tabs" role="group" aria-label="Portfolio group">${tabs([['real','Real'],['paper','Paper']],mode,'data-command-mode')}</div><label class="command-currency">Currency<select data-command-currency aria-label="Portfolio summary currency"><option>Not selected</option></select></label><span class="command-subtle">Recorded valuations · ${labelDate(asOf)}</span></header><div data-command-summary></div></section>
<section class="command-panel command-allocation-panel command-composition cc-panel"><div data-command-allocation></div></section><section class="command-panel command-risk cc-panel">${section('PORTFOLIO OVERSIGHT','Risk and decisions','<a href="#decisions">Journal</a>')}<div data-command-risk></div><div data-command-reviews></div></section>
</div>
<nav class="cc-bar-links" aria-label="Command Center shortcuts"><a class="desk-callout" href="#markets">Markets</a><a class="desk-callout" href="#quant">Research Lab</a><a class="desk-callout" href="#portfolios">Portfolios</a><a class="desk-callout" href="#records">Records</a></nav>
<footer class="command-footer"><p data-command-data-status role="status">Checking published observations…</p><nav aria-label="Workspace information"><a href="#data-sources">Data Sources</a><a href="#records">Records</a><a href="#about">About Longhand</a></nav></footer></div>`;}
function renderPrivate(root,data,asOf){
 const summary=overviewPortfolioSummary(data,asOf,mode),groups=summary.groups;
 if(!groups.some(g=>g.currency===currencyChoice))currencyChoice=groups.find(g=>g.currency==='IDR')?.currency||groups[0]?.currency||'';
 const group=groups.find(g=>g.currency===currencyChoice),select=root.querySelector('[data-command-currency]');select.innerHTML=groups.length?groups.map(g=>`<option value="${esc(g.currency)}" ${g.currency===currencyChoice?'selected':''}>${esc(g.currency)}</option>`).join(''):'<option value="">No portfolios</option>';select.disabled=groups.length<2;
 root.querySelectorAll('[data-command-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.commandMode===mode)));
 const reviews=overviewReviewQueue(data,asOf),due=reviews.filter(r=>r.due),largest=group?.largestPosition;
 // the preview's portfolio card: both groups counted, the selected group's value when it is complete
 const real=overviewPortfolioSummary(data,asOf,'real').groups.reduce((n,g)=>n+g.portfolioCount,0),paper=overviewPortfolioSummary(data,asOf,'paper').groups.reduce((n,g)=>n+g.portfolioCount,0),vaultHead=root.querySelector('[data-desk-vault-head]');
 if(vaultHead){const total=real+paper,text=root.querySelector('[data-desk-vault-text]'),link=root.querySelector('[data-desk-vault-link]');
  root.classList.toggle('no-vault',!total);
  if(!total){vaultHead.textContent='No portfolios yet';text.textContent='Add a paper or real portfolio to track returns and allocation.';link.textContent='Record a portfolio \u2192';link.href='#portfolios';}
  else{vaultHead.textContent=`${real} Real and ${paper} Paper portfolio${total===1?'':'s'} in the vault.`;text.textContent=group?.nav!==null&&group?.nav!==undefined?`${modeLabel()} NAV ${num(group.nav)} ${group.currency}; ${group.completeCount} of ${group.portfolioCount} fully valued. Groups and currencies are kept apart.`:'Value, P&L and allocation appear once every holding has a price and the cash balance is known.';link.textContent='Open portfolios \u2192';link.href=groupRoute();}}
 const item=(title,value,detail,extra='')=>`<article><h3>${title}</h3><strong ${extra}>${value}</strong><p>${detail}</p></article>`;
 const summaryArea=root.querySelector('[data-command-summary]');
 select.closest('label').hidden=!group;
 if(!group){
  summaryArea.innerHTML=`<p class="command-empty">No ${modeLabel()} records. <a href="${groupRoute()}">Add a ${modeLabel().toLowerCase()} portfolio</a></p>`;
 }else summaryArea.innerHTML='<div class="command-kpis">'+item(modeLabel()+' portfolio NAV',group?.nav!==null&&group?.nav!==undefined?`${num(group.nav)} <small>${esc(group.currency)}</small>`:'Needs valuation',`${group.completeCount} of ${group.portfolioCount} portfolios fully valued · ${labelDate(asOf)}`)+item('Unrealized P&L',group?.unrealizedPnl!==null&&group?.unrealizedPnl!==undefined?`${signed(group.unrealizedPnl)} <small>${esc(group.currency)}</small>`:'Not calculated',group?.unrealizedPnl!==null&&group?.unrealizedPnl!==undefined?'Open positions against recorded cost · '+esc(group.currency):'Requires complete prices and matching currency')+item('Largest holding',largest?`${num(largest.weight*100,1)}<small>% of NAV</small>`:'Not calculated',largest?esc(largest.symbol)+' of selected-currency NAV':group?.complete&&group.positionCount===0?'Cash only. No open holdings.':'Requires a fully valued portfolio')+item('Reviews due',String(due.length)+(due.length===1?' review':' reviews'),due.length?`<a href="${esc(due[0].href)}">${esc(due[0].title)}</a>`:'No overdue or due reviews')+'</div>'+(group?.incompleteCount?'<p class="command-inline-note">'+group.incompleteCount+' '+modeLabel()+' portfolio(s) need prices, matching currency or a known cash balance. Totals are withheld.</p>':'');
 root.querySelector('[data-command-allocation]').innerHTML=overviewAllocation(group,asOf)||'<h2>Portfolio composition</h2><p class="command-empty">'+(group?'Complete recorded prices and cash to see your allocation.':'Add '+modeLabel()+' records to see your allocation.')+' <a href="'+groupRoute()+'">Open portfolios</a></p>';
 root.querySelector('[data-command-risk]').innerHTML=!group?'':group.positions?.length&&group.nav!==null?'<div class="command-allocation"><h3>Recorded allocation <span>'+esc(group.currency)+'</span></h3><ul>'+[...group.positions].sort((a,b)=>b.weight-a.weight).slice(0,4).map(p=>'<li><span>'+esc(p.symbol)+'</span><meter min="0" max="1" value="'+p.weight+'" aria-label="'+esc(p.symbol)+' weight"></meter><strong>'+num(p.weight*100,1)+'%</strong></li>').join('')+'</ul><p>Weights include recorded cash in NAV. Historical risk studies are in <a href="#quant/section/research">Research Lab</a>.</p></div>':'<p class="command-empty">'+(group?.complete&&group.positionCount===0?'Cash only. No open holdings.':group?'Allocation is available after all holdings are valued.':'Add '+modeLabel()+' records to see your allocation.')+' <a href="'+groupRoute()+'">Open portfolios</a></p>';
 root.querySelector('[data-command-reviews]').innerHTML='<h3 class="command-small-heading">Next reviews</h3>'+(reviews.length?'<ul class="command-review-list">'+reviews.slice(0,3).map(r=>'<li><a href="'+esc(r.href)+'">'+esc(r.title)+'</a><span class="'+(r.due?'command-due':'')+'">'+(r.due?'Due ':'')+labelDate(r.reviewDate)+'</span></li>').join('')+'</ul>':'<p class="command-empty">No scheduled reviews. <a href="#decisions">Record a decision</a></p>');
}
// Published snapshots are immutable. A new quote object always gets a fresh
// exchange-clock check, while tiles and the matrix can share the same result.
const sessions=new WeakMap();
function sessionFor(quote){
 if(!quote)return overviewSession(quote);
 if(!sessions.has(quote))sessions.set(quote,overviewSession(quote));
 return sessions.get(quote);
}
function renderMarkets(root,quotes,quotesOnly=false){
 // Reading clientWidth inside a skipped content-visibility subtree forces
 // layout of every chart and country. Observe the plotting areas instead.
 const widths=root._chartWidths;
 const published=i=>feedCache.markets[i]?.quote,history=i=>published(i)?sessionFor(published(i)).history:[];
 // Periodic checks often return identical observations. Leave focused controls
 // and animated charts in place while still updating the separate check time.
 root.querySelector('[data-desk-asof]').textContent=`Published ${labelDate(feedCache.marketPublishedAt)}. Charts use completed sessions. “Last” may be intraday. Prices are delayed.`+(root._liveAt?` Last checked ${new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(root._liveAt)}.`:'');
 const signature=JSON.stringify(quotes.map(item=>{
  const q=item?.quote;
  return [q?.timestamp,q?.marketDate,q?.price,q?.priceKind,q?.change,item?.error,q&&Date.now()-Date.parse(q.timestamp)>7*86400000];
 }));
 if(quotesOnly&&root._quoteSignature===signature)return;
 root._quoteSignature=signature;
 root.querySelector('[data-desk-window-label]').textContent=SCHEDULE_WINDOWS.find(w=>w[0]===windowSessions)[1];
 root.querySelectorAll('[data-desk-window]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.deskWindow)===windowSessions)));
 const body=root.querySelector('[data-command-prices]');body.classList.toggle('desk-enter',!body.dataset.filled);body.dataset.filled='1';
 body.innerHTML=OVERVIEW_MARKETS.map((spec,i)=>{const item=quotes[i],q=item?.quote,key=spec.category+':'+spec.symbol,name=`<th scope="row"><a class="desk-market" href="${spec.route}">${esc(spec.label)}</a><span class="desk-unit">${esc(q?.unit||'')}</span></th>`;
  if(!q)return `<tr class="command-market-card desk-unavailable">${name}<td colspan="5">Unavailable</td></tr>`;
  const stale=Date.now()-Date.parse(q.timestamp)>7*86400000,session=sessionFor(q),row=scheduleRow(history(i),windowSessions),spark=row&&sparkGeometry(row.spark,120,32),d=decimals(spec);
  return `<tr class="command-market-card${key===featured?' is-featured':''}" data-desk-row="${key}">${name}<td class="desk-last-cell"><strong class="desk-last">${num(q.price,q.price>=1000?0:2)}</strong><time datetime="${esc(q.timestamp)}">${labelDate(q.marketDate||q.timestamp)}${session.intraday?' · '+esc(('Intraday '+intradayTime(q)).trim().replaceAll(' ',' ')):''}${item.error?' · Retained':''}${stale?' · Older observation':''}</time></td><td class="desk-chg ${q.change?tone(q.change.percent):''}">${q.change?`${pct(q.change.percent)}<small>vs ${shortDate(q.change.referenceDate)}</small>`:'<small>Change unavailable</small>'}</td><td class="desk-chg ${row?tone(row.windowChange):''}">${row?pct(row.windowChange)+(row.windowComplete?'':'<small>since '+shortDate(row.windowStart.date)+'</small>'):'—'}</td><td class="desk-spark-col">${spark?`<button type="button" class="desk-spark" data-desk-feature-key="${key}" aria-pressed="${key===featured}" aria-label="Feature ${esc(spec.label)}: closes ${longDate(row.windowStart.date)} to ${longDate(row.last.date)}"><svg viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true"><path class="desk-spark-line ${tone(row.windowChange)}" d="${spark.d}"/><circle class="desk-spark-dot ${tone(row.windowChange)}" cx="${spark.end.x}" cy="${spark.end.y.toFixed(1)}" r="2.4"/></svg></button>`:''}</td><td class="desk-range-col">${row?`<div class="desk-rbar" data-desk-position="${row.position.toFixed(4)}" title="Range of the last ${row.rangeSessions} completed sessions"><i></i></div><div class="desk-rlab"><span>${num(row.low.close,d)}</span><span>${num(row.high.close,d)}</span></div>`:''}</td></tr>`;}).join('');
 // CSP-safe positioning: the range marker is placed through the CSSOM, never an inline style attribute.
 root.querySelectorAll('[data-desk-position]').forEach(bar=>{bar.querySelector('i').style.left=`calc(${(Number(bar.dataset.deskPosition)*100).toFixed(1)}% - 1px)`;});
 const dates=OVERVIEW_MARKETS.map((_,i)=>history(i).at(-1)?.date).filter(Boolean).sort();
 const latest=dates.at(-1);
 root.querySelector('[data-desk-close]').textContent=latest?'Through '+labelDate(latest):'Unavailable';
 root.querySelector('[data-desk-data-date]').textContent=latest?labelDate(latest):'Unavailable';
 root.querySelector('[data-cc-bar-date]').textContent='Published '+labelDate(feedCache.marketPublishedAt);
 renderConsole(root,quotes,history);
 // A native quote does not change the completed sessions or the curve.
 if(quotesOnly){
  root.querySelectorAll('[data-focus-market]').forEach(tile=>tile.classList.toggle('is-selected',tile.dataset.focusMarket===featured));
  return;
 }
 renderFeature(root,widths.feature);
 // The comparison plots closes, so a bar still trading at retrieval is left out.
 const series=feedCache.markets.filter(m=>m.quote).map(m=>({
  key:m.category+':'+m.symbol,label:OVERVIEW_MARKETS.find(s=>s.category===m.category&&s.symbol===m.symbol).label,
  observations:sessionFor(m.quote).history
 }));
 const result=comparisonWindow(series,range);
 const target=root.querySelector('[data-command-comparison]');
 const archive=root.querySelector('.comparison-archive'),toggle=archive.querySelector('button');
 archive.hidden=!(result.available&&result.historical);
 if(archive.hidden)toggle.setAttribute('aria-expanded','false');
 const expanded=toggle.getAttribute('aria-expanded')==='true';
 if(!archive.hidden){
  const status=archive.querySelector('span');
  const message='Current comparison: Unavailable. Historical closes through '+labelDate(result.endDate).replaceAll(' ','\u00a0')+'.';
  if(status.textContent!==message)status.textContent=message;
  toggle.textContent=expanded?'Hide history':'View history';
 }
 target.hidden=!archive.hidden&&!expanded;
 if(target.hidden)target.replaceChildren();
 else if(result.available){
  target.innerHTML=marketComparisonChart(result,widths.comparison||widths.feature||900);
  bindMarketComparison(target,result);
 }else target.innerHTML='<p class="command-empty">Unavailable. '+esc(result.reason)+'</p>';
 root.querySelector('[data-command-context]').innerHTML=feedCache.context.filter(c=>!feedCache.yieldCurve||c.key!=='UST10Y').map(c=>'<a href="'+(c.key==='UST10Y'?'#market/bonds':'#market/macro/id/markets')+'"><span>'+esc(c.label)+'</span><strong>'+num(c.value,c.key==='USDIDR'?0:2)+' <small>'+esc(c.unit)+'</small></strong><time>'+labelDate(c.date)+'</time></a>').join('');
 root.querySelectorAll('[data-command-range]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.commandRange)===range)));
 renderRates(root,widths.rates);
}
function renderConsole(root,quotes,history){
 // Headline tiles: the latest source price, its session change and the last 32 completed closes as bars.
 const tiles=root.querySelector('[data-cc-tiles]');
 if(!tiles)return;
 OVERVIEW_MARKETS.forEach((spec,i)=>{const q=quotes[i]?.quote,head=`<header><h2><a href="${spec.route}">${esc(spec.label)}</a></h2>${q?`<span class="cc-unit">${esc(q.unit||'')}</span>`:''}</header>`;
  if(!q){
   tiles.children[i].outerHTML=`<article class="cc-panel cc-tile is-empty">${head}<p class="cc-tile-last">Unavailable</p><p class="cc-tile-meta">No published price.</p></article>`;
   return;
  }
  const session=sessionFor(q),chg=q.change?.percent;
  const previous=tiles.children[i];
  const stable=previous?.dataset.focusMarket===spec.category+':'+spec.symbol;
  const bars=stable?null:tileBars(history(i),32);
  const price=num(q.price,q.price>=1000?0:2);
  const date=q.marketDate||q.timestamp?.slice(0,10);
  const status=quotes[i].error?' · Retained':session.intraday?' · Intraday':'';
  const stamp=Date.now()-Date.parse(date)>7*864e5?labelDate:shortDate;
  const meta=`<b class="${Number.isFinite(chg)?tone(chg):'flat'}">${Number.isFinite(chg)?pct(chg):'Change unavailable'}</b> <span>${labelDate(q.marketDate||q.timestamp)}${q.priceKind==='source-snapshot'?' · '+esc(intradayTime(q)):''}</span>${quotes[i].error?' <span class="cc-intraday">Retained</span>':session.intraday?' <span class="cc-intraday">Intraday</span>':''}`;
  if(stable){
   previous.querySelector('.cc-tile-last').textContent=price;
   previous.querySelector('.cc-tile-meta').innerHTML=meta;
   return;
  }
  previous.outerHTML=`<article class="cc-panel cc-tile" data-focus-market="${spec.category}:${spec.symbol}">${head}<p class="cc-tile-last">${price}</p><p class="cc-tile-meta">${meta}</p>${bars?`<figure class="cc-tile-bars">${tileBarsSvg(bars)}<figcaption>${bars.bars.length} closes · ${shortDate(bars.first.date)} to ${shortDate(bars.last.date)}</figcaption></figure>`:''}</article>`;
 });
}
// The focus header, chart and session matrix all use the same completed history.
function renderFocus(root,spec,history,d){
 const row=scheduleRow(history,1);
 const dek=root.querySelector('[data-desk-dek]');
 dek.innerHTML=row?`<span>${esc(spec.label)} · ${longDate(row.last.date)}</span><b>${num(row.last.close,d)}</b> <strong class="${tone(row.windowChange)}">${pct(row.windowChange)} · 1D</strong>`:`${esc(spec.label)} · Unavailable`;
 root.querySelector('#cc-matrix-title').textContent=spec.label+' sessions';
 const box=root.querySelector('[data-cc-matrix] .cc-matrix-body'),m=sessionMatrix(history,64);if(!box)return;
 const range=root.querySelector('[data-cc-matrix-range]');
 if(!m){box.innerHTML='<p class="command-empty">Unavailable</p>';range.textContent='Unavailable';return;}
 range.textContent=`${shortDate(m.first.date)} to ${shortDate(m.last.date)}`;
 const filled=box.dataset.filled;box.dataset.filled='1';
  box.innerHTML=`<div class="cc-matrix-count"><strong>${m.up}<small>/${m.cells.length}</small></strong><span>sessions closed higher</span></div><div class="cc-matrix-grid${filled?'':' cc-enter'}" role="img" aria-label="${m.cells.length} ${esc(spec.label)} sessions from ${longDate(m.first.date)} to ${longDate(m.last.date)}: ${m.up} higher, ${m.down} lower, ${m.flat} unchanged">${m.cells.map(c=>`<i class="${c.move>0?'up':c.move<0?'dn':'flat'}" title="${longDate(c.date)} · ${num(c.close,d)} · ${pct(c.move)}"></i>`).join('')}</div><dl class="cc-matrix-facts"><div><dt>Closed lower</dt><dd>${m.down} sessions</dd></div><div><dt>Best session</dt><dd class="${tone(m.best.move)}">${pct(m.best.move)}<small>${shortDate(m.best.date)}</small></dd></div><div><dt>Worst session</dt><dd class="${tone(m.worst.move)}">${pct(m.worst.move)}<small>${shortDate(m.worst.date)}</small></dd></div></dl>`;
}
function renderFeature(root,width=root._chartWidths.feature){
 const target=root.querySelector('[data-desk-feature-chart]');if(!target||!feedCache)return;
 const index=Math.max(0,OVERVIEW_MARKETS.findIndex(s=>s.category+':'+s.symbol===featured)),spec=OVERVIEW_MARKETS[index],q=feedCache.markets[index]?.quote,d=decimals(spec);
 root.querySelectorAll('[data-desk-feature-window]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.deskFeatureWindow)===featureSessions)));
 root.querySelectorAll('[data-desk-feature-key]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.deskFeatureKey===featured)));
 root.querySelectorAll('[data-desk-row]').forEach(r=>r.classList.toggle('is-featured',r.dataset.deskRow===featured));
 root.querySelectorAll('[data-focus-market]').forEach(tile=>tile.classList.toggle('is-selected',tile.dataset.focusMarket===featured));
 root.querySelector('[data-desk-feature-name]').textContent=spec.label;
 const history=q?sessionFor(q).history:[];
 renderFocus(root,spec,history,d);
 root.querySelector('[data-desk-readout]').textContent='Point at the chart for the dated close.';
 const chart=q&&featureChart(history,featureSessions,width||900,{decimals:d,label:spec.label});
 const set=(k,v,cls)=>{const e=root.querySelector(`[data-desk-feature-${k}]`);e.textContent=v;if(cls!==undefined)e.className=cls;};
 if(!chart){
  target.innerHTML='<p class="command-empty">Unavailable</p>';
  for(const key of ['last','change','high'])set(key,'Unavailable','flat');
  set('kicker','Daily closes');set('window-label','Change');
  root.querySelector('[data-desk-readout]').textContent='';
  return;
 }
 target.innerHTML=chart.svg;
 set('kicker',`Featured · ${chart.points.length} daily closes · ${longDate(chart.first.date)} to ${longDate(chart.last.date)}`);
 set('last',num(chart.last.close,d));set('window-label',featureSessions?FEATURE_WINDOWS.find(w=>w[0]===featureSessions)[1]+' change':'Since '+monthYear(chart.first.date));
 set('change',pct(chart.change),tone(chart.change));set('high',num(chart.fromHigh,1)+'%',chart.fromHigh<0?'dn':'flat');
 const svg=target.querySelector('svg'),line=svg.querySelector('.desk-crosshair'),dot=svg.querySelector('.desk-crosshair-dot'),readout=root.querySelector('[data-desk-readout]'),c=chart.points;
 const read=e=>{const box=svg.getBoundingClientRect(),px=(e.clientX-box.left)/box.width*chart.W,i=Math.round(Math.min(1,Math.max(0,(px-chart.L)/(chart.R-chart.L)))*(c.length-1)),x=chart.X(i),y=chart.Y(c[i].close),peak=Math.max(...c.slice(0,i+1).map(r=>r.close));
  line.setAttribute('x1',x);line.setAttribute('x2',x);dot.setAttribute('cx',x);dot.setAttribute('cy',y);svg.classList.add('inspecting');
  readout.innerHTML=`<span>${longDate(c[i].date)}</span><span>close <b>${num(c[i].close,d)}</b></span><span>vs window start <b class="${tone(c[i].close/c[0].close-1)}">${pct((c[i].close/c[0].close-1)*100)}</b></span><span>from running high <b class="${c[i].close<peak?'dn':'flat'}">${num((c[i].close/peak-1)*100,1)}%</b></span>`;};
 svg.addEventListener('pointermove',read);svg.addEventListener('pointerdown',read);svg.addEventListener('pointerleave',()=>svg.classList.remove('inspecting'));
}
const MONTH_SHORT=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sept','Oct','Nov','Dec'];
const QUAD_TEXT={1:'growth up, inflation easing',2:'growth up, inflation rising',3:'growth down, inflation rising',4:'growth down, inflation easing'};
function renderMacro(root){
 root.querySelectorAll('[data-command-economy]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.commandEconomy===economy)));
 const readings=feedCache.macro.find(m=>m.country===economy).readings.map(r=>({...r,item:r.items.find(s=>s.latest&&!s.error)})),r=synchronizedQuarterlyRegime(readings),name=economy==='IDN'?'Indonesia':'United States',tag=economy==='IDN'?'ID':'US';
 root.querySelector('[data-desk-regime-kicker]').textContent='Macro regime · '+name+(r.available?' · matched quarter '+r.period:'');
 // the preview's rows: the national release series behind the regime (latest reported values, oldest first)
 const pick=k=>readings.find(x=>x.key===k)?.item,obs=(it,n)=>(it?.observations||[]).filter(o=>Number.isFinite(o.value)).slice(-n);
 const g=obs(pick('gdp'),3),c=obs(pick('inflation'),2),policy=pick('policy'),q=d=>'Q'+(Math.floor((Number(d.slice(5,7))-1)/3)+1),m=d=>MONTH_SHORT[Number(d.slice(5,7))-1];
 const cells=[[3,'growth down · inflation up'],[2,'growth up · inflation up'],[4,'growth down · inflation down'],[1,'growth up · inflation down']];
 root.querySelector('[data-command-regime]').innerHTML=`<h2>${r.available?(r.quad?`Quad ${r.quad}: ${QUAD_TEXT[r.quad]}.`:'On an axis: one rate is unchanged.'):'No comparable quarter yet.'}</h2><div class="desk-quad">${cells.map(([n,t])=>`<div class="${r.available&&r.quad===n?'on':''}"><b>QUAD ${n}${r.available&&r.quad===n?' · '+tag:''}</b>${t}</div>`).join('')}</div><div class="desk-gdp command-regime-reading">${g.length?`<div><small>GDP ${g.map(o=>q(o.date)).join(' → ')}</small><strong>${g.map((o,i)=>i===g.length-1&&g.length>1?`<span class="${o.value>=g.at(-2).value?'up':'dn'}">${num(o.value)}%</span>`:num(o.value)+(i===g.length-1?'%':'')).join(' → ')}</strong></div>`:''}${c.length?`<div><small>CPI ${c.map(o=>m(o.date)).join(' → ')}</small><strong>${c.map((o,i)=>num(o.value)+(i===c.length-1?'%':'')).join(' → ')}</strong></div>`:''}${policy?.latest&&Number.isFinite(policy.latest.value)?`<div><small>${economy==='IDN'?'BI rate':'Policy rate'}</small><strong>${num(policy.latest.value)}%</strong></div>`:''}</div>${r.available?'':'<p class="command-empty">'+esc(r.reason)+'</p>'}`;
}
// the preview's rates card: a sentence for the curve's shape, the 10Y - 2Y spread and the curve, tenors spaced by square root of years
function renderRates(root,width){
 const c=feedCache.yieldCurve,box=root.querySelector('[data-desk-curve]');if(!box)return;
 if(!c){root.querySelector('[data-desk-ust-head]').textContent='The Treasury curve is unavailable.';box.innerHTML='';return;}
 const pts=c.points.filter(p=>Number.isFinite(p.value)),at=y=>pts.find(p=>p.years===y)?.value,sp=c.spreadBp;
 root.querySelector('[data-desk-ust-date]').textContent=labelDate(c.date);
 root.querySelector('[data-desk-ust-head]').textContent=!Number.isFinite(sp)?'Not every tenor is published for this date.':sp>0?(at(30)!=null&&at(20)!=null&&at(30)<at(20)?'Upward sloping to 20 years, slightly lower at 30.':'The curve is upward sloping beyond two years.'):sp<0?'The 2-to-10-year curve is inverted.':'The 2-to-10-year curve is flat.';
 const spread=root.querySelector('[data-desk-spread]');spread.textContent=Number.isFinite(sp)?(sp>0?'+':sp<0?'−':'')+Math.abs(sp)+' bp':'—';spread.className=sp>=0?'up':'dn';
 if(pts.length<2){box.innerHTML='';return;}
 const W=Math.max(260,Math.round(width||520)),H=190,vals=pts.map(p=>p.value),mn=Math.floor((Math.min(...vals)-.15)*10)/10,mx=Math.ceil((Math.max(...vals)+.15)*10)/10,X=y=>44+Math.sqrt(y/30)*(W-70),Y=v=>160-(v-mn)/(mx-mn)*140,ticks=[0,1,2].map(i=>Math.round((mn+(mx-mn)*(i+.5)/3)*10)/10);
 box.innerHTML=`<svg class="desk-curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="US Treasury par yield curve on ${labelDate(c.date)}"><g class="desk-curve-axis">${ticks.map(v=>`<line x1="44" x2="${W-10}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="0" y="${(Y(v)+3).toFixed(1)}">${v.toFixed(1)}%</text>`).join('')}</g><path class="desk-curve-line" d="${pts.map((p,i)=>(i?'L':'M')+X(p.years).toFixed(1)+' '+Y(p.value).toFixed(1)).join('')}"/>${pts.map(p=>`<circle cx="${X(p.years).toFixed(1)}" cy="${Y(p.value).toFixed(1)}" r="3.5"/><text class="desk-curve-value" x="${X(p.years).toFixed(1)}" y="${(Y(p.value)-10).toFixed(1)}" text-anchor="middle">${p.value.toFixed(2)}</text><text class="desk-tenor" x="${X(p.years).toFixed(1)}" y="184" text-anchor="middle">${p.years}Y</text>`).join('')}<text x="${W-10}" y="14" text-anchor="end">tenor axis: square root of years</text></svg>`;
}

async function readFeed(){if(feedCache)return feedCache;if(!feedPromise)feedPromise=(async()=>{const response=await fetch(new URL('./data/overview.json',import.meta.url),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Overview publication unavailable.');const text=await response.text();if(text.length>1200000)throw Error('Overview publication exceeds limit.');return feedCache=validateOverviewFeed(JSON.parse(text));})().finally(()=>{feedPromise=null;});return feedPromise;}
// Local edition only: while the Overview is open and visible, the four headline prices are re-read every minute through
// the local server's own source read (/api/market/category/price). A quote replaces the shown one only when its source
// time is newer (selectNativePrice), and every quote is validated first. Charts keep plotting completed closes only.
// Pages rechecks validated price buckets. A check never changes a source timestamp.
export const LIVE_PRICE_MS=60000;
const localEdition=()=>typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname)&&['4173','4174'].includes(location.port);
let stopLive=null;
export async function readLiveQuote(market,{fetcher=fetch}={}){
 const r=await fetcher('/api/market/category/price?category='+encodeURIComponent(market.category)+'&symbol='+encodeURIComponent(market.symbol),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Live source read unavailable (HTTP '+r.status+').');
 const quote=await r.json();validatePublicQuote(quote,market.category,market.symbol,quote.retrievedAt);
 return {generatedAt:quote.retrievedAt,quotes:{[market.category+':'+market.symbol]:{quote}}};
}
function startLivePrices(root,own){
 stopLive?.();
 let busy=false;
 const tick=async()=>{
  if(!root.isConnected||own!==ticket){stop();return;}
  if(document.hidden||busy||!feedCache)return;busy=true;
  try{
   const current=root._quotes||feedCache.markets;
   const next=await Promise.all(feedCache.markets.map(async(m,i)=>{try{return selectNativePrice(current[i],localEdition()?await readLiveQuote(m):await readNativePrices(m.category,m.symbol,true),m.category,m.symbol).item;}catch{return current[i];}}));
   if(root.isConnected&&own===ticket){root._quotes=next;root._liveAt=Date.now();renderMarkets(root,next,true);}
  }finally{busy=false;}
 };
 const onVisible=()=>{if(!document.hidden)tick();};
 const timer=setInterval(tick,LIVE_PRICE_MS);document.addEventListener('visibilitychange',onVisible);
 const stop=()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);if(stopLive===stop)stopLive=null;};
 stopLive=stop;if(localEdition())tick();
}
// Do not retain charts, timers or a detached world map until the next minute.
let stopCoverage=null;
export function releaseCommandCenter(){
 ++ticket;
 stopSizing?.();stopSizing=null;
 stopLive?.();stopCoverage?.();stopCoverage=null;
}
export async function mountCommandCenter(data,asOf){
 const root=document.querySelector('.command-center');if(!root)return;const own=++ticket;
 stopSizing?.();
 const widths=root._chartWidths={};
 const panels=new Map([
  [root.querySelector('[data-desk-feature-chart]'),'feature'],
  [root.querySelector('[data-command-comparison]'),'comparison'],
  [root.querySelector('[data-desk-curve]'),'rates']
 ]);
 let resizeFrame;
 const sizing=new ResizeObserver(entries=>{
  if(!root.isConnected){sizing.disconnect();return}
  let changed=false;
  for(const entry of entries){
   const key=panels.get(entry.target),width=Math.round(entry.contentRect.width);
   if(width>0&&widths[key]!==width){widths[key]=width;changed=true}
  }
  if(!changed||!root._quoteSignature)return;
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(()=>{
   if(root.isConnected&&own===ticket&&feedCache)renderMarkets(root,root._quotes||feedCache.markets);
  });
 });
 for(const area of panels.keys())if(area)sizing.observe(area);
 stopSizing=()=>{sizing.disconnect();cancelAnimationFrame(resizeFrame);};
 renderPrivate(root,data,asOf);
 // A cached feed and the country list often resolve in the same frame.
 // Give each batch its own paint, including construction of the atlas SVG.
 // Keep the base map independent of the availability of country data.
 let paint=Promise.resolve();
 // Do not start the next below-the-fold chart in the same rendering
 // interval as a visible update. Busy pages still make bounded progress.
 const afterPaint=()=>paint=paint.then(()=>document.hidden||!root.isConnected||own!==ticket?
  undefined:new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(typeof requestIdleCallback==='function')requestIdleCallback(resolve,{timeout:100});
   else setTimeout(resolve,0);
  }))));
 afterPaint().then(()=>{
  if(root.isConnected&&own===ticket)root.querySelector('.cc-map').insertAdjacentHTML('afterbegin',consoleMapMarkup());
 });
 loadSheetData(['countries']).then(async()=>{
  await afterPaint();
  if(root.isConnected&&own===ticket)showCoverage(root,window.COUNTRIES);
 }).catch(()=>{ /* The GDP readout stays unavailable independently of market quotes. */ });
 root.querySelector('.cc-switch').addEventListener('keydown',event=>{
  const buttons=[...event.currentTarget.querySelectorAll('button')];
  const i=buttons.indexOf(event.target);
  if(i<0||!feedCache)return;
  const next={ArrowLeft:(i+buttons.length-1)%buttons.length,ArrowRight:(i+1)%buttons.length,Home:0,End:buttons.length-1}[event.key];
  if(!buttons[next])return;
  event.preventDefault();buttons[next].focus();buttons[next].click();
 });
 root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-command-mode')){mode=b.dataset.commandMode;currencyChoice='';renderPrivate(root,data,asOf);}if(b.hasAttribute('data-command-economy')&&feedCache){economy=b.dataset.commandEconomy;renderMacro(root);}if(b.hasAttribute('data-archive-toggle')&&feedCache){
   b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));
   renderMarkets(root,root._quotes||feedCache.markets);
  }if(b.hasAttribute('data-command-range')&&feedCache){range=Number(b.dataset.commandRange);renderMarkets(root,root._quotes||feedCache.markets);}if(b.hasAttribute('data-desk-window')&&feedCache){windowSessions=Number(b.dataset.deskWindow);renderMarkets(root,root._quotes||feedCache.markets);}if(b.hasAttribute('data-desk-feature-window')&&feedCache){featureSessions=Number(b.dataset.deskFeatureWindow);renderFeature(root);}if(b.hasAttribute('data-desk-feature-key')&&feedCache){featured=b.dataset.deskFeatureKey;renderFeature(root);}});
 root.addEventListener('click',e=>{const row=e.target.closest('[data-desk-row]');if(!row||e.target.closest('a,button')||!feedCache)return;featured=row.dataset.deskRow;renderFeature(root);});
 root.querySelector('[data-command-currency]').addEventListener('change',e=>{currencyChoice=e.target.value;renderPrivate(root,data,asOf);});
 try{await readFeed();
  await afterPaint();
  if(!root.isConnected||own!==ticket)return;renderMarkets(root,feedCache.markets);
  if(!document.hidden)await afterPaint();
  if(!root.isConnected||own!==ticket)return;
  renderMacro(root);root.querySelector('[data-command-data-status]').textContent='Dated source snapshots. Market publication '+labelDate(feedCache.marketPublishedAt)+'.';
  const quotes=await Promise.all(feedCache.markets.map(async m=>selectNativePrice(m,await readNativePrices(m.category,m.symbol),m.category,m.symbol).item));if(root.isConnected&&own===ticket){root._quotes=quotes;if(quotes.some((q,i)=>q!==feedCache.markets[i]))renderMarkets(root,quotes,true);startLivePrices(root,own);}
 }catch{if(!root.isConnected)return;root.querySelectorAll('[data-desk-dek],[data-desk-feature-last],[data-desk-feature-change],[data-desk-feature-high],.cc-tile-last,[data-cc-matrix-range]').forEach(e=>e.textContent='Unavailable');root.querySelectorAll('.cc-tile .cc-tile-meta').forEach(e=>{e.textContent='Publication unavailable.';});root.querySelector('[data-cc-matrix] .cc-matrix-body').innerHTML='<p class="command-empty">Unavailable</p>';root.querySelector('[data-command-prices]').innerHTML='<p class="command-empty">Published market data unavailable. <a href="#market/us">Open Markets</a></p>';root.querySelector('[data-command-regime]').textContent='Macro publication unavailable. No regime inferred.';root.querySelector('[data-command-data-status]').textContent='Source publication could not be loaded. Your records remain available.';}
}

function showCoverage(root,countries){
 const nodes=coverageNodes(countries);
 if(!nodes.length)return;
 const layer=root.querySelector('[data-global-dots]'),select=root.querySelector('[data-global-country]'),output=root.querySelector('[data-global-value]');
 const byId=new Map(nodes.map(n=>[n.id,n]));
 const routes=[['GBR','DEU','IND','CHN','JPN','CAN','USA','MEX'],['ZAF','IND','IDN','AUS','NZL','CHL','BRA'],['IDN','KOR','JPN'],['USA','COL','BRA']];
 const links=routes.flatMap(route=>route.slice(1).map((id,i)=>{
  const a=byId.get(route[i]),b=byId.get(id);
  if(!a||!b||Math.abs(a.x-b.x)>440)return '';
  const lift=Math.min(70,Math.abs(a.x-b.x)*.3);
  const d=`M${a.x} ${a.y} Q${(a.x+b.x)/2} ${Math.min(a.y,b.y)-lift} ${b.x} ${b.y}`;
  return `<g><path d="${d}"/><path class="cc-trace" aria-hidden="true" pathLength="1" d="${d}"/></g>`;
 }));
 const key=root.querySelector('.cc-map-key'),name=key.querySelector('[data-global-name]');
 const land=new Map([...root.querySelectorAll('.cc-land[id]')].map(path=>[path.id.slice(8),path]));
 const targets=nodes.filter(n=>land.get(n.id)).map(n=>`<use href="#cc-land-${n.id}" transform="translate(${n.x<500?-500:500} 0)" data-economy="${n.id}"/>`);
 layer.innerHTML=targets.join('')+links.join('')+nodes.map(n=>`<circle cx="${n.x}" cy="${n.y}" r="4" data-country="${n.id}"><title>${esc(n.name)}</title></circle>`).join('');
 select.replaceChildren(new Option('World',''),...nodes.map(n=>new Option(n.name,n.id)));
 let rows=[];
 let globe,loadingGlobe=false;
 for(const button of root.querySelectorAll('[data-open-globe]')){
  button.disabled=false;
  button.onclick=async()=>{
   if(loadingGlobe||globe?.open)return;
   loadingGlobe=true;
   try{
    const {openGlobe}=await import('./office-globe.js');
    if(root.isConnected)globe=openGlobe(root,nodes,select.value,rows,id=>choose(id));
   }catch{
    button.textContent='Globe unavailable';
   }finally{loadingGlobe=false;}
  };
 }
 function choose(id,interactive=true){
  const n=byId.get(id);
  key.hidden=output.hidden=!n;
  const previous=layer.querySelector('circle.active');
  if(previous)land.get(previous.dataset.country)?.setAttribute('fill','url(#cc-dot)');
  if(!n){
   previous?.classList.remove('active');
   select.value='';
   output.replaceChildren();
   return;
  }
  name.textContent=n.name;
  land.get(id)?.setAttribute('fill','url(#cc-dot-hi)');
  output.classList.toggle('cc-reveal',interactive);
  select.value=id;
  const selected=rows.filter(row=>row.country===id);
  output.innerHTML=selected.map(row=>`<div><a href="https://finance.yahoo.com/quote/${encodeURIComponent(row.symbol)}/" target="_blank" rel="noopener noreferrer">${esc(row.name)}</a><strong>${num(row.price,2)}</strong><small title="${esc(row.observedAt)}">${labelDate(row.date)}${row.retained?' · retained':''}</small></div>`).join('')||'Unavailable';
  for(const dot of layer.querySelectorAll('circle'))dot.classList.toggle('active',dot.dataset.country===id);
 }
 // Hover previews a country without replacing the pinned selection or its quotes.
 let preview;
 const hint=document.createElement('span');
 hint.className='cc-country-hint';
 hint.hidden=true;
 hint.setAttribute('aria-hidden','true');
 root.querySelector('.cc-map-tools').prepend(hint);
 function peek(id){
  if(preview===id)return;
  land.get(preview)?.classList.remove('cc-preview');
  preview=id;
  const node=byId.get(id);
  hint.hidden=!node;
  if(node){
   hint.textContent=node.name;
   land.get(id)?.classList.add('cc-preview');
  }
 }
 layer.onpointerover=e=>{
  if(e.pointerType==='mouse')peek(e.target.dataset.country||e.target.dataset.economy);
 };
 layer.onpointerleave=()=>peek();
 select.onchange=()=>choose(select.value);
 layer.onclick=e=>{
  peek();
  const id=e.target.dataset.country||e.target.dataset.economy;
  if(id)choose(id===select.value?'':id);
 };
 const close=()=>{choose('');select.focus({preventScroll:true});};
 key.querySelector('[data-map-close]').onclick=close;
 root.querySelector('.cc-hero').onkeydown=e=>{if(e.key==='Escape'&&select.value)close()};
 let pending=false;
 async function refresh(){
  if(!root.isConnected){clearInterval(timer);document.removeEventListener('visibilitychange',refresh);return;}
  if(document.hidden||pending)return;
  pending=true;
  try{
   const response=await fetch(new URL('./data/world-indices.json',import.meta.url),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(27000)});
   if(!response.ok)throw Error('Publication unavailable');
   const data=await response.json();
   if(!Array.isArray(data)||data.length>200)throw Error('Invalid index data');
   const valid=data.filter(r=>r&&byId.has(r.country)&&typeof r.name==='string'&&/^[A-Z0-9.^]+$/.test(r.symbol)&&
    Number.isFinite(r.price)&&r.price>0&&/^\d{4}-\d\d-\d\d$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&
    Date.parse(r.observedAt)<=Date.parse(r.checkedAt)+300000&&Date.parse(r.checkedAt)<=Date.now()+300000);
   const next=new Map(rows.map(r=>[r.symbol,{...r,retained:true}]));
   for(const r of valid)if(!next.has(r.symbol)||r.observedAt>=next.get(r.symbol).observedAt)next.set(r.symbol,r);
   rows=[...next.values()];
  }catch{rows=rows.map(r=>({...r,retained:true}));}
  finally{pending=false;}
  if(root.isConnected){
   globe?.refresh(rows);
   for(const dot of layer.querySelectorAll('circle'))dot.classList.toggle('no-index',!rows.some(r=>r.country===dot.dataset.country));
   if(select.value)choose(select.value,false);
  }
 }
 const timer=setInterval(refresh,60000);
 stopCoverage=()=>{globe?.close();clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
 document.addEventListener('visibilitychange',refresh);
 refresh();
}
