import {spark} from './observation-model.js';

// A window into the published observations. Use indices, not interpolated
// dates. The handles stay mounted when the plot is redrawn during a drag.
export function rangeFinder(chart,rows,render){
 const last=rows.length-1;
 const box=document.createElement('div');
 box.className='range-finder';
 box.innerHTML='<div class="range-summary"><span></span><button type="button">Reset range</button></div>'+
  '<div class="range-track">'+spark(rows.map(r=>r[1]),'range-mini',true)+
  '<div class="range-band" role="slider" tabindex="0" aria-label="Move visible interval"></div>'+
  '<div class="range-grip" role="slider" aria-label="First observation" tabindex="0"></div>'+
  '<div class="range-grip" role="slider" aria-label="Last observation" tabindex="0"></div></div>';
 chart.append(box);
 const track=box.lastElementChild,summary=box.querySelector('span'),reset=box.querySelector('button');
 const [band,left,right]=track.querySelectorAll('[role=slider]');
 let a=0,b=last,drag,pending=0;
 const bound=(x,min,max)=>Math.min(max,Math.max(min,x));
 function label(el,value,min,max,text){
  el.setAttribute('aria-valuemin',min+1);
  el.setAttribute('aria-valuemax',max+1);
  el.setAttribute('aria-valuenow',value+1);
  el.setAttribute('aria-valuetext',text);
 }
 function commit(first,end,sync=false){
  if(!sync&&first===a&&end===b)return;
  a=first;b=end;
  const full=a===0&&b===last;
  reset.disabled=full;
  const span=rows[a][0]+' – '+rows[b][0];
  summary.textContent=span+'   ·   '+(b-a+1)+' observations';
  track.style.setProperty('--start',100*a/last+'%');
  track.style.setProperty('--finish',100*b/last+'%');
  label(left,a,0,b-1,rows[a][0]);
  label(right,b,a+1,last,rows[b][0]);
  label(band,a,0,last-(b-a),span);
  band.tabIndex=full?-1:0;
  band.setAttribute('aria-disabled',String(full));
  if(sync){
   cancelAnimationFrame(pending);pending=0;render(a,b);
  }else if(!pending)pending=requestAnimationFrame(()=>{
   pending=0;if(chart.isConnected)render(a,b);
  });
 }
 function shift(el,at,span=b-a){
  if(el===left)commit(bound(at,0,b-1),b);
  else if(el===right)commit(a,bound(at,a+1,last));
  else{
   const i=bound(at,0,last-span);
   commit(i,i+span);
  }
 }
 track.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  const rect=track.getBoundingClientRect(),x=(e.clientX-rect.left)*last/rect.width;
  let el=e.target.closest('[role=slider]');
  // Drag across a fully visible series to draw the first selection.
  if(!el)el=x<a?left:right;
  const draw=el===band&&a===0&&b===last;
  drag={id:e.pointerId,el,x:e.clientX,delta:last/rect.width,seed:draw?bound(Math.round(x),0,last):el===right?b:a,span:b-a,draw};
  if(e.target===track){shift(el,Math.round(x));drag.seed=el===right?b:a}
  track.setPointerCapture(e.pointerId);
  el.focus({preventScroll:true});
 };
 track.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {el,seed,x,draw,span,delta}=drag;
  const i=seed+Math.round((e.clientX-x)*delta);
  if(!draw)shift(el,i,span);
  else if(bound(i,0,last)!==seed)commit(Math.max(0,Math.min(seed,i)),Math.min(last,Math.max(seed,i)));
 };
 track.onlostpointercapture=()=>{drag=null};
 track.onkeydown=e=>{
  const el=e.target;
  const i=el===right?b:a,step=Math.max(1,Math.round(last/10));
  if(e.key==='Escape'){commit(0,last,true);left.focus({preventScroll:true});return}
  const keys={Home:0,End:last,ArrowLeft:i-1,ArrowDown:i-1,ArrowRight:i+1,ArrowUp:i+1,PageUp:i+step,PageDown:i-step};
  if(!Object.hasOwn(keys,e.key)||e.ctrlKey||e.metaKey||e.altKey)return;
  e.preventDefault();shift(el,keys[e.key]);
 };
 reset.onclick=()=>{commit(0,last,true);left.focus({preventScroll:true})};
 return (count,[first,end]=[rows.length-count,last])=>commit(first,end,true);
}
