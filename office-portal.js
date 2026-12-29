import {mountPlanet} from './office-planet.js';

// The same destinations are available to mouse, touch and keyboard users.
export const chapters={
 Markets:[
  ['Markets','markets'],['Dashboards','market/dashboards'],['Fed & rates','market/fed'],['Calendar','market/calendar'],
  ['World markets','macro'],['Market map','market/map'],['FX','market/currencies'],['Companies','market/companies']
 ],
 Research:[
  ['Daily note','market/brief'],['Research library','library'],['Chart of the day','market/chart'],['Filing analyzer','market/filings'],
  ['Central banks','market/banks'],['Recession watch','market/cycle'],['Market history','market/history'],['Research Lab','quant']
 ],
 Signals:[
  ['Alternative data','market/signals'],['Ship tracking','market/ships'],['From orbit','market/orbit'],['Business jets','market/jets'],['Attention','market/attention'],
  ['Prediction markets','market/predictions'],['Insider transactions','market/insiders'],['Fund holdings','market/managers'],['Futures positioning','market/positioning'],['Power demand','market/power']
 ],
 Tools:[
  ['Black–Scholes','market/lab','Black–Scholes'],['Option payoff','market/lab','Payoff'],['Bond pricing','market/lab','Bonds'],['Yield to maturity','market/lab','Yield'],['Position size','market/lab','Position size'],['Compound growth','market/lab','Growth'],
  ['Efficient frontier','market/lab','Frontier'],['Risk & correlation','quant/section/research'],['Portfolio return','quant/section/calculator'],['Valuation','quant/section/valuation'],['Simulators','quant/section/simulators'],['Market challenge','market/challenge']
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
function wave(section){
 let seed=732;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const fx=section==='Tools',research=section==='Research';
 const segments=Array.from({length:223},(_,i)=>{
  const t=i/222;
  const y=research?270-212*Math.exp(-Math.pow((t-.5)/.186,2)):fx?330*t:278-205*t-21*Math.sin(t*13)-10*Math.cos(t*35)-6*Math.sin(t*88)+(random()-.5)*11;
  const x=fx?92+320*(2*t-1)**2:24+430*t;
  return [x,y];
 });
 const d=segments.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join('');
 let dust='';
 for(let i=0;i<2200;i++){
  const [x,y]=segments[Math.floor(random()*segments.length)],u=random(),s=.3+random()*1.25;
  const r=5+u**4*64;
  dust+=`<circle cx="${(x+(random()-.5)*r).toFixed(1)}" cy="${(y+(random()-.5)*r).toFixed(1)}" r="${s.toFixed(1)}" opacity="${(.54-.48*u).toFixed(2)}"/>`;
 }
 return `<svg aria-hidden="true" viewBox="0 0 480 350"><g fill="currentColor">${dust}</g><g fill="none" stroke="currentColor" stroke-linecap="round">
 <path d="${d}" class="portal-halo"/><path d="${d}" stroke-width="1.6"/><path d="${d}" pathLength="1" class="portal-comet"/></g></svg>`;
}
const artworks=new Map();
function art(topic){
 if(['Signals','Workspace','Crypto'].includes(topic))return '<div class="orb-earth" aria-hidden="true"><canvas></canvas></div>';
 if(!artworks.has(topic))artworks.set(topic,wave(topic));
 return artworks.get(topic);
}
function link([name,path,tab]){
 return `<a href="#${path}"${tab?' data-panel="'+tab+'"':''}><span>${name}</span><i aria-hidden="true">↗</i></a>`;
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
  if(button){
   done();if(button.getAttribute('aria-pressed')!=='true')button.click();
   button.focus({preventScroll:true});button.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});
  }
 };
 const observer=new MutationObserver(find);
 observer.observe(document.querySelector('#main'),{childList:true,subtree:true});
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
 trigger.id='office-explore';trigger.type='button';trigger.setAttribute('aria-haspopup','dialog');
 trigger.setAttribute('aria-label','Explore all sections');trigger.title='Explore all sections';
 trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45"><circle cx="12" cy="12" r="9"/><path d="m16.8 7.2-2.95 6.65-6.65 2.95 2.95-6.65Z"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg><span>Explore</span>';
 finder.before(trigger);
 const dialog=document.createElement('dialog');
 dialog.id='office-portal';dialog.setAttribute('aria-labelledby','portal-title');
 dialog.innerHTML=`<div class="portal-bar"><a href="#overview">Longhand Office</a><div class="portal-tabs">${headings.map(name=>'<button type="button" data-section="'+name+'">'+name+'</button>').join('')}</div><button type="button" data-dismiss aria-label="Close explorer">×</button></div>
 <div class="portal-scene"><div class="portal-planet"></div><div class="portal-body"></div></div>
 <div class="portal-foot"><button data-step="-1" aria-label="Previous section">←</button><output></output><button data-step="1" aria-label="Next section">→</button></div>`;
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s),tabs=[...dialog.querySelectorAll('[data-section]')];
 let active,mounted;
 function select(topic){
  if(active===topic)return;
  mounted?.abort();
  active=dialog.dataset.section=topic;
  mounted=new AbortController();
  const index=headings.indexOf(topic),items=chapters[topic],mid=items.length/2;
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===topic)));
  tabs[index].scrollIntoView({behavior:'instant',inline:'nearest',block:'nearest'});
  $('.portal-body').innerHTML=`<h1 id="portal-title">${topic}</h1><div class="portal-layout"><div class="portal-links">${items.slice(0,mid).map(link).join('')}</div>
  <div class="portal-art">${art(topic)}</div><div class="portal-links">${items.slice(mid).map(link).join('')}</div></div>`;
  $('output').textContent='0'+(index+1)+'   /   0'+headings.length;
  if($('.orb-earth'))mountPlanet($('.orb-earth'),{longitude:topic==='Signals'?104:topic==='Crypto'?-48:116,phase:topic==='Crypto'?-.53:-.17},mounted.signal);
 }
 function step(by){select(headings[(headings.indexOf(active)+by+headings.length)%headings.length]);}
 function close(){
  mounted?.abort();active=undefined;
  if(dialog.open)dialog.close();
  $('.portal-body').replaceChildren();
 }
 trigger.onclick=()=>{dialog.showModal();dialog.scrollTop=0;select(currentTopic());$('[aria-pressed=true]').focus({preventScroll:true});};
 dialog.oncancel=e=>{e.preventDefault();close();};
 dialog.onclick=e=>{
  const b=e.target.closest('button,a');if(!b)return;
  if(b.dataset.section)select(b.dataset.section);
  if(b.dataset.step)step(+b.dataset.step);
  if(b.hasAttribute('data-dismiss'))close();
  if(b.hash&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
   e.preventDefault();
   const hash=b.hash,tab=b.dataset.panel;
   close();location.hash=hash;openPanel(hash,tab);
  }
 };
 dialog.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();step(e.key==='ArrowLeft'?-1:1);
   $('[aria-pressed=true]').focus({preventScroll:true});
  }
 };
 dialog.onpointermove=e=>{
  if(!dialog.open||e.pointerType==='touch'||document.body.classList.contains('lh-still')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  $('.portal-scene').style.setProperty('--drift',((e.clientX/innerWidth-.5)*22).toFixed(1)+'px');
 };
 window.addEventListener('hashchange',()=>{if(dialog.open)close();});
}
