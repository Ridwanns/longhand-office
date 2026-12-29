// Sheets 04 to 06 (Research Lab, Portfolio, Records & Data Sources) from the design preview, applied to the live pages.
// These pages hold the visitor's own records, kept in this browser, so their tools stay exactly as they are; this layer
// only adds the sheet's presentation: the sheet label above the page heading, the heading first on the page, and the
// "Deep analysis" chooser that lists the sheet's other views. Labels and routes come from the Office's own navigation.
import {mountPortal} from './office-portal.js';
import {mountSky} from './office-sky.js';
import {mountSwarm} from './office-swarm.js';
import {mountHorizon} from './office-horizon.js';
import {mountEvidence} from './lab-workbench.js';
import {WORKSPACE_PAGES} from './workspace-navigation.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SHEETS={
 research:{no:'04',name:'Research Lab',match:r=>r==='quant'||r.startsWith('quant/'),overview:r=>r==='quant'||r==='quant/view/overview'},
 portfolio:{no:'05',name:'Portfolio',match:r=>r==='portfolios'||r==='portfolios/real'||r.startsWith('portfolio/')||r==='decisions'||r==='theses',overview:r=>r==='portfolios'||r==='portfolios/real'},
 records:{no:'06',name:'Records & Data Sources',match:r=>r==='records'||r==='data-sources'||r.startsWith('data-sources/')||r==='library',overview:r=>r==='records'||r==='data-sources'}};
// what each view is for, in the words of the design preview where it had them
const LINES={
 '#quant/view/overview':'The instrument brief: price, historical risk and the models available for a ticker.',
 '#quant/view/models':'Core model forecasts, Monte Carlo and bootstrap paths, returns, volatility, regimes, tail risk and a benchmark.',
 '#quant/view/validation':'Registered forecasts and how each one has been scored so far.',
 '#quant/view/valuation':'Valuation scenarios with every assumption in view.',
 '#quant/view/thesis':'Claims, the tests that would prove them wrong, and the evidence.',
 '#quant/view/saved':'Every retained run and study, with the inputs it used.',
 '#quant/view/tools':'Options, bonds and the manual calculators.',
 real:'Actual investments, recorded by hand with their own prices and fees.',paper:'Simulated cash and transactions to test an approach.',
 theses:'Investment theses with their claims and review dates.',decisions:'Every decision, dated, with the reasoning at the time.',
 records:'Backups, the encrypted vault and the health of this workspace.','data-sources':'Every connected series with its dates, flags and original source.',
 library:'Published Longhand research reports.'};
function views(key,main){
 if(key==='research')return [...main.querySelectorAll('nav.research-views a[href]')].map(a=>({label:a.textContent.trim(),route:a.getAttribute('href'),current:a.hasAttribute('aria-current')||a.classList.contains('active')}));
 const group=key==='portfolio'?'Portfolio':'Workspace';
 const pages=WORKSPACE_PAGES.filter(p=>p.group===group&&p.route&&!p.finderOnly).map(p=>({label:p.label,route:p.route,id:p.id,current:location.hash===p.route}));
 // the published Library belongs with Records & Data Sources in the design
 return key==='records'?[...pages,{label:'Library',route:'#library',id:'library',current:location.hash==='#library'}]:pages;
}
// Research Lab as preview sheet 04: the general headline, and every view opened by the preview's numbered detail
// heading (bubble, label, description). The view's own title element is kept: the Lab focuses it when a view opens.
const RESEARCH_DETAILS={
 overview:['Research overview',''],
 models:['Advanced research','Core methods include AR(1), Ridge, Mean and Zero. Advanced methods cover return forecasts, volatility, market regimes, tail risk and scenarios. Unavailable analyses explain what is missing.'],
 validation:['Validation & accountability','Eligible fresh core forecasts can be frozen and observed over five or twenty future source sessions. Pending outcomes are never scored as zero.'],
 valuation:['Valuation sensitivity','Scenario assumptions are editable and are not market facts. Fundamentals are not inferred from a ticker; enter them from a filing you trust.'],
 thesis:['Investment lab','Give an idea a clear argument, evidence and a date to reconsider. Earlier text is retained when you revise.'],
 saved:['Saved research','Searchable archives of core analyses, advanced studies, registered forecasts, manual studies, ticker studies and valuations.'],
 tools:['Advanced tools','Research toolkit · options, fixed income and portfolio risk. Inputs are yours; nothing is inferred from a stock ticker.']};
const RESEARCH_HEADLINE='Research Lab';
function researchSheet(main){
 const head=main.querySelector('.quant-head'),h1=head?.querySelector('h1'),lede=head?.querySelector(':scope>p:last-of-type');
 if(h1)h1.textContent=RESEARCH_HEADLINE;
 if(lede)lede.classList.add('lh-skin-original');
 main.querySelectorAll('[data-lab-pane] > :is(.ticker-desk,.ticker-summary,.brief-section,.quant-custom,#atlas-desk,#prediction-desk)').forEach(el=>el.classList.add('cc-panel'));
 const order=Object.keys(RESEARCH_DETAILS);
 // Examples fill the form without running a study or writing to the archive.
 const desk=main.querySelector('[data-lab-pane="overview"] .ticker-desk');
 if(desk&&!desk.querySelector('.lh-symbols')){
  desk.classList.add('lh-detail');
  const entry=desk.querySelector('#automatic-ticker');
  entry.placeholder='Ticker or company';
  const examples=document.createElement('div');
  examples.className='lh-symbols';
  examples.innerHTML='<span>Try</span>'+['AAPL','NVDA','BBCA.JK','ADRO.JK'].map(t=>`<button type="button">${t}</button>`).join('');
  examples.onclick=e=>{
   if(!e.target.matches('button'))return;
   entry.value=e.target.textContent;
   entry.dispatchEvent(new CustomEvent('input',{bubbles:true,detail:{example:true}}));
   entry.focus();
  };
  desk.querySelector('.ticker-entry').after(examples);
 }
 main.querySelectorAll('.research-lab .lab-section-title').forEach(title=>{
  if(title.closest('.lh-sec-head'))return;
  const view=title.closest('[data-lab-pane]')?.dataset.labPane;if(!RESEARCH_DETAILS[view]||view==='overview')return;
  const [kicker,lede]=RESEARCH_DETAILS[view]||['',''],n=order.indexOf(view)+1;
  const wrap=document.createElement('div');wrap.className='lh-sec-head';
  wrap.innerHTML=`<span class="lh-dbub" aria-hidden="true"><b>${n||''}</b><i>04</i></span><div class="lh-sec-text"><p class="lh-skin-kicker">Detail ${n} · ${esc(kicker)}</p></div>`;
  title.before(wrap);wrap.querySelector('.lh-sec-text').append(title);
  if(lede){
   const info=document.createElement('details');
   info.className='lh-sec-lede';info.innerHTML='<summary>About this view</summary>';
   info.append(document.createTextNode(lede));
   wrap.querySelector('.lh-sec-text').append(info);
  }
 });
}
// At the top, the masthead shares the sky. Frost it only when text scrolls underneath.
function frostMasthead(){
 document.body.toggleAttribute('data-office-scrolled',window.scrollY>8);
}
if(typeof window!=='undefined'){
 window.addEventListener('pageshow',frostMasthead);
 window.addEventListener('scroll',frostMasthead,{passive:true});
 // Some rooms add a second navigation row. Track it as fonts and breakpoints change.
 const header=document.querySelector('.office-topbar');
 if(header)new ResizeObserver(()=>{
  document.body.style.setProperty('--lh-masthead-height',header.offsetHeight+'px');
 }).observe(header);
}
export function applySheetSkin(route){
 const main=document.querySelector('main#main');let key=Object.keys(SHEETS).find(k=>SHEETS[k].match(route));
 // a page that is a full ported sheet (Records) already carries the design
 if(main?.querySelector('.lh-sheet'))key=undefined;
 if(main){
  mountIllustrations(main,route,key);
  const tabs=main.querySelector('.lh-sheet #mtabs');
  if(tabs)mountSheetNavigation(tabs);
 }
 if(main&&route==='library')mountEvidence(main);
 main?.classList.toggle('cc',key==='research'||route==='library');
 document.body.dataset.sheet=key||'';
 mountSky();mountPortal();

 if(!key||!main)return;
 const sheet=SHEETS[key],head=main.querySelector('.quant-head,.page-heading');
 if(head&&!head.classList.contains('lh-skin-head')){
  head.classList.add('lh-skin-head');
  const eyebrow=head.querySelector('.eyebrow');
  const label=document.createElement('p');label.className='lh-skin-kicker';const lead=sheet.name.toLowerCase().split(' ')[0],raw=(eyebrow?.textContent.trim().toLowerCase()||'').replace(/^\d+\s*\/\s*/,''),original=raw.startsWith(lead+' /')?raw.slice(raw.indexOf('/')+1).trim():raw;
  label.textContent=key==='research'?'US & Indonesia':`Sheet ${sheet.no} · ${sheet.name}`+(original?' · '+original:'');
  if(eyebrow){eyebrow.classList.add('lh-skin-original');eyebrow.before(label);}else head.prepend(label);
  // the heading opens the sheet: on Records it followed the backup panels
  const first=[...main.children].find(e=>!e.matches('.test-banner,.error-banner,.recovery-notice,aside'));
  if(first&&first!==head&&head.parentElement===main)main.insertBefore(head,first);
 }
 if(key==='research')researchSheet(main);
 if(key!=='research'&&sheet.overview(route)&&!main.querySelector('.lh-deep')){
  const list=views(key,main).filter(v=>!v.current&&v.route!=='#'+route);
  if(list.length){
   const deep=document.createElement('section');deep.className='lh-deep';deep.setAttribute('aria-labelledby','lh-deep-title');
   deep.innerHTML=`<div class="lh-deep-head"><div><p class="lh-skin-kicker">Deep analysis</p><h2 id="lh-deep-title">Choose what to study next</h2></div><p>Each view opens on its own. Your records stay in this browser.</p></div><div class="lh-tiles">${list.map((v,i)=>`<a class="lh-tile" href="${esc(v.route)}"><span class="lh-tile-no">${String(i+1).padStart(2,'0')}</span><span class="lh-tile-title">${esc(v.label)}</span><span class="lh-tile-line">${esc(LINES[v.route]||LINES[v.id]||'')}</span><span class="lh-tile-go">Open →</span></a>`).join('')}</div>`;
   main.append(deep);
  }
 }
}

// Decorative line engraving. Geometry is independent of market observations.
export function engraving(motif){
 const twist=motif==='research'?2:5;
 const lines=Array.from({length:54},(_,i)=>{
  const t=i/54*Math.PI*2,r=92+18*Math.cos(twist*t);
  if(motif==='markets'){
   const y=2*i-54;
   return `<path d="M-204 ${y} C-124 ${-240+y*2} -104 ${210-y} 0 ${-y} S122 ${-170+y*3} 204 ${y}"/>`;
  }
  if(motif==='portfolio')return `<ellipse rx="${(136*Math.abs(Math.cos(t/2))).toFixed(2)}" ry="136" transform="rotate(-26)"/>`;
  if(motif==='records')return `<path d="M-194 ${i*2-53} l156 -84 232 84 -156 84Z"/>`;
  return `<ellipse rx="${r.toFixed(2)}" ry="${(30+18*Math.sin(2*t)).toFixed(2)}" transform="rotate(${(i*180/54).toFixed(2)}) translate(39 0)"/>`;
 }).join('');
 const kind=['markets','portfolio','research','records'].includes(motif)?motif:'office';
 const etched=`<g class="lh-wire lh-${kind}-wire" stroke-width=".8">${lines}</g>`;
 const frame='<svg class="lh-engraving" viewBox="-220 -172 440 344" aria-hidden="true" fill="none" stroke="currentColor">';
 // Trace the actual curves in the engraving, independently of the price charts.
 if(kind==='markets'||kind==='records'){
  const highlights=Array.from({length:3},(_,i)=>{
   const y=(i-1)*40;
   const d=kind==='markets'?`M-204 ${y} C-124 ${-240+y*2} -104 ${210-y} 0 ${-y} S122 ${-170+y*3} 204 ${y}`:
    `M-194 ${y+1} l156 -84 232 84 -156 84Z`;
   return `<path d="${d}" pathLength="1"/>`;
  }).join('');
  return `${frame}${etched}<g class="lh-runners" stroke-width="3" stroke-linecap="round">${highlights}</g></svg>`;
 }
 const ticks=Array.from({length:120},(_,i)=>`<path d="M0 -156v${i%10?3:10}" transform="rotate(${i*3})"/>`).join('');
 return `${frame}
 <g class="lh-dial" opacity=".55" stroke-width=".8"><circle r="161"/><circle r="143"/>${ticks}</g>
 ${etched}
 <g transform="rotate(-23)"><ellipse rx="224" ry="71" stroke-width=".7"/><ellipse class="lh-satellite" rx="224" ry="71" pathLength="1" stroke-width="8" stroke-linecap="round" stroke-dasharray=".001 .999"/></g>
 <path d="M0 -33L15 6 7 18H-7L-15 6Z M0 -33V0M-7 24H7" stroke-width="2"/><circle r="3" fill="currentColor"/>
 </svg>`;
}

const DIRECTORY=[
 ['Markets',['markets-sheet','us','idx','bonds','hedge','compare-markets','desk-ships','desk-predictions']],
 ['Research',['instrument','library','theses','forecasts','saved','tickers']],
 ['Tools',['tools','simulators','calculators','valuation','reference','advanced']],
 ['Workspace',['paper','real','decisions','records','data-sources','watchlists']]
];
export function directoryLinks(group){
 const ids=DIRECTORY.find(([name])=>name===group)?.[1]||[];
 return ids.map(id=>{
  const page=WORKSPACE_PAGES.find(p=>p.id===id);
  return `<a data-office-destination="${id}" href="${esc(page.route)}">${esc(page.label)}<span aria-hidden="true">↗</span></a>`;
 }).join('');
}
// Sheets hydrate their tab lists asynchronously. Keep one source of selection:
// the same buttons handle pointer, keyboard, deep links and the compact menu.
function mountSheetNavigation(nav){
 if(nav.hasAttribute('data-switcher'))return;
 nav.setAttribute('data-switcher','');
 const jump=document.createElement('label');
 jump.className='lh-view-jump';
 jump.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h12M3 12h9M3 18h7M14 14l4 4 4-4"/></svg><select aria-label="All sections"></select>';
 const select=jump.querySelector('select');
 let tabs=[],active;
 function edges(){
  const rail=active?.parentElement;
  if(!rail)return;
  const left=rail.scrollLeft,right=rail.scrollWidth-rail.clientWidth-left;
  rail.classList.toggle('lh-more-left',left>1);
  rail.classList.toggle('lh-more-right',right>1);
 }
 nav.addEventListener('scroll',edges,true);
 function reveal(){
  if(!active||!nav.isConnected)return;
  const rail=active.parentElement;
  if(rail.scrollWidth<=rail.clientWidth)return edges();
  const box=active.getBoundingClientRect(),bounds=rail.getBoundingClientRect();
  // Keep complete labels at the leading edge when navigating a short rail.
  if(box.left<bounds.left+1||box.right>bounds.right-1){
   const prev=tabs[tabs.indexOf(active)-1]?.getBoundingClientRect();
   const start=prev&&box.right-prev.left<=rail.clientWidth-8?prev.left:box.left;
   rail.scrollLeft+=start-bounds.left;
  }
  edges();
 }
 // Measure only after layout. Hydration and the switcher insertion can both
 // trigger sync before the browser has sized the new room.
 const railSize=new ResizeObserver(reveal);
 function sync(){
  const next=[...nav.querySelectorAll('[role=tab][data-view]')];
  if(!next.length)return;
  const rebuilt=next.length!==tabs.length||next.some((el,i)=>el!==tabs[i]);
  if(rebuilt){
   tabs=next;
   select.replaceChildren(...tabs.map(tab=>new Option(tab.getAttribute('aria-label')||tab.textContent.trim(),tab.dataset.view)));
   nav.append(jump);
  }
  const selected=tabs.find(t=>t.getAttribute('aria-selected')==='true')||tabs[0];
  if(!rebuilt&&active===selected)return;
  // Only carry the underline between neighbours on the same row.
  // Rebuilt rails and wrapped rows start in place.
  const from=!rebuilt&&active?.getBoundingClientRect();
  const to=selected.getBoundingClientRect();
  const slide=from&&from.width&&to.width&&Math.abs(from.bottom-to.bottom)<2&&Math.abs(from.x-to.x)<to.width+from.width;
  selected.style.setProperty('--tab-travel',slide?(from.x-to.x)+'px':'0px');
  selected.style.setProperty('--tab-scale',slide?String(from.width/to.width):'0.65');
  active=selected;
  select.value=active.dataset.view;
  for(const tab of tabs)tab.tabIndex=tab===active?0:-1;
  railSize.disconnect();
  railSize.observe(active.parentElement);
  railSize.observe(active);
 }
 select.onchange=()=>tabs[select.selectedIndex]?.click();
 nav.addEventListener('keydown',event=>{
  const index=tabs.indexOf(event.target);
  if(index<0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const directions={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:tabs.length-1};
  if(!Object.hasOwn(directions,event.key))return;
  event.preventDefault();
  const tab=tabs[(directions[event.key]+tabs.length)%tabs.length];
  tab.focus({preventScroll:true});
  tab.click();
 });
 new MutationObserver(sync).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected']});
 sync();
}

function roomArt(head,room){
 const frame=document.createElement('div');
 frame.className='lh-room-art';
 frame.setAttribute('aria-hidden','true');
 head.dataset.artwork=room;
 head.append(frame);
 mountSwarm(head,room);
 // Reuse one canvas across all detail views.
 const sheet=head.closest('.lh-sheet'),tabs=sheet?.querySelector('#mtabs');
 if(!tabs)return;

 function place(){
  const id=tabs.querySelector('[role=tab][aria-selected=true]')?.dataset.view;
  const title=id&&id!=='overview'&&sheet.querySelector('#'+CSS.escape(id)+' .sec-head>div:first-child');
  const dest=title||head;
  if(frame.parentElement===dest)return;
  frame.parentElement?.classList.remove('lh-detail-art');
  if(title)title.classList.add('lh-detail-art');
  dest.append(frame);

 }
 const observer=new MutationObserver(place);
 // Detail renderers replace titles on an economy change or resize.
 for(const section of sheet.querySelectorAll('#cycle .panel,#rates .panel,#tools .panel'))observer.observe(section,{childList:true});
 observer.observe(tabs,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected']});
 place();
}
function mountIllustrations(main,route,key){
 const atlas=main.querySelector('.lh-sheet-macro .atlas-lead');
 if(atlas&&!atlas.querySelector('.lh-room-art')){

  roomArt(atlas,'Macro');
 }
 const grid=main.querySelector('.command-center .cc-grid');
 if(grid&&!grid.querySelector('.lh-directory')){
  const bar=main.querySelector('.cc-bar');
  const shortcuts=document.createElement('nav');
  shortcuts.className='lh-overview-jumps';
  shortcuts.setAttribute('aria-label','Overview sections');
  for(const [label,selector] of [
   ['Quotes','.cc-tiles'],['Sessions','.desk-feature'],['Schedule','.desk-schedule'],
   ['Rates','.cc-rates'],['Macro regime','.cc-regime'],['Risk','.command-risk']
  ]){
   const section=grid.querySelector(selector);
   if(!section)continue;
   section.dataset.pageSection=label;
   const jump=document.createElement('button');
   jump.type='button';
   jump.textContent=label;
   jump.onclick=()=>{
    section.tabIndex=-1;
    section.focus({preventScroll:true});
    section.scrollIntoView({block:'start',behavior:'instant'});
   };
   shortcuts.append(jump);
  }
  bar.append(shortcuts);
  const nav=document.createElement('nav');
  nav.className='lh-directory';nav.setAttribute('aria-label','Explore Longhand');
  nav.dataset.topic='Research';
  nav.innerHTML=`<div class="lh-topics">${DIRECTORY.map(([group])=>`<button type="button" aria-pressed="${group==='Research'}">${group}</button>`).join('')}</div>
   <h2 aria-live="polite">Research</h2>
   <div class="lh-sculpture">${engraving('office')}</div>
   <div class="lh-links">${directoryLinks('Research')}</div>
   <div class="lh-destinations"><button type="button" data-open-globe disabled>World markets</button><a href="#macro">Macro atlas</a><a href="#market/positioning">Futures positioning</a><a href="#quant/view/trading">Trading Lab</a></div>`;
  nav.onclick=e=>{
   const topic=e.target.closest('.lh-topics button');if(!topic||topic.getAttribute('aria-pressed')==='true')return;
   nav.querySelectorAll('.lh-topics button').forEach(b=>b.setAttribute('aria-pressed',String(b===topic)));
   nav.dataset.topic=topic.textContent;
   nav.querySelector('h2').textContent=topic.textContent;
   nav.querySelector('.lh-links').innerHTML=directoryLinks(topic.textContent);
   nav.querySelector('.lh-engraving').outerHTML=engraving(({Markets:'markets',Research:'office',Tools:'research',Workspace:'records'})[topic.textContent]);
  };
  mountHorizon(grid,nav);

  mountSwarm(nav);
  const explore=main.querySelector('.lh-explore');
  shortcuts.append(explore);
  explore.textContent='Explore ↑';
  explore.onclick=()=>{
   nav.querySelector('.lh-topics [aria-pressed=true]').focus({preventScroll:true});
   nav.scrollIntoView({block:'center',behavior:document.body.classList.contains('lh-still')||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
 }
 const head=main.querySelector('.lh-sheet:not(.lh-sheet-macro) .lead-sec,.quant-head,.macro-page-title,.page-heading');
 if(!head||route==='library'||head.querySelector('.lh-engraving'))return;
 const motif=route.startsWith('market')?'markets':key==='research'?'research':route.startsWith('portfolio')||head.closest('.lh-sheet-portfolio')?'portfolio':'records';
 head.classList.add('lh-illustrated');
 head.insertAdjacentHTML('beforeend',engraving(motif));

 const room=head.matches('.macro-page-title')?'Macro':motif==='markets'?'Markets':key==='research'?(/\/(tools|research|simulators)$/.test(route)?'Tools':'Research'):
  key==='portfolio'||motif==='portfolio'?'Portfolio':head.closest('.lh-sheet-records')?'Workspace':null;
 if(room)roomArt(head,room);
}

// One link per published report. Grouping is categorical, not a measure of performance.
export function publicationAtlas(rows,url,formatDate){
 const groups=new Map();
 for(const report of rows){
  const category=report.category||'Unavailable';
  if(!groups.has(category))groups.set(category,[]);
  groups.get(category).push(report);
 }
 if(!rows.length)return '';
 const label=r=>[r.ticker,r.title,r.date?formatDate(r.date):'Unavailable'].filter(Boolean).join(' · ');
 return `<nav class="publication-atlas" aria-label="Reports by topic">
  ${[...groups].map(([category,items])=>`<div><strong>${esc(category)}</strong>
   <div class="publication-points">${items.map(r=>`<a href="${esc(url(r))}" title="${esc(label(r))}" aria-label="${esc(label(r))}" target="_blank" rel="noopener noreferrer"></a>`).join('')}</div>
  </div>`).join('')}
  <output>${esc(label(rows[0]))}</output>
 </nav>`;
}
