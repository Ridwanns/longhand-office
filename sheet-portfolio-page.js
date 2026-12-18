// Sheet 05 Portfolio from the design preview, holding the Office's own portfolio components.
// The preview worked from clearly labelled example ledgers priced at published closes. Here every section is filled
// with the live, tested components instead (valuation, published-close pricing, transaction ledger, cash flows,
// performance, statement reconciliation, related decisions), rendered hidden with the page so their own mounts run
// unchanged and then moved into the sheet. Recording, editing, pricing and reconciling work exactly as before.
import {hostSheet} from './sheet-host.js';
import {mountSheetViews} from './sheet-views.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// section headings from the preview (design/preview/portfolio.js)
const SECTIONS=[
 ['groups','Workspace','Paper and real accounts','Paper simulates trades. Real tracks investments you enter. No orders are placed.'],
 ['holdings','Holdings &amp; valuation','Holdings','Weighted-average cost includes fees. Cost, realised trading profit and unrealised P/L are kept separate. Each currency stands alone.'],
 ['journal','Transaction journal','Transaction journal','Your prices and fees. Each sale shows the average cost it consumed and the trading profit it realised.'],
 ['income','Capital and income','Capital &amp; income','External flows are recorded separately from trades. They mark the boundaries that time-weighted return needs.'],
 ['pricing','Published daily closes','Closing prices','Choose a published close for each holding. The original raw close and the ledger price are shown with their session, so a stale price is visible.'],
 ['performance','Performance · dated capital','Performance','Time-weighted return links periods between cash flows. Money-weighted return accounts for their timing and size.'],
 ['reconcile','Statement reconciliation','Reconciliation','Compare a closing statement with the ledger. Differences are shown, never silently corrected.'],
 ['decisions','Decision room','Decision journal','Preserve what you knew, what you expected and what happened next. Earlier text is retained when you add a review.']];
const PER_PORTFOLIO=['holdings','journal','income','pricing','performance','reconcile'];
export function portfolioSheetPage(live,{kind,route}){
 // the same numbered detail bubble as sheets 02, 03 and 06; .sec-head>div:first-child is a flex row of bubble + title
 const sections=SECTIONS.map(([id,kicker,title,lede],i)=>`<section class="msec" id="${id}"><div class="panel glass cc-panel"><div class="sec-head"><div><span class="dbub" aria-label="Detail ${i+1} of sheet 05"><b>${i+1}</b><i>05</i></span><div class="ttl"><div class="kicker">Detail ${i+1} · ${kicker}</div><h2>${title}</h2><p>${lede}</p></div></div></div><div class="lh-embedded" data-embed="${id}"></div></div></section>`).join('');
 return `<div class="lh-sheet lh-sheet-portfolio cc" data-sheet="portfolio" data-kind="${esc(kind)}" data-route="${esc(route)}"><nav class="mtabs" id="mtabs" aria-label="Sheet 05 Portfolio sections"><div class="seg"></div></nav><div class="lh-sheet-body"><section class="msec lead-sec"><div class="kicker" data-portfolio-kicker>Sheet 05 · Portfolio · manual records, Paper and Real kept apart</div><h1 data-portfolio-title>Portfolios</h1><p class="dek" data-portfolio-dek>Saved in this browser. Valuations use recorded prices or dated closes.</p></section>${sections}</div><div class="lh-sheet-foot"><span>Your records stay in this browser. There is no brokerage connection and no order is placed.</span></div></div><div class="lh-live-holder" hidden>${live}</div>`;
}
let host=null;
const move=(holder,slot,selector,{intro=false,open=false}={})=>{const el=holder.querySelector(selector);if(!el)return false;if(intro)el.classList.add('lh-intro-hidden');if(open&&el.tagName==='DETAILS')el.open=true;slot.append(el);return true;};
// Follow an ordinary account link into the chosen tool, once. New tabs
// still open the account summary and never inherit a different selection.
let nextTool;
function choose(holder,root){
 root.addEventListener('click',event=>{
  const account=event.target.closest('.lh-portfolio-list a');
  if(!account||event.defaultPrevented||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  const view=account.closest('[data-embed]')?.dataset.embed;
  nextTool={hash:account.hash,view};
  window.addEventListener('hashchange',()=>{nextTool=null},{once:true});
 });
 // list and decision pages: the per-portfolio views point to the portfolios themselves
 const links=[...holder.querySelectorAll('a[href^="#portfolio/"]')].filter((a,i,all)=>all.findIndex(b=>b.getAttribute('href')===a.getAttribute('href'))===i);
 const list=links.length?`<ul class="lh-portfolio-list">${links.map(a=>`<li><a href="${esc(a.getAttribute('href'))}"><span>${esc(a.textContent.trim())}</span><span>Open →</span></a></li>`).join('')}</ul>`:'';
 for(const id of PER_PORTFOLIO){const slot=root.querySelector(`[data-embed="${id}"]`);slot.innerHTML=`<p class="lh-sheet-empty">${links.length?'Choose a portfolio to see this view.':'No portfolio is recorded in this group yet. <button type="button" data-view="overview" class="btn-line">Open portfolios</button>'}</p>${list}`;}
}
export function mountPortfolioSheet(){
 const root=document.querySelector('.lh-sheet[data-sheet="portfolio"]');if(!root)return;host?.stop();host=hostSheet(root);
 const holder=root.parentElement.querySelector('.lh-live-holder'),kind=root.dataset.kind,slot=id=>root.querySelector(`[data-embed="${id}"]`);
 const head=holder.querySelector('.page-heading');
 if(kind==='detail'){
  const name=head?.querySelector('h1')?.textContent.trim(),eyebrow=head?.querySelector('.eyebrow')?.textContent.trim().toLowerCase(),lede=head?.querySelector('p:not(.eyebrow)')?.textContent.trim();
  root.querySelector('#groups .sec-head').hidden=true;
  if(name)root.querySelector('[data-portfolio-title]').textContent=name;
  for(const title of root.querySelectorAll('.msec:not(#groups) .ttl h2')){
   const account=document.createElement('button');
   account.type='button';
   account.className='portfolio-context';
   account.dataset.view='overview';
   const mode=head?.querySelector('.eyebrow')?.textContent.trim().split(' / ')[0];
   const currency=eyebrow?.split(' · ').at(-1);
   account.textContent='← '+[name,mode,currency?.toUpperCase()].filter(Boolean).join(' · ');
   title.before(account);
  }
  if(eyebrow)root.querySelector('[data-portfolio-kicker]').textContent=eyebrow;
  if(lede)root.querySelector('[data-portfolio-dek]').textContent=lede;
  for(const s of ['a.back-link','.page-heading .toolbar','.toolbar','dl.ledger-summary.paper-balance','[data-position-preview]'])move(holder,slot('groups'),s);
  move(holder,slot('pricing'),'.published-portfolio-prices');
  move(holder,slot('holdings'),'#manual-valuation');
  move(holder,slot('journal'),'#ledger-details',{open:true});
  const trade=slot('groups').querySelector('[data-action=transaction]');
  if(trade){
   const action=document.createElement('button');
   action.type='button';
   action.className='primary journal-action';
   action.textContent=trade.textContent;
   action.onclick=()=>trade.click();
   slot('journal').prepend(action);
  }
  move(holder,slot('income'),'.cash-flow-section');
  move(holder,slot('performance'),'.portfolio-performance',{intro:true});
  move(holder,slot('reconcile'),'.statement-reconciliation');
  move(holder,slot('decisions'),'nav.workflow-links');
  for(const id of PER_PORTFOLIO)if(!slot(id).children.length)slot(id).innerHTML='<p class="lh-sheet-empty">Nothing to show for this portfolio yet.</p>';
 }else{
  choose(holder,root);
  if(kind==='decisions'){
   // Decision journal is already its own destination in the Portfolio nav.
   // The account-specific tabs here used to open a blank group.
   root.querySelector('#mtabs').hidden=true;
   // Keep the primary action when the list replaces its empty state.
   if(!holder.querySelector('.empty-state [data-action=decision]'))move(holder,slot('decisions'),'.page-heading [data-action=decision]');
   [...holder.children].forEach(el=>{if(!el.matches('.page-heading'))slot('decisions').append(el);});
  }else{
   const real=kind==='real',lead=root.querySelector('.lead-sec');
   lead.querySelector('h1').textContent=real?'Real portfolios':'Paper portfolios';
   lead.querySelector('[data-portfolio-kicker]').textContent=real?'Manual records':'Simulation';
   lead.querySelector('.dek').textContent=real?'Record actual trades by hand. No brokerage connection.':'Test trades with simulated cash. No orders are placed.';
   const tabs=[...holder.querySelectorAll('nav.portfolio-mode-tabs a')];
   const create=holder.querySelector('.page-heading button.primary,.page-heading .toolbar button');
   const groups=document.createElement('div');
   groups.className='pgroups';
   for(const [i,tab] of tabs.entries()){
    const active=i===Number(real),item=document.createElement(active?'div':'a');
    item.className='pg'+(active?' on':'');
    item.dataset.group=i?'real':'paper';
    if(!active)item.href=tab.getAttribute('href');
    item.innerHTML=`<b class="num">${esc(tab.querySelector('span')?.textContent??'—')}</b> ${i?'Real':'Paper'}${active?'':' ↗'}`;
    groups.append(item);
   }
   if(create)groups.prepend(create);
   lead.append(groups);
   root.querySelector('#groups .sec-head').hidden=true;
   const steps=holder.querySelector('ol.paper-steps'),guide=document.createElement('details');
   guide.className='lh-start';
   guide.innerHTML='<summary>How to get started</summary>';
   if(steps)guide.append(steps);
   for(const note of holder.querySelectorAll(':scope > .quiet-note'))guide.append(note);
   for(const el of [...holder.children]){
    if(!el.matches('.page-heading,nav.portfolio-mode-tabs,.empty-state'))slot('groups').append(el);
   }
   slot('groups').append(guide);
  }
 }
 if(!slot('decisions').children.length)slot('decisions').innerHTML='<p class="lh-sheet-empty"><a href="#decisions">Open the decision journal →</a></p>';
 else if(kind!=='decisions')slot('decisions').insertAdjacentHTML('beforeend','<p class="lh-sheet-empty"><a href="#decisions">Open the decision journal →</a></p>');
 const initial=kind==='detail'&&nextTool?.hash===location.hash?nextTool.view:undefined;
 nextTool=null;
 mountSheetViews(host.listen,'portfolio',null,kind==='decisions'?'decisions':initial);
}
