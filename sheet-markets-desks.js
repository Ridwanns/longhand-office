import {liveStrip,instrument} from './office-live.js';
import {chartKeys} from './office-inspect.js';
import {mountSourceSearch} from './sheet-host.js';
import {mountTape} from './market-stream.js';
import {watchSourcePrice} from './native-prices.js';
import {compare} from './discovery-math.js';

// Index levels and the VIX have different units. Compare only changes from
// the first *common* close, using the same clock as the Deep Analysis view.
export function indexChanges(left,right,range){
 const months={'1M':1,'3M':3,'6M':6,'1Y':12,'3Y':36,'5Y':60,'10Y':120,'20Y':240,All:1200}[range];
 if(!months||!left||!right||left.key===right.key)return [];
 const key=months<=36?'d':'w';
 if(![left,right].every(source=>Array.isArray(source[key])))return [];
 return compare([left[key],right[key]],months).map(([date,a,b],i)=>i?[date,a-100,b-100]:[date,0,0]);
}
// Sheet 03 Markets: every desk, rendered from the published sheet data. Ported from design/preview/markets.js.
// The watchlist chosen here only selects which instruments this sheet shows; it is kept in this browser.
// Sheet 03 Markets — every desk of the original Office Markets page, rendered from window.MARKETS.
export function mountMarketsDesks(dataBase,listen,onStop){
const K=window.MARKETS;if(!K)return;
// A sheet can finish layout after a view switch, even without a window resize.
// Observe the stable panel around each chart so replacing an instrument cannot
// retain its detached plot. Redraw only when its visible geometry actually changed.
const plots=[];
function fitPlot(panel,selector,render){
 const resize=()=>{
  if(!panel.isConnected||panel.closest('.view-off'))return;
  const svg=panel.querySelector(selector);
  if(!svg||!svg.clientWidth||!svg.clientHeight)return;
  const box=svg.viewBox.baseVal;
  if(box.width!==svg.clientWidth||box.height!==svg.clientHeight)render();
 };
 plots.push(resize);
 if(!window.ResizeObserver||!onStop){listen(window,'resize',resize);return;}
 const observer=new ResizeObserver(resize);
 observer.observe(panel);
 onStop(()=>observer.disconnect());
}
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sept','Oct','Nov','Dec'];
const dl=d=>!d?'Unavailable':`${+d.slice(8,10)} ${MON[+d.slice(5,7)-1]} ${d.slice(0,4)}`;
const nf=(v,dec)=>v==null||!Number.isFinite(v)?'Unavailable':v.toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec});
const dec=v=>Math.abs(v)>=1000?0:Math.abs(v)>=100?2:Math.abs(v)>=1?2:4;
const pc=v=>!Number.isFinite(v)?'Unavailable':(v>=0?'+':'−')+Math.abs(v).toFixed(2)+'%';
const cache={};
async function load(file){if(!cache[file])cache[file]=fetch(new URL(file,dataBase),{credentials:'omit',cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Instrument history unavailable');return r.json()});return cache[file]}

/* ---------- shared chart: line + optional volume, crosshair readout ---------- */
function chart(svg,pts,o={}){
  const W=svg.clientWidth||svg.parentElement.clientWidth,H=svg.clientHeight||o.h||300,L=4,R=W-58,T=12,VB=o.vol?H-64:H-22,B=VB;
  if(!W)return;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  svg.onpointermove=svg.onpointerleave=null;
  if(o.ro&&$(o.ro))$(o.ro).textContent='';
  pts=(pts||[]).filter(p=>Number.isFinite(p[1]));
  if(pts.length<2){svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" class="t">${pts.length?'Only one observation is published for this series':'Unavailable'}</text>`;return}
  const v=pts.map(p=>p[1]).filter(Number.isFinite);
  const extent=o.pair?v.concat(pts.map(p=>p[2])):v;
  const mn=Math.min(...extent),mx=Math.max(...extent),pad=(mx-mn)*.08||Math.abs(mx)*.02||1,lo=mn-pad,hi=mx+pad;
  const X=i=>L+(R-L)*(pts.length===1?.5:i/(pts.length-1)),Y=x=>B-(B-T)*(x-lo)/(hi-lo);
  let s='';for(let k=0;k<=4;k++){const y=lo+(hi-lo)*k/4;s+=`<line class="g" x1="${L}" x2="${R}" y1="${Y(y)}" y2="${Y(y)}"/><text x="${R+8}" y="${Y(y)+3}">${o.pair?nf(y,1)+'%':nf(y,o.yield?2:dec(y))+(o.yield?'%':'')}</text>`}
  const ticks=Math.min(pts.length,7,Math.max(2,Math.floor((R-L)/78)));
  const elapsed=(Date.parse(pts.at(-1)[0])-Date.parse(pts[0][0]))/864e5;
  for(let k=0;k<ticks;k++){
    const i=Math.round((pts.length-1)*k/(ticks-1)),date=pts[i][0],month=MON[+date.slice(5,7)-1];
    const label=elapsed<210?+date.slice(8,10)+' '+month:elapsed>366*ticks?date.slice(0,4):month+' '+date.slice(2,4);
    s+=`<text x="${X(i)}" y="${H-4}" text-anchor="${!k?'start':k===ticks-1?'end':'middle'}">${label}</text>`;
  }
  const up=v.at(-1)>=v[0],d=pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
  if(o.pair){
   const second=pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(p[2]).toFixed(1)).join('');
   s+=`<path class="l ix-primary" d="${d}"/><path class="l ix-peer" d="${second}"/>`;
  }else s+=`<path class="a ${up?'up':'dn'}" d="${d} L${X(pts.length-1)} ${B} L${X(0)} ${B}Z"/><path class="l ${up?'up':'dn'}" d="${d}"/>`;
  if(o.ref)for(const r of o.ref)if(r[1]>=lo&&r[1]<=hi)s+=`<line class="ref" x1="${L}" x2="${R}" y1="${Y(r[1])}" y2="${Y(r[1])}"/><text class="reft" x="${L+4}" y="${Y(r[1])-4}">${esc(r[0])} ${nf(r[1],dec(r[1]))}</text>`;
  if(o.vol){const vv=pts.map(p=>p[3]||0),vm=Math.max(...vv)||1,bw=Math.max(1,(R-L)/pts.length*.7);
    s+=`<line class="g" x1="${L}" x2="${R}" y1="${H-22}" y2="${H-22}"/>`+pts.map((p,i)=>p[3]?`<rect class="vol" x="${X(i)-bw/2}" y="${H-22-(p[3]/vm)*36}" width="${bw}" height="${(p[3]/vm)*36}"/>`:'').join('')+`<text x="${R+8}" y="${H-52}">vol</text>`}
  s+=`<circle class="last" cx="${X(pts.length-1)}" cy="${Y(v.at(-1))}" r="3.6"/><line class="xh" y1="${T}" y2="${H-22}"/><circle class="xd" r="4"/>`;
  svg.innerHTML=s;
  const xh=svg.querySelector('.xh'),xd=svg.querySelector('.xd'),ro=o.ro&&$(o.ro);
  if(o.pair){
   const [a,b]=o.pair,slider=o.slider;
   const inspect=i=>{
    const [date,left,right]=pts[i];
    xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.style.opacity=.5;
    xd.setAttribute('cx',X(i));xd.setAttribute('cy',Y(left));xd.style.opacity=1;
    slider.value=i;
    const gap=left-right;
    ro.innerHTML=`<time>${dl(date)}</time> <b>${esc(a)} ${pc(left)}</b> <b>${esc(b)} ${pc(right)}</b> <span>Gap ${gap>0?'+':''}${nf(gap,2)} pp</span>`;
    slider.setAttribute('aria-valuetext',ro.textContent);
   };
   slider.max=pts.length-1;
   slider.oninput=()=>inspect(Number(slider.value));
   svg.onpointermove=e=>{
    const box=svg.getBoundingClientRect();
    const t=((e.clientX-box.left)*W/box.width-L)/(R-L);
    inspect(Math.round(Math.min(1,Math.max(0,t))*(pts.length-1)));
   };
   inspect(pts.length-1);
   return;
  }
  const choose=chartKeys(svg,pts.length,i=>{
    const p=pts[i];
    xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.style.opacity=.5;xd.setAttribute('cx',X(i));xd.setAttribute('cy',Y(p[1]));xd.style.opacity=1;
    if(ro&&o.yield){
      const bp=Math.round((p[1]-pts[0][1])*100);
      ro.textContent=`${dl(p[0])} · Yield ${nf(p[1],2)}% · ${bp>0?'+':''}${bp} bp vs first in range`;
    }else if(ro)ro.innerHTML=`<b>${dl(p[0])}</b> · close <b>${nf(p[1],dec(p[1]))}</b>${p[2]!=null&&o.raw?` · raw <b>${nf(p[2],dec(p[2]))}</b>`:''}${p[3]?` · volume <b>${nf(p[3],0)}</b>`:''} · vs first in range <b>${pc((p[1]/pts[0][1]-1)*100)}</b>`;
    return ro?.textContent||dl(p[0])+' · '+p[1];
  },o.yield?'Inspect yield history':'Inspect market history');
  svg.onpointerdown=svg.onpointermove=e=>{
   const r=svg.getBoundingClientRect();
   choose(Math.round(Math.min(1,Math.max(0,((e.clientX-r.left)/r.width*W-L)/(R-L)))*(pts.length-1)));
  };
  svg.onblur=svg.onpointerleave=()=>{if(document.activeElement!==svg){xh.style.opacity=0;xd.style.opacity=0;if(ro)ro.textContent=''}};
}
const RANGES=[['1M',31],['3M',92],['6M',183],['1Y',366],['3Y',1096],['5Y',1827],['10Y',3653],['20Y',7305],['All',1e6]];
function pick(data,range,freq){
  const days=RANGES.find(r=>r[0]===range)[1],useDaily=freq==='Daily'&&days<=1096&&data.d?.length;
  let pts=useDaily?data.d:(data.w||[]);
  if(freq==='Monthly'){if(data.m?.length)pts=data.m;else{const m=new Map();for(const p of pts)m.set(p[0].slice(0,7),p);pts=[...m.values()]}}
  if(days<1e6&&pts.length){const cut=new Date(new Date(pts.at(-1)[0]+'T00:00:00Z')-days*864e5).toISOString().slice(0,10);pts=pts.filter(p=>p[0]>=cut)}
  return {pts,days,frequency:freq==='Daily'&&!useDaily?'Weekly':freq,note:freq==='Daily'&&!useDaily?'Weekly points shown for available coverage.':''};
}
function spark(vals){if(!vals||vals.length<2||!vals.every(Number.isFinite))return '<span class="src">Unavailable</span>';const W=120,H=28,mn=Math.min(...vals),mx=Math.max(...vals),sp=mx-mn||1,X=i=>2+(W-4)*i/(vals.length-1),Y=v=>H-3-(H-6)*(v-mn)/sp;
  return `<svg class="spk ${vals.at(-1)>=vals[0]?'up':'dn'}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${vals.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join('')}"/></svg>`}
const rangeBar=x=>{if(![x.last,x.hi52,x.lo52].every(Number.isFinite))return '<span>Unavailable</span>';
  if(x.hi52===x.lo52)return `<span>${nf(x.lo52,dec(x.lo52))}</span>`;
  const p=(x.last-x.lo52)/(x.hi52-x.lo52)*100;return `<span class="r52"><span class="trk"><i data-css="left:calc(${p.toFixed(1)}% - 1px)"></i></span><small><span>${nf(x.lo52,dec(x.lo52))}</span><span>${nf(x.hi52,dec(x.hi52))}</span></small></span>`};

/* ---------- desk: watchlist + instrument panel ---------- */
function desk(id,cfg){
  const host=$('#'+id+' .panel');if(!host)return;
  let redraw,request=0;
  let list=cfg.items.slice(),sel=list[0]?.sym,range='1Y',freq='Daily',basis='adj',group='All';
  let S=null;try{S=JSON.parse(localStorage.getItem('lh-watch-'+id)||'null')}catch(e){}if(S&&Array.isArray(S))list=cfg.items.filter(x=>S.includes(x.sym));if(!S&&cfg.defaults)list=cfg.items.filter(x=>cfg.defaults.includes(x.sym));if(!list.length)list=cfg.items.slice();sel=list[0]?.sym;
  const save=()=>{try{localStorage.setItem('lh-watch-'+id,JSON.stringify(list.map(x=>x.sym)))}catch(e){}};
  host.innerHTML=`<div class="sec-head"><div><div class="kicker">${esc(cfg.kicker)}</div><h2>${esc(cfg.title)}</h2><p>${esc(cfg.lede)}</p></div>
    <div class="tools-r">${cfg.groups?`<div class="seg" data-g>${['All',...cfg.groups].map(g=>`<button data-v="${g}" class="${g==='All'?'on':''}">${g==='All'?'All groups':g}</button>`).join('')}</div>`:''}</div></div>
    <div class="desk"><aside class="wl cc-panel"><div class="wl-head"><span class="kicker">Watchlist · <span data-n></span></span>${cfg.addable?`<form class="add" data-add><input placeholder="Add ticker" aria-label="Add ticker" list="${id}-dl"><datalist id="${id}-dl">${cfg.universe.map(x=>`<option value="${esc(x.sym)}">${esc(x.name)}</option>`).join('')}</datalist><button>Add</button></form>`:''}</div>
      <div class="wl-rows" data-rows></div>${cfg.addable?`<div class="wl-foot"><button class="link" data-reset>Reset list</button><span class="src">${esc(cfg.addNote)}</span></div>`:''}</aside>
      <section class="inst cc-panel" data-inst aria-live="polite"></section></div>`;
  fitPlot(host.querySelector('[data-inst]'),'[data-c]',()=>redraw?.());
  const rows=host.querySelector('[data-rows]');
  function drawList(){
    const shown=list.filter(x=>group==='All'||x.group===group);host.querySelector('[data-n]').textContent=`${shown.length} instrument${shown.length===1?'':'s'}`;
    rows.innerHTML=shown.map(x=>`<div class="wr ${x.sym===sel?'sel':''}" data-s="${esc(x.sym)}" tabindex="0" role="button" aria-pressed="${x.sym===sel}">
      <span class="wn"><b>${esc(x.name)}</b><small>${esc(x.sym)}${x.group?' · '+esc(x.group):''} · ${dl(x.date)}</small></span>${spark(x.spark)}
      <span class="wv"><b class="num">${nf(x.last,dec(x.last))}</b><small class="${x.d1>=0?'up':'dn'}">${pc(x.d1)}</small></span>${cfg.addable?`<button class="x" data-x="${esc(x.sym)}" aria-label="Remove ${esc(x.sym)}">×</button>`:''}</div>`).join('')||`<div class="src" data-css="padding:12px 0">No instruments in this group.</div>`;
    rows.querySelectorAll('.wr').forEach(r=>{r.onclick=e=>{if(e.target.closest('.x'))return;sel=r.dataset.s;drawList();drawInst()};r.onkeydown=e=>{if(e.key==='Enter')r.click()}});
    rows.querySelectorAll('.x').forEach(b=>b.onclick=()=>{list=list.filter(x=>x.sym!==b.dataset.x);if(sel===b.dataset.x)sel=list[0]?.sym;save();drawList();drawInst()});
  }
  let feed;
  onStop(()=>feed?.abort());
  async function drawInst(){
    feed?.abort();
    const current=++request;redraw=null;
    const x=cfg.items.find(i=>i.sym===sel),el=host.querySelector('[data-inst]');if(!x){el.innerHTML='<p class="src">Select an instrument.</p>';return}
    el.innerHTML=`<div class="ih"><div><div class="kicker">${esc(x.sym)}${x.exchange?' · '+esc(x.exchange):''} · ${esc(x.unit||'')}</div><h3>${esc(x.name)}</h3></div>
        <div class="ip"><b class="num">${nf(x.last,dec(x.last))}</b><span class="${x.d1>=0?'up':'dn'}">${pc(x.d1)}</span><small>Close ${dl(x.date)} · not real time</small></div></div>
      <div class="source-strip" data-latest></div><div class="stats">${[['1 month',pc(x.m1)],['3 months',pc(x.m3)],['1 year',pc(x.y1)],['52-week range',rangeBar(x)]].map(([k,v])=>`<div><small>${k}</small>${typeof v==='string'&&v.startsWith('<')?v:`<b class="num">${v}</b>`}</div>`).join('')}</div>
      ${cfg.actions?`<div class="acts"><a href="#quant/section/ticker" class="act">Research this instrument</a><a href="#quant" class="act">Run models</a><a href="#quant/section/valuation" class="act">Use for valuation</a><span class="src">Opens in Research Lab</span></div>`:''}
      <div class="cbar"><div class="seg" data-r>${RANGES.map(([r])=>`<button data-v="${r}" class="${r===range?'on':''}">${r}</button>`).join('')}</div>
        <div class="seg" data-f>${['Daily','Weekly','Monthly'].map(f=>`<button data-v="${f}" class="${f===freq?'on':''}">${f}</button>`).join('')}</div>
        ${cfg.stock?`<div class="seg" data-b><button data-v="adj" class="${basis==='adj'?'on':''}">Adjusted</button><button data-v="raw" class="${basis==='raw'?'on':''}">Raw close</button></div>`:''}</div>
      <svg class="pc" data-c></svg><div class="ro" data-ro><span class="src">Point at the chart to inspect a close.</span></div>
      <details class="more"><summary>Exact chart values<small data-cnt></small></summary><div class="obswrap" data-obs></div></details>
      <details class="more"><summary>Methodology</summary><div class="src" data-note></div><div data-dd class="dd"></div></details>`;
    el.querySelector('.ih').insertAdjacentHTML('afterend',`<div class="dx dx-row"><button type="button" data-connect="${esc(x.sym)}">Connections <kbd>C</kbd></button><a href="#market/compare" data-compare="${esc(x.sym)}">Deep Analysis</a></div>`);
    if(cfg.stock)mountTape(el,id,x.sym,el.querySelector('.stats'));
    else if(id==='bondetf'||id==='commodities'){
     const slot=document.createElement('div');
     slot.className='asset-feed';el.querySelector('.stats').after(slot);
     const spec=id==='bondetf'?instrument('us',x.sym):instrument('future',x.sym,x);
     if(spec&&id==='bondetf')spec.category='bonds';
     feed=new AbortController();
     liveStrip(slot,feed.signal)(spec);
    }
    watchSourcePrice(el.querySelector('[data-latest]'),id==='bondetf'?'bonds':id,x.sym);
    let data;
    el.querySelectorAll('[data-r] button').forEach(b=>b.onclick=()=>{range=b.dataset.v;el.querySelectorAll('[data-r] button').forEach(z=>z.classList.toggle('on',z===b));plot()});
    el.querySelectorAll('[data-f] button').forEach(b=>b.onclick=()=>{freq=b.dataset.v;el.querySelectorAll('[data-f] button').forEach(z=>z.classList.toggle('on',z===b));plot()});
    el.querySelectorAll('[data-b] button').forEach(b=>b.onclick=()=>{basis=b.dataset.v;el.querySelectorAll('[data-b] button').forEach(z=>z.classList.toggle('on',z===b));plot()});
    data=await load(x.file).catch(()=>null);if(current!==request||sel!==x.sym||!host.isConnected)return;
    if(!data){el.querySelector('[data-ro]').textContent='Unavailable';return}
    function plot(){
      if(!data)return;
      let {pts,days,note,frequency}=pick(data,range,freq);
      if(cfg.stock&&basis==='raw')pts=pts.map(p=>[p[0],p[2],p[2],p[3]]).filter(p=>Number.isFinite(p[1]));
      redraw=()=>chart(el.querySelector('[data-c]'),pts,{ro:'#'+id+' [data-ro]',vol:cfg.stock&&pts.length&&pts[0].length>3,raw:cfg.stock&&basis==='adj',span:days,ref:[['52-wk high',x.hi52],['52-wk low',x.lo52]].filter(([,v])=>basis!=='raw'&&days<=366&&Number.isFinite(v))});
      redraw();
      el.querySelector('[data-note]').textContent=`${pts.length} ${frequency.toLowerCase()} observations · ${pts.length?dl(pts[0][0])+' → '+dl(pts.at(-1)[0]):''}${cfg.stock?` · ${basis==='adj'?'adjusted close (splits and dividends, retrieval vintage)':'raw close (excludes dividends; may show split jumps)'}`:''}${note?' · '+note:''}`;
      el.querySelector('[data-cnt]').textContent=pts.length+' rows';
      el.querySelector('[data-obs]').innerHTML=`<table class="obs"><thead><tr><th>Date</th><th>${cfg.stock?(basis==='raw'?'Raw close':'Adjusted close'):'Close'}</th>${cfg.stock?(basis==='adj'?'<th>Raw close</th>':'')+'<th>Volume</th>':''}</tr></thead><tbody>${pts.slice().reverse().map(p=>`<tr><td>${p[0]}</td><td>${nf(p[1],dec(p[1]))}</td>${cfg.stock&&basis==='adj'?`<td>${nf(p[2],dec(p[2]))}</td>`:''}${cfg.stock?`<td>${nf(p[3],0)}</td>`:''}</tr>`).join('')}</tbody></table>`;
    }
    plot();
    el.querySelector('[data-dd]').innerHTML=`<dl><dt>Provider</dt><dd>${esc(x.provider||'Yahoo Finance')}</dd><dt>Series</dt><dd>${esc(x.sym)} · ${esc(x.unit||'')}${x.currency?' · '+esc(x.currency):''}</dd>
      <dt>Coverage</dt><dd>${dl(x.first)} → ${dl(x.date)} · ${nf(x.n,0)} daily closes</dd>${x.retrieved?`<dt>Retrieved</dt><dd>${esc(x.retrieved.slice(0,16).replace('T',' '))} UTC</dd>`:''}
      ${x.snapshot?`<dt>Snapshot quote</dt><dd>${nf(x.snapshot.price,dec(x.snapshot.price))} · ${esc(x.snapshot.date)} · ${esc(x.snapshot.kind)}</dd>`:''}
      <dt>Quality</dt><dd>Best-effort public data. No guaranteed real-time entitlement. Adjusted closes are retrieval-vintage proxies.</dd></dl>
      <p class="src" data-css="margin-top:8px">Optional TradingView chart: in US stocks &amp; ETFs, where it loads a third-party widget only on request.</p>`;
  }
  host.querySelectorAll('[data-g] button').forEach(b=>b.onclick=()=>{group=b.dataset.v;host.querySelectorAll('[data-g] button').forEach(z=>z.classList.toggle('on',z===b));const vis=list.filter(x=>group==='All'||x.group===group);if(!vis.find(x=>x.sym===sel)){sel=vis[0]?.sym;drawInst()}drawList()});
  const form=host.querySelector('[data-add]');if(form)form.onsubmit=e=>{e.preventDefault();const v=form.querySelector('input').value.trim().toUpperCase();const it=cfg.items.find(x=>x.sym===v);const msg=host.querySelector('.wl-foot .src');
    if(!it){msg.textContent=`${v||'That ticker'} has no published history on this sheet. Available: ${cfg.items.map(x=>x.sym).join(', ')}.`;return}
    if(!list.find(x=>x.sym===v))list.push(it);sel=v;save();form.querySelector('input').value='';msg.textContent=cfg.addNote;drawList();drawInst()};
  const rs=host.querySelector('[data-reset]');if(rs)rs.onclick=()=>{list=cfg.items.filter(x=>cfg.defaults.includes(x.sym));sel=list[0]?.sym;save();drawList();drawInst()};
  drawList();drawInst();
  return {select(sym){if(!list.find(x=>x.sym===sym)){const it=cfg.items.find(x=>x.sym===sym);if(it)list.push(it)}sel=sym;drawList();drawInst()}};
}

/* ---------- 1. indices strip ---------- */
function indexStrip(items){
 const labels={'^JKSE':'IHSG','^GSPC':'S&P 500','^IXIC':'Nasdaq','^DJI':'Dow Jones','^VIX':'VIX'};
 return `<div class="ix-pulse" role="group" aria-label="Indices, last 30 sessions">${items.map((item,i)=>{
  const {sym,name,d1,date,last,spark:points}=item;
  const tone=d1>0?'up':d1<0?'dn':'flat';
  let line='';
  if(date&&points?.length>=2&&points.every(Number.isFinite)){
   const min=Math.min(...points),max=Math.max(...points);
   const path=points.map((n,j)=>(j?'L':'M')+(200*j/(points.length-1)).toFixed(2)+' '+(max===min?28:52-48*(n-min)/(max-min)).toFixed(2)).join('');
   line=`<svg aria-hidden="true" viewBox="0 0 200 60" preserveAspectRatio="none">
    <defs><linearGradient id="pulse-${i}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${path}L200 60H0Z" fill="url(#pulse-${i})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.55" vector-effect="non-scaling-stroke"/></svg>`;
  }
  return `<button type="button" data-pulse="${esc(sym)}" aria-pressed="${i===0}" title="${esc(name)} · 30 sessions">
   <span>${esc(labels[sym]||name)} <time>${esc(dl(date))}</time></span>
   <strong>${date?nf(last,2):'Unavailable'}</strong>
   <span class="ix-move ${tone}">${date?pc(d1):'—'}${line}</span></button>`;
 }).join('')}</div>`;
}
function indices(){
  const indices=K.indices.toSorted((a,b)=>Number(a.sym==='^JKSE')-Number(b.sym==='^JKSE'));
  const host=$('#indices .panel');
  host.innerHTML=`${indexStrip(indices)}<div class="cc-panel mk-schedule"><div class="sec-head"><div><div class="kicker">Daily closes</div><h2>Global indices</h2><p>Select a row to change the chart.</p></div></div>
    <div class="ix"><div class="ixr head"><span>Index</span><span>Last</span><span>1D</span><span>1M</span><span>1Y</span><span>52-week range</span><span>30 sessions</span></div>
    ${indices.map(x=>`<div class="ixr" data-s="${esc(x.sym)}" tabindex="0" role="button"><span class="wn"><b>${esc(x.name)}</b><small>${esc(x.sym)} · ${esc(x.unit||'')} · ${dl(x.date)}</small></span><b class="num">${nf(x.last,dec(x.last))}</b><span class="num ${x.d1>=0?'up':'dn'}">${pc(x.d1)}</span><span class="num ${x.m1>=0?'up':'dn'}">${pc(x.m1)}</span><span class="num ${x.y1>=0?'up':'dn'}">${pc(x.y1)}</span>${rangeBar(x)}${spark(x.spark)}</div>`).join('')}</div>
    </div><div class="ixchart cc-panel"><div class="ih"><div><div class="kicker" data-ixk></div><h3 data-ixn></h3></div><div class="mk-close" data-ix-close></div><div class="seg" data-ixr>${RANGES.map(([r])=>`<button data-v="${r}" class="${r==='1Y'?'on':''}">${r}</button>`).join('')}</div></div><div class="source-strip" data-latest></div><svg class="pc" id="ixc"></svg><div class="ro" id="ixro"></div><p class="mk-range-note" data-index-range></p></div>`;
  const plot=host.querySelector('#ixc');
  plot.insertAdjacentHTML('beforebegin',`<div class="ix-controls"><label>Compare with <select><option value="">None</option>${K.indices.map(x=>`<option value="${esc(x.sym)}">${esc(x.name)}</option>`).join('')}</select></label>
    <a href="#market/compare">Deep Analysis</a></div>`);
  plot.insertAdjacentHTML('afterend','<input class="ix-scrub" type="range" min="0" aria-label="Inspect shared session" hidden>');
  const choice=host.querySelector('.ix-controls select'),slider=host.querySelector('.ix-scrub');
  let cur=indices[0],range='1Y',request=0;
  const quotes=document.createElement('div'),sourceLife=new AbortController();
  quotes.className='asset-feed';
  host.querySelector('[data-latest]').after(quotes);
  const stream=liveStrip(quotes,sourceLife.signal);
  onStop(()=>sourceLife.abort());
  const draw=async()=>{
    if(!cur){host.querySelector('[data-ixn]').textContent='Unavailable';return}
    const selected=cur,own=++request;
    stream(instrument('index',selected.sym,selected));
    if(choice.value===selected.sym)choice.value='';
    for(const opt of choice.options)opt.disabled=opt.value===selected.sym;
    const other=K.indices.find(x=>x.sym===choice.value);
    const latest=host.querySelector('[data-latest]');
    if(latest.dataset.symbol!==selected.sym){
     const slot=latest.cloneNode(false);latest.replaceWith(slot);slot.dataset.symbol=selected.sym;
     watchSourcePrice(slot,'macro',selected.sym);
    }
    const [d,peer]=await Promise.all([load(selected.file).catch(()=>null),other?load(other.file).catch(()=>null):null]);
    if(own!==request||!host.isConnected)return;
    host.querySelector('#ixro').textContent=d?'':'Unavailable';
    const svg=host.querySelector('#ixc');
    const result=host.querySelector('#ixro');
    slider.hidden=true;
    slider.oninput=null;
    result.classList.toggle('ix-difference',!!other);
    svg.replaceChildren();
    svg.onpointermove=svg.onpointerleave=null;
    host.querySelector('[data-ixn]').textContent=cur.name;
    host.querySelector('[data-ix-close]').innerHTML=cur.date
      ?`<b>${nf(cur.last,dec(cur.last))}</b><span class="${cur.d1>0?'up':cur.d1<0?'dn':''}">${pc(cur.d1)} · 1D</span>`
      :'Unavailable';
    host.querySelector('[data-index-range]').textContent=cur.date
      ?`1Y ${pc(cur.y1)} · 52W range ${nf(cur.lo52,dec(cur.lo52))}–${nf(cur.hi52,dec(cur.hi52))} · ${dl(cur.date)}`:'Unavailable';
    if(other){
     host.querySelector('[data-ix-close]').replaceChildren();
     host.querySelector('[data-ixn]').textContent='Change since first shared close';
     const rows=d?.key===selected.sym&&peer?.key===other.sym?indexChanges(d,peer,range):[];
     const note=host.querySelector('[data-index-range]');
     const title=host.querySelector('[data-ixk]');
     if(rows.length<2){
      title.textContent='Comparison unavailable';
      note.textContent='Two matching closing dates are required. Try a longer window or another index.';
      result.textContent='';
      return;
     }
     title.textContent=`${selected.sym} vs ${other.sym} · ${dl(rows[0][0])} → ${dl(rows.at(-1)[0])}`;
     note.textContent=`${rows.length} shared ${['5Y','10Y','20Y','All'].includes(range)?'weekly':'daily'} closes. Each index starts at 0% on the first shared date. Gap in percentage points.`;
     slider.hidden=false;
     chart(svg,rows,{ro:'#ixro',pair:[selected.sym,other.sym],slider,h:260});
     return;
    }
    const {pts,days}=d?pick(d,range,'Daily'):{pts:[]};
    host.querySelector('[data-ixk]').textContent=pts.length?`${cur.sym} · ${dl(pts[0][0])} → ${dl(pts.at(-1)[0])}`:'Unavailable';
    if(d)chart(svg,pts,{ro:'#ixro',span:days,h:260});
  };
  fitPlot(plot.parentElement,'#ixc',draw);
  choice.onchange=draw;
  function select(symbol){
   if(choice.value===symbol)choice.value=cur.sym;
   cur=K.indices.find(x=>x.sym===symbol);
   for(const row of host.querySelectorAll('.ixr[data-s]'))row.classList.toggle('sel',row.dataset.s===symbol);
   for(const button of host.querySelectorAll('[data-pulse]'))button.setAttribute('aria-pressed',String(button.dataset.pulse===symbol));
   draw();
  }
  host.querySelectorAll('[data-pulse]').forEach(button=>button.onclick=()=>select(button.dataset.pulse));
  host.querySelectorAll('.ixr[data-s]').forEach(r=>{
   r.onclick=()=>select(r.dataset.s);
   r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();r.click()}};
  });
  host.querySelectorAll('[data-ixr] button').forEach(b=>b.onclick=()=>{range=b.dataset.v;host.querySelectorAll('[data-ixr] button').forEach(z=>z.classList.toggle('on',z===b));draw()});
  host.querySelector('.ixr[data-s]')?.classList.add('sel');draw();
}

/* ---------- 4a. Treasury curve + yield history ---------- */
async function treasury(){
  const host=$('#bonds .panel.ust'),U=K.ust;
  host.innerHTML=`<div class="sec-head"><div><div class="kicker">Official data · daily observations</div><h2>US Treasury yield curve</h2><p>Par yields by maturity, ${dl(U.date)}, compared with one month and one year earlier. Separate from bond ETF prices.</p></div></div>
    <div class="ustg"><div><svg class="pc" id="curve" data-css="height:300px"></svg><div class="leg"><span><i class="k0"></i>${dl(U.date)}</span><span><i class="k1"></i>${dl(U.m1.date)}</span><span><i class="k2"></i>${dl(U.y1.date)}</span><span class="src">maturity axis: square root of years</span></div></div>
      <div class="mk-maturities"><table class="obs mt"><thead><tr><th>Maturity</th><th>${U.date}</th><th>1M ago</th><th>1Y ago</th><th>Δ 1Y (bp)</th></tr></thead><tbody>${U.latest.map(([m,,v])=>{const a=U.m1.pts.find(p=>p[0]===m)?.[2],b=U.y1.pts.find(p=>p[0]===m)?.[2];return `<tr><td>${m}</td><td><b>${v.toFixed(2)}</b></td><td>${a!=null?a.toFixed(2) :'Unavailable'}</td><td>${b!=null?b.toFixed(2) :'Unavailable'}</td><td class="${b!=null&&v-b>=0?'up':'dn'}">${b!=null?(Math.round((v-b)*100)===0?'0':(Math.round((v-b)*100)>0?'+':'−')+Math.abs(Math.round((v-b)*100))) :'Unavailable'}</td></tr>`}).join('')}</tbody></table></div></div>
    <div class="sub">Yield history</div>
    <div class="cbar"><div class="seg" data-m>${K.mats.map(m=>`<button data-v="${m}" class="${m==='10 Yr'?'on':''}">${m.replace(' ','')}</button>`).join('')}</div></div>
    <div class="cbar"><div class="seg" data-r>${RANGES.map(([r])=>`<button data-v="${r}" class="${r==='1Y'?'on':''}">${r}</button>`).join('')}</div><div class="seg" data-f>${['Daily','Weekly','Monthly'].map(f=>`<button data-v="${f}" class="${f==='Daily'?'on':''}">${f}</button>`).join('')}</div></div>
    <svg class="pc" id="yh"></svg><div class="ro" id="yhro"></div><div class="src" id="yhn"></div>
    <details class="more"><summary>Source and recent observations</summary><p class="src" data-css="padding-bottom:10px">U.S. Department of the Treasury, daily par yield curve rates · <a href="${esc(U.source)}" target="_blank" rel="noopener noreferrer">source</a> · ${esc(U.unit)} · ${U.n.toLocaleString('en-US')} daily observations since ${U.first} · retrieved ${esc(U.retrieved.slice(0,10))}. Blank maturities were not published on that date.</p></details>`;
  // curve
  let curveSize;
  function drawCurve(){
  const svg=host.querySelector('#curve');if(!svg.clientWidth)return;
  // Tab switches also dispatch resize. Preserve the current curve and its focus.
  const size=svg.clientWidth+'x'+svg.clientHeight;
  if(curveSize===size)return;
  curveSize=size;
  const W=svg.clientWidth,H=svg.clientHeight,L=47,R=W-22,T=14,B=H-26,all=[...U.latest,...U.m1.pts,...U.y1.pts].map(p=>p[2]),mn=Math.min(...all)-.1,mx=Math.max(...all)+.1,X=y=>L+Math.sqrt(y/30)*(R-L),Y=v=>B-(B-T)*(v-mn)/(mx-mn);
  let s='';for(let k=0;k<=4;k++){const v=mn+(mx-mn)*k/4;s+=`<line class="g" x1="${L}" x2="${R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-6}" y="${Y(v)+3}" text-anchor="end">${v.toFixed(2)}%</text>`}
  const labels=W<350?['3 Mo','5 Yr','10 Yr','30 Yr']:W<520?['3 Mo','2 Yr','5 Yr','10 Yr','20 Yr','30 Yr']:['3 Mo','1 Yr','2 Yr','5 Yr','10 Yr','20 Yr','30 Yr'];
  for(const m of labels){const p=U.latest.find(q=>q[0]===m);if(p)s+=`<text x="${X(p[1])}" y="${H-6}" text-anchor="middle">${m.replace(' ','')}</text>`}
  const line=(pts,c)=>`<path class="cv ${c}" d="${pts.map((p,i)=>(i?'L':'M')+X(p[1]).toFixed(1)+' '+Y(p[2]).toFixed(1)).join('')}"/>`;
  s+=line(U.y1.pts,'k2')+line(U.m1.pts,'k1')+line(U.latest,'k0')+U.latest.map(p=>`<circle class="cd" cx="${X(p[1])}" cy="${Y(p[2])}" r="3"><title>${p[0]}: ${p[2]}%</title></circle>`).join('');
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;
  }
  drawCurve();
  fitPlot(host.querySelector('#curve').parentElement,'#curve',drawCurve);
  // history
  const H2=await load('mk/ust.json').catch(()=>null);
  if(!host.isConnected)return;
  if(!H2){host.querySelector('#yhro').textContent='Unavailable';return}
  let m='10 Yr',range='1Y',freq='Daily';
  const plot=()=>{
    if(!H2[m]){host.querySelector('#yh').replaceChildren();host.querySelector('#yhn').textContent='Unavailable';return}
    const {pts,days,note,frequency}=pick(H2[m],range,freq);chart($('#yh'),pts,{ro:'#yhro',yield:true,span:days,h:260});$('#yhn').textContent=`${m} · ${pts.length} ${frequency.toLowerCase()} observations · ${pts.length?dl(pts[0][0])+' → '+dl(pts.at(-1)[0]):'Unavailable'}${note?' · '+note:''}`};
  fitPlot(host.querySelector('#yh').parentElement,'#yh',plot);
  host.querySelectorAll('[data-m] button').forEach(b=>b.onclick=()=>{m=b.dataset.v;host.querySelectorAll('[data-m] button').forEach(z=>z.classList.toggle('on',z===b));plot()});
  host.querySelectorAll('[data-r] button').forEach(b=>b.onclick=()=>{range=b.dataset.v;host.querySelectorAll('[data-r] button').forEach(z=>z.classList.toggle('on',z===b));plot()});
  host.querySelectorAll('[data-f] button').forEach(b=>b.onclick=()=>{freq=b.dataset.v;host.querySelectorAll('[data-f] button').forEach(z=>z.classList.toggle('on',z===b));plot()});
  plot();
}

/* ---------- 6. sources ---------- */
function sources(){
  const host=$('#msources .panel'),all=[...K.indices,...K.us,...K.idx,...K.bonds,...K.commodities];
  host.innerHTML=`<div class="sec-head"><div><div class="kicker">Sources and methods</div><h2>Snapshot provenance</h2><p>${all.length} instruments plus the Treasury curve. Every series is a dated public snapshot, not a live feed.</p></div></div>
    <div class="ledgerwrap"><table class="ledger"><thead><tr><th>Instrument</th><th>Symbol</th><th>Unit</th><th>Coverage</th><th>Closes</th><th>Last close</th></tr></thead><tbody>${all.map(x=>`<tr><td>${esc(x.name)}</td><td><code>${esc(x.sym)}</code></td><td>${esc(x.unit||'')}</td><td class="num">${x.first} → ${x.date}</td><td class="num">${nf(x.n,0)}</td><td class="num">${nf(x.last,dec(x.last))}</td></tr>`).join('')}
    <tr><td>US Treasury par yield curve</td><td><code>UST</code></td><td>${esc(K.ust.unit)}</td><td class="num">${K.ust.first} → ${K.ust.date}</td><td class="num">${nf(K.ust.n,0)}</td><td class="num">10Y ${K.ust.latest.find(p=>p[0]==='10 Yr')?.[2]??'Unavailable'}</td></tr></tbody></table></div>
    <p class="src" data-css="margin-top:8px">${esc(K.builtFrom)}. Quotes and eligible histories have different coverage. Adjusted closes are retrieval-vintage proxies; raw closes exclude dividends and can show split jumps.</p>`;
  mountSourceSearch(host,'Find an instrument or symbol');
}

// The overview needs only the index chart. Mount each desk at its first
// visible width and retain its watchlist and range on subsequent visits.
const order=['overview','us','idx','bonds','commodities','msources'];
const build={
 overview:indices,
 us:()=>desk('us',{kicker:'Watchlist',title:'US stocks & ETFs',lede:'Daily closes · USD · Yahoo Finance',items:K.us,defaults:['AAPL','MSFT','NVDA','BRK-B'],addable:true,universe:K.us,addNote:'Add a symbol from the published US list.',stock:true,actions:true}),
 idx:()=>desk('idx',{kicker:'Watchlist',title:'Indonesian stocks',lede:'IDX daily closes · IDR. Local Flowless data stays separate.',items:K.idx,defaults:K.idxWatch,addable:true,universe:K.idx,addNote:'Quick picks: '+K.idxPicks.join(' · '),stock:true,actions:true}),
 bonds:()=>{treasury();desk('bondetf',{kicker:'Bond ETFs · separate from Treasury yields',title:'Bond ETFs',lede:'Exchange-traded bond funds priced in USD. ETF prices are not yields.',items:K.bonds,actions:true});},
 commodities:()=>desk('commodities',{kicker:'Watchlist',title:'Commodities',lede:'Continuous futures and other published series. Units vary by contract.',items:K.commodities,groups:['Energy','Metals','Agriculture','Livestock']}),
 msources:sources
};
const mounted=new Set();
return function ensureDesk(view){
 // Inactive tabs can keep a nonzero width. Restoring the tab may therefore
 // have no resize event even though its chart still has the old coordinates.
 if(mounted.has(view)){for(const fit of plots)fit();return;}
 build[view]();
 mounted.add(view);
 const number=order.indexOf(view)+1;
 const section=view==='overview'?'indices':view;
 $$('#'+section+' .sec-head>div:first-child').forEach((head,index)=>{
  const detail=number+(index?String.fromCharCode(97+index):'');
  const title=document.createElement('div');
  title.className='ttl';
  title.append(...head.childNodes);
  const kicker=title.querySelector('.kicker');
  if(kicker)kicker.textContent='Detail '+detail+' · '+kicker.textContent;
  head.innerHTML='<span class="dbub" aria-label="Detail '+detail+' of sheet 03"><b>'+detail+'</b><i>03</i></span>';
  head.append(title);
 });
};
}
