// A compact plot for the atlas, market map and dashboard. Keyboard movement
// steps through reported observations only, even when the time axis has gaps.
// A pointer can cross dozens of samples a second. Retain the text node to
// avoid waking every sheet's subtree observers and invalidating its styles.
export function setReading(element,value){
 const text=String(value),node=element.firstChild;
 if(node?.nodeType===3&&node===element.lastChild){
  if(node.data!==text)node.data=text;
 }else element.textContent=text;
}

let serial=0;
export function trace(host,points,{name,format,read,axis=true,step=false,stamps,link,baseline=false,initial=points.length-1}){
 host.replaceChildren();
 if(points.length<2)return;
 const ns='http://www.w3.org/2000/svg',id='trace-'+(++serial);
 const W=320,H=88,pad=6,values=points.map(p=>p[1]);
 const min=Math.min(...values),max=Math.max(...values);
 const xAxis=stamps||values.map((_,i)=>i);
 const span=xAxis.at(-1)-xAxis[0];
 const x=i=>pad+(W-pad*2)*(span?(xAxis[i]-xAxis[0])/span:i/(values.length-1));
 const y=v=>max===min?H/2:H-pad-(H-pad*2)*(v-min)/(max-min);
 const line=points.map(([,v],i)=>{
  const a=x(i).toFixed(2),b=y(v).toFixed(2);
  return !i?'M'+a+' '+b:step?'H'+a+'V'+b:'L'+a+' '+b;
 }).join('');
 const ref=baseline?values[0]:min<0&&max>0?0:null;
 const svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 '+W+' '+H);
 svg.setAttribute('preserveAspectRatio','none');
 svg.setAttribute('aria-hidden','true');
 svg.innerHTML=`<defs><linearGradient id="${id}" x2="0" y2="1">
  <stop stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity=".012"/></linearGradient></defs>
  <path d="M0 22H320M0 44H320M0 66H320" stroke="currentColor" opacity=".12" fill="none" vector-effect="non-scaling-stroke"/>
  ${ref===null?'':'<path stroke="currentColor" stroke-dasharray="3 4" opacity=".5" d="M0 '+y(ref)+'H320"/>'}
  <path d="${line}V${H}H${pad}Z" fill="url(#${id})"/>
  <path d="${line}" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" vector-effect="non-scaling-stroke" fill="none"/>`;
 const area=document.createElement('span'),cursor=document.createElement('span');
 area.className='trace-area';cursor.className='trace-cursor';
 area.append(svg,cursor);host.append(area);
 const tip=link?null:probe(area);
 if(axis){
  const dates=document.createElement('span');
  dates.className='trace-dates';
  for(const i of [0,points.length-1]){
   const label=document.createElement('span');label.textContent=points[i][0];dates.append(label);
  }
  host.append(dates);
 }
 const target=link||host;
 if(link)link.draggable=false;
 if(!link){
  host.tabIndex=0;
  host.setAttribute('role','slider');
  host.setAttribute('aria-label',name);
  host.setAttribute('aria-valuemin','1');
  host.setAttribute('aria-valuemax',points.length);
 }
 let index=-1,pinned=-1;
 function show(i,active){
  i=Math.min(points.length-1,Math.max(0,i));
  if(i===index&&active===host.classList.contains('inspecting'))return;
  index=i;
  const [date,value]=points[i];
  host.classList.toggle('inspecting',active);
  cursor.style.left=(100*x(i)/W)+'%';
  cursor.style.top=(100*y(value)/H)+'%';
  area.style.setProperty('--point-y',cursor.style.top);
  if(!link){
   tip(100*x(i)/W,100*y(value)/H,date,format(value));
   host.setAttribute('aria-valuenow',i+1);
   host.setAttribute('aria-valuetext',date+' · '+format(value));
  }
  read(active?{i,date,value,text:format(value)}:null);
 }
 const end=()=>show(pinned>=0?pinned:initial>=0?initial:points.length-1,pinned>=0);
 const inspect=e=>{
  const rect=area.getBoundingClientRect();
  if(!rect.width)return;
  const at=(e.clientX-rect.left)*W/rect.width;
  let lo=0,hi=points.length-1;
  while(lo<hi){
   const mid=(lo+hi)>>1;
   if(at>(x(mid)+x(mid+1))/2)lo=mid+1;else hi=mid;
  }
  show(lo,true);
 };
 // A horizontal drag inspects the plot. A tap still opens the full dashboard.
 let start=null,scrubbed=false;
 area.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  start=e.clientX;
  scrubbed=false;
  area.setPointerCapture(e.pointerId);
  inspect(e);
 };
 area.onpointermove=e=>{
  if(!e.isPrimary)return;
  if(start!==null&&Math.abs(e.clientX-start)>6)scrubbed=true;
  inspect(e);
 };
 area.onpointerup=e=>{
  if(!e.isPrimary)return;
  if(start!==null)inspect(e);
  start=null;
 };
 if(link)area.onclick=e=>{if(scrubbed){e.preventDefault();scrubbed=false}};
 area.onpointerleave=e=>{if(e.pointerType==='mouse'&&start===null)end()};
 area.onpointercancel=e=>{if(e.isPrimary){start=null;scrubbed=false;end()}};
 target.onblur=end;
 target.onkeydown=e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:points.length-1};
  if(!link){next.ArrowDown=index-1;next.ArrowUp=index+1;next.PageUp=index+10;next.PageDown=index-10}
  if(e.key==='Escape'){pinned=-1;end()}
  if(Object.hasOwn(next,e.key)){e.preventDefault();show(next[e.key],true)}
 };
 end();
 // Dashboard shortcuts share the same coordinates and formatter as scrubbing.
 // A temporary hover returns to the pinned observation on pointer leave.
 return {
  pin(i){pinned=i;end()},
  reset(){pinned=-1;end()},
  line
 };
}


// A visual companion to the chart's existing accessible readout. Use relative
// coordinates so the label stays inside its own plot even in a modal.
export function probe(host){
 host.querySelector(':scope > .plot-probe')?.remove();
 const label=document.createElement('span');
 label.className='plot-probe';label.setAttribute('aria-hidden','true');
 label.innerHTML='<span></span><b></b>';
 host.append(label);
 return (x,y,date,value)=>{
  label.style.setProperty('--px',Math.min(100,Math.max(0,x))+'%');
  label.style.setProperty('--py',Math.min(100,Math.max(0,y))+'%');
  label.dataset.side=x>50?'left':'right';
  setReading(label.firstChild,date);
  setReading(label.lastChild,value);
 };
}
