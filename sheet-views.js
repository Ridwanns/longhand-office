import {sheetScene} from './office-scenes.js';
// Shared sheet views (overview + deep-analysis chooser + one view per section). Ported from design/preview/sheet-views.js;
// views switch inside the page and the URL hash stays the Office route.
// Shared sheet views: each sheet opens on an overview (its lead section plus a "Deep analysis" chooser),
// and every other section opens on its own. Used by Markets, Research Lab, Portfolio and Records.
// Hidden views stay laid out off-screen at full width, so their charts keep the right size.
export function mountSheetViews(listen,page,ensureDesk,initialView){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pc=v=>v==null||!Number.isFinite(v)?'—':(v>=0?'+':'−')+Math.abs(v).toFixed(2)+'%';
const rows=sel=>$$(sel).length;
const firstSentence=id=>{const p=$('#'+id+' .sec-head p');if(!p)return '';const t=p.textContent.trim();const m=t.match(/^.*?[.!?](\s|$)/);return (m?m[0]:t).trim()};
const best=list=>list.filter(x=>Number.isFinite(x.m1)).sort((a,b)=>b.m1-a.m1);

const CONFIG={
  markets:()=>{const K=window.MARKETS;if(!K)return null;const ten=K.ust.latest.find(p=>p[0]==='10 Yr');
    const tile=(list,label)=>{const b=best(list);return b.length?`Best 1M return · ${b[0].name} ${pc(b[0].m1)} (${b[0].date}). Worst 1M return · ${b.at(-1).name} ${pc(b.at(-1).m1)} (${b.at(-1).date}).`:label||'Unavailable'};
    return {overview:['indices'],views:[
      {id:'us',t:'US stocks & ETFs',fig:`${K.us.length}`,unit:'in the published list',line:tile(K.us,'')},
      {id:'idx',t:'Indonesia',fig:`${K.idx.length}`,unit:'IDX stocks',line:tile(K.idx,'')},
      {id:'bonds',t:'Treasuries & bond ETFs',also:['bondetf'],fig:Number.isFinite(ten?.[2])?`${ten[2].toFixed(2)}%`:'Unavailable',unit:`US 10-year · ${K.ust.date}`,line:`Par yield curve against one month and one year earlier, yield history by maturity, and ${K.bonds.length} bond ETFs.`},
      {id:'commodities',t:'Commodities',fig:`${K.commodities.length}`,unit:'contracts',line:tile(K.commodities,'')},
      {id:'msources',t:'Sources',fig:`${K.indices.length+K.us.length+K.idx.length+K.bonds.length+K.commodities.length+1}`,unit:'series',line:'Every instrument with its symbol, unit, coverage and last close. Dated snapshots, not a live feed.'}]}},
  research:()=>{const R=window.RESEARCH;if(!R)return null;
    return {overview:['brief'],views:[
      {id:'compare',t:'Compare',fig:'Vol · MDD',unit:'and correlation',line:firstSentence('compare')},
      {id:'models',t:'Quant models',fig:`${R.core5.config.horizon} & ${R.core20.config.horizon}`,unit:'session horizons',line:'Core model forecasts, Monte Carlo and bootstrap paths, returns, volatility, regimes, tail risk and a benchmark.'},
      {id:'accountability',t:'Accountability',fig:'0',unit:'scored so far',line:firstSentence('accountability')},
      {id:'valuation',t:'Valuation',fig:'EPS · Revenue',unit:'two methods',line:firstSentence('valuation')},
      {id:'thesis',t:'Thesis',fig:'Frame',unit:'claims and tests',line:firstSentence('thesis')},
      {id:'library',t:'Library',fig:`${R.catalogue.length}`,unit:'published reports',line:firstSentence('library')},
      {id:'saved',t:'Saved research',fig:`${R.runs.length}`,unit:'retained runs',line:firstSentence('saved')},
      {id:'tools',t:'Advanced tools',fig:'Options · Bonds',unit:'calculators',line:firstSentence('tools')}]}},
  portfolio:()=>({overview:['groups'],views:[
      {id:'holdings',t:'Holdings',fig:`${rows('#holdings tbody tr')||'—'}`,unit:'positions',line:firstSentence('holdings')},
      {id:'journal',t:'Journal',fig:`${rows('#journal tbody tr')||'—'}`,unit:'entries',line:'Every trade, fee and cash movement, dated and kept in order.'},
      {id:'income',t:'Capital & income',line:firstSentence('income')},
      {id:'pricing',t:'Pricing',line:firstSentence('pricing')},
      {id:'performance',t:'Performance',fig:'TWR · MWR',unit:'two returns',line:firstSentence('performance')},
      {id:'reconcile',t:'Reconciliation',line:firstSentence('reconcile')},
      {id:'decisions',t:'Decisions',line:firstSentence('decisions')}]}),
  records:()=>{const R=window.RECORDS;if(!R)return null;
    return {overview:['coverage'],views:[
      {id:'publications',t:'Publications',fig:`${R.publications.length}`,unit:'sources timed',line:firstSentence('publications')},
      {id:'ledger',t:'Dataset ledger',fig:`${R.attention.length}`,unit:'need attention',line:'Review flagged series and a sample of healthy records, filtered by area.'},
      {id:'providers',t:'Providers',fig:'4',unit:'connections',line:'Yahoo, Pluang, Flowless and SEC, each with its authorization status.'},
      {id:'inspect',t:'Inspect & import',fig:`${R.csvColumns.length}`,unit:'template columns',line:'Check a CSV or JSON file against the import template. The file never leaves your browser.'},
      {id:'official',t:'Official sources',fig:'6',unit:'agencies',line:firstSentence('official')},
      {id:'handoff',t:'Team handoff',line:'Prepare a brief, assign the next turn and review the text before sharing.'},
      {id:'backup',t:'Backup & recovery',line:firstSentence('backup')},
      {id:'sync',t:'Checkpoint sync',fig:'Off',unit:'not configured',line:firstSentence('sync')},
      {id:'vault',t:'This workspace',line:firstSentence('vault')}]}}
};

function init(){
  const make=CONFIG[page];if(!make)return;const cfg=make();if(!cfg)return;
  const nav=$('#mtabs'),main=$('.lh-sheet-body');if(!nav||!main)return;
  const lead=$('.lh-sheet-body .lead-sec');
  const viewIds=cfg.views.map(v=>v.id),allIds=['overview',...viewIds];
  const secsOf=id=>id==='overview'?[lead,page==='markets'&&main.querySelector('[data-breadth]'),...cfg.overview.map(i=>$('#'+i))].filter(Boolean):[$('#'+id),...((cfg.views.find(v=>v.id===id)||{}).also||[]).map(i=>$('#'+i))].filter(Boolean);
  // deep-analysis chooser, placed after the overview sections
  const deep=document.createElement('section');deep.className='msec deep';deep.id='deep';
  deep.innerHTML=`<div class="deep-head"><div><div class="kicker">Deep analysis</div><h2>${page==='markets'?'Market desks':page==='portfolio'?'Portfolio tools':page==='records'?'Sources & backups':'More views'}</h2></div></div>
    <div class="tiles">${cfg.views.map((v,i)=>`<button class="tile cc-panel" type="button" data-view="${v.id}"><span class="tn">${String(i+1).padStart(2,'0')}</span><span class="tt">${esc(v.t)}</span>
      ${v.fig?`<span class="tf"><b>${esc(v.fig)}</b>${v.unit?`<small>${esc(v.unit)}</small>`:''}</span>`:'<span class="tf"></span>'}<span class="tl">${esc(v.line||'')}</span><span class="go">Open</span></button>`).join('')}</div>`;
  // Personal rooms already have a complete section rail. Offer related
  // destinations instead of repeating the same tabs and empty statistics.
  if(page==='portfolio'||page==='records'){
    const related=page==='portfolio'
      ?[['#theses','Investment theses'],['#market/us','Market prices'],['#records','Records & backups']]
      :[['#data-sources','Data sources'],['#library','Longhand Research'],['#portfolios','Portfolios']];
    deep.innerHTML=`<nav class="lh-related" aria-label="Related pages">${related.map(([href,label])=>`<a href="${href}">${esc(label)}</a>`).join('')}</nav>`;
  }
  const lastOv=secsOf('overview').at(-1);lastOv.after(deep);
  main.style.position='relative';
  nav.innerHTML=`<button type="button" class="back" data-view="overview" hidden>Overview</button><div class="seg" role="tablist" aria-label="Views">${[{id:'overview',t:'Overview'},...cfg.views].map(v=>`<button role="tab" data-view="${v.id}">${esc(v.t)}</button>`).join('')}</div>`;
  if(page==='markets'){
    for(const [id,label] of [['us','US & ETFs'],['bonds','Bonds']]){
      const tab=nav.querySelector(`[role=tab][data-view="${id}"]`);
      tab.setAttribute('aria-label',tab.textContent);
      tab.innerHTML=`<span class="mk-full">${esc(tab.textContent)}</span><span class="mk-short">${label}</span>`;
    }
  }
  let VIEW=null;
  function show(v,{push=true,scroll=true}={}){
    if(!allIds.includes(v))v='overview';const prev=VIEW;VIEW=v;
    // Preserve this entry when the user follows a link, then presses Back.
    // Do not put account IDs or drafts in history, or add a step per tab.
    if(push||initialView)history.replaceState({...history.state,officeSheet:{page,view:v}},'');
    const on=new Set([...secsOf(v),...(v==='overview'?[deep]:[])]);
    const tabs=[...nav.querySelectorAll('[role=tab][data-view]')];
    const active=tabs.find(tab=>tab.dataset.view===v);
    const origin=document.activeElement?.closest('.lh-sheet-body > section');
    if((origin&&!on.has(origin))||(v==='overview'&&document.activeElement===nav.querySelector('.back')))active?.focus({preventScroll:true});
    for(const s of $$('.lh-sheet-body > section')){const vis=on.has(s);s.inert=!vis;s.classList.toggle('view-off',!vis);s.setAttribute('aria-hidden',String(!vis));if(prev!==v)s.classList.toggle('lh-enter',vis&&prev!==null)}
    ensureDesk?.(v);
    sheetScene(page,v,main);
    $$('#mtabs button[data-view]').forEach(b=>{const o=b.dataset.view===v;b.classList.toggle('on',o);if(b.getAttribute('role')==='tab'){b.setAttribute('aria-selected',o);b.tabIndex=o?0:-1}});
    const back=nav.querySelector('.back');if(back)back.hidden=v==='overview';
    if(scroll&&prev!==null)window.scrollTo({top:0,behavior:'auto'});
    if(prev!==null)setTimeout(()=>dispatchEvent(new Event('resize')),30);
  }
  listen(document,'click',e=>{const b=e.target.closest('[data-view]');if(!b||!allIds.includes(b.dataset.view))return;e.preventDefault();show(b.dataset.view)});
  const saved=history.state?.officeSheet;
  show(initialView||(saved?.page===page?saved.view:'overview'),{push:false,scroll:false});
  window.showView=show;
}
// run after the sheet's own script has rendered its sections
// wait until the sheet has rendered every section (some sheets build asynchronously), then take over the tab bar
function whenReady(){const t0=Date.now();const ids=$$('.lh-sheet-body > section[id]').map(s=>s.id);
  const owner=$('.lh-sheet-body');
  const tick=()=>{if(!owner?.isConnected)return;const done=ids.every(id=>$('#'+id+' .sec-head'))&&$('#mtabs .seg');if(done||Date.now()-t0>4000){init();if(window.lhLiquid)window.lhLiquid()}else setTimeout(tick,40)};tick()}
if(ensureDesk)init();else whenReady();
}
