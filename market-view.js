import {validMarketSymbol} from './market-data-contract.js';
import {mountTape} from './market-stream.js';
import {FX_SERIES,validateFxHistory} from './fx-history-contract.js';
import {MARKET_CATEGORIES} from './market-catalogue.js';
import {nativeMacroChart,mountMacroChartInspectors} from './macro-chart.js';
import {validateMarketHistories,historyWindow} from './market-history-contract.js';
import {researchDate} from './research-layout.js';
import {lineFigure} from './quant-charts.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const historyFeedUrl='/api/market/history';
let historyPromise=null,historyChecked=0,readSnapshot=null;
// Share a validated directory across rapid instrument changes. Each directory
// owns its cached closes so a late response cannot repopulate a refreshed cache.
let directoryPromise=null,directoryStarted=0;
function stockDirectory(force){
 if(!force&&directoryPromise&&performance.now()-directoryStarted<60000)return directoryPromise;
 directoryStarted=performance.now();
 const pending=readJSON(new URL('./data/manifest.json',import.meta.url)).then(d=>{
  if(d.format!=='longhand-public-market-data'||d.version!==1||!Array.isArray(d.histories))throw Error('Invalid existing history directory.');
  const entries=new Map();
  for(const e of d.histories){
   const key=e.market+':'+e.ticker;
   if(entries.has(key))throw Error('Duplicate published history entry.');
   entries.set(key,e);
  }
  return {entries,published:new Map()};
 });
 directoryPromise=pending;
 pending.catch(()=>{if(directoryPromise===pending)directoryPromise=null;});
 return pending;
}
document.addEventListener('office:market-loading',e=>{if(e.detail?.force)directoryPromise=null;});
export const CHART_INSTRUMENTS={
 fx:[['FX_IDC:USDIDR','US dollar to Indonesian rupiah','IDR per USD'],['FX:EURUSD','Euro to US dollar','USD per EUR']],
 macro:[['IDX:COMPOSITE','IDX Composite (IHSG)','Index'],['SP:SPX','S&P 500','Index'],['NASDAQ:IXIC','Nasdaq Composite','Index'],['DJ:DJI','Dow Jones Industrial Average','Index'],['CBOE:VIX','Cboe Volatility Index','Index']],
 us:[['NASDAQ:AAPL','Apple','Stock'],['NASDAQ:MSFT','Microsoft','Stock'],['NASDAQ:NVDA','NVIDIA','Stock'],['NYSE:BRK.B','Berkshire Hathaway Class B','Stock']],
 idx:[['IDX:BBCA','Bank Central Asia','Stock'],['IDX:BBRI','Bank Rakyat Indonesia','Stock'],['IDX:TLKM','Telkom Indonesia','Stock'],['IDX:ADRO','Alamtri Resources Indonesia','Stock']],
 bonds:[['OFFICE:TLT','iShares 20+ Year Treasury Bond ETF','Bond ETF'],['OFFICE:IEF','iShares 7–10 Year Treasury Bond ETF','Bond ETF'],['OFFICE:LQD','iShares iBoxx $ Investment Grade Corporate Bond ETF','Bond ETF']],
 commodities:[['COMEX:GC1!','Gold','Continuous futures'],['COMEX:SI1!','Silver','Continuous futures'],['NYMEX:CL1!','WTI crude oil','Continuous futures']]
};
for(const category of ['bonds','commodities']){for(const i of MARKET_CATEGORIES[category].instruments)if(!CHART_INSTRUMENTS[category].some(row=>row[1]===i.name||row[0]==='OFFICE:'+i.symbol||({'GC=F':'COMEX:GC1!','SI=F':'COMEX:SI1!','CL=F':'NYMEX:CL1!'}[i.symbol]===row[0])))CHART_INSTRUMENTS[category].push(['OFFICE:'+i.symbol,i.name,i.type==='ALTSYMBOL'?'Provider series':i.type==='ETF'?'Bond ETF':'Futures']);}
// Optional provider frames remain available, but do not occupy the primary chart.
const EMBED_SYMBOLS=new Set(['IDX:COMPOSITE','NASDAQ:AAPL','NASDAQ:MSFT','NASDAQ:NVDA','NYSE:BRK.B','IDX:BBCA','IDX:BBRI','IDX:TLKM','IDX:ADRO','FX_IDC:USDIDR','FX:EURUSD']);
const SNAPSHOT_SYMBOLS={'IDX:COMPOSITE':['macro','^JKSE'],'OFFICE:TLT':['bonds','TLT'],'OFFICE:IEF':['bonds','IEF'],'OFFICE:LQD':['bonds','LQD'],'SP:SPX':['macro','^GSPC'],'NASDAQ:IXIC':['macro','^IXIC'],'DJ:DJI':['macro','^DJI'],'CBOE:VIX':['macro','^VIX'],'COMEX:GC1!':['commodities','GC=F'],'COMEX:SI1!':['commodities','SI=F'],'NYMEX:CL1!':['commodities','CL=F']};
for(const category of ['bonds','commodities'])for(const i of MARKET_CATEGORIES[category].instruments)SNAPSHOT_SYMBOLS['OFFICE:'+i.symbol]=[category,i.symbol];
export function configureMarketView(reader){readSnapshot=reader;}
export function marketView(category='macro'){
 category=Object.hasOwn(CHART_INSTRUMENTS,category)?category:'macro';const list=CHART_INSTRUMENTS[category],region=typeof location==='undefined'?'id':location.hash.split('/')[2],selected=category==='macro'&&['us','eu','global'].includes(region)?'SP:SPX':category==='fx'&&['us','eu','global'].includes(region)?'FX:EURUSD':list[0][0];
 return `<section class="market-chart-desk" data-chart-category="${category}" aria-label="Instrument price history"><div class="macro-section-title"><div><p class="eyebrow">PRICE HISTORY</p><h3>${category==='bonds'?'Bond ETF history':category==='fx'?'Currency observations':'Price history'}</h3></div><span data-chart-provider hidden>Office chart</span></div><div class="market-chart-controls"><label>Instrument<select data-chart-instrument>${list.map(([symbol,name,type])=>`<option value="${symbol}" ${symbol===selected?'selected':''}>${esc(name)} · ${esc(type)}</option>`).join('')}</select></label><label>Range<select data-chart-range><option value="1M">1 month</option><option value="3M">3 months</option><option value="6M">6 months</option><option value="1Y">1 year</option><option value="3Y">3 years</option><option value="5Y" selected>5 years</option><option value="10Y">10 years</option><option value="20Y">20 years</option><option value="ALL">All available</option></select></label><label>Frequency<select data-chart-frequency><option value="daily" selected>Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label></div><div class="chart-status-row"><p class="market-chart-availability" role="status">Reading dated source history. No streaming-price claim.</p><button type="button" class="chart-info-button" data-chart-info>Data details</button></div><div class="market-embed-slot"><p role="status">Reading the selected history…</p></div><dialog class="market-chart-info" aria-label="Data details"><div class="macro-dialog-heading"><h2>Data details</h2><button type="button" data-chart-info-close>Close</button></div><p data-chart-acquisition></p><div data-chart-special-source></div><details class="market-chart-notes" open><summary>Source and chart options</summary><p>Office renders the supplied observations itself. Stock charts use the existing published Yahoo daily closes; macro indices, bond ETFs and futures use their separately dated histories. Source close is not total return. Weekly/monthly views select the last supplied close without filling missing periods.</p><p>Chart data and quote snapshots retain their own acquisition times. They do not update portfolio valuations or model inputs. No authenticated TradingView data is extracted.</p><button type="button" class="secondary" data-chart-external>Load optional TradingView chart</button><p class="quiet-note">External provider data is independent. US stocks: delayed Cboe One; IDX: end-of-day. No private Office records are sent.</p><div data-chart-external-slot></div></details></dialog></section>`;
}
export function mountMarketViews(root=document){for(const desk of root.querySelectorAll('.market-chart-desk'))if(!desk.dataset.mounted&&desk.clientWidth>0){desk.dataset.mounted='true';if(!['us','idx'].includes(desk.dataset.chartCategory))mountMacroChartInspectors(desk);let width=desk.clientWidth;const observer=new ResizeObserver(()=>{if(!desk.isConnected){observer.disconnect();desk._feedLife?.abort();return;}if(!desk.clientWidth||desk.clientWidth===width)return;width=desk.clientWidth;if(desk._fxHistory){renderFxSnapshot(desk,...desk._fxHistory);return;}const h=desk._nativeHistory;if(h&&h.symbol===desk.querySelector('[data-chart-instrument]').value){const list=desk._chartInstruments||CHART_INSTRUMENTS[desk.dataset.chartCategory];renderHistory(desk,h.quote,list.find(i=>i[0]===h.symbol)?.[1]||h.quote.symbol,h.range,h.frequency);}});observer.observe(desk);loadChart(desk);}}
export function syncMarketView(category,symbol,quote){
 const desk=[...document.querySelectorAll('.market-chart-desk')].find(d=>d.dataset.chartCategory===category);if(!desk)return;let target=Object.entries(SNAPSHOT_SYMBOLS).find(([,s])=>s[0]===category&&s[1]===symbol)?.[0];
 if(category==='idx'&&/^[A-Z]{4}$/.test(symbol))target='IDX:'+symbol;
 if(category==='us'&&/^[A-Z]{1,6}(?:-[A-Z])?$/.test(symbol)){const venue=quote?.exchange||'',prefix=/Nasdaq|NMS|NGM|NCM/i.test(venue)?'NASDAQ':/Arca|American|AMEX|PCX|ASE/i.test(venue)?'AMEX':/NYSE|New York|NYQ/i.test(venue)?'NYSE':null;target=prefix?prefix+':'+symbol.replace('-','.'):((desk._chartInstruments||CHART_INSTRUMENTS[category]).find(i=>i[0].split(':')[1]===symbol.replace('-','.'))?.[0]||'OFFICE:'+symbol.replace('-','.'));}
 // Keep nonstandard issue suffixes native unless the external symbol is verified.
 if(!target&&category==='us'&&validMarketSymbol('US',symbol))target='OFFICE:'+symbol;
 if(!target)return;const select=desk.querySelector('[data-chart-instrument]');if(![...select.options].some(o=>o.value===target)){if(!['us','idx'].includes(category))return;const option=document.createElement('option');option.value=target;option.textContent=(quote?.name||symbol)+' · '+symbol;select.append(option);desk._chartInstruments??=CHART_INSTRUMENTS[category].map(i=>[...i]);desk._chartInstruments.push([target,quote?.name||symbol,'Stock']);if(!target.startsWith('OFFICE:'))(desk._chartDynamic??=new Set()).add(target);}
 if(select.value!==target){select.value=target;loadChart(desk);}
}
async function readJSON(url){const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('Published source unavailable (HTTP '+r.status+').');const text=await r.text();if(text.length>12000000)throw Error('Published history exceeds the size limit.');return JSON.parse(text);}
async function shorterHistory(ticker){
 const {snapshot,chartSeries}=await import('./market-directory.js');
 const market=await snapshot(),key='us:'+ticker,extra=market.supplement;
 const q=market.quotes[key]?.quote||extra?.prices?.[key]?.quote;
 if(q?.symbol!==ticker||q.market!=='US'||q.currency!=='USD')return;
 let item;
 if(['D','S'].includes(extra?.charts?.[key]))item=await chartSeries('quote:'+key,extra.publishedAt);
 if(!item?.points?.length){
  const {readNativePrices}=await import('./native-prices.js');
  const source=(await readNativePrices('us',ticker))?.quotes?.[key]?.quote;
  if(source?.symbol!==ticker||source.provider!=='yahoo'||source.currency!=='USD'||!(source.history?.length>=2))return;
  item={source:'Yahoo Finance',retrievedAt:source.retrievedAt,unit:'USD',points:source.history.map(o=>[o.date,o.close])};
 }
 if(item.unit!=='USD'||item.points.length<2||!Number.isFinite(Date.parse(item.retrievedAt)))return;
 let prior='';
 const history=item.points.map(([date,close])=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||date<=prior||date>item.retrievedAt.slice(0,10)||!Number.isFinite(close)||close<=0)throw Error('Invalid additional price history.');
  prior=date;return {date,close};
 });
 return {symbol:ticker,currency:'USD',unit:'USD / share',provider:item.source,price:history.at(-1).close,timestamp:prior,
  retrievedAt:item.retrievedAt,sourceUrl:item.sourceUrl,history,note:item.note};
}
async function readStockHistory(category,symbol,force){
 const market=category==='idx'?'IDX':'US',ticker=symbol.split(':')[1].replace('.','-'),key=market+':'+ticker;
 const {entries,published}=await stockDirectory(force);if(published.has(key))return published.get(key);
 const e=entries.get(key);
 if(!e&&category==='us'&&validMarketSymbol('US',ticker)){
  const q=await shorterHistory(ticker);
  if(q)return q;
 }
 if(!e||e.file!=='history/'+market+'-'+ticker+'.json')throw Error('No published daily history for this ticker.');
 const h=await readJSON(new URL('./data/'+e.file,import.meta.url)),m=h.metadata;if(m?.provider!=='yahoo'||m.ticker!==ticker||m.market!==market||m.currency!==(market==='US'?'USD':'IDR')||m.retrievedAt!==e.retrievedAt||!Number.isFinite(Date.parse(m.retrievedAt))||!Array.isArray(h.rows)||h.rows.length>15000)throw Error('Published history identity is invalid.');
 let prior='';for(const r of h.rows){if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||new Date(r.date).toISOString().slice(0,10)!==r.date||r.date<=prior||r.date>m.retrievedAt.slice(0,10)||r.rawClose!==null&&(!Number.isFinite(r.rawClose)||r.rawClose<=0))throw Error('Invalid, duplicate or future published close.');prior=r.date;}
 if(market==='IDX'&&h.rows.length<=1){
  const {listingHistory}=await import('./market-directory.js');
  const listing=await listingHistory(ticker);
  if(listing)return listing;
 }
 // A candle still trading at retrieval (complete:false) is an intraday price, not a close; quotes show it separately.
 const history=h.rows.filter(r=>r.complete!==false).map(r=>({date:r.date,close:r.rawClose})),last=[...history].reverse().find(r=>Number.isFinite(r.close));if(!last)throw Error('No valid supplied daily closes.');const q={provider:'yahoo',symbol:ticker,currency:m.currency,unit:m.currency+' / share',price:last.close,timestamp:last.date,retrievedAt:m.retrievedAt,history,publication:true,sourceUrl:m.sourceUrl};published.set(key,q);if(published.size>32)published.delete(published.keys().next().value);return q;
}
// Direct menu routes have their own chart outside the Markets sheet.
async function chartFeed(desk,quote){
 const {instrument,liveStrip}=await import('./office-live.js');
 if(!desk.isConnected||desk._nativeHistory?.quote!==quote)return;
 const category=desk.dataset.chartCategory;
 const spec=category==='bonds'?instrument('us',quote.symbol):
  instrument(category==='macro'?'index':'future',quote.symbol,{currency:quote.currency,exchange:quote.sourceExchange});
 if(!spec)return;
 if(category==='bonds')spec.category=category;
 if(!desk._sourceStrip){
  const slot=document.createElement('div');
  slot.className='asset-feed';
  desk.querySelector('.market-chart-controls').after(slot);
  desk._feedLife=new AbortController();
  desk._sourceStrip=liveStrip(slot,desk._feedLife.signal);
 }
 desk._sourceStrip(spec);
}
function renderHistory(desk,q,name,range,frequency,longError=null){
 const slot=desk.querySelector('.market-embed-slot'),history=q.history||[],stamp=q.timestamp||q.date;if(!Number.isFinite(q.price)||q.instrumentType!=='FUTURE'&&q.price<=0||!Number.isFinite(Date.parse(stamp)))throw Error('Invalid source observation.');
 const detail=desk.querySelector('[data-chart-acquisition]');if(detail)detail.textContent=(q.note?q.note+' ':'')+'Provider '+(q.provider||'Not supplied')+'. Acquired '+(q.retrievedAt||'Not supplied')+'. '+(q.unit||q.currency)+'.';
 const full=history.filter(o=>typeof o.date==='string'&&(o.close===null||Number.isFinite(o.close)&&(q.instrumentType==='FUTURE'||o.close>0))),values=historyWindow(full,range,frequency),renderWidth=Math.max(220,slot.clientWidth-50),number=new Intl.NumberFormat('en-GB',q.currency==='IDR'?{maximumFractionDigits:0}:{minimumFractionDigits:2,maximumFractionDigits:Math.abs(q.price)<1?4:2}).format(q.price);
 desk._nativeHistory={symbol:desk.querySelector('[data-chart-instrument]').value,quote:q,values,range,frequency};
 if(!['us','idx'].includes(desk.dataset.chartCategory)){
  chartFeed(desk,q).catch(()=>{});
  slot.innerHTML='<div class="market-inline-snapshot compact-market-history">'+nativeMacroChart(values.map(o=>({date:o.date,value:o.close,status:'Provider close'})),{width:renderWidth,height:240,title:name,unit:(q.unit||q.currency).replace(' / share',' per share'),frequency:frequency==='monthly'?'M':frequency==='weekly'?'W':'D',precision:2})+(longError?'<p class="quiet-note">Long history unavailable. Showing the separately dated snapshot history.</p>':'')+'</div>';
  const figure=slot.querySelector('[data-macro-chart]'),sampling=figure?.querySelector(':scope > p.quiet-note'),information=desk.querySelector('[data-chart-special-source]');
  information.replaceChildren();if(sampling){information.append(sampling);const coverage=figure.querySelector('.context-chart-coverage>span');if(coverage)coverage.textContent+=' · sampled display';}
 }else{
 slot.innerHTML=`<div class="market-inline-snapshot"><div class="native-chart-heading"><div><span class="eyebrow">${esc(q.provider&&q.provider!=='yahoo'?q.provider.toUpperCase():'YAHOO FINANCE')} HISTORY</span>${['us','idx'].includes(desk.dataset.chartCategory)&&desk.closest('#market-board')?.dataset.selected===q.symbol?'':'<h4>'+esc(name)+'</h4>'}</div><div class="native-last-close"><strong>${number}</strong><span>History close · ${esc(researchDate(stamp.slice(0,10)))} · ${esc((q.unit||q.currency).replace(' / share',' per share'))}</span></div></div>${values.length?lineFigure([{name:frequency==='daily'?'Source close':frequency==='weekly'?'Last close per week':'Last close per month',values:values.map(o=>o.close)}],values.map(o=>o.date),{title:name+' · '+(frequency==='daily'?'daily':frequency)+' closes',unit:(q.unit||q.currency).replace(' / share',' per share'),width:renderWidth<700?520:920,renderWidth,xLabel:'Source observation date',note:`${values[0].date} → ${values.at(-1).date} · ${values.length} supplied observations. Source close, not total return. Missing observations are not filled.`}):'<p class="quiet-note">No dated observations are available for this window.</p>'}<div class="native-chart-footer"><span>Acquired ${esc(q.retrievedAt?researchDate(q.retrievedAt,{time:true}):'time not supplied')}</span><span>${esc(researchDate(full[0]?.date))} → ${esc(researchDate(full.at(-1)?.date))} available</span></div>${longError?'<p class="quiet-note">Long history unavailable: '+esc(longError)+'. Only the separately labelled snapshot history is shown.</p>':''}</div>`;
 }

 const historyNotes=document.createElement('section');historyNotes.dataset.chartHistoryNotes='';const information=desk.querySelector('[data-chart-special-source]');information.querySelector('[data-chart-history-notes]')?.remove();for(const node of slot.querySelectorAll('.native-chart-footer,.quant-chart > figcaption > span,.market-inline-snapshot > p.quiet-note'))historyNotes.append(node);information.append(historyNotes);
 const availability=desk.querySelector('.market-chart-availability');availability.textContent=(values.length?values[0].date+' → '+values.at(-1).date+' · '+values.length+' '+frequency+' observations. ':'')+'Available history starts '+(full[0]?.date||'unknown')+'. '+(range==='20Y'&&full.length&&new Date(full[0].date).getTime()>new Date(full.at(-1).date).getTime()-20*365.25*86400000?'Source supplies less than 20 years. ':'')+(desk.dataset.chartCategory==='commodities'?'Futures/provider series may roll; not spot or total return. ':'Source closes, not total return. ')+'Not live.'+(q.sourceInstrumentType&&q.sourceInstrumentType!==q.instrumentType?' Provider classification '+q.sourceInstrumentType+'; same contract, exchange and currency retained.':'')+(q.historyRefreshError?' Refresh failed; previously acquired history is retained with its original source date.':'');const fullStatus=document.createElement('p');fullStatus.textContent=availability.textContent;historyNotes.append(fullStatus);availability.textContent=(values.length?researchDate(values[0].date)+' – '+researchDate(values.at(-1).date)+' · '+values.length+' '+frequency+' closes':'No history for this range')+(range==='20Y'&&full.length&&new Date(full[0].date).getTime()>new Date(full.at(-1).date).getTime()-20*365.25*86400000?' · Less than 20 years available':'')+(q.historyRefreshError?' · Retained history':'');desk.dataset.source='snapshot';
}
let fxCache,fxChecked=0;
function renderFxSnapshot(desk,item,range,frequency){
 desk._fxHistory=[item,range,frequency];const detail=desk.querySelector('[data-chart-acquisition]');if(detail)detail.textContent=item.provider+'. Acquired '+item.retrievedAt+'. '+item.unit+'.';const spec=FX_SERIES[item.id],rows=historyWindow(item.observations.map(o=>({date:o.date,close:o.value})),range,frequency).map(o=>({date:o.date,value:o.close,status:o.status||FX_SERIES[item.id].status})),slot=desk.querySelector('.market-embed-slot');
 slot.innerHTML=nativeMacroChart(rows,{width:Math.max(240,slot.clientWidth-32),height:260,precision:4,title:spec.name,unit:spec.unit,frequency:frequency==='monthly'?'M':frequency==='weekly'?'W':'D'});desk.querySelector('[data-chart-special-source]').innerHTML='<details class="fx-source"><summary>Source and definition</summary><p>'+esc(item.provider)+' euro reference rates. '+esc(spec.method)+' '+esc(spec.unit)+'. Completed source days only. Missing values break the line. Weekly and monthly views select the last supplied observation, without filling gaps.</p><p>Acquired '+esc(item.retrievedAt)+'. These are provider observations, not Bank Indonesia JISDOR or an executable exchange rate.</p><a href="'+esc(item.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Original source</a></details>';
 desk.querySelector('[data-chart-provider]').textContent=item.provider;desk.querySelector('.market-chart-availability').textContent=item.refreshError?'Refresh failed. Retaining the dated history acquired '+item.retrievedAt.slice(0,10)+'.':Date.now()-Date.parse(item.retrievedAt)>10*86400000?'Older acquisition. Check the source before use.':'Dated provider history. No portfolio conversion is applied.';desk.dataset.source='snapshot';
}
async function loadFxHistory(desk,symbol,range,frequency,force,ticket){
 if(force||!fxCache||Date.now()-fxChecked>300000){fxCache=validateFxHistory(await readJSON(new URL('./data/fx-history.json',import.meta.url)));fxChecked=Date.now();}
 const item=fxCache.entries.find(e=>e.id===symbol);if(!item||item.error)throw Error(item?.error||'No verified currency history connected.');
 if(desk.isConnected&&desk._chartTicket===ticket&&desk.querySelector('[data-chart-instrument]').value===symbol)renderFxSnapshot(desk,item,range,frequency);
}
async function loadChart(desk,force=false){
 const symbol=desk.querySelector('[data-chart-instrument]').value,list=desk._chartInstruments||CHART_INSTRUMENTS[desk.dataset.chartCategory];if(!list?.some(i=>i[0]===symbol))return;const range=desk.querySelector('[data-chart-range]').value,frequency=desk.querySelector('[data-chart-frequency]').value,ticket=desk._chartTicket=(desk._chartTicket||0)+1,slot=desk.querySelector('.market-embed-slot'),name=list.find(i=>i[0]===symbol)[1];
 if(['us','idx'].includes(desk.dataset.chartCategory))
  mountTape(desk,desk.dataset.chartCategory,symbol.split(':')[1].replace('.','-'),desk.querySelector('.market-chart-controls'));
 if(desk._nativeHistory?.symbol!==symbol)desk._sourceStrip?.(null);
 desk._nativeHistory=null;desk._fxHistory=null;desk.querySelector('[data-chart-provider]').textContent='Office chart · source observations';desk.querySelector('[data-chart-external-slot]').replaceChildren();slot.innerHTML='<p role="status">Reading '+esc(name)+' source history…</p>';desk.querySelector('.market-chart-availability').textContent='Reading only the selected instrument. No source or instrument substitution.';
 try{if(desk.dataset.chartCategory==='fx'){await loadFxHistory(desk,symbol,range,frequency,force,ticket);return;}let q,error=null;if(['us','idx'].includes(desk.dataset.chartCategory))q=await readStockHistory(desk.dataset.chartCategory,symbol,force);else{const source=SNAPSHOT_SYMBOLS[symbol];if(!source)throw Error('No native price history is connected for this currency pair. Its optional provider chart remains available below.');try{q=await readHistoricalQuote(...source,force);}catch(e){error=e.message;if(!readSnapshot)throw e;const r=await readSnapshot(...source,force);if(!r.quote)throw Error(r.error||error);q=r.quote;}}
  if(!desk.isConnected||desk._chartTicket!==ticket||desk.querySelector('[data-chart-instrument]').value!==symbol)return;renderHistory(desk,q,name,range,frequency,error);
 }catch(e){if(!desk.isConnected||desk._chartTicket!==ticket)return;desk.dataset.source='unavailable';desk.querySelector('.market-chart-availability').textContent='Native source history unavailable.';slot.innerHTML='<div class="native-chart-empty"><h4>History unavailable</h4><p>'+esc(e.message)+'</p><p>No replacement instrument, synthetic history or zero price is displayed.</p><button class="secondary" type="button" data-chart-retry>Retry source</button></div>';}
}
function externalChart(desk){
 const symbol=desk.querySelector('[data-chart-instrument]').value,slot=desk.querySelector('[data-chart-external-slot]');if(!EMBED_SYMBOLS.has(symbol)&&!desk._chartDynamic?.has(symbol)){slot.innerHTML='<p class="quiet-note">The original instrument is not verified as available in the public widget. Use the native source chart above. No substitute symbol is used.</p>';return;}
 const theme=document.documentElement.dataset.theme==='dark'?'dark':'light',config={autosize:true,symbol,interval:'D',timezone:'Etc/UTC',theme,style:'2',locale:'en',allow_symbol_change:false,save_image:false,hide_volume:true,hide_side_toolbar:true,backgroundColor:theme==='dark'?'#171b20':'#ffffff',support_host:'https://www.tradingview.com',width:'100%',height:'100%'};const frame=document.createElement('iframe');frame.title=symbol+' — optional TradingView chart';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');frame.referrerPolicy='no-referrer';frame.src='https://s.tradingview.com/embed-widget/advanced-chart/?locale=en#'+encodeURIComponent(JSON.stringify(config));slot.replaceChildren(frame);
}
async function readHistoricalQuote(category,symbol,force=false){
 if(force||Date.now()-historyChecked>15*60*1000)historyPromise=null;historyPromise??=(historyChecked=Date.now(),fetch(historyFeedUrl,{cache:'no-store',signal:AbortSignal.timeout(30000)}).then(async r=>{if(!r.ok)throw Error('Historical source unavailable.');const text=await r.text();if(text.length>16000000)throw Error('Historical feed exceeds size limit.');return validateMarketHistories(JSON.parse(text));}).catch(e=>{historyPromise=null;throw e;}));const feed=await historyPromise,entry=feed.entries.find(e=>e.category===category&&e.symbol===symbol);if(!entry||entry.error)throw Error(entry?.error||'No historical coverage.');return {...entry.quote,...(entry.refreshError?{historyRefreshError:entry.refreshError}:{})};
}
document.addEventListener('click',e=>{const info=e.target.closest('[data-chart-info]');if(info)info.closest('.market-chart-desk').querySelector('.market-chart-info').showModal();if(e.target.closest('[data-chart-info-close]'))e.target.closest('dialog').close();const retry=e.target.closest('[data-chart-retry]');if(retry)loadChart(retry.closest('.market-chart-desk'),true);const external=e.target.closest('[data-chart-external]');if(external)externalChart(external.closest('.market-chart-desk'));});
document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'&&e.target.open)mountMarketViews(e.target);},true);
document.addEventListener('change',e=>{if(e.target.matches('[data-chart-instrument],[data-chart-range],[data-chart-frequency]')){const desk=e.target.closest('.market-chart-desk');if(e.target.matches('[data-chart-instrument]')&&['us','idx'].includes(desk.dataset.chartCategory)){const symbol=e.target.value.split(':')[1].replace('.','-'),board=desk.closest('#market-board'),button=[...(board?.querySelectorAll('[data-inspect]')||[])].find(b=>b.dataset.inspect===symbol);button?.click();}loadChart(desk);}});
new MutationObserver(()=>document.querySelectorAll('.market-chart-desk').forEach(desk=>{if(desk.querySelector('[data-chart-external-slot] iframe'))externalChart(desk);})).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
