import {daily} from './global-markets.js';
import {trace,setReading} from './office-trace.js';
import {loadSheetData} from './sheet-host.js';

// Original space illustrations. Only the labelled destinations are interactive.
// Draw each texture once. Pointer movement is composited on two lightweight layers.
const atlas=new Map();
function texture(kind){
 if(atlas.has(kind))return atlas.get(kind);
 const bitmap=document.createElement('canvas'),ctx=bitmap.getContext('2d');
 bitmap.width=1280;bitmap.height=720;
 ctx.scale(2,2);ctx.translate(320,180);
 let seed=15237;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 function halo(x,y,size,rgb,alpha=1){
  const grad=ctx.createRadialGradient(x,y,0,x,y,size);
  for(const [t,a] of [[0,1],[.12,.54],[.37,.19],[.67,.06],[1,0]])grad.addColorStop(t,'rgba('+rgb+','+a*alpha+')');
  ctx.fillStyle=grad;ctx.fillRect(x-size,y-size,size*2,size*2);
 }
 function star(x,y,r){
  ctx.save();ctx.translate(x,y);ctx.scale(1,.09);halo(0,0,6*r,'156,199,255',.7);ctx.restore();
  halo(x,y,r*3,'133,172,255',.5);halo(x,y,r,'230,241,255');halo(x,y,r*.4,'255,255,255');
 }
 const amber=kind==='real',cool=kind==='paper'||kind==='detail';
 halo(-28,-15,186,amber?'161,84,79':'57,90,183',.38);
 if(cool||amber){
  // Project a ringed planet. Render far dust behind the globe and near dust across it.
  const ink=amber?[246,159,120]:[116,160,231],radius=102;
  ctx.rotate(amber?.28:-.29);
  const rings=front=>{
   const buckets=Array.from({length:256},()=>null);
   for(let i=0;i<45400;i++){
    const r=126+random()**1.35*151,t=random()*Math.PI+(front?0:Math.PI);
    if((r>174&&r<184)||(r>222&&r<226))continue;
    const x=r*Math.cos(t),y=.24*r*Math.sin(t);
    const shade=front&&x>68&&y<48?.22:1;
    const alpha=Math.round(255*shade*(.19+.14*Math.sin(r*.47)+.19*random())*((279-r)/165)**.63);
    (buckets[alpha]??=[]).push(x,y+random()-.5);
   }
   for(let alpha=1;alpha<256;alpha++){
    const batch=buckets[alpha];
    if(!batch)continue;
    ctx.fillStyle='rgba('+ink+','+(alpha/255)+')';
    ctx.beginPath();
    for(let i=0;i<batch.length;i+=2)ctx.rect(batch[i],batch[i+1],.83,.76);
    ctx.fill();
   }
   for(const r of [126,141,169,174,184,222,227,254,273]){
    ctx.beginPath();ctx.ellipse(0,0,r,.24*r,0,front?0:Math.PI,front?Math.PI:2*Math.PI);
    ctx.lineWidth=.6;ctx.strokeStyle='rgba('+ink+','+(r===184?.7:.3)+')';ctx.stroke();
   }
  };
  rings(false);
  const g=document.createElement('canvas');g.width=g.height=416;
  const c=g.getContext('2d'),frame=c.createImageData(416,416);
  for(let j=0;j<416;j++)for(let i=0;i<416;i++){
   const x=(i-208)/204,y=(j-208)/204,v=1-x*x-y*y;
   if(v<=0)continue;
   const z=Math.sqrt(v),u=Math.atan2(x,z),lat=Math.asin(y)+.12*z+.012*Math.sin(5*u+9*y);
   const storm=.018*Math.sin(u*9+28*lat)+.011*Math.sin(u*17+36*lat);
   const bands=.81+.07*Math.cos(lat*19)+.05*Math.sin(lat*66+storm*47)+.08*Math.sin(lat*143+storm*33)+random()*.095;
   const light=Math.max(0,-x*.82-y*.65-z*.47)**.83;
   const edge=(1-z)**6,p=4*(j*416+i);
   for(let k=0;k<3;k++)frame.data[p+k]=3+ink[k]*(.014+bands*light+edge*.24)+(light**4*93)+random()*3;
   frame.data[p+3]=Math.min(255,255*v*165);
  }
  c.putImageData(frame,0,0);ctx.drawImage(g,-104,-104,208,208);
  rings(true);star(-80,-60,11);
 }else{
  const lab=kind==='lab',web=kind==='records'||kind==='sources';
  const rgb=web?'114,186,255':lab?'153,152,255':'110,218,212';
  ctx.rotate(web?-.31:lab?-.18:.25);
  let previous=[];
  for(let k=0;k<82;k++){
   const a=k/81,points=[];ctx.beginPath();
   for(let j=0;j<=210;j++){
    const t=j*Math.PI/105,u=2*Math.PI*a;
    let x,y;
    if(web){
     const phi=Math.PI*(a-.5),r=135*Math.cos(phi);
     x=r*Math.cos(t);y=124*Math.sin(phi)+.22*r*Math.sin(t);
    }else if(lab){
     const m=(t-Math.PI)/Math.PI;
     x=m*277;y=Math.sin(t*1.65+u)*(.25+.75*Math.cos(m*1.6)**2)*74+55*Math.sin(2*t)-m*25;
    }else{
     const r=131+48*Math.sin(3*t+u)+13*Math.sin(5*t+u*2);
     x=r*Math.cos(t)*1.32;y=r*Math.sin(t)*.71;
    }
    const strength=web?.55+.4*Math.sin(t):.65+.3*Math.cos(t);
    if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    points.push([x,y]);
    if((j+3*k)%7===0){
     ctx.fillStyle='rgba('+rgb+','+strength+')';ctx.fillRect(x,y,1.1,1.1);
     if(random()>.966)halo(x,y,5+random()*9,rgb,.48);
    }
   }
   ctx.strokeStyle='rgba('+rgb+','+(k%9===0?.54:web?.19:.23)+')';ctx.lineWidth=k%9===0?.89:.52;ctx.stroke();
   if(web&&previous.length){
    ctx.beginPath();
    for(let n=0;n<points.length;n+=6){ctx.moveTo(...points[n]);ctx.lineTo(...previous[n]);}
    ctx.lineWidth=.44;ctx.strokeStyle='rgba('+rgb+',.26)';ctx.stroke();
   }
   previous=points;
  }
  if(web){
   for(let r of [184,210,251]){
    ctx.beginPath();ctx.ellipse(0,0,r,r*.31,0,0,Math.PI*2);
    ctx.lineWidth=.65;ctx.strokeStyle='rgba('+rgb+',.49)';ctx.stroke();
    star(r*Math.cos(r),r*.31*Math.sin(r),7);
   }
  }
  star(lab?59:-82,lab?39:-32,12);
 }
 atlas.set(kind,bitmap);return bitmap;
}

// Draw the paths in the same projection as the cached artwork. Only the
// luminous segments move, leaving the navigation targets stationary.
function streams(host,kind){
 const lab=kind==='lab',mesh=kind==='records'||kind==='sources';
 const rings=['detail','paper','real'].includes(kind);
 const tilt=kind==='real'?.28:rings?-.29:mesh?-.31:lab?-.18:.25;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 640 360');
 svg.classList.add('scene-streams');
 for(let n=0;n<3;n++){
  const path=document.createElementNS(ns,'path');
  path.setAttribute('pathLength','100');
  const points=[];
  for(let j=0;j<=210;j++){
   const t=j*Math.PI/105,u=n*2*Math.PI/3;
   let x,y;
   if(rings||mesh){
    const r=(rings?[141,184,254]:[184,210,251])[n];
    x=r*Math.cos(t);y=r*(rings?.24:.31)*Math.sin(t);
    // Do not shine through the unlit face of the globe.
    if(y<0&&Math.hypot(x,y)<(rings?103:135)){points.push('');continue}
   }else if(lab){
    const m=(t-Math.PI)/Math.PI;
    x=m*277;y=Math.sin(t*1.65+u)*(.25+.75*Math.cos(m*1.6)**2)*74+55*Math.sin(2*t)-m*25;
   }else{
    const r=131+48*Math.sin(3*t+u)+13*Math.sin(5*t+u*2);
    x=r*Math.cos(t)*1.32;y=r*Math.sin(t)*.71;
   }
   points.push((!points.at(-1)?'M':'L')+x.toFixed(2)+' '+y.toFixed(2));
  }
  path.setAttribute('d',points.join(' '));
  path.setAttribute('transform','translate(320 180) rotate('+(tilt*180/Math.PI)+')');
  svg.append(path);
 }
 host.append(svg);
}

function sky(kind,items){
 const host=document.createElement('nav');host.className='scene-sky';host.dataset.art=kind;
 if(kind==='records')host.dataset.artwork='Workspace';
 host.setAttribute('aria-label','Related sections');
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
 canvas.width=1280;canvas.height=720;
 canvas.getContext('2d').drawImage(texture(kind),0,0);host.append(canvas);
 for(const [title,action] of items){
  const button=document.createElement(typeof action==='string'?'a':'button');
  if(typeof action==='string')button.href=action;
  else{button.type='button';button.onclick=action}
  button.textContent=title;
  host.append(button);
 }
 streams(host,kind);
 host.onpointermove=e=>{
  if(e.pointerType==='touch'||document.body.classList.contains('lh-still')||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const box=host.getBoundingClientRect();
  host.style.setProperty('--dx',((e.clientX-box.left)/box.width-.5)*22+'px');
  host.style.setProperty('--dy',((e.clientY-box.top)/box.height-.5)*15+'px');
 };
 host.onpointerleave=()=>{host.style.removeProperty('--dx');host.style.removeProperty('--dy')};
 return host;
}

// Illustrations for accounts without a ledger. These are local UI controls,
// are never submitted, and never feed portfolio valuation or performance.
const lessons={
 holdings:['Allocation','Equity weight',0,100,60,'%',n=>[n+'% equity',100-n+'% cash in a two-asset example.']],
 journal:['Average purchase cost','Transaction fee',0,30,5,' USD',n=>['$'+(50+n/10).toFixed(2),'Cost per share for 10 shares bought at $50, including the fee.']],
 income:['Annual cash income','Annual distribution',0,15,4,'%',n=>['$'+(100*n).toLocaleString('en-US'),'On $10,000 held for one year, before tax.']],
 pricing:['Price change','Closing price',50,150,108,' USD',n=>[(n>100?'+':'')+(n-100)+'%','Change from a $100 purchase price, before fees.']],
 performance:['Compounded return','Second period',-30,30,-10,'%',n=>[((110*(1+n/100))-100).toFixed(1)+'%','Total after a 10% gain in the first period, with no deposits or withdrawals.']],
 reconcile:['Statement check','Statement balance',950,1050,1000,' USD',n=>[n===1000?'Matched':(n>1000?'+':'−')+'$'+Math.abs(n-1000),'Statement balance minus a $1,000 ledger balance.']]
};
function example(id){
 const [title,label,min,max,start,unit,interpret]=lessons[id];
 const section=document.createElement('section');section.className='ledger-example';section.dataset.lesson=id;
 section.innerHTML=`<div class="lesson-head"><small>Example · ${title}</small><button type="button">Reset</button></div>
 <output></output><p></p><svg viewBox="0 0 560 138" aria-hidden="true"></svg>
 <label>${label} <b></b><input type="range" min="${min}" max="${max}" value="${start}"></label>`;
 const input=section.querySelector('input'),plot=section.querySelector('svg');
 input.oninput=()=>{
  const n=+input.value,t=(n-min)/(max-min),[answer,note]=interpret(n);
  section.querySelector('output').textContent=answer;
  section.querySelector('p').textContent=note;
  input.previousElementSibling.textContent=n.toLocaleString('en-US')+unit;
  input.setAttribute('aria-valuetext',n+unit);
  const bars=[];
  if(id==='holdings'){
   for(let i=0;i<100;i++)bars.push(`<circle cx="${22+i%20*27}" cy="${16+Math.floor(i/20)*26}" r="8" fill="${i<n?'currentColor':'var(--cc-edge-hi)'}"/>`);
  }else if(id==='reconcile'||id==='journal'){
   const p=id==='journal'?500:280,end=id==='journal'?500+n:16+t*528;
   for(const [x,y,opacity] of [[p,29,.36],[end,80,1]]){
    bars.push(`<rect x="16" y="${y}" width="${x-16}" height="22" fill="currentColor" opacity="${opacity}"/>`);
   }
   bars.push(`<path d="M${p} 14V121" stroke="var(--cc-ink)" stroke-dasharray="4 4"/>`);
  }else{
   const end=id==='performance'?(1.1*(1+n/100)-1)*194:id==='income'?t*98:(t-.5)*108;
   const origin=id==='income'?117:id==='performance'?96:69;
   bars.push(`<path d="M9 ${origin}H551" stroke="var(--cc-edge-hi)" stroke-dasharray="4 5"/>`);
   for(let i=0;i<=24;i++){
    const y=id==='performance'&&i<12?origin-19.4*i/12:origin-(id==='performance'?19.4+(end-19.4)*(i-12)/12:end*i/24);
    bars.push(`<rect x="${10+i*22}" y="${Math.min(origin,y)}" width="14" height="${Math.max(1,Math.abs(y-origin))}" opacity="${.32+i/36}" fill="${y>origin?'var(--geo-coral)':'currentColor'}"/>`);
   }
  }
  plot.innerHTML=bars.join('');
 };
 section.querySelector('button').onclick=()=>{input.value=start;input.oninput()};
 input.oninput();return section;
}

export function sheetScene(page,view,main){
 if(!['records','portfolio'].includes(page))return;
 const container=main.closest('.lh-sheet'),lead=main.querySelector('.lead-sec');
 const kind=container.dataset.kind;
 const go=id=>()=>container.querySelector('#mtabs [role=tab][data-view="'+id+'"]')?.click();
 const target=view==='overview'?lead:main.querySelector('#'+view+' .panel');
 if(!target||target.querySelector('.scene-sky,.ledger-example'))return;
 if(page==='records'){
  if(view==='overview')target.append(sky('records',[['Publications',go('publications')],['Providers',go('providers')],['Import',go('inspect')]]));
  return;
 }
 const entries=[['Holdings','holdings'],['Transactions','journal'],['Performance','performance'],['Pricing','pricing'],['Income','income'],['Reconcile','reconcile'],['Decisions','decisions']];
 if(view!=='overview'&&kind==='detail')return;
 if(view==='decisions'&&target.querySelector('form,.record-card,table'))return;
 const n=entries.findIndex(([,id])=>id===view);
 const links=[1,2,3].map(step=>{
  const [label,id]=entries[(n+step)%entries.length];return [label,go(id)];
 });
 if(kind==='decisions')target.append(sky('ideas',[['Portfolios','#portfolios'],['Theses','#theses'],['Research Lab','#quant']]));
 else if(lessons[view]&&!target.querySelector('.lh-portfolio-list'))target.append(example(view));
 else target.append(sky(kind,links));
 const empty=target.querySelector('.lh-sheet-empty');
 const create=lead.querySelector('.pgroups button');
 if(empty&&create&&!target.querySelector('.lh-portfolio-list')&&view!=='decisions'){
  const launch=document.createElement('button');
  launch.type='button';launch.className='scene-create';launch.textContent=create.textContent;
  launch.onclick=()=>create.click();empty.after(launch);
 }
}

export function roomScene(main,route){
 const head=main.querySelector('.page-heading');
 if(route.startsWith('quant')){
  marketContext(main);
  valuationRanges(main);reviewWindows(main);
  jumpLinks(main,'thesis','ideas',[['Brief','overview'],['Library','#library'],['Theses','#theses']]);
  jumpLinks(main,'saved','records',[['New study','overview'],['Models','models'],['Valuation','valuation']]);
  const desk=main.querySelector('#lab-overview .ticker-desk');
  if(!desk||desk.querySelector('.scene-sky'))return;
  const items=[['Quant models','models'],['Trading Lab','trading'],['Valuation','valuation']];
  desk.append(sky('lab',items.map(([label,id])=>[label,()=>main.querySelector('a[data-lab-view="'+id+'"]')?.click()])));
 }else if(head&&!head.querySelector('.scene-sky')){
  if(route==='theses')head.append(sky('ideas',[['Library','#library'],['Decisions','#decisions'],['Research Lab','#quant']]));
  if(route==='data-sources')head.append(sky('sources',[['Records','#records'],['Markets','#markets'],['Macro','#macro']]));
 }
}

// Published market lists are a fixed sample. They are independent of any
// user-edited watchlist or the intraday status shown by the instrument panel.
export async function marketLeaders(main){
 const head=main.querySelector('.market-page-heading'),key=main.querySelector('#market-board')?.dataset.category;
 if(!head||!['us','idx','bonds','commodities'].includes(key)||head.querySelector('.desk-leaders'))return;
 const panel=document.createElement('section');panel.className='desk-leaders';panel.hidden=true;
 head.append(panel);
 try{
  const [sheet]=await loadSheetData(['markets-sheet']);
  if(!panel.isConnected||!sheet[key]?.length)return;
  const metrics=[['d1','1D'],['m1','1M'],['m3','3M'],['y1','1Y']];
  const label={us:'US equities',idx:'Indonesian equities',bonds:'Bond ETFs',commodities:'Commodities'}[key];
  panel.innerHTML='<div><span></span><div role="group" aria-label="Sample period"></div></div><div class="leader-group"></div><output></output>';
  const rail=panel.querySelector('[role=group]'),bars=panel.querySelector('.leader-group'),out=panel.querySelector('output');
  const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%';
  for(const [metric,period] of metrics){
   const b=document.createElement('button');b.type='button';b.textContent=period;
   rail.append(b);
   b.onclick=()=>{
    for(const el of rail.children)el.setAttribute('aria-pressed',String(b===el));
    const rows=sheet[key].filter(r=>Number.isFinite(r[metric])).sort((a,b)=>b[metric]-a[metric]);
    const top=rows.length<=4?rows:[...rows.slice(0,2),...rows.slice(-2)];
    panel.querySelector('span').textContent=label+' · '+(rows.length>4?'Top and bottom of ':'Sample of ')+rows.length;
    bars.replaceChildren();out.textContent='';
    const peak=Math.max(.001,...top.map(r=>Math.abs(r[metric])));
    for(const row of top){
     const btn=document.createElement('button');btn.type='button';
     btn.innerHTML='<b></b><i></i><span></span>';
     btn.firstChild.textContent=row.sym;
     btn.lastChild.textContent=pct(row[metric]);
     btn.classList.toggle('negative',row[metric]<0);
     btn.style.setProperty('--size',Math.abs(row[metric])*100/peak+'%');
     btn.onclick=()=>{
      for(const el of bars.children)el.setAttribute('aria-pressed',String(btn===el));
      out.textContent=row.name+' · '+row.date+' · '+Number(row.last).toLocaleString('en-US')+' '+row.unit;
     };
     bars.append(btn);
    }
    bars.firstElementChild?.click();
   };
  }
  rail.firstElementChild.click();
  panel.hidden=false;
 }catch{panel.remove()}
}

function marketContext(main){
 const panel=main.querySelector('#lab-models');
 if(!panel||panel.querySelector('.model-sample'))return;
 const chart=document.createElement('section');chart.className='model-sample';
 chart.innerHTML='<div><strong>Historical moves</strong><select aria-label="Reference ETF"><option>ACWI</option><option>SPY</option><option>GLD</option></select></div>'+
  '<small>Reference ETF · daily close-to-close changes</small><output></output><div class="office-trace"></div><small class="sample-note"></small>';
 panel.append(chart);
 const picker=chart.querySelector('select');
 let request=0;
 async function update(){
  const id=++request,symbol=picker.value;
  const prices=await daily(symbol);
  if(id!==request||!chart.isConnected)return;
  if(prices.length<2){chart.hidden=true;return}
  const sample=prices.slice(-127);
  const data=sample.slice(1).map((b,i)=>[b.date,100*(b.rawClose/sample[i].rawClose-1)]);
  const format=n=>(n>0?'+':'')+n.toFixed(2)+'%';
  const up=data.filter(r=>r[1]>0).length,down=data.filter(r=>r[1]<0).length;
  chart.querySelector('.sample-note').textContent=up+' positive · '+down+' negative · '+(data.length-up-down)+' flat · Yahoo Finance';
  trace(chart.querySelector('.office-trace'),data,{format,name:symbol+' daily changes',read:point=>{
   const [date,value]=point?[point.date,point.value]:data.at(-1);
   setReading(chart.querySelector('output'),date+'   '+format(value));
  }});
 }
 picker.onchange=update;
 // This panel survives navigation between lab views. The daily series is
 // cached by symbol, so it can be prepared while the panel is still hidden.
 update();
}

function jumpLinks(main,view,kind,items){
 const section=main.querySelector('#lab-'+view);
 if(!section||section.querySelector('.scene-sky'))return;
 section.append(sky(kind,items.map(([label,id])=>[label,id.startsWith('#')?id:()=>main.querySelector('a[data-lab-view="'+id+'"]')?.click()])));
}

// A reference quote never triggers a valuation or enters the saved archive.
// Read the same 52-week endpoints and dates as the US market screen.
async function valuationRanges(main){
 const form=main.querySelector('#auto-value-form'),ticker=form?.elements.ticker;
 if(!ticker||form.parentElement.querySelector('.valuation-ranges'))return;
 const panel=document.createElement('section');
 panel.className='valuation-ranges';panel.hidden=true;
 form.after(panel);
 try{
  const [sheet]=await loadSheetData(['markets-sheet']);
  if(!panel.isConnected)return;
  const rows=sheet.us.filter(r=>[r.hi52,r.lo52,r.last].every(Number.isFinite)&&r.hi52>r.lo52&&r.last>=r.lo52&&r.last<=r.hi52);
  if(!rows.length)return;
  panel.innerHTML='<strong>52-week range</strong><small>US sample · tap to fill ticker</small><div></div><output></output><small>Low to high · USD per share · Yahoo Finance</small>';
  const bars=panel.querySelector('div'),readout=panel.querySelector('output');
  const money=n=>'$'+n.toFixed(2);
  const read=r=>setReading(readout,r.name+' · '+r.date+' · '+money(r.last));
  for(const r of rows){
   const b=document.createElement('button');b.type='button';
   b.innerHTML='<b></b><span></span><i></i><span></span>';
   b.firstChild.textContent=r.sym;
   b.children[1].textContent=money(r.lo52);b.lastChild.textContent=money(r.hi52);
   b.style.setProperty('--location',100*(r.last-r.lo52)/(r.hi52-r.lo52)+'%');
   b.setAttribute('aria-label',r.sym+' · '+money(r.last)+' · 52-week low '+money(r.lo52)+' · high '+money(r.hi52)+' · Fill ticker');
   b.onpointerenter=b.onfocus=()=>read(r);
   b.onclick=()=>{
    ticker.value='US:'+r.sym;
    ticker.dispatchEvent(new Event('input',{bubbles:true}));
    ticker.focus();read(r);
   };
   bars.append(b);
  }
  read(rows[0]);panel.hidden=false;
 }catch{panel.remove()}
}

// Show completed, overlapping price windows only. These are independent of
// any registered predictions and never contribute to a forecast score.
async function reviewWindows(main){
 const desk=main.querySelector('#prediction-desk');
 if(!desk||desk.querySelector('.review-history'))return;
 const box=document.createElement('section');box.className='review-history';box.hidden=true;
 desk.querySelector('#prediction-archive').before(box);
 const prices=await daily('ACWI');
 if(!box.isConnected||prices.length<22)return;
 box.innerHTML='<div><strong>ACWI price returns</strong><select aria-label="Window length"><option value="1">1 session</option><option value="5">5 sessions</option><option value="20">20 sessions</option></select></div>'+
  '<output></output><div class="office-trace"></div><small>Historical closes · Before dividends · Yahoo Finance</small>';
 const picker=box.querySelector('select'),out=box.querySelector('output');
 function draw(){
  const n=+picker.value,sample=prices.slice(-126-n);
  const observations=sample.slice(n).map((row,i)=>[row.date,100*(row.rawClose/sample[i].rawClose-1)]);
  const format=v=>(v>0?'+':'')+v.toFixed(2)+'%';
  trace(box.querySelector('.office-trace'),observations,{name:'ACWI · '+picker.value+' session price return',format,baseline:true,
   read:point=>{
    const i=point?.i??observations.length-1;
    setReading(out,sample[i].date+' – '+observations[i][0]+'   '+format(observations[i][1]));
   }
  });
 }
 box.hidden=false;picker.onchange=draw;draw();
}
