// Sheets 04 to 06 (Research Lab, Portfolio, Records & Data Sources) from the design preview, applied to the live pages.
// These pages hold the visitor's own records, kept in this browser, so their tools stay exactly as they are; this layer
// only adds the sheet's presentation: the sheet label above the page heading, the heading first on the page, and the
// "Deep analysis" chooser that lists the sheet's other views. Labels and routes come from the Office's own navigation.
import {marketLeaders,roomScene} from './office-scenes.js';
import {mountPortal} from './office-portal.js';
import {mountSky} from './office-sky.js';
import {mountHorizon} from './office-horizon.js';
import {WORKSPACE_PAGES} from './workspace-navigation.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SHEETS={
 research:{no:'04',name:'Research Lab',match:r=>r==='quant'||r.startsWith('quant/'),overview:r=>r==='quant'||r==='quant/view/overview'},
 portfolio:{no:'05',name:'Portfolio',match:r=>r==='portfolios'||r==='portfolios/real'||r.startsWith('portfolio/')||r==='decisions'||r==='theses',overview:r=>r==='portfolios'||r==='portfolios/real'},
 records:{no:'06',name:'Records & Data Sources',match:r=>r==='records'||r==='data-sources'||r.startsWith('data-sources/')||r==='library',overview:r=>r==='records'||r==='data-sources'}};
// what each view is for, in the words of the design preview where it had them
const LINES={
 '#quant/view/overview':'The instrument brief: price, historical risk and the models available for a ticker.',
 '#quant/view/signals':'Compare factor scores, price and volume signals, and sector-relative ranks for US and IDX stocks.',
 '#quant/view/intelligence':'Compare US and Indonesia equities with their local indexes across 5, 20 or 60 sessions.',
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
 thesis:['Investment lab','Argument, evidence, and a review date. Earlier text stays when you revise.'],
 saved:['Saved research','Searchable archives of core analyses, advanced studies, registered forecasts, manual studies, ticker studies and valuations.'],
 intelligence:['Market coverage','Select a stock to compare its adjusted return with the local price index. The cloud scan updates with each Office publication.'],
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
  mountOverview(main);
  if(main.querySelector(".market-console"))marketLeaders(main);
  const tabs=main.querySelector('.lh-sheet #mtabs');
  if(tabs)mountSheetNavigation(tabs);
 }
 if(main&&route==='library')void import('./lab-workbench.js').then(m=>{if(main.isConnected&&location.hash==='#library')m.mountEvidence(main);}).catch(()=>{});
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
 roomScene(main,route);
 if(key!=='research'&&sheet.overview(route)&&!main.querySelector('.lh-deep')){
  const list=views(key,main).filter(v=>!v.current&&v.route!=='#'+route);
  if(list.length){
   const deep=document.createElement('section');deep.className='lh-deep';deep.setAttribute('aria-labelledby','lh-deep-title');
   deep.innerHTML=`<div class="lh-deep-head"><div><p class="lh-skin-kicker">Deep analysis</p><h2 id="lh-deep-title">Choose what to study next</h2></div><p>Each view opens on its own. Your records stay in this browser.</p></div><div class="lh-tiles">${list.map((v,i)=>`<a class="lh-tile" href="${esc(v.route)}"><span class="lh-tile-no">${String(i+1).padStart(2,'0')}</span><span class="lh-tile-title">${esc(v.label)}</span><span class="lh-tile-line">${esc(LINES[v.route]||LINES[v.id]||'')}</span><span class="lh-tile-go">Open</span></a>`).join('')}</div>`;
   main.append(deep);
  }
 }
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

function mountOverview(main){
 const grid=main.querySelector('.command-center .cc-grid');
 if(grid&&!main.querySelector('.lh-horizon')){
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
  mountHorizon(grid);
  const explore=main.querySelector('.lh-explore');
  shortcuts.append(explore);
  explore.textContent='All sections';
  explore.onclick=()=>document.querySelector('#office-explore').click();
 }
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

// Use the same catalogue and allowlisted report URLs as the Library.
export function featurePublications(reports,url){
 const latest=document.querySelector('#main .lh-latest');
 if(!latest)return;
 const featured=reports[0];
 latest.innerHTML=featured?`<a href="${esc(url(featured))}" target="_blank" rel="noopener noreferrer">${esc(featured.title)}</a><time>${esc(featured.date)}</time>`:'';
}
