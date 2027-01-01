// Sheet 02 Macro: world map, schedule and country dossier. Ported from design/preview/macro.html.
// Every value comes from the published sheet data (window.COUNTRIES), built from the Office snapshot.
import {trace,setReading} from './office-trace.js';
import {MAP_COUNTRIES} from './macro-map-data.js';

// Natural Earth rings use absolute M/L/Z in a 1000 by 500 viewBox.
// Encode rows of dots as round dashes. Exclude a narrow strip along each
// boundary so a dot cannot spill across a coastline, border or inland hole.
export function atlasDotRows(d){
 const rows=[],margin=1.1;
 for(const ring of d.split('M').slice(1)){
  const points=ring.split('Z')[0].split('L').map(pair=>pair.split(',').map(Number));
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i],[endX,endY]=points[(i+1)%points.length];
   const low=Math.min(y,endY),high=Math.max(y,endY);
   const slope=endY===y?0:(endX-x)/(endY-y);
   for(let j=Math.ceil((low-margin-1.5)/3);j*3+1.5<=high+margin;j++){
    const cy=j*3+1.5,row=rows[j]??={cuts:[],edges:[]};
    if(cy>=low&&cy<high)row.cuts.push(x+(cy-y)*slope);
    const left=endY===y?x:x+(Math.max(low,cy-margin)-y)*slope;
    const right=endY===y?endX:x+(Math.min(high,cy+margin)-y)*slope;
    row.edges.push([Math.min(left,right)-margin,Math.max(left,right)+margin]);
   }
  }
 }
 let path='';
 rows.forEach(({cuts,edges},j)=>{
  cuts.sort((a,b)=>a-b);
  const blocked=new Set();
  for(const [lo,hi] of edges)
   for(let k=Math.ceil((lo-1.5)/3);k*3+1.5<=hi;k++)blocked.add(k);
  for(let i=0;i+1<cuts.length;i+=2){
   let start=null;
   for(let k=Math.ceil((cuts[i]-1.5)/3);k*3+1.5<cuts[i+1];k++){
    if(blocked.has(k))continue;
    if(start===null)start=k;
    if(blocked.has(k+1)||(k+1)*3+1.5>=cuts[i+1]){
     path+='M'+(start*3+1.5)+','+(j*3+1.5)+'h'+((k-start)*3+.01);
     start=null;
    }
   }
  }
 });
 return path;
}
const dotRows=new Map();

// Parse only the static outlines during spare frames on Overview. The fragment
// is consumed once. No detached listeners, selection or readings are reused.
let outlines=null,preparing=false;
function buildOutlines(deadline){
 if(!outlines)outlines=document.createDocumentFragment();
 const started=performance.now();
 while(outlines.childElementCount<MAP_COUNTRIES.length){
  if(deadline&&(deadline.timeRemaining()<1||performance.now()-started>=3))return false;
  const {id,d}=MAP_COUNTRIES[outlines.childElementCount];
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('class','ctry');
  path.dataset.iso=id;
  path.setAttribute('d',d);
  outlines.append(path);
  if(deadline&&!dotRows.has(id))dotRows.set(id,atlasDotRows(d));
 }
 return true;
}
export function prepareOutlines(){
 // Overview may mount after pageshow. The router starts preparation then.
 // Recheck the mounted room before spending each idle slice.
 if(typeof requestIdleCallback!=='function'||preparing||document.hidden||outlines?.childElementCount===MAP_COUNTRIES.length)return;
 if(location.hash&&location.hash!=='#overview')return;
 preparing=true;
 requestIdleCallback(deadline=>{
  preparing=false;
  if(!document.hidden&&document.querySelector('.command-center')&&!buildOutlines(deadline))prepareOutlines();
 });
}
if(typeof document!=='undefined'&&typeof requestIdleCallback==='function'){
 window.addEventListener('pageshow',prepareOutlines);
 document.addEventListener('visibilitychange',prepareOutlines);
}
// The headline compares like with like: a reading flagged outdated, or an annual figure among quarterly and monthly
// ones, is kept on the map but not counted or ranked.
export const comparableReadings=all=>({current:all.filter(r=>!r.stale&&r.f!=='A'),left:all.filter(r=>r.stale||r.f==='A')});
export function mountMacroMap(listen){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const C=window.COUNTRIES;
const IND={
 gdp:{t:'Real GDP growth',u:'% YoY',bins:[[-1e9,0,'var(--atlas-0)','below 0%'],[0,2,'var(--atlas-1)','0–2%'],[2,4,'var(--atlas-2)','2–4%'],[4,1e9,'var(--atlas-3)','4% +']]},
 cpi:{t:'Inflation',u:'% YoY',bins:[[-1e9,2,'var(--atlas-0)','below 2%'],[2,4,'var(--atlas-1)','2–4%'],[4,8,'var(--atlas-2)','4–8%'],[8,1e9,'var(--atlas-3)','8% +']]},
 policy:{t:'Policy rate',u:'% per year',bins:[[-1e9,2,'var(--atlas-0)','below 2%'],[2,4,'var(--atlas-1)','2–4%'],[4,8,'var(--atlas-2)','4–8%'],[8,1e9,'var(--atlas-3)','8% +']]},
 yield:{t:'10-year yield',u:'% per year',bins:[[-1e9,2,'var(--atlas-0)','below 2%'],[2,4,'var(--atlas-1)','2–4%'],[4,8,'var(--atlas-2)','4–8%'],[8,1e9,'var(--atlas-3)','8% +']]}};
const bin=(k,v)=>IND[k].bins.findIndex(b=>v>=b[0]&&v<b[1]);
const colour=(k,v)=>IND[k].bins[bin(k,v)][2];
const has=(iso,k)=>C[iso]?.[k]&&Number.isFinite(C[iso][k].v);
let K='gdp',SEL='USA';
const names=Object.fromEntries(MAP_COUNTRIES.map(c=>[c.id,c.name]));names.SGP='Singapore';
for(const [i,c] of Object.entries(C))names[i]=c.name; // the app's own names win
const ranked=k=>Object.entries(C).filter(([i])=>has(i,k)).map(([i,c])=>({iso:i,name:c.name,...c[k]})).sort((a,b)=>b.v-a.v);
const median=a=>{const s=a.map(x=>x.v).sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const f2=v=>v.toFixed(2);

/* ---------- map ---------- */
const svg=$('#map'),world=$('#world');
let g='';for(let lon=-150;lon<=150;lon+=30)g+=`<line class="grat" x1="${(lon+180)/360*1000}" x2="${(lon+180)/360*1000}" y1="0" y2="500"/>`;
for(let lat=-60;lat<=60;lat+=30)g+=`<line class="grat" x1="0" x2="1000" y1="${(90-lat)/180*500}" y2="${(90-lat)/180*500}"/>`;
$('#grat').innerHTML=g;
buildOutlines();
const countries=$('#countries');
countries.replaceChildren(outlines);
outlines=null;
countries.insertAdjacentHTML('beforeend',`<circle class="sgp ctry" data-iso="SGP" cx="${(103.82+180)/360*1000}" cy="${(90-1.35)/180*500}" r="2.6"/>`);
const paths=Object.fromEntries($$('#countries [data-iso]').map(p=>[p.dataset.iso,p]));
// Static geometry only. Reassign the four ink layers from the current
// indicator on every change. The original paths remain the hit targets.
const layers=IND.gdp.bins.map(([, ,ink])=>{
 const p=document.createElementNS(svg.namespaceURI,'path');
 for(const [key,value] of Object.entries({stroke:ink,fill:'none','stroke-width':'1.48',
  'stroke-linecap':'round','stroke-dasharray':'.01 2.99','pointer-events':'none','aria-hidden':'true'}))
  p.setAttribute(key,value);
 return p;
});
countries.prepend(...layers);
const reading=$('.atlas-reading');
 const rail=document.createElement('section');
 rail.className='atlas-inspector';
 rail.innerHTML=`<select aria-label="Select economy"></select>
  <button type="button" class="atlas-focus"><strong></strong><small></small><em>Country profile</em></button>
  <div class="atlas-history"><div><span></span><b></b></div><div class="office-trace"></div></div>`;
 $('#headline').after(rail);
 const choose=rail.querySelector('select'),focus=rail.querySelector('button'),history=rail.querySelector('.atlas-history');
 focus.onclick=()=>reading.click();
 choose.onchange=()=>select(choose.value,true);
 function updateReading(){
  const item=C[SEL]?.[K];
  const value=has(SEL,K)?f2(item.v)+'%':'No reading';
  const period=has(SEL,K)?item.per+(item.stale?' · outdated':''):'';
  const name=names[SEL]||SEL;
  reading.textContent=name+' · '+IND[K].t+' · '+value+(period?' · '+period:'');
  choose.replaceChildren();
  if(!has(SEL,K))choose.add(new Option(name,SEL));
  for(const row of ranked(K).sort((a,b)=>a.name.localeCompare(b.name)))choose.add(new Option(row.name,row.iso));
  choose.value=SEL;
  focus.querySelector('strong').textContent=value;
  focus.querySelector('small').textContent=period;
  focus.setAttribute('aria-label',reading.textContent+' · Country profile');
  const h=item?.hist||[],freq=historyFrequency(item);
  history.hidden=h.length<2;
  if(history.hidden)return;
  const points=h.slice(-({Q:20,M:48,A:10}[freq]));
  const label=history.querySelector('span'),stat=history.querySelector('b');
  const caption=item.histUrl?'ADB · monthly closes':({Q:'Quarterly',M:'Monthly',A:'Annual'})[freq]+' history';
  const fmt=v=>f2(v)+'%';
  const plot=history.querySelector('.office-trace');
  plot.title=item.histSrc||item.src;
  trace(plot,points.map(([d,v])=>[perLabel(d,freq),v]),{
   name:name+' · '+IND[K].t+' · '+caption,format:fmt,step:K==='policy',
   stamps:points.map(([d])=>Date.parse(d)),
   read:p=>{
    setReading(label,p?p.date:caption);
    setReading(stat,p?p.text:fmt(points.at(-1)[1]));
   }
  });
 }
 reading.onclick=async()=>{
  if(document.fullscreenElement===svg.parentElement)await document.exitFullscreen();
  if(!svg.isConnected)return;
  const panel=$('#dossier');
  panel.tabIndex=-1;
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 };
function paint(){
  updateReading();
  const marks=layers.map(()=>'');
  for(const [iso,p] of Object.entries(paths)){
   const index=has(iso,K)?bin(K,C[iso][K].v):-1;
   p.classList.toggle('none',index<0);
   if(index<0){p.style.removeProperty('fill');p.style.removeProperty('fill-opacity');continue}
   p.style.fill=IND[K].bins[index][2];
   p.style.fillOpacity=iso==='SGP'?'1':'.78';
   if(iso==='SGP')continue;
   if(!dotRows.has(iso))dotRows.set(iso,atlasDotRows(p.getAttribute('d')));
   marks[index]+=dotRows.get(iso);
  }
  layers.forEach((p,i)=>p.setAttribute('d',marks[i]));
  $('#hatches').innerHTML=Object.keys(paths).filter(i=>has(i,K)&&C[i][K].stale).map(i=>{const p=paths[i];return p.tagName==='circle'?`<circle class="hatch" cx="${p.getAttribute('cx')}" cy="${p.getAttribute('cy')}" r="2.6"/>`:`<path class="hatch" d="${p.getAttribute('d')}"/>`}).join('');
}
// zoom & pan: transform on <g>, eased by CSS
let Z={s:1,x:0,y:0};
 // The viewBox stays in map units. A tall viewport has extra space above and below it.
 const fitAtlas=({width=svg.clientWidth,height=svg.clientHeight}={})=>{
  if(!width||!height)return;
  const s=Math.max(1,2*height/width);
  const b=paths[SEL]?.getBBox();
  const cx=b&&b.width<500?b.x+b.width/2:500;
  setZ({s,x:500-cx*s,y:250-250*s},false);
 };
 const full=$('#zfull');
 if(document.fullscreenEnabled&&svg.parentElement.requestFullscreen){
  full.hidden=false;
  full.onclick=async()=>{
   try{
    if(document.fullscreenElement===svg.parentElement)await document.exitFullscreen();
    else await svg.parentElement.requestFullscreen();
   }catch{full.hidden=true}
  };
  listen(document,'fullscreenchange',()=>{
   full.setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Expand map');
   fitAtlas();
  });
 }
const clampZ=z=>{const s=Math.min(8,Math.max(1,z.s));return{s,x:Math.min(0,Math.max(1000-1000*s,z.x)),y:Math.min(0,Math.max(500-500*s,z.y))}};
function setZ(z,anim=true){Z=clampZ(z);svg.classList.toggle('noanim',!anim);
  world.style.transform=`matrix(${Z.s},0,0,${Z.s},${Z.x},${Z.y})`}
const toMap=e=>{
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [p.x,p.y];
 };
function zoomAt(mx,my,f,anim=true){const s=Math.min(8,Math.max(1,Z.s*f));const k=s/Z.s;setZ({s,x:mx-(mx-Z.x)*k,y:my-(my-Z.y)*k},anim)}
svg.addEventListener('wheel',e=>{
  // A map this large must leave ordinary page scrolling available.
  if(!document.fullscreenElement&&!e.ctrlKey&&!e.metaKey)return;
  e.preventDefault();
  const [mx,my]=toMap(e);
  zoomAt(mx,my,Math.exp(-e.deltaY*0.0018),false);
},{passive:false});
let drag=null,moved=0;
// remember the country under the pointer at press; capture the pointer only once a real drag starts,
// otherwise pointerup is retargeted to the <svg> and the click is lost
svg.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,z:{...Z},iso:e.target.closest?.('[data-iso]')?.dataset.iso,id:e.pointerId,cap:false};moved=0});
svg.addEventListener('pointermove',e=>{
  if(drag){const scale=svg.getScreenCTM().a,dx=(e.clientX-drag.x)/scale,dy=(e.clientY-drag.y)/scale;moved=Math.max(moved,Math.abs(dx)+Math.abs(dy));
    if(moved>3){if(!drag.cap){svg.setPointerCapture(drag.id);drag.cap=true}svg.classList.add('drag');setZ({s:drag.z.s,x:drag.z.x+dx,y:drag.z.y+dy},false)}}
  tipMove(e)});
svg.addEventListener('pointerup',e=>{svg.classList.remove('drag');const d=drag;drag=null;if(d&&moved<=3&&d.iso)select(d.iso,true)});
svg.addEventListener('pointercancel',()=>{svg.classList.remove('drag');drag=null});
svg.addEventListener('pointerleave',()=>{$('#tip').style.opacity=0});
$('#zin').onclick=()=>zoomAt(500,250,1.6);$('#zout').onclick=()=>zoomAt(500,250,1/1.6);$('#zreset').onclick=()=>setZ({s:1,x:0,y:0});
listen(window,'keydown',e=>{if(e.key==='Escape')setZ({s:1,x:0,y:0})});
function focusCountry(iso){const p=paths[iso];if(!p)return;let b=p.getBBox();
  if(b.width>500){setZ({s:1,x:0,y:0});return} // spans the antimeridian or very large: show the world
  const s=Math.min(5,Math.max(1.4,Math.min(1000/(b.width*2.6),500/(b.height*2.6))));
  setZ({s,x:500-(b.x+b.width/2)*s,y:250-(b.y+b.height/2)*s})}
// tooltip (rAF throttled)
let tipReq=null;
function tipMove(e){if(tipReq)return;tipReq=requestAnimationFrame(()=>{tipReq=null;const t=$('#tip'),iso=e.target.closest?.('[data-iso]')?.dataset.iso;
  if(!svg.matches(':hover')||!iso||drag&&moved>3){t.style.opacity=0;return}
  const c=C[iso],k=c?.[K];t.innerHTML=`<b>${names[iso]||iso}</b>`+(k&&Number.isFinite(k.v)?`<span class="v">${f2(k.v)}%</span> <span class="src">${IND[K].t.toLowerCase()} · ${k.per}${k.stale?' · outdated':''}</span>`:`<span class="src">no connected ${IND[K].t.toLowerCase()} series</span>`);
  const card=$('.mapcard').getBoundingClientRect();let x=e.clientX-card.left+14,y=e.clientY-card.top+14;if(x+t.offsetWidth>card.width-8)x-=t.offsetWidth+28;
  x=Math.max(6,x);y=Math.max(6,Math.min(y,card.height-t.offsetHeight-6));
  t.style.transform=`translate(${x}px,${y}px)`;t.style.opacity=1})}

/* ---------- headline, legend, schedule ---------- */
function headline(){
  const all=ranked(K),{current:R,left}=comparableReadings(all),n=R.length;
  $('#headline').textContent=IND[K].t;
  const dek=$('#dek');
  dek.replaceChildren();
  if(!n){dek.textContent='Unavailable';return legend()}
  const top=R[0],low=R.at(-1);
  const readings=[
    ['Median · '+IND[K].t,f2(median(R))+'%',n+' economies'],
    ['Highest · '+IND[K].t,f2(top.v)+'%',top.name+' · '+top.per],
    ['Lowest · '+IND[K].t,f2(low.v)+'%',low.name+' · '+low.per]
  ];
  for(const [label,value,period] of readings){
    const item=document.createElement('div');
    item.innerHTML='<small></small><b></b><span></span>';
    item.children[0].textContent=label;
    item.children[1].textContent=value;
    item.children[2].textContent=period;
    dek.append(item);
  }
  const note=document.createElement('details');
  note.className='atlas-method';
  const summary=document.createElement('summary');
  summary.textContent=`${IND[K].u} · ${n} current readings · ${left.length} excluded`;
  note.append(summary);
  const info=document.createElement('p');
  info.textContent='Periods differ by economy. Annual and outdated readings stay on the map but are excluded from this summary.'+
    (left.length?' Excluded economies — '+left.map(r=>r.name).join(', ')+'.':'');
  note.append(info);
  const periods=document.createElement('p');
  periods.textContent=R.map(r=>r.name+' · '+r.per).join(' / ');
  note.append(periods);
  dek.append(note);
  legend();
}
function legend(){
  $('#legend').innerHTML=IND[K].bins.map(b=>`<span><i class="sw" data-css="background:${b[2]}"></i>${b[3]}</span>`).join('')+`<span><i class="sw hatch"></i>Outdated</span><span><i class="sw" data-css="background:var(--land)"></i>Unavailable</span>`;
}
let rankedOnce=false;
function schedule(){
  rankedOnce=true;
  const R=ranked(K),q=$('#find').value.trim().toLowerCase(),lo=Math.min(0,...R.map(r=>r.v)),hi=Math.max(...R.map(r=>r.v));
  $('#schedk').textContent=`Schedule · ${R.length} economies · ${IND[K].t.toLowerCase()}`;
  $('#rows').innerHTML=R.map((r,i)=>q&&!r.name.toLowerCase().includes(q)?'':`<div class="row ${r.iso===SEL?'sel':''}" data-iso="${r.iso}"><span class="rk">${i+1}</span><span class="nm">${r.name}</span><span class="vl ${r.v<0?'dn':''}">${f2(r.v)}</span><span class="bar"><i class="${r.stale?'h':''}" data-css="left:${(Math.min(0,r.v)-lo)/(hi-lo)*100}%;width:${Math.max(1.5,Math.abs(r.v)/(hi-lo)*100)}%;background:${colour(K,r.v)}"></i></span></div>`).join('');
  $$('#rows .row').forEach(el=>el.onclick=()=>{select(el.dataset.iso,true);reading.click()});
}

/* ---------- dossier ---------- */
function historyFrequency(item){return ['Q','A'].includes(item?.f)?item.f:'M'}
function perLabel(d,freq){
 if(freq==='A')return d.slice(0,4);
 if(freq==='Q'&&/^\d{4}-\d{2}$/.test(d))return d.slice(0,4)+'-Q'+Math.ceil(+d.slice(5,7)/3);
 return d;
}
function chart(id,k,ind){
  const h=ind.hist||[];if(h.length<2)return `<div class="src">No history series in the snapshot.</div>`;
  const source=ind.histUrl?'<div class="src">ADB monthly closes · through '+h.at(-1)[0]+'</div>':'';
  return source+`<svg class="spark" id="sp-${id}" data-k="${k}"></svg><div class="ro" id="ro-${id}"></div>`;
}
function drawChart(el,ind,width){
  const h=ind.hist,W=Math.max(240,width),H=88,L=2,R=W-44,T=8,B=H-16;el.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const latestNewer=!ind.histUrl&&ind.per&&Number.isFinite(ind.v)&&(ind.per.slice(0,7).replace(/-Q(\d)/,(m,q)=>'-'+String((q-1)*3+1).padStart(2,'0'))>h.at(-1)[0]);
  const vals=h.map(p=>p[1]).concat(latestNewer?[ind.v]:[]),mn=Math.min(...vals,0>Math.min(...vals)?0:Infinity),mx=Math.max(...vals),pad=(mx-mn)*.1||1,lo=mn-pad,hi=mx+pad;
  const n=h.length+(latestNewer?1:0),X=i=>L+(R-L)*i/(n-1),Y=v=>B-(B-T)*(v-lo)/(hi-lo);
  const d=h.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
  let s=`<path class="a" d="${d} L${X(h.length-1)} ${B} L${X(0)} ${B}Z"/>`;
  if(lo<0&&hi>0)s+=`<line class="z" x1="${L}" x2="${R}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  s+=`<path class="l" d="${d}"/>`;
  s+=`<text x="${R+6}" y="${Y(mx)+3}">${f2(mx)}</text><text x="${R+6}" y="${Y(Math.min(...vals))+3}">${f2(Math.min(...vals))}</text>`;
  s+=`<text x="${L}" y="${H-2}">${h[0][0].slice(0,4)}</text><text x="${R}" y="${H-2}" text-anchor="end">${(latestNewer?ind.per:h.at(-1)[0]).slice(0,7)}</text>`;
  const lx=X(n-1),ly=Y(vals.at(-1));
  if(latestNewer)s+=`<line class="j" x1="${X(h.length-1)}" y1="${Y(h.at(-1)[1])}" x2="${lx}" y2="${ly}"/>`;
  s+=`<circle cx="${lx}" cy="${ly}" r="3.6" fill="var(--focus)"/>`;
  s+=`<line class="xh" y1="${T}" y2="${B}"/>`;el.innerHTML=s;
  const xh=el.querySelector('.xh'),ro=document.getElementById(el.id.replace('sp-','ro-'));
  el.onpointermove=e=>{const r=el.getBoundingClientRect(),i=Math.round(Math.min(1,Math.max(0,((e.clientX-r.left)/r.width*W-L)/(R-L)))*(n-1));
    xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.style.opacity=.45;
    ro.innerHTML=i<h.length?`${perLabel(h[i][0],ind.histFreq)} · <b>${f2(h[i][1])}%</b>`:`${ind.per} · <b>${f2(ind.v)}%</b> (latest)`};
  el.onpointerleave=()=>{xh.style.opacity=0;ro.textContent=''};
}
function dossier(iso){
  chartSize.disconnect();
  const c=C[iso],nm=names[iso]||iso,el=$('#dossier');
  if(!c){el.innerHTML=`<div class="kicker">Dossier · ${iso}</div><h2>${nm}</h2><p class="empty">No connected macro series for ${nm} in the Office snapshot. The map shows it for geography only.</p>`;return}
  const avail=['gdp','cpi','policy','yield'].filter(k=>has(iso,k));
  let html=`<div class="kicker">Economy · ${iso} · ${avail.length} of 4 indicators</div><h2>${nm}</h2>`;
  for(const k of ['gdp','cpi','policy','yield']){
    const ind=c[k];
    if(!has(iso,k)){html+=`<div class="ind none"><div class="ind-head"><span class="t">${IND[k].t}</span></div><div class="ind-val"><b>No connected series</b></div></div>`;continue}
    const R=ranked(k),rk=R.findIndex(r=>r.iso===iso)+1,med=median(R),diff=ind.v-med;
    ind.histFreq=historyFrequency(ind);
    html+=`<div class="ind"><div class="ind-head"><span class="t">${IND[k].t}</span><span class="rank">rank ${rk} of ${R.length} · ${diff>=0?'+':'−'}${f2(Math.abs(diff))} pp vs median ${f2(med)}%</span></div>
      <div class="ind-val"><b class="num ${k==='gdp'&&ind.v<0?'dn':''}">${f2(ind.v)}%</b><span>${IND[k].u} · ${ind.per}${ind.f==='A'?' (annual)':''}${ind.stale?' · <span class="stale">outdated</span>':''}</span></div>${chart(iso+k,k,ind)}</div>`;
  }
  if(c.wdi){const W=c.wdi,cell=(t,o,u)=>o?`<div><small>${t}</small><strong>${o.v}${u}</strong> <em>${o.year}</em></div>`:'';
    html+=`<div class="wdi">${cell('Unemployment',W.unemployment,'%')}${cell('Current account',W.currentAccount,'% GDP')}${cell('Reserves',W.reserves,' bn USD')}</div>`}
  if(avail.length||c.wdi){
    const methods=avail.map(k=>{
      const ind=c[k],h=ind.hist||[];
      const history=h.length>1?`. History from ${ind.histSrc} (${ind.histId}), ${h.length} observations since ${h[0][0]}`:'';
      const origin=ind.histUrl==='https://asianbondsonline.adb.org/market-watch/'?' · <a href="'+ind.histUrl+'" rel="noopener noreferrer" target="_blank">Market Watch</a>':'';
      return `<p><b>${IND[k].t}</b> ${ind.src}${history}${origin}</p>`;
    });
    if(c.wdi)methods.push('<p>Annual structural data from World Bank WDI</p>');
    html+=`<details class="lh-about"><summary>Methodology</summary>${methods.join('')}</details>`;
  }
  if(window.cycleChip)html+=window.cycleChip(iso);
  el.innerHTML=html;
  // Draw at the measured width after layout, including when a hidden dossier opens.
  for(const chart of el.querySelectorAll('svg.spark'))chartSize.observe(chart);
}

// Fit before the sparkline writes invalidate layout. Only the initial size
// should reposition the camera, so manual zoom survives dossier changes.
const initialFit=new ResizeObserver(([entry])=>{
  if(!svg.isConnected)return initialFit.disconnect();
  if(!entry.contentRect.width||!entry.contentRect.height)return;
  initialFit.disconnect();
  fitAtlas(entry.contentRect);
});
initialFit.observe(svg);
const chartSize=new ResizeObserver(entries=>{
  for(const {target,contentRect} of entries){
    if(target.isConnected&&contentRect.width>0)drawChart(target,C[SEL][target.dataset.k],Math.round(contentRect.width));
  }
});

// Separate outline preserves the indicator colour, stale hatching and pointer target.
const contour=document.createElementNS(svg.namespaceURI,'g');
contour.setAttribute('class','lh-contour');
contour.setAttribute('aria-hidden','true');
world.append(contour);
function select(iso,focus){
  $('#dossier').classList.toggle('cc-reveal',focus&&iso!==SEL);
  SEL=iso;for(const [i,p] of Object.entries(paths))p.classList.toggle('sel',i===iso);
  const outline=paths[iso]?.cloneNode(false);
  contour.replaceChildren();
  if(outline){
   for(const attr of ['style','class','data-iso','id'])outline.removeAttribute(attr);
   outline.setAttribute('pathLength','1');
   contour.append(outline);
  }
  svg.classList.add('dim');$$('#rows .row').forEach(r=>r.classList.toggle('sel',r.dataset.iso===iso));
  if(focus)focusCountry(iso);
  dossier(iso);
  if(window.setCycle)window.setCycle(iso);
  updateReading();
}
window.selectEconomy=select;
function setK(k,initial=false){K=k;$$('#indseg button').forEach(b=>{b.classList.toggle('on',b.dataset.i===k);b.setAttribute('aria-pressed',String(b.dataset.i===k))});paint();headline();if(!initial)schedule()}
$$('#indseg button').forEach(b=>b.onclick=()=>setK(b.dataset.i));
$('#find').oninput=schedule;
function redrawDossier(){
  $('#dossier').classList.remove('cc-reveal');
  dossier(SEL);
}
const themeWatch=new MutationObserver(()=>{if(!svg.isConnected){themeWatch.disconnect();return}if(SEL)redrawDossier()});themeWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});


const small=matchMedia('(max-width:1100px)');
 listen(small,'change',fitAtlas);
 listen(matchMedia('(max-width:700px)'),'change',fitAtlas);
 setK('gdp',true);
// in the Office the URL hash is the route; a country is chosen on the map, the schedule or the comparison table
select('USA',false);
return ()=>{if(!rankedOnce)schedule()};
}
