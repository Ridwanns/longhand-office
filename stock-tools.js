// The report is computed in the cloud. Filtering never changes a stock's peers.
export const desks={
 overview:{name:'Overview',sort:'spread',icon:'M3 18V6M3 18H21M6 14l4-4 4 2 6-7'},
 scorecard:{name:'Stock Scorecard',sort:'score',icon:'M4 5h16v14H4zM8 9h8M8 12h5M8 15h3'},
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
function activityCard(c,r){
 const a=r.activity;
 if(!a)return '<p class="tool-warning">Four matched closes and a reported three-month average share volume are required.</p>';
 const [relative,up,motion,volume]=a.ranks;
 return `<div class="tool-panel score-grid activity-grid">
  <div class="ratings">${dial('Activity rank',a.points,'0–100 · 3 sessions · 4 factors')}<div class="activity-days"><strong>${a.up} of 3</strong><small>Sessions up</small></div></div>
  <div class="factors">
   ${meter('Relative return',relative,val(a.relative,' pp')+' vs index')}
   ${meter('Up sessions',up,a.up+' of 3 above prior close')}
   ${meter('Daily movement',motion,pct(a.motion)+' avg absolute move')}
   ${meter('Share volume',volume,number(a.volume)+' per day · 3 months')}
  </div></div>
  <div class="financial-note"><span>Trading data only · ${number(c.activity.complete)} of ${number(c.rows.length)} ranked</span><span>${a.motion===0?'Flat closes · no price movement':'Higher ranks reflect stronger moves or more trading.'}</span></div>
  <details class="tool-method"><summary>How market activity is ranked</summary>
   <p>This separate rank uses trading data. It does not measure profitability, valuation or expected returns. ${ranking}</p>
   <p>Each rank contributes 25%. The first three use the latest four matched adjusted closes to calculate the three-session return minus the index return, the number of positive daily moves and the average size of daily moves in either direction. A sharp fall can raise the movement rank.</p>
   <p>The last rank compares average daily shares traded over three months from the Yahoo screener, retrieved ${new Date(a.at).toISOString().slice(0,10)}. Share counts depend on the share price and units. A reported zero is included. Missing history or volume leaves the rank blank.</p>
  </details>`;
}
function checkActivity(c,publishedAt){
 if(!c.activity)return;
 let complete=0;
 for(const r of c.rows){
  const a=r.activity;if(a===null)continue;
  if(!a||!finite(a.relative)||!Number.isInteger(a.up)||a.up<0||a.up>3||r.path.length<4||
   !finite(a.motion)||a.motion<0||!finite(a.volume)||a.volume<0||!(Date.parse(a.at)<=Date.parse(publishedAt)+300000)||
   !Array.isArray(a.ranks)||a.ranks.length!==4||!a.ranks.every(score)||!score(a.points)||!agrees(a.points,...a.ranks))throw Error('Invalid activity inputs.');
  if(finite(a.points))complete++;
 }
 if(c.activity.version!==1||c.activity.complete!==complete)throw Error('Incorrect activity coverage.');
}

function checkFinancials(c){
 const a=c.financials,counts={checked:c.rows.length,statements:0,retained:0,empty:0,pending:0,failed:0,conflict:0,yields:0,equity:0,assets:0};
 if(a.reviewed!==undefined)counts.reviewed=0;
 const full=[0,0,0],reasons={earnings:0,currency:0,loss:0,book:0,close:0,ready:0};
 const positive=x=>finite(x)&&x>0,near=(x,y)=>finite(x)&&Math.abs(x-y)<1e-6+Math.abs(y)*1e-14;
 if(a?.version!==1||a.full?.length!==3)throw Error('Unknown financial coverage.');
 for(const r of c.rows){
  const f=r.finance,s=f?.statement;
  if(!f||!Object.hasOwn(reasons,f.reason)||!['screen','collected','retained','empty','pending','failed','conflict'].includes(f.status)||
     !score(r.yieldRank)||!score(r.profitRank)||![null,'book','equity','assets'].includes(f.basis)||
     ![f.yield,f.quality].every(x=>x===null||finite(x))||(finite(r.yieldRank)&&!finite(f.yield))||
     (finite(r.profitRank)&&!finite(f.quality))||!!s!==['collected','retained'].includes(f.status))throw Error('Invalid financial evidence.');
  if(f.review){
   counts.reviewed++;
   if(!s&&(f.yield!==null||f.quality!==null))throw Error('Unconfirmed extreme value.');
  }
  if(s){
   if(s.origin!==undefined&&!(s.origin==='annual'||s.origin==='idx'&&c.market==='IDX'||s.origin==='sec'&&c.market==='US'&&
    /^\d{10}$/.test(s.cik)&&/^\d{10}-\d{2}-\d{6}$/.test(s.accn)&&/^\d{4}-\d{2}-\d{2}$/.test(s.filed)))throw Error('Invalid secondary source.');
   if(s.market!==c.market||s.symbol!==r.ticker+(c.market==='IDX'?'.JK':'')||!/^[A-Z]{3}$/.test(s.currency)||
     !/^\d{4}-\d{2}-\d{2}$/.test(s.end)||s.end>c.breadth.date||!(Date.parse(s.at)<=Date.now()+300000)||
     !finite(s.equity)||!positive(s.assets)||!finite(s.income)||s.equity>s.assets||
     f.basis!==(s.equity>0?'equity':'assets')||!near(f.quality,100*s.income/(s.equity>0?s.equity:s.assets)))throw Error('Invalid financial statement.');
   if(f.yield!==null&&(!positive(f.cap)||(s.currency!==c.currency
     ?!positive(f.fx?.from)||!positive(f.fx?.to):f.fx!==undefined)||
     !near(f.yield,100*(s.income*(f.fx?f.fx.to/f.fx.from:1)/f.cap))))throw Error('Invalid statement yield.');
   counts.statements++;
  }else{
   if(f.status==='empty'&&!finite(Date.parse(f.checked))||f.basis!==(r.profit&&!f.review?'book':null)||f.quality!==(f.review?null:r.profit?.ratio??null)||
     (f.yield!==null&&(!positive(f.price)||!finite(r.profit?.eps??f.eps)||!near(f.yield,100*((r.profit?.eps??f.eps)/f.price)))))throw Error('Invalid per-share yield.');
  }
  reasons[f.reason]++;
  if(Object.hasOwn(counts,f.status))counts[f.status]++;
  if(finite(r.yieldRank))counts.yields++;
  if(finite(r.profitRank))counts[f.basis==='assets'?'assets':'equity']++;
  r.windows.forEach((w,i)=>{
   if(!w)return;
   if(!score(w.expanded)||!agrees(w.expanded,w.momentum,w.stability,r.yieldRank,r.profitRank))throw Error('Incorrect expanded score.');
   if(finite(w.expanded))full[i]++;
  });
 }
 if(full.some((v,i)=>v!==a.full[i])||Object.keys(counts).some(k=>a[k]!==counts[k])||
    Object.keys(reasons).some(k=>a.reasons?.[k]!==reasons[k]))throw Error('Incorrect financial coverage.');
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
 if(c.financials)checkFinancials(c);
 checkActivity(c,publishedAt);
}

const filters={
 activity:[['active','Activity rank ≥ 75',(_,r)=>r.activity?.points>=75],['rising','Up all 3 days',(_,r)=>r.activity?.up===3],['flat','Flat closes',(_,r)=>r.activity?.motion===0]],
 expanded:[['full','Four factors',w=>finite(w?.expanded)],['added','Newly covered',w=>finite(w?.expanded)&&!finite(w?.score)],
  ['statements','Statements',(_,r)=>!!r.finance.statement],['secondary','Other sources',(_,r)=>!!(r.finance.statement?.origin||r.finance.fx?.source)],['partial','Missing factors',w=>!finite(w?.expanded)]],
 scorecard:[['full','Four factors',w=>finite(w?.score)],['partial','Missing factors',w=>!finite(w?.score)]],
 breakouts:[['high','New highs',w=>w?.signal===1],['low','New lows',w=>w?.signal===-1],
  ['up','Turned up',w=>w?.turn===1],['down','Turned down',w=>w?.turn===-1]],
 risk:[['elevated','Risk rank ≥ 75',w=>w?.risk>=75],['drawdown','Off peak ≥ 10%',w=>w?.dd>=10],
  ['quiet','Risk rank ≤ 25',w=>finite(w?.risk)&&w.risk<=25],['missing','Unranked',w=>!finite(w?.risk)]]
};
export function narrow(rows,desk,filter,i){
 const choice=filters[desk]?.find(([id])=>id===filter);
 return choice?rows.filter(r=>choice[2](r.windows[i],r)):rows;
}
export function filterBar(c,desk,filter,i){
 if(desk==='overview')return '';
 const options=[['all','All stocks'],...filters[desk]];
 return options.map(([id,name])=>`<button type="button" data-focus="${id}" aria-pressed="${filter===id}">${name} <span>${number(narrow(c.rows,desk,id,i).length)}</span></button>`).join('');
}
export const columns={
 activity:[['relative','Vs index'],['up','Up days'],['points','Average rank'],['motion','Avg move'],['volume','Avg shares']],
 expanded:[['momentum','Vs index'],['stability','Daily vol.'],['expanded','Average rank'],['yieldRank','Earnings yield'],['profitRank','Profitability']],
 scorecard:[['momentum','Vs index'],['stability','Daily vol.'],['score','Average rank'],['value','Trailing P/E'],['quality','EPS / book']],
 breakouts:[['turn','Turn'],['return','Return'],['signal','Breakout'],['toHigh','vs high'],['toLow','vs low']],
 risk:[['vol','Daily vol.'],['downside','Downside'],['risk','Risk rank'],['dd','Off peak'],['maxDD','Max drawdown'],['worst','Worst day']]
};
const rankLabel=v=>finite(v)?'Peer rank '+point(v)+' / 100':'Peer rank unavailable';
const day=iso=>iso?new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'date unavailable';
const observed=(value,fallback='Unavailable')=>value||fallback;
export function cells(desk,r,i){
 if(desk==='activity'){
  const a=r.activity;
  return `<td>${val(a?.relative,' pp')}<small>${rankLabel(a?.ranks?.[0])}</small></td><td>${a?a.up+'/3':'—'}<small>${rankLabel(a?.ranks?.[1])}</small></td><td>${point(a?.points)}<small>0–100 average</small></td><td>${pct(a?.motion)}<small>${rankLabel(a?.ranks?.[2])}</small></td><td>${a?number(a.volume):'—'}<small>${rankLabel(a?.ranks?.[3])}</small></td>`;
 }
 const w=r.windows[i],spread=r.returns[i]?.[1];
 if(desk==='expanded')return `<td>${finite(spread)?val(spread,' pp'):'—'}<small>${rankLabel(w?.momentum)}</small></td><td>${pct(w?.vol)}<small>${rankLabel(w?.stability)}</small></td><td>${point(w?.expanded)}<small>0–100 average</small></td><td>${finite(r.finance?.yield)?pct(r.finance.yield):'—'}<small>${rankLabel(r.yieldRank)}</small></td><td>${finite(r.finance?.quality)?pct(r.finance.quality):'—'}<small>${rankLabel(r.profitRank)}</small></td>`;
 if(desk==='scorecard')return `<td>${finite(spread)?val(spread,' pp'):'—'}<small>${rankLabel(w?.momentum)}</small></td><td>${pct(w?.vol)}<small>${rankLabel(w?.stability)}</small></td><td>${point(w?.score)}<small>0–100 average</small></td><td>${r.pe?(r.pe<.05?'&lt;0.1':val(r.pe))+'×':'—'}<small>${rankLabel(r.value)}</small></td><td>${r.profit?pct(r.profit.ratio):'—'}<small>${rankLabel(r.quality)}</small></td>`;
 if(desk==='risk')return `<td>${pct(w?.vol)}</td><td>${pct(w?.downside)}</td><td>${point(w?.risk)}<small>0–100 rank</small></td><td>${pct(w?.dd)}</td><td>${pct(w?.maxDD)}</td><td>${signed(w?.worst)}</td>`;
 return `<td>${turn(w)}</td><td>${signed(r.returns[i]?.[0])}</td><td class="${tone(w?.signal)}">${signal(w)}</td><td>${signed(w?.toHigh)}</td><td>${signed(w?.toLow)}</td>`;
}
function meter(label,rank,observedValue){
 return `<div class="factor"><span>${label}</span><strong>${observedValue}</strong><svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">${finite(rank)?`<rect width="${rank}" height="4"/>`:''}</svg><small>${rankLabel(rank)}</small></div>`;
}
function dial(label,v,subtitle){
 return `<div class="rating"><div class="ring"><svg viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="47"/>${finite(v)?`<circle cx="52" cy="52" r="47" pathLength="100" stroke-dasharray="${v} 100" transform="rotate(-90 52 52)"/>`:''}</svg><strong>${point(v)}</strong></div><div>${label}<small>${subtitle}</small></div></div>`;
}
function averageRank(v,subtitle){
 return `<div class="ratings"><div class="rating score-average"><div><span>Average peer rank</span><strong>${point(v)}</strong><small>0–100 · ${subtitle}</small></div></div></div>`;
}
const ranking='Each factor ranks eligible stocks on the same exchange from 0 to 100. Ties share their average rank. Searches and filters leave those ranks unchanged.';
const riskMethod='Daily volatility uses the sample standard deviation of daily adjusted returns. Downside is the square root of the mean squared negative moves, with zero for gains. Drawdown measures the loss from the highest preceding close. Risk averages the percentile ranks of volatility, downside and maximum drawdown. A completely flat window receives no risk rank.';
function reviewNote(r,original=false){
 const f=r.finance;
 if(!f?.review&&!f?.signConflict)return '';
 const warning=f.review?'Screener EPS is at least 10 times the share price in absolute terms. ':'';
 const conflict=f.signConflict?'Statement income and screener EPS have different signs. ':'';
 const resolution=original?'This view keeps the original screener inputs.':f.statement?'The expanded model uses statement totals.':'The expanded score is withheld until statement totals are available.';
 return '<p class="tool-warning">'+warning+conflict+resolution+'</p>';
}
const reasons={
 earnings:'Trailing EPS is missing.',currency:'The reporting currency differs or is unknown.',
 loss:'Zero or negative earnings have no positive P/E.',book:'Positive book value is unavailable.',
 close:'The quote and market dates differ.',ready:'The original financial inputs are complete.'
};
function financialNote(r,w){
 const f=r.finance;
 if(!w)return 'A longer price history is needed.';
 if(w.flat)return 'Prices were flat throughout this window, so stability is unranked.';
 if(f.gap==='fx')return 'No matching exchange rate on the closing date.';
 if(f.gap==='capitalization')return 'No matching market capitalization on the closing date.';
 if(f.status==='pending')return 'The statement check is queued for a cloud scan.';
 if(f.status==='failed')return 'The statement request failed. The cloud will retry.';
 if(f.status==='empty')return 'No matching income and balance sheet period was available.';
 if(f.status==='conflict')return 'The screener and statement currencies disagree.';
 if(!finite(f.yield))return 'No verified price on the closing date.';
 return 'Too few comparable stocks for a rank.';
}
function expandedCard(c,r,i,w){
 const f=r.finance,s=f.statement,m=c.financials,h=c.metrics.scans[i].h;
 const ready=finite(w?.expanded),original=finite(w?.score);
 const provider=({sec:'SEC EDGAR',idx:'Seoultra · IDX filing',annual:'Yahoo fiscal year'})[s?.origin]||'Yahoo statements';
 const evidence=s?.origin==='sec'?` <a href="https://www.sec.gov/Archives/edgar/data/${Number(s.cik)}/${s.accn.replaceAll('-','')}/${s.accn}-index.html" target="_blank" rel="noopener noreferrer">SEC filing · ${s.filed}</a>.`:
  s?.origin==='idx'?` <a href="https://github.com/seoultra/stocks-idx-data/blob/main/issuers/${r.ticker}.json" target="_blank" rel="noopener noreferrer">Issuer filing references</a>.`:'';
 const source=s?provider+' · '+s.end:f.history?'Yahoo historical close':'Yahoo screener';
 const basis=f.basis==='assets'?'Income / assets':f.basis==='equity'?'Income / equity':'EPS / book';
 const peers=f.basis==='assets'?m.assets:m.equity;
 const status=ready?(original?'Original P/E average rank '+point(w.score)+' / 100':'Original P/E rank unavailable · '+reasons[f.reason]):financialNote(r,w);
 const detail=s?`<p>${provider} for ${s.end}, retrieved ${new Date(s.at).toISOString().slice(0,10)}.${evidence} ${s.origin==='annual'?'Fiscal-year income':s.origin?'Twelve-month income':'Trailing common income'} ${number(s.income)} ${s.currency}. ${f.basis==='assets'?'Common equity was nonpositive. The denominator is total assets of '+number(s.assets):'Common equity '+number(s.equity)} ${s.currency}.${f.cap?' Market capitalization '+number(f.cap)+' '+c.currency+'.':''}${f.fx?.source==='frankfurter'?' Frankfurter reference rates on '+c.breadth.date+' were '+f.fx.from+' '+s.currency+' and '+f.fx.to+' '+c.currency+' per USD.':f.fx?' ECB reference rates on '+c.breadth.date+' were '+f.fx.from+' '+s.currency+' and '+f.fx.to+' '+c.currency+' per euro. Income is converted at '+val(f.fx.to/f.fx.from,'',6)+' '+c.currency+' per '+s.currency+'.':''}</p>`:
  `<p>${finite(f.price)?'Trailing EPS '+(r.profit?.eps??f.eps)+' and '+(f.history?'verified closing price ':'quote ')+f.price+' in '+c.currency+'. ':''}${r.profit?'Book value per share '+r.profit.book+' '+c.currency+'. Fundamentals retrieved '+new Date(r.profit.at).toISOString().slice(0,10)+'.':reasons[f.reason]}${f.status==='empty'?' Statements checked '+new Date(f.checked).toISOString().slice(0,10)+'.':''}</p>`;
 return `<div class="tool-panel score-grid">
  ${averageRank(w?.expanded,ready?'Earnings-yield model · '+h+' sessions · '+day(c.breadth.date):'Incomplete · missing ranks stay blank')}
  <div class="factors">
   ${meter('Vs local index',w?.momentum,w?observed(val(r.returns[i][1],' pp')+' vs index'):'No matched return')}
   ${meter('Stability',w?.stability,finite(w?.vol)?pct(w.vol)+' daily volatility':'Risk unavailable')}
   ${meter('Earnings yield',r.yieldRank,finite(f.yield)?pct(f.yield)+' trailing':'Yield unavailable')}
   ${meter('Profitability',r.profitRank,finite(f.quality)?pct(f.quality)+' '+basis:'Financials incomplete')}
  </div></div>
  <p class="score-help">Observed values come first. Peer ranks compare this stock with others on the same exchange. The average uses the four ranks equally and is not a forecast.</p>
  <div class="financial-note"><span>${source}</span><span>${status}</span></div>
  ${!ready&&finite(r.activity?.points)?'<button type="button" class="activity-link" data-basis="activity">View market activity rank · '+point(r.activity.points)+' / 100 →</button>':''}${reviewNote(r)}
  <details class="tool-method"><summary>How the ranks are calculated</summary>
   <p>Each of the four ranks contributes 25% to the average peer rank. ${ranking} Missing ranks stay blank. Ranks describe this snapshot and do not predict the probability of a gain.</p>
   <p>Momentum ranks the ${h}-session return minus the local index. Stability is 100 minus risk. ${riskMethod}</p>
   <p>Earnings yield ranks trailing EPS divided by price, including zero and negative earnings (${number(m.yields)} stocks). For statement data it uses trailing common income divided by market capitalization in the same currency.</p>
   <p>Profitability ranks EPS divided by positive book value or common income divided by positive common equity. Companies with nonpositive common equity use income divided by assets and rank only against that separate group. ${f.basis?'This stock uses '+basis+' among '+number(peers)+' stocks.':''}</p>
   ${detail}
  </details>`;
}
export function scoreCoverage(c,i){
 const f=c.financials,s=c.metrics.scans[i],r=f.reasons;
 return `<summary>Financial coverage · ${number(f.full[i])} of ${number(f.checked)} with earnings-yield ranks</summary>
 <p>${number(f.checked)} listings checked. ${f.reviewed?number(f.reviewed)+' extreme per-share readings flagged for verification. ':''}${number(f.statements)} matched statements, including ${number(f.retained)} retained. ${number(f.empty)} without matching periods, ${number(f.pending)} pending, ${number(f.failed)} failed requests and ${number(f.conflict)} currency conflicts. Scans recheck gaps automatically.</p>
 ${f.secondary?`<p>Additional sources supplied ${number(f.secondary.sec)} SEC filings, ${number(f.secondary.idx)} IDX reports via Seoultra, ${number(f.secondary.annual)} matched Yahoo fiscal years and ${number(f.secondary.fx)} Frankfurter currency conversions. Issuer data can precede the trading date.</p>`:''}
 <p>The original positive P/E model covers ${number(s.full)} stocks. The first financial obstacle for each remaining listing is counted once.</p>
 <dl>${[['Missing EPS',r.earnings],['Different or unknown currency',r.currency],['Zero or negative EPS',r.loss],['Missing or nonpositive book value',r.book],['Unmatched quote date',r.close],['Price history or rank unavailable',r.ready-s.full]].map(([label,n])=>`<div><dt>${label}</dt><dd>${number(n)}</dd></div>`).join('')}</dl>
 <p>The earnings yield model keeps losses, checks company statements for missing inputs and uses matched currency rates. It ranks a wider set of peers, so ranks can differ between models.</p>`;
}

function scorecard(c,r,i,w){
 const m=c.metrics,s=m.scans[i],profit=r.profit;
 return `<div class="tool-panel score-grid">
  ${averageRank(w?.score,finite(w?.score)?'Positive P/E model · '+s.h+' sessions · '+day(c.breadth.date):'Needs all four factors')}
  <div class="factors">
   ${meter('Vs local index',w?.momentum,w?observed(val(r.returns[i][1],' pp')+' vs index'):'No matched return')}
   ${meter('Stability',w?.stability,finite(w?.vol)?pct(w.vol)+' daily volatility':w?.flat?'Flat price history':'Risk unavailable')}
   ${meter('Value',r.value,r.pe?(r.pe<.05?'&lt;0.1':val(r.pe))+'× trailing P/E':'No valid positive P/E')}
   ${meter('Quality',r.quality,profit?pct(profit.ratio)+' EPS / book':'Insufficient earnings or book data')}
  </div></div>
  <p class="score-help">Observed values come first. Peer ranks compare this stock with others on the same exchange. The average uses the four ranks equally and is not a forecast.</p>
  ${reviewNote(r,true)}<details class="tool-method"><summary>How the ranks are calculated</summary>
   <p>${ranking} Ranks are descriptive. They do not predict the probability of a gain.</p>
   <p>The average peer rank weights each of the four factors at 25%. ${number(s.full)} of ${number(c.rows.length)} stocks have all four. Missing factors are never scored as zero.</p>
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
  ${dial('Risk rank',w.risk,w.flat?'Flat prices · unranked':'0–100 · higher means more risk')}
  <div class="loss-plot"><div><span>Off peak <strong>${pct(w.dd)}</strong></span><span>Worst day <strong>${signed(w.worst)}</strong></span></div>
    <svg viewBox="0 0 300 68" preserveAspectRatio="none" role="img" aria-label="Drawdown over ${h} sessions. Deepest loss ${pct(w.maxDD)}"><path d="${path}L300 2H0Z"/><path d="${path}"/></svg></div>
  <div class="risk-bars">${meter('Daily volatility',w.ranks[0],pct(w.vol))}${meter('Downside',w.ranks[1],pct(w.downside))}${meter('Max drawdown',w.ranks[2],pct(w.maxDD))}</div>
 </div>
 <details class="tool-method"><summary>How to read risk</summary><p>${ranking} ${number(n)} stocks have a risk rank. The percentages are observed values; the bars are peer ranks. ${riskMethod} The chart starts at zero and tracks the decline from each running peak. Values cover ${h} sessions without annualization.</p></details>`;
}
export function toolDetail(desk,c,r,i){
 if(desk==='overview')return '';
 const w=r.windows[i],h=c.metrics.scans[i].h;
 const warning=w?'':'<p class="tool-warning">Only '+r.path.length+' of '+(h+1)+' matched closes available. No '+h+'-session reading.</p>';
 if(desk==='activity')return activityCard(c,r);
 if(desk==='expanded')return warning+expandedCard(c,r,i,w);
 if(desk==='scorecard')return warning+scorecard(c,r,i,w);
 if(!w)return warning;
 return desk==='risk'?risk(c,r,i,w):breakout(c,r,i,w);
}
