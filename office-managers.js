import data from './office-13f.js';
import {overlap,portfolio,matchingOwners,filingLink,pack,total} from './manager-model.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n.toLocaleString('en-US');
const cash=n=>n==null?'—':'$'+fmt(n);
const pct=n=>n==null?'—':n>0&&n<.0001?'<0.01%':(100*n).toFixed(2)+'%';
const short=n=>{
 if(n==null)return '—';
 for(const [unit,suffix] of [[1e9,'B'],[1e6,'M'],[1e3,'K']]){
  if(n>=unit)return '$'+(n/unit).toFixed(2)+suffix;
 }
 return cash(n);
};
const date=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const quarter=q=>'Q'+Math.ceil(Number(data.periods[q].slice(5,7))/3)+' '+data.periods[q].slice(0,4);
const current=data.periods.length-1;
const link=(m,q)=>`#market/managers/${m.cik}/${q}`;
const tone=row=>({Increased:'jade',Reduced:'rose',Exited:'rose',New:'sky'}[row.status]||'gold');
const movement=row=>row.change==null?row.status||'—':!row.change?'Unchanged':(row.change>0?'+':'−')+pct(Math.abs(row.change)/row.prior);
const compactMove=r=>r.change===0?'0%':r.change&&Math.abs(r.change/r.prior)>=10?((r.change>0?'+':'−')+Math.round(Math.abs(r.change/r.prior*100))+'%'):movement(r);
const company=s=>s===s.toUpperCase()?s.toLowerCase().replace(/\b\w/g,x=>x.toUpperCase()).replace(/\b(Etf|Us|Adr|Ltd|Llc|Inc|S&p|Spdr|Bancorp|Corp)\b/g,v=>['Ltd','Inc','Bancorp','Corp'].includes(v)?v:v.toUpperCase()):s;
const icons={
 search:'M16 16l5 5 M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0',
 next:'M9 5l7 7-7 7',prev:'M15 5l-7 7 7 7',down:'M5 9l7 7 7-7',close:'M5 5l14 14M5 19L19 5',
 file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 arrow:'M5 19 19 5M7 5h12v12',left:'M3 12h18M11 4l-8 8 8 8'
};
const icon=name=>`<svg class="mf-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const external=(href,label)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('arrow')}</a>`;
const facts=entries=>`<dl class="mf-facts">${entries.map(([label,v])=>`<div><dt>${label}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

// Nested contour lines trace one side of an orbital surface. Each position
// keeps its original area. The lines are ornamental and carry no price data.
function surface(){
 let ridges='';
 for(let i=0;i<34;i++){
  const u=i/33,y=-105+u*201,lift=33*Math.cos(u*3.1);
  ridges+=`<path d="M-112 ${y+52} C-40 ${y+45-lift} -14 ${y-5+lift} 15 ${y-20} S64 ${y-76} 112 ${y-49}" stroke-width="${(.45+u*.7).toFixed(2)}"/>`;
 }
 return `<defs>
 <radialGradient id="mf-rim" cx=".64" cy=".75" r=".82">
 <stop stop-color="#101115"/><stop offset=".56" stop-color="#191812"/><stop offset=".83" stop-color="#3c2c17"/><stop offset=".975" stop-color="#94682c"/><stop offset="1" stop-color="#ffe5a9"/></radialGradient>
 <linearGradient id="mf-thread" x1="0" y1="0" x2=".45" y2="1">
 <stop stop-color="#ffdd92"/><stop offset=".48" stop-color="#edb958" stop-opacity=".78"/><stop offset="1" stop-color="#ffecb0" stop-opacity=".32"/></linearGradient>
 <radialGradient id="mf-shadow"><stop stop-color="#111214"/><stop offset=".37" stop-color="#151414" stop-opacity=".91"/><stop offset=".86" stop-color="#171713" stop-opacity=".08"/><stop offset="1" stop-color="#221912" stop-opacity="0"/></radialGradient>
 <radialGradient id="mf-flare"><stop stop-color="#fffbe4"/><stop offset=".18" stop-color="#ffdf9d" stop-opacity=".92"/><stop offset="1" stop-color="#ffb84c" stop-opacity="0"/></radialGradient>
 <clipPath id="mf-disc"><circle r="99"/></clipPath>
 <g id="mf-lines" fill="none" stroke="url(#mf-thread)" clip-path="url(#mf-disc)">${ridges}</g>
 </defs>`;
}
function graphic(rows,narrow){
 const w=narrow?440:690,h=narrow?340:419;
 const nodes=pack(rows.slice(0,narrow?8:12),w,h);
 return `<svg viewBox="0 0 ${w} ${h}" class="mf-map" role="group" aria-label="Largest ${nodes.length} holdings by share value">
 ${surface()}
 <g fill="none" stroke="currentColor" stroke-width=".7" opacity=".26" transform="translate(${w/2} ${h/2}) rotate(-17)" aria-hidden="true">
 <ellipse rx="${w*.49}" ry="${h*.39}"/><ellipse rx="${w*.54}" ry="${h*.43}" stroke-dasharray="1 5"/>
 <ellipse rx="${w*.57}" ry="${h*.46}" stroke-dasharray="24 420 1 6"/></g>
 ${nodes.map(({x,y,r,item:a},i)=>{
  const key=a.symbol||'№ '+(i+1);
  const size=Math.min(26,r*.43,2.36*r/key.length);
  const angle=Math.round(21*Math.sin(i*2.4)-4);
  const weight=r>44&&size>14;
  return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})" class="mf-node" role="button" tabindex="0" data-security="${a.id}" aria-label="${esc(a.issuer)} · ${esc(pct(a.weight))}">
  <title>${esc(a.issuer)} · ${esc(a.kind)} · ${esc(pct(a.weight))}</title>
  <circle class="mf-halo" r="${r+4}" fill="none" stroke="currentColor" stroke-dasharray="3 3"/>
  <g class="mf-orb">
   <g transform="scale(${(r/100).toFixed(5)})">
    <circle r="100" fill="url(#mf-rim)" stroke="#dab270" stroke-width=".8"/>
    <use href="#mf-lines" transform="rotate(${angle})"/>
    <circle r="98" fill="url(#mf-shadow)"/>
    <g transform="rotate(${angle})">
     <path d="M-92 -39 A100 100 0 0 1 32 -95" fill="none" stroke="#ffe1a3" stroke-width="1.6"/>
     <circle cx="-58" cy="-81" r="19" fill="url(#mf-flare)"/>
     <circle cx="-58" cy="-81" r="2.3" fill="#fffdf0"/>
    </g>
   </g>
  </g>
  ${size>=10?`<text text-anchor="middle" y="${weight?1:size*.34}" font-size="${size}">${esc(key)}</text>`:''}
  ${weight?`<text text-anchor="middle" y="${size*.96}" font-size="${Math.min(15,size*.73)}" font-weight="400" class="mf-weight">${esc(pct(a.weight))}</text>`:''}
  </g>`;
 }).join('')}
 </svg>`;
}

function sourceLinks(manager,p){
 return p.filings.map(f=>`<div class="mf-source">
 ${external(filingLink(manager.cik,f.accession),f.type+' · '+date(f.filed))}
 <small>${f.accession} · ${fmt(f.lines)} rows</small>
 ${f.scale===1000?`<small>Values normalized from thousands of dollars. Rounding difference vs. cover total · ${cash(f.delta)}</small>`:''}
 </div>`).join('');
}
function exportCSV(m,q,items){
 const records=[['CIK','Period','Issuer','Class','Ticker','Shares','Share value USD','Weight %','Prior shares','Change status'],
 ...items.map(x=>[m.cik,data.periods[q],x.issuer,x.kind,x.symbol,x.shares,x.usd,x.weight==null?null:(x.weight*100).toFixed(6),x.prior,x.status])];
 const csv=records.map(row=>row.map(x=>'"'+String(x??'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 a.download=`longhand-${m.cik}-${data.periods[q]}.csv`;
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function dialog(root,title,contents){
 const d=document.createElement('dialog');
 d.className='mf-dialog';
 d.setAttribute('aria-label',title);
 d.innerHTML=`<div class="mf-line"><span class="mf-label">${esc(title)}</span><button aria-label="Close panel" class="mf-close">${icon('close')}</button></div>${contents}`;
 root.append(d);
 d.querySelector('.mf-close').onclick=()=>d.close();
 d.onclose=()=>d.remove();
 d.addEventListener('click',e=>{
  if(e.target.closest('a[href^="#"]')||e.target===d&&e.clientX<d.getBoundingClientRect().left)d.close();
 });
 return d;
}
function choose(root,manager,q){
 const d=dialog(root,'Reporting managers',`<h2>Find a manager</h2>
 <label class="mf-search">${icon('search')}<input autofocus type="search" placeholder="Name, CIK or holding" aria-label="Search managers"></label>
 <div class="mf-line mf-sub"><span>${quarter(q)} · Share value</span><span role="status"></span></div>
 <div class="mf-options"></div>`);
 const input=d.querySelector('input'),list=d.querySelector('.mf-options');
 function filter(){
  const text=input.value.toLowerCase().trim();
  const matches=data.managers.filter(m=>{
   const p=m.periods[q];
   return (m.label+' '+m.cik+' '+p.name).toLowerCase().includes(text)||
    p.positions.some(row=>row[3].toLowerCase()===text||text.length>=3&&row[1].toLowerCase().includes(text));
  });
  d.querySelector('[role=status]').textContent=matches.length+' / '+data.managers.length;
  list.innerHTML=matches.map(m=>`<a class="mf-option" href="${link(m,q)}" ${m===manager?'aria-current="true"':''}>
   <span>${esc(m.label)}<small>${fmt(m.periods[q].positions.length)} positions</small></span><b>${short(total(m.periods[q]))}</b>${icon('next')}</a>`).join('')||'<p>No managers match. Try a ticker or a shorter name.</p>';
 }
 input.oninput=filter;input.onkeydown=e=>{if(e.key==='Enter')list.querySelector('a')?.click()};
 filter();d.showModal();
}
function sources(root,m,q){
 const p=m.periods[q];
 const d=dialog(root,'Source filings',`<h2>${esc(p.name)}</h2><p>CIK ${m.cik} · Period ending ${date(data.periods[q])}</p>
 ${facts([['Positions',fmt(p.positions.length)],['Top five weight',pct(portfolio(m,q).topFive)]])}
 ${sourceLinks(m,p)}
 ${q?`<h3>Comparison · ${quarter(q-1)}</h3>${sourceLinks(m,m.periods[q-1])}`:''}
 <h3>What the values cover</h3>
 <p>Weights use public share entries in Form 13F. We combine rows for the same security and exclude options and principal amounts. A restatement replaces the prior filing. Additional holdings are included.</p>
 <p>Reported holdings may combine multiple funds and omit confidential positions. Shorts, cash and many overseas assets are outside this view. Share changes can reflect splits and corporate actions.</p>
 <p>Ticker labels use high-confidence mappings. The position rank appears on the map if a reliable ticker is unavailable.</p>
 ${external('https://huggingface.co/datasets/ZipLime/institutional-portfolio-13f/tree/'+data.revision,'ZipLime · EDGAR archive')}
 <small>Archive as of ${date(data.asOf)} · Modified selection · Apache 2.0</small>`);
 d.showModal();
}
function compareManagers(root,m,q){
 const others=data.managers.filter(x=>x!==m);
 const d=dialog(root,'Compare managers · '+quarter(q),`<h2>${esc(m.label)}</h2>
  <label class="mf-label" for="mf-peer">Compare with</label>
  <select id="mf-peer">${others.map(o=>`<option value="${o.cik}">${esc(o.label)}</option>`).join('')}</select>
  <div class="mf-pair" aria-live="polite"></div>`);
 const select=d.querySelector('select'),panel=d.querySelector('.mf-pair');
 function show(){
  const other=others.find(x=>x.cik===select.value);
  const {rows,share}=overlap(m.periods[q],other.periods[q]);
  const peak=Math.max(.00001,...rows.flatMap(r=>[r.left,r.right]));
  panel.innerHTML=facts([['Common holdings',fmt(rows.length)],['Weighted overlap',pct(share)]])+
   `<p>Overlap adds the smaller of the two portfolio weights for each shared security.</p>
    <a href="${link(other,q)}">Open ${esc(other.label)} ${icon('arrow')}</a>
    <div class="mf-twins"><span>${esc(m.label)}</span><span>${esc(other.label)}</span></div>
    <div class="mf-shared"></div><button data-next-shared>Show more ↓</button>`;
  const block=panel.querySelector('.mf-shared'),more=panel.querySelector('[data-next-shared]');
  let count=0;
  function append(){
   const end=Math.min(count+30,rows.length);
   block.insertAdjacentHTML('beforeend',rows.slice(count,end).map(r=>`<div class="mf-twin">
    <strong>${esc(r.symbol||r.issuer)} · ${esc(r.kind)}</strong>
    <div><span>${esc(pct(r.left))}</span><svg aria-hidden="true" viewBox="0 0 200 8" preserveAspectRatio="none">
    <rect x="${99-99*r.left/peak}" y="1" width="${99*r.left/peak}" height="6" fill="var(--mf-gold)"/>
    <rect x="101" y="1" width="${99*r.right/peak}" height="6" fill="var(--mf-jade)"/></svg><span>${esc(pct(r.right))}</span></div>
   </div>`).join(''));
   count=end;more.hidden=end===rows.length;
  }
  more.onclick=append;
  if(!rows.length)block.textContent='No shared securities reported this quarter.';
  append();
 }
 show();select.onchange=show;d.showModal();
}

export function ownersFor(symbol){
 return matchingOwners(data.managers,current,{symbol}).map(o=>`<a class="dx-related" href="${link(o,current)}"><span>${esc(o.label)}</span><b>${esc(pct(o.weight))} ↗</b></a>`).join('');
}
function security(root,m,q,row){
 const index=row.status==='Exited'?q-1:q,owners=matchingOwners(data.managers,index,{id:row.id});
 const d=dialog(root,'Holding detail',`<h2>${esc(company(row.issuer))}</h2>
 <p>${esc([row.symbol,row.kind,m.label].filter(Boolean).join(' · '))}</p>
 ${facts([['Share value',cash(row.usd)],['Weight',pct(row.weight)],['Shares',row.shares==null?'—':fmt(row.shares)],['Prior shares',row.prior==null?'—':fmt(row.prior)]])}
 <p>${q?esc(row.change===0?'Unchanged share count':row.status+' · '+(row.change!=null?movement(row):'No comparable share count')):'Prior quarter outside this snapshot'}</p>
 <details><summary>Filing details</summary>${sourceLinks(m,m.periods[q])}${q?sourceLinks(m,m.periods[q-1]):''}</details>
 <h3>Reported by ${owners.length} of ${data.managers.length}</h3>
 <small>${quarter(index)} · Weight within each manager’s disclosed shares</small>
 ${owners.map(o=>`<a href="${link(o,index)}" class="mf-option" ${m.cik===o.cik?'aria-current="true"':''}><span>${esc(o.label)}<small>${fmt(o.shares)} shares</small></span><b>${esc(pct(o.weight))}</b>${icon('next')}</a>`).join('')}`);
 d.showModal();
}

export function mountManagers(root,route,signal){
 const [, ,cik,key]=route.split('/');
 const m=cik?data.managers.find(x=>x.cik===cik):data.managers[0];
 const q=key==null?current:Number(key);
 if(!m||!Number.isInteger(q)||!data.periods[q]){
  root.innerHTML='<p role="alert">Manager or quarter unavailable.</p><a href="#market/managers">Browse managers →</a>';return;
 }
 const p=m.periods[q];
 const {results,value,exits}=portfolio(m,q);
 const mobile=matchMedia('(max-width:660px)');
 const pageSize=()=>mobile.matches?8:40;
 let mode='All',sort='Value',descending=true,limit=pageSize(),visible=[];
 const all=[...results,...exits];
 const lookup=new Map(all.map(r=>[r.id,r]));
 root.className='mf';
 root.innerHTML=`<div class="mf-head">
  <div class="mf-line mf-strip">
   <a class="mf-label" href="#market/signals">Alternative data ↗</a><button data-browse class="mf-label">All managers ${icon('down')}</button>
  </div>
  <div class="mf-line mf-heading">
   <h1><button data-browse aria-haspopup="dialog" aria-label="Choose manager, ${esc(m.label)}">${esc(m.label)}</button></h1>
   <p class="mf-caption">${short(value)} in reported shares${p.limited?' (partial disclosure)':''}</p>
   <div class="mf-line mf-tools">
    <div class="mf-line mf-period">${data.periods.map((_,j)=>`<a href="${link(m,j)}" ${j===q?'aria-current="page"':''}>${quarter(j)}</a>`).join('')}</div>
    <button data-compare-managers>Compare managers ${icon('next')}</button>
   </div>
  </div>
 </div>
 <div class="mf-grid">
  <section class="mf-visual" aria-label="Portfolio concentration">
   <div class="mf-art"></div>
   <p class="mf-note"></p>
  </section>
  <section class="mf-ledger" aria-label="Portfolio holdings">
   <div class="mf-line mf-bar">
    <h2>Holdings</h2>
    <div class="mf-line">
     <label class="mf-search">${icon('search')}<input type="search" aria-label="Search holdings" placeholder="Find a holding"></label>
     <button data-csv aria-label="Export filtered holdings as CSV" title="Export results">${icon('download')}</button>
    </div>
   </div>
   ${q?`<div class="mf-filters" role="group" aria-label="Share changes">${['All','New','Increased','Reduced','Exited'].map(k=>`<button aria-pressed="${mode===k}" data-filter="${k}">${k}</button>`).join('')}</div>`:''}
   <div class="mf-columns">
    ${['Security','Value','Weight',...(q?['Shares Δ']:[])].map(k=>`<button data-sort="${k}">${k}</button>`).join('')}
   </div>
   <div class="mf-results"></div>
   <div class="mf-line mf-bottom"><span role="status"></span><button data-more>Show more ↓</button></div>
  </section>
 </div>
 <div class="mf-line mf-foot">
  <a href="#market/positioning">Futures & signals ${icon('arrow')}</a>
  <button data-filings>${icon('file')} Filing details</button>
 </div>`;
 import('./office-orbit.js').then(({mountOrbit})=>mountOrbit(root.querySelector('.mf-head'),signal)).catch(()=>{});
 const el=s=>root.querySelector(s);
 const list=el('.mf-results'),search=el('.mf-search input');
 const renderChart=()=>{
  el('.mf-art').innerHTML=graphic(results,mobile.matches);
  el('.mf-note').textContent='Top '+Math.min(results.length,mobile.matches?8:12)+' positions by value';
 };
 renderChart();mobile.addEventListener('change',renderChart,{signal});
 function renderTable(reset=true){
  if(reset){limit=pageSize();list.scrollTop=0}
  const text=search.value.trim().toLowerCase();
  visible=(mode==='All'?results:all.filter(r=>r.status===mode)).filter(r=>(r.issuer+' '+r.kind+' '+r.symbol).toLowerCase().includes(text));
  const rate=r=>r.change!=null?r.change/r.prior:r.status==='New'?Infinity:-Infinity;
  visible.sort((a,b)=>{
   let diff=sort==='Security'?a.issuer.localeCompare(b.issuer):sort==='Shares Δ'?rate(a)-rate(b):mode==='Exited'?a.prior-b.prior:a.usd-b.usd;
   return descending?-diff:diff;
  });
  for(const b of root.querySelectorAll('[data-sort]')){
   b.textContent=b.dataset.sort+(sort===b.dataset.sort?(descending?' ↓':' ↑'):'');
   b.disabled=mode==='Exited'&&b.dataset.sort!=='Security';
  }
  list.innerHTML=visible.slice(0,limit).map(r=>`<button class="mf-entry mf-${tone(r)}" data-security="${r.id}" title="${esc(r.issuer+' · '+r.kind)}">
   <span class="mf-issuer"><b>${esc(r.symbol||company(r.issuer))}</b><small>${esc(r.symbol?company(r.issuer):r.kind)}</small></span>
   <span>${short(r.usd)}</span><span>${esc(pct(r.weight))}</span>${q?`<span class="mf-change">${esc(compactMove(r))}</span>`:''}</button>`).join('')||
   '<p class="mf-empty">No matching holdings. Try another name or filter.</p>';
  el('.mf-bottom [role=status]').textContent=(limit<visible.length?fmt(limit)+' of ':'')+fmt(visible.length)+' positions';
  el('[data-more]').hidden=visible.length<=limit;
  el('[data-csv]').disabled=!visible.length;
 }
 root.classList.toggle('mf-prior',!q);
 search.oninput=()=>renderTable();
 root.querySelectorAll('[data-browse]').forEach(b=>b.onclick=()=>choose(root,m,q));
 el('[data-compare-managers]').onclick=()=>compareManagers(root,m,q);
 el('[data-filings]').onclick=()=>sources(root,m,q);
 el('[data-csv]').onclick=()=>exportCSV(m,q,visible);
 el('[data-more]').onclick=()=>{
  const old=limit;limit+=pageSize();renderTable(false);
  list.children[old]?.focus();
 };
 for(const b of root.querySelectorAll('[data-filter]'))b.onclick=()=>{
  mode=b.dataset.filter;
  for(const sibling of b.parentElement.children)sibling.setAttribute('aria-pressed',String(sibling===b));
  sort=mode==='Exited'?'Security':'Value';descending=mode!=='Exited';
  renderTable();
 };
 for(const b of root.querySelectorAll('[data-sort]'))b.onclick=()=>{
  descending=sort===b.dataset.sort?!descending:b.dataset.sort!=='Security';
  sort=b.dataset.sort;renderTable();
 };
 function highlight(target){
  const id=target?.closest('[data-security]')?.dataset.security;
  for(const node of root.querySelectorAll('.mf-lit'))node.classList.remove('mf-lit');
  if(id)root.querySelectorAll(`[data-security="${id}"]`).forEach(node=>node.classList.add('mf-lit'));
 }
 root.onpointerover=e=>highlight(e.target);
 root.onpointerleave=()=>highlight(null);
 root.onfocusin=e=>highlight(e.target);
 root.onkeydown=e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('.mf-node')){
   e.preventDefault();security(root,m,q,lookup.get(+e.target.dataset.security));
  }
 };
 root.onclick=e=>{
  const row=e.target.closest('[data-security]');
  if(row)security(root,m,q,lookup.get(+row.dataset.security));
 };
 renderTable();
}
