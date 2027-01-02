import {models} from './market-models.js';
import {ruleSummary} from './smart-screener.js';
import {changesFor,horizons} from './strategy-book.js';
import {signalFor} from './signal-math.js';
import {insights} from './market-insights.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const count=x=>x.toLocaleString('en-US');
const number=(x,unit='')=>Number.isFinite(x)?x.toFixed(2)+unit:'—';
const signed=(x,unit='%')=>Number.isFinite(x)?(x>0?'+':'')+number(x,unit):'—';
const move=(x,unit)=>`<span class="${x>0?'mi-up':x<0?'mi-down':''}">${signed(x,unit)}</span>`;
const date=x=>new Date(x+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const indexName=g=>g.market==='US'?'S&P 500':'IDX Composite';
const button=(attrs,label,disabled=false)=>`<button type="button" ${attrs}${disabled?' disabled':''}>${label}</button>`;
const action=(key,id,label,disabled)=>button('data-'+key+'="'+id+'"',label,disabled);
export const toolNames={alerts:'Screen alerts',compare:'Compare stocks',performance:'Strategy performance',...insights};
export function researchBar(active,books,m,signals=false){
 const {screens,picks,runs}=books[m].data;
 const unread=books.map(book=>book.data.screens.filter(s=>changesFor(s).unread).length);
 const counts={alerts:unread[m]?unread[m]+' new':screens.length,compare:picks.length+' / 5',performance:runs.length};
 const paths={alerts:'M5 16h14l-2-3V9a5 5 0 0 0-10 0v4zM10 20h4M12 4V2',
  heatmap:'M3 3h18v18H3zM3 12h18M12 3v18M17 12v9',report:'M5 3h10l4 4v14H5zM9 8h3M9 12h6M9 16h6',
  regime:'M2 12h5l3-8 4 16 3-8h5',
  compare:'M4 19V9h4v10zM10 19V4h4v15zM16 19v-7h4v7z',performance:'M3 5v14h18M6 15l5-6 4 3 6-8M17 4h4v4'};
 return `<div class="research-tabs" role="group" aria-label="Stock research tools">
  ${Object.entries(toolNames).map(([k,label])=>button(`data-research="${k}" aria-controls="scan-research" aria-expanded="${k===active}"`,
   `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>${label}${k in counts?`<span>${counts[k]}</span>`:''}`)).join('')}
  ${unread[1-m]?button('data-other-alerts',books[1-m].data.market+' · '+unread[1-m]+' new') :''}
  ${signals?button('class="signals-link" data-signals','Stock Signals'):''}</div>`;
}
export function compareChoice(ticker,picks){
 const active=picks.includes(ticker);
 const label=(active?'Remove from comparison':'Compare')+' '+ticker;
 return `<label class="compare-choice" title="${label}"><input type="checkbox" data-pick="${ticker}" aria-label="${label}" ${active?'checked':''}><span aria-hidden="true"></span></label>`;
}
const badge=(tickers,limit=6)=>esc(tickers.slice(0,limit).join(', '))+(tickers.length>limit?' +'+count(tickers.length-limit):'');
function members(key,j,items){
 return action(key,j,`${key==='entered'?'Entered':'Left'} <strong>${count(items.length)}</strong>`,!items.length)+
  (items.length?`<small>${badge(items,4)}</small>`:'');
}
function alerts(g,{screens}){
 return `<p>Save filters in Smart Screener. Each alert compares the latest close with the last distinct close you viewed. Check for updates here or leave this view open for hourly checks.</p>
  ${screens.length?screens.map((s,j)=>{
   const {entered,left,unread}=changesFor(s);
   return `<article class="strategy-item" data-saved="${j}">
    <div class="strategy-head"><h4>${esc(s.name)} ${unread?'<small>New</small>':''}</h4>
     <span>${s.pending?'Waiting for data':(s.prior?date(s.prior.date)+' → ':'')+date(s.last.date)} · ${horizons[s.i]} sessions</span></div>
    <p>${esc(ruleSummary(s.rules))}</p>
    ${s.pending?`<p>${esc(s.pending)}${s.last?' Last valid close on '+date(s.last.date)+'.':''}</p>`:`<div class="research-counters">
     <div>${action('open-saved',j,`Matches <strong>${count(s.last.tickers.length)}</strong>`)}<small>${badge(s.last.tickers)}</small></div>
     ${s.prior?`<div>${members('entered',j,entered)}</div><div>${members('left',j,left)}</div>`:'<p>First close recorded. Changes will appear after the next observed close.</p>'}
    </div>`}
    <div class="screen-actions">
     ${action('load-saved',j,'Load filters')+action('compare-saved',j,'Compare top five',s.pending||!s.last?.tickers.length)+action('track-saved',j,'Track matches',s.pending||!s.last?.tickers.length)}
     ${Object.hasOwn(models,s.rules.model)?button(`data-test-preset="${s.rules.model}" data-test-window="${s.i}"`,'Backtest base preset'):''}
     ${unread?action('read-screen',j,'Mark read'):''}${action('mute-screen',j,s.muted?'Resume alerts':'Mute alerts')+action('remove-screen',j,'Delete screen')}
    </div>
   </article>`;
  }).join(''):`<div class="research-empty">No saved screens in ${g.market}. ${button('data-build-screen','Create a screen')}</div>`}
  <p>Membership follows the saved rules, including any watchlist filters. A missing input or listing can take a stock out of a screen. Alerts appear in this workspace only.</p>`;
}

function comparisonPlot(g,rows,picks,i){
 const h=horizons[i],base=g.history.slice(-h-1);
 if(base.length!==h+1)return '';
 const lines=[...rows.map(r=>r?.returns[i]?r.path.slice(-h-1):null),base.map(p=>p.close)]
  .map(path=>path?.map(v=>100*(v/path[0]-1)));
 const values=lines.filter(Boolean).flat(),lo=Math.min(0,...values),hi=Math.max(0,...values);
 const y=v=>12+144*(hi-v)/(hi-lo||1);
 return `<figure class="compare-plot" aria-label="Cumulative adjusted returns over ${h} sessions">
  <div><span>${signed(hi)}</span><span>${signed(lo)}</span></div>
  <svg viewBox="0 0 900 168" preserveAspectRatio="none" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="${h}" aria-valuenow="${h}" aria-valuetext="${date(base.at(-1).date)}" aria-label="Inspect returns by session">
   <path class="chart-guide" d="M0 12h900M0 ${y(0)}h900M0 156h900"/>
   ${lines.map((line,j)=>line?`<polyline class="line-${j===rows.length?'index':j}" points="${line.map((v,k)=>(k*900/h).toFixed(2)+','+y(v).toFixed(2)).join(' ')}"/>`:'').join('')}
   <line x1="900" x2="900" y1="0" y2="168" class="compare-cursor"/>
  </svg><figcaption><span>${date(base[0].date)}</span><span>${date(base.at(-1).date)}</span></figcaption>
  <div class="compare-legend"><time>${date(base.at(-1).date)}</time>
   ${lines.map((line,j)=>`<span class="line-${j===rows.length?'index':j}">${picks[j]||indexName(g)} <strong>${signed(line?.at(-1))}</strong></span>`).join('')}
  </div>
 </figure>`;
}
export function bindPlot(panel,g,picks,i){
 const svg=panel.querySelector('.compare-plot svg');
 if(!svg)return;
 const h=horizons[i],timeline=g.history.slice(-h-1),cursor=svg.querySelector('.compare-cursor');
 const labels=panel.querySelectorAll('.compare-legend strong');
 const paths=picks.map(t=>{
  const row=g.rows.find(r=>r.ticker===t);
  return row?.returns[i]?row.path.slice(-h-1):null;
 });
 paths.push(timeline.map(p=>p.close));
 function inspect(k){
  k=Math.min(h,Math.max(0,k));
  const label=date(timeline[k].date);
  panel.querySelector('.compare-legend time').textContent=label;
  cursor.setAttribute('x1',900*k/h);cursor.setAttribute('x2',900*k/h);
  labels.forEach((el,j)=>{
   const path=paths[j];
   el.textContent=path?signed(100*(path[k]/path[0]-1)):'—';
  });
  svg.setAttribute('aria-valuenow',k);
  svg.setAttribute('aria-valuetext',label+' · '+[...labels].map(el=>el.parentElement.textContent).join(', '));
 }
 svg.onpointermove=svg.onpointerdown=e=>{
  const rect=svg.getBoundingClientRect();
  inspect(Math.round(h*(e.clientX-rect.left)/rect.width));
 };
 svg.onkeydown=e=>{
  const k=+svg.getAttribute('aria-valuenow');
  const to={Home:0,End:h,ArrowLeft:k-1,ArrowRight:k+1,ArrowDown:k-1,ArrowUp:k+1};
  if(Object.hasOwn(to,e.key)){e.preventDefault();inspect(to[e.key]);}
 };
 inspect(h);
}
function comparison(g,{picks},state,i,results){
 const rows=picks.map(t=>g.rows.find(r=>r.ticker===t));
 const metrics=[
  ['Sector',r=>esc(r.sector||'Unclassified')],
  ['1 day',r=>move(r.day)],
  [horizons[i]+' sessions',r=>move(r.returns[i]?.[0])],
  ['vs index',r=>move(r.returns[i]?.[1],' pp')],
  ['Sector vs index',r=>move(state.sectorMap.get(r.sector)?.spread,' pp')],
  ['Sector change',r=>move(state.sectorMap.get(r.sector)?.delta,' pp')],
  ['Earnings yield',r=>move(r.finance?.yield)],
  ['Trailing P/E',r=>number(r.pe,'×')],
  ['Momentum rank',r=>number(r.windows[i]?.momentum)],
  ['Profitability rank',r=>number(r.profitRank)],
  ['Risk rank',r=>number(r.windows[i]?.risk)],
  ['Avg daily shares',r=>Number.isFinite(r.activity?.volume)?count(r.activity.volume):'—'],
  ['Average rank',r=>number(r.windows[i]?.expanded)],
  ['Consensus',r=>number(signalFor(r,i).score)],
  ['Radar signals',r=>Number.isFinite(signalFor(r,i).radar)?signalFor(r,i).radar+' / 4':'—'],
  ['Sector rank',r=>number(signalFor(r,i).peer)],
  ['vs other peers',r=>signed(signalFor(r,i).peerGap,' pp')],
  ['Relative volume',r=>number(signalFor(r,i).rvol,'×')],
  ['Score change',r=>move(state.changes.get(r.ticker)?.delta,' pts')],
  ['Daily Changes',r=>{
   const d=state.changes.get(r.ticker);
   return [d.high?'New high':d.low?'New low':'',d.entered?'Entered top 10%':d.exited?'Left top 10%':'',d.turnedUp?'Turned up':d.turnedDown?'Turned down':''].filter(Boolean).join(' · ')||'—';
  }],
  ['Watchlist alerts',r=>esc(state.byTicker.get(r.ticker)?.alerts.join(' · ')||'—')]
 ];
 const headers=picks.map((t,j)=>`<div role="columnheader" class="compare-column line-${j}">${action('inspect',t,t,!rows[j])}
  ${button(`data-drop="${t}" aria-label="Remove ${t} from comparison"`,'×')}
  <small>${esc(rows[j]?.name||'Unavailable in this scan')}</small></div>`).join('');
 const matrix=metrics.map(([label,read])=>`<div role="row"><div role="rowheader">${label}</div>${rows.map(r=>`<div role="cell">${r?read(r):'—'}</div>`).join('')}</div>`).join('');
 return `<div class="screen-actions">${button('data-add-results','Add from results',picks.length>=5||!results.length)}
  ${picks.length?button('data-show-picks','Screen selection')+button('data-track-picks','Track selection',!rows.some(Boolean))+button('data-clear-picks','Clear selection'):''}</div>
  <p>Select up to five ${g.market} stocks with the checkboxes below. Add from results fills the remaining places in the current sort order. Change the window above to compare returns and ranks.</p>
  ${picks.length?`${rows.some(Boolean)?comparisonPlot(g,rows,picks,i):''}
  <div class="compare-scroll" tabindex="0" role="region" aria-label="Side-by-side stock comparison">
   <div role="table" class="compare-matrix cols-${picks.length}" aria-label="${g.market} stocks">
    <div role="row"><div role="columnheader">Metric</div>${headers}</div>
    ${matrix}
    <div role="row"><div role="rowheader">Watchlist</div>${rows.map(r=>`<div role="cell">${r?action('compare-watch',r.ticker,state.byTicker.has(r.ticker)?'Watching ✓':'Watch'):'—'}</div>`).join('')}</div>
   </div>
  </div><p>Higher risk ranks mean more risk. Each line starts at 0%. A dash means the input is unavailable or no signal applies.</p>`:
  '<div class="research-empty">Pick stocks below to see their returns, ranks and alerts side by side.</div>'}`;
}

function checkpoint(run,k){
 const p=run.points[k],h=horizons[k],elapsed=run.anchor.sessions;
 const excess=p&&p.n?p.mean-p.index:null;
 return `<div class="strategy-point">
   <div><strong>${h} sessions</strong><span>${p?date(p.date):Math.max(0,h-elapsed)+' to go'}</span></div>
   <progress max="${h}" value="${Math.min(h,elapsed)}" aria-label="${h} session progress"></progress>
   ${p?`<dl><div><dt>Strategy</dt><dd>${move(p.mean)}</dd></div><div><dt>Index</dt><dd>${move(p.index)}</dd></div>
   <div><dt>Difference</dt><dd>${move(excess,' pp')}</dd></div>
   <div><dt>Matched</dt><dd>${count(p.n)} / ${count(run.tickers.length)}</dd></div><div><dt>Beat index</dt><dd>${count(p.beat)} / ${count(p.n)}</dd></div></dl>`:'<p>Awaiting closes</p>'}
  </div>`;
}
function performance(g,{runs},target,draft){
 return `<form data-track-form>
  <label>Strategy name<input data-run-name maxlength="48" required autocomplete="off" value="${esc(draft)}" placeholder="Name this strategy"></label>
  ${button('data-start-run','Start tracking · '+count(target.tickers.length)+' stocks',!target.tickers.length)}
  ${target.fixed?button('data-use-results','Use current results'):''}
 </form><p>${esc(target.description)} · ${date(g.breadth.date)} · ${indexName(g)}</p>
 ${runs.map((r,j)=>{
  const a=r.anchor,stale=a.sessions<60&&a.date<g.breadth.date;
  return `<article class="strategy-item" data-run="${j}">
   <div class="strategy-head"><h4>${esc(r.name)}</h4><span>${date(r.date)} · ${count(r.tickers.length)} stocks · ${indexName(g)}</span></div>
   <p>${esc(r.description)} · ${badge(r.tickers)}</p>
   ${stale?`<p>Last observation on ${date(a.date)}. No overlapping history is available to measure the next checkpoint.</p>`:''}
   ${a.sessions?`<div class="strategy-now">Through ${date(a.date)} · ${a.sessions} sessions <strong>${move(a.mean)}</strong> vs ${move(a.index)} for the index · ${count(a.n)} of ${count(r.tickers.length)} matched</div>`:'<p>Starting close recorded. Returns begin with the next completed session.</p>'}
   <div class="strategy-points">${horizons.map((h,k)=>checkpoint(r,k)).join('')}</div>
   <div class="screen-actions">${action('show-run',j,'View starting stocks')+action('compare-run',j,'Compare first five')+action('remove-run',j,'Delete record')}</div>
  </article>`;
 }).join('')}
 <details class="screen-guide"><summary>How performance is measured</summary><p>The starting list stays fixed even if a screen changes. Each result averages the adjusted returns of equally weighted starting stocks with matching prices, measured from the displayed close. Missing stocks are excluded and coverage is shown. The local price index excludes dividends. Differences are percentage points. No costs or trades are included.</p>
  <p>Open Market Intelligence regularly. The scan keeps up to 61 closes. Tracking can bridge overlapping observations, but a gap beyond the available history can leave a checkpoint unavailable. Records stay in this browser workspace.</p></details>`;
}

export function researchPanel(active,book,g,state,i,results,target,draft){
 if(!active)return '';
 const body=active==='alerts'?alerts(g,book.data):active==='compare'?comparison(g,book.data,state,i,results):performance(g,book.data,target,draft);
 return `<div class="monitor-title"><h3>${active==='alerts'?'Smart Screener Alerts':active==='compare'?'Stock Comparison':'Strategy Performance Tracker'}</h3>${button('data-close-research','Close ×')}</div><div data-research-status role="status"></div>${body}`;
}
