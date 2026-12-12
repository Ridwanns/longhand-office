// Each desk has its own close date. Never carry an older move into the latest session.
export function sessionBreadth(items){
 const date=items.map(x=>x.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
 if(!date)return null;
 const moves=items.filter(x=>x.date===date&&Number.isFinite(x.d1)).map(x=>x.d1);
 if(!moves.length)return null;
 return {date,total:items.length,covered:moves.length,up:moves.filter(v=>v>0).length,
  flat:moves.filter(v=>v===0).length,down:moves.filter(v=>v<0).length};
}

export function breadthMarkup(data){
 const groups=[['us','US stocks & ETFs'],['idx','Indonesia'],['bonds','Bond ETFs'],['commodities','Commodities']];
 return `<div class="mk-title"><h2>Session breadth</h2><span class="cc-chip cc-chip-quiet">1D</span></div>
 <div class="mk-row mk-key"><span>Desk · close</span><span>Covered</span><span>Up</span><span>Flat</span><span>Down</span></div>
 ${groups.map(([key,name])=>{
  const b=sessionBreadth(data[key]||[]);
  if(!b)return `<div class="mk-row"><span>${name}</span><span>Unavailable</span></div>`;
  return `<div class="mk-row"><span>${name}<small>${b.date}</small></span>
   <span>${b.covered}/${b.total}<svg viewBox="0 0 ${b.covered} 1" preserveAspectRatio="none" aria-hidden="true">
    <rect width="${b.up}" height="1" class="mk-up"/><rect x="${b.up}" width="${b.flat}" height="1" class="mk-flat"/>
    <rect x="${b.up+b.flat}" width="${b.down}" height="1" class="mk-down"/></svg></span>
   <b class="up">${b.up}</b><b>${b.flat}</b><b class="dn">${b.down}</b></div>`;
 }).join('')}`;
}

export function mountMarketsLead(){
 const K=window.MARKETS;if(!K)return;
 document.querySelector('[data-breadth]').innerHTML=breadthMarkup(K);
 const j=K.indices.find(x=>x.sym==='^JKSE'),s=K.indices.find(x=>x.sym==='^GSPC');
 const ten=K.ust.latest.find(p=>p[0]==='10 Yr')?.[2],prior=K.ust.y1.pts.find(p=>p[0]==='10 Yr')?.[2];
 const mov=K.commodities.filter(c=>Number.isFinite(c.m1)&&c.n>60&&c.date).sort((a,b)=>Math.abs(b.m1)-Math.abs(a.m1))[0];
 const nf=v=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:0}):'Unavailable';
 const pc=v=>Number.isFinite(v)?(v>=0?'+':'−')+Math.abs(v).toFixed(2)+'%':'Unavailable';
 document.getElementById('mk-head').textContent=j?.date&&Number.isFinite(j.d1)&&Number.isFinite(j.last)
  ?`IHSG ${j.d1===0?'was flat at':(j.d1>0?'rose ':'fell ')+Math.abs(j.d1).toFixed(2)+'% to'} ${nf(j.last)}.`:'IHSG · Unavailable';
 document.getElementById('mk-dek').textContent=j?.date
  ?`${j.date} · ${pc(j.y1)} over a year · 52-week range ${nf(j.lo52)}–${nf(j.hi52)}`:'Unavailable';
 const facts=document.querySelector('.mk-facts');
 const change=Number.isFinite(ten)&&Number.isFinite(prior)?Math.round((ten-prior)*100):null;
 const readings=[
  ['S&P 500',s?.date?nf(s.last):'Unavailable',s?.date?pc(s.d1)+' · 1D':'Unavailable',s?.date],
  ['US 10-year',Number.isFinite(ten)&&K.ust.date?ten.toFixed(2)+'%':'Unavailable',
   change==null?'Unavailable':(change>0?'+':'')+change+' bp · 1Y',K.ust.date],
  ['Largest futures move',mov?pc(mov.m1):'Unavailable',mov?mov.name.replace(' · futures','')+' · 1M':'Unavailable',mov?.date]
 ];
 facts.replaceChildren();
 for(const [label,value,detail,date] of readings){
  const cell=document.createElement('span');
  cell.innerHTML='<small></small><b></b><span></span><time></time>';
  [label,value,detail,date].forEach((text,i)=>cell.children[i].textContent=text||'Unavailable');
  facts.append(cell);
 }
}
