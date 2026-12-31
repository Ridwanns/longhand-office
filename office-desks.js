import {liveStrip,instrument} from './office-live.js';
import {trace,setReading} from './office-trace.js';
import {daily as fundHistory} from './global-markets.js';
import {esc,utc,num,spark,diff,stat,tone,ext,compact} from './observation-model.js';
import {monthlyGrid,calendarRows,dayKey,dayDistance,fxRank,equityRank,meetings,fomcSource,blsSource} from './desk-math.js';
import {mountPlanet} from './office-planet.js';
import {ATLAS_LABELS} from './macro-atlas-labels.js';
import {CONTEXT_COUNTRIES} from './macro-context-contract.js';
import {MAP_COUNTRIES} from './macro-map-data.js';
import {openPanel} from './office-portal.js';

const read=async(name,signal)=>{
 const res=await fetch(new URL('data/'+name+'.json',import.meta.url),{signal,cache:'no-cache'});
 if(!res.ok)throw Error('Missing '+name);
 return res.json();
};
export const rooms=['dashboards','fed','calendar','chart','map','lab','challenge'];
const quoteSource=ext('https://finance.yahoo.com/','Yahoo Finance');
const fred=ext('https://fred.stlouisfed.org/','FRED');
const ecb=ext('https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html','ECB');
export const attribution={
 dashboards:quoteSource+' · '+fred+' · '+ecb+' · Treasury and CoinGecko. Each panel uses its own observation date and range.',
 calendar:ext(blsSource,'Bureau of Labor Statistics')+' · '+ext(fomcSource,'Federal Reserve')+' · Dates are US calendar days, subject to change. FOMC entries mark the last scheduled day. BLS coverage ends with the published calendar.',
 chart:ecb+' · Changes refer to the quote currency per unit of the base. Positive numbers mean one unit of the base buys more of the quote currency.',
 fed:fred+' · '+ext('https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics','US Treasury')+' · '+ext(fomcSource,'Federal Reserve')+' · Effective federal funds rate and Treasury yields are separate series.',
 map:quoteSource+' · '+ext('https://data.bis.org/topics/CBPOL','BIS')+' · '+ext('https://www.naturalearthdata.com/','Natural Earth')+' · Markers represent economies, not exchange addresses. Index levels use their local units and observation dates.',
 lab:'Educational calculations. Assumptions are editable examples. Values exclude taxes, fees, slippage and currency conversion.',
 challenge:fred+' · S&P 500 closes, effective Fed funds rate, unemployment and USREC recession months. Historical samples include revisions. Large rate moves are not a record of policy votes. Recession months are oversampled. Flat closes are excluded from the score.'
};
export async function roomData(key,signal,get){
 const load=k=>get(k,signal);
 if(key==='calendar'){
  const {calendar}=await read('macro-context',signal);
  return {at:calendar.retrievedAt,rows:calendarRows(calendar.events),last:calendar.events.at(-1)?.date};
 }
 if(key==='chart')return load('currencies');
 if(key==='map'){
  const [indexes,policy]=await Promise.all([read('world-indices',signal),load('banks')]);
  return {rows:indexes,policy:policy.rows,at:policy.at};
 }
 if(key==='lab')return {rows:[],at:null};
 if(key==='challenge')return load('cycle');
 const [overview,series]=await Promise.all([read('overview',signal),load('cycle')]);
 if(key==='fed')return {overview,rows:series.rows,at:overview.assembledAt};
 const [fx,crypto,world]=await Promise.all([load('currencies'),load('crypto'),fundHistory('ACWI')]);
 return {rows:series.rows,overview,fx,crypto,world,at:overview.assembledAt};
}
const dateLabel=day=>new Date(day).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const action=(id,text)=>'<a href="#market/'+id+'">'+text+'</a>';
const options=values=>values.map(v=>'<option>'+esc(v)+'</option>').join('');
const todayUS=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const deltaLabel=days=>days===0?'Today':days===1?'Tomorrow':days>0?days+' days away':-days+' days ago';
const equityLine=row=>(row?.history||[]).filter(h=>Number.isFinite(h.close)).slice(-85).map(h=>[h.date,h.close]);
const seriesOf=(rows,key)=>rows.find(m=>m.id===key).series;
const last=a=>a.at(-1);
const small=(title,value)=>'<span>'+esc(title)+'</span><b>'+value+'</b>';
const picker=(key,label,value)=>'<button data-'+key+'="'+esc(value)+'">'+esc(label)+'</button>';

function boardData({overview,rows,fx,crypto,world}){
 const row=id=>seriesOf(rows,id),assets=overview.markets.map(x=>x.quote);
 const price=(q,label,group,path)=>({label,group,path,stamp:q?.marketDate||'Unavailable',value:num(q?.price,2),move:diff(q?.change?.percent),points:equityLine(q)});
 const metric=(id,label,group,path,unit='%')=>{
  const s=row(id),[stamp,v]=last(s);
  return {label,group,path,stamp,value:num(v,2)+unit,move:diff((v-s.at(-2)[1])*(unit?100:1),unit?' bp':''),unit,points:s.slice(-85)};
 };
 const usd=fx.rows.filter(([,r])=>r.USD&&r.JPY).map(([d,r])=>[d,r.JPY/r.USD]);
 const coin=crypto.rows.find(r=>r.sym==='BTC')||crypto.rows[0];
 const yc=overview.yieldCurve;
 return [
  {live:instrument('us','ACWI'),label:'Global equities · ACWI',group:'Equities',path:'markets',stamp:world.at(-1)?.date||'Unavailable',value:world.length?'$'+num(world.at(-1).rawClose,2):'—',move:world.length?diff(100*(world.at(-1).rawClose/world.at(-2).rawClose-1)):'—',prefix:'$',points:world.slice(-85).map(r=>[r.date,r.rawClose])},
  metric('BAA10Y','Baa credit spread','Rates','market/cycle'),
  {...price(assets[1],'S&P 500','Equities','markets'),live:instrument('index','^GSPC',{exchange:'SNP',currency:'USD'})},
  metric('ICSA','Initial claims','Macro','market/cycle',''),
  {label:'Treasury curve',group:'Rates',path:'market/fed',stamp:yc.date,value:num(yc.points.find(x=>x.years===10)?.value,2)+'%',move:'10Y',unit:'%',years:yc.points.map(x=>x.years),points:yc.points.map(x=>[x.years+'Y',x.value])},
  {live:instrument('fx','USD','JPY'),label:'USD / JPY',group:'FX & crypto',path:'market/currencies',stamp:last(usd)[0],value:num(last(usd)[1],2),move:diff(100*(last(usd)[1]/usd.at(-2)[1]-1)),points:usd},
  metric('UNRATE','US unemployment','Macro','market/cycle'),
  {...price(assets[3],'Gold futures','Commodities','market/commodities'),live:instrument('future','GC=F',{exchange:'CMX',currency:'USD'})},
  {live:instrument('crypto',coin.sym),label:coin.name,group:'FX & crypto',path:'market/crypto',stamp:dayKey(coin.t),value:'$'+num(coin.price,2),move:diff(coin.change),prefix:'$',points:coin.series.map((v,i)=>['Sample '+(i+1),v])}
 ];
}
const boardValue=(item,v)=>(item.prefix||'')+num(v,2)+(item.unit||'');
function boardCharts(region,cards){
 const plots=[];
 for(const link of region.querySelectorAll('[data-board]')){
  const item=cards[+link.dataset.board],host=link.querySelector('.office-trace');
  const price=link.querySelector('strong'),time=link.querySelector('time'),move=price.querySelector('small');
  link.dataset.change=price.querySelector('.pos,.neg')?.className||'';
  const format=v=>boardValue(item,v);
  plots[+link.dataset.board]=trace(host,item.points,{name:item.label,format,link,stamps:item.years,initial:item.years?.indexOf(10),axis:!link.classList.contains('board-item'),
   read:point=>{
    setReading(price.firstElementChild,point?.text??item.value);
    move.hidden=!!point;
    setReading(time,point?.date??item.stamp);
   }
  });
  if(item.years){
   const axis=host.querySelector('.trace-dates');
   if(!axis)continue;
   axis.replaceChildren(...item.points.map(([label],i)=>{
    const el=document.createElement('span');el.textContent=label;
    el.style.left=(1.875+96.25*(item.years[i]-item.years[0])/(last(item.years)-item.years[0]))+'%';
    return el;
   }));
   axis.classList.add('tenors');
  }
 }
 return plots;
}

// Reserve the plot itself for observation scrubbing. Only a deliberate
// horizontal drag on the card changes instruments. Taps still open the source.
function boardSwipe(wall,back,forward){
 let drag=null;
 wall.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||back.disabled||!e.target.closest('[data-side=current]')||e.target.closest('.office-trace'))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
 };
 wall.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moving){
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
   if(Math.abs(dy)>Math.abs(dx)){drag=null;return}
   drag.moving=true;
   wall.setPointerCapture(e.pointerId);
   wall.classList.add('dragging');
  }
  wall.style.translate=Math.tanh(dx/180)*116+'px';
 };
 const finish=e=>{
  if(drag?.id!==e.pointerId)return;
  const {moving,x}=drag;
  drag=null;
  wall.classList.remove('dragging');
  wall.style.removeProperty('translate');
  if(!moving||e.type!=='pointerup'||Math.abs(e.clientX-x)<42)return;
  (e.clientX<x?forward:back).click();
 };
 wall.onpointerup=wall.onpointercancel=finish;
 // Touch starts with implicit capture on the child under the finger.
 // Its loss bubbles here when the wall takes over the gesture.
 wall.onlostpointercapture=e=>{if(e.target===wall)finish(e)};
}

function boardNavigator(stage,cards,plots,select){
 const rail=document.createElement('div'),readings=document.createElement('div');
 rail.className='board-rail';readings.className='board-readings';
 rail.setAttribute('role','group');rail.setAttribute('aria-label','Choose a dashboard');
 readings.setAttribute('role','group');readings.setAttribute('aria-label','Inspect chart observations');
 const labels=['ACWI','Baa spread','S&P 500','Claims','Treasury','USD / JPY','Jobless rate','Gold',cards[8].label];
 const picks=cards.map((item,i)=>{
  const button=document.createElement('button');
  button.type='button';button.dataset.chartPick=i;button.setAttribute('aria-label',item.label);
  const path=plots[i]?.line;
  if(path)button.innerHTML='<svg viewBox="0 0 320 88" preserveAspectRatio="none" aria-hidden="true"><path d="'+path+'" fill="none" stroke="currentColor" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  button.append(labels[i]);
  button.onclick=()=>select(i);
  rail.append(button);
  return button;
 });
 stage.append(readings,rail);
 const keys=['Low','Latest','High'];
 const buttons=keys.map(label=>{
  const button=document.createElement('button');
  button.type='button';button.dataset.reading=label;
  button.innerHTML='<span></span><b></b>';
  readings.append(button);
  return button;
 });
 let previous;
 return (active,visible)=>{
  if(previous!==undefined)plots[previous]?.reset();
  previous=active;
  rail.hidden=active===undefined||visible.length<2;
  readings.hidden=!plots[active];
  if(active===undefined)return;
  picks.forEach((button,i)=>{
   button.hidden=!visible.includes(i);
   button.setAttribute('aria-pressed',String(i===active));
  });
  const item=cards[active],plot=plots[active];
  if(plot){
   const values=item.points.map(pair=>pair[1]);
   const indices=[values.indexOf(Math.min(...values)),item.years?.indexOf(10)??values.length-1,values.indexOf(Math.max(...values))];
   buttons.forEach((button,i)=>{
    const index=indices[i],point=item.points[index];
    button.hidden=!point;
    if(!point)return;
    const label=i===1&&item.years?point[0]:keys[i];
    setReading(button.firstChild,label);
    setReading(button.lastChild,boardValue(item,point[1]));
    button.title=point[0];
    button.setAttribute('aria-pressed',String(i===1));
    button.onclick=()=>{
     if(i===1)plot.reset();else plot.pin(index);
     buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    };
   });
  }
  if(!rail.hidden){
   const button=picks[active];
   const left=button.offsetLeft-(rail.clientWidth-button.offsetWidth)/2;
   rail.scrollLeft=left;
  }
 };
}
function dashboards(root,data,api){
 const cards=boardData(data);
 const card=(item,index,wall)=>`<a href="#${item.path}" data-board="${index}" class="${wall?'board-preview':'board-item'}"><span>${esc(item.label)}</span>
 <strong><span>${esc(item.value)}</span><small>${item.move}</small></strong><span class="office-trace"></span><time>${item.stamp}</time></a>`;
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><button type="button" data-focus-board aria-pressed="false">Focus</button><button type="button" data-boards aria-pressed="true">Show list</button><small>9 dashboards</small></div>
 <div class="gallery-stage"><div class="board-wall">${cards.map((m,i)=>card(m,i,true)).join('')}</div></div><div class="board-grid"></div>`;
 const wall=root.querySelector('.board-wall'),stage=wall.parentNode;
 const feed=document.createElement('div');
 feed.className='board-feed';
 stage.after(feed);
 const realtime=liveStrip(feed,api.signal);
 const plots=boardCharts(wall,cards);
 const toggle=root.querySelector('[data-boards]'),table=root.querySelector('.board-grid');
 const focus=root.querySelector('[data-focus-board]');
 const navigation=document.createElement('div');
 navigation.className='board-controls';navigation.hidden=true;
 navigation.innerHTML='<button type="button" aria-label="Previous dashboard">Previous</button><output></output><button type="button" aria-label="Next dashboard">Next</button>';
 stage.prepend(navigation);
 const [back,forward]=navigation.querySelectorAll('button');
 let active=0;
 const sync=boardNavigator(stage,cards,plots,i=>{active=i;renderFocus()});
 boardSwipe(wall,back,forward);
 function renderFocus(){
  const focused=focus.getAttribute('aria-pressed')==='true';
  navigation.hidden=!focused;
  focus.textContent=focused?'All charts':'Focus';
  stage.classList.toggle('board-focus',focused);
  const visible=[...wall.querySelectorAll('a:not([hidden])')];
  const count=visible.length;
  wall.dataset.count=String(count);
  if(!visible.some(b=>+b.dataset.board===active))active=+visible[0].dataset.board;
  realtime(focused?cards[active].live:null);
  const index=visible.findIndex(b=>+b.dataset.board===active);
  back.disabled=forward.disabled=count===1;
  navigation.querySelector('output').textContent=(index+1)+' / '+count+'   ·   '+cards[active].label;
  for(const a of wall.children){
   const i=visible.indexOf(a);
   let side='';
   if(focused&&i>=0){
    if(index===i)side='current';
    else if(i===(index+1)%count)side='next';
    else if(i===(index+count-1)%count)side='previous';
    else side='off';
   }
   a.dataset.side=side;
   a.inert=focused&&i!==index;
  }
  const step=n=>{active=+visible[(index+n+count)%count].dataset.board;renderFocus()};
  back.onclick=()=>step(-1);forward.onclick=()=>step(1);
  sync(focused?active:undefined,visible.map(a=>+a.dataset.board));
 }
 const setFocus=on=>{
  focus.setAttribute('aria-pressed',String(on));
  if(on&&stage.hidden)toggle.click();
  renderFocus();
 };
 focus.onclick=()=>setFocus(focus.getAttribute('aria-pressed')!=='true');
 wall.onfocusin=e=>{const tile=e.target.closest('a');if(tile)active=+tile.dataset.board};
 root.addEventListener('keydown',e=>{
  if(navigation.hidden)return;
  if(e.key==='Escape'){setFocus(false);focus.focus({preventScroll:true})}
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.target.closest('.board-controls,.board-rail,.board-readings')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();
   if(e.key==='ArrowLeft')back.click();
   if(e.key==='ArrowRight')forward.click();
   if(e.target.closest('.board-rail'))stage.querySelector('[data-chart-pick][aria-pressed=true]').focus({preventScroll:true});
  }
 });

 table.hidden=true;
 toggle.onclick=()=>{
  if(!stage.hidden)setFocus(false);
  stage.hidden=!stage.hidden;table.hidden=!stage.hidden;
  toggle.setAttribute('aria-pressed',String(!stage.hidden));
  toggle.textContent=stage.hidden?'Show charts':'Show list';
 };
 api.tabs(root.querySelector('.obs-pills'),['All',...new Set(cards.map(m=>m.group))],group=>{
  const show=m=>group==='All'||m.group===group;
  wall.querySelectorAll('a').forEach((a,i)=>{a.hidden=!show(cards[i]);});
  root.querySelector('.board-grid').innerHTML=cards.map((m,i)=>show(m)?card(m,i,false):'').join('');
  boardCharts(table,cards);
  renderFocus();
  root.querySelector('.obs-filter small').textContent=cards.filter(show).length+' of '+cards.length+' dashboards';
 });
}
function calendar(root,{rows,last:cutoff},api){
 let agency='All',query='',selected;
 const today=todayUS(),next=rows.find(r=>r.date>=today);
 let month=(next||last(rows)).date.slice(0,7);
 root.innerHTML=`<div class="time-feature"><small></small><h2></h2><p></p></div>
 <div class="release-rail" role="group" aria-label="Scheduled dates">
  <button data-earlier aria-label="Previous release date">‹</button>
  <div class="release-path">
   <svg viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30Q500 -22 1000 30" fill="none" stroke="currentColor"/></svg>
   <div class="release-light" aria-hidden="true"></div><div class="release-dates"></div>
  </div>
  <button data-later aria-label="Next release date">›</button>
 </div>
 <div class="obs-filter"><div class="obs-pills"></div><input type="search" aria-label="Search releases" placeholder="Search releases…">
 <button data-now>Next release</button></div>
 <div class="cal-columns"><section><div class="obs-caption"><button data-back aria-label="Previous month">←</button><select aria-label="Calendar month"></select><button data-next aria-label="Next month">→</button></div>
 <div class="calendar-days"></div><small>US dates · BLS entries through ${esc(cutoff)}</small></section>
 <section class="cal-agenda"></section></div>`;
 const $=s=>root.querySelector(s),months=$('select');
 const filtered=()=>rows.filter(r=>(agency==='All'||r.agency===agency)&&r.title.toLowerCase().includes(query));
 // The rail follows release dates, so days without a scheduled event never
 // imply a release. Keep a stable window while moving between its buttons.
 const rail=$('.release-rail'),dates=$('.release-dates'),narrow=matchMedia('(max-width:640px)');
 let start=0,grouped=[],signature='';
 function updateRail(){
  rail.hidden=!selected;
  if(!selected)return;
  const at=grouped.findIndex(([date])=>date===selected.date),size=Math.min(grouped.length,narrow.matches?5:7);
  if(start<0||at<start||at>=start+size||start>grouped.length-size)start=Math.max(0,Math.min(grouped.length-size,at-Math.floor(size/2)));
  const visible=grouped.slice(start,start+size);
  const key=visible.map(([d,events])=>d+':'+events.length).join('|');
  if(signature!==key){
   signature=key;
   dates.innerHTML=visible.map(([day,events])=>{
    const label=new Date(day+'T00:00Z').toLocaleString('en-GB',{timeZone:'UTC',month:'short'});
    const count=events.length+(events.length===1?' event':' events');
    return `<button data-release="${day}" aria-label="${dateLabel(day)} · ${count}"><small>${label}</small><b>${day.slice(-2)}</b><span>${count}</span></button>`;
   }).join('');
   [...dates.children].forEach((b,i)=>{
    const t=(i+.5)/size;
    b.style.setProperty('--rise',Math.pow(2*t-1,2)*26+'px');
   });
  }
  const t=(at-start+.5)/size;
  rail.style.setProperty('--stop',100*t+'%');
  rail.style.setProperty('--rise',Math.pow(2*t-1,2)*26+'px');
  for(const b of dates.children)b.setAttribute('aria-pressed',String(b.dataset.release===selected.date));
  $('[data-earlier]').disabled=at===0;
  $('[data-later]').disabled=at===grouped.length-1;
 }
 function navigate(to,focus){
  const entry=grouped[to];if(!entry)return;
  choose(entry[1][0]);month=entry[0].slice(0,7);monthView();
  if(focus)dates.querySelector('[aria-pressed=true]').focus({preventScroll:true});
 }
 rail.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.release)navigate(grouped.findIndex(([d])=>d===b.dataset.release),false);
  else navigate(grouped.findIndex(([d])=>d===selected.date)+(b.hasAttribute('data-earlier')?-1:1),false);
 };
 dates.onkeydown=e=>{
  const at=grouped.findIndex(([d])=>d===selected.date);
  const to={ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:grouped.length-1};
  if(Object.hasOwn(to,e.key)){e.preventDefault();navigate(to[e.key],true)}
 };
 narrow.addEventListener('change',updateRail,{signal:api.signal});
 function choose(r){
  selected=r;
  $('.time-feature small').textContent=r?r.agency+'  /  '+deltaLabel(dayDistance(today,r.date)):'No announcements';
  $('.time-feature h2').textContent=r?r.title:'No matching releases';
  $('.time-feature p').textContent=r?dateLabel(r.date)+(r.agency==='Fed'?' · Dates subject to confirmation':''):'Change the source or search term.';
 }
 function monthView(){
  const list=filtered().filter(r=>r.date.startsWith(month));
  if(!list.includes(selected))choose(list[0]);
  updateRail();
  const date=new Date(month+'-01T00:00:00Z');
  const count=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  const blank=(date.getUTCDay()+6)%7;
  $('.calendar-days').innerHTML=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=>'<small>'+day+'</small>').join('')+'<i></i>'.repeat(blank)+Array.from({length:count},(_,i)=>{
   const d=month+'-'+String(i+1).padStart(2,'0'),matches=list.filter(r=>r.date===d);
   return matches.length?`<button aria-pressed="${selected?.date===d}" data-day="${d}" aria-label="${d} · ${matches.length} scheduled">${i+1}<i></i></button>`:'<span>'+(i+1)+'</span>';
  }).join('');
  months.value=month;
  $('[data-back]').disabled=months.selectedIndex<=0;
  $('[data-next]').disabled=months.selectedIndex>=months.length-1;
  $('.cal-agenda').innerHTML=list.map((r,i)=>`<button data-event="${i}" aria-pressed="${r===selected}"><time>${r.date.slice(-2)}</time><span>${esc(r.title)}<small>${r.agency} · ${dateLabel(r.date)}</small></span></button>`).join('')||'<p>No matching events.</p>';
  const agenda=$('.cal-agenda'),row=agenda.querySelector('[aria-pressed=true]');
  if(row)agenda.scrollTop=row.offsetTop-agenda.offsetTop-(agenda.clientHeight-row.offsetHeight)/2;
  $('.cal-agenda').onclick=e=>{const b=e.target.closest('[data-event]');if(b){choose(list[+b.dataset.event]);monthView();$('.cal-agenda [aria-pressed=true]').focus({preventScroll:true});}};
 }
 function findNext(){
  const result=filtered(),days=new Map();
  for(const r of result){
   if(!days.has(r.date))days.set(r.date,[]);
   days.get(r.date).push(r);
  }
  grouped=[...days];start=-1;
  choose(result.find(r=>r.date>=today)||last(result));
  months.innerHTML=[...new Set(result.map(e=>e.date.slice(0,7)))].map(day=>'<option value="'+day+'">'+new Date(day+'-01').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})+'</option>').join('');
  if(selected)month=selected.date.slice(0,7);
  months.disabled=!result.length;
  monthView();
 }
 $('.calendar-days').onclick=e=>{const day=e.target.closest('button')?.dataset.day;if(day){choose(filtered().find(r=>r.date===day));monthView();$('.calendar-days [aria-pressed=true]').focus({preventScroll:true});$('.cal-agenda [aria-pressed=true]')?.scrollIntoView({block:'nearest'});}};
 months.onchange=()=>{month=months.value;monthView();};
 $('[data-back]').onclick=()=>{months.selectedIndex--;months.onchange();};
 $('[data-next]').onclick=()=>{months.selectedIndex++;months.onchange();};
 $('[data-now]').onclick=findNext;
 $('input').oninput=e=>{query=e.target.value.trim().toLowerCase();findNext();};
 api.tabs($('.obs-pills'),['All','BLS','Fed'],v=>{agency=v;findNext();});
}
function stepRows(event){
 if(event.ctrlKey||event.metaKey||event.altKey)return;
 const row=event.target.closest('button');
 if(!row)return;
 const next={ArrowDown:row.nextElementSibling,ArrowUp:row.previousElementSibling,
  Home:row.parentNode.firstElementChild,End:row.parentNode.lastElementChild};
 if(!Object.hasOwn(next,event.key))return;
 event.preventDefault();
 if(!next[event.key])return;
 next[event.key].focus();
 next[event.key].click();
}

function daily(root,{rows},api){
 const currencies=Object.keys(last(rows)[1]).sort();
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><div>Base <select aria-label="Ranking base">${options(currencies)}</select></div><select aria-label="Ranking date"></select></div>
 <div class="obs-two"><div class="daily-bars"></div><div><div class="daily-story"></div><div class="daily-feed"></div></div></div>`;
 const [currency,date]=root.querySelectorAll('select');
 currency.value='USD';
 let series,period,selected;
 const realtime=liveStrip(root.querySelector('.daily-feed'),api.signal);
 const bars=root.querySelector('.daily-bars'),story=root.querySelector('.daily-story');
 function draw(){
  const group=series.find(r=>r.day===date.value);
  if(!group){bars.innerHTML='';story.textContent='No common fixings.';return;}
  const {day,from,moves}=group;
  const size=Math.max(...moves.map(m=>Math.abs(m.change)),.0001),top=moves[0],bottom=last(moves);
  const choice=moves.find(r=>r.code===selected)||top;
  bars.innerHTML=moves.map(m=>`<button data-fx="${m.code}" aria-pressed="${m===choice}"><span>${m.name}</span><i><em class="${tone(m.change)}"></em></i>${diff(m.change)}</button>`).join('');
  bars.querySelectorAll('em').forEach((el,i)=>el.style.width=49*Math.abs(moves[i].change)/size+'%');
  story.innerHTML=`<div class="obs-note"><small>${from} – ${day} · ECB</small><h2>${top.name} ${diff(top.change)}<br>${bottom.name} ${diff(bottom.change)}</h2>
  <p>${moves.filter(r=>r.change>0).length} of ${moves.length} pairs rose against the previous fixing window.</p></div>
  <div class="obs-plot"></div>${action('currencies','Explore FX rates')} <button data-copy>Copy summary</button> <small role="status"></small>`;
  // Keep the bars mounted while exploring the ranking. Changing pairs
  // must not replay every bar animation or reset the list's scroll position.
  function show(pair){
   const base=currency.value,quote=pair.code;
   realtime(instrument('fx',base,quote));
   const history=rows.filter(([d,v])=>d<=day&&v[quote]&&v[base]).map(([d,v])=>[d,v[quote]/v[base]]);
   api.plot(story.querySelector('.obs-plot'),history,pair.name,quote,5);
  }
  show(choice);
  bars.onclick=e=>{
   const button=e.target.closest('[data-fx]');
   if(!button||button.getAttribute('aria-pressed')==='true')return;
   selected=button.dataset.fx;
   bars.querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false');
   button.setAttribute('aria-pressed','true');
   show(moves.find(m=>m.code===selected));
  };
  story.querySelector('[data-copy]').onclick=async()=>{
   try{await navigator.clipboard.writeText(story.querySelector('.obs-note').innerText+' · Source: ECB');story.querySelector('[role=status]').textContent='Copied';}
   catch{story.querySelector('[role=status]').textContent='Clipboard unavailable. Select the text above.';}
  };
 }
 function reset(){
  const prior=date.value;
  series=fxRank(rows,currency.value,period);
  date.innerHTML=options(series.map(row=>row.day).reverse());
  if(series.some(r=>r.day===prior))date.value=prior;
  draw();
 }
 currency.onchange=reset;date.onchange=draw;
 bars.onkeydown=stepRows;
 api.tabs(root.querySelector('.obs-pills'),['1 session','5 sessions','20 sessions'],v=>{period=parseInt(v);reset();});
}

function fed(root,{rows,overview},api){
 const next=meetings.find(r=>r.date>=todayUS());
 const dff=seriesOf(rows,'DFF'),[date,rate]=last(dff),curve=overview.yieldCurve;
 const two=curve.points.find(m=>m.years===2),ten=curve.points.find(m=>m.years===10);
 root.innerHTML=`<div class="fed-focus">
 <div>${stat('Effective federal funds rate',num(rate,2)+'%')}<small>${date} · FRED</small></div>
 <div>${stat('Next scheduled FOMC close',next?dateLabel(next.date):'No date published')}<small>${next?deltaLabel(dayDistance(todayUS(),next.date))+' · US date':''}</small></div>
 <div>${stat('10Y minus 2Y',ten&&two?diff((ten.value-two.value)*100,' bp'):'—')}<small>${curve.date} · US Treasury</small></div></div>
 <div class="obs-filter"><div class="obs-pills"></div><a href="#market/predictions" data-fed>Fed meeting contracts</a>${action('calendar','Calendar')}</div>
 <div class="obs-two"><section class="obs-plot"></section><section class="obs-series"></section></div>`;
 const list=root.querySelector('.obs-series'),graph=root.querySelector('.obs-plot');
 list.onkeydown=stepRows;
 root.querySelector('[data-fed]').onclick=e=>{if(!e.ctrlKey&&!e.metaKey)openPanel('#market/predictions','Fed meetings');};
 api.tabs(root.querySelector('.obs-pills'),['Policy rate','Treasury curve','Real yields','Inflation & jobs'],label=>{
  let metrics;
  if(label==='Treasury curve'){
   const series=curve.points.map(m=>[m.tenor,m.value]);
   const benchmark=two||curve.points[0];
   const spreads=curve.points.map(p=>Math.round((p.value-benchmark.value)*100));
   const limit=Math.max(1,...spreads.map(Math.abs));
   list.innerHTML=curve.points.map((m,i)=>`<button type="button" class="obs-simple" data-tenor="${i}">
    <span>${esc(m.tenor)}</span><i aria-hidden="true"><em class="${tone(spreads[i])}"></em></i>
    <span>${diff(spreads[i],' bp')}<small>vs ${esc(benchmark.tenor)}</small></span><b>${num(m.value,3)}%</b></button>`).join('');
   const buttons=[...list.children];
   buttons.forEach((button,i)=>button.querySelector('em').style.width=50*Math.abs(spreads[i])/limit+'%');
   const chart=api.plot(graph,series,'Yields · '+curve.date+' · by tenor','%',3,{
    onRead:tenor=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(series[i][0]===tenor))),
    extra:i=>(spreads[i]>0?'+':'')+spreads[i]+' bp vs '+benchmark.tenor
   });
   const inspect=e=>{
    const button=e.target.closest('[data-tenor]');
    if(button)chart?.select(+button.dataset.tenor,e.type==='pointermove');
   };
   // A layout scroll during keyboard focus can fire pointerover on a
   // stationary pointer. Only an actual pointer move should preview a tenor.
   list.onclick=list.onpointermove=inspect;
   list.onpointerleave=()=>chart?.restore();
   return;
  }
  list.onpointermove=list.onpointerleave=null;
  const keys=label==='Real yields'?['DFII10','DGS10','DGS2','T10Y3M']:label==='Inflation & jobs'?['CPIAUCSL','PAYEMS','ICSA','UNRATE']:['DFF','DGS2','DGS10'];
  metrics=keys.map(id=>rows.find(m=>m.id===id)).filter(Boolean);
  list.innerHTML=metrics.map((m,i)=>`<button data-rate="${i}"><span>${esc(m.name)}<small>${last(m.series)[0]}</small></span>${spark(m.series.map(p=>p[1]),'accent')}<b>${num(last(m.series)[1],2)} ${esc(m.unit)}</b></button>`).join('');
  function choose(i){
   const m=metrics[i];
   [...list.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
   api.plot(graph,m.series,m.name,m.unit,3);
  }
  list.onclick=e=>{const b=e.target.closest('button');if(b)choose(+b.dataset.rate);};choose(0);
 });
}

function map(root,{rows,policy},api){
 const names=Object.fromEntries(MAP_COUNTRIES.map(m=>[m.id,m.name]));
 const entries=Object.entries(Object.groupBy(rows,m=>m.country)).map(([id,quotes])=>{
  const point=ATLAS_LABELS[id],bank=policy.find(m=>m.id===id);
  return {id,name:CONTEXT_COUNTRIES[id]||names[id]||id,quotes,point,bank};
 }).filter(m=>m.point).sort((a,b)=>a.name.localeCompare(b.name));
 root.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><input type="search" aria-label="Find economy or index" placeholder="Country, index or symbol…">
 <select aria-label="Map region">${options(['World','Asia Pacific','Americas','Europe & Africa'])}</select></div>
 <div class="map-composition"><div class="map-frame">
 <svg viewBox="0 0 1000 500" aria-label="Index markets by economy" role="group">
 <image href="./office-night.webp" x="0" y="0" width="1000" height="500" preserveAspectRatio="none"/>
 <g class="map-borders">${MAP_COUNTRIES.map(c=>'<path data-land="'+c.id+'" d="'+c.d+'"/>').join('')}</g><g class="map-routes"></g><g class="map-stations"></g></svg>
 <div><button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="0" aria-label="Reset map">⌖</button></div>
 <aside class="map-hover" hidden></aside><small></small></div><div><div class="map-read"></div><div class="map-list"></div></div></div>`;
 const $=s=>root.querySelector(s),canvas=$('svg'),list=$('.map-list'),readout=$('.map-read');
 const tip=$('.map-hover'),routes=$('.map-routes');
 let selected=entries.find(m=>m.id==='USA')||entries[0],filtered=entries,mode='Indices',view=[0,0,1000,500],drag;
 const policyMode=()=>mode==='Policy rates';
 const presets={'World':[0,0,1000,500],'Asia Pacific':[620,86,380,262],Americas:[0,42,420,394],'Europe & Africa':[405,40,304,345]};
 function frame(v){
  const [x,y,w,h]=v;
  view=[Math.max(0,Math.min(1000-w,x)),Math.max(0,Math.min(500-h,y)),w,h];
  canvas.setAttribute('viewBox',view.join(' '));
  const ratio=canvas.getScreenCTM()?.a||1;
  for(const node of canvas.querySelectorAll('[data-place]')){
   const p=byId.get(node.dataset.place).point;
   node.setAttribute('transform','translate('+p.x+' '+p.y+') scale('+Math.min(1.7,1/ratio)+')');
  }
  hideTip();
 }
 function zoom(direction){
  if(!direction){$('select').value='World';frame(presets.World);return;}
  const [x,y,w,h]=view,k=direction===1?.68:1/.68;
  const width=Math.min(1000,Math.max(105,w*k)),height=Math.min(500,Math.max(66,h*k));
  const p=selected?.point;
  const inside=p&&p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+h;
  frame([x+(inside?p.x-x:w/2)*(1-width/w),y+(inside?p.y-y:h/2)*(1-height/h),width,height]);
 }
 const byId=new Map(entries.map(m=>[m.id,m]));
 const movements=q=>q.history?.length>=2?(q.price/q.history.at(-2)[1]-1)*100:null;
 function quoteFor(m){
  const term=$('input').value.toLowerCase().trim();
  return m.quotes.find(q=>[q.symbol,q.name].some(t=>t.toLowerCase().includes(term)))||m.quotes[0];
 }
 const change=m=>policyMode()?m.bank.move:movements(quoteFor(m));
 function hideTip(){tip.hidden=true;routes.replaceChildren()}
 function hover(e){
  const b=e.target.closest('[data-place]'),m=byId.get(b?.dataset.place);
  if(!m||drag)return;
  const q=quoteFor(m),policy=policyMode();
  const marker=canvas.querySelector('[data-place="'+m.id+'"]');
  if(!marker)return;
  const rect=canvas.parentElement.getBoundingClientRect(),r=marker.getBoundingClientRect();
  const x=r.left+r.width/2-rect.left,y=r.top+r.height/2-rect.top;
  if(x<0||y<0||x>rect.width||y>rect.height)return;
  const price=policy?num(m.bank.rate,3)+'%':num(q.price,2);
  const detail=policy?'Policy rate · '+m.bank.date:q.name+' · '+q.date;
  tip.innerHTML='<b>'+esc(m.name)+'</b><strong>'+price+' '+diff(change(m),policy?' bp':'%')+'</strong><small>'+esc(detail)+'</small>';
  tip.hidden=false;
  tip.style.left=Math.max(6,Math.min(rect.width-tip.offsetWidth-6,x-tip.offsetWidth/2))+'px';
  tip.style.top=(y>tip.offsetHeight+24?y-tip.offsetHeight-15:y+15)+'px';
  if(selected&&m!==selected){
   const p=selected.point,t=m.point,rise=Math.min(90,Math.hypot(t.x-p.x,t.y-p.y)*.25);
   routes.innerHTML=`<path d="M${p.x} ${p.y} Q${(p.x+t.x)/2} ${(p.y+t.y)/2-rise} ${t.x} ${t.y}" pathLength="1"/>`;
  }else routes.replaceChildren();
 }
 function select(m,reveal=false){
  selected=m;
  hideTip();
  for(const land of canvas.querySelectorAll('.map-borders .chosen'))land.classList.remove('chosen');
  if(!m){readout.innerHTML='<p>No matching economies.</p>';return;}
  const {point:p}=m,[x,y,w,h]=view;
  if(reveal&&(p.x<x||p.x>x+w||p.y<y||p.y>y+h))frame([p.x-w/2,p.y-h/2,w,h]);
  for(const b of root.querySelectorAll('[data-place]'))b.setAttribute('aria-pressed',String(b.dataset.place===m.id));
  canvas.querySelector('[data-land="'+m.id+'"]')?.classList.add('chosen');
  readout.innerHTML='<h2>'+esc(m.name)+'</h2><div class="map-instrument"><div></div><strong></strong><small></small></div><div class="office-trace"></div><small class="map-provider"></small>'+
   m.quotes.map((q,i)=>`<button type="button" class="obs-simple" data-index="${i}"><span>${esc(q.name)}<small>${esc(q.currency)} · ${esc(q.date)}</small></span><b>${num(q.price,2)}</b></button>`).join('')+
   (m.bank?'<button type="button" class="obs-simple" data-index="bank"><span>BIS policy rate<small>'+m.bank.date+'</small></span><b>'+num(m.bank.rate,3)+'%</b></button>':'');
  function plot(q){
   const bank=q===m.bank,series=(bank?q.series.slice(-365):q.history)||[];
   const caption=bank?'BIS policy rate':q.name,delta=bank?q.move:movements(q);
   const format=v=>num(v,bank?3:2)+(bank?'%':'');
   const head=$('.map-instrument'),graph=$('.map-read .office-trace');
   const note=bank?'1Y change':series.length>1?'vs '+series.at(-2)[0]:'Latest';
   const current=bank?q.rate:q.price;
   head.firstElementChild.textContent=caption;
   const origin=q.historySource;
   const provider=$('.map-provider');
   provider.hidden=!origin;
   provider.innerHTML=origin&&/^https:\/\/(?:www\.biznesradar\.pl|(?:ca|www)\.investing\.com)\//.test(origin.url)?
    ext(origin.url,origin.name)+' through '+esc(origin.through)+' · Yahoo Finance latest':'';
   graph.className='office-trace '+tone(delta);
   for(const b of readout.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.index===(bank?'bank':String(m.quotes.indexOf(q)))));
   function display(point){
    head.querySelector('strong').innerHTML=point?point.text:format(current)+' '+(Number.isFinite(delta)?diff(delta,bank?' bp':'%'):'');
    setReading(head.querySelector('small'),point?point.date+(bank?'':' · '+q.currency):note+' · '+series.length+' observations');
   }
   display(null);
   trace(graph,series,{name:m.name+' · '+caption,format,read:display,step:bank,baseline:true,stamps:series.map(p=>Date.parse(p[0]))});
  }
  readout.onclick=e=>{
   const b=e.target.closest('[data-index]');
   if(b)plot(b.dataset.index==='bank'?m.bank:m.quotes[+b.dataset.index]);
  };
  plot(policyMode()?m.bank:quoteFor(m));
 }
 function render(){
  const q=$('input').value.toLowerCase().trim();
  filtered=entries.filter(m=>(!policyMode()||m.bank)&&[m.name,m.id,...m.quotes.flatMap(x=>[x.name,x.symbol])].join(' ').toLowerCase().includes(q));
  canvas.setAttribute('aria-label',mode+' by economy');
  $('.map-stations').innerHTML=filtered.map(m=>`<g tabindex="0" role="button" aria-label="${esc(m.name)}" data-place="${m.id}" class="${tone(change(m))}"><circle r="8"/><circle r="3.4"/></g>`).join('');
  $('.map-frame>small').innerHTML='<b>'+filtered.length+' economies</b> · '+(policyMode()?'1Y rate change':'Index move')+' <span><i class="pos"></i>Up <i class="neg"></i>Down <i></i>Flat / N/A</span>';
  list.innerHTML=filtered.map(m=>`<button data-place="${m.id}"><span>${esc(m.name)}</span><b>${policyMode()?num(m.bank.rate,2)+'%':esc(quoteFor(m).symbol)}</b></button>`).join('');
  frame(view);
  select(filtered.includes(selected)?selected:filtered[0],true);
 }
 for(const target of [canvas,list]){
  target.onpointerover=target.onfocusin=hover;
  target.onpointerout=target.onfocusout=e=>{if(!e.target.closest('[data-place]')?.contains(e.relatedTarget))hideTip()};
 }
 const pick=e=>{
  const b=e.target.closest('[data-place]');
  if(b){select(filtered.find(m=>m.id===b.dataset.place),true);if(canvas.contains(b)){
   const item=list.querySelector('[aria-pressed=true]');
   if(item)list.scrollTop+=item.getBoundingClientRect().top-list.getBoundingClientRect().top;
  }}
 };
 root.querySelector('.map-composition').onclick=e=>{const b=e.target.closest('[data-zoom]');if(b)zoom(+b.dataset.zoom);else pick(e);};
 canvas.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(e);}};
 canvas.onpointerdown=e=>{
  if(e.target.closest('[data-place]')||!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);drag={p:e.clientX,q:e.clientY,view};
 };
 canvas.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  const [x,y,w,h]=drag.view,ratio=Math.max(w/canvas.clientWidth,h/canvas.clientHeight);
  frame([x+(drag.p-e.clientX)*ratio,y+(drag.q-e.clientY)*ratio,w,h]);
 };
 canvas.onlostpointercapture=()=>{drag=null;};
 $('select').onchange=e=>frame(presets[e.target.value]);
 $('input').oninput=render;
 api.tabs($('.obs-pills'),['Indices','Policy rates'],v=>{mode=v;render();});
}

export function showRoom(root,key,data,api){
 return ({dashboards,calendar,chart:daily,fed,map})[key](root,data,api);
}
export function introduce(root,key,data,signal){
 const settings={
  fed:['US monetary policy, Treasury yields and the next scheduled meeting.',-89,-5,-.86],
  currencies:['Daily reference rates and currency crosses from the European Central Bank.',12,32,.03],
  companies:['US and Indonesian listings, ranked by market value and session moves.',120,10,-.42],
  crypto:['Prices, market structure, exchanges and the Bitcoin network.',-42,12,-.6]
 }[key];
 if(!settings)return;
 const box=document.createElement('section');
 box.className='orb-opening';
 box.innerHTML=`<p>${settings[0]}</p><div class="orb-earth"><canvas></canvas></div><button type="button" data-skip>Explore data</button>`;
 root.prepend(box);
 const planet=box.querySelector('.orb-earth');
 mountPlanet(planet,{longitude:settings[1],latitude:settings[2],phase:settings[3],nightView:key==='fed',interactive:true},signal);
 box.querySelector('button').onclick=()=>{
  const content=box.nextElementSibling;
  if(!content)return;content.tabIndex=-1;content.focus({preventScroll:true});
  content.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('lh-still')?'instant':'smooth'});
 };
 if(key==='companies'){
  const markets=[['US','US'],['IDX','Indonesia']];
  const strip=document.createElement('div');strip.className='orb-totals';
  for(const [id,title] of markets){
   const days=equityRank(data.rows,id),most=days.filter(x=>x.rows.length>=Math.max(...days.map(d=>d.rows.length))*.25).at(-1);
   if(!most)continue;
   const up=most.rows.filter(m=>m.change.percent>0).length,down=most.rows.filter(m=>m.change.percent<0).length;
   strip.insertAdjacentHTML('beforeend',`<div><b>${title}</b><small>${most.day}</small><span class="pos">${num(up)} up</span> · <span class="neg">${num(down)} down</span></div>`);
  }
  box.append(strip);
 }
}

export function cycleTimeline(area,rows,tabs){
 const metrics=['UNRATE','ICSA','BAA10Y','T10Y3M','SAHMREALTIME','SP500','USREC'].map(id=>rows.find(m=>m.id===id));
 const grid=monthlyGrid(metrics);
 area.innerHTML=`<div class="obs-filter"><div class="obs-pills"></div><small>Shaded months · US recessions (USREC)</small></div>
 <div class="cycle-timeline"></div><p>Each series uses its last observation per month and its own scale. Changes use the selected reference month. The latest month can be incomplete. Recession dates are retrospective.</p>`;
 const host=area.querySelector('.cycle-timeline');
 let reference=null;
 tabs(area.firstChild.firstChild,['3Y','5Y','Full sample'],range=>{
  const window=grid.slice(-(parseInt(range)||100)*12);
  const count=window.length,scale=1000/(count-1),lastIndex=count-1;
  const shade=window.map((r,i)=>r.values.at(-1)?.[1]===1?`<rect x="${(i-.5)*scale}" width="${scale}" height="100" fill="var(--n)" opacity=".21"/>`:'').join('');
  const offsets=[];
  const panel=(m,k)=>{
   const vals=window.map(r=>r.values[k]?.[1]),finite=vals.filter(Number.isFinite);
   const min=Math.min(...finite),max=Math.max(...finite);
   const y=vals.map(v=>!Number.isFinite(v)?null:max===min?50:94-88*(v-min)/(max-min));
   offsets.push(y);
   const path=y.map((v,i)=>v==null?'':(y[i-1]==null?'M':'L')+(i*scale).toFixed(2)+' '+v.toFixed(2)).join('');
   return `<div class="cycle-slice"><div>${esc(m.name)}<b></b><small></small><span hidden></span></div>
   <figure><svg class="obs-line" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${shade}
   <path d="${path}" fill="none" stroke-linejoin="round" stroke-width="1.6" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg>
   <i class="cycle-point" aria-hidden="true"></i><i class="cycle-base" aria-hidden="true" hidden></i></figure></div>`;
  };
  host.innerHTML=`<div class="cycle-read"><button type="button" data-cycle-pin></button>
   <output></output><button type="button" data-cycle-latest>Latest shared</button></div>
   <div class="obs-caption"><span>${window[0].month}</span><span>${last(window).month}</span></div>
   <div class="cycle-block">${metrics.slice(0,-1).map(panel).join('')}<div class="cycle-track"><i></i><i class="cycle-ref" hidden></i><input type="range" min="0" max="${lastIndex}" value="${lastIndex}" aria-label="Comparison month"></div></div>`;
  const $=s=>host.querySelector(s),slider=$('input'),date=$('output'),pin=$('[data-cycle-pin]'),reset=$('[data-cycle-latest]');
  const block=$('.cycle-block'),base=$('.cycle-ref');
  const panels=[...host.querySelectorAll('.cycle-slice')].map(node=>({
   value:node.querySelector('b'),day:node.querySelector('small'),change:node.querySelector('span'),
   point:node.querySelector('.cycle-point'),origin:node.querySelector('.cycle-base')
  }));
  const common=window.findLastIndex(r=>r.values.slice(0,-1).every(v=>Number.isFinite(v?.[1])));
  let fixed=common<0?lastIndex:common,active=-1;
  function inspect(at){
   if(active===at)return;
   active=at;slider.value=String(at);
   const {month,values}=window[at];
   const text=month+(values.at(-1)?.[1]===1?' · Recession':'');
   setReading(date,text);slider.setAttribute('aria-valuetext',text);
   block.style.setProperty('--month',100*at/lastIndex+'%');
   panels.forEach(({value,day,change,point},i)=>{
    const v=values[i],m=metrics[i],y=offsets[i][at];
    setReading(value,v?num(v[1],2)+' '+m.unit:'—');
    setReading(day,v?v[0]:'No observation this month');
    point.hidden=y==null;
    if(y!=null)point.style.top=y+'%';
    change.hidden=!reference;
    if(!reference)return;
    const before=reference.values[i];
    if(!v||!before){setReading(change,'No comparison');return}
    const difference=v[1]-before[1],unit=m.unit==='%'?'pp':m.unit;
    setReading(change,(difference>0?'+':'')+num(difference,2)+' '+unit);
   });
  }
  function mark(){
   const at=window.indexOf(reference);
   pin.setAttribute('aria-pressed',String(!!reference));
   pin.textContent=reference?'Clear '+reference.month:'Set reference';
   base.hidden=at<0;
   if(at>=0)block.style.setProperty('--baseline',100*at/lastIndex+'%');
   panels.forEach(({origin},i)=>{
    const y=offsets[i][at];origin.hidden=y==null;
    if(y!=null)origin.style.top=y+'%';
   });
   active=-1;inspect(fixed);
  }
  pin.onclick=()=>{reference=reference?null:window[fixed];mark()};
  reset.onclick=()=>{fixed=common<0?lastIndex:common;inspect(fixed)};
  slider.oninput=()=>{fixed=+slider.value;inspect(fixed)};
  slider.onpointermove=e=>{
   if(e.pointerType!=='mouse'||e.buttons)return;
   const rect=slider.getBoundingClientRect();
   const at=Math.round(lastIndex*(e.clientX-rect.left)/rect.width);
   inspect(Math.max(0,Math.min(lastIndex,at)));
  };
  slider.onpointerup=()=>{fixed=+slider.value};
  slider.onpointerleave=slider.onblur=()=>inspect(fixed);
  mark();
 },'Full sample');
}
