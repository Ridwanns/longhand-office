import {models,qualifies,marketRegime,sessions,mapMetrics,heatGroups,colourScale} from './market-models.js';
import {signalFor} from './signal-math.js';
import {changesFor} from './strategy-book.js';
import {holdingFor,holdingSummaryText} from './portfolio-signals.js';

const finite=Number.isFinite;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=n=>n.toLocaleString('en-US');
const num=(x,unit='')=>finite(x)?x.toFixed(2)+unit:'—';
const pct=x=>num(x,'%');
const signed=(x,unit='%')=>finite(x)?(x>0?'+':'')+num(x,unit):'—';
const index=g=>g.market==='US'?'S&P 500':'IDX Composite';
const btn=(attr,text,disabled=false)=>`<button type="button" ${attr}${disabled?' disabled':''}>${text}</button>`;
const sectorName=s=>s==='missing'?'Unclassified':s;
const actions=body=>`<div class="screen-actions">${body}</div>`;
const facts=entries=>`<dl class="insight-facts">${entries.map(([name,v])=>`<div><dt>${name}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const modelButton=k=>btn('data-apply-model="'+k+'"',models[k].label);
export const insights={heatmap:'Market heatmap',report:'Stock report',regime:'Market regime'};
export const mapSize=36;
const summary=new WeakMap();
function regime(g){
 if(!summary.has(g))summary.set(g,marketRegime(g));
 return summary.get(g);
}
export function mapRows(rows,i,map){
 const metric=mapMetrics[map.key];
 return rows.filter(r=>map.sector==='all'||map.sector===(r.sector||'missing')).sort((a,b)=>{
  const x=metric.read(a,i),y=metric.read(b,i);
  if(!finite(x)||!finite(y))return Number(finite(y))-Number(finite(x))||a.ticker.localeCompare(b.ticker);
  return (map.asc?x-y:y-x)||a.ticker.localeCompare(b.ticker);
 });
}
function heatmap(g,rows,i,map,state,picks){
 const {key,sector,asc}=map,metric=mapMetrics[key],groups=heatGroups(rows,i,key);
 const stocks=mapRows(rows,i,map),sectors=colourScale(groups.map(s=>s.value),key);
 const colours=colourScale(stocks.map(r=>metric.read(r,i)),key);
 const fmt=v=>metric.median||metric.rank||key==='radar'?num(v,metric.unit):signed(v,metric.unit);
 const pages=Math.ceil(stocks.length/mapSize),page=Math.max(0,Math.min(map.page,pages-1)),offset=page*mapSize;
 const label=sector==='all'?'All sectors':sectorName(sector);
 const marks=groups.map(s=>btn(`class="map-sector" data-heat="${sectors.bucket(s.value)}" data-map-sector="${esc(s.name)}" aria-pressed="${sector===s.name}"`,
  `<span>${esc(sectorName(s.name))}</span><strong>${fmt(s.value)}</strong><small>${count(s.n)} / ${count(s.rows.length)} measured</small>`)).join('');
 const tiles=stocks.slice(offset,offset+mapSize).map(r=>{
  const w=state.byTicker.get(r.ticker);
  const flag=(w?.unread?' ●':w?' ★':'')+(picks.includes(r.ticker)?' ✓':'');
  const v=metric.read(r,i);
  return btn(`class="map-tile" data-report="${r.ticker}" data-heat="${colours.bucket(v)}" title="${esc(r.name)} · ${esc(r.sector||'Unclassified')} · ${fmt(v)}${w?' · Watched':''}"`,
   `<strong>${r.ticker}${flag}</strong><span>${fmt(v)}</span>`);
 }).join('');
 const keyText=key==='radar'?'Blue above 2, amber below':key==='pe'?'Blue below the median, amber above':key==='risk'?'Blue below 50, amber above':metric.rank?'Blue above 50, amber below':'Blue above zero, amber below';
 return `<div class="stock-filters map-filters" role="group" aria-label="Heatmap metric">${Object.entries(mapMetrics).map(([k,m])=>btn(`data-map-key="${k}" aria-pressed="${k===key}"`,m.label)).join('')}</div>
 <p>${count(rows.length)} current results · ${metric.median?'Median':'Equal-weight mean'} of available values by sector · ${key==='activity'?'3 sessions':key==='day'?'1 session':metric.median?'Snapshot':sessions[i]+' sessions'}</p>
 <div class="map-key"><span aria-hidden="true">${[-4,-2,0,2,4].map(n=>`<i data-heat="${n}"></i>`).join('')}</span>${keyText}. Gray means missing. Separate color scales for sectors and stocks.</div>
 <div class="sector-tiles">${marks}</div>
 <div class="strategy-head"><h4>${esc(label)} · ${count(stocks.length)} stocks</h4>
 ${actions((sector!=='all'?btn('data-map-sector="all"','All sectors')+btn('data-map-screen','Screen sector'):'')+
   btn('data-map-order',asc?'Lowest first ↑':'Highest first ↓')+btn('data-map-compare','Compare first five',!stocks.length)+btn('data-map-track','Track group',!stocks.length))}</div>
 <div class="stock-tiles">${tiles||'<p>No matches. Choose another sector or adjust the filters below.</p>'}</div>
 <div class="strategy-head"><p>Select a ticker for its report. ★ Watched · ● Unread alert · ✓ In comparison</p>
 ${pages>1?actions(btn('data-map-page="-1"','Previous',!page)+`<span>${page+1} / ${pages}</span>`+btn('data-map-page="1"','Next',page+1===pages)):''}</div>
 <details class="screen-guide"><summary>How the heatmap works</summary><p>Each tile has equal size. The sector counts show measured stocks over matching stocks. Color saturates at the 90th percentile of absolute distances from the center. Median P/E uses positive values only. Returns and rank filters retain the original exchange peers. Watchlist alerts and saved screens can limit the rows shown.</p></details>`;
}

function conditions(g,i){
 const {periods,recent,previous,ratio,stress}=regime(g),p=periods[i];
 const colour=p.trend==='Bullish'?'mi-up':p.trend==='Bearish'?'mi-down':'';
 return `<div class="regime-head"><strong class="${colour}">${p.trend}</strong><span>${index(g)} · ${p.h} sessions · ${g.breadth.date}</span><strong>${stress}</strong></div>
 ${facts([['Index return',signed(p.change)],['Equal-weight return',signed(p.average)],['Stocks up',pct(p.breadth)],['Stocks down',pct(p.falling)],['Index daily volatility',pct(p.vol)],['Sideways band',finite(p.band)?'±'+pct(p.band):'—']])}
 <p>All ${count(g.rows.length)} ${g.market} listings are considered, independent of the current filters. Select a window to update the scan.</p>
 <div class="regime-periods">${periods.map((q,k)=>btn(`data-regime-window="${k}" aria-pressed="${i===k}"`,
  `<span>${q.h} sessions · ${q.trend}</span><strong>${signed(q.change)}</strong>
   <svg viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="5"/><rect class="mi-up" width="${q.breadth??0}" height="5"/><rect class="mi-down" x="${100-(q.falling??0)}" width="${q.falling??0}" height="5"/></svg>
   <small>${count(q.up)} up · ${count(q.flat)} flat · ${count(q.down)} down</small><small>${count(q.n)} of ${count(g.rows.length)} matched</small>`)).join('')}</div>
 <p>Index volatility over 5 sessions is ${pct(recent)} per day versus ${pct(previous)} over the preceding 20 sessions. Ratio ${num(ratio,'×')}. High volatility starts at 1.50×.</p>
 ${actions(btn('data-research="heatmap"','View heatmap')+btn('data-insight-view="changes"','Daily Changes')+btn('data-insight-view="sectors"','Sector Rotation')+btn('data-insight-view="watchlist"','Watchlist'))}
 <h4>Explore model screens</h4>${actions(Object.keys(models).filter(k=>!models[k].needs).map(modelButton).join(''))}
 <details class="screen-guide"><summary>How the regime is determined</summary>
 <p>Index return is the percentage change from the first close to the last. The sideways band is half the sample standard deviation of daily simple returns multiplied by the square root of the session count. A move outside that band needs at least 55% of matched stocks moving in the same direction to qualify as bullish or bearish. Otherwise it is mixed. Flat stocks count in the denominator. Coverage below 80% leaves the trend unclassified.</p>
 <p>High volatility is independent of trend. The comparison needs 26 index closes and a nonzero baseline. These are descriptive thresholds, not predictions or trading signals.</p></details>`;
}

function report(g,i,state,r,book){
 if(!r)return '<p>No stock matches this selection. Change the search or screen to open a report.</p>';
 const {ticker:t,sector}=r,w=r.windows[i],f=r.finance,d=state.changes.get(t);
 const s=state.sectorMap.get(sector),watch=state.byTicker.get(t);
 const [change,gap]=r.returns[i]||[];
 const vsSector=finite(change)&&finite(s?.change)?change-s.change:null;
 const lines=[['Momentum',w?.momentum],['Stability',w?.stability],['Earnings yield',r.yieldRank],['Profitability',r.profitRank]];
 const ranked=lines.filter(([,n])=>finite(n)).sort((a,b)=>b[1]-a[1]);
 const strengths=ranked.filter(([,n])=>n>=75).map(([k,n])=>k+' '+num(n));
 const weak=ranked.filter(([,n])=>n<=25).map(([k,n])=>k+' '+num(n));
 const missing=lines.filter(([,n])=>!finite(n)).map(([k])=>k);
 const trend=regime(g).periods[i].trend,sig=signalFor(r,i);
 const alerts=book.data.screens.flatMap(screen=>{
  if(screen.pending)return [];
  const delta=changesFor(screen);
  const status=delta.left.includes(t)?'Left':delta.entered.includes(t)?'Entered':screen.last.tickers.includes(t)?'Matches':'';
  return status?[status+' '+screen.name]:[];
 });
 const tracked=book.data.runs.filter(run=>run.tickers.includes(t)).map(run=>run.name);
 const held=holdingFor(g.market,t);
 const daily=[d.high?'New high':d.low?'New low':'',d.turnedUp?'Turned up':d.turnedDown?'Turned down':'',d.entered?'Entered top 10%':d.exited?'Left top 10%':''].filter(Boolean).join(' · ');
 return `<div class="strategy-head"><h4>${t} · ${esc(r.name)}</h4><span>${esc(sector||'Unclassified')} · ${g.market} · ${g.breadth.date}</span></div>
 ${held?`<p class="report-held">${esc(holdingSummaryText(held))}</p>`:''}
 <p>${finite(change)?`The ${sessions[i]}-session adjusted return was ${signed(change)}, ${signed(gap,' pp')} versus the ${index(g)}${finite(vsSector)?' and '+signed(vsSector,' pp')+' versus the sector':''}.`:'The selected return window is unavailable.'} Market regime: ${trend.toLowerCase()}.${daily?' '+daily+'.':''}</p>
 ${facts([['Earnings yield score',num(w?.expanded)],['Original P/E score',num(w?.score)],['Price score',num(w?.price)],['Activity · 3 sessions',num(r.activity?.points)],['Risk rank',num(w?.risk)],['Score change',signed(d.delta,' pts')]])}
 <div class="report-grid"><div><h4>Score breakdown</h4>
 ${lines.map(([k,n])=>`<div class="factor-line"><span>${k}</span><svg viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="5"/><rect width="${n??0}" height="5" class="${n>=75?'mi-up':finite(n)&&n<=25?'mi-down':'middle'}"/></svg><strong>${num(n)}</strong></div>`).join('')}
 <p>${finite(w?.expanded)?'Each of these ranks contributes 25% to the earnings yield score.':'Missing ranks: '+(missing.join(', ')||'unavailable')+'. No partial score.'}</p></div>
 <div><h4>Strengths and risks</h4>
 <p>Ranks ≥ 75 · ${strengths.join(', ')||'None observed'}</p><p>Ranks ≤ 25 · ${weak.join(', ')||'None observed'}</p>
 <p>Maximum drawdown ${pct(w?.maxDD)} · downside deviation ${pct(w?.downside)} · daily volatility ${pct(w?.vol)}.</p>
 <p>${w?.flat?'Flat prices prevent a reliable risk rank. ':''}${finite(f?.yield)&&f.yield<0?'Negative earnings yield. ':''}${!finite(r.pe)?'No eligible positive trailing P/E. ':''}${f?.review?'Earnings input flagged for review. ':''}Higher risk ranks mean more risk.</p></div></div>
 ${facts([['1 day',signed(r.day)],['Earnings yield',pct(f?.yield)],['Trailing P/E',num(r.pe,'×')],[f?.basis==='assets'?'Income / assets':'Profitability proxy',pct(f?.quality)],['Sector vs index',signed(s?.spread,' pp')],['Sector change',signed(s?.delta,' pp')]])}
 <p>Watchlist · ${watch?esc(watch.alerts.join(' · ')||'Watching, no alerts'):'Not watched'} · Saved screens · ${esc(alerts.join(', ')||'No current matches')} · Tracked in · ${esc(tracked.join(', ')||'No records')}</p>
 ${actions(btn(`data-report-thesis="${t}"`,'Draft thesis')+btn(`data-report-paper="${t}"`,'Paper sizing')+btn(`data-compare-watch="${t}"`,watch?'Remove from watchlist':'Watch')+btn(`data-add-compare="${t}"`,book.data.picks.includes(t)?'View comparison':'Compare')+btn('data-track-stock="'+t+'"','Track stock')+btn('data-research="alerts"','Screen alerts')+btn('data-research="regime"','Market regime')+btn('data-report-sector','Screen sector')+btn('data-report-daily','Daily Changes'))}
 <p>Consensus ${num(sig.score)} · Sector rank ${num(sig.peer)} · Radar ${finite(sig.radar)?sig.radar+' / 4':'—'} · Relative volume ${num(sig.rvol,'×')}</p>
 <h4>Model checks</h4>
 ${[false,true].map(extra=>`${extra?'<details><summary>Six Stock Signals presets</summary>':''}<div class="model-checks">${Object.keys(models).filter(k=>!!models[k].needs===extra).map(k=>btn(`data-apply-model="${k}"`,`<strong>${models[k].label} · ${qualifies(k,r,i)?'Matches':'No match'}</strong><small>${models[k].rule}</small>`)).join('')}</div>${extra?'</details>':''}`).join('')}
 <p>Select a model to screen the exchange. Financial inputs can predate the price close.${f?.statement?.end?' Statement period ended '+esc(f.statement.end)+'.':''} Ranks are relative to eligible peers. No return is predicted.</p>`;
}

export function insightPanel(tool,g,i,state,rows,stock,book,map){
 const body=tool==='heatmap'?heatmap(g,rows,i,map,state,book.data.picks):tool==='regime'?conditions(g,i):report(g,i,state,stock||rows[0],book);
 return `<div class="monitor-title"><h3>${insights[tool]}</h3>${btn('data-close-research','Close ×')}</div><div data-research-status role="status"></div>${body}`;
}
