import {chapterArt} from './constellations.js';
// The same destinations are available to mouse, touch and keyboard users.
export const chapters={
 Markets:[
  ['Global markets','markets'],['Dashboards','market/dashboards'],['Fed & rates','market/fed'],['Calendar','market/calendar'],
  ['World','macro'],['Market map','market/map'],['FX','market/currencies'],['Companies','market/companies'],
  ['US stocks','market/us'],['Indonesia','market/idx'],['Bonds','market/bonds'],['Commodities','market/commodities'],['Deep analysis','market/compare'],['Fund holdings','market/managers']
 ],
 Research:[
  ['Daily note','market/brief'],['Research Library','library'],['Chart of the day','market/chart'],['Filing analyzer','market/filings'],
  ['Central banks','market/banks'],['Recession watch','market/cycle'],['Market history','market/history'],['Research Lab','quant']
 ],
 Signals:[
  ['Hedge Fund Data','market/signals'],['Fund holdings','market/managers'],['Ship tracking','market/ships'],['From orbit','market/orbit'],['Business jets','market/jets'],['Attention','market/attention'],
  ['Prediction markets','market/predictions'],['Insider transactions','market/insiders'],['Futures positioning','market/positioning'],['Power demand','market/power']
 ],
 Tools:[
  ['Black–Scholes','market/lab','Black–Scholes'],['Option payoff','market/lab','Payoff'],['Bond pricing','market/lab','Bonds'],['Yield to maturity','market/lab','Yield'],['Position size','market/lab','Position size'],['Compound growth','market/lab','Growth'],
  ['Efficient frontier','market/lab','Frontier'],['Risk & correlation','quant/section/research'],['Portfolio return','quant/section/calculator'],['Valuation','quant/section/valuation'],['Simulators','quant/section/simulators'],['Market challenge','market/challenge'],['Research Lab','quant'],['Trading Lab','quant/view/trading']
 ],
 Practice:[
  ['Market replay','quant/section/simulators','trade'],['Portfolio stress','quant/section/simulators','risk'],['Lump sum or drip','quant/section/simulators','timing'],['Trading Lab','quant/view/trading'],['Portfolio builder','portfolios'],
  ['Higher or lower','market/challenge','Higher or lower'],['Guess the year','market/challenge','Guess the year'],['Guess the Fed','market/challenge','Guess the Fed'],['Recession call','market/challenge','Recession call'],['Drawdowns','market/history']
 ],
 Crypto:['Prices','Compare','Where it trades','Bitcoin network','Derivatives','Stablecoins','DeFi','Fear & Greed'].map(option=>[option,'market/crypto',option]),
 Workspace:[
  ['Paper portfolios','portfolios'],['Real portfolios','portfolios/real'],['Decisions','decisions'],['Investment theses','theses'],
  ['Saved studies','quant/section/models'],['Instrument research','quant/section/ticker'],['Records','records'],['Data sources','data-sources']
 ]
};
const headings=Object.keys(chapters);
function link([name,path,tab]){
 return `<a href="#${path}"${tab?' data-panel="'+tab+'"':''}><span>${name}</span></a>`;
}
export function openPanel(path,tab){
 if(!tab)return;
 // Route changes can hydrate after the link has been followed.
 let timer;
 const done=()=>{clearTimeout(timer);observer.disconnect();};
 const find=()=>{
  const simulation=path==='#quant/section/simulators';
  const page=simulation?document.querySelector('#main'):document.querySelector('.obs[data-desk="'+path.slice(8)+'"]');
  if(location.hash!==path||!page)return;
  const button=[...page.querySelectorAll(simulation?'[data-sim]':'[data-option]')].find(b=>(b.dataset.option||b.dataset.sim)===tab);
  // Simulator tabs appear before the public catalogue has loaded. Configure
  // marks each tab with aria-pressed once its event handlers can take clicks.
  if(button&&(!simulation||button.hasAttribute('aria-pressed'))){
   done();if(button.getAttribute('aria-pressed')!=='true')button.click();
   button.focus({preventScroll:true});button.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});
  }
 };
 const observer=new MutationObserver(find);
 observer.observe(document.querySelector('#main'),{childList:true,subtree:true,attributeFilter:['aria-pressed']});
 timer=setTimeout(done,14000);setTimeout(find,0);
}
function currentTopic(){
 const hash=location.hash.slice(1);
 return headings.find(topic=>chapters[topic].some(([,route])=>route===hash))||'Markets';
}

export function mountPortal(){
 const finder=document.querySelector('#office-search');
 if(!finder||document.getElementById('office-explore'))return;
 const trigger=document.createElement('button');
 trigger.id='office-explore';trigger.type='button';trigger.title='All sections';
 trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-label','All sections');
 trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','office-portal');
 trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">'+[5,12,19].flatMap(x=>[5,12,19].map(y=>'<circle cx="'+x+'" cy="'+y+'" r="1.65"/>')).join('')+'</svg>';
 finder.before(trigger);
 const brand=document.querySelector('.office-sidebar .brand');
 const mobileBrand=brand.cloneNode(true);mobileBrand.classList.add('compact-brand');
 document.querySelector('#office-menu').after(mobileBrand);
 const dialog=document.createElement('dialog');
 dialog.id='office-portal';dialog.setAttribute('aria-labelledby','portal-title');
 dialog.innerHTML=`<div class="portal-bar">${brand.outerHTML}<div class="portal-tabs">${headings.map(name=>'<button type="button" data-section="'+name+'">'+(name==='Signals'?'Hedge Fund Data':name)+'</button>').join('')}</div><button type="button" data-dismiss aria-label="Close explorer"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5" stroke="currentColor" stroke-width="1.5"/></svg></button></div>
 <div class="portal-body"></div>`;
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s),tabs=[...dialog.querySelectorAll('[data-section]')];
 let scene,opener;
 function select(topic){
  scene?.abort();scene=new AbortController();
  dialog.dataset.section=topic;
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===topic)));
  const entries=chapters[topic],count=entries.length;
  const main=topic==='Markets'?8:count,split=Math.ceil(main/2);
  const side=(start,end)=>'<div>'+entries.slice(start,end).map(link).join('')+'</div>';
  $('.portal-body').innerHTML=`<h2 id="portal-title">${topic==='Signals'?'Hedge Fund Data':topic}</h2>
    <div class="portal-layout"><div class="chapter-art" aria-hidden="true"></div>
    <div class="portal-links">${side(0,split)}${side(split,main)}
    ${count>main?'<nav aria-label="Asset classes">'+entries.slice(main).map(link).join('')+'</nav>':''}</div></div>`;
  dialog.scrollTop=0;
  $('[aria-pressed=true]').scrollIntoView({behavior:'instant',inline:'nearest',block:'nearest'});
  chapterArt($('.chapter-art'),topic,scene.signal);
 }
 function close(){
  scene?.abort();trigger.setAttribute('aria-expanded','false');
  if(dialog.open)dialog.close();
  $('.portal-body').replaceChildren();
  if(opener?.isConnected)opener.focus({preventScroll:true});
 }
 function open(origin,topic){
  opener=origin;trigger.setAttribute('aria-expanded','true');
  dialog.showModal();select(topic);$('[aria-pressed=true]').focus({preventScroll:true});
 }
 trigger.onclick=()=>open(trigger,currentTopic());
 document.addEventListener('click',e=>{
  const source=e.target.closest('[data-chapter]');
  if(!source||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
  e.preventDefault();
  open(source.closest('#office-sidebar')&&matchMedia('(max-width:1000px)').matches?document.querySelector('#office-menu'):source,source.dataset.chapter);
 });
 dialog.oncancel=e=>{e.preventDefault();close();};
 dialog.onclick=e=>{
  const b=e.target.closest('button,a');if(!b)return;
  if(b.dataset.section)select(b.dataset.section);
  if(b.hasAttribute('data-dismiss'))close();
  if(b.hash&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
   e.preventDefault();
   const hash=b.hash,tab=b.dataset.panel;
   close();
   if(location.hash===hash&&!tab)window.scrollTo({top:0,behavior:'instant'});
   location.hash=hash;openPanel(hash,tab);
  }
 };
 dialog.onkeydown=e=>{
  if(e.defaultPrevented||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  const n=headings.length,index=headings.indexOf(dialog.dataset.section);
  select(headings[(index+(e.key==='ArrowLeft'?-1:1)+n)%n]);
  $('[aria-pressed=true]').focus({preventScroll:true});
 };
 window.addEventListener('hashchange',()=>{if(dialog.open)close();});
}
