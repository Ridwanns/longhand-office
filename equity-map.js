import {snapshot} from './market-directory.js';
// A session is shown only once. Do not carry a missing quote forward or
// count multiple share classes with the same issuer name more than once.
export function equitySession(snapshot){
 const rows=Object.values(snapshot?.quotes||{}).map(item=>item?.quote).filter(q=>
  q?.market==='US'&&q.currency==='USD'&&q.symbol&&q.name&&/^\d{4}-\d{2}-\d{2}$/.test(q.marketDate)&&
  Number.isFinite(q.price)&&q.price>0&&Number.isFinite(q.marketCap)&&q.marketCap>0&&Number.isFinite(q.change?.percent));
 const date=rows.reduce((last,r)=>last<r.marketDate?r.marketDate:last,'');
 const seen=new Set(),leaders=[];
 for(const row of rows.filter(q=>q.marketDate===date).sort((a,b)=>b.marketCap-a.marketCap)){
  const {name,symbol,price,marketCap,change}=row;
  const key=name.trim().toLowerCase();
  if(seen.has(key))continue;
  seen.add(key);
  leaders.push({name,symbol,price,marketCap,move:change.percent});
  if(leaders.length===100)break;
 }
 return {date,leaders};
}

// Bisect along the longer side at the nearest half of remaining capitalization.
// Coordinates use the measured panel size to keep rectangles readable on phones.
export function treemap(weights,width,height){
 if(!weights.length||weights.some(v=>!Number.isFinite(v)||v<=0))return [];
 const layout=[];
 function place(start,end,x,y,w,h,sum){
  if(end-start===1){layout.push({x,y,w,h});return;}
  let split=start+1,part=weights[start];
  while(split<end-1&&Math.abs(sum/2-part-weights[split])<Math.abs(sum/2-part)){
   part+=weights[split++];
  }
  const along=w>=h,length=(along?w:h)*part/sum;
  place(start,split,x,y,along?length:w,along?h:length,part);
  place(split,end,along?x+length:x,along?y:y+length,along?w-length:w,along?h:h-length,sum-part);
 }
 place(0,weights.length,0,0,width,height,weights.reduce((sum,n)=>sum+n,0));
 return layout;
}

const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
const delta=n=>(n>0?'+':'')+n.toFixed(2)+'%';
export function mountEquityMap(host,onStop,openChart){
 const life=new AbortController();
 const loader=new IntersectionObserver(entries=>{
  if(!entries.some(entry=>entry.isIntersecting))return;
  loader.disconnect();
  load();
 },{rootMargin:'100px'});
 loader.observe(host);
 onStop(()=>{loader.disconnect();life.abort();});
 async function load(){
  try{
   const {date,leaders}=equitySession(await snapshot());
   if(!host.isConnected||life.signal.aborted)return;
   if(!leaders.length)throw Error();
   host.innerHTML=`<header><div><h2>Market heatmap</h2><small></small></div>
    <div class="heat-tools"><button type="button" data-size="25">Top 25</button><button type="button" data-size="50">50</button><button type="button" data-size="100">100</button></div></header>
    <div class="heat-selection"><div class="heat-read" aria-live="polite" aria-atomic="true"></div><button type="button" data-heat-chart></button></div><div class="heat-grid"></div>
    <div class="heat-key"><small>Area by market cap · One listing per company name · Yahoo Finance</small>
    <div><span>−3%</span><span>−2%</span><span>−1%</span><span>0%</span><span>+1%</span><span>+2%</span><span>+3%</span></div></div>`;
   const container=host.querySelector('.heat-grid'),read=host.querySelector('.heat-read');
   const filters=[...host.querySelectorAll('[data-size]')];
   let items=[],selected=0;
   const detail=i=>{
    const q=items[i];
    host.querySelector('[data-heat-chart]').textContent='Chart '+items[selected].symbol;
    read.textContent=q.name+'  ·  '+q.symbol+'   $'+q.price.toFixed(2)+'   '+delta(q.move)+'   ·   $'+compact.format(q.marketCap);
   };
   function resize(){
    const w=container.clientWidth,h=container.clientHeight;
    if(!w||!h)return;
    treemap(items.map(q=>q.marketCap),w,h).forEach(({x,y,w,h},i)=>{
     const b=container.children[i];
     Object.assign(b.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
     const size=Math.min(36,w/(items[i].symbol.length*.72+.7),h*.31);
     b.style.fontSize=Math.max(10,size)+'px';
     b.classList.toggle('tiny',size<10);
     b.classList.toggle('slim',size<13||w<49);
    });
   }
   function choose(i){
    container.children[selected]?.setAttribute('aria-pressed','false');
    selected=i;
    container.children[i].setAttribute('aria-pressed','true');detail(i);
   }
   function draw(limit){
    filters.forEach(b=>b.setAttribute('aria-pressed',String(limit===+b.dataset.size)));
    items=leaders.slice(0,limit);
    host.querySelector('small').textContent='US listings · '+items.length+' companies · 1 day · '+date;
    container.replaceChildren(...items.map((q,i)=>{
     const b=document.createElement('button'),v=document.createElement('span');
     b.type='button';b.title=q.name+' · '+q.symbol+' · '+delta(q.move);
     b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed','false');
     b.append(q.symbol,v);v.textContent=delta(q.move);
     const tone=q.move===0?0:Math.sign(q.move)*Math.min(3,Math.ceil(Math.abs(q.move)));
     b.style.backgroundColor='var(--heat-'+(tone+3)+')';
     b.onpointerenter=b.onfocus=()=>detail(i);
     b.onclick=()=>choose(i);
     return b;
    }));
    choose(0);resize();
   }
   host.querySelector('[data-heat-chart]').onclick=()=>openChart(items[selected].symbol);
   container.onpointerleave=()=>detail(selected);
   container.onfocusout=e=>{if(!container.contains(e.relatedTarget))detail(selected);};
   filters.forEach(b=>b.onclick=()=>draw(+b.dataset.size));
   draw(host.clientWidth<640?25:100);
   const observer=new ResizeObserver(resize);observer.observe(container);
   onStop(()=>observer.disconnect());
  }catch{
   if(!life.signal.aborted)host.textContent='Market heatmap unavailable for this snapshot.';
  }
 }
}
