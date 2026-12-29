// The first screen and the desk share the same quoted instruments. There is no second feed.
import {OVERVIEW_MARKETS} from './overview-contract.js';

const advance=element=>{
 element.tabIndex=-1;
 element.focus({preventScroll:true});
 element.scrollIntoView({block:'start',behavior:document.body.classList.contains('lh-still')||
  matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
};

export function mountHorizon(grid,directory){
 const cover=document.createElement('section');
 cover.className='lh-horizon';
 cover.setAttribute('aria-labelledby','lh-intro');
 cover.innerHTML=`<h1 id="lh-intro">Markets in perspective.</h1>
  <div class="lh-sunrise" aria-hidden="true">
   <svg viewBox="0 0 1400 300" preserveAspectRatio="none">
    <defs>
     <linearGradient id="lh-rim">
      <stop stop-color="currentColor" stop-opacity=".08"/><stop offset=".28" stop-color="currentColor" stop-opacity=".54"/>
      <stop offset=".5" stop-color="currentColor"/><stop offset=".72" stop-color="currentColor" stop-opacity=".54"/>
      <stop offset="1" stop-color="currentColor" stop-opacity=".08"/>
     </linearGradient>
    <path id="lh-limb" d="M-10 230 Q700 -190 1410 230" fill="none" stroke="url(#lh-rim)"/>
    </defs>
    <use href="#lh-limb" stroke-width="11" class="lh-corona"/>
    <use href="#lh-limb" stroke-width="4" class="lh-bloom"/>
    <use href="#lh-limb" stroke-width="1.8"/>
   </svg><i></i>
  </div>
  <div class="lh-launch">
   <button type="button" class="lh-discover">Explore <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button>
   <button type="button" data-open-globe disabled><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12h20"/></svg>World markets</button>
  </div>
  <nav class="lh-tape" aria-label="Dated market quotes">
   <a href="#markets">Markets <svg width="36" height="10" viewBox="0 0 36 10" aria-hidden="true"><path d="M0 5H34m-5-4 5 4-5 4" stroke="currentColor" fill="none"/></svg></a>
   <div class="lh-quotes">${OVERVIEW_MARKETS.map(m=>`<button type="button" disabled><span>${m.label}</span><strong>—</strong><b></b><time></time></button>`).join('')}</div>
  </nav>`;
 grid.before(cover,directory);
 cover.querySelector('.lh-discover').onclick=()=>advance(directory);
 const track=cover.querySelector('.lh-quotes');
 track.onclick=event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  grid.querySelector('.cc-switch').children[Array.from(track.children).indexOf(button)].click();
  advance(grid.querySelector('.desk-feature'));
 };

 // The active section follows ordinary document scrolling, including keyboard and touch.
 const rail=document.createElement('nav');
 rail.className='lh-sections';
 rail.setAttribute('aria-label','Overview navigation');
 const sections=[['Introduction',cover],['Explore',directory],['Market overview',grid.querySelector('.cc-bar')],
  ['Sessions',grid.querySelector('.desk-feature')],['Schedule',grid.querySelector('.desk-schedule')],
  ['Rates',grid.querySelector('.cc-rates')],['Price comparison',grid.querySelector('.command-markets')],['Portfolio',grid.querySelector('.command-portfolio')]];
 const entries=[];
 for(const [label,section] of sections){
  if(!section)continue;
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.onclick=()=>{
   if(section===cover)window.scrollTo({top:0,behavior:'instant'});
   else advance(section);
  };
  rail.append(button);
  entries.push({section,button});
 }
 cover.append(rail);
 const observer=new IntersectionObserver(records=>{
  for(const record of records){
   const entry=entries.find(x=>x.section===record.target);
   entry.visible=record.intersectionRatio;
  }
  const current=entries.filter(item=>item.visible).sort((a,b)=>b.visible-a.visible)[0];
  if(!current)return;
  for(const entry of entries){
   if(entry===current)entry.button.setAttribute('aria-current','location');
   else entry.button.removeAttribute('aria-current');
  }
 },{threshold:[0,.2,.5,.8,1]});
 for(const item of entries)observer.observe(item.section);
 const cleanup=new MutationObserver(()=>{
  if(!cover.isConnected){observer.disconnect();cleanup.disconnect();}
 });
 cleanup.observe(document.querySelector('#main'),{childList:true});
}

export function updateTape(root,index,{price,move,tone,when,date}){
 const button=root.querySelector('.lh-quotes')?.children[index];
 if(!button)return;
 const [label,value,delta,time]=button.children;
 button.disabled=!date;
 value.textContent=price;
 delta.textContent=move;
 delta.className=tone;
 time.textContent=when;
 time.dateTime=date||'';
 button.title=date?'View '+label.textContent+' sessions · '+when:'No published quote';
}
