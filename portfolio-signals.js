// Local-only bridge between browser portfolios and the published Market Intelligence scan.
// Holdings, quantities and costs never leave this browser.
import {ledger} from './model.js';
import {portfolioListing,validateClosingHistory} from './portfolio-close-prices.js';
import {prepareSignals,signalFor,factorLabels} from './signal-math.js';
import {sectorRotation} from './sector-rotation.js';
import {sessions as historySessions,indicators} from './trading-math.js';
import {validDate} from './quant-contract.js';

const WINDOWS=[5,20,60];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=Number.isFinite;
const num=(x,d=2,unit='')=>finite(x)?x.toFixed(d)+unit:'—';
const signed=(x,d=2,unit='%')=>finite(x)?(x>0?'+':'')+x.toFixed(d)+unit:'—';
const fmtInt=x=>finite(x)?Math.round(x).toLocaleString('en-US'):'—';

let readPortfolioList=null;
export function setPortfolioReader(fn){
 readPortfolioList=typeof fn==='function'?fn:null;
}
export function readPortfolios(){
 try{
  const fn=readPortfolioList||globalThis.__longhandPortfolioReader;
  const list=typeof fn==='function'?fn():[];
  return Array.isArray(list)?list:[];
 }catch{return [];}
}

export function portfolioHoldingsIndex(portfolios=readPortfolios()){
 const byMarket={US:new Map(),IDX:new Map()};
 for(const p of portfolios||[]){
  let open=[];
  try{open=ledger(p).holdings.filter(h=>h.quantity>0);}catch{continue;}
  const mode=p.mode==='real'?'real':'paper';
  for(const h of open){
   let listing;
   try{listing=portfolioListing(h.symbol,p.currency);}catch{continue;}
   const bucket=byMarket[listing.market];
   if(!bucket)continue;
   let entry=bucket.get(listing.ticker);
   if(!entry){
    entry={ticker:listing.ticker,market:listing.market,currency:listing.currency,totalQuantity:0,realCount:0,paperCount:0,accounts:[]};
    bucket.set(listing.ticker,entry);
   }
   entry.totalQuantity+=h.quantity;
   if(mode==='real')entry.realCount++;else entry.paperCount++;
   entry.accounts.push({id:p.id,name:p.name,mode,symbol:h.symbol,quantity:h.quantity,averageCost:h.averageCost});
  }
 }
 return byMarket;
}

export function holdingFor(market,ticker,portfolios=readPortfolios()){
 const index=portfolioHoldingsIndex(portfolios);
 return index[market]?.get(ticker)||null;
}

export function holdingSummaryText(entry){
 if(!entry||!entry.accounts?.length)return '';
 const parts=entry.accounts.map(a=>`${a.mode==='real'?'Real':'Paper'}: ${a.name} (${a.quantity.toLocaleString('en-US',{maximumFractionDigits:6})})`);
 return 'Held in '+parts.join(' · ');
}

export function holdingTagText(entry){
 if(!entry||!entry.accounts?.length)return '';
 if(entry.realCount&&entry.paperCount)return 'Real + Paper';
 return entry.realCount?'Real':'Paper';
}

export function portfolioSignalSnapshot(portfolio,scanGroup,windowIndex=1){
 const i=[0,1,2].includes(windowIndex)?windowIndex:1;
 const open=ledger(portfolio).holdings.filter(h=>h.quantity>0);
 const expectedMarket=portfolio.currency==='USD'?'US':portfolio.currency==='IDR'?'IDX':null;
 if(!expectedMarket){
  return {
   supported:false,
   reason:'Published Market Intelligence covers USD (US) and IDR (IDX) portfolios only. '+portfolio.currency+' holdings remain unmeasured.',
   asOf:null,market:null,sessions:WINDOWS[i],rows:[],summary:null
  };
 }
 if(!scanGroup||scanGroup.market!==expectedMarket||scanGroup.currency!==portfolio.currency||!Array.isArray(scanGroup.rows)){
  return {
   supported:false,
   reason:'No matching '+expectedMarket+' market scan is available for this portfolio.',
   asOf:null,market:expectedMarket,sessions:WINDOWS[i],rows:[],summary:null
  };
 }
 prepareSignals(scanGroup,i);
 const sectors=sectorRotation(scanGroup,i);
 const sectorMap=new Map(sectors.map(s=>[s.sector,s]));
 const rowMap=new Map(scanGroup.rows.map(r=>[r.ticker,r]));
 const rows=[];
 const consensusValues=[];
 let matchedCount=0,radarActive=0,radarMeasured=0,elevatedRisk=0,riskMeasured=0;

 for(const h of open){
  let listing;
  try{listing=portfolioListing(h.symbol,portfolio.currency);}catch{
   rows.push({symbol:h.symbol,ticker:null,quantity:h.quantity,matched:false,reason:'Unsupported ticker format for '+expectedMarket});
   continue;
  }
  const r=rowMap.get(listing.ticker);
  if(!r){
   rows.push({symbol:h.symbol,ticker:listing.ticker,quantity:h.quantity,matched:false,reason:'Not in published '+expectedMarket+' scan'});
   continue;
  }
  matchedCount++;
  const sig=signalFor(r,i);
  const w=r.windows?.[i]||null;
  const sec=r.sector?sectorMap.get(r.sector)||null:null;
  const radarFlags=[];
  if(sig.breakout)radarFlags.push('New high');
  if(sig.pickingUp)radarFlags.push('Rising 3D');
  if(sig.gaining)radarFlags.push('Excess Δ+');
  if(sig.surge)radarFlags.push('RVOL ≥ 1.5×');
  if(finite(sig.score))consensusValues.push(sig.score);
  if(finite(sig.radar)){
   radarMeasured++;
   if(sig.radar>=2)radarActive++;
  }
  if(finite(w?.risk)){
   riskMeasured++;
   if(w.risk>=75)elevatedRisk++;
  }
  rows.push({
   symbol:h.symbol,
   ticker:r.ticker,
   name:r.name,
   quantity:h.quantity,
   matched:true,
   consensus:finite(sig.score)?sig.score:null,
   radar:finite(sig.radar)?sig.radar:null,
   radarFlags,
   rvol:finite(sig.rvol)?sig.rvol:null,
   risk:finite(w?.risk)?w.risk:null,
   expanded:finite(w?.expanded)?w.expanded:null,
   sector:r.sector||null,
   sectorRank:finite(sig.peer)?sig.peer:null,
   sectorSpread:finite(sec?.spread)?sec.spread:null,
   day:finite(r.day)?r.day:null,
   ret:finite(r.returns?.[i]?.[0])?r.returns[i][0]:null,
   spread:finite(r.returns?.[i]?.[1])?r.returns[i][1]:null
  });
 }
 const avgConsensus=consensusValues.length?+(consensusValues.reduce((a,b)=>a+b,0)/consensusValues.length).toFixed(2):null;
 return {
  supported:true,
  reason:'',
  asOf:scanGroup.breadth?.date||null,
  market:scanGroup.market,
  sessions:WINDOWS[i],
  rows,
  summary:{
   totalHoldings:open.length,
   matchedCount,
   consensusCount:consensusValues.length,
   avgConsensus,
   radarActive,
   radarMeasured,
   elevatedRisk,
   riskMeasured
  }
 };
}

export function signalThesisSeed(group,row,windowIndex=1,state=null){
 if(!group||!row||!row.ticker)throw Error('Select a stock from the published scan first.');
 const i=[0,1,2].includes(windowIndex)?windowIndex:1;
 prepareSignals(group,i);
 const sig=signalFor(row,i);
 const w=row.windows?.[i]||null;
 const f=row.finance||null;
 const sec=row.sector?state?.sectorMap?.get(row.sector)||null:null;
 const [change,gap]=row.returns?.[i]||[];
 const vsSector=finite(change)&&finite(sec?.change)?change-sec.change:null;
 const symbol=group.market==='IDX'?row.ticker+'.JK':row.ticker;
 const indexName=group.market==='IDX'?'IDX Composite':'S&P 500';
 const asOf=group.breadth?.date||'unavailable';
 const evidenceLines=[
  'Published Market Intelligence snapshot — observed figures only, not a return forecast.',
  `Instrument: ${group.market} · ${row.ticker} (${row.name}) · Currency: ${group.currency}`,
  `Sector: ${row.sector||'Unclassified'} · Scan date: ${asOf} · Window: ${WINDOWS[i]} sessions`,
  `Price moves: 1-day ${signed(row.day)} · ${WINDOWS[i]}-session adjusted return ${signed(change)} · vs ${indexName} ${signed(gap,2,' pp')}${finite(vsSector)?' · vs sector '+signed(vsSector,2,' pp'):''}`,
  `Composite scores (0–100 peer ranks): Consensus ${num(sig.score)} · Earnings-yield score ${num(w?.expanded)} · Original P/E score ${num(w?.score)} · Activity (3D) ${num(row.activity?.points)}`,
  'Consensus factors (20% each): '+factorLabels.map((label,idx)=>`${label} ${num(sig.ranks?.[idx])}`).join(' · '),
  `Radar & relative strength: Radar ${finite(sig.radar)?sig.radar+' / 4':'—'} · Relative volume ${num(sig.rvol,2,'×')} · Sector rank ${num(sig.peer)} · vs other sector peers ${signed(sig.peerGap,2,' pp')}`,
  `Fundamentals: Earnings yield ${num(f?.yield,2,'%')} · Trailing P/E ${num(row.pe,2,'×')} · ${f?.basis==='assets'?'Income / assets':'Profitability proxy'} ${num(f?.quality,2,'%')}${f?.statement?.end?' (statement period ended '+f.statement.end+')':''}`,
  `Source: Published ${group.market} scan (${asOf}). Peer ranks compare eligible ${group.market} listings and do not estimate future returns.`
 ];
 const riskLines=[
  `Observed ${WINDOWS[i]}-session risk: Risk rank ${num(w?.risk)} / 100 (higher = more risk) · Max drawdown ${num(w?.maxDD,2,'%')} · Downside deviation ${num(w?.downside,2,'%')} · Daily volatility ${num(w?.vol,2,'%')}.`
 ];
 if(w?.flat)riskLines.push('Flat closes prevented a reliable risk rank in this window.');
 if(finite(f?.yield)&&f.yield<0)riskLines.push('Negative earnings yield in published fundamentals.');
 if(!finite(row.pe))riskLines.push('No eligible positive trailing P/E.');
 if(f?.review)riskLines.push('Screener EPS flagged for extreme ratio review.');
 if(finite(w?.risk)&&w.risk>=75)riskLines.push('Elevated volatility/drawdown percentile (≥ 75).');
 return {
  fields:{
   title:`${row.ticker} — ${group.market} signal review (${asOf})`.slice(0,180),
   symbol,
   evidence:evidenceLines.join('\n').slice(0,20000),
   risks:riskLines.join('\n').slice(0,20000)
  }
 };
}

export function latestAtrFromHistory(history,entry){
 try{
  validateClosingHistory(history,entry);
  const bars=historySessions(history,entry);
  if(!bars.length)return null;
  const ind=indicators(bars);
  const lastBar=bars.at(-1);
  const lastInd=ind.at(-1);
  const atr14=finite(lastInd?.atr)&&lastInd.atr>0?lastInd.atr:null;
  return {
   close:lastBar.close,
   date:lastBar.date,
   atr14,
   atrPct:atr14&&lastBar.close>0?100*atr14/lastBar.close:null
  };
 }catch{return null;}
}

export function paperSizingMath({mode='risk',budget=0,riskBudget=0,price=0,stopPrice=0,fee=0,lotSize=1,cashBalance=null}){
 const lot=Number.isInteger(lotSize)&&lotSize>=1?lotSize:1;
 const cleanFee=finite(fee)&&fee>=0?fee:0;
 if(!finite(price)||price<=0)return {valid:false,reason:'Enter a positive price per unit.'};
 let rawShares=0;
 let stopDistance=null;
 let stopPct=null;
 if(finite(stopPrice)&&stopPrice>0){
  if(stopPrice>=price)return {valid:false,reason:'Stop price must be below the entry price for a long paper sizing preview.'};
  stopDistance=price-stopPrice;
  stopPct=100*stopDistance/price;
 }
 if(mode==='risk'){
  if(!finite(riskBudget)||riskBudget<=0)return {valid:false,reason:'Enter a positive risk budget.'};
  if(stopDistance===null)return {valid:false,reason:'Provide a stop price below the entry price to size by risk.'};
  rawShares=Math.floor(riskBudget/stopDistance);
 }else{
  if(!finite(budget)||budget<=0)return {valid:false,reason:'Enter a positive position budget.'};
  const netBudget=budget-cleanFee;
  if(netBudget<=0)return {valid:false,reason:'Position budget must exceed the fee.'};
  rawShares=Math.floor(netBudget/price);
 }
 const shares=Math.floor(rawShares/lot)*lot;
 const lots=lot>1?shares/lot:null;
 const notional=+(shares*price).toFixed(6);
 const totalCost=+(notional+cleanFee).toFixed(6);
 const riskAtStop=stopDistance!==null?+(shares*stopDistance).toFixed(6):null;
 const exceedsCash=cashBalance!==null&&finite(cashBalance)&&totalCost>cashBalance;
 return {
  valid:shares>0,
  reason:shares>0?'':'Budget or risk limit is too small for one '+(lot>1?lot+'-share lot':'share')+' at this price.',
  shares,lots,lotSize:lot,notional,fee:cleanFee,totalCost,stopDistance,stopPct,riskAtStop,exceedsCash
 };
}

function validateBasicScan(data){
 if(!data||data.version!==1||!Array.isArray(data.groups)||data.groups.length!==2)throw Error('Invalid scan format.');
 for(const [idx,g] of data.groups.entries()){
  const expected=idx?['IDX','IDR']:['US','USD'];
  if(g?.market!==expected[0]||g.currency!==expected[1]||!Array.isArray(g.rows)||!validDate(g.breadth?.date))throw Error('Invalid scan group.');
 }
 return data;
}

let scanCache=null;
export function loadPublishedScan(signal){
 if(scanCache&&Date.now()-scanCache.time<300000)return scanCache.promise;
 const promise=fetch(new URL('./data/market-scan.json',import.meta.url),{credentials:'omit',cache:'no-cache',signal:signal||AbortSignal.timeout(30000)})
  .then(async r=>{
   if(!r.ok)throw Error('Published market scan unavailable.');
   return validateBasicScan(await r.json());
  });
 scanCache={time:Date.now(),promise};
 promise.catch(()=>{if(scanCache?.promise===promise)scanCache=null;});
 return promise;
}

export async function mountPortfolioSignals(portfolio){
 const root=document.querySelector('[data-portfolio-signals]');
 if(!root||root.dataset.mounted)return;
 root.dataset.mounted='true';
 const open=ledger(portfolio).holdings.filter(h=>h.quantity>0);
 if(!open.length)return;
 root.hidden=false;
 const expectedMarket=portfolio.currency==='USD'?'US':portfolio.currency==='IDR'?'IDX':null;
 if(!expectedMarket){
  root.innerHTML=`<div class="ps-head"><h3>Published signals</h3><small>USD &amp; IDR portfolios only</small></div><p class="quiet-note">Published Market Intelligence covers US (USD) and IDX (IDR) listings. ${esc(portfolio.currency)} holdings stay separate with no FX conversion.</p>`;
  return;
 }
 root.innerHTML=`<div class="ps-head"><h3>Published signals</h3><small role="status">Loading ${expectedMarket} scan…</small></div>`;
 const controller=new AbortController();
 const watch=new MutationObserver(()=>{if(!root.isConnected){watch.disconnect();controller.abort();}});
 watch.observe(document.body,{subtree:true,childList:true});
 let scan;
 try{
  scan=await loadPublishedScan(controller.signal);
 }catch{
  if(root.isConnected){
   root.innerHTML='<div class="ps-head"><h3>Published signals</h3><small>Unavailable</small></div><p class="quiet-note">Published Market Intelligence scan could not be loaded for this preview. Portfolio valuations and ledger records remain unchanged.</p>';
  }
  return;
 }
 if(!root.isConnected)return;
 const group=scan.groups.find(g=>g.market===expectedMarket);
 let windowIndex=1;
 function renderStrip(){
  if(!root.isConnected)return;
  const snap=portfolioSignalSnapshot(portfolio,group,windowIndex);
  if(!snap.supported){
   root.innerHTML=`<div class="ps-head"><h3>Published signals</h3><small>Unavailable</small></div><p class="quiet-note">${esc(snap.reason)}</p>`;
   return;
  }
  const s=snap.summary;
  const bodyRows=snap.rows.map(r=>{
   if(!r.matched){
    return `<tr><td><strong>${esc(r.symbol)}</strong></td><td colspan="5" class="ps-muted">${esc(r.reason)}</td></tr>`;
   }
   const radarText=finite(r.radar)?`${r.radar} / 4${r.radarFlags.length?'<small>'+esc(r.radarFlags.join(' · '))+'</small>':''}`:'—';
   const sectorText=r.sector?`${esc(r.sector)}<small>${finite(r.sectorSpread)?signed(r.sectorSpread,2,' pp')+' vs idx':'—'}${finite(r.sectorRank)?' · #'+r.sectorRank.toFixed(0):''}</small>`:'Unclassified';
   const riskClass=finite(r.risk)&&r.risk>=75?'dn':finite(r.risk)&&r.risk<=25?'up':'';
   return `<tr>
    <td><strong>${esc(r.symbol)}</strong><small>${esc(r.name||'')}</small></td>
    <td class="num">${num(r.consensus)}</td>
    <td>${radarText}</td>
    <td class="num ${riskClass}">${num(r.risk)}</td>
    <td>${sectorText}</td>
    <td class="ps-row-actions">
     <button type="button" class="secondary" data-ps-report="${esc(r.ticker)}">Report</button>
     <button type="button" class="secondary" data-ps-signals="${esc(r.ticker)}">Signals</button>
    </td>
   </tr>`;
  }).join('');
  root.innerHTML=`<div class="ps-head">
   <div><h3>Published signals</h3><small>${esc(snap.market)} · ${esc(snap.asOf||'date unavailable')} · Matched locally in this browser</small></div>
   <div class="ps-controls" role="group" aria-label="Signal window">
    ${WINDOWS.map((h,idx)=>`<button type="button" class="secondary" data-ps-window="${idx}" aria-pressed="${idx===windowIndex}">${h}D</button>`).join('')}
    <button type="button" class="secondary" data-ps-all-signals>Open in Stock Signals →</button>
   </div>
  </div>
  <dl class="ps-summary">
   <div><dt>Matched holdings</dt><dd class="num">${s.matchedCount} / ${s.totalHoldings}</dd></div>
   <div><dt>Mean Consensus</dt><dd class="num">${num(s.avgConsensus)}</dd><small>${s.consensusCount} measured</small></div>
   <div><dt>Radar ≥ 2</dt><dd class="num">${s.radarMeasured?s.radarActive+' / '+s.radarMeasured:'—'}</dd></div>
   <div><dt>Risk rank ≥ 75</dt><dd class="num">${s.riskMeasured?s.elevatedRisk+' / '+s.riskMeasured:'—'}</dd></div>
  </dl>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Published signal overlay for open holdings">
   <table><thead><tr><th scope="col">Holding</th><th scope="col">Consensus</th><th scope="col">Radar</th><th scope="col">Risk rank</th><th scope="col">Sector · vs index</th><th scope="col">Research</th></tr></thead>
   <tbody>${bodyRows}</tbody></table>
  </div>
  <p class="quiet-note">Published peer ranks (${snap.sessions} sessions) matched locally against open positions. Missing values stay blank; no holdings are transmitted and no return is predicted.</p>`;
 }
 root.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.psWindow!==undefined){
   windowIndex=+b.dataset.psWindow;
   renderStrip();
   root.querySelector(`[data-ps-window="${windowIndex}"]`)?.focus({preventScroll:true});
  }else if(b.dataset.psReport){
   document.dispatchEvent(new CustomEvent('office:open-scan-ticker',{detail:{market:expectedMarket,ticker:b.dataset.psReport,view:'report',windowIndex}}));
  }else if(b.dataset.psSignals){
   document.dispatchEvent(new CustomEvent('office:open-scan-ticker',{detail:{market:expectedMarket,ticker:b.dataset.psSignals,view:'signals',windowIndex}}));
  }else if(b.hasAttribute('data-ps-all-signals')){
   document.dispatchEvent(new CustomEvent('office:open-scan-ticker',{detail:{market:expectedMarket,ticker:'',view:'holdings',windowIndex}}));
  }
 };
 renderStrip();
}
