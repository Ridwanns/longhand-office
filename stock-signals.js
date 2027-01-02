import {revealTab} from './stock-tools.js';
import {mountEvidence} from './signal-evidence.js';
import {signalFor,signalModels,factorLabels} from './signal-math.js';
import {sessions,qualifies,marketRegime} from './market-models.js';
import {portfolioHoldingsIndex,holdingSummaryText,holdingTagText} from './portfolio-signals.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=x=>x.toLocaleString('en-US');
const finite=Number.isFinite;
const num=(x,suffix='')=>finite(x)?x.toFixed(2)+suffix:'—';
const delta=(x,unit='%')=>finite(x)?(x>0?'+':'')+num(x,unit):'—';
const pts=x=>delta(x,' pp');
const rv=x=>num(x,'×');
const hits=x=>finite(x)?x+' / 4':'—';
const rank=x=>finite(x)?`<span class="ss-rank">${num(x)}<svg aria-hidden="true" viewBox="0 0 100 3" preserveAspectRatio="none"><rect width="100" height="3"/><rect width="${x}" height="3"/></svg></span>`:'—';
const btn=(attrs,label,disabled=false)=>`<button type="button" ${attrs}${disabled?' disabled':''}>${label}</button>`;
const choice=(key,k,label,active)=>btn(`data-${key}="${k}" aria-pressed="${active===k}"`,label);
const tabs={
 consensus:{title:'Multi-Factor Consensus',label:'Consensus',key:'score',min:70,filter:'Score ≥ 70',
  cols:[['score','Consensus',num],['profit','Profit rank',num],['momentum','Momentum',num],['stability','Stability',num]],
  info:'Five equally weighted ranks. Each factor has 20% weight. The score requires all five and ranges from 0 to 100. Activity includes short-term price movement, so the factors can overlap.'},
 radar:{title:'Stock Opportunity Radar',label:'Radar',key:'radar',min:2,filter:'2+ signals',
  cols:[['radar','Signals',hits],['recent','Last 3',delta],['acceleration','Excess Δ',pts],['rvol','Rel. volume',rv]],
  info:'One point each for a positive and accelerating three-session return, positive and improving index-relative return, new closing high over the selected window, and volume at least 1.50× the preceding 20 bars’ average. Both three-session returns use adjacent, non-overlapping intervals. Missing inputs leave the count blank.'},
 strength:{title:'Relative Strength Ranking',label:'Relative strength',key:'peer',min:80,filter:'Sector rank ≥ 80',
  cols:[['peer','Sector rank',num],['market','Market rank',num],['gap','vs index',pts],['peerGap','vs peers',pts]],
  info:'Market rank uses the published index-relative momentum percentile. Sector rank uses adjusted returns within the same sector and exchange. Both run from 0 to 100 with ties averaged. The peer gap excludes the stock from the equal-weight sector average. At least one other matched stock is required.'}
};
const sortValue=(s,k)=>k==='profit'?s.ranks[1]:k==='momentum'?s.ranks[2]:k==='stability'?s.ranks[3]:s[k];
const list=items=>`<dl>${items.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
function inspect(r,i,mode,state,book,heldMap){
 if(!r)return '';
 const s=signalFor(r,i),t=r.ticker,watch=state.byTicker.get(t),d=state.changes.get(t),held=heldMap?.get(t);
 const selected=book.data.picks.includes(t);
 const yes=x=>x==null?'—':x?'Yes':'No';
 const facts=mode==='consensus'?factorLabels.map((name,j)=>[name,rank(s.ranks[j])]):mode==='radar'?[
  ['Previous → latest 3',delta(s.earlier)+' → '+delta(s.recent)],['vs index',pts(s.before)+' → '+pts(s.relative)],
  ['Positive, rising return',yes(s.pickingUp)],['Improving excess return',yes(s.gaining)],['New '+sessions[i]+'-session high',r.windows[i]?yes(s.breakout):'—'],
  ['Relative volume ≥ 1.50×',rv(s.rvol)+' · '+yes(s.surge)]]:
  [['Stock return',delta(s.change)],['vs index',pts(s.gap)],['Market rank',rank(s.market)],['Other sector members',s.others?count(s.others):'—'],['vs peers',pts(s.peerGap)],['Sector rank',rank(s.peer)]];
 const summary=mode==='consensus'?num(s.score):mode==='radar'?hits(s.radar):num(s.peer);
 const matches=Object.entries(signalModels).filter(([k])=>qualifies(k,r,i));
 return `<aside aria-label="Selected signal"><div class="ss-line"><strong>${t}</strong><strong>${summary}</strong></div>
 <p>${esc(r.name)} · ${esc(r.sector||'Unclassified')}</p>
 ${list(facts)}
 <p>Scorecard change ${delta(d?.delta,' pts')} · Risk rank ${num(r.windows[i]?.risk)}${watch?.alerts.length?' · '+esc(watch.alerts.join(' · ')):''}</p>
 ${held?`<p class="ss-held">${esc(holdingSummaryText(held))}</p>`:''}
 <div class="ss-actions">${btn('data-action="report"','Stock report')+btn('data-action="thesis"','Draft thesis')+btn('data-action="paper"','Paper sizing')+btn('data-action="watch"',watch?'Unwatch':'Watch')+btn('data-action="add"',selected?'View comparison':'Compare')+btn('data-action="daily"','Daily changes')+btn('data-action="sector"','Sector rotation',!r.sector)}</div>
 <h4>Matching signal presets</h4>
 <div class="ss-actions">${matches.map(([k,m])=>btn('data-model="'+k+'" title="'+m.rule+'"',m.label)).join('')||'No matches'}</div>
 <p>Select a preset to screen the whole exchange and save alerts.</p></aside>`;
}
export function mountSignals(host,read,act){
 const params=new URL(location.href).searchParams;
 let evidence=['backtest','leaderboard'].includes(params.get('signal'))?params.get('signal'):'',initialRule;
 let mode=Object.hasOwn(tabs,params.get('signal'))?params.get('signal'):'consensus';
 let key=tabs[mode].key,asc=false,scope='all',high=false,page=0,pick,filtered=[],current,previous,trend;
 const size=12;
 const modes=[...Object.entries(tabs).map(([k,t])=>[k,t.label]),['backtest','Backtest'],['leaderboard','Leaderboard']];
 let sorted,header,summary,scopes;
 host.innerHTML=`<div class="ss-top"></div><div class="ss-controls">
 <input type="search" aria-label="Find a stock in signals" placeholder="Ticker or company" autocomplete="off" maxlength="100">
 <div class="ss-scopes"></div></div><div class="ss-body"></div><section class="ev-panel" hidden></section>`;
 const q=s=>host.querySelector(s),search=q('input');
 const panel=q('.ev-panel'),showEvidence=mountEvidence(panel,read,act,switchView);
 function switchView(next,rule){
  if(Object.hasOwn(tabs,next)){
   if(next!==mode){key=tabs[next].key;asc=high=false;}
   mode=next;evidence='';
  }else{evidence=next;initialRule=rule;}
  const url=new URL(location.href);url.searchParams.set('signal',next);history.replaceState(history.state,'',url);
  render();
 }
 function render(){
  if(!host.isConnected||host.closest('[hidden]'))return;
  const {g,i,state,book,results,desk}=read(),tab=tabs[mode];
  const nav=`<div class="ss-line"><div class="ss-tabs" role="group" aria-label="Signal view">${modes.map(([k,label])=>choice('mode',k,label,evidence||mode)).join('')}</div>
   <div class="ss-actions">${['US','IDX'].map(m=>choice('market',m,m,g.market)).join('')}<span>·</span>${sessions.map((h,j)=>choice('window',j,h+'D',i)).join('')}</div></div>`;
  const focus=host.contains(document.activeElement)?document.activeElement:null;
  if(header!==nav){
   header=nav;summary='';
   q('.ss-top').innerHTML=nav;
   revealTab(q('.ss-tabs [aria-pressed=true]'));
   if(focus?.matches('[data-mode],[data-window],[data-market]')){
    const attr=focus.getAttributeNames().find(k=>k.startsWith('data-'));
    q('['+attr+'="'+focus.getAttribute(attr)+'"]')?.focus({preventScroll:true});
   }
  }
  panel.hidden=!evidence;
  q('.ss-controls').hidden=q('.ss-body').hidden=!!evidence;
  if(evidence){showEvidence(evidence,initialRule);initialRule=undefined;return;}
  if(previous!==g){trend=marketRegime(g);previous=g;}
  const heldMap=portfolioHoldingsIndex()[g.market]||new Map();
  const holdingsSig=[...heldMap.keys()].sort().join(',');
  const source=scope==='scan'?results:g.rows;
  const term=search.value.trim().toUpperCase().replace(/^(US|IDX):/,'').replace(/\.JK$/,'').replace(/^([A-Z]+)\.([A-Z])$/,'$1-$2');
  // Sort once per snapshot and view. Paging, inspecting a stock and
  // refining a search all use that same order. An exact ticker comes first.
  const order=[scope,mode,i,key,asc,high].join('/');
  if(sorted?.order!==order||sorted.source!==source||scope==='watch'&&sorted.watch!==state.byTicker||scope==='holdings'&&sorted.holdingsSig!==holdingsSig){
   const list=scope==='watch'?source.filter(r=>state.byTicker.has(r.ticker)):scope==='holdings'?source.filter(r=>heldMap.has(r.ticker)):source;
   let valid=0;
   const items=[];
   for(const row of list){
    const signal=signalFor(row,i),value=signal[tab.key];
    if(finite(value))valid++;
    if(!high||value>=tab.min)items.push({row,score:sortValue(signal,key)});
   }
   items.sort(({row:a,score:x},{row:b,score:y})=>
    (finite(x)&&finite(y)?(asc?x-y:y-x):Number(finite(y))-Number(finite(x)))||a.ticker.localeCompare(b.ticker));
   sorted={order,source,watch:state.byTicker,holdingsSig,valid,total:list.length,rows:items.map(v=>v.row)};
  }
  if(sorted.term!==term){
   sorted.term=term;
   filtered=term?sorted.rows.filter(r=>r.ticker.includes(term)||r.name.toUpperCase().includes(term)):sorted.rows;
   if(term){
    const exact=filtered.findIndex(r=>r.ticker===term);
    if(exact>0)filtered.unshift(...filtered.splice(exact,1));
   }
  }
  const pages=Math.ceil(filtered.length/size);
  page=Math.max(0,Math.min(page,pages-1));
  const visible=filtered.slice(page*size,(page+1)*size);
  current=visible.find(r=>r.ticker===pick)||visible[0];
  const info=`
   <div class="ss-line"><h3>${tab.title}</h3>${btn('data-action="regime"',(g.market==='US'?'S&P 500':'IDX Composite')+' · '+trend.periods[i].trend)}</div>
   <p>${g.breadth.date} · ${sessions[i]} sessions · ${count(sorted.valid)} of ${count(sorted.total)} measured · ${mode==='strength'?'Market and sector ranks keep their original peer groups.':mode==='radar'?'Volume flag at 1.50× the prior 20-bar mean.':'Five factors · 20% each · Full exchange ranks.'}</p>`;
  if(summary!==info){
   summary=info;
   const top=q('.ss-top');
   while(top.childElementCount>1)top.lastElementChild.remove();
   top.insertAdjacentHTML('beforeend',info);
  }
  const holdingsLabel=heldMap.size?'My holdings · '+count(heldMap.size):'My holdings';
  const filters=choice('scope','all','Exchange',scope)+choice('scope','scan',esc(desk)+' · '+count(results.length),scope)+choice('scope','watch','Watchlist',scope)+choice('scope','holdings',holdingsLabel,scope)+choice('high','on',tab.filter,high?'on':'');
  if(filters!==scopes){
   scopes=filters;q('.ss-scopes').innerHTML=filters;
   if(focus?.dataset.scope)q('[data-scope="'+scope+'"]').focus({preventScroll:true});
   if(focus?.dataset.high)q('[data-high]').focus({preventScroll:true});
   revealTab(q(focus?.dataset.high?'[data-high]':'.ss-scopes [aria-pressed=true]'));
  }
  const cols=tab.cols.map(([k,label])=>btn('data-sort="'+k+'"',label+(key===k?asc?'&nbsp;↑':'&nbsp;↓':'')));
  const wide=host.clientWidth>935;
  const rows=visible.map(r=>{
   const s=signalFor(r,i),watched=state.byTicker.has(r.ticker),held=heldMap.get(r.ticker);
   const tag=held?' · '+holdingTagText(held):'';
   return btn(`class="ss-row" data-ticker="${r.ticker}" aria-pressed="${r===current&&(!!pick||!!term||wide)}"`,
    `<span><b>${r.ticker}${watched?' ★':''}</b><small>${esc(r.sector||'Unclassified')}${esc(tag)}</small></span>`+
    tab.cols.map(([k,,fmt])=>`<span>${fmt(sortValue(s,k))}</span>`).join(''));
  }).join('');
  const emptyMsg=scope==='holdings'&&!heldMap.size?`No open ${g.market} holdings in your Paper or Real portfolios. Record a position in Portfolios to view them here.`:'No matches. Clear the search or change the list.';
  q('.ss-body').innerHTML=`<div class="ss-line"><strong role="status">${count(filtered.length)} stocks</strong><span class="ss-hint">Tap a stock for details</span>
   <div class="ss-actions">${btn('data-action="screen"','Screen list',!current)+btn('data-action="heatmap"','Heatmap',!current)+btn('data-action="compare"','Compare first five',!current)+btn('data-action="track"','Track list',!current)+btn('data-action="export-csv"','Export CSV',!filtered.length)+btn('data-action="test"','Test signal')}</div></div>
   <div class="ss-grid" data-picked="${!!pick||!!term}"><div class="ss-list"><div class="ss-row ss-head"><span>Stock</span>${cols.join('')}</div>
   ${rows||`<p>${emptyMsg}</p>`}
   ${pages>1?`<div class="ss-actions ss-pager">${btn('data-page="-1"','Previous',page===0)}${page+1} / ${pages}${btn('data-page="1"','Next',page+1>=pages)}</div>`:''}</div>
   ${inspect(current,i,mode,state,book,heldMap)}</div>
   <details><summary>How this works</summary><p>${tab.info}</p><p>Stock returns use adjusted closes and the benchmark uses price index closes. A dash marks unavailable inputs. These observations do not estimate future returns. Screen list and Track list use all filtered pages.</p></details>
   <div class="ss-actions">${btn('data-action="home"','Market Intelligence')+btn('data-action="presets"','All screener presets')}</div>`;
 }
 function reset(){page=0;pick=null;}
 search.oninput=()=>{reset();render();};
 host.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const d=b.dataset;
  if(d.action==='test'){switchView('backtest',mode);return;}
  if(d.action||d.model){
   const desc=tabs[mode].title+' · '+sessions[read().i]+' sessions · '+(scope==='scan'?read().description:scope)+(high?' · '+tabs[mode].filter:'')+(search.value.trim()?' · '+search.value.trim():'');
   act(d.action||'model',current,filtered,desc,d.model,mode);return;
  }
  if(d.ticker)pick=pick===d.ticker?null:d.ticker;
  else if(d.page){page+=+d.page;pick=null;}
  else{
   reset();
   if(d.mode){
    switchView(d.mode);return;
   }else if(d.sort){asc=key===d.sort?!asc:false;key=d.sort;}
   else if(d.scope)scope=d.scope;
   else if(d.high)high=!high;
   else if(d.market){search.value='';act('market',d.market);return;}
   else if(d.window!==undefined){act('window',+d.window);return;}
  }
  render();
  if(d.ticker&&pick&&host.clientWidth<=935)q('aside')?.scrollIntoView({block:'start'});
  if(d.page)q('.ss-list').scrollIntoView({block:'start'});
 };
 return (fromScan=false,rule)=>{
  if(fromScan==='test'){switchView('backtest',rule);return;}
  if(fromScan==='holdings'){reset();scope='holdings';high=false;search.value='';switchView(mode);return;}
  if(fromScan&&typeof fromScan==='object'&&fromScan.ticker){reset();scope='all';high=false;search.value=fromScan.ticker;pick=fromScan.ticker;switchView(mode);return;}
  if(fromScan){reset();scope='scan';high=false;search.value='';switchView(mode);return;}
  render();
 };
}
