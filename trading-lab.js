import {rail} from './trading-drawings.js';
import {marketStudy} from './trading-study.js';
import {sessions,weekly,monthly,strategies,indicators,forecasts,backtest} from './trading-math.js';
import {mountChart} from './trading-chart.js';

const pct=v=>Number.isFinite(v)?(100*v).toFixed(2)+'%':'—';
const fmt=v=>v.toLocaleString('en-US',{maximumFractionDigits:2});
const label=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const key=r=>r.market+':'+r.ticker;
const read=async(file,signal)=>{
 const response=await fetch(new URL('./data/'+file,import.meta.url),{signal:AbortSignal.any([signal,AbortSignal.timeout(18000)]),credentials:'omit'});
 if(!response.ok)throw Error('Published history unavailable.');
 return response.json();
};
const template=`<div class="tl-instrument">
 <form role="search" aria-label="Find daily history">
  <input aria-label="Symbol or company" type="search" autocomplete="off" spellcheck="false" placeholder="Find a symbol" maxlength="60">
  <button type="submit" aria-label="Load chart"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg></button>
  <div class="tl-matches" hidden></div>
 </form>
 <div class="tl-name"></div><strong data-price></strong><span data-change></span><small data-asof></small>
</div>
<p role="status" class="tl-status"></p>
<div class="tl-data" hidden>
 <div class="tl-toolbar">
  <div role="group" aria-label="Bar interval"><button data-period="day" aria-pressed="true">1D</button><button data-period="week" aria-pressed="false">1W</button><button data-period="month" aria-pressed="false">1M</button></div>
  <select aria-label="Chart type" name="style"><option value="candles">Candles</option><option value="bars">OHLC</option><option value="line">Line</option><option value="area">Area</option></select>
  <select aria-label="Price overlay" name="overlay"><option value="ema">EMA 20 / 50</option><option value="bands">Bollinger 20</option><option value="sma">SMA trio</option><option value="channel">Donchian 20</option><option value="keltner">Keltner 20</option><option value="vwma">VWMA 20</option><option value="none">No overlay</option></select>
  <select aria-label="Lower indicator" name="lower"><option value="rsi">RSI</option><option value="macd">MACD</option><option value="atr">ATR</option><option value="adx">ADX</option><option value="stoch">Stoch</option><option value="mfi">MFI</option><option value="obv">OBV</option><option value="roc">ROC</option><option value="cci">CCI</option><option value="none">None</option></select>
  <button data-settings title="Chart settings" aria-label="Chart settings" aria-expanded="false"><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><path d="M2 7h4m6 0h10M2 17h10m6 0h4"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg></button>
  <div class="tl-zoom"><button data-zoom="1.35" aria-label="Zoom out">−</button><button data-zoom=".75" aria-label="Zoom in">+</button><button data-end aria-label="Return to latest bar">Latest</button>
   <button data-png title="Save PNG" aria-label="Save chart as PNG"><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/></svg></button>
   <button data-expand title="Full screen" aria-label="Full screen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 10V3h7m4 0h7v7m0 4v7h-7m-4 0H3v-7"/></svg></button>
  </div>
 </div>
 <div class="tl-settings" hidden>
  <label>EMA <input name="fast" type="number" min="2" max="500" required value="20"></label>
  <label>EMA <input name="slow" type="number" min="2" max="500" required value="50"></label>
  <button data-flag="volume" aria-pressed="true">Volume</button>
  <button data-flag="fills" aria-pressed="true">Daily fills</button>
  <button data-flag="log" aria-pressed="false">Log scale</button>
 </div>
 <p class="tl-guide" role="status"></p>
 <div class="tl-readout"></div>
 <div class="tl-workspace"><div class="tl-rail" role="group" aria-label="Drawing tools">${rail}</div><div class="tl-plot"><canvas tabindex="0" aria-label="Historical price and volume. Arrow keys inspect bars, plus and minus zoom. Home and End navigate history."></canvas></div></div>
 <div class="tl-footer">
  <div class="tl-range" role="group" aria-label="Bars in view"><button data-count="30">30</button><button data-count="63">63</button><button data-count="126">126</button><button data-count="252">252</button><button data-count="5000">All</button></div>
  <span data-note></span>
 </div>
 <section class="tl-test" aria-label="Historical strategy test">
  <div class="tl-config"><h3>Strategy test</h3>
   <select name="model" aria-label="Strategy">${Object.entries(strategies).map(([id,title])=>`<option value="${id}" ${id==='blend'?'selected':''}>${title}</option>`).join('')}</select>
   <label>Fee <input type="number" min="0" max="200" step="any" name="fee" value="5"> bp</label>
   <label>Slippage <input type="number" min="0" max="200" step="any" name="slip" value="5"> bp</label>
  </div>
  <p data-test-status role="status"></p>
  <div class="tl-results" hidden>
   <div class="tl-stats"></div>
   <div class="tl-performance"><svg viewBox="0 0 900 108" preserveAspectRatio="none" role="img" aria-label="Strategy in gold and buy and hold in blue, starting at one"></svg></div>
   <div class="tl-footer"><span data-window></span><span data-risk></span></div>
   <details><summary>Model &amp; fills</summary>
    <p data-fit></p><p data-model></p>
    <p>Long or cash. A close signal trades at the next daily close. Costs apply on each change in allocation, including liquidation on the last bar. The benchmark pays the same costs. Cash earns zero. Sharpe uses 252 sessions per year and a zero risk-free rate.</p>
    <p>Adjusted closes drive the test. The chart uses raw prices. Switching the chart interval leaves the daily strategy unchanged. Historical simulations exclude taxes, liquidity constraints and financing. Results do not predict future returns.</p>
    <div class="tl-fills"></div>
   </details>
  </div>
 </section>
 <section class="tl-study" aria-label="Market study">
  <div class="tl-config"><h3>Market study</h3>
   <div><button data-market="US" aria-pressed="true">US</button><button data-market="IDX" aria-pressed="false">IDX</button></div>
   <select name="window" aria-label="Historical test period"></select>
  </div>
  <p data-sample></p>
  <div class="tl-metrics" role="group" aria-label="Displayed statistic">
   <button data-column="2" aria-pressed="true">Net</button><button data-column="3">Beat hold</button><button data-column="4">DD</button><button data-column="5">2× cost</button><button data-column="6">240+</button><button data-column="7">Weight</button>
  </div>
  <div class="tl-table" data-visible="2" role="region" aria-label="Strategy comparison" tabindex="0">
   <table><thead><tr><th>Strategy</th><th>Net</th><th>Beat hold</th><th>Max DD</th><th>2× costs</th><th>240+ days</th><th>Avg weight</th></tr></thead><tbody></tbody></table>
  </div>
  <details><summary>Sample &amp; limitations</summary>
   <p data-limits></p>
   <p>Each period starts in cash. Returns and maximum drawdowns are medians across stocks. Beat hold counts stocks that did better than their own buy-and-hold return. Avg weight is the mean fraction invested over time and across stocks. Holding only cash returns 0%. The 240+ column recalculates median return for stocks with positive volume on 240 or more of the 253 dates.</p>
   <p>These are historical stock tests, not a portfolio. The sample requires a matching calendar, 826 sessions and adjusted prices through the cutoff. Current listings can omit delisted stocks. Simulated fills ignore trading suspensions, order size and taxes.</p>
  </details>
 </section>
 <details class="tl-method"><summary>Chart details</summary><p data-provider></p>
 <p>Drag to pan. Scroll or pinch to zoom. Use arrow keys to inspect bars. Drag a drawing handle to edit it. Drawings last while this lab is open. Weekly and monthly bars end on the last available session, so the current interval may be partial. Incomplete OHLC bars show only a closing tick.</p>
 <p>Volume uses the tallest visible bar as its scale. EMA lengths are adjustable. SMA uses 20, 50 and 200 bars. Donchian uses the 20-bar range. Keltner uses EMA 20 ± twice ATR 14. VWMA weights the last 20 closes by volume. Anchored VWAP starts at the chosen bar, weights typical prices by volume and stops at missing data. Bollinger bands use two population standard deviations. RSI and ATR use Wilder smoothing over 14 periods. MACD uses 12, 26 and 9. Triangles mark simulated daily buys and sells.</p></details>
</div>`;

export function mountTradingLab(host,instrument){
 host.insertAdjacentHTML('beforeend',template);
 const $=s=>host.querySelector(s),form=$('form'),input=$('input'),matches=$('.tl-matches'),status=$('.tl-status');
 const chart=mountChart($('canvas'),$('.tl-readout'),(event,active)=>{
  if(event==='zoom')syncRange(0);
  if(event==='drawing'){
   for(const btn of host.querySelectorAll('[data-tool]')){
    const id=btn.dataset.tool;
    if(['undo','redo','clear'].includes(id))btn.disabled=!active[id];
    else btn.setAttribute('aria-pressed',String(id==='hide'?active.hidden:id==='snap'?active.snap:id===active.mode));
   }
   $('.tl-guide').textContent=active.guide;
   $('canvas').style.touchAction=active.mode==='cursor'?'pan-y':'none';
  }
 });
 const expand=$('[data-expand]');
 expand.hidden=!document.fullscreenEnabled;
 host.onfullscreenchange=()=>{
  const label=document.fullscreenElement===host?'Exit full screen':'Full screen';
  expand.title=label;expand.setAttribute('aria-label',label);
 };
 let catalogue=[],selected,request,daily=[],bars=[],signals,period='day',marks=[],gone=false;
 const controller=new AbortController();
 const syncRange=count=>host.querySelectorAll('[data-count]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.count===count)));
 const initialCount=()=>host.clientWidth<600?63:126;
 let fast=20,slow=50;
 const overlay=$('[name=overlay]');
 function draw(){
  bars=period==='week'?weekly(daily):period==='month'?monthly(daily):daily;
  const count=initialCount();syncRange(count);
  chart.set(bars,indicators(bars,fast,slow),period==='day'?marks:[],{count,fast,slow,key:key(selected)+' '+period,overlayTitle:overlay.selectedOptions[0].text});
  $('[data-note]').textContent=bars.length+({week:' weekly',month:' monthly',day:' daily'})[period]+' bars · Raw '+selected.currency;
 }
 const windowSelect=$('[name=window]');
 let market='US';
 function study(next){
  if(next)market=next;
  const {count,available,periods,omit}=marketStudy.markets[market];
  if(next){
   for(const btn of host.querySelectorAll('[data-market]'))btn.setAttribute('aria-pressed',String(btn.dataset.market===market));
   const old=windowSelect.value||'1';
   windowSelect.replaceChildren(...periods.map(({start,end},i)=>new Option(label(start)+' – '+label(end),i)));
   windowSelect.value=old;
  }
  const {models,benchmark,thin,sensitivity}=periods[windowSelect.value];
  $('[data-sample]').textContent=count+' stocks · 252 sessions · Medians · Fixed '+marketStudy.fee+' bp fee + '+marketStudy.slip+' bp slippage per side';
  $('[data-limits]').textContent='Snapshot '+label(marketStudy.cutoff)+' · '+available+' histories. '+Object.entries(omit).map(([reason,n])=>reason+' ('+n+')').join(', ')+'. Below 240 positive-volume dates in this period ('+thin+').';
  $('.tl-study tbody').replaceChildren(...Object.entries({...models,hold:benchmark}).map(([id,r])=>{
   const tr=document.createElement('tr');
   if(id===$('[name=model]').value)tr.className='chosen';
   for(const t of [strategies[id]||'Buy & hold',pct(r.median),pct(r.beat),pct(r.drawdown),pct(r.stress),pct(sensitivity[id]),pct(id==='hold'?1:r.exposure)]){
    const cell=tr.insertCell();cell.textContent=t;
   }
   if(id!=='hold'){
    const button=document.createElement('button');
    button.type='button';button.textContent=strategies[id];button.title='Test on '+(selected?.ticker||'selected symbol');
    button.dataset.strategy=id;tr.cells[0].replaceChildren(button);
   }
   return tr;
  }));
 }
 study('US');windowSelect.onchange=()=>study();
 function strategy(){
  $('.tl-test h3').textContent='Strategy test · '+selected.ticker;
  const results=$('.tl-results'),error=$('[data-test-status]'),model=$('[name=model]').value;
  try{
   if(!signals)signals=forecasts(daily);
   const test=backtest(daily,signals,model,$('[name=fee]').valueAsNumber,$('[name=slip]').valueAsNumber);
   error.textContent='';results.hidden=false;marks=test.events;
   const stats=[['Net return',pct(test.net)],['Buy & hold',pct(test.hold)],['Max drawdown',pct(test.drawdown)],['Sharpe',test.sharpe?.toFixed(2)??'—'],['Exposure',pct(test.exposure)],['Trades',test.trades]];
   $('.tl-stats').replaceChildren(...stats.map(([title,val])=>{
    const box=document.createElement('div'),number=document.createElement('strong');
    box.textContent=title;number.textContent=val;box.append(number);return box;
   }));
   const path=[{equity:1,hold:1},...test.path],all=path.flatMap(p=>[p.hold,p.equity]),min=Math.min(...all),max=Math.max(...all);
   const svg=$('.tl-performance svg');
   svg.replaceChildren(...['hold','equity'].map(field=>{
    const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    line.setAttribute('points',path.map((p,i)=>i*900/(path.length-1)+','+(102-96*(p[field]-min)/(max-min||1))).join(' '));
    line.setAttribute('class',field);return line;
   }));
   $('[data-window]').textContent=label(test.path[0].date)+' – '+label(test.path.at(-1).date);
   $('[data-risk]').textContent='Same trades at 2× costs   '+pct(test.stress);
   const latest=signals.at(-1);
   const info={
    managed:'Positive adjusted returns over 63, 126 and 252 sessions each contribute one third of the risk budget.',
    breakout:'Enter above the previous 55 closing prices. Exit below the previous 20.',
    consensus:'Both 5 and 20 session log return estimates must exceed round-trip costs. Ridge fits 232 matured, volatility-scaled, clipped outcomes per horizon every 20 sessions. Targets start at the next close.',
   };
   const ridge='Rolling ridge uses 5, 21 and 63 session log returns, 20-session volatility and distance from EMA 50. It forecasts five-session log returns with 252 matured samples, penalty 25 and a refit every 20 sessions. The forecast must exceed round-trip costs. ';
   const risk=' Size targets 15% annual volatility, capped at 100% invested. Daily volatility uses the largest of 20 and 63 session estimates and a 1% floor. Rebalance at a 10 percentage point gap or on entry and exit.';
   $('[data-fit]').textContent='Turnover '+fmt(test.turnover)+'× · '+(model==='consensus'?'5 / 20 sessions   '+pct(latest.five)+' / '+pct(latest.twenty)+' · Last fit '+label(latest.trainedThrough):
    info[model]?'Latest risk cap '+pct(latest.riskWeight):model==='trend'?'EMA 20 '+(latest.trend?'above':'at or below')+' EMA 50':
    'Five-session estimate '+pct(latest.ridge)+' · Last fit '+label(latest.trainedThrough));
   $('[data-model]').textContent=info[model]?info[model]+risk:(model==='trend'?'':ridge)+(model==='ridge'?'':'The 20-session EMA must exceed the 50-session EMA.');
   $('.tl-fills').replaceChildren(...test.events.map(event=>{
    const row=document.createElement('div');
    row.textContent=label(event.date)+' · '+event.side+' to '+pct(event.weight)+' · '+fmt(daily[event.index].adjusted)+' '+selected.currency;
    return row;
   }));
  }catch(e){results.hidden=true;error.textContent=e.message;marks=[]}
 }
 async function load(item){
  request?.abort();request=new AbortController();
  const own=request;
  selected=item;matches.hidden=true;input.value=key(item);
  $('.tl-data').hidden=true;status.textContent='Loading daily history…';
  for(const s of ['.tl-name','[data-price]','[data-change]','[data-asof]'])$(s).textContent='';
  try{
   if(item.file!=='history/'+item.market+'-'+item.ticker+'.json')throw Error('Listing path mismatch.');
   if(!/^history\/(US|IDX)-[A-Z0-9.-]+\.json$/.test(item.file))throw Error('Invalid history path.');
   const data=await read(item.file,own.signal);
   if(gone||request!==own)return;
   daily=sessions(data,item);signals=null;
   const last=daily.at(-1),change=daily.length>1?last.close/daily.at(-2).close-1:null;
   $('.tl-name').textContent=item.name;
   $('[data-price]').textContent=fmt(last.close)+' '+item.currency;
   $('[data-change]').textContent=change===null?'':(change>0?'+':'')+pct(change);
   $('[data-change]').className=change<0?'negative':'positive';
   $('[data-asof]').textContent='Daily close · '+label(last.date);
   $('[data-provider]').textContent=[data.metadata.provider,key(item),item.currency,'Published through '+item.modelCutoff].filter(Boolean).join(' · ');
   status.textContent='';$('.tl-data').hidden=false;strategy();draw();study(item.market);
  }catch(e){if(request===own&&!gone)status.textContent=e.message+' Choose another symbol.'}
 }
 function search(){
  const query=input.value.toUpperCase().trim();
  const exact=catalogue.filter(r=>key(r)===query||r.ticker===query);
  const rows=exact.concat(catalogue.filter(r=>!exact.includes(r)&&(key(r)+' '+r.name).toUpperCase().includes(query))).slice(0,7);
  matches.replaceChildren(...rows.map(r=>{
   const button=document.createElement('button');
   button.type='button';button.textContent=key(r)+'   '+r.name;button.onclick=()=>{load(r);input.focus()};return button;
  }));
  if(!rows.length)matches.textContent='No matching history';
  matches.hidden=false;return rows;
 }
 input.oninput=search;
 input.onfocus=()=>input.select();
 input.addEventListener('click',()=>{if(selected&&input.value===key(selected))input.select()});
 form.onsubmit=e=>{
  e.preventDefault();const rows=search(),query=input.value.trim().toUpperCase();
  if(!query){input.focus();return}
  if(rows.length&&(rows.length===1||key(rows[0])===query||rows[0].ticker===query&&rows[1]?.ticker!==query))load(rows[0]);
 };
 form.onfocusout=e=>{if(!form.contains(e.relatedTarget)){matches.hidden=true;if(selected)input.value=key(selected)}};
 form.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();matches.hidden=true;input.value=selected?key(selected):'';input.focus();e.stopPropagation()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();if(matches.hidden)search();
   const buttons=[input,...matches.children],i=buttons.indexOf(e.target);
   buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
  }
 };
 host.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn||!daily.length)return;
  if(btn.hasAttribute('data-period')){
   if(period===btn.dataset.period)return;
   period=btn.dataset.period;host.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));draw();
  }
  if(btn===expand){
   const action=document.fullscreenElement===host?document.exitFullscreen():host.requestFullscreen();
   action.catch(()=>{status.textContent='Full screen unavailable in this window.'});
  }
  if(btn.dataset.tool){chart.tool(btn.dataset.tool);$('canvas').focus({preventScroll:true})}
  if(btn.dataset.market)study(btn.dataset.market);
  if(btn.dataset.strategy){
   const model=$('[name=model]');
   model.value=btn.dataset.strategy;model.dispatchEvent(new Event('input',{bubbles:true}));
   model.focus({preventScroll:true});$('.tl-test').scrollIntoView({block:'start'});
  }
  if(btn.dataset.column){
   $('.tl-table').dataset.visible=btn.dataset.column;
   for(const b of host.querySelectorAll('[data-column]'))b.setAttribute('aria-pressed',String(b===btn));
  }
  if(btn.hasAttribute('data-png'))chart.snapshot();
  if(btn.hasAttribute('data-settings')){
   const settings=$('.tl-settings');settings.hidden=!settings.hidden;btn.setAttribute('aria-expanded',String(!settings.hidden));
  }
  if(btn.dataset.flag){
   const on=btn.getAttribute('aria-pressed')!=='true';btn.setAttribute('aria-pressed',String(on));chart.change({[btn.dataset.flag]:on});
  }
  if(btn.dataset.zoom){chart.zoom(+btn.dataset.zoom);syncRange(0)}
  if(btn.hasAttribute('data-end'))chart.latest();
  if(btn.dataset.count){chart.change({count:+btn.dataset.count});syncRange(+btn.dataset.count)}
 });
 for(const name of ['style','overlay','lower'])$('[name='+name+']').onchange=e=>chart.change({[name]:e.target.value,overlayTitle:overlay.selectedOptions[0].text});
 for(const name of ['fast','slow'])$('[name='+name+']').onchange=e=>{
  const input=e.target;
  if(!input.reportValidity()){input.value=name==='fast'?fast:slow;return}
  if(name==='fast')fast=input.valueAsNumber;else slow=input.valueAsNumber;
  overlay.options[0].text='EMA '+fast+' / '+slow;overlay.value='ema';chart.change({overlay:'ema'});
  chart.set(bars,indicators(bars,fast,slow),period==='day'?marks:[],{fast,slow,key:key(selected)+' '+period});
 };
 $('.tl-config').oninput=()=>{strategy();chart.fills(period==='day'?marks:[]);study()};
 status.textContent='Reading published symbols…';
 read('manifest.json',controller.signal).then(data=>{
  if(gone)return;
  catalogue=data.histories.filter(r=>r.modelCutoff);
  const wanted=instrument?key(instrument):'US:NVDA';
  const item=catalogue.find(r=>key(r)===wanted);
  if(input.value){search();status.textContent='';return}
  if(item)load(item);else status.textContent=wanted+' has no completed history. Search for a symbol.';
 }).catch(e=>{if(!gone)status.textContent=e.message});
 return ()=>{gone=true;request?.abort();controller.abort();chart.destroy()};
}
