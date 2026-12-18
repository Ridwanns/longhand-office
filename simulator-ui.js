import {drawdownHistory,simulationHistory,paperAccount,orderShares,investedStart,advance,stressStudy,entryStudy,sessionStudy} from './simulator-math.js';

function sessionPanel({early,late},assets){
 const [a,b]=assets.map(asset=>esc(asset.ticker));
 const labels=['All sessions','Mon','Tue','Wed','Thu','Fri'];
 if(b)labels.push('After high split','After low split');
 const scale=Math.max(1e-12,...[early,late].flatMap(s=>s.rows.map(r=>Math.abs(r.mean))));
 const cell=({count,mean,up})=>{
  if(!count)return '<td>No sample</td>';
  const width=49*Math.abs(mean)/scale;
  return `<td><b class="${mean<0?'sim-neg':mean>0?'sim-pos':''}">${pct(mean)}
   <svg aria-hidden="true" viewBox="0 0 100 7" preserveAspectRatio="none"><path d="M0 3.5H100 M50 0V7" stroke="var(--cc-edge)"/><rect x="${mean<0?50-width:50}" y="1" width="${width}" height="5" fill="currentColor"/></svg>
   </b>${up} / ${count}</td>`;
 };
 const corr=s=>s.correlation===null?'Unavailable':num(s.correlation);
 return `<details class="sim-days"><summary>Session patterns · ${a} · early vs late</summary>
 <p>Mean open-to-close return for ${a}, then positive sessions / observations. Gross of costs. Compare each weekday with all sessions in the same period.</p>
 <table><thead><tr><th>Session</th><th>First 70%<br>${early.from}<br>${early.to}</th><th>Last 30%<br>${late.from}<br>${late.to}</th></tr></thead>
 <tbody>${labels.map((label,i)=>`<tr><th scope="row">${label}</th>${cell(early.rows[i])}${cell(late.rows[i])}</tr>`).join('')}
 ${b?`<tr><th scope="row">${a} / ${b} correlation</th><td>${corr(early)}</td><td>${corr(late)}</td></tr>`:''}</tbody></table>
 <p>${b?`Sequential SMT study · ${a} and ${b} only. From Tuesday through Thursday, exactly one makes a higher high or lower low versus the previous calendar day. Each split measures the next session in the same sample. Both can occur together. Pearson correlation uses all paired open-to-close returns in each column. It is unavailable for constant returns.`:'Add a related second share to compare highs and lows.'}</p>
 <small>Full study period, independent of the shaded window. Daily adaptation of MatFinOg and Apollo. Small samples, corporate actions and repeated comparisons can mislead.</small></details>`;
}

function recoveryPanel(path){
 const {depths,events}=drawdownHistory(path);
 const last=path.at(-1).date;
 const ranked=events.sort((a,b)=>a.depth-b.depth||a.peak-b.peak);
 if(!ranked.length)return '<h3>Drawdown history</h3><p>No decline below a previous closing high in this sample.</p>';
 const worst=ranked[0].depth;
 const points=depths.map((v,i)=>i+','+(100*v/worst).toFixed(2)).join(' ');
 const open=ranked.find(row=>row.recovery===null);
 const rows=ranked.slice(0,3);
 if(open&&!rows.includes(open))rows.push(open);
 return `<h3>Drawdown history</h3>
 <p>Below the running high · ${depths.filter(v=>v<0).length} of ${path.length-1} sessions</p>
 <svg viewBox="0 0 ${path.length-1} 100" preserveAspectRatio="none" role="img" aria-label="Drawdown from zero to ${pct(worst)}. Deepest decline on ${path[ranked[0].trough].date}.">
 <polygon points="${points} ${path.length-1},0"/><polyline points="${points}" vector-effect="non-scaling-stroke"/></svg>
 <div class="sim-dates"><small>${path[0].date}</small><small>${last}</small></div>
 ${rows.map(({peak,trough,recovery,depth,rebound,duration},i)=>`<details ${i===0?'open':''}>
 <summary>${path[trough].date} <strong>${pct(depth)}</strong></summary>
 <p>Peak ${path[peak].date} · ${trough-peak} sessions to low<br>
 ${recovery===null?'Not recovered by '+last:'Recovered '+path[recovery].date} · ${duration} sessions since peak<br>
 Gain needed at low · ${pct(rebound)}</p></details>`).join('')}
 <small>Deepest three declines plus any open decline. Measured from the latest matching high across the full sample, independent of the rolling window.</small>`;
}

const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:2}):'Unavailable';
const pct=x=>(x>0?'+':'')+num(100*x)+'%';
const metric=(title,value,sign=0)=>`<div><small>${title}</small><strong class="${sign<0?'sim-neg':sign>0?'sim-pos':''}">${value}</strong></div>`;
const options=values=>values.map(v=>`<option>${esc(v)}</option>`).join('');
const button=(id,name)=>`<button type="button" data-sim="${id}">${name}</button>`;
async function published(file){
 const res=await fetch(new URL('./data/'+file,import.meta.url),{credentials:'omit',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error('Unavailable · published history');
 return res.json();
}

// All paths use only the visible observations. No synthetic intermediate bars.
function plot(host,rows,{candles=false,highlight,events=[],second=false,performance=false}={}){
 const w=Math.max(208,host.clientWidth),h=w<430?218:284,right=w-66;
 const values=rows.flatMap(r=>candles?[r.high,r.low]:second?[r.value,r.other]:[r.value]);
 const lo=Math.min(...values),hi=Math.max(...values);
 const x=i=>8+(right-8)*i/Math.max(1,rows.length-1);
 const y=v=>hi===lo?h/2:14+(hi-v)/(hi-lo)*(h-42);
 const line=(key,color)=>`<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" points="${rows.map((r,i)=>x(i)+','+y(r[key])).join(' ')}"/>`;
 const grid=Array.from({length:hi===lo?1:5},(_,i)=>{
  const v=lo+(hi-lo)*i/4;
  return `<path stroke="currentColor" opacity=".13" d="M4 ${y(v)} H${right}"/><text x="${w-1}" text-anchor="end" y="${y(v)+4}">${num(v)}</text>`;
 }).join('');
 const bars=!candles?[]:rows.map((b,i)=>{
  const ink=b.rawClose>=b.open?'var(--gain)':'var(--loss)',width=Math.max(1,(right-8)/rows.length*.64);
  const trade=events.find(e=>e.date===b.date&&e.status==='Filled');
  return `<path d="M${x(i)} ${y(b.low)} V${y(b.high)}" stroke="${ink}"/><rect x="${x(i)-width/2}" width="${width}" y="${Math.min(y(b.open),y(b.rawClose))}" height="${Math.max(1,Math.abs(y(b.open)-y(b.rawClose)))}" fill="${ink}"/>${trade?`<circle cx="${x(i)}" cy="${y(trade.fill)}" r="4" fill="var(--cc-brass)" stroke="var(--cc-ink)"/>`:''}`;
 });
 host.innerHTML=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${candles?'Daily candles':'Performance'} from ${rows[0].date} to ${rows.at(-1).date}">
 ${grid}${highlight?`<rect x="${x(highlight[0])}" width="${Math.max(2,x(highlight[1])-x(highlight[0]))}" y="4" height="${h-26}" fill="var(--cc-brass)" opacity=".19"/>`:''}
 ${candles?bars.join(''):line('value','var(--cc-brass)')}${second?line('other','var(--cc-ink2)'):''}
 <text x="4" y="${h-3}">${rows[0].date}</text><text x="${w-1}" text-anchor="end" y="${h-3}">${rows.at(-1).date}</text>
 <path stroke="var(--cc-brass)" stroke-dasharray="3 4" d="M0 4 V${h-23}"/></svg><output></output>`;
 const guide=host.querySelector('svg>path:last-child'),out=host.querySelector('output');
 let cursor=rows.length-1;
 host.tabIndex=0;
 host.setAttribute('role','group');
 host.setAttribute('aria-label','Inspect chart with left and right arrows, Home or End');
 out.setAttribute('aria-live','off');
 host.onfocus=()=>{out.setAttribute('aria-live','polite');inspect(cursor)};
 host.onblur=()=>out.setAttribute('aria-live','off');
 host.onkeydown=event=>{
  if(event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return;
  const moves={ArrowLeft:cursor-1,ArrowRight:cursor+1,Home:0,End:rows.length-1};
  if(!Object.hasOwn(moves,event.key))return;
  event.preventDefault();
  inspect(Math.min(rows.length-1,Math.max(0,moves[event.key])));
 };
 function inspect(i){
  cursor=i;
  const r=rows[i];
  guide.setAttribute('transform','translate('+x(i)+' 0)');
  out.textContent=r.date+'    '+(r.rawClose?`O ${num(r.open)}   H ${num(r.high)}   L ${num(r.low)}   C ${num(r.rawClose)}   Vol ${num(r.volume)}${!(r.volume>0)?' · No fills':r.review?' · Reviewed':''}`:
   performance?`Paper ${pct(r.value/100)}   Hold ${pct(r.other/100)}`:
   highlight&&second?`Portfolio ${num(r.value)}   Equal weight ${num(r.other)}`:
   second?`All at once ${pct(r.immediate)}   In stages ${pct(r.gradual)}`:`Index ${num(r.value)}`);
 }
 host.onpointermove=e=>{
  const rect=guide.ownerSVGElement.getBoundingClientRect();
  if(rect.width>0)inspect(Math.min(rows.length-1,Math.max(0,Math.round(((e.clientX-rect.left)*w/rect.width-8)/(right-8)*(rows.length-1)))));
 };
 host.onpointerleave=()=>inspect(rows.length-1);
 inspect(rows.length-1);
}

function windowComparison({distribution:d,path,end}){
 const scale=Math.abs(d.episodes[0]?.change||1);
 const rows=d.episodes.map(w=>{
  const width=100*Math.abs(w.change)/scale;
  return `<button type="button" data-sim="period-${w.end}" aria-pressed="${w.end===end}">
   <span>${path[w.start].date} → ${path[w.end].date}</span>
   <svg viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true"><rect width="${width}" height="5" rx="1"/></svg>
   <b>${pct(w.change)}</b></button>`;
 }).join('');
 return `<section class="sim-periods" aria-label="Historical loss windows">
  <h3>Loss windows</h3>
  <p>${d.losses} of ${d.count} rolling windows lost value · Median return ${pct(d.median)}</p>
  <p>Worst 5% · ${pct(d.tailMean)} average across the lowest ${d.tailCount} of ${d.count} windows, rounded up to whole windows.</p>
  ${rows||'<p>No loss in the selected history.</p>'}
  <small>Counts include overlapping periods. Up to three losses are shown, worst first, without reusing daily returns. Select a row to inspect it. Historical sample only.</small>
 </section>`;
}

export async function mountSimulator(panel){
 const host=document.createElement('section');
 host.className='sim';
 panel.prepend(host);
 host.innerHTML=`<div class="sim-row"><h2 tabindex="-1">Simulators</h2><a href="#quant/view/tools">Model workbench</a></div>
 <div class="sim-row" data-tabs>${button('trade','Market replay')}${button('risk','Portfolio stress')}${button('timing','Entry timing')}
 <select aria-label="Replay case" data-case>
  <option value="">Replay a case…</option>
  <option value="US/SPCX/2026-06-15">SPCX · First week</option>
  <option value="US/SHEL/2023-01-23">SHEL · Opening price</option>
  <option value="IDX/BUAH/2022-12-29">BUAH · Split basis</option>
  <option value="IDX/CDIA/2025-07-16">CDIA · Trading volume</option>
 </select>
 <select aria-label="Market" data-exchange><option>US</option><option>IDX</option></select></div>
 <div data-setup></div><div role="status">Loading published sessions…</div><div data-excluded hidden></div><div data-desk></div>`;
 const q=s=>host.querySelector(s),desk=q('[data-desk]'),status=q('[role=status]'),setup=q('[data-setup]');
 let returns=[],catalogue,mode='trade',market='US',assets,capital,bps,account,at,start,end,events,pending,calls,timer,version=0,study,timing,invested=false,stressEnd=null;
 const currency=()=>market==='US'?'USD':'IDR';
 const trade=()=>mode==='trade';
 const field=name=>q('[name="'+name+'"]');
 const action=id=>q('[data-sim="'+id+'"]');
 const bars=()=>assets[0].bars;
 const note=message=>{status.textContent=message;};
 const gaps=q('[data-excluded]');
 function showExclusions(){
  const messages=assets.filter(a=>a.excluded).map(({ticker,excluded:e})=>
   ticker+' · History through '+e.through+' · '+e.date+' excluded · '+e.reason);
  gaps.hidden=!messages.length;
  gaps.replaceChildren(...messages.map(text=>{const p=document.createElement('p');p.textContent=text;return p}));
 }
 const invalidate=()=>{pause();version++;desk.replaceChildren();gaps.hidden=true;gaps.replaceChildren();study=null;assets=null;note('Apply settings to start a new session.');};
 function pause(){
  clearInterval(timer);timer=null;
  if(action('play'))action('play').textContent='Play';
 }
 host.addEventListener('pause',pause);
 function configure(basket=null,run=true){
  stressEnd=null;invested=false;
  invalidate();
  for(const b of q('[data-tabs]').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.sim===mode);
  const tickers=catalogue.filter(e=>e.market===market).map(e=>e.ticker).sort();
  const [first,next]=market==='US'?['AAPL','MSFT']:['BBCA','BBRI'];
  setup.innerHTML=`<datalist id="sim-tickers">${tickers.map(t=>`<option value="${esc(t)}"></option>`).join('')}</datalist>
   <div class="sim-row">${trade()?`<label>Share<input name="ticker" list="sim-tickers" value="${first}" autocomplete="off"></label>
   <label>Start on or after<input type="date" name="date"></label>
   <label>Paper cash · ${currency()}<input type="number" name="cash" value="${market==='US'?10000:100000000}"></label>
   <label>Fee · bp per side<input type="number" name="fee" min="0" step="any" value="0"></label>
   <label>Extra cost · bp per side<input type="number" name="friction" min="0" step="any" value="0"></label>`:
   `<label class="sim-grow">Shares · up to six<input name="basket" value="${first}, ${next}"></label>
    <label>Weights · %<input name="weights" value="60, 40"></label>
    <label>Sessions<select name="length">${options([252,126,63,504,756])}</select></label>`}
   ${button('load',trade()?'Start replay':'Run study')}${trade()?button('random','Random start'):''}</div>`;
  if(basket)[field('basket').value,field('weights').value,field('length').value]=basket;
  if(run)load();
 }
 async function load(random=false){
  invalidate();stressEnd=null;invested=false;note('Reading history…');
  const ticket=version;
  try{
   const names=field(trade()?'ticker':'basket').value.toUpperCase().trim().split(/[,\s]+/);
   const weights=trade()?[100]:field('weights').value.trim().split(/[,\s]+/).map(Number);
   const replayStart=trade()&&!random?field('date').value:null;
   if(names.length>6||weights.length!==names.length)throw Error('Enter one weight per share, up to six.');
   const result=await Promise.all(names.map(async(ticker,i)=>{
    const entry=catalogue.find(e=>e.market===market&&e.ticker===ticker);
    if(!entry||!/^history\/[\w.-]+\.json$/.test(entry.file))throw Error('Unavailable · check the market and ticker.');
    const source=await published(entry.file);
    return {ticker,market:entry.market,weight:weights[i],...simulationHistory(entry,source,replayStart),retrievedAt:source.metadata.retrievedAt,hash:source.metadata.sourceHash};
   }));
   if(ticket!==version)return;
   assets=result;note('');showExclusions();
   if(trade()){
    capital=field('cash').valueAsNumber;bps=field('fee').valueAsNumber;
    const n=bars().length;
    start=random?Math.floor(Math.random()*Math.max(1,n-63)):replayStart?bars().findIndex(b=>b.date>=replayStart):Math.max(0,n-64);
    if(start<0||start>=n-1)throw Error('Unavailable · choose a start with a later session.');
    end=n-1;
    field('date').value=bars()[start].date;
    restart();
   }else buildStudy();
  }catch(e){if(ticket===version){desk.replaceChildren();note(e.message.startsWith('Failed')?'Unavailable · history fetch failed':e.message);}}
 }

 function visibleReviews(asset){
  return asset.reviews.filter(r=>!trade()||r.date<=bars()[at].date);
 }
 function showEvidence(){
  const audit=q('[data-audit]');
  const rows=assets.flatMap(asset=>visibleReviews(asset).map(r=>({...r,ticker:asset.ticker})));
  audit.hidden=!rows.length;
  audit.querySelector('summary').textContent='Source review · '+rows.length+(rows.length===1?' session':' sessions');
  audit.querySelector('div').innerHTML=rows.map(r=>{
   const changes=Object.entries(r.changes).map(([field,value])=>`${field==='rawClose'?'close':field} ${num(r.original[field])} → ${num(value)}`).join(' · ');
   return `<p><b>${esc(r.ticker)}</b>　${esc(r.date)}　${changes}　<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.source)}</a></p>`;
  }).join('');
 }
 const source=()=>`${assets.filter(a=>a.short).map(a=>`<p>${esc(a.ticker)} · Short history from ${a.bars[0].date}. Replay and descriptive studies only. Forecast unavailable.</p>`).join('')}
 <details data-audit hidden><summary></summary><div></div></details>
 <details data-provenance><summary>Snapshot sources</summary>
 ${assets.map(a=>`<p><b>${esc(a.ticker)}</b> · Yahoo Finance · ${currency()} · daily OHLC<br>Retrieved ${esc(a.retrievedAt||'Unavailable')}<br>Source hash · ${esc(a.hash||'Unavailable')}</p>`).join('')}
 </details>
 <footer>Yahoo Finance · ${market} / ${currency()} · daily prices, excluding dividends. Reviewed changes are listed separately. ${button('export','Export session ↓')}</footer>`;
 function restart(){
  pause();note('');
  account=paperAccount(capital,bps,market,field('friction').valueAsNumber);
  if(invested)account=investedStart(account,bars()[start]);
  returns=[];
  at=start;events=[];pending=null;calls=[];
  desk.innerHTML=`<div class="sim-grid"><div>
   <div class="sim-row"><h3>${esc(assets[0].ticker)} <span data-price></span></h3>
   <select aria-label="Chart" name="chart">${options(['Candles','Close','Paper vs hold'])}</select>
   <select aria-label="Chart sessions" name="window">${options([42,21,84])}</select></div>
   <small data-key hidden><b>━ Paper return</b>　━ Buy & hold　·　% since start</small><div data-plot></div><div data-session-note></div><div class="sim-row">${button('restart','↺ Restart')}${button('play','Play')}
   <select aria-label="Sessions per second" name="speed"><option value="1">1×</option><option value="3">3×</option><option value="8">8×</option></select>
   ${button('step','Next session →')}<small data-clock></small></div>
   <div data-stats></div><p data-costs></p></div>
   <aside><div class="sim-row"><h3>Paper order</h3><small>${market==='IDX'?'100 shares per lot · ':''}Day only</small></div>
   <div class="sim-pair"><label>Side<select name="side">${options(['Buy','Sell'])}</select></label>
   <label>Order<select name="type">${options(['Market','Limit','Stop'])}</select></label>
   <label>Shares<input type="number" name="qty" min="${account.lotSize}" step="${account.lotSize}" value="${account.lotSize}"></label>
   <label>Trigger<input type="number" name="price" step="any" disabled></label></div>
   <div class="sim-row">${button('half','50%')}${button('max','Max')}<small>At last close</small></div>
   ${button('queue','Queue order')}<div data-pending></div><small data-order-note aria-live="polite"></small>
   <small>Call the next close</small><div class="sim-row">${button('up','Higher')}${button('down','Lower')}<small data-score></small></div>
   <p>Calls advance one session. Ties are unscored.</p><p>Orders expire after one bar. Market fills at the next open. Limits and stops fill on touch or at the open on a gap.</p>
   </aside></div>
   <div class="sim-row">${button('position',invested?'Restart in cash':'Restart invested')}<small>${stressEnd?'Historical stress window through '+stressEnd+' · selected in hindsight. ':''}${invested?'Starting position valued at the opening session’s close, no entry fee.':'Starting in cash. Restart invested to practise selling through a decline.'}</small></div>
   <h3>Session log</h3><div data-log></div>
   <details><summary>Execution assumptions</summary><p>Cash only. ${market==='IDX'?'Regular market assumption throughout replay · 100 shares per lot.':'Whole shares.'} Fills require positive reported volume and cannot exceed it. Fees and hypothetical extra costs are deducted on each fill. One basis point equals 0.01% of traded value. Extra cost models friction as a cash debit without changing the observed execution price. No queue or tax model. Buy and hold compares closing prices from the replay start without fees. Drawdown uses closing equity. These are historical simulations. Settings reset the session.</p></details>${source()}`;
  drawReplay();
 }
 function drawReplay(){
  const bar=bars()[at],done=at===end,ret=account.equity/capital-1,hold=bar.rawClose/bars()[start].rawClose-1;
  if(returns.length===at-start)returns.push({date:bar.date,value:ret*100,other:hold*100});
  showEvidence();
  q('[data-session-note]').textContent=[bar.review?'Reviewed with '+bar.review.source+' · see Source review below':'',bar.volume>0?'':'No reported volume · orders unavailable for this session'].filter(Boolean).join(' · ');
  q('[data-price]').textContent=num(bar.rawClose)+' '+currency();
  q('[data-clock]').textContent=bar.date+(done?' · Complete':'');
  q('[data-stats]').innerHTML=metric('Equity',num(account.equity))+metric('Paper return',pct(ret),ret)+metric('Buy & hold',pct(hold),hold)+metric('Max drawdown',pct(account.drawdown),account.drawdown)+metric('Cash',num(account.cash))+metric('Shares',num(account.shares))+metric('Fees',num(account.fees))+metric('vs hold',num(100*(ret-hold))+' pp',ret-hold);
  q('[data-costs]').textContent='Execution costs · '+num(account.fees+account.friction)+' '+currency()+' including '+num(account.friction)+' extra · '+num(100*(account.fees+account.friction)/capital)+'% of starting cash';
  for(const id of ['play','step','queue','up','down'])action(id).disabled=done;
  action('queue').disabled=done||!!pending;
  q('[data-pending]').innerHTML=pending?`${pending.side} ${pending.qty} · ${pending.type} ${pending.price??''} ${button('cancel','Cancel')}`:done?'Replay complete':'No open order';
  q('[data-score]').textContent=calls.filter(c=>c.hit).length+' / '+calls.filter(c=>!c.flat).length+' correct';
  q('[data-log]').innerHTML=[...events,...calls].sort((a,b)=>b.date.localeCompare(a.date)).map(e=>
   `<div>${e.date}　${e.side?e.side+' '+e.qty+' · '+e.type+' · '+e.status+(e.fill?' @ '+num(e.fill)+' · fee '+num(e.fee)+' · extra '+num(e.drag):''):e.call+' · '+(e.flat?'Flat':e.hit?'Correct':'Miss')}</div>`).join('')||'No trades or calls yet.';
  redraw();
 }
 function step(call){
  const bar=bars()[at+1],prev=bars()[at];
  const result=advance(account,prev,bar,pending);
  if(call)calls.push({date:bar.date,call,flat:prev.rawClose===bar.rawClose,hit:call==='Higher'?bar.rawClose>prev.rawClose:bar.rawClose<prev.rawClose});
  account=result.account;
  if(result.event)events.push(result.event);
  at++;pending=null;
  if(at===end||result.event)pause();
  drawReplay();
 }
 function orderNote(message){
  q('[data-order-note]').textContent=message;
 }
 function queue(){
  const type=field('type').value,side=field('side').value,qty=field('qty').valueAsNumber;
  const price=type==='Market'?null:field('price').valueAsNumber;
  if(!Number.isSafeInteger(qty)||qty<1||type!=='Market'&&!(price>0))return orderNote('Enter whole shares and a positive trigger for a limit or stop.');
  if(qty%account.lotSize)return orderNote('IDX orders require multiples of 100 shares (1 lot).');
  pending={type,side,qty,price};drawReplay();
 }
 function buildStudy(){
  desk.innerHTML=`<div class="sim-grid"><div><div class="sim-row">
   <h3>${mode==='risk'?'Portfolio · base 100':'Price return · %'}</h3>
   <label>${mode==='risk'?'Rolling sessions':'Invest every N sessions'}<select name="stride">${options([21,1,5,63])}</select></label>
   </div><div data-plot></div>${mode==='risk'?`<div class="sim-row"><label class="sim-scrub">Move the window<input type="range" name="scrub"></label>${button('worst','Worst window')}</div>
   <label class="sim-comparison"><input type="checkbox" name="overlay" checked> Compare equal starting weights · grey</label>`:''}<div data-stats></div>${mode==='risk'?'<div data-periods></div>':''}</div><aside><div data-impact></div>${mode==='risk'?'<div class="sim-depth"></div>':''}</aside></div>
   <p>${assets.map(a=>esc(a.ticker)+' '+a.weight+'%').join('　')} · fractional buy & hold, no fees or rebalancing. ${mode==='risk'?'Drag to inspect any shaded period. The worst window is selected after the fact.':'Each instalment buys the same basket of units at its current price. Idle cash earns zero.'}</p>${source()}`;
  showEvidence();
  calculate();
  if(mode==='risk'){
   const sessions=sessionStudy(assets.slice(0,2).map(a=>a.bars.slice(-study.path.length)));
   desk.insertAdjacentHTML('beforeend',sessionPanel(sessions,assets));
   deskSessions=sessions;
  }
 }
 let deskSessions;
 function calculate(selectedEnd=null){
  const stride=+field('stride').value;
  study=stressStudy(assets,+field('length').value,stride,selectedEnd);
  const {path,worst,start:s,end:e,drop,from,to,recovery,contributions}=study;
  const impact=q('[data-impact]'),stats=q('[data-stats]');
  if(mode==='risk'){
   const depth=q('.sim-depth');
   if(!depth.hasChildNodes())depth.innerHTML=recoveryPanel(path);
   const periods=q('[data-periods]');
   if(periods.dataset.stride!==String(stride)){
    periods.dataset.stride=String(stride);
    periods.innerHTML=windowComparison(study);
   }
   for(const row of periods.querySelectorAll('button'))row.setAttribute('aria-pressed',String(row.dataset.sim==='period-'+e));
   const scrub=field('scrub');
   scrub.min=stride;scrub.max=path.length-1;scrub.value=e;
   scrub.setAttribute('aria-valuetext',path[s].date+' to '+path[e].date);
   stats.innerHTML=metric('Worst '+stride+' sessions',pct(worst),worst)+metric('Peak to trough',pct(drop),drop)+metric('Full return',pct(path.at(-1).value/100-1))+metric('Recovered',drop===0?'No decline':recovery||'Unavailable');
   impact.innerHTML=`<h3>${e===study.worstEnd?'Worst':'Selected'} window · ${pct(study.change)}</h3><p>${path[s].date} → ${path[e].date}</p>${contributions.map(c=>`<div class="sim-row"><b>${esc(c.ticker)}</b><strong class="${c.impact<0?'sim-neg':'sim-pos'}">${num(c.impact*100)} pp</strong>${button('replay-'+esc(c.ticker),'Replay ↗')}</div>`).join('')}
    <p data-equal>Equal weight · ${pct(study.equalChange)} · portfolio difference ${num(100*(study.change-study.equalChange))} pp</p>
    <p>Contribution to the window return, using weights at its start. Replay opens each share at that close with paper cash.</p>
    ${drop<0?`<small>Deepest drawdown</small><p>${path[from].date} → ${path[to].date}</p>`:''}${button('equal','Run equal weights')}`;
  }else{
   timing=entryStudy(path,stride);
   const {immediate,gradual}=timing.at(-1);
   stats.innerHTML=metric('All at once',pct(immediate),immediate)+metric('In stages',pct(gradual),gradual)+metric('Staged lead',num((gradual-immediate)*100)+' pp',gradual-immediate);
   impact.innerHTML=`<h3>Entry schedule</h3><p>Brass tracks a single purchase. Grey tracks equal instalments.</p><small>Close date · cumulative allocation</small><div data-log>${timing.filter((r,i)=>i%stride===0&&i<timing.length-1).map(r=>`<div>${r.date}　${num(r.invested*100)}%</div>`).join('')}</div>`;
  }
  redraw();
 }
 function redraw(){
  const canvas=q('[data-plot]');
  if(!canvas||!assets||!canvas.clientWidth)return;
  if(trade())q('[data-key]').hidden=field('chart').value!=='Paper vs hold';
  if(trade()&&field('chart').value==='Paper vs hold'){
   canvas.onpointermove=canvas.onpointerleave=null;
   if(returns.length<2){
    canvas.onkeydown=canvas.onfocus=canvas.onblur=null;
    for(const attr of ['tabindex','role','aria-label'])canvas.removeAttribute(attr);
    canvas.textContent='Advance one session to compare paper equity with buy and hold.';return;}
   plot(canvas,returns.slice(-Number(field('window').value)),{second:true,performance:true});
  }else if(trade())plot(canvas,bars().slice(Math.max(0,at+1-Number(field('window').value)),at+1).map(r=>({...r,value:r.rawClose})),{candles:field('chart').value==='Candles',events});
  else if(study&&mode==='risk'){
   const second=field('overlay').checked;
   plot(canvas,second?study.path.map(r=>({...r,other:r.equal})):study.path,{highlight:[study.start,study.end],second});
  }
  else if(study)plot(canvas,timing.map(r=>({...r,value:100*r.immediate,other:100*r.gradual})),{second:true});
 }
 function exportSession(){
  const data={mode,market,sources:assets.map(a=>({ticker:a.ticker,weight:a.weight,retrievedAt:a.retrievedAt,hash:a.hash,short:a.short,excluded:a.excluded,reviews:visibleReviews(a)})),
   ...(trade()?{invested,stressEnd,start:bars()[start].date,asOf:bars()[at].date,account,pending,events,calls,returns}:
    {stride:+field('stride').value,study,timing:mode==='timing'?timing:undefined,sessions:mode==='risk'?deskSessions:undefined})};
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  link.download='longhand-'+market+'-'+mode+'.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }
 try{
  catalogue=(await published('manifest.json')).histories;
  configure();
 }catch{note('Unavailable · published catalogue');return;}
 setup.addEventListener('input',invalidate);
 desk.addEventListener('input',e=>{
  pause();
  if(trade())orderNote('');
  if(e.target.name==='scrub')calculate(+e.target.value);
 });
 host.addEventListener('change',e=>{
  const el=e.target;
  if(el.matches('[data-case]')&&el.value){
   const [exchange,ticker,date]=el.value.split('/');
   mode='trade';market=exchange;q('[data-exchange]').value=market;
   configure(null,false);el.value='';
   field('ticker').value=ticker;field('date').value=date;
   load();return;
  }
  if(el.matches('[data-exchange]')){market=el.value;configure();}
  if(el.name==='type')field('price').disabled=el.value==='Market';
  if(el.name==='chart'||el.name==='window'||el.name==='overlay')redraw();
  if(el.name==='stride')calculate();
 });
 host.addEventListener('click',e=>{
  const id=e.target.closest('[data-sim]')?.dataset.sim;
  if(!id)return;
  if(q('[data-order-note]'))orderNote('');
  const wasPlaying=!!timer;pause();note('');
  if(['trade','risk','timing'].includes(id)){
   if(!assets&&mode===id)load();
   if(mode!==id){
    const basket=!trade()&&id!=='trade'?[field('basket').value,field('weights').value,field('length').value]:null;
    mode=id;configure(basket);
   }
  }else if(id==='load'||id==='random')load(id==='random');
  else if(id==='worst')calculate();
  else if(mode==='risk'&&id.startsWith('period-')){
   const windowEnd=Number(id.slice(7));
   if(study?.distribution.episodes.some(w=>w.end===windowEnd))calculate(windowEnd);
  }
  else if(id==='restart')restart();
  else if(id==='position'){
   if(!invested&&capital<bars()[start].rawClose*account.lotSize)return note(market==='IDX'?'Increase paper cash to cover 1 lot (100 shares).':'Increase paper cash to cover one share.');
   invested=!invested;restart();field('side').value=invested?'Sell':'Buy';
  }
  else if(id==='step'||id==='up'||id==='down')step(id==='up'?'Higher':id==='down'?'Lower':null);
  else if(id==='play'&&!wasPlaying){
   action(id).textContent='Pause';
   timer=setInterval(()=>{
    if(!host.isConnected||!host.clientWidth||document.hidden)return pause();
    step();
   },1000/+field('speed').value);
  }else if(id==='queue')queue();
  else if(id==='cancel'){pending=null;drawReplay();}
  else if(id==='max'||id==='half'){
   const qty=orderShares(account,field('side').value,bars()[at].rawClose,id==='half'?0.5:1);
   field('qty').value=qty;
   if(!qty)orderNote(market==='IDX'?'Selected size is below 1 lot (100 shares).':'Selected size is below one share.');
  }else if(id==='equal'){
   field('weights').value=assets.map(()=>100/assets.length).join(', ');load();
  }else if(id.startsWith('replay-')){
   const asset=assets.find(a=>a.ticker===id.slice(7));
   const date=study.path[study.start].date,last=study.path[study.end].date;
   mode='trade';configure(null,false);
   field('ticker').value=asset.ticker;field('date').value=date;
   assets=[{...asset,weight:100}];showExclusions();capital=field('cash').valueAsNumber;bps=0;
   start=bars().findIndex(b=>b.date===date);end=bars().findIndex(b=>b.date===last);
   stressEnd=last;restart();
  }else if(id==='export')exportSession();
 });
 const observer=new ResizeObserver(()=>{if(!host.isConnected)observer.disconnect();else redraw();});
 observer.observe(host);
}
