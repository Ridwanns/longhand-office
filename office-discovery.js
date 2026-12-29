import {title as deskTitle} from './observation-model.js';
// Public discovery surfaces. No portfolio, account or watchlist data is read here.
import {loadSheetData} from './sheet-host.js';
import {compare,positioning,relatedReports} from './discovery-math.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=x=>x.name.split(' · ')[0];
const num=n=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:2});
const signed=n=>n==null?'—':(n>0?'+':'')+num(n);
const ext=(url,label)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const choices=(values,key,selected)=>values.map(([id,title])=>`<button type="button" data-${key}="${esc(id)}" aria-pressed="${id===selected}">${esc(title)}</button>`).join('');
const ink=['var(--cc-brass)','#51aa99','#c87776','#829adc'];
const hedge='market/positioning',deep='market/compare';
function remember(view){
 window.history.replaceState({...window.history.state,discovery:view},'');
}
function saved(route){
 const state=window.history.state?.discovery;
 return state?.route===route?state:{};
}

const managers=route=>route==='market/managers'||route.startsWith('market/managers/');
export const discoveryTitle=route=>managers(route)?'Hedge Fund Data':route===hedge?'Futures positioning':route===deep?'Deep Analysis':route.startsWith('market/')?deskTitle(route.slice(7))||'':'';
const nav=route=>`<nav class="dx-nav" aria-label="Explore markets">${[['markets','Market desks'],['market/managers','Hedge Fund Data'],[deep,'Deep Analysis'],['library','Research Galaxy']].filter(([id])=>id!==route).map(([id,label])=>`<a href="#${id}">${label}</a>`).join('')}</nav>`;

// The spiral is decorative. Only the focusable points correspond to publications.
// A single cached field, projected into a shallow disk in CSS. Only the
// decorative dust rotates. Report anchors stay still for reading and tapping.
let field;
function galaxyField(){
 if(field)return field;
 const plane=document.createElement('canvas');
 plane.width=plane.height=1500;
 const ctx=plane.getContext('2d');
 if(!ctx)return plane;
 ctx.translate(750,750);
 let seed=41;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const noise=()=>rand()+rand()+rand()-1.5;
 const core=['#ffceef','#f583eb','#ac8bfd','#faf6ff','#f7b2ff'];
 const rim=['#74c3f7','#939bff','#5b85f9','#afdeff','#dbc7ff'];
 function glow(x,y,r,c,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,c);g.addColorStop(1,'transparent');
  ctx.fillStyle=g;ctx.globalAlpha=alpha;
  ctx.fillRect(x-r,y-r,2*r,2*r);
 }
 glow(0,0,625,'#7c52dc',.19);
 for(let i=0;i<37000;i++){
  const f=rand()**.76,r=12+642*f;
  const a=i%3*2*Math.PI/3+Math.log(1+f*6)*2.85+noise()*(i%7===0?2.6:.26);
  const x=Math.cos(a)*r+26*noise(),y=Math.sin(a)*r+26*noise();
  const size=.54+rand()**5*2.92;
  const c=(f+noise()*.21>.52?rim:core)[i%5],fade=1-f**3;
  if(i%37===0)glow(x,y,26+rand()*65,c,.052*fade);
  if(i%263===0)glow(x,y,15,c,.88*fade);
  ctx.fillStyle=c;ctx.globalAlpha=(.24+rand()*.72)*fade;
  ctx.fillRect(x,y,size,size);
 }
 glow(0,0,225,'#d54def',.65);
 glow(0,0,94,'#ffbded',.82);
 glow(0,0,34,'#fff7ff',1);
 field=plane;return field;
}
function stars(sky){
 sky.innerHTML=`<div class="dx-disk" aria-hidden="true"><canvas width="1500" height="1500" class="dx-stars"></canvas></div>
 <svg class="dx-orbits" viewBox="0 0 900 500" fill="none" aria-hidden="true">
 <g stroke="currentColor" transform="rotate(-13 450 250)">${[1,2,3].map((i)=>`<ellipse cx="450" cy="250" rx="${170+i*82}" ry="${61+i*37}" stroke-dasharray="${i===2?'1 6':'none'}" opacity="${i===2?.58:.22}"/>`).join('')}</g>
 <path d="M380 250H520M450 232V268" stroke="currentColor" stroke-width="1" opacity=".67"/>
 <circle cx="450" cy="250" r="4" fill="currentColor"/></svg>`;
 sky.querySelector('canvas').getContext('2d')?.drawImage(galaxyField(),0,0);
}
export function mountGalaxy(){
 const results=document.querySelector('#report-results');
 if(results){
  const total=results.querySelectorAll('.report-list article').length;
  const count=document.querySelector('[data-matched-reports]');
  if(count)count.textContent=total+' '+(total===1?'match':'matches');
 }
 const root=document.querySelector('.publication-atlas');
 if(!root||root.classList.contains('dx'))return;
 const articles=new Map([...document.querySelectorAll('.report-list article')].map(a=>[a.querySelector('h2 a').href,a]));
 const groups=[...root.querySelectorAll(':scope > div')],points=[...root.querySelectorAll('.publication-points a')];
 root.classList.add('dx','dx-galaxy');
 const sky=document.createElement('div');
 sky.className='dx-sky';
 stars(sky);
 root.prepend(sky);
 const preview=document.createElement('div');
 preview.className='dx-preview';
 root.append(preview);
 const output=root.querySelector('output');
 const reportLinks=new Map([...articles].map(([url,article])=>[article.querySelector('h2 a'),points.find(a=>a.href===url)]));
 for(const [link,point] of reportLinks){
  if(!point)continue;
  link.onfocus=link.onpointerenter=()=>select(point);
 }
 preview.append(output);
 const detail=document.createElement('div');
 preview.append(detail);
 // Use generous hit targets and switch to a plain group grid for larger catalogues.
 if(points.length>20||groups.length>4||groups.some(g=>g.querySelectorAll('a').length>8))sky.classList.add('dx-many');
 groups.forEach((group,i)=>{
  sky.append(group);
  group.className='dx-cluster';
  group.style.setProperty('--tone',['#a5cfff','#d4b6ff','#93ecdf','#f5b5df'][i%4]);
  group.dataset.arm=i;
  group.querySelectorAll('a').forEach((a,k)=>{
   const offsets=[0,-11,-6,8,12,2,-7,5];
   a.style.setProperty('--lift',(i%2?-1:1)*offsets[k%8]+'px');
  });
  if(groups.length===1)group.classList.add('dx-solo');
 });
 let current;
 function select(a){
  if(current===a)return;
  current?.closest('.dx-cluster')?.classList.remove('dx-chosen');
  a.closest('.dx-cluster').classList.add('dx-chosen');
  if(current)articles.get(current.href)?.removeAttribute('data-highlight');
  articles.get(a.href)?.setAttribute('data-highlight','');
  current?.removeAttribute('aria-current');
  current=a;a.setAttribute('aria-current','true');
  const article=articles.get(a.href);
  output.textContent=a.title;
  if(!article)return;
  detail.innerHTML=`<small>${[...article.querySelectorAll('.record-meta span')].map(n=>esc(n.textContent)).join('　')}</small><h2>${esc(article.querySelector('h2').textContent.replace(/ ↗$/,''))}</h2>
  <p>${esc(article.querySelector('p').textContent)}</p><div class="dx-row">${ext(a.href,'Open report')}<button type="button">Use in a thesis</button></div>
  <div class="dx-browse"><button type="button" aria-label="Previous report">←</button><span role="status">${points.indexOf(a)+1} of ${points.length}</span><button type="button" aria-label="Next report">→</button></div>`;
  detail.querySelector('button').onclick=()=>article.querySelector('button').click();
  const browse=detail.querySelectorAll('.dx-browse button');
  browse.forEach((button,i)=>{
   button.disabled=points.length<2;
   button.onclick=()=>{
    select(points[(points.indexOf(a)+(i?1:-1)+points.length)%points.length]);
    detail.querySelectorAll('.dx-browse button')[i].focus({preventScroll:true});
   };
  });
  const ticker=article.querySelector('.record-meta span:nth-child(3)')?.textContent;
  if(ticker)loadSheetData(['markets-sheet']).then(([m])=>{
   if(current!==a||!detail.isConnected)return;
   const item=[...m.idx,...m.us].find(x=>x.sym===ticker);
   if(item)detail.querySelector('.dx-row').insertAdjacentHTML('beforeend',connect(item.sym));
  }).catch(()=>{ /* Public reports remain readable offline. */ });
 }
 points.forEach((a,i)=>{
  a.onfocus=()=>select(a);
  a.onpointerenter=e=>{if(e.pointerType==='mouse')select(a)};
  a.onpointerdown=e=>{
   if(e.pointerType==='touch'){select(a);a.dataset.touch='yes'}
   else delete a.dataset.touch;
  };
  a.onclick=e=>{if(a.dataset.touch&&e.detail){e.preventDefault();delete a.dataset.touch}};
  a.onkeydown=e=>{
   if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key))return;
   e.preventDefault();points[(i+(/Right|Down/.test(e.key)?1:-1)+points.length)%points.length].focus();
  };
 });
 select(points[0]);
}

function line(values,w,h,lo=Math.min(...values),hi=Math.max(...values)){
 return values.map((n,i)=>`${i?'L':'M'}${(w*i/(values.length-1)).toFixed(2)} ${(hi===lo?h/2:h*(hi-n)/(hi-lo)).toFixed(2)}`).join('');
}
function spark(values){
 if(!values||values.length<2||!values.every(Number.isFinite))return '';
 return `<svg class="dx-spark" viewBox="-2 -2 124 38" aria-hidden="true"><path d="${line(values,120,34)}" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>`;
}
function chart(host,rows,labels,format=num){
 if(rows.length<2){host.textContent='No comparable observations for this window.';return}
 const values=rows.flatMap(r=>r.slice(1)),lo=Math.min(...values),hi=Math.max(...values);
 host.innerHTML=`<div class="dx-row dx-read" aria-live="polite"></div>
 <div class="dx-plot"><div class="dx-axis"><span>${format(hi)}</span><span>${format(lo)}</span></div>
 <div class="dx-graph"><svg viewBox="0 0 960 240" preserveAspectRatio="none" aria-hidden="true">
 ${[0,60,120,180,240].map(y=>`<path d="M0 ${y}H960" stroke="currentColor" opacity=".14"/>`).join('')}
 ${lo<0&&hi>0?`<path d="M0 ${240*hi/(hi-lo)}H960" stroke="currentColor" stroke-dasharray="4 5"/>`:''}
 ${labels.map((_,i)=>`<path class="dx-trace" vector-effect="non-scaling-stroke" d="${line(rows.map(r=>r[i+1]),960,240,lo,hi)}" stroke="${ink[i]}" stroke-width="2" fill="none" pathLength="1"/>`).join('')}
 <path class="dx-cross" stroke="currentColor" stroke-dasharray="3 4"/></svg>
 <div class="dx-guides" aria-hidden="true">${labels.map((_,j)=>`<i class="dx-ink-${j}"></i>`).join('')}</div></div></div>
 <input type="range" min="0" max="${rows.length-1}" value="${rows.length-1}" aria-label="Inspect observation">
 <div class="dx-row dx-ends"><small>${esc(rows[0][0])}</small><small>${rows.length} observations</small><small>${esc(rows.at(-1)[0])}</small></div>`;
 const range=host.querySelector('input'),read=host.querySelector('.dx-read');
 const guides=host.querySelector('.dx-guides'),picks=host.closest('.dx-card')?.querySelector('.dx-picks');
 if(picks){
  picks.querySelector('small').textContent='Base 100';
  for(const b of picks.querySelectorAll('[data-remove]')){
   const v=document.createElement('b');v.className='dx-value';
   b.lastChild.textContent=labels[+b.dataset.remove];
   b.append(v,document.createTextNode(b.disabled?'':' ×'));
  }
 }
 const valuesAtCursor=picks?.querySelectorAll('.dx-value');
 let inspected=-1;
 function inspect(i){
  if(inspected===i)return;
  inspected=i;
  const [date,...vs]=rows[i];
  range.value=i;
  guides.style.left=(100*i/(rows.length-1))+'%';
  vs.forEach((v,j)=>{
   guides.children[j].style.top=(hi===lo?50:100*(hi-v)/(hi-lo))+'%';
   if(valuesAtCursor)valuesAtCursor[j].textContent=format(v);
  });
  read.innerHTML=`<strong>${esc(date)}</strong>`+(picks?'':labels.map((label,j)=>`<span><i class="dx-ink-${j}"></i>${esc(label)} <b>${format(vs[j])}</b></span>`).join(''));
  range.setAttribute('aria-valuetext',[date,...labels.map((x,j)=>x+' '+format(vs[j]))].join(', '));
  host.querySelector('.dx-cross').setAttribute('d',`M${i*960/(rows.length-1)} 0v240`);
 }
 range.oninput=()=>inspect(+range.value);
 const plot=host.querySelector('.dx-plot svg');
 plot.onpointerleave=()=>{if(!range.matches(':focus'))inspect(rows.length-1)};
 plot.onpointermove=e=>{
  const box=plot.getBoundingClientRect();
  inspect(Math.max(0,Math.min(rows.length-1,Math.round((e.clientX-box.left)/box.width*(rows.length-1)))));
 };
 inspect(rows.length-1);
}
const connect=sym=>`<button type="button" data-connect="${esc(sym)}">Connections <kbd>C</kbd></button>`;
const sources=[
 ['Fund holdings','SEC Form 13F','https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets'],
 ['Insider filings','SEC Form 4','https://www.sec.gov/edgar/search/'],
 ['Satellite observations','NASA FIRMS','https://firms.modaps.eosdis.nasa.gov/'],
 ['Prediction markets','Kalshi','https://kalshi.com/'],
 ['Ship activity','IMF PortWatch','https://portwatch.imf.org/'],
 ['Flight activity','OpenSky Network','https://opensky-network.org/']
];
const articles={'GC=F':'Gold','SI=F':'Silver','CL=F':'Petroleum','NG=F':'Natural_gas','HG=F':'Copper'};
const topicName=k=>({Power:'US electricity demand',Ports:'Indonesia · Port traffic',Air:'Indonesia · Air passengers'}[k]||k.replace('_',' ')+' · Attention');
const units=k=>({Power:'MWh · Lower 48 · Eastern time',Ports:'TEU · Annual container traffic',Air:'Passengers · Annual carrier traffic'}[k]||'Views · English Wikipedia · User traffic');
function exportRows(rows,headers){
 const blob=new Blob([[headers,...rows].map(r=>r.join(',')).join('\r\n')],{type:'text/csv'});
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download='longhand-observations.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
// A searchable contract chooser in the top layer. Keep the chart and masthead in view.
function contractPicker(card,universe,selected,choose){
 const trigger=card.querySelector('.dx-current'),panel=card.querySelector('.dx-chooser');
 const input=panel.querySelector('input'),list=panel.querySelector('.dx-options');
 function filter(){
  const term=input.value.trim().toLowerCase();
  const results=universe.filter(x=>(short(x)+' '+x.sym).toLowerCase().includes(term));
  list.innerHTML=results.map(x=>`<button type="button" data-choice="${esc(x.sym)}" aria-current="${x===selected}">
   <span>${esc(short(x))}</span><small>${esc(x.sym)}</small></button>`).join('')||'<p role="status">No matching contract</p>';
 }
 function position(){
  const r=trigger.getBoundingClientRect(),height=window.visualViewport?.height||innerHeight;
  const top=(document.querySelector('.office-topbar')?.getBoundingClientRect().bottom||0)+10;
  const below=height-r.bottom-18,above=r.top-top-8;
  const down=below>=Math.min(310,above);
  const limit=Math.max(80,Math.min(310,height-top-10,Math.max(128,down?below:above)));
  panel.style.maxHeight=limit+'px';
  Object.assign(panel.style,{left:Math.max(10,Math.min(innerWidth-panel.offsetWidth-10,r.left))+'px',
   top:Math.max(top,Math.min(height-panel.offsetHeight-10,down?r.bottom+6:r.top-panel.offsetHeight-6))+'px'});
 }
 let events;
 panel.onbeforetoggle=e=>{
  const open=e.newState==='open';
  trigger.setAttribute('aria-expanded',String(open));
  events?.abort();
  if(!open)return;
  // Populate synchronously, before the first keystroke. A deferred toggle
  // event can otherwise overwrite the query after Escape and rapid reopening.
  input.value='';filter();
  requestAnimationFrame(()=>{if(panel.matches(':popover-open'))position()});
  events=new AbortController();
  const opts={signal:events.signal,passive:true};
  window.addEventListener('resize',position,opts);
  window.visualViewport?.addEventListener('resize',position,opts);
  window.addEventListener('scroll',()=>{
   if(!panel.matches(':popover-open'))return;
   const box=trigger.getBoundingClientRect();
   // A mobile tap can finish scrolling the trigger into view *after* it opens.
   if(box.bottom<0||box.top>innerHeight)panel.hidePopover();
   else position();
  },opts);
  const watcher=new MutationObserver(()=>{
   if(!trigger.isConnected){events.abort();watcher.disconnect()}
  });
  watcher.observe(document.querySelector('main'),{childList:true,subtree:true});
  events.signal.addEventListener('abort',()=>watcher.disconnect(),{once:true});
 };
 input.oninput=()=>{filter();position()};
 list.onclick=e=>{
  const b=e.target.closest('[data-choice]');
  if(!b)return;
  events?.abort();panel.hidePopover();
  choose(universe.find(x=>x.sym===b.dataset.choice));
 };
 panel.onkeydown=e=>{
  const buttons=[...list.querySelectorAll('button')],index=buttons.indexOf(e.target);
  if(e.key==='Enter'&&e.target===input){e.preventDefault();buttons[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();
   const next=index+(e.key==='ArrowDown'?1:-1);
   (buttons[next]||input).focus();
  }
  if(e.key==='Escape'){e.preventDefault();panel.hidePopover();trigger.focus({preventScroll:true})}
 };
 panel.ontoggle=()=>{if(panel.matches(':popover-open'))position()};
 panel.onfocusout=e=>{if(e.relatedTarget&&!panel.contains(e.relatedTarget)&&e.relatedTarget!==trigger)panel.hidePopover()};
}
function positioningDesk(host,items,cot,context,initial){
 const universe=items.filter(x=>Object.hasOwn(cot.series,x.sym));
 let selected=universe.find(x=>x.sym===initial)||universe[0],span=52,metric='share',sort='share';
 let heat=false;
 const restored=initial?{}:saved(hedge);
 if([26,52,156].includes(restored.span))span=restored.span;
 if(['net','share','oi'].includes(restored.metric))metric=restored.metric;
 selected=universe.find(x=>x.sym===restored.sym)||selected;
 const records=new Map(universe.map(x=>[x.sym,positioning(cot.series[x.sym].rows)]));
 const formats={net:signed,share:n=>signed(n)+'%',oi:num};
 host.innerHTML=`<div class="dx-intro"><div><a href="#market/managers">← Managers · SEC 13F</a><h1>Futures positioning</h1>
 </div>
 </div>
 <div class="dx-tabs dx-row">${choices([['cot','Positioning'],['signals','Public signals'],['sources','Directory']],'section','cot')}</div>
 <div class="dx-section"></div>`;
 const panel=host.querySelector('.dx-section');
 function draw(){
  panel.innerHTML=`<div class="dx-pair"><section class="dx-card dx-ranking">
  <div class="dx-row"><h2>Contracts · ${universe.length}</h2><select aria-label="Rank contracts by">${[['share','Net / OI'],['change','Net change'],['name','Name']].map(([id,label])=>`<option value="${id}" ${sort===id?'selected':''}>${label}</option>`).join('')}</select></div>
  <div class="dx-row">${choices([['trend','Trend'],['heat','Heatmap']],'display',heat?'heat':'trend')}</div>
  <small>${sort==='change'?'Change in contracts':'Net / open interest'} · Latest report</small>
  ${heat?'<small>26 reports · red short, green long</small>':''}
  <div class="dx-list"></div></section><section class="dx-card dx-detail"></section></div>`;
  const select=panel.querySelector('select');
  select.onchange=()=>{sort=select.value;draw();panel.querySelector('select').focus({preventScroll:true})};
  panel.querySelectorAll('[data-display]').forEach(button=>button.onclick=()=>{
   heat=button.dataset.display==='heat';
   draw();
   panel.querySelector('[data-display][aria-pressed=true]').focus({preventScroll:true});
  });
  const last=x=>records.get(x.sym).at(-1);
  const list=panel.querySelector('.dx-list');
  list.innerHTML=universe.slice().sort((a,b)=>sort==='name'?short(a).localeCompare(short(b)):last(b)[sort]-last(a)[sort]).map(x=>{
   const r=last(x),val=sort==='change'?r.change:r.share;
   const values=records.get(x.sym).slice(-26);
   const visual=heat?`<svg viewBox="0 0 130 24" class="dx-spark" aria-hidden="true">${values.map((v,i)=>`<rect x="${i*5}" width="4" height="24" class="${v.share<0?'dx-down':'dx-up'}" fill="currentColor" opacity="${Math.min(1,.12+.88*Math.abs(v.share)/30)}"><title>${v.date} · ${formats.share(v.share)}</title></rect>`).join('')}</svg>`:spark(values.map(r=>r.share));
   return `<button data-contract="${esc(x.sym)}" aria-pressed="${selected===x}"><span>${esc(short(x))}</span>${visual}<b class="${val<0?'dx-down':'dx-up'}">${sort==='change'?signed(val):formats.share(val)}</b></button>`;
  }).join('');
  list.onclick=e=>{
   const b=e.target.closest('[data-contract]');if(!b)return;
   selected=universe.find(x=>x.sym===b.dataset.contract);
   for(const el of list.children)el.setAttribute('aria-pressed',String(el===b));
   detail();
   if(matchMedia('(max-width:960px)').matches){
    const current=panel.querySelector('.dx-current');
    current.focus({preventScroll:true});
    current.scrollIntoView({block:'center'});
   }
  };
  detail();
  const active=list.querySelector('[aria-pressed=true]');
  list.scrollTop=Math.max(0,active.offsetTop-list.clientHeight/3);
 }
 function detail(){
  const card=panel.querySelector('.dx-detail'),sym=selected.sym,info=cot.series[sym];
  remember({route:hedge,sym,span,metric});
  const rows=records.get(sym).slice(-span),r=rows.at(-1);
  const rank=rows.filter(v=>v.share<=r.share).length;
  card.innerHTML=`<div class="dx-row dx-between"><div><small>${r.date}</small><button class="dx-current" value="${esc(sym)}" popovertarget="dx-contracts" aria-haspopup="dialog" aria-expanded="false"><strong>${esc(short(selected))}</strong><span>${esc(sym)}</span><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" stroke="currentColor" stroke-width="1.5" fill="none"/></svg></button><div class="dx-chooser" id="dx-contracts" role="dialog" aria-label="Select a contract" popover><input type="search" autocomplete="off" aria-label="Search contracts" autofocus placeholder="Search contracts"><div class="dx-options"></div></div></div>${connect(sym)}</div>
   <div class="dx-stats">${[['Net contracts',signed(r.net)],['Change',signed(r.change)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
   <div class="dx-row dx-between"><div class="dx-row">${choices([['share','Net / OI'],['net','Net contracts'],['oi','Open interest']],'metric',metric)}</div>
   <div class="dx-row">${choices([[26,'26W'],[52,'52W'],[156,'3Y']],'span',span)}</div></div>
   <div class="dx-chart"></div>
   <details class="dx-method"><summary>Calculation</summary><p>Rank ${rank} of ${rows.length}. Net / OI = (long ${num(r.long)} − short ${num(r.short)}) / ${num(r.oi)} open contracts. Rank compares this share across the selected reports.</p>
   ${ext('https://publicreporting.cftc.gov/d/72hh-3qpy','CFTC '+info.code)}
   <small>${esc(info.name)} · Retrieved ${cot.retrieved.slice(0,10)} · Snapshot</small></details><div class="dx-row"><a data-compare="${esc(sym)}" href="#market/compare">Compare prices →</a><button data-export>Export reports</button></div>`;
  contractPicker(card,universe,selected,x=>{
   selected=x;
   draw();
   panel.querySelector('.dx-current').focus({preventScroll:true});
  });
  chart(card.querySelector('.dx-chart'),rows.map(v=>[v.date,v[metric]]),[{'share':'Net / OI','net':'Net contracts','oi':'Open interest'}[metric]],formats[metric]);
  card.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-export'))return exportRows(info.rows.slice(-span),['date','open_interest','managed_long','managed_short']);
   if(b.dataset.metric)metric=b.dataset.metric;
   else if(b.dataset.span)span=+b.dataset.span;
   else return;
   detail();card.querySelector(b.dataset.metric?'[data-metric][aria-pressed=true]':'[data-span][aria-pressed=true]').focus({preventScroll:true});
  };
 }
 function signals(key){
  const {url,rows}=context[key],annual=['Ports','Air'].includes(key);
  panel.innerHTML=`<div class="dx-pair"><div class="dx-card dx-ranking"><h2>Public series</h2><div class="dx-list">${Object.entries(context).map(([k,item])=>`<button data-series="${k}" aria-pressed="${key===k}"><span>${topicName(k)}<small>${item.rows.at(-1)[0]}</small></span>${spark(item.rows.map(r=>r[1]))}<b>${num(item.rows.at(-1)[1])}</b></button>`).join('')}</div></div>
  <section class="dx-card"><small>${annual?'World Bank · WDI':key==='Power'?'US EIA':'Wikimedia'} · ${rows.at(-1)[0]}</small><h2>${topicName(key)}</h2>
  <p>${units(key)}</p><div class="dx-chart"></div><p>${annual?'Annual national statistics. No individual vessels or aircraft are tracked.':key==='Power'?'Reported daily grid demand. Recent readings may be revised.':'Article readership measures attention. It does not indicate trading direction.'}</p>
  <div class="dx-row">${ext(url,'Source')}<button data-export>Export observations</button></div></section></div>`;
  chart(panel.querySelector('.dx-chart'),rows,['Value']);
  panel.querySelector('[data-export]').onclick=()=>exportRows(rows,['period','value']);
  panel.querySelectorAll('[data-series]').forEach(b=>b.onclick=()=>{signals(b.dataset.series);
   panel.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   if(matchMedia('(max-width:960px)').matches)panel.querySelector('.dx-chart').scrollIntoView({block:'center'})});
 }
 function show(key){
  host.querySelectorAll('[data-section]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===key)));
  if(key==='cot')draw();
  if(key==='signals')signals(Object.hasOwn(context,initial)?initial:'Power');
  if(key==='sources')panel.innerHTML=`<h2>External sources</h2><p>Check coverage and access terms at each provider. These feeds are external to Longhand.</p><div class="dx-cards">${sources.map(([label,name,url])=>`<div class="dx-card"><small>${label}</small>${ext(url,name)}</div>`).join('')}</div>`;
 }
 host.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>show(b.dataset.section));
 show(context[initial]?'signals':'cot');
}

const categories={commodities:'Commodities',us:'US equities & ETFs',idx:'Indonesia',bonds:'Bond ETFs'};
function compareDesk(host,items,initial,signal,peer){
 let active=items.find(x=>x.sym===initial)||items[0];
 let selected=[active,...items.filter(x=>['GC=F','SI=F','CL=F'].includes(x.sym)&&x!==active)].slice(0,3);
 if(active.groupId!=='commodities')selected=[active,...items.filter(x=>x.groupId===active.groupId&&x!==active).slice(0,2)];
 const other=items.find(x=>x.sym===peer);
 if(other&&other!==active)selected=[active,other];
 let months=3,mode='Indexed',request=0;
 const restored=initial?{}:saved(deep);
 const previous=Array.isArray(restored.files)?items.filter(x=>restored.files.includes(x.file)).sort((a,b)=>restored.files.indexOf(a.file)-restored.files.indexOf(b.file)):[];
 if(previous.length&&previous.length<=4){selected=previous;active=selected[0]}
 if([1,3,12,24].includes(restored.months))months=restored.months;
 if(restored.mode==='Ranked')mode='Ranked';
 const cache=new Map();
 host.innerHTML=`<div class="dx-intro"><div><h1>Deep Analysis</h1>
 <div class="dx-leader" aria-live="polite"></div></div></div>
 <div class="dx-pair"><div class="dx-card dx-ranking"><h2>Instruments</h2>
 <select aria-label="Asset universe">${Object.entries(categories).map(([id,label])=>`<option value="${id}" ${active.groupId===id?'selected':''}>${label}</option>`).join('')}</select>
 <input type="search" placeholder="Search name or symbol" aria-label="Filter instruments"><div class="dx-list"></div></div>
 <section class="dx-card"><div class="dx-row dx-between"><div class="dx-row">${choices(['Indexed','Ranked'].map(x=>[x,x]),'mode',mode)}</div>
 <div class="dx-row">${choices([[1,'1M'],[3,'3M'],[12,'1Y'],[24,'2Y']],'months',months)}</div></div>
 <div class="dx-row dx-picks"></div><button type="button" class="dx-edit">Edit instruments ↓</button><div class="dx-comparison" role="status"></div>
 <details class="dx-method"><summary>Calculation</summary><p>Up to four instruments on shared closing dates. Each series starts at 100 in local currency. Yahoo Finance · Office snapshot. Stocks use adjusted closes. Futures series can include roll effects. Currency moves between markets are excluded.</p></details>
 <div class="dx-actions dx-row"></div></section></div>`;
 const list=host.querySelector('.dx-list'),search=host.querySelector('input'),group=host.querySelector('select');
 const picks=host.querySelector('.dx-picks'),out=host.querySelector('.dx-comparison'),actions=host.querySelector('.dx-actions');
 function mark(){
  for(const b of list.children){
   const on=selected.some(x=>x.file===b.dataset.item);
   b.setAttribute('aria-pressed',String(on));
   b.disabled=(!on&&selected.length===4)||(on&&selected.length===1);
  }
 }
 function filter(){
  const matches=items.filter(x=>x.groupId===group.value&&(x.name+' '+x.sym).toLowerCase().includes(search.value.trim().toLowerCase()));
  list.innerHTML=matches.map(x=>`<button data-item="${esc(x.file)}"><span>${esc(short(x))}<small>${esc(x.sym)}</small></span>${spark(x.spark)}<b>${num(x.last)}</b></button>`).join('')||'No instruments found.';
  mark();
 }
 function toggle(x){
  if(selected.includes(x)){
   if(selected.length===1)return;
   selected=selected.filter(s=>s!==x);
  }else if(selected.length<4)selected.push(x);
  mark();render();
 }
 host.querySelector('.dx-edit').onclick=()=>{
  search.focus({preventScroll:true});
  group.scrollIntoView({block:'center'});
 };
 const back=document.createElement('button');
 back.className='dx-edit';back.textContent='View comparison ↑';
 back.onclick=()=>{out.tabIndex=-1;out.focus({preventScroll:true});out.scrollIntoView({block:'center'})};
 list.after(back);
 group.onchange=filter;search.oninput=filter;
 list.onclick=e=>{const b=e.target.closest('button');if(b)toggle(items.find(x=>x.file===b.dataset.item))};
 picks.onclick=e=>{const b=e.target.closest('button');if(b)toggle(selected[+b.dataset.remove])};
 host.querySelectorAll('[data-mode],[data-months]').forEach(b=>b.onclick=()=>{
  const key=b.dataset.mode?'mode':'months';
  if(key==='months')months=+b.dataset.months;else mode=b.dataset.mode;
  host.querySelectorAll('[data-'+key+']').forEach(el=>el.setAttribute('aria-pressed',String(b===el)));
  render();
 });
 async function history(x){
  if(cache.has(x.file))return cache.get(x.file);
  if(!/^mk\/[\w.-]+\.json$/.test(x.file))throw Error();
  const res=await fetch(new URL('./sheet-data/'+x.file,import.meta.url),{credentials:'omit',signal});
  if(!res.ok)throw Error();
  const {d}=await res.json();
  if(!d?.length)throw Error();
  cache.set(x.file,d);return d;
 }
 async function render(){
  const id=++request;
  remember({route:deep,files:selected.map(x=>x.file),mode,months});
  picks.innerHTML=`<small>${selected.length} / 4</small>`+selected.map((x,i)=>`<button data-remove="${i}" aria-label="Remove ${esc(x.sym)}" ${selected.length===1?'disabled':''}><i class="dx-ink-${i}"></i>${esc(x.sym)} ×</button>`).join('');
  actions.innerHTML='<span>Connections</span>'+selected.map(x=>`<button data-connect="${esc(x.sym)}" aria-label="Connections for ${esc(x.sym)}">${esc(x.sym)} ↗</button>`).join('');
  const leader=host.querySelector('.dx-leader');
  leader.replaceChildren();
  out.textContent='Aligning closes…';
  try{
   const series=await Promise.all(selected.map(history));
   if(signal.aborted||id!==request)return;
   const rows=compare(series,months),labels=selected.map(x=>x.sym);
   if(!rows.length){out.textContent='No shared date range. Remove an instrument or extend the window.';return}
   const last=rows.at(-1);
   const winner=selected.reduce((best,_,j)=>last[j+1]>last[best+1]?j:best,0);
   const delta=last[winner+1]-100;
   leader.innerHTML=`<span>${selected.length>1?'Leading return':'Return'}</span><b>${esc(short(selected[winner]))}</b><strong class="${delta>=0?'dx-up':'dx-down'}">${signed(delta)}%</strong>`;
   if(mode==='Indexed')chart(out,rows,labels);
   else{
    const order=labels.map((label,i)=>[label,last[i+1]-100,i]).sort((a,b)=>b[1]-a[1]);
    const max=Math.max(...order.map(r=>Math.abs(r[1])),.001);
    out.innerHTML=`<h2>Price return</h2><small>${rows[0][0]} — ${last[0]}</small>`+order.map(([label,n,i])=>`<div class="dx-rank"><b>${esc(label)}</b><svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M100 0v12" stroke="currentColor"/><path d="M100 6h${n*100/max}" stroke="${ink[i]}" stroke-width="8"/></svg>${signed(n)}%</div>`).join('');
   }
   const button=document.createElement('button');button.textContent='Export indexed values';
   button.onclick=()=>exportRows(rows,['date',...labels.map(s=>s.replace(/[^a-zA-Z0-9_.]/g,'_'))]);
   actions.append(button);
  }catch{if(id===request&&!signal.aborted)out.textContent='Price history unavailable. Choose a different instrument or retry.'}
 }
 filter();render();
}
let pending,controller;
async function datasets(){
 const [[markets],{default:cot},{default:signals},{default:transport}]=await Promise.all([
  loadSheetData(['markets-sheet']),import('./office-positioning.js'),import('./office-signals.js'),import('./office-transport.js')
 ]);
 const items=Object.keys(categories).flatMap(groupId=>markets[groupId].map(x=>({...x,groupId})));
 return {items,cot,context:{...signals.series,...transport.series}};
}
function connections(main,origin,sym,data,reports,url){
 const {items,cot,context}=data;
 const x=items.find(v=>v.sym===sym);if(!x)return;
 const panel=document.createElement('dialog');
 panel.className='dx dx-drawer';
 panel.setAttribute('aria-label','Connections for '+x.name);
 const found=relatedReports(reports,sym,x.name);
 const series=cot.series[sym],article=articles[sym];
 panel.innerHTML=`<div class="dx-row dx-between"><small>Longhand / Connections</small><button aria-label="Close connections" autofocus>Close ×</button></div>
 <h2>${esc(short(x))}</h2><small>${esc(sym)} · ${esc(x.unit)} · ${esc(x.date)}</small>
 <div class="dx-quote"><b>${num(x.last)}</b>${spark(x.spark)}</div>
 <div class="dx-tabs dx-row">${choices([['data','Data'],['markets','Markets'],...(x.groupId==='us'?[['owners','13F owners']]:[]),['research','Research · '+found.length]],'tab','data')}</div>
 <div class="dx-content"></div>`;
 main.append(panel);
 panel.querySelector('button').onclick=()=>panel.close();
 panel.onclose=()=>{panel.remove();if(origin.isConnected)origin.focus({preventScroll:true})};
 panel.onclick=e=>{if(e.target===panel&&e.clientX<panel.getBoundingClientRect().left)panel.close()};
 function tab(key){
  panel.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===key)));
  const body=panel.querySelector('.dx-content');
  if(key==='owners'){
   body.innerHTML='<p>Loading 13F filings…</p>';
   import('./office-managers.js').then(({ownersFor})=>{
    if(!body.isConnected||panel.querySelector('[data-tab=owners]')?.getAttribute('aria-pressed')!=='true')return;
    const owners=ownersFor(sym);
    body.innerHTML='<p>Q3 2026 · Share weight within each reporting manager</p>'+(owners||'<p>No verified ticker match in this sample.</p>')+'<a href="#market/managers">Explore all managers →</a>';
   }).catch(()=>{if(panel.querySelector('[data-tab=owners]')?.getAttribute('aria-pressed')==='true')body.textContent='13F snapshot unavailable.'});
  }else if(key==='research'){
   body.innerHTML=`<p>Catalogue matches by name or ticker.</p>`+found.map(r=>`<div class="dx-card"><small>${esc(r.category)} · ${esc(r.date)}</small>${ext(url(r),r.title)}</div>`).join('')+(!found.length?'<p>No matching published reports.</p>':'')+'<a href="#library">Browse Research Galaxy →</a>';
  }else if(key==='markets'){
   body.innerHTML=`<p>Other instruments in ${categories[x.groupId]}. Sorted by one-month price return.</p>`+
    items.filter(v=>v!==x&&v.groupId===x.groupId&&Number.isFinite(v.m1)).sort((a,b)=>b.m1-a.m1).slice(0,6).map(v=>`<a class="dx-related" href="#market/compare" data-compare="${esc(sym)}" data-peer="${esc(v.sym)}"><span>${esc(short(v))}</span><b>${signed(v.m1)}% ↗</b></a>`).join('');
  }else{
   const r=series&&positioning(series.rows).at(-1);
   body.innerHTML=`<div class="dx-card"><small>Price snapshot · 1 month</small><h3>${signed(x.m1)}%</h3><a href="#market/compare" data-compare="${esc(sym)}">Deep Analysis →</a></div>`+
    (r?`<div class="dx-card"><small>CFTC · ${r.date}</small><h3>${signed(r.share)}% net / OI</h3><a href="#market/positioning" data-position="${esc(sym)}">View managed money →</a></div>`:'<p>No matched CFTC futures series.</p>')+
    (article?`<div class="dx-card"><small>Wikipedia · ${context[article].rows.at(-1)[0]}</small><h3>${num(context[article].rows.at(-1)[1])} views</h3><a href="#market/positioning" data-position="${article}">Explore attention →</a></div>`:'');
  }
 }
 panel.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
 tab('data');panel.showModal();
}

export function mountDiscovery(main,route,reports,url){
 controller?.abort();
 controller=new AbortController();
 const {signal}=controller;
 if(route==='library'){
  const results=main.querySelector('#report-results');
  results.after(main.querySelector('.wb-evidence'));
  const toolbar=main.querySelector('.library-toolbar');
  const title=main.querySelector('.page-heading');
  title.querySelector('h1').textContent='Research Library';
  const views=document.createElement('div');
  views.className='dx-views';
  views.setAttribute('role','group');
  views.setAttribute('aria-label','Research view');
  views.innerHTML='<button type="button" data-library-view="galaxy" aria-pressed="true">Galaxy</button><button type="button" data-library-view="list" aria-pressed="false">List</button><span role="status" data-matched-reports></span>';
  results.dataset.layout='galaxy';
  views.onclick=e=>{
   const view=e.target.dataset.libraryView;
   if(!view)return;
   results.dataset.layout=view;
   for(const button of views.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===e.target));
  };
  title.append(views);
  title.append(toolbar);
  const topics=main.querySelector('.wb-topics');
  topics.after(main.querySelector('.dx-library-info'));
  main.querySelector('.dx-library-info').insertAdjacentHTML('afterend',nav(route));
  mountGalaxy();
 }
 const host=main.querySelector('#dx-host');
 if(!host&&route!=='markets'&&route!=='library')return;
 if(route==='markets'){
  main.querySelector('#mtabs').insertAdjacentHTML('beforebegin',nav(route));
  const root=main.querySelector('.lh-sheet-body');
  const preview=()=>{
   const deepHead=root.querySelector('#deep .deep-head');
   if(!deepHead)return;
   deepHead.insertAdjacentHTML('beforeend','<div class="dx dx-row"><a href="#market/compare">Compare prices →</a><a href="#market/managers">Hedge Fund Data →</a></div>');
   for(const tile of root.querySelectorAll('#deep button[data-view]')){
    const series=window.MARKETS[tile.dataset.view];
    if(!Array.isArray(series))continue;
    const x=series.filter(x=>Number.isFinite(x.m1)&&spark(x.spark)).sort((a,b)=>b.m1-a.m1)[0];
    if(!x)continue;
    tile.querySelector('.tl').insertAdjacentHTML('beforeend',`<span class="dx-sample">${spark(x.spark)}${esc(x.sym)} · ${signed(x.m1)}% 1M · ${esc(x.date)}</span>`);
   }
   observer.disconnect();
  };
  const observer=new MutationObserver(preview);
  observer.observe(root,{childList:true});
  signal.addEventListener('abort',()=>observer.disconnect());
  preview();
 }
 const open=async origin=>{
  if(!origin||main.querySelector('.dx-drawer'))return;
  try{
   const data=await datasets();
   if(!signal.aborted&&origin.isConnected&&!main.querySelector('.dx-drawer'))connections(main,origin,origin.dataset.connect,data,reports,url);
  }catch(error){if(origin.isConnected)origin.textContent='Unavailable · Retry connections'}
 };
 main.addEventListener('click',e=>{
  const b=e.target.closest('[data-connect]');if(b){open(b);return}
  const a=e.target.closest('a[href^="#"]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  a.closest('dialog.dx-drawer')?.close();
  if(!a.dataset.compare&&!a.dataset.position)return;
  pending={target:a.hash.slice(1),symbol:a.dataset.compare||a.dataset.position,peer:a.dataset.peer};
  if(pending.target===route){e.preventDefault();load();}
 },{signal});
 document.addEventListener('keydown',e=>{
  if(e.key?.toLowerCase()!=='c'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.defaultPrevented||
   e.target.closest('input,select,textarea,[contenteditable]')||document.querySelector('dialog[open]'))return;
  const button=[...main.querySelectorAll('[data-connect]')].find(b=>b.getClientRects().length);
  if(button){e.preventDefault();open(button)}
 },{signal});
 async function load(){
  const {symbol,peer}=pending?.target===route?pending:{};
  pending=null;
  host.innerHTML=nav(route)+'<div class="dx-body"><p role="status">Reading published observations…</p></div>';
  const body=host.querySelector('.dx-body');
  try{
   if(deskTitle(route.slice(7))){
    host.classList.remove('dx');host.querySelector('.dx-nav')?.remove();
    const {mountObservations}=await import('./office-observations.js');
    if(!signal.aborted&&body.isConnected)await mountObservations(body,route.slice(7),signal);
    return;
   }
   if(managers(route)){
    host.classList.remove('dx');
    host.querySelector('.dx-nav')?.remove();
    const {mountManagers}=await import('./office-managers.js');
    if(!signal.aborted&&body.isConnected)mountManagers(body,route,signal);
    return;
   }
   const {items,cot,context}=await datasets();
   if(signal.aborted||!body.isConnected)return;
   body.classList.add(route===hedge?'dx-futures':'dx-deep');
   if(route===hedge)positioningDesk(body,items,cot,context,symbol);
   else compareDesk(body,items,symbol,signal,peer);
   import('./office-orbit.js').then(({mountOrbit})=>mountOrbit(body.querySelector('.dx-intro'),signal)).catch(()=>{});
  }catch(error){
   body.innerHTML='<p role="alert">Published data unavailable.</p><button type="button">Retry</button>';
   body.querySelector('button').onclick=load;
  }
 }
 if(host)load();
}
