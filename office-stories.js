import {daily} from './global-markets.js';
import {loadSheetData} from './sheet-host.js';
import {mountPlanet} from './office-planet.js';
import {galaxy} from './constellations.js';

const esc=value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pp=v=>(v>0?'+':'')+v.toFixed(2)+' pp';
const arrow='<svg width="46" height="12" viewBox="0 0 46 12" fill="none" aria-hidden="true"><path d="M0 6h44m-5-5 5 5-5 5" stroke="currentColor"/></svg>';
const jump=(url,text,topic='')=>`<a href="#${url}" ${topic?'data-chapter="'+topic+'"':''}>${text} ${arrow}</a>`;

// The annual and latest groups match Cycle & quad, including its reviewed
// Indonesian series. An unavailable reading is never assigned to a quadrant.
export function quadGroups(cycles,macro,year){
 const groups=[[],[],[],[],[]];
 for(const [code,c] of Object.entries(cycles)){
  const series=code==='IDN'?macro.cycle:c;
  const latest=series.latest,annual=series.annual?.find(r=>+r[0]===year);
  const [q,g,p,period]=year?[annual?.[3],annual?.[1],annual?.[2],'WDI · '+year+' vs '+(year-1)]:
   [latest?.quad,latest?.gdp?.ch,latest?.cpi?.ch,latest?.note||('GDP '+latest?.gdp?.per+' · CPI '+latest?.cpi?.per)];
  const valid=Number.isFinite(g)&&Number.isFinite(p)&&[1,2,3,4].includes(q);
  groups[valid?q:0].push({name:c.name,code,g,p,period});
 }
 for(const rows of groups)rows.sort((a,b)=>a.name.localeCompare(b.name,'en'));
 return groups;
}

async function quadrants(host){
 try{
  const [cycles,macro]=await loadSheetData(['cycles','macro-sheet']);
  if(!host.isConnected)return;
  const years=[...new Set(Object.values(cycles).flatMap(c=>c.annual?.map(v=>+v[0])||[]))].filter(Number.isFinite).sort((a,b)=>b-a);
  const label=['','Growth up, inflation down','Growth and inflation up','Growth down, inflation up','Growth and inflation down'];
  host.innerHTML=`<div class="quad-sky">${[3,2,4,1].map(n=>`<button type="button" data-quadrant="${n}"><strong>Quad ${n}</strong><span></span></button>`).join('')}</div>
   <div class="quad-focus"><label>Period <select aria-label="Quad period"><option value="">Latest releases</option>${years.map(y=>'<option>'+y+'</option>').join('')}</select></label>
   <h2></h2><div class="quad-members"></div><output aria-live="polite"></output><small></small>${jump('macro','Macro atlas')}</div>`;
  const read=host.querySelector('output'),heading=host.querySelector('h2'),members=host.querySelector('.quad-members');
  const keys=[...host.querySelectorAll('[data-quadrant]')],period=host.querySelector('select');
  let groups;
  function select(n){
   const rows=groups[n];
   keys.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.quadrant===n)));
   heading.textContent=label[n];
   members.innerHTML=rows.map(r=>'<button type="button" title="'+esc(r.name)+'">'+esc(r.code)+'</button>').join('');
   read.textContent='No economies in this quadrant for the selected period.';
   const buttons=[...members.children];
   buttons.forEach((b,i)=>b.onclick=()=>{
    const r=rows[i];
    for(const el of buttons)el.setAttribute('aria-pressed',String(b===el));
    read.innerHTML=`<b>${esc(r.name)}</b><span>GDP ${pp(r.g)}　 CPI ${pp(r.p)}</span><span>${esc(r.period)}</span>`;
   });
   buttons[0]?.click();
  }
  period.onchange=()=>{
   groups=quadGroups(cycles,macro,+period.value);
   for(const b of keys){
    const n=+b.dataset.quadrant;
    b.querySelector('span').textContent=groups[n].length+' '+(groups[n].length===1?'economy':'economies');
    b.onclick=()=>select(n);
   }
   host.querySelector('small').textContent=(period.value?'Annual change in rates, World Bank WDI. ':'Latest GDP growth and CPI changes may cover different periods. ')+groups[0].length+' on an axis or unavailable.';
   select(+host.querySelector('[aria-pressed=true][data-quadrant]')?.dataset.quadrant||1);
  };
  period.onchange();
 }catch{host.textContent='Cycle data unavailable.';}
}

async function marketArt(host,signal){
 try{
  const data=await daily('ACWI');
  if(signal.aborted)return;
  const closes=data.slice(-30);
  if(closes.length<10)throw Error();
  const hi=Math.max(...closes.map(b=>b.high)),lo=Math.min(...closes.map(b=>b.low));
  const y=p=>30+340*(hi-p)/(hi-lo||1);
  const marks=[],line=[];
  for(const [i,bar] of closes.entries()){
   const x=12+22*i,from=y(bar.open),to=y(bar.rawClose);
   const window=data.slice(Math.max(0,data.length-closes.length+i-4),data.length-closes.length+i+1);
   if(window.length===5)line.push(x+','+y(window.reduce((a,b)=>a+b.rawClose,0)/5));
   marks.push(`<g><path d="M${x} ${y(bar.high)} V${y(bar.low)}"/><rect x="${x-6}" y="${Math.min(from,to)}" width="12" height="${Math.max(1,Math.abs(from-to))}" fill="${from<to?'currentColor':'none'}"/></g>`);
  }
  host.innerHTML=`<svg viewBox="0 0 660 410" stroke="currentColor" stroke-width="1.2" aria-hidden="true">${marks.join('')}<polyline fill="none" points="${line.join(' ')}"/></svg>
   <figcaption>ACWI · Global equity ETF · Daily bars and 5-day average · ${esc(closes.at(-1).date)}</figcaption>`;
 }catch{if(!signal.aborted)host.textContent='Global ETF history unavailable.';}
}

export function stories(){
 const flow=document.createElement('div');
 flow.className='stories';
 flow.innerHTML=`<section class="feature library-feature"><div><h2>Research</h2><div class="lh-latest"></div>
 <div class="feature-links">${jump('library','Research Library')}${jump('market/brief','Daily note')}</div></div><div class="mini-galaxy" aria-hidden="true"></div></section>
 <section class="feature"><div><h2>Markets</h2><p>Compare equity markets across the Americas, Europe and Asia.</p>
 <div class="feature-links">${jump('markets','Market prices')}${jump('market/dashboards','Dashboards')}</div></div><figure class="candle-view"></figure></section>
 <section class="feature cycle-feature" data-page-section="Growth and inflation" aria-label="Growth and inflation quadrants"></section>
 <section class="feature world-feature"><div><h2>World markets</h2><div class="feature-links"><button type="button" data-open-globe disabled>Explore globe ${arrow}</button>${jump('market/map','Market map')}</div></div>
 <div class="orb-earth" aria-hidden="true"><canvas></canvas></div></section>
 <section class="feature"><div><h2>Tools</h2><p>Price an option, stress a portfolio or replay a trading session.</p><div class="feature-links">${jump('quant','Tools','Tools')}${jump('market/challenge','Practice','Practice')}</div></div>
 <div class="study-figure" aria-hidden="true"></div></section>`;
 return flow;
}
export function startStories(flow,signal){
 const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting)continue;
   observer.unobserve(target);
   if(target.matches('.mini-galaxy')){galaxy(target,[]);target.querySelector('.disc-controls').remove();}
   if(target.matches('.candle-view'))marketArt(target,signal);
   if(target.matches('.cycle-feature'))quadrants(target);
   if(target.matches('.orb-earth'))mountPlanet(target,{longitude:108,latitude:7,phase:-.45},signal);
   if(target.matches('.study-figure')){
    const path=Array.from({length:32},(_,i)=>`<path d="M10 ${336-i*4} Q250 ${334-i*5} 300 ${258-i*3} T645 ${33+i*6}"/>`).join('');
    target.innerHTML='<svg viewBox="0 0 660 360" fill="none" stroke="currentColor" stroke-width=".75">'+path+'</svg>';
   }
  }
 },{rootMargin:'75% 0px'});
 flow.querySelectorAll('.mini-galaxy,.candle-view,.cycle-feature,.orb-earth,.study-figure').forEach(el=>observer.observe(el));
 signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
}
