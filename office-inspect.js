import {trace} from './office-trace.js';

// A detailed view of the same observations as the thumbnail. Keep the
// observation dates intact, including irregular intervals and reporting gaps.
export function detailsChart(origin,name,observations,unit=''){
 const data=observations.filter(([date,value])=>date!=null&&Number.isFinite(value));
 if(data.length<2)return;
 const dialog=document.createElement('dialog');dialog.className='detail-history';dialog.setAttribute('aria-label',name);
 dialog.innerHTML='<div class="history-heading"><strong></strong><button type="button" data-dismiss>Close</button></div>'+
  '<div class="history-sample"><output></output><time></time></div><div class="history-range"></div><div class="office-trace"></div>'+
  '<div class="history-range-info"></div><details><summary>Exact values</summary><div><table><tbody></tbody></table></div></details>';
 dialog.querySelector('strong').textContent=name;
 const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:6}),format=v=>number.format(v)+(unit?' '+unit:'');
 const sizes=[...new Set([6,12,36].filter(n=>n<data.length).concat(data.length))];
 const show=n=>{
  const rows=data.slice(-n),values=rows.map(r=>r[1]),stamp=rows.map(([d])=>Date.parse(String(d)));
  for(const button of dialog.querySelectorAll('[data-count]'))button.setAttribute('aria-pressed',String(+button.dataset.count===n));
  const stamps=stamp.every((s,i)=>Number.isFinite(s)&&(!i||s>stamp[i-1]))?stamp:undefined;
  trace(dialog.querySelector('.office-trace'),rows,{name,format,stamps,read:point=>{
   const [d,v]=point?[point.date,point.value]:rows.at(-1);
   dialog.querySelector('time').textContent=d;dialog.querySelector('output').textContent=format(v);
  }});
  dialog.querySelector('.history-range-info').textContent='Low '+format(Math.min(...values))+'   ·   High '+format(Math.max(...values))+'   ·   '+n+' observations';
  const list=dialog.querySelector('tbody');list.replaceChildren();
  for(const [d,v] of rows.toReversed()){
   const tr=list.insertRow();tr.insertCell().textContent=d;tr.insertCell().textContent=format(v);
  }
 };
 for(const size of sizes){
  const b=document.createElement('button');b.type='button';b.dataset.count=size;
  b.textContent=size===data.length?'All':'Last '+size;
  b.onclick=()=>show(size);dialog.querySelector('.history-range').append(b);
 }
 dialog.querySelector('[data-dismiss]').onclick=()=>dialog.close();
 dialog.onclose=()=>{dialog.remove();if(origin.isConnected)origin.focus({preventScroll:true})};
 document.querySelector('main').append(dialog);dialog.showModal();show(data.length);
}

// The same crosshair supports pointer input, touch and keyboard on the large
// SVG charts that don't have a physical range control.
export function chartKeys(svg,length,read,description){
 svg.setAttribute('tabindex','0');svg.setAttribute('role','slider');
 svg.setAttribute('aria-label',description||'Inspect observations');
 svg.setAttribute('aria-valuemin',1);svg.setAttribute('aria-valuemax',length);
 let idx=length-1;svg.setAttribute('aria-valuenow',length);
 const choose=i=>{
  idx=Math.min(length-1,Math.max(0,i));
  svg.setAttribute('aria-valuenow',idx+1);
  const label=read(idx);
  if(label)svg.setAttribute('aria-valuetext',label);
 };
 svg.onfocus=()=>choose(idx);
 svg.onkeydown=e=>{
  const pos={ArrowRight:idx+1,ArrowUp:idx+1,ArrowLeft:idx-1,ArrowDown:idx-1,Home:0,End:length-1,PageDown:idx-10,PageUp:idx+10}[e.key];
  if(typeof pos==='number'){e.preventDefault();choose(pos)}
 };
 return choose;
}
