import {stories,startStories} from './office-stories.js';
// The first screen and the desk share the same quoted instruments. There is no second feed.
import {globalTape} from './global-markets.js';

const advance=element=>{
 element.tabIndex=-1;
 element.focus({preventScroll:true});
 element.scrollIntoView({block:'start',behavior:document.body.classList.contains('lh-still')||
  matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
};

export function mountHorizon(grid){
 const directory=stories(),life=new AbortController();
 const cover=document.createElement('section');
 cover.className='lh-horizon';
 cover.setAttribute('aria-labelledby','lh-intro');
 cover.innerHTML=`<h1 id="lh-intro" class="lh-headline">The shape of markets.</h1>
  <div class="lh-sunrise" aria-hidden="true">
   <svg viewBox="0 0 1400 300" preserveAspectRatio="none">
    <defs>
     <linearGradient id="lh-rim">
      <stop stop-color="currentColor" stop-opacity=".08"/><stop offset=".28" stop-color="currentColor" stop-opacity=".54"/>
      <stop offset=".5" stop-color="currentColor"/><stop offset=".72" stop-color="currentColor" stop-opacity=".54"/>
      <stop offset="1" stop-color="currentColor" stop-opacity=".08"/>
     </linearGradient>
    <path id="lh-limb" d="M-10 242 Q700 -202 1410 242" fill="none" stroke="url(#lh-rim)"/>
    </defs>
    <use href="#lh-limb" stroke-width="11" class="lh-corona"/>
    <use href="#lh-limb" stroke-width="4" class="lh-bloom"/>
    <use href="#lh-limb" stroke-width="1.8"/>
   </svg><i></i>
  </div>
  <button type="button" class="lh-discover" aria-label="Explore Longhand"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m4 9 8 8 8-8" fill="none" stroke="currentColor" stroke-width="1.25"/></svg></button>
  <nav class="lh-tape" aria-label="Dated market quotes">
   <a href="#markets">Markets <svg width="36" height="10" viewBox="0 0 36 10" aria-hidden="true"><path d="M0 5H34m-5-4 5 4-5 4" stroke="currentColor" fill="none"/></svg></a>
   <div class="lh-quotes"></div>
  </nav>`;
 if(document.documentElement.dataset.arrival==='home')cover.dataset.initial='';
 grid.before(cover,directory);
 startStories(directory,life.signal);
 cover.querySelector('.lh-discover').onclick=()=>advance(directory.firstElementChild);
 globalTape(cover.querySelector('.lh-quotes'));
 // The active section follows ordinary document scrolling, including keyboard and touch.
 const rail=document.createElement('nav');
 rail.className='lh-sections';
 rail.setAttribute('aria-label','Overview navigation');
 const sections=[['Introduction',cover],...['Research','Markets','Quad 1–4','World markets','Tools'].map((label,i)=>[label,directory.children[i]]),
  ['Overview',grid.querySelector('.cc-bar')],['Sessions',grid.querySelector('.desk-feature')],['Schedule',grid.querySelector('.desk-schedule')],['Rates',grid.querySelector('.cc-rates')]];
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
  if(!cover.isConnected){life.abort();observer.disconnect();cleanup.disconnect();}
 });
 cleanup.observe(document.querySelector('#main'),{childList:true});
}
